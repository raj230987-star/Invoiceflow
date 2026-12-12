"""Admin panel business logic: user management and platform statistics."""

import logging
from decimal import Decimal
from typing import Any

from sqlalchemy import ColumnElement, Select, func, or_, select, true, update
from sqlalchemy.orm import Session

from app.exceptions import BadRequestError, NotFoundError
from app.models import Client, Invoice, InvoiceStatus, RefreshToken, User
from app.schemas.admin import AdminStats, AdminUserResponse, AdminUserUpdate
from app.schemas.common import Page, PaginationParams

logger = logging.getLogger(__name__)

#: Statuses that count towards "invoiced" amounts (drafts are excluded).
INVOICED_STATUSES = (InvoiceStatus.sent, InvoiceStatus.paid, InvoiceStatus.overdue)


def _escape_like(term: str) -> str:
    """Escape LIKE wildcards so user input is matched literally."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _search_filter(search: str | None) -> ColumnElement[bool]:
    """
    Build the WHERE clause for a user search.

    Args:
        search: Case-insensitive term matched against email, full name and business name

    Returns:
        A boolean SQL expression (always true when no search term is given)
    """
    term = (search or "").strip()
    if not term:
        return true()
    pattern = f"%{_escape_like(term)}%"
    return or_(
        User.email.ilike(pattern, escape="\\"),
        User.full_name.ilike(pattern, escape="\\"),
        User.business_name.ilike(pattern, escape="\\"),
    )


def _users_with_counts_query() -> Select[User, Any, Any]:
    """
    Select users together with their invoice and client counts.

    Counts are computed with grouped subqueries joined via LEFT OUTER JOIN, so a
    page of users is loaded in a single query (no N+1).

    Returns:
        A SELECT yielding ``(User, invoice_count, client_count)`` rows
    """
    invoice_counts = (
        select(Invoice.user_id.label("user_id"), func.count(Invoice.id).label("n"))
        .group_by(Invoice.user_id)
        .subquery()
    )
    client_counts = (
        select(Client.user_id.label("user_id"), func.count(Client.id).label("n"))
        .group_by(Client.user_id)
        .subquery()
    )
    return (
        select(
            User,
            func.coalesce(invoice_counts.c.n, 0).label("invoice_count"),
            func.coalesce(client_counts.c.n, 0).label("client_count"),
        )
        .outerjoin(invoice_counts, invoice_counts.c.user_id == User.id)
        .outerjoin(client_counts, client_counts.c.user_id == User.id)
    )


def _to_response(user: User, invoice_count: int, client_count: int) -> AdminUserResponse:
    """Combine a User row and its counts into an AdminUserResponse."""
    return AdminUserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        business_name=user.business_name,
        is_active=user.is_active,
        is_admin=user.is_admin,
        created_at=user.created_at,
        invoice_count=int(invoice_count),
        client_count=int(client_count),
    )


def _get_user_with_counts(db: Session, user_id: int) -> AdminUserResponse:
    """
    Load one user with counts.

    Args:
        db: Database session
        user_id: ID of the user

    Returns:
        The user as an AdminUserResponse

    Raises:
        NotFoundError: If the user does not exist
    """
    row = db.execute(_users_with_counts_query().where(User.id == user_id)).one_or_none()
    if row is None:
        raise NotFoundError("User")
    user, invoice_count, client_count = row
    return _to_response(user, invoice_count, client_count)


def list_users(
    db: Session, params: PaginationParams, search: str | None = None
) -> Page[AdminUserResponse]:
    """
    List all users (newest first) with their invoice and client counts.

    Args:
        db: Database session
        params: Pagination parameters
        search: Optional case-insensitive term matched against email, full name
            and business name

    Returns:
        A page of AdminUserResponse items
    """
    where = _search_filter(search)
    total = db.scalar(select(func.count(User.id)).where(where)) or 0
    rows = db.execute(
        _users_with_counts_query()
        .where(where)
        .order_by(User.created_at.desc(), User.id.desc())
        .offset(params.offset)
        .limit(params.limit)
    ).all()
    items = [_to_response(user, inv, cli) for user, inv, cli in rows]
    return Page[AdminUserResponse](
        items=items, total=total, page=params.page, page_size=params.page_size
    )


def update_user(db: Session, admin: User, user_id: int, data: AdminUserUpdate) -> AdminUserResponse:
    """
    Activate or deactivate a user (PRP business rule 10).

    Deactivating a user also revokes all of their refresh tokens, so existing
    sessions cannot be renewed.

    Args:
        db: Database session
        admin: The admin performing the change
        user_id: ID of the user to update
        data: New activation state

    Returns:
        The updated user with counts

    Raises:
        NotFoundError: If the user does not exist
        BadRequestError: If an admin tries to deactivate their own account
    """
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User")
    if user.id == admin.id and not data.is_active:
        raise BadRequestError("You cannot deactivate your own account")

    user.is_active = data.is_active
    if not data.is_active:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))
            .values(revoked=True)
            .execution_options(synchronize_session=False)
        )
    db.commit()
    logger.info("Admin %s set is_active=%s for user %s", admin.id, data.is_active, user.id)
    return _get_user_with_counts(db, user.id)


def get_stats(db: Session) -> AdminStats:
    """
    Compute platform-wide statistics.

    Args:
        db: Database session

    Returns:
        User counts, invoice count and the total invoiced amount (sum of totals
        of sent, paid and overdue invoices across all users)
    """
    user_count, active_users = db.execute(
        select(
            func.count(User.id),
            func.count(User.id).filter(User.is_active.is_(True)),
        )
    ).one()
    invoice_count, total_invoiced = db.execute(
        select(
            func.count(Invoice.id),
            func.coalesce(func.sum(Invoice.total).filter(Invoice.status.in_(INVOICED_STATUSES)), 0),
        )
    ).one()
    return AdminStats(
        user_count=int(user_count),
        active_users=int(active_users),
        invoice_count=int(invoice_count),
        total_invoiced=Decimal(total_invoiced).quantize(Decimal("0.01")),
    )
