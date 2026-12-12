"""PDF rendering on unsaved ORM objects (pure, no database)."""

from datetime import date
from decimal import Decimal

from app.models import Client, Invoice, InvoiceItem, InvoiceStatus, User
from app.services.pdf_service import format_money, format_quantity, render_invoice_pdf


def _build(notes: str | None = "Thanks <b>& bye</b>\nSecond line") -> tuple[Invoice, User]:
    user = User(
        email="Owner@Example.com",
        hashed_password="x",
        full_name="Owner Person",
        business_name="Owner & Co",
        business_address="1 Main St\nTown",
        tax_id="TAX-1",
    )
    client = Client(
        name="Acme <Ltd>", email="billing@acme.test", company="Acme", address="2 Side St"
    )
    invoice = Invoice(
        invoice_number="INV-0001",
        issue_date=date(2026, 1, 1),
        due_date=date(2026, 1, 15),
        status=InvoiceStatus.draft,
        currency="EUR",
        subtotal=Decimal("201.31"),
        tax_rate=Decimal("19.00"),
        tax_amount=Decimal("38.25"),
        total=Decimal("239.56"),
        notes=notes,
        client=client,
        items=[
            InvoiceItem(
                description="Design work",
                quantity=Decimal("1.00"),
                unit_price=Decimal("201.31"),
                amount=Decimal("201.31"),
                position=0,
            )
        ],
    )
    return invoice, user


def test_render_invoice_pdf_returns_pdf_bytes() -> None:
    invoice, user = _build()
    pdf = render_invoice_pdf(invoice, user)
    assert pdf.startswith(b"%PDF")
    assert len(pdf) > 1000


def test_render_minimal_invoice_without_optional_fields() -> None:
    invoice, user = _build(notes=None)
    user.business_name = None
    user.business_address = None
    user.tax_id = None
    invoice.client.company = None
    invoice.client.address = None
    assert render_invoice_pdf(invoice, user).startswith(b"%PDF")


def test_format_helpers() -> None:
    assert format_money(Decimal("1234.5"), "USD") == "USD 1,234.50"
    assert format_quantity(Decimal("2.00")) == "2"
    assert format_quantity(Decimal("1.50")) == "1.5"
