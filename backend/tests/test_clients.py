"""Clients API: CRUD, search, pagination, ownership and delete rules (needs PostgreSQL)."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Client, Invoice, InvoiceItem, User

pytestmark = pytest.mark.db

API = "/api/v1/clients"


def test_create_client(client: TestClient, headers: dict[str, str], user: User) -> None:
    response = client.post(
        API,
        headers=headers,
        json={
            "name": "  Acme  ",
            "email": "billing@acme-example.com",
            "company": "",
            "phone": "123",
            "address": "1 Road",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["name"] == "Acme"
    assert body["company"] is None
    assert body["user_id"] == user.id


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "", "email": "a@example.com"},
        {"name": "A", "email": "nope"},
        {"email": "a@example.com"},
    ],
)
def test_create_client_validation(
    client: TestClient, headers: dict[str, str], payload: dict
) -> None:
    assert client.post(API, headers=headers, json=payload).status_code == 422


def test_clients_require_auth(client: TestClient) -> None:
    assert client.get(API).status_code == 401
    assert client.post(API, json={"name": "A", "email": "a@example.com"}).status_code == 401


def test_list_search_and_pagination(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
) -> None:
    client_factory(user, name="Alpha", company="Widgets")
    client_factory(user, name="beta", email="beta@special-example.com")
    client_factory(user, name="Gamma")
    other = user_factory(email="other@example.com")
    client_factory(other, name="Alpha Other")

    response = client.get(API, headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    assert [c["name"] for c in body["items"]] == ["Alpha", "beta", "Gamma"]  # case-insensitive

    assert client.get(API, headers=headers, params={"search": "alp"}).json()["total"] == 1
    assert client.get(API, headers=headers, params={"search": "SPECIAL-EX"}).json()["total"] == 1
    assert client.get(API, headers=headers, params={"search": "widg"}).json()["total"] == 1
    assert client.get(API, headers=headers, params={"search": "%"}).json()["total"] == 0

    page2 = client.get(API, headers=headers, params={"page": 2, "page_size": 2}).json()
    assert page2["total"] == 3 and page2["page"] == 2 and page2["page_size"] == 2
    assert [c["name"] for c in page2["items"]] == ["Gamma"]

    assert client.get(API, headers=headers, params={"page": 0}).status_code == 422
    assert client.get(API, headers=headers, params={"page_size": 101}).status_code == 422


def test_get_client_with_invoice_summary(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> None:
    acme = client_factory(user)
    invoice_factory(user, acme)  # draft 100
    invoice_factory(user, acme, status="sent")  # 100 outstanding
    invoice_factory(user, acme, status="paid")  # 100 paid
    response = client.get(f"{API}/{acme.id}", headers=headers)
    assert response.status_code == 200
    summary = response.json()["invoice_summary"]
    assert summary["invoice_count"] == 3
    assert summary["total_invoiced"] == "200.00"
    assert summary["outstanding"] == "100.00"


def test_update_client(
    client: TestClient, headers: dict[str, str], user: User, client_factory: Callable[..., Client]
) -> None:
    acme = client_factory(user, name="Acme", phone="1")
    response = client.put(
        f"{API}/{acme.id}", headers=headers, json={"name": "Acme 2", "phone": "", "email": None}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["name"] == "Acme 2"
    assert body["phone"] is None
    assert body["email"] == acme.email
    assert client.put(f"{API}/{acme.id}", headers=headers, json={"email": "bad"}).status_code == 422


def test_other_users_client_is_404(
    client: TestClient,
    headers: dict[str, str],
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
) -> None:
    other = user_factory(email="other@example.com")
    foreign = client_factory(other)
    assert client.get(f"{API}/{foreign.id}", headers=headers).status_code == 404
    assert client.put(f"{API}/{foreign.id}", headers=headers, json={"name": "x"}).status_code == 404
    assert client.delete(f"{API}/{foreign.id}", headers=headers).status_code == 404
    assert client.get(f"{API}/999999", headers=headers).status_code == 404


def test_delete_client_without_invoices(
    client: TestClient, headers: dict[str, str], user: User, client_factory: Callable[..., Client]
) -> None:
    acme = client_factory(user)
    assert client.delete(f"{API}/{acme.id}", headers=headers).status_code == 204
    assert client.get(f"{API}/{acme.id}", headers=headers).status_code == 404


def test_delete_client_removes_draft_invoices(
    client: TestClient,
    db: Session,
    headers: dict[str, str],
    user: User,
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> None:
    acme = client_factory(user)
    draft1 = invoice_factory(user, acme)
    draft2 = invoice_factory(user, acme)
    assert client.delete(f"{API}/{acme.id}", headers=headers).status_code == 204
    remaining = db.scalar(
        select(func.count(Invoice.id)).where(Invoice.id.in_([draft1.id, draft2.id]))
    )
    assert remaining == 0
    items = db.scalar(
        select(func.count(InvoiceItem.id)).where(InvoiceItem.invoice_id.in_([draft1.id, draft2.id]))
    )
    assert items == 0


@pytest.mark.parametrize("status", ["sent", "paid", "overdue"])
def test_delete_client_with_non_draft_invoice_is_409(
    client: TestClient,
    db: Session,
    headers: dict[str, str],
    user: User,
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
    status: str,
) -> None:
    acme = client_factory(user)
    draft = invoice_factory(user, acme)
    invoice_factory(user, acme, status=status)
    response = client.delete(f"{API}/{acme.id}", headers=headers)
    assert response.status_code == 409
    assert response.json()["code"] == "CONFLICT"
    # Nothing was deleted.
    assert client.get(f"{API}/{acme.id}", headers=headers).status_code == 200
    assert db.get(Invoice, draft.id) is not None
