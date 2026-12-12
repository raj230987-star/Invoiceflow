"""Pydantic schemas for invoices and their line items.

Field names mirror ``frontend/src/types/index.ts`` (``Invoice``, ``InvoiceItem``,
``InvoiceCreatePayload``...). Decimal values are serialized as strings.
"""

from datetime import date, datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models import InvoiceStatus

QuantityField = Field(gt=0, max_digits=10, decimal_places=2)
UnitPriceField = Field(ge=0, max_digits=12, decimal_places=2)
MAX_ITEMS = 200


class InvoiceItemIn(BaseModel):
    """A line item as sent by the client. Amounts are always computed by the server."""

    description: str = Field(min_length=1, max_length=500)
    quantity: Decimal = QuantityField
    unit_price: Decimal = UnitPriceField


class InvoiceItemOut(BaseModel):
    """A stored line item."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    invoice_id: int
    description: str
    quantity: Decimal
    unit_price: Decimal
    amount: Decimal
    position: int


def _check_dates(issue_date: date | None, due_date: date | None) -> None:
    """Raise ``ValueError`` (rendered as 422) if the due date precedes the issue date."""
    if issue_date is not None and due_date is not None and due_date < issue_date:
        raise ValueError("due_date must be on or after issue_date")


class InvoiceCreate(BaseModel):
    """Payload for ``POST /invoices``. Totals sent by the client are ignored."""

    client_id: int = Field(gt=0)
    issue_date: date
    due_date: date | None = None
    tax_rate: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    notes: str | None = Field(default=None, max_length=5000)
    items: list[InvoiceItemIn] = Field(min_length=1, max_length=MAX_ITEMS)

    @model_validator(mode="after")
    def _validate_dates(self) -> "InvoiceCreate":
        _check_dates(self.issue_date, self.due_date)
        return self


class InvoiceUpdate(BaseModel):
    """Payload for ``PUT /invoices/{id}``; omitted (or null) fields keep their value.

    When ``items`` is given it replaces all existing items and must not be empty.
    """

    client_id: int | None = Field(default=None, gt=0)
    issue_date: date | None = None
    due_date: date | None = None
    tax_rate: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    notes: str | None = Field(default=None, max_length=5000)
    items: list[InvoiceItemIn] | None = Field(default=None, min_length=1, max_length=MAX_ITEMS)

    @model_validator(mode="after")
    def _validate_dates(self) -> "InvoiceUpdate":
        _check_dates(self.issue_date, self.due_date)
        return self


class StatusUpdate(BaseModel):
    """Payload for ``PATCH /invoices/{id}/status``."""

    status: InvoiceStatus


class ClientBrief(BaseModel):
    """The invoice's client, embedded in invoice responses.

    Carries every public client field so it matches the frontend ``Client`` type.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    name: str
    email: str
    company: str | None = None
    phone: str | None = None
    address: str | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


class InvoiceBase(BaseModel):
    """Scalar invoice fields shared by the list and detail responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    client_id: int
    invoice_number: str
    issue_date: date
    due_date: date
    status: InvoiceStatus
    currency: str
    subtotal: Decimal
    tax_rate: Decimal
    tax_amount: Decimal
    total: Decimal
    notes: str | None
    sent_at: datetime | None
    paid_at: datetime | None
    created_at: datetime
    updated_at: datetime


class InvoiceResponse(InvoiceBase):
    """Full invoice with its client and ordered line items."""

    client: ClientBrief
    items: list[InvoiceItemOut]


class InvoiceListItem(InvoiceBase):
    """Invoice row for list views: no items, plus the client's name.

    Can be validated straight from an ``Invoice`` ORM object whose ``client``
    relationship is loaded.
    """

    client_name: str

    @model_validator(mode="before")
    @classmethod
    def _extract_client_name(cls, data: Any) -> Any:
        """Pull ``client.name`` off ORM objects into ``client_name``."""
        if isinstance(data, dict):
            return data
        client = getattr(data, "client", None)
        values = {name: getattr(data, name) for name in InvoiceBase.model_fields}
        values["client_name"] = client.name if client is not None else ""
        return values
