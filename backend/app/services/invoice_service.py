"""Invoice business logic (PRP business rules 1-7 and 9).

Every function is scoped by ``user_id``; another user's invoice raises
``NotFoundError`` (404). ``calculate_totals`` is the single place where invoice
totals are computed.
"""

import logging
from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Protocol

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.exceptions import AppException, ConflictError, NotFoundError
from app.models import Client, Invoice, InvoiceItem, InvoiceStatus, User
from app.schemas.invoice import InvoiceCreate, InvoiceItemIn, InvoiceUpdate
from app.services.email_service import send_email
from app.services.overdue import mark_overdue
from app.services.pdf_service import render_invoice_pdf

logger = logging.getLogger(__name__)

CENT = Decimal("0.01")
HUNDRED = Decimal("100")
MAX_MONEY = Decimal("9999999999.99")

#: Allowed status transitions (business rule 6).
ALLOWED_TRANSITIONS: dict[InvoiceStatus, frozenset[InvoiceStatus]] = {
    InvoiceStatus.draft: frozenset({InvoiceStatus.sent}),
    InvoiceStatus.sent: frozenset({InvoiceStatus.paid, InvoiceStatus.overdue}),
    InvoiceStatus.overdue: frozenset({InvoiceStatus.paid}),
    InvoiceStatus.paid: frozenset(),
}


class UnprocessableError(AppException):
    """Semantic validation error detected in the service layer (422)."""

    def __init__(self, message: str) -> None:
        super().__init__(message, "VALIDATION_ERROR", 422)


class LineItemLike(Protocol):
    """Anything with a quantity and a unit price (schemas or ORM items)."""

    @property
    def quantity(self) -> Decimal: ...

    @property
    def unit_price(self) -> Decimal: ...


def quantize_money(value: Decimal) -> Decimal:
    """Round a Decimal to 2 decimal places using ROUND_HALF_UP."""
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def calculate_totals(
    items: Sequence[LineItemLike], tax_rate: Decimal
) -> tuple[list[Decimal], Decimal, Decimal, Decimal]:
    """
    Compute line amounts and invoice totals (business rule 2).

    ``amount = quantity * unit_price`` (rounded to 2 dp), ``subtotal = sum(amounts)``,
    ``tax_amount = round(subtotal * tax_rate / 100, 2)`` with ROUND_HALF_UP and
    ``total = subtotal + tax_amount``.

    Args:
        items: Line items exposing ``quantity`` and ``unit_price`` as Decimals
        tax_rate: Tax rate in percent (0-100)

    Returns:
        Tuple ``(item_amounts, subtotal, tax_amount, total)``
    """
    amounts = [quantize_money(Decimal(item.quantity) * Decimal(item.unit_price)) for item in items]
    subtotal = quantize_money(sum(amounts, Decimal("0")))
    tax_amount = quantize_money(subtotal * Decimal(tax_rate) / HUNDRED)
    total = quantize_money(subtotal + tax_amount)
    # Money columns are Numeric(12, 2); anything larger would fail in the database.
    if total > MAX_MONEY or any(amount > MAX_MONEY for amount in amounts):
        raise UnprocessableError("Invoice amounts are too large (maximum 9,999,999,999.99)")
    return amounts, subtotal, tax_amount, total


def _apply_items(invoice: Invoice, items: Sequence[InvoiceItemIn]) -> None:
    """Replace the invoice's items and recompute all totals from them."""
    amounts, subtotal, tax_amount, total = calculate_totals(items, invoice.tax_rate)
    invoice.items = [
        InvoiceItem(
            description=item.description.strip(),
            quantity=item.quantity,
            unit_price=item.unit_price,
            amount=amount,
            position=index,
        )
        for index, (item, amount) in enumerate(zip(items, amounts, strict=True))
    ]
    invoice.subtotal = subtotal
    invoice.tax_amount = tax_amount
    invoice.total = total


def _get_owned_client(db: Session, user_id: int, client_id: int) -> Client:
    """Return the user's client or raise 404."""
    client = db.scalar(select(Client).where(Client.id == client_id, Client.user_id == user_id))
    if client is None:
        raise NotFoundError("Client")
    return client


def _check_dates(issue_date: date, due_date: date) -> None:
    """Raise 422 if the due date precedes the issue date."""
    if due_date < issue_date:
        raise UnprocessableError("due_date must be on or after issue_date")


def list_invoices(
    db: Session,
    user_id: int,
    *,
    status: InvoiceStatus | None = None,
    client_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    offset: int = 0,
    limit: int = 20,
) -> tuple[list[Invoice], int]:
    """
    List the user's invoices, newest first, after running the overdue sweep.

    Args:
        db: Database session
        user_id: Owner of the invoices
        status: Optional status filter
        client_id: Optional client filter
        date_from: Optional inclusive lower bound on ``issue_date``
        date_to: Optional inclusive upper bound on ``issue_date``
        offset: Rows to skip
        limit: Maximum rows to return

    Returns:
        Tuple ``(invoices with client loaded, total matching count)``
    """
    mark_overdue(db, user_id)
    conditions = [Invoice.user_id == user_id]
    if status is not None:
        conditions.append(Invoice.status == status)
    if client_id is not None:
        conditions.append(Invoice.client_id == client_id)
    if date_from is not None:
        conditions.append(Invoice.issue_date >= date_from)
    if date_to is not None:
        conditions.append(Invoice.issue_date <= date_to)

    total = db.scalar(select(func.count(Invoice.id)).where(*conditions)) or 0
    stmt = (
        select(Invoice)
        .where(*conditions)
        .options(selectinload(Invoice.client))
        .order_by(Invoice.issue_date.desc(), Invoice.id.desc())
        .offset(offset)
        .limit(limit)
    )
    invoices = list(db.scalars(stmt).all())
    return invoices, int(total)


def get_invoice(db: Session, user_id: int, invoice_id: int) -> Invoice:
    """
    Get one of the user's invoices with its items and client.

    Args:
        db: Database session
        user_id: Owner of the invoice
        invoice_id: Invoice id

    Returns:
        The Invoice (items and client loaded)

    Raises:
        NotFoundError: The invoice does not exist or belongs to another user
    """
    mark_overdue(db, user_id)
    stmt = (
        select(Invoice)
        .where(Invoice.id == invoice_id, Invoice.user_id == user_id)
        .options(selectinload(Invoice.items), selectinload(Invoice.client))
        .execution_options(populate_existing=True)
    )
    invoice = db.scalar(stmt)
    if invoice is None:
        raise NotFoundError("Invoice")
    return invoice


def create_invoice(db: Session, user_id: int, data: InvoiceCreate) -> Invoice:
    """
    Create a new draft invoice and calculate its totals on the server.

    Locks the user row to allocate the next invoice number (rule 3) and applies
    the user's defaults for currency, tax rate and due date (rule 4).

    Args:
        db: Database session
        user_id: Owner of the invoice
        data: Invoice creation data, including line items

    Returns:
        Created Invoice object (items and client loaded)

    Raises:
        NotFoundError: The client does not exist or belongs to another user
    """
    client = _get_owned_client(db, user_id, data.client_id)
    user = db.execute(
        select(User)
        .where(User.id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one()

    tax_rate = data.tax_rate if data.tax_rate is not None else user.default_tax_rate
    due_date = data.due_date or data.issue_date + timedelta(days=user.payment_terms_days)
    _check_dates(data.issue_date, due_date)

    user.invoice_counter += 1
    invoice = Invoice(
        user_id=user_id,
        client=client,
        invoice_number=f"INV-{user.invoice_counter:04d}",
        issue_date=data.issue_date,
        due_date=due_date,
        status=InvoiceStatus.draft,
        currency=user.default_currency,
        tax_rate=quantize_money(Decimal(tax_rate)),
        notes=data.notes,
    )
    _apply_items(invoice, data.items)
    db.add(invoice)
    db.commit()
    logger.info(
        "Created invoice %s (id=%s) for user %s", invoice.invoice_number, invoice.id, user_id
    )
    return get_invoice(db, user_id, invoice.id)


def _get_draft(db: Session, user_id: int, invoice_id: int, action: str) -> Invoice:
    """Return the user's invoice if it is a draft; 404 if missing, 409 otherwise."""
    invoice = get_invoice(db, user_id, invoice_id)
    if invoice.status != InvoiceStatus.draft:
        raise ConflictError(f"Only draft invoices can be {action}")
    return invoice


def update_invoice(db: Session, user_id: int, invoice_id: int, data: InvoiceUpdate) -> Invoice:
    """
    Update a draft invoice; given items replace the existing ones; totals are recalculated.

    Args:
        db: Database session
        user_id: Owner of the invoice
        invoice_id: Invoice id
        data: Fields to change (None keeps the current value)

    Returns:
        The updated Invoice

    Raises:
        NotFoundError: Invoice or new client not found for this user
        ConflictError: The invoice is not a draft
        UnprocessableError: The resulting due date precedes the issue date
    """
    invoice = _get_draft(db, user_id, invoice_id, "edited")

    if data.client_id is not None and data.client_id != invoice.client_id:
        invoice.client = _get_owned_client(db, user_id, data.client_id)
    if data.issue_date is not None:
        invoice.issue_date = data.issue_date
    if data.due_date is not None:
        invoice.due_date = data.due_date
    _check_dates(invoice.issue_date, invoice.due_date)
    if data.tax_rate is not None:
        invoice.tax_rate = quantize_money(data.tax_rate)
    if "notes" in data.model_fields_set:
        invoice.notes = data.notes

    if data.items is not None:
        _apply_items(invoice, data.items)
    else:
        _, invoice.subtotal, invoice.tax_amount, invoice.total = calculate_totals(
            invoice.items, invoice.tax_rate
        )

    db.commit()
    logger.info("Updated invoice %s (id=%s)", invoice.invoice_number, invoice.id)
    return get_invoice(db, user_id, invoice.id)


def delete_invoice(db: Session, user_id: int, invoice_id: int) -> None:
    """
    Delete a draft invoice and its items.

    Raises:
        NotFoundError: Invoice not found for this user
        ConflictError: The invoice is not a draft
    """
    invoice = _get_draft(db, user_id, invoice_id, "deleted")
    db.delete(invoice)
    db.commit()
    logger.info("Deleted invoice %s (id=%s)", invoice.invoice_number, invoice_id)


def _apply_status(invoice: Invoice, new_status: InvoiceStatus) -> None:
    """Validate a transition (rule 6) and set the status plus its timestamp."""
    if new_status not in ALLOWED_TRANSITIONS[invoice.status]:
        raise ConflictError(f"Cannot change status from {invoice.status} to {new_status}")
    now = datetime.now(UTC)
    if new_status == InvoiceStatus.sent:
        invoice.sent_at = now
    elif new_status == InvoiceStatus.paid:
        invoice.paid_at = now
    invoice.status = new_status


def change_status(db: Session, user_id: int, invoice_id: int, new_status: InvoiceStatus) -> Invoice:
    """
    Change an invoice's status.

    Allowed: draft->sent (sets sent_at), sent->paid (sets paid_at), sent->overdue,
    overdue->paid (sets paid_at). Anything else is a 409.

    Raises:
        NotFoundError: Invoice not found for this user
        ConflictError: The transition is not allowed
    """
    invoice = get_invoice(db, user_id, invoice_id)
    old_status = invoice.status
    _apply_status(invoice, new_status)
    db.commit()
    logger.info(
        "Invoice %s (id=%s) status %s -> %s",
        invoice.invoice_number,
        invoice.id,
        old_status,
        new_status,
    )
    return get_invoice(db, user_id, invoice.id)


def send_invoice(db: Session, user: User, invoice_id: int) -> Invoice:
    """
    Email the invoice PDF to the client (rule 9); a draft moves to sent.

    Args:
        db: Database session
        user: The invoice owner (used for the PDF header and sender name)
        invoice_id: Invoice id

    Returns:
        The (possibly updated) Invoice

    Raises:
        NotFoundError: Invoice not found for this user
        AppException: The email could not be sent (502)
    """
    invoice = get_invoice(db, user.id, invoice_id)
    # Lock the row so a concurrent edit or a double-click cannot interleave with sending.
    # (get_invoice commits its overdue sweep, so the lock is taken afterwards.)
    db.execute(
        select(Invoice)
        .where(Invoice.id == invoice.id, Invoice.user_id == user.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if invoice.status == InvoiceStatus.draft:
        _apply_status(invoice, InvoiceStatus.sent)
        db.flush()
    pdf_bytes = render_invoice_pdf(invoice, user)
    # Collapse whitespace so a newline in a name can never reach an email header.
    sender = " ".join((user.business_name or user.full_name).split())
    subject = f"Invoice {invoice.invoice_number} from {sender}"
    body = (
        f"Hello {invoice.client.name},\n\n"
        f"Please find attached invoice {invoice.invoice_number} for "
        f"{invoice.currency} {invoice.total:,.2f}, due on {invoice.due_date.isoformat()}.\n\n"
        f"Thank you,\n{sender}\n"
    )
    send_email(
        to=invoice.client.email,
        subject=subject,
        body=body,
        attachments=[(f"{invoice.invoice_number}.pdf", pdf_bytes, "application/pdf")],
    )
    # Commit only after the email went out; if sending fails the status change rolls back.
    db.commit()
    logger.info(
        "Sent invoice %s (id=%s) to client %s",
        invoice.invoice_number,
        invoice.id,
        invoice.client_id,
    )
    return get_invoice(db, user.id, invoice.id)
