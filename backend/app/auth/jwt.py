"""JWT creation and validation with PyJWT.

Claims: ``sub`` (user id as str), ``type`` ("access" | "refresh"), ``iat``, ``exp``
and, for refresh tokens, ``jti``. Only ``hash_token_jti(jti)`` is stored in the DB.
"""

import hashlib
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt

from app.config import settings
from app.exceptions import UnauthorizedError

ACCESS_TOKEN_TYPE = "access"
REFRESH_TOKEN_TYPE = "refresh"


def _encode(claims: dict[str, Any]) -> str:
    return jwt.encode(claims, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def create_access_token(user_id: int) -> str:
    """Create a short-lived access token for ``user_id``."""
    now = datetime.now(UTC)
    claims = {
        "sub": str(user_id),
        "type": ACCESS_TOKEN_TYPE,
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return _encode(claims)


def create_refresh_token(user_id: int) -> tuple[str, str, datetime]:
    """Create a refresh token for ``user_id``.

    Returns:
        ``(token, jti, expires_at)``; persist ``hash_token_jti(jti)`` and ``expires_at``.
    """
    now = datetime.now(UTC)
    jti = uuid.uuid4().hex
    expires_at = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    claims = {
        "sub": str(user_id),
        "type": REFRESH_TOKEN_TYPE,
        "jti": jti,
        "iat": now,
        "exp": expires_at,
    }
    return _encode(claims), jti, expires_at


def decode_token(token: str, expected_type: str) -> dict[str, Any]:
    """Decode and validate ``token``; raise ``UnauthorizedError`` on any failure.

    Checks signature, expiry, required claims, ``type == expected_type``, a numeric
    ``sub`` and (for refresh tokens) a ``jti``.
    """
    try:
        payload: dict[str, Any] = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            options={"require": ["exp", "iat", "sub", "type"]},
        )
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired token") from exc

    if payload.get("type") != expected_type:
        raise UnauthorizedError("Invalid token type")
    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub.isdigit():
        raise UnauthorizedError("Invalid token subject")
    if expected_type == REFRESH_TOKEN_TYPE and not isinstance(payload.get("jti"), str):
        raise UnauthorizedError("Invalid refresh token")
    return payload


def hash_token_jti(jti: str) -> str:
    """Return the SHA-256 hex digest of a refresh token ``jti`` (stored in the DB)."""
    return hashlib.sha256(jti.encode("utf-8")).hexdigest()
