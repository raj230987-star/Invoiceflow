"""Dashboard aggregates (PRP Module 4). All aggregation happens in SQL."""

from datetime import UTC, date, datetime, time
from decimal import Decimal

from sqlalchemy import ColumnElement, case, func, select
from sqlalchemy.orm import Session

from app.models import Client, Invoice, InvoiceStatus, User
from app.schemas.dashboard import DashboardStats, RecentInvoice, RevenuePoint, StatusBreakdown
from app.services.overdue import mark_overdue

ZERO = Decimal("0.00")
REVENUE_MONTHS = 12
RECENT_LIMIT = 5

_INVOICED_STATUSES = (InvoiceStatus.sent, InvoiceStatus.paid, InvoiceStatus.overdue)
_OUTSTANDING_STATUSES = (InvoiceStatus.sent, InvoiceStatus.overdue)


def last_n_months(n: int, today: date) -> list[str]:
    """
    List the last ``n`` calendar months up to and including ``today``'s month.

    Args:
        n: Number of months (>= 0)
        today: Reference date

    Returns:
        ``YYYY-MM`` strings, oldest first
    """
    months: list[str] = []
    index = today.year * 12 + (today.month - 1)
    for offset in range(n - 1, -1, -1):
        year, month0 = divmod(index - offset, 12)
        months.append(f"{year:04d}-{month0 + 1:02d}")
    return months


def _first_month_start(n: int, today: date) -> date:
    """Return the first day of the oldest month in ``last_n_months(n, today)``."""
    year, month0 = divmod(today.year * 12 + (today.month - 1) - (n - 1), 12)
    return date(year, month0 + 1, 1)


def _sum_where(*statuses: InvoiceStatus) -> ColumnElement[Decimal]:
    """SQL expression summing ``Invoice.total`` over rows in the given statuses."""
    return func.coalesce(
        func.sum(case((Invoice.status.in_(statuses), Invoice.total), else_=ZERO)), ZERO
    )


def get_stats(db: Session, user: User) -> DashboardStats:
    """
    Compute headline totals for a user (after the overdue sweep).

    Args:
        db: Database session
        user: Current user; totals are scoped to their invoices

    Returns:
        DashboardStats in the user's default currency
    """
    mark_overdue(db, user.id)
    row = db.execute(
        select(
            _sum_where(*_INVOICED_STATUSES).label("total_invoiced"),
            _sum_where(InvoiceStatus.paid).label("total_paid"),
            _sum_where(*_OUTSTANDING_STATUSES).label("outstanding"),
            func.count(Invoice.id).filter(Invoice.status == InvoiceStatus.overdue).label("oc"),
            _sum_where(InvoiceStatus.overdue).label("overdue_amount"),
        ).where(Invoice.user_id == user.id)
    ).one()
    client_count = db.scalar(select(func.count(Client.id)).where(Client.user_id == user.id))
    return DashboardStats(
        total_invoiced=Decimal(row.total_invoiced),
        total_paid=Decimal(row.total_paid),
        outstanding=Decimal(row.outstanding),
        overdue_count=int(row.oc or 0),
        overdue_amount=Decimal(row.overdue_amount),
        client_count=int(client_count or 0),
        currency=user.default_currency,
    )


def get_revenue(db: Session, user_id: int, today: date | None = None) -> list[RevenuePoint]:
    """
    Paid revenue per month for the last 12 calendar months (current month included).

    Months are bucketed by ``date_trunc('month', paid_at)`` for paid invoices and
    zero-filled for months without revenue.

    Args:
        db: Database session
        user_id: Owner whose invoices are aggregated
        today: Reference date (defaults to today in UTC); injectable for tests

    Returns:
        Twelve RevenuePoint objects, oldest first
    """
    ref = today or datetime.now(UTC).date()
    mark_overdue(db, user_id, ref)
    # Group by the label so PostgreSQL sees a single expression (no duplicate binds).
    # Bucket in UTC (the business timezone) so months match the UTC "today" above,
    # regardless of the PostgreSQL session time zone.
    month = func.to_char(
        func.date_trunc("month", func.timezone("UTC", Invoice.paid_at)), "YYYY-MM"
    ).label("month")
    rows = db.execute(
        select(month, func.sum(Invoice.total).label("paid"))
        .where(
            Invoice.user_id == user_id,
            Invoice.status == InvoiceStatus.paid,
            Invoice.paid_at.is_not(None),
            Invoice.paid_at
            >= datetime.combine(_first_month_start(REVENUE_MONTHS, ref), time.min, tzinfo=UTC),
        )
        .group_by(month)
    ).all()
    paid_by_month: dict[str, Decimal] = {str(r.month): Decimal(r.paid) for r in rows}
    return [
        RevenuePoint(month=m, paid=paid_by_month.get(m, ZERO))
        for m in last_n_months(REVENUE_MONTHS, ref)
    ]


def get_recent(db: Session, user_id: int, limit: int = RECENT_LIMIT) -> list[RecentInvoice]:
    """
    Return the user's most recently created invoices with their client's name.

    Args:
        db: Database session
        user_id: Owner of the invoices
        limit: Maximum number of invoices

    Returns:
        RecentInvoice rows, newest first
    """
    mark_overdue(db, user_id)
    rows = db.execute(
        select(
            Invoice.id,
            Invoice.invoice_number,
            Client.name.label("client_name"),
            Invoice.issue_date,
            Invoice.due_date,
            Invoice.status,
            Invoice.total,
            Invoice.currency,
        )
        .join(Client, Client.id == Invoice.client_id)
        .where(Invoice.user_id == user_id)
        .order_by(Invoice.created_at.desc(), Invoice.id.desc())
        .limit(limit)
    ).all()
    return [RecentInvoice.model_validate(r) for r in rows]


def get_status_breakdown(db: Session, user_id: int) -> list[StatusBreakdown]:
    """
    Count and sum the user's invoices per status.

    Args:
        db: Database session
        user_id: Owner of the invoices

    Returns:
        One StatusBreakdown per status (draft, sent, paid, overdue), zero-filled
    """
    mark_overdue(db, user_id)
    rows = db.execute(
        select(
            Invoice.status,
            func.count(Invoice.id).label("invoice_count"),
            func.coalesce(func.sum(Invoice.total), ZERO).label("total"),
        )
        .where(Invoice.user_id == user_id)
        .group_by(Invoice.status)
    ).all()
    by_status = {r.status: (int(r.invoice_count), Decimal(r.total)) for r in rows}
    return [
        StatusBreakdown(
            status=s,
            count=by_status.get(s, (0, ZERO))[0],
            total=by_status.get(s, (0, ZERO))[1],
        )
        for s in InvoiceStatus
    ]
