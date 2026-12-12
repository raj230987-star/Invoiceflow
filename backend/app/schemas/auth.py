"""Request/response schemas for the authentication module."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_BYTES = 72  # bcrypt only uses the first 72 bytes


class RegisterRequest(BaseModel):
    """Payload for ``POST /auth/register``."""

    email: EmailStr
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_BYTES)
    full_name: str = Field(min_length=1, max_length=255)

    @field_validator("email")
    @classmethod
    def _normalize_email(cls, value: str) -> str:
        """Store and compare emails lowercased."""
        return value.strip().lower()

    @field_validator("password")
    @classmethod
    def _password_fits_bcrypt(cls, value: str) -> str:
        """Reject passwords longer than 72 bytes once utf-8 encoded (bcrypt limit)."""
        if len(value.encode("utf-8")) > PASSWORD_MAX_BYTES:
            raise ValueError(f"Password must be at most {PASSWORD_MAX_BYTES} bytes")
        return value

    @field_validator("full_name")
    @classmethod
    def _strip_full_name(cls, value: str) -> str:
        """Trim whitespace and reject blank names."""
        stripped = value.strip()
        if not stripped:
            raise ValueError("Full name must not be blank")
        return stripped


class TokenPair(BaseModel):
    """Access + refresh JWT pair returned by login and refresh."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    """Payload for ``POST /auth/refresh`` and ``POST /auth/logout``."""

    refresh_token: str = Field(min_length=1)


class UserResponse(BaseModel):
    """Public representation of a user's profile."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    business_name: str | None
    business_address: str | None
    tax_id: str | None
    default_currency: str
    default_tax_rate: Decimal
    payment_terms_days: int
    is_active: bool
    is_admin: bool
    created_at: datetime
    updated_at: datetime | None = None


class ProfileUpdate(BaseModel):
    """Payload for ``PUT /auth/me``; every field is optional (partial update)."""

    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    business_name: str | None = Field(default=None, max_length=255)
    business_address: str | None = Field(default=None, max_length=2000)
    tax_id: str | None = Field(default=None, max_length=50)
    default_currency: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")
    default_tax_rate: Decimal | None = Field(default=None, ge=0, le=100, decimal_places=2)
    payment_terms_days: int | None = Field(default=None, ge=0, le=365)

    @field_validator("full_name")
    @classmethod
    def _strip_full_name(cls, value: str | None) -> str | None:
        """Trim whitespace and reject blank names."""
        if value is None:
            return value
        stripped = value.strip()
        if not stripped:
            raise ValueError("Full name must not be blank")
        return stripped

    @field_validator("business_name", "business_address", "tax_id")
    @classmethod
    def _blank_to_none(cls, value: str | None) -> str | None:
        """Trim optional text fields; an empty string clears the field."""
        if value is None:
            return value
        stripped = value.strip()
        return stripped or None
