"""JWT helpers (pure, no database)."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.auth.jwt import (
    ACCESS_TOKEN_TYPE,
    REFRESH_TOKEN_TYPE,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_token_jti,
)
from app.config import settings
from app.exceptions import UnauthorizedError


def _encode(claims: dict) -> str:
    return jwt.encode(claims, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def test_access_token_round_trip() -> None:
    payload = decode_token(create_access_token(42), ACCESS_TOKEN_TYPE)
    assert payload["sub"] == "42"
    assert payload["type"] == ACCESS_TOKEN_TYPE
    assert payload["exp"] > payload["iat"]


def test_refresh_token_round_trip() -> None:
    token, jti, expires_at = create_refresh_token(7)
    payload = decode_token(token, REFRESH_TOKEN_TYPE)
    assert payload["sub"] == "7"
    assert payload["jti"] == jti
    assert expires_at > datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS - 1)


def test_refresh_tokens_are_unique() -> None:
    assert create_refresh_token(1)[1] != create_refresh_token(1)[1]


def test_wrong_type_is_rejected() -> None:
    with pytest.raises(UnauthorizedError):
        decode_token(create_access_token(1), REFRESH_TOKEN_TYPE)
    token, _, _ = create_refresh_token(1)
    with pytest.raises(UnauthorizedError):
        decode_token(token, ACCESS_TOKEN_TYPE)


def test_expired_token_is_rejected() -> None:
    past = datetime.now(UTC) - timedelta(hours=2)
    token = _encode(
        {"sub": "1", "type": ACCESS_TOKEN_TYPE, "iat": past, "exp": past + timedelta(minutes=5)}
    )
    with pytest.raises(UnauthorizedError) as exc:
        decode_token(token, ACCESS_TOKEN_TYPE)
    assert exc.value.status_code == 401


def test_garbage_token_is_rejected() -> None:
    for garbage in ("", "not-a-jwt", "a.b.c"):
        with pytest.raises(UnauthorizedError):
            decode_token(garbage, ACCESS_TOKEN_TYPE)


def test_wrong_signature_is_rejected() -> None:
    now = datetime.now(UTC)
    token = jwt.encode(
        {"sub": "1", "type": "access", "iat": now, "exp": now + timedelta(minutes=5)},
        "some-other-secret-key-that-is-long-enough-1234",
        algorithm="HS256",
    )
    with pytest.raises(UnauthorizedError):
        decode_token(token, ACCESS_TOKEN_TYPE)


def test_missing_claims_and_bad_subject_are_rejected() -> None:
    now = datetime.now(UTC)
    exp = now + timedelta(minutes=5)
    no_type = _encode({"sub": "1", "iat": now, "exp": exp})
    bad_sub = _encode({"sub": "abc", "type": "access", "iat": now, "exp": exp})
    refresh_without_jti = _encode({"sub": "1", "type": "refresh", "iat": now, "exp": exp})
    with pytest.raises(UnauthorizedError):
        decode_token(no_type, ACCESS_TOKEN_TYPE)
    with pytest.raises(UnauthorizedError):
        decode_token(bad_sub, ACCESS_TOKEN_TYPE)
    with pytest.raises(UnauthorizedError):
        decode_token(refresh_without_jti, REFRESH_TOKEN_TYPE)


def test_hash_token_jti_is_sha256_hex() -> None:
    digest = hash_token_jti("abc")
    assert len(digest) == 64
    assert digest == hash_token_jti("abc")
    assert digest != hash_token_jti("abd")
