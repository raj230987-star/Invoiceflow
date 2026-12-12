"""Invoice PDF rendering with reportlab (platypus, built-in Helvetica fonts only)."""

import logging
from decimal import Decimal
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models import Invoice, User

logger = logging.getLogger(__name__)

BRAND = colors.HexColor("#6d28d9")
MUTED = colors.HexColor("#64748b")
BORDER = colors.HexColor("#e2e8f0")


def format_money(value: Decimal, currency: str) -> str:
    """Format a Decimal amount with the currency code, e.g. ``USD 1,234.50``."""
    return f"{currency} {Decimal(value):,.2f}"


def format_quantity(value: Decimal) -> str:
    """Format a quantity without useless trailing zeros (``2.00`` -> ``2``)."""
    normalized = Decimal(value).normalize()
    text = f"{normalized:f}"
    return text


def _text(value: str | None) -> str:
    """Escape user text for a Paragraph and keep line breaks."""
    return escape(value or "").replace("\n", "<br/>")


def _block(value: str | None, max_lines: int = 6, max_chars: int = 400) -> str:
    """
    Escape a multi-line block (address) and cap its size.

    Table cells cannot split across pages, so an unbounded address would raise a
    reportlab LayoutError; the cap keeps header and bill-to cells to a few lines.
    """
    text = (value or "")[:max_chars]
    lines = [line for line in text.splitlines() if line.strip()][:max_lines]
    return _text("\n".join(lines))


def render_invoice_pdf(invoice: Invoice, user: User) -> bytes:
    """
    Render an invoice as a PDF document.

    Args:
        invoice: Invoice with ``client`` and ``items`` available
        user: Invoice owner; provides the business header

    Returns:
        PDF file bytes
    """
    styles = getSampleStyleSheet()
    normal = ParagraphStyle(
        "IFNormal", parent=styles["Normal"], fontName="Helvetica", fontSize=9.5, leading=13
    )
    small_muted = ParagraphStyle("IFMuted", parent=normal, fontSize=8.5, textColor=MUTED)
    business_style = ParagraphStyle(
        "IFBusiness", parent=normal, fontName="Helvetica-Bold", fontSize=15, leading=19
    )
    title_style = ParagraphStyle(
        "IFTitle",
        parent=normal,
        fontName="Helvetica-Bold",
        fontSize=22,
        leading=26,
        textColor=BRAND,
        alignment=TA_RIGHT,
    )
    right = ParagraphStyle("IFRight", parent=normal, alignment=TA_RIGHT)
    label_style = ParagraphStyle(
        "IFLabel", parent=normal, fontName="Helvetica-Bold", fontSize=8, textColor=MUTED
    )

    currency = invoice.currency
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"Invoice {invoice.invoice_number}",
        author=user.business_name or user.full_name,
    )
    width = doc.width

    # Header: business details (left) and invoice meta (right)
    business_lines = [Paragraph(_text(user.business_name or user.full_name), business_style)]
    if user.business_address:
        business_lines.append(Paragraph(_block(user.business_address), normal))
    business_lines.append(Paragraph(_text(user.email), normal))
    if user.tax_id:
        business_lines.append(Paragraph(f"Tax ID: {_text(user.tax_id)}", normal))

    status_value = getattr(invoice.status, "value", str(invoice.status))
    meta_lines = [
        Paragraph("INVOICE", title_style),
        Paragraph(f"<b>{_text(invoice.invoice_number)}</b>", right),
        Paragraph(f"Issue date: {invoice.issue_date.isoformat()}", right),
        Paragraph(f"Due date: {invoice.due_date.isoformat()}", right),
        Paragraph(f"Status: {_text(status_value.upper())}", right),
    ]
    header = Table([[business_lines, meta_lines]], colWidths=[width * 0.55, width * 0.45])
    header.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (0, -1), 0),
                ("RIGHTPADDING", (-1, 0), (-1, -1), 0),
            ]
        )
    )

    # Bill-to block
    client = invoice.client
    bill_to = [Paragraph("BILL TO", label_style), Paragraph(f"<b>{_text(client.name)}</b>", normal)]
    if client.company:
        bill_to.append(Paragraph(_text(client.company), normal))
    if client.address:
        bill_to.append(Paragraph(_block(client.address), normal))
    bill_to.append(Paragraph(_text(client.email), normal))

    # Line items
    rows: list[list[object]] = [
        [
            Paragraph("<b>Description</b>", normal),
            Paragraph("<b>Qty</b>", right),
            Paragraph("<b>Unit price</b>", right),
            Paragraph("<b>Amount</b>", right),
        ]
    ]
    for item in sorted(invoice.items, key=lambda i: i.position):
        rows.append(
            [
                Paragraph(_text(item.description), normal),
                Paragraph(format_quantity(item.quantity), right),
                Paragraph(format_money(item.unit_price, currency), right),
                Paragraph(format_money(item.amount, currency), right),
            ]
        )
    items_table = Table(
        rows,
        colWidths=[width * 0.46, width * 0.12, width * 0.21, width * 0.21],
        repeatRows=1,
    )
    items_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
                ("LINEBELOW", (0, 0), (-1, 0), 0.8, BRAND),
                ("LINEBELOW", (0, 1), (-1, -1), 0.4, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )

    # Totals
    tax_rate_text = f"{Decimal(invoice.tax_rate).normalize():f}"
    totals_table = Table(
        [
            [
                Paragraph("Subtotal", right),
                Paragraph(format_money(invoice.subtotal, currency), right),
            ],
            [
                Paragraph(f"Tax ({tax_rate_text}%)", right),
                Paragraph(format_money(invoice.tax_amount, currency), right),
            ],
            [
                Paragraph("<b>Total</b>", right),
                Paragraph(f"<b>{format_money(invoice.total, currency)}</b>", right),
            ],
        ],
        colWidths=[width * 0.79, width * 0.21],
    )
    totals_table.setStyle(
        TableStyle(
            [
                ("LINEABOVE", (0, 2), (-1, 2), 0.8, BRAND),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )

    story: list[object] = [
        header,
        Spacer(1, 10 * mm),
        *bill_to,
        Spacer(1, 8 * mm),
        items_table,
        Spacer(1, 4 * mm),
        totals_table,
    ]
    if invoice.notes:
        story += [
            Spacer(1, 8 * mm),
            Paragraph("NOTES", label_style),
            Paragraph(_text(invoice.notes), normal),
        ]
    story += [Spacer(1, 10 * mm), Paragraph("Generated by InvoiceFlow", small_muted)]

    doc.build(story)
    pdf = buffer.getvalue()
    logger.info("Rendered PDF for invoice %s (%d bytes)", invoice.invoice_number, len(pdf))
    return pdf
