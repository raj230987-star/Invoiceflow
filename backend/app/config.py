"""Application settings loaded from environment variables and ``backend/.env``."""

import json
from typing import Annotated, Any

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Typed application configuration.

    ``DATABASE_URL`` and ``SECRET_KEY`` have no defaults on purpose: they must be
    provided via the environment or ``backend/.env``.
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "InvoiceFlow"

    # Database
    DATABASE_URL: str
    TEST_DATABASE_URL: str = ""

    # Auth / JWT
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Frontend / CORS
    FRONTEND_URL: str = "http://localhost:5173"
    ALLOWED_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:5173"]

    # Email (leave SMTP_HOST empty to log emails instead of sending them)
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "InvoiceFlow <no-reply@example.com>"

    @field_validator("SECRET_KEY")
    @classmethod
    def _check_secret_key(cls, value: str) -> str:
        """Reject short or placeholder signing keys (a known key lets anyone forge tokens)."""
        placeholders = {"change-me-to-a-long-random-string", "change-me-in-production"}
        if value in placeholders or len(value.encode("utf-8")) < 32:
            raise ValueError(
                "SECRET_KEY must be a random value of at least 32 bytes; generate one with: "
                'python -c "import secrets; print(secrets.token_urlsafe(48))"'
            )
        return value

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def _parse_origins(cls, value: Any) -> Any:
        """Accept a comma-separated string or a JSON list for ``ALLOWED_ORIGINS``."""
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                return json.loads(stripped)
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return value


settings = Settings()
