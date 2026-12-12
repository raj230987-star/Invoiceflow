"""Invoices API: totals, numbering, defaults, edits, status, overdue, PDF, send (needs Postgres)."""

import logging
from collections.abc import Callable
from datetime import date, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Client, Invoice, InvoiceStatus, User
from app.services.overdue import mark_overdue

pytestmark = pytest.mark.db

API = "/api/v1/invoices"
TODAY = date.today()


def _payload(client_id: int, **overrides: object) -> dict:
    body: dict = {
        "client_id": client_id,
        "issue_date": TODAY.isoformat(),
        "items": [
            {"description": "Design", "quantity": "2", "unit_price": "50.00"},
            {"description": "Hosting", "quantity": "1", "unit_price": "101.31"},
        ],
    }
    body.update(overrides)
    return body


@pytest.fixture
def acme(user: User, client_factory: Callable[..., Client]) -> Client:
    return client_factory(user, name="Acme")


# --- create ---------------------------------------------------------------------


def test_create_computes_totals_on_server_and_ignores_client_totals(
    client: TestClient, headers: dict[str, str], acme: Client
) -> None:
    payload = _payload(
        acme.id,
        tax_rate="19",
        subtotal="1.00",
        tax_amount="1.00",
        total="1.00",
        status="paid",
        invoice_number="HACK-1",
    )
    payload["items"][0]["amount"] = "999.99"
    response = client.post(API, headers=headers, json=payload)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["subtotal"] == "201.31"
    assert body["tax_rate"] == "19.00"
    assert body["tax_amount"] == "38.25"
    assert body["total"] == "239.56"
    assert body["status"] == "draft"
    assert body["invoice_number"] == "INV-0001"
    assert [i["amount"] for i in body["items"]] == ["100.00", "101.31"]
    assert [i["position"] for i in body["items"]] == [0, 1]
    assert body["client"]["id"] == acme.id
    assert body["sent_at"] is None and body["paid_at"] is None


def test_numbering_is_sequential_per_user_and_independent(
    client: TestClient,
    headers: dict[str, str],
    acme: Client,
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
    auth_headers: Callable[[User], dict[str, str]],
) -> None:
    numbers = [
        client.post(API, headers=headers, json=_payload(acme.id)).json()["invoice_number"]
        for _ in range(2)
    ]
    assert numbers == ["INV-0001", "INV-0002"]

    other = user_factory(email="other@example.com")
    other_client = client_factory(other)
    other_body = client.post(
        API, headers=auth_headers(other), json=_payload(other_client.id)
    ).json()
    assert other_body["invoice_number"] == "INV-0001"

    third = client.post(API, headers=headers, json=_payload(acme.id)).json()
    assert third["invoice_number"] == "INV-0003"


def test_numbering_continues_after_delete(
    client: TestClient, headers: dict[str, str], acme: Client
) -> None:
    first = client.post(API, headers=headers, json=_payload(acme.id)).json()
    assert client.delete(f"{API}/{first['id']}", headers=headers).status_code == 204
    second = client.post(API, headers=headers, json=_payload(acme.id)).json()
    assert second["invoice_number"] == "INV-0002"


def test_defaults_come_from_user_settings(
    client: TestClient,
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
    auth_headers: Callable[[User], dict[str, str]],
) -> None:
    owner = user_factory(
        email="eu@example.com",
        default_currency="EUR",
        default_tax_rate=Decimal("19.00"),
        payment_terms_days=30,
    )
    customer = client_factory(owner)
    issue = date(2026, 1, 10)
    body = client.post(
        API,
        headers=auth_headers(owner),
        json=_payload(customer.id, issue_date=issue.isoformat()),
    ).json()
    assert body["currency"] == "EUR"
    assert body["tax_rate"] == "19.00"
    assert body["due_date"] == (issue + timedelta(days=30)).isoformat()
    assert body["tax_amount"] == "38.25"

    explicit = client.post(
        API,
        headers=auth_headers(owner),
        json=_payload(
            customer.id, issue_date=issue.isoformat(), due_date="2026-01-12", tax_rate="0"
        ),
    ).json()
    assert explicit["tax_rate"] == "0.00"
    assert explicit["tax_amount"] == "0.00"
    assert explicit["due_date"] == "2026-01-12"


def test_due_date_before_issue_date_is_422(
    client: TestClient, headers: dict[str, str], acme: Client
) -> None:
    response = client.post(
        API, headers=headers, json=_payload(acme.id, issue_date="2026-02-01", due_date="2026-01-31")
    )
    assert response.status_code == 422


@pytest.mark.parametrize(
    "overrides",
    [
        {"items": []},
        {"items": [{"description": "x", "quantity": "0", "unit_price": "1"}]},
        {"items": [{"description": "x", "quantity": "1", "unit_price": "-1"}]},
        {"items": [{"description": "", "quantity": "1", "unit_price": "1"}]},
        {"tax_rate": "101"},
        {"tax_rate": "-1"},
    ],
)
def test_create_validation_422(
    client: TestClient, headers: dict[str, str], acme: Client, overrides: dict
) -> None:
    assert client.post(API, headers=headers, json=_payload(acme.id, **overrides)).status_code == 422


def test_create_with_other_users_client_is_404(
    client: TestClient,
    headers: dict[str, str],
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
) -> None:
    foreign = client_factory(user_factory(email="other@example.com"))
    assert client.post(API, headers=headers, json=_payload(foreign.id)).status_code == 404
    assert client.post(API, headers=headers, json=_payload(999999)).status_code == 404


def test_create_failure_does_not_consume_a_number(
    client: TestClient, headers: dict[str, str], acme: Client
) -> None:
    assert client.post(API, headers=headers, json=_payload(999999)).status_code == 404
    assert (
        client.post(API, headers=headers, json=_payload(acme.id)).json()["invoice_number"]
        == "INV-0001"
    )


# --- read / ownership -----------------------------------------------------------


def test_get_invoice_and_cross_user_404(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
    user_factory: Callable[..., User],
    auth_headers: Callable[[User], dict[str, str]],
) -> None:
    invoice = invoice_factory(user, acme)
    response = client.get(f"{API}/{invoice.id}", headers=headers)
    assert response.status_code == 200
    assert response.json()["client"]["name"] == "Acme"
    assert len(response.json()["items"]) == 1

    intruder = auth_headers(user_factory(email="intruder@example.com"))
    url = f"{API}/{invoice.id}"
    assert client.get(url, headers=intruder).status_code == 404
    assert client.put(url, headers=intruder, json={"notes": "x"}).status_code == 404
    assert client.delete(url, headers=intruder).status_code == 404
    assert (
        client.patch(f"{url}/status", headers=intruder, json={"status": "sent"}).status_code == 404
    )
    assert client.get(f"{url}/pdf", headers=intruder).status_code == 404
    assert client.post(f"{url}/send", headers=intruder).status_code == 404
    assert client.get(API, headers=intruder).json()["total"] == 0


def test_requires_auth(client: TestClient) -> None:
    assert client.get(API).status_code == 401
    assert client.post(API, json={}).status_code == 401


# --- update / delete ------------------------------------------------------------


def test_update_draft_replaces_items_and_recalculates(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme, tax_rate="10")
    other_client = client_factory(user, name="Beta")
    response = client.put(
        f"{API}/{invoice.id}",
        headers=headers,
        json={
            "client_id": other_client.id,
            "notes": "Updated",
            "items": [
                {"description": "A", "quantity": "3", "unit_price": "10.00"},
                {"description": "B", "quantity": "1", "unit_price": "0.05"},
            ],
            "total": "1.00",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["client_id"] == other_client.id
    assert body["notes"] == "Updated"
    assert [i["description"] for i in body["items"]] == ["A", "B"]
    assert body["subtotal"] == "30.05"
    assert body["tax_amount"] == "3.01"  # 3.005 -> 3.01
    assert body["total"] == "33.06"
    assert body["invoice_number"] == invoice.invoice_number


def test_update_tax_rate_only_recalculates(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(
        user, acme, items=[{"description": "x", "quantity": "1", "unit_price": "201.31"}]
    )
    body = client.put(f"{API}/{invoice.id}", headers=headers, json={"tax_rate": "19"}).json()
    assert (body["tax_amount"], body["total"]) == ("38.25", "239.56")
    assert len(body["items"]) == 1


def test_update_dates_validation(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme, issue_date=date(2026, 1, 1), due_date=date(2026, 1, 15))
    # Only moving the issue date past the stored due date is caught in the service.
    response = client.put(f"{API}/{invoice.id}", headers=headers, json={"issue_date": "2026-02-01"})
    assert response.status_code == 422
    assert client.put(f"{API}/{invoice.id}", headers=headers, json={"items": []}).status_code == 422


def test_update_with_other_users_client_is_404(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
) -> None:
    invoice = invoice_factory(user, acme)
    foreign = client_factory(user_factory(email="other@example.com"))
    response = client.put(f"{API}/{invoice.id}", headers=headers, json={"client_id": foreign.id})
    assert response.status_code == 404


@pytest.mark.parametrize("status", ["sent", "paid", "overdue"])
def test_update_and_delete_non_draft_is_409(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
    status: str,
) -> None:
    invoice = invoice_factory(user, acme, status=status)
    assert (
        client.put(f"{API}/{invoice.id}", headers=headers, json={"notes": "x"}).status_code == 409
    )
    assert client.delete(f"{API}/{invoice.id}", headers=headers).status_code == 409
    assert client.get(f"{API}/{invoice.id}", headers=headers).status_code == 200


def test_delete_draft(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme)
    assert client.delete(f"{API}/{invoice.id}", headers=headers).status_code == 204
    assert client.get(f"{API}/{invoice.id}", headers=headers).status_code == 404


# --- status transitions ---------------------------------------------------------


def _patch(client: TestClient, headers: dict[str, str], invoice_id: int, status: str):
    return client.patch(f"{API}/{invoice_id}/status", headers=headers, json={"status": status})


def test_valid_transitions_set_timestamps(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme, due_date=TODAY + timedelta(days=10))
    sent = _patch(client, headers, invoice.id, "sent")
    assert sent.status_code == 200, sent.text
    assert sent.json()["status"] == "sent"
    assert sent.json()["sent_at"] is not None
    assert sent.json()["paid_at"] is None

    paid = _patch(client, headers, invoice.id, "paid")
    assert paid.status_code == 200
    assert paid.json()["status"] == "paid"
    assert paid.json()["paid_at"] is not None


def test_sent_to_overdue_to_paid(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme, status="sent", due_date=TODAY + timedelta(days=10))
    assert _patch(client, headers, invoice.id, "overdue").json()["status"] == "overdue"
    paid = _patch(client, headers, invoice.id, "paid")
    assert paid.status_code == 200
    assert paid.json()["paid_at"] is not None


@pytest.mark.parametrize(
    ("start", "target"),
    [
        ("draft", "paid"),
        ("draft", "overdue"),
        ("draft", "draft"),
        ("sent", "draft"),
        ("sent", "sent"),
        ("paid", "sent"),
        ("paid", "draft"),
        ("paid", "overdue"),
        ("overdue", "sent"),
        ("overdue", "draft"),
    ],
)
def test_invalid_transitions_are_409(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
    start: str,
    target: str,
) -> None:
    invoice = invoice_factory(
        user,
        acme,
        status=start if start != "draft" else None,
        due_date=TODAY + timedelta(days=10),
    )
    response = _patch(client, headers, invoice.id, target)
    assert response.status_code == 409, response.text
    assert client.get(f"{API}/{invoice.id}", headers=headers).json()["status"] == start


def test_unknown_status_value_is_422(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme)
    assert _patch(client, headers, invoice.id, "cancelled").status_code == 422


# --- overdue sweep (rule 7) ----------------------------------------------------


def test_overdue_sweep_on_read(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    past_issue = TODAY - timedelta(days=30)
    invoice = invoice_factory(
        user, acme, issue_date=past_issue, due_date=TODAY - timedelta(days=1), status="sent"
    )
    assert client.get(f"{API}/{invoice.id}", headers=headers).json()["status"] == "overdue"
    listing = client.get(API, headers=headers, params={"status": "overdue"}).json()
    assert [i["id"] for i in listing["items"]] == [invoice.id]


def test_overdue_sweep_ignores_drafts_due_today_and_other_users(
    db: Session,
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
) -> None:
    due_today = invoice_factory(user, acme, due_date=TODAY, status="sent")
    draft = invoice_factory(
        user, acme, issue_date=TODAY - timedelta(days=5), due_date=TODAY - timedelta(days=1)
    )
    other = user_factory(email="other@example.com")
    other_sent = invoice_factory(other, client_factory(other), due_date=TODAY, status="sent")

    assert mark_overdue(db, user.id, today=TODAY) == 0
    # A week later, only this user's sent invoice flips.
    assert mark_overdue(db, user.id, today=TODAY + timedelta(days=7)) == 1
    db.expire_all()
    assert db.get(Invoice, due_today.id).status == InvoiceStatus.overdue
    assert db.get(Invoice, draft.id).status == InvoiceStatus.draft
    assert db.get(Invoice, other_sent.id).status == InvoiceStatus.sent


# --- list filters ---------------------------------------------------------------


def test_list_filters(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> None:
    beta = client_factory(user, name="Beta")
    jan = invoice_factory(user, acme, issue_date=date(2026, 1, 10), due_date=date(2099, 1, 1))
    feb = invoice_factory(
        user, beta, issue_date=date(2026, 2, 10), due_date=date(2099, 1, 1), status="sent"
    )
    mar = invoice_factory(
        user, acme, issue_date=date(2026, 3, 10), due_date=date(2099, 1, 1), status="paid"
    )

    def ids(**params: object) -> list[int]:
        response = client.get(API, headers=headers, params=params)
        assert response.status_code == 200, response.text
        return [item["id"] for item in response.json()["items"]]

    assert ids() == [mar.id, feb.id, jan.id]  # newest issue date first
    assert ids(status="draft") == [jan.id]
    assert ids(status="sent") == [feb.id]
    assert ids(status="paid") == [mar.id]
    assert ids(client_id=acme.id) == [mar.id, jan.id]
    assert ids(client_id=beta.id) == [feb.id]
    assert ids(date_from="2026-02-01") == [mar.id, feb.id]
    assert ids(date_to="2026-02-10") == [feb.id, jan.id]
    assert ids(date_from="2026-02-01", date_to="2026-02-28") == [feb.id]
    assert ids(status="sent", client_id=acme.id) == []

    listing = client.get(API, headers=headers, params={"page_size": 2}).json()
    assert listing["total"] == 3 and len(listing["items"]) == 2
    assert listing["items"][0]["client_name"] == "Acme"
    assert "items" not in listing["items"][0]
    assert client.get(API, headers=headers, params={"status": "bogus"}).status_code == 422


# --- PDF & send -----------------------------------------------------------------


def test_pdf_download(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme)
    response = client.get(f"{API}/{invoice.id}/pdf", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment")
    assert "INV-0001.pdf" in disposition
    assert response.content.startswith(b"%PDF")


def test_send_in_log_mode_moves_draft_to_sent(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
    caplog: pytest.LogCaptureFixture,
) -> None:
    invoice = invoice_factory(user, acme, due_date=TODAY + timedelta(days=14))
    with caplog.at_level(logging.INFO, logger="app.services.email_service"):
        response = client.post(f"{API}/{invoice.id}/send", headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "sent"
    assert body["sent_at"] is not None
    assert acme.email in caplog.text
    assert "INV-0001.pdf" in caplog.text


def test_send_paid_invoice_keeps_status(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    acme: Client,
    invoice_factory: Callable[..., Invoice],
) -> None:
    invoice = invoice_factory(user, acme, status="paid", due_date=TODAY + timedelta(days=14))
    response = client.post(f"{API}/{invoice.id}/send", headers=headers)
    assert response.status_code == 200
    assert response.json()["status"] == "paid"
