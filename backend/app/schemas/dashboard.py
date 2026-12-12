"""Response schemas for the dashboard & analytics endpoints (PRP Module 4)."""

from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.models import InvoiceStatus


class DashboardStats(BaseModel):
    """Headline totals for the current user, in their default currency."""

    total_invoiced: Decimal = Field(description="Sum of totals of sent, paid and overdue invoices")
    total_paid: Decimal = Field(description="Sum of totals of paid invoices")
    outstanding: Decimal = Field(description="Sum of totals of sent and overdue invoices")
    overdue_count: int = Field(ge=0)
    overdue_amount: Decimal
    client_count: int = Field(ge=0)
    currency: str = Field(min_length=3, max_length=3)


class RevenuePoint(BaseModel):
    """Paid revenue for one calendar month (``YYYY-MM``), by ``paid_at``."""

    month: str = Field(pattern=r"^\d{4}-\d{2}$", examples=["2026-01"])
    paid: Decimal


class RecentInvoice(BaseModel):
    """Compact invoice row for the dashboard's recent invoices list."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    invoice_number: str
    client_name: str
    issue_date: date
    due_date: date
    status: InvoiceStatus
    total: Decimal
    currency: str


class StatusBreakdown(BaseModel):
    """Number and summed total of the user's invoices in one status."""

    status: InvoiceStatus
    count: int = Field(ge=0)
    total: Decimal
