"""Schemas for the admin panel (PRP Module 5)."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class AdminUserResponse(BaseModel):
    """A user as seen by an admin, with per-user client and invoice counts."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    business_name: str | None
    is_active: bool
    is_admin: bool
    created_at: datetime
    invoice_count: int = Field(ge=0)
    client_count: int = Field(ge=0)


class AdminUserUpdate(BaseModel):
    """Payload for activating or deactivating a user."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool


class AdminStats(BaseModel):
    """Platform-wide statistics shown on the admin dashboard."""

    user_count: int = Field(ge=0)
    active_users: int = Field(ge=0)
    invoice_count: int = Field(ge=0)
    total_invoiced: Decimal = Field(
        description="Sum of totals of sent, paid and overdue invoices across all users "
        "(mixed currencies are summed as-is)."
    )
