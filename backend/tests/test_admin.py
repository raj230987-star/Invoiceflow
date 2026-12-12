"""Admin API: 403 for non-admins, user listing, (de)activation, stats (needs PostgreSQL)."""

from collections.abc import Callable
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Client, Invoice, RefreshToken, User
from tests.conftest import DEFAULT_PASSWORD

pytestmark = pytest.mark.db

API = "/api/v1/admin"


def test_non_admin_gets_403(client: TestClient, headers: dict[str, str], user: User) -> None:
    assert client.get(f"{API}/users", headers=headers).status_code == 403
    assert client.get(f"{API}/stats", headers=headers).status_code == 403
    response = client.put(f"{API}/users/{user.id}", headers=headers, json={"is_active": False})
    assert response.status_code == 403
    assert response.json()["code"] == "FORBIDDEN"


def test_admin_requires_auth(client: TestClient) -> None:
    assert client.get(f"{API}/users").status_code == 401


def test_list_users_with_counts_and_search(
    client: TestClient,
    admin_headers: dict[str, str],
    user: User,
    admin_user: User,
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> None:
    acme = client_factory(user)
    client_factory(user)
    invoice_factory(user, acme)
    user_factory(email="zed@example.com", full_name="Zed", business_name="Zed Studio")

    response = client.get(f"{API}/users", headers=admin_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    rows = {row["email"]: row for row in body["items"]}
    assert rows["owner@example.com"]["client_count"] == 2
    assert rows["owner@example.com"]["invoice_count"] == 1
    assert rows["zed@example.com"]["client_count"] == 0
    assert rows["admin@example.com"]["is_admin"] is True
    assert "hashed_password" not in rows["owner@example.com"]

    search = client.get(f"{API}/users", headers=admin_headers, params={"search": "studio"}).json()
    assert [r["email"] for r in search["items"]] == ["zed@example.com"]
    assert (
        client.get(f"{API}/users", headers=admin_headers, params={"search": "OWNER"}).json()[
            "total"
        ]
        == 1
    )

    paged = client.get(
        f"{API}/users", headers=admin_headers, params={"page": 2, "page_size": 2}
    ).json()
    assert paged["total"] == 3 and len(paged["items"]) == 1


def test_deactivate_revokes_tokens_and_blocks_login(
    client: TestClient, db: Session, admin_headers: dict[str, str], user: User
) -> None:
    tokens = client.post(
        "/api/v1/auth/login", data={"username": user.email, "password": DEFAULT_PASSWORD}
    ).json()

    response = client.put(
        f"{API}/users/{user.id}", headers=admin_headers, json={"is_active": False}
    )
    assert response.status_code == 200, response.text
    assert response.json()["is_active"] is False

    rows = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id)).all()
    db.expire_all()
    assert rows and all(db.get(RefreshToken, r.id).revoked for r in rows)

    login = client.post(
        "/api/v1/auth/login", data={"username": user.email, "password": DEFAULT_PASSWORD}
    )
    assert login.status_code == 401
    refresh = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert refresh.status_code == 401
    me = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"}
    )
    assert me.status_code == 401

    reactivated = client.put(
        f"{API}/users/{user.id}", headers=admin_headers, json={"is_active": True}
    )
    assert reactivated.json()["is_active"] is True
    assert (
        client.post(
            "/api/v1/auth/login", data={"username": user.email, "password": DEFAULT_PASSWORD}
        ).status_code
        == 200
    )


def test_admin_cannot_deactivate_self(
    client: TestClient, admin_headers: dict[str, str], admin_user: User
) -> None:
    response = client.put(
        f"{API}/users/{admin_user.id}", headers=admin_headers, json={"is_active": False}
    )
    assert response.status_code == 400
    assert response.json()["code"] == "BAD_REQUEST"
    # Re-activating yourself is a harmless no-op.
    assert (
        client.put(
            f"{API}/users/{admin_user.id}", headers=admin_headers, json={"is_active": True}
        ).status_code
        == 200
    )


def test_update_unknown_user_and_bad_payload(
    client: TestClient, admin_headers: dict[str, str], user: User
) -> None:
    assert (
        client.put(
            f"{API}/users/999999", headers=admin_headers, json={"is_active": False}
        ).status_code
        == 404
    )
    assert (
        client.put(
            f"{API}/users/{user.id}",
            headers=admin_headers,
            json={"is_active": False, "is_admin": True},
        ).status_code
        == 422
    )


def test_admin_stats(
    client: TestClient,
    admin_headers: dict[str, str],
    user: User,
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> None:
    user_factory(email="inactive@example.com", is_active=False)
    acme = client_factory(user)
    invoice_factory(user, acme)  # draft: counted but not invoiced
    invoice_factory(user, acme, status="sent")
    invoice_factory(
        user,
        acme,
        items=[{"description": "x", "quantity": "1", "unit_price": "201.31"}],
        tax_rate="19",
        status="paid",
    )
    response = client.get(f"{API}/stats", headers=admin_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["user_count"] == 3  # owner, admin, inactive
    assert body["active_users"] == 2
    assert body["invoice_count"] == 3
    assert Decimal(body["total_invoiced"]) == Decimal("339.56")
