"""Password hashing (pure, no database)."""

import pytest
from pydantic import ValidationError

from app.auth.passwords import hash_password, verify_password
from app.schemas.auth import RegisterRequest


def test_hash_and_verify() -> None:
    hashed = hash_password("correct horse battery")
    assert hashed != "correct horse battery"
    assert hashed.startswith("$2")
    assert verify_password("correct horse battery", hashed)
    assert not verify_password("wrong password", hashed)


def test_hashes_are_salted() -> None:
    assert hash_password("same-password") != hash_password("same-password")


def test_verify_against_garbage_hash_returns_false() -> None:
    assert verify_password("anything", "not-a-bcrypt-hash") is False


def test_password_longer_than_72_bytes() -> None:
    long_password = "x" * 73
    # bcrypt>=5 refuses >72 bytes: hashing raises, verifying never raises.
    with pytest.raises(ValueError):
        hash_password(long_password)
    hashed = hash_password("x" * 72)
    assert verify_password(long_password, hashed) is False


def test_register_schema_rejects_passwords_over_72_bytes() -> None:
    # 36 two-byte characters = 72 bytes is fine; 37 = 74 bytes is not.
    RegisterRequest(email="a@example.com", password="é" * 36, full_name="A")
    with pytest.raises(ValidationError):
        RegisterRequest(email="a@example.com", password="é" * 37, full_name="A")


def test_register_schema_rejects_short_password_and_normalizes_email() -> None:
    with pytest.raises(ValidationError):
        RegisterRequest(email="a@example.com", password="short", full_name="A")
    with pytest.raises(ValidationError):
        RegisterRequest(email="a@example.com", password="longenough", full_name="   ")
    req = RegisterRequest(email="Mixed@Example.COM", password="longenough", full_name=" A ")
    assert req.email == "mixed@example.com"
    assert req.full_name == "A"
