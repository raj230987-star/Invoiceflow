"""Request/response schemas for the clients module."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

NAME_MAX = 255
EMAIL_MAX = 255
COMPANY_MAX = 255
PHONE_MAX = 50
ADDRESS_MAX = 2000
NOTES_MAX = 5000


def _blank_to_none(value: object) -> object:
    """Strip strings and turn empty ones into ``None`` (optional text fields)."""
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value


def _strip(value: object) -> object:
    """Strip surrounding whitespace from strings."""
    return value.strip() if isinstance(value, str) else value


class ClientBase(BaseModel):
    """Optional client fields shared by create and update payloads."""

    company: str | None = Field(default=None, max_length=COMPANY_MAX)
    phone: str | None = Field(default=None, max_length=PHONE_MAX)
    address: str | None = Field(default=None, max_length=ADDRESS_MAX)
    notes: str | None = Field(default=None, max_length=NOTES_MAX)

    @field_validator("company", "phone", "address", "notes", mode="before")
    @classmethod
    def _clean_optional(cls, value: object) -> object:
        """Normalise blank optional strings to ``None``."""
        return _blank_to_none(value)


class ClientCreate(ClientBase):
    """Payload for ``POST /clients``."""

    name: str = Field(min_length=1, max_length=NAME_MAX)
    email: EmailStr = Field(max_length=EMAIL_MAX)

    @field_validator("name", "email", mode="before")
    @classmethod
    def _clean_required(cls, value: object) -> object:
        """Trim required strings before length/format validation."""
        return _strip(value)


class ClientUpdate(ClientBase):
    """Payload for ``PUT /clients/{id}``; every field is optional."""

    name: str | None = Field(default=None, min_length=1, max_length=NAME_MAX)
    email: EmailStr | None = Field(default=None, max_length=EMAIL_MAX)

    @field_validator("name", "email", mode="before")
    @classmethod
    def _clean_required(cls, value: object) -> object:
        """Trim strings before length/format validation."""
        return _strip(value)


class ClientResponse(BaseModel):
    """A client as returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    name: str
    email: str
    company: str | None
    phone: str | None
    address: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class InvoiceSummary(BaseModel):
    """Aggregated invoice figures for a single client."""

    invoice_count: int = 0
    total_invoiced: Decimal = Decimal("0.00")
    outstanding: Decimal = Decimal("0.00")


class ClientDetailResponse(ClientResponse):
    """A client plus its invoice summary (``GET /clients/{id}``)."""

    invoice_summary: InvoiceSummary
