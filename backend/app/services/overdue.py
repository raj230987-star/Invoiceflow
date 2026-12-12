"""Shared overdue sweep used by invoice and dashboard reads (PRP business rule 7)."""

from datetime import UTC, date, datetime

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import Invoice, InvoiceStatus


def mark_overdue(db: Session, user_id: int | None = None, today: date | None = None) -> int:
    """
    Mark sent invoices whose due date has passed as overdue.

    Args:
        db: Database session
        user_id: Limit the sweep to one user's invoices; None sweeps all users
        today: Reference date (defaults to today's date in UTC, the business timezone);
            injectable for tests

    Returns:
        Number of invoices updated
    """
    ref = today or datetime.now(UTC).date()
    stmt = (
        update(Invoice)
        .where(Invoice.status == InvoiceStatus.sent, Invoice.due_date < ref)
        .values(status=InvoiceStatus.overdue)
        .execution_options(synchronize_session=False)
    )
    if user_id is not None:
        stmt = stmt.where(Invoice.user_id == user_id)
    result = db.execute(stmt)
    db.commit()
    return int(getattr(result, "rowcount", 0) or 0)
