"""Auth API: register, login, refresh rotation, logout and profile (needs PostgreSQL)."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import RefreshToken, User
from tests.conftest import DEFAULT_PASSWORD

pytestmark = pytest.mark.db

API = "/api/v1/auth"


def _register(client: TestClient, email: str = "new@example.com", password: str = "Secret123!"):
    return client.post(
        f"{API}/register", json={"email": email, "password": password, "full_name": "New User"}
    )


def _login(client: TestClient, email: str, password: str = DEFAULT_PASSWORD):
    return client.post(f"{API}/login", data={"username": email, "password": password})


# --- register -------------------------------------------------------------------


def test_register_creates_user(client: TestClient, db: Session) -> None:
    response = _register(client, email="  New.Person@Example.COM ")
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["email"] == "new.person@example.com"
    assert body["full_name"] == "New User"
    assert body["is_admin"] is False and body["is_active"] is True
    assert body["default_currency"] == "USD"
    assert body["payment_terms_days"] == 14
    assert "hashed_password" not in body and "password" not in body
    stored = db.scalar(select(User).where(User.email == "new.person@example.com"))
    assert stored is not None and stored.hashed_password != "Secret123!"


def test_register_duplicate_email_is_409_case_insensitive(client: TestClient) -> None:
    assert _register(client, email="dup@example.com").status_code == 201
    response = _register(client, email="DUP@example.com")
    assert response.status_code == 409
    assert response.json()["code"] == "CONFLICT"


@pytest.mark.parametrize(
    "payload",
    [
        {"email": "a@example.com", "password": "short", "full_name": "A"},
        {"email": "a@example.com", "password": "x" * 73, "full_name": "A"},
        {"email": "not-an-email", "password": "Secret123!", "full_name": "A"},
        {"email": "a@example.com", "password": "Secret123!", "full_name": "  "},
        {"email": "a@example.com", "password": "Secret123!"},
    ],
)
def test_register_validation_422(client: TestClient, payload: dict) -> None:
    assert client.post(f"{API}/register", json=payload).status_code == 422


# --- login ----------------------------------------------------------------------


def test_login_returns_token_pair(client: TestClient, user: User) -> None:
    response = _login(client, "OWNER@example.com")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"] and body["refresh_token"]
    me = client.get(f"{API}/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == "owner@example.com"


def test_login_wrong_password_401(client: TestClient, user: User) -> None:
    response = _login(client, user.email, "WrongPassword1")
    assert response.status_code == 401
    assert response.headers.get("www-authenticate") == "Bearer"


def test_login_unknown_email_401(client: TestClient) -> None:
    assert _login(client, "nobody@example.com").status_code == 401


def test_login_inactive_user_401(client: TestClient, user_factory: Callable[..., User]) -> None:
    inactive = user_factory(email="inactive@example.com", is_active=False)
    assert _login(client, inactive.email).status_code == 401


def test_login_requires_form_fields(client: TestClient) -> None:
    assert client.post(f"{API}/login", data={"username": "x@example.com"}).status_code == 422


# --- me -------------------------------------------------------------------------


def test_me_requires_token(client: TestClient) -> None:
    assert client.get(f"{API}/me").status_code == 401
    assert client.get(f"{API}/me", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_me_with_refresh_token_is_401(client: TestClient, user: User) -> None:
    tokens = _login(client, user.email).json()
    response = client.get(
        f"{API}/me", headers={"Authorization": f"Bearer {tokens['refresh_token']}"}
    )
    assert response.status_code == 401


def test_me_for_deactivated_user_is_401(
    client: TestClient, db: Session, user: User, headers: dict[str, str]
) -> None:
    user.is_active = False
    db.commit()
    assert client.get(f"{API}/me", headers=headers).status_code == 401


def test_update_me(client: TestClient, headers: dict[str, str]) -> None:
    response = client.put(
        f"{API}/me",
        headers=headers,
        json={
            "full_name": "  Renamed  ",
            "business_name": "Studio",
            "tax_id": "",
            "default_currency": "EUR",
            "default_tax_rate": "19.00",
            "payment_terms_days": 30,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["full_name"] == "Renamed"
    assert body["business_name"] == "Studio"
    assert body["tax_id"] is None
    assert body["default_currency"] == "EUR"
    assert body["default_tax_rate"] == "19.00"
    assert body["payment_terms_days"] == 30


def test_update_me_partial_and_null_required_fields_ignored(
    client: TestClient, headers: dict[str, str]
) -> None:
    response = client.put(
        f"{API}/me", headers=headers, json={"full_name": None, "default_currency": None}
    )
    assert response.status_code == 200
    assert response.json()["full_name"] == "Owner Person"
    assert response.json()["default_currency"] == "USD"


@pytest.mark.parametrize(
    "payload",
    [
        {"default_currency": "eur"},
        {"default_currency": "EURO"},
        {"default_tax_rate": "100.5"},
        {"default_tax_rate": "-1"},
        {"payment_terms_days": -1},
        {"payment_terms_days": 366},
        {"full_name": "   "},
    ],
)
def test_update_me_validation_422(
    client: TestClient, headers: dict[str, str], payload: dict
) -> None:
    assert client.put(f"{API}/me", headers=headers, json=payload).status_code == 422


def test_update_me_requires_auth(client: TestClient) -> None:
    assert client.put(f"{API}/me", json={"full_name": "x"}).status_code == 401


# --- refresh / logout -----------------------------------------------------------


def test_refresh_rotates_and_old_token_is_rejected(client: TestClient, user: User) -> None:
    first = _login(client, user.email).json()
    rotated = client.post(f"{API}/refresh", json={"refresh_token": first["refresh_token"]})
    assert rotated.status_code == 200, rotated.text
    second = rotated.json()
    assert second["refresh_token"] != first["refresh_token"]
    assert (
        client.get(
            f"{API}/me", headers={"Authorization": f"Bearer {second['access_token']}"}
        ).status_code
        == 200
    )

    third = client.post(f"{API}/refresh", json={"refresh_token": second["refresh_token"]})
    assert third.status_code == 200


def test_refresh_token_reuse_is_401_and_revokes_all_sessions(
    client: TestClient, user: User
) -> None:
    first = _login(client, user.email).json()
    second = client.post(f"{API}/refresh", json={"refresh_token": first["refresh_token"]}).json()
    other_session = _login(client, user.email).json()

    reused = client.post(f"{API}/refresh", json={"refresh_token": first["refresh_token"]})
    assert reused.status_code == 401
    # Reuse of a rotated token revokes every active refresh token of the user.
    for tokens in (second, other_session):
        response = client.post(f"{API}/refresh", json={"refresh_token": tokens["refresh_token"]})
        assert response.status_code == 401


def test_refresh_stores_only_hashes(client: TestClient, db: Session, user: User) -> None:
    tokens = _login(client, user.email).json()
    rows = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id)).all()
    assert len(rows) == 1
    assert len(rows[0].token_hash) == 64
    assert rows[0].token_hash not in tokens["refresh_token"]


def test_refresh_rejects_access_token_and_garbage(client: TestClient, user: User) -> None:
    tokens = _login(client, user.email).json()
    assert (
        client.post(f"{API}/refresh", json={"refresh_token": tokens["access_token"]}).status_code
        == 401
    )
    assert client.post(f"{API}/refresh", json={"refresh_token": "garbage"}).status_code == 401
    assert client.post(f"{API}/refresh", json={"refresh_token": ""}).status_code == 422


def test_refresh_for_inactive_user_is_401(client: TestClient, db: Session, user: User) -> None:
    tokens = _login(client, user.email).json()
    user.is_active = False
    db.commit()
    assert (
        client.post(f"{API}/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code
        == 401
    )


def test_logout_revokes_refresh_token(client: TestClient, user: User) -> None:
    tokens = _login(client, user.email).json()
    response = client.post(f"{API}/logout", json={"refresh_token": tokens["refresh_token"]})
    assert response.status_code == 204
    assert (
        client.post(f"{API}/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code
        == 401
    )
    # Idempotent, and garbage is ignored.
    assert (
        client.post(f"{API}/logout", json={"refresh_token": tokens["refresh_token"]}).status_code
        == 204
    )
    assert client.post(f"{API}/logout", json={"refresh_token": "garbage"}).status_code == 204
