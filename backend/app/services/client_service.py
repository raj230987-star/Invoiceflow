"""Business logic for clients (PRP Module 2, business rules 1 and 8)."""

import logging
from decimal import Decimal

from sqlalchemy import case, delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.exceptions import ConflictError, NotFoundError
from app.models import Client, Invoice, InvoiceStatus
from app.schemas.client import (
    ClientCreate,
    ClientDetailResponse,
    ClientResponse,
    ClientUpdate,
    InvoiceSummary,
)
from app.schemas.common import Page, PaginationParams
from app.services.overdue import mark_overdue

logger = logging.getLogger(__name__)

INVOICED_STATUSES = (InvoiceStatus.sent, InvoiceStatus.paid, InvoiceStatus.overdue)
OUTSTANDING_STATUSES = (InvoiceStatus.sent, InvoiceStatus.overdue)
ZERO = Decimal("0.00")


def _escape_like(term: str) -> str:
    """Escape LIKE wildcards so user input is matched literally."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_clients(
    db: Session,
    user_id: int,
    pagination: PaginationParams,
    search: str | None = None,
) -> Page[ClientResponse]:
    """
    List the user's clients, optionally filtered, ordered by name.

    Args:
        db: Database session
        user_id: Owner of the clients
        pagination: Page and page size
        search: Case-insensitive substring matched against name, email and company

    Returns:
        A page of clients
    """
    stmt = select(Client).where(Client.user_id == user_id)
    term = (search or "").strip()
    if term:
        pattern = f"%{_escape_like(term)}%"
        stmt = stmt.where(
            or_(
                Client.name.ilike(pattern, escape="\\"),
                Client.email.ilike(pattern, escape="\\"),
                Client.company.ilike(pattern, escape="\\"),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(func.lower(Client.name), Client.id)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[ClientResponse](
        items=[ClientResponse.model_validate(c) for c in rows],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


def get_client(db: Session, user_id: int, client_id: int) -> Client:
    """
    Fetch one of the user's clients.

    Args:
        db: Database session
        user_id: Owner of the client
        client_id: Client ID

    Returns:
        The client

    Raises:
        NotFoundError: If the client does not exist or belongs to another user
    """
    client = db.scalar(select(Client).where(Client.id == client_id, Client.user_id == user_id))
    if client is None:
        raise NotFoundError("Client")
    return client


def get_invoice_summary(db: Session, user_id: int, client_id: int) -> InvoiceSummary:
    """
    Aggregate a client's invoices.

    ``total_invoiced`` sums totals of sent, paid and overdue invoices;
    ``outstanding`` sums sent and overdue ones. ``invoice_count`` counts all
    invoices, drafts included.

    Args:
        db: Database session
        user_id: Owner of the invoices
        client_id: Client ID

    Returns:
        The invoice summary
    """
    invoiced = func.coalesce(
        func.sum(case((Invoice.status.in_(INVOICED_STATUSES), Invoice.total), else_=0)), 0
    )
    outstanding = func.coalesce(
        func.sum(case((Invoice.status.in_(OUTSTANDING_STATUSES), Invoice.total), else_=0)), 0
    )
    row = db.execute(
        select(func.count(Invoice.id), invoiced, outstanding).where(
            Invoice.user_id == user_id, Invoice.client_id == client_id
        )
    ).one()
    return InvoiceSummary(
        invoice_count=int(row[0] or 0),
        total_invoiced=Decimal(row[1] or 0).quantize(ZERO),
        outstanding=Decimal(row[2] or 0).quantize(ZERO),
    )


def get_client_detail(db: Session, user_id: int, client_id: int) -> ClientDetailResponse:
    """
    Fetch a client with its invoice summary (runs the overdue sweep first).

    Args:
        db: Database session
        user_id: Owner of the client
        client_id: Client ID

    Returns:
        The client plus its invoice summary

    Raises:
        NotFoundError: If the client does not exist or belongs to another user
    """
    client = get_client(db, user_id, client_id)
    mark_overdue(db, user_id)
    summary = get_invoice_summary(db, user_id, client_id)
    base = ClientResponse.model_validate(client)
    return ClientDetailResponse(**base.model_dump(), invoice_summary=summary)


def create_client(db: Session, user_id: int, data: ClientCreate) -> Client:
    """
    Create a client owned by the user.

    Args:
        db: Database session
        user_id: Owner of the new client
        data: Validated client fields

    Returns:
        The created client
    """
    client = Client(user_id=user_id, **data.model_dump())
    db.add(client)
    db.commit()
    db.refresh(client)
    logger.info("Client %s created by user %s", client.id, user_id)
    return client


def update_client(db: Session, user_id: int, client_id: int, data: ClientUpdate) -> Client:
    """
    Update the fields that were sent for one of the user's clients.

    ``name`` and ``email`` are required columns, so an explicit ``null`` for
    them is ignored rather than written.

    Args:
        db: Database session
        user_id: Owner of the client
        client_id: Client ID
        data: Fields to change

    Returns:
        The updated client

    Raises:
        NotFoundError: If the client does not exist or belongs to another user
    """
    client = get_client(db, user_id, client_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        if field in ("name", "email") and value is None:
            continue
        setattr(client, field, value)
    db.commit()
    db.refresh(client)
    logger.info("Client %s updated by user %s", client.id, user_id)
    return client


def delete_client(db: Session, user_id: int, client_id: int) -> None:
    """
    Delete a client (business rule 8).

    If the client has any non-draft invoice the delete is refused; otherwise
    the client's draft invoices are deleted first, then the client.

    Args:
        db: Database session
        user_id: Owner of the client
        client_id: Client ID

    Raises:
        NotFoundError: If the client does not exist or belongs to another user
        ConflictError: If the client has sent, paid or overdue invoices
    """
    client = get_client(db, user_id, client_id)
    non_draft = (
        db.scalar(
            select(func.count(Invoice.id)).where(
                Invoice.user_id == user_id,
                Invoice.client_id == client_id,
                Invoice.status != InvoiceStatus.draft,
            )
        )
        or 0
    )
    if non_draft:
        raise ConflictError(
            f"This client has {non_draft} invoice(s) that are not drafts "
            "(sent, paid or overdue) and cannot be deleted."
        )

    # One statement deletes only rows that are still drafts at execution time; if a
    # concurrent send made one non-draft, the ON DELETE RESTRICT FK makes the client
    # delete fail (IntegrityError -> 409) instead of silently deleting a sent invoice.
    result = db.execute(
        delete(Invoice)
        .where(
            Invoice.user_id == user_id,
            Invoice.client_id == client_id,
            Invoice.status == InvoiceStatus.draft,
        )
        .execution_options(synchronize_session=False)
    )
    removed = int(getattr(result, "rowcount", 0) or 0)
    db.delete(client)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "This client has invoices that are not drafts and cannot be deleted."
        ) from exc
    logger.info(
        "Client %s deleted by user %s (%d draft invoice(s) removed)",
        client_id,
        user_id,
        removed,
    )
