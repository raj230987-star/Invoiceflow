"""Dashboard API: stats, revenue, recent invoices, status breakdown (needs PostgreSQL)."""

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Client, Invoice, User
from app.services.dashboard_service import get_revenue, last_n_months

pytestmark = pytest.mark.db

API = "/api/v1/dashboard"
TODAY = date.today()
FUTURE = TODAY + timedelta(days=30)


def _items(amount: str) -> list[dict]:
    return [{"description": "Work", "quantity": "1", "unit_price": amount}]


@pytest.fixture
def seeded(
    user: User,
    user_factory: Callable[..., User],
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> dict[str, Invoice]:
    acme = client_factory(user, name="Acme")
    client_factory(user, name="Beta")
    data = {
        "draft": invoice_factory(user, acme, items=_items("10.00"), due_date=FUTURE),
        "sent": invoice_factory(user, acme, items=_items("100.00"), due_date=FUTURE, status="sent"),
        "paid": invoice_factory(
            user, acme, items=_items("201.31"), tax_rate="19", due_date=FUTURE, status="paid"
        ),
        "overdue": invoice_factory(
            user,
            acme,
            items=_items("50.00"),
            issue_date=TODAY - timedelta(days=20),
            due_date=TODAY - timedelta(days=5),
            status="sent",  # the read-time sweep flips it to overdue
        ),
    }
    # Another user's data must never leak into these numbers.
    other = user_factory(email="other@example.com")
    invoice_factory(other, client_factory(other), items=_items("9999.00"), status="paid")
    return data


def test_stats(client: TestClient, headers: dict[str, str], seeded: dict[str, Invoice]) -> None:
    response = client.get(f"{API}/stats", headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert Decimal(body["total_invoiced"]) == Decimal("389.56")  # 100 + 239.56 + 50
    assert Decimal(body["total_paid"]) == Decimal("239.56")
    assert Decimal(body["outstanding"]) == Decimal("150.00")
    assert body["overdue_count"] == 1
    assert Decimal(body["overdue_amount"]) == Decimal("50.00")
    assert body["client_count"] == 2
    assert body["currency"] == "USD"


def test_stats_empty_user(client: TestClient, headers: dict[str, str]) -> None:
    body = client.get(f"{API}/stats", headers=headers).json()
    assert Decimal(body["total_invoiced"]) == 0
    assert body["overdue_count"] == 0
    assert body["client_count"] == 0


def test_revenue_endpoint_is_12_zero_filled_months(
    client: TestClient, headers: dict[str, str], seeded: dict[str, Invoice]
) -> None:
    response = client.get(f"{API}/revenue", headers=headers)
    assert response.status_code == 200
    points = response.json()
    assert [p["month"] for p in points] == last_n_months(12, TODAY)
    # Paid "now": PostgreSQL buckets by its session time zone, so near a month boundary
    # the bucket may be the UTC month or the local month.
    by_month = {p["month"]: Decimal(p["paid"]) for p in points}
    non_zero = [month for month, paid in by_month.items() if paid]
    assert len(non_zero) == 1
    assert non_zero[0] in {datetime.now(UTC).strftime("%Y-%m"), TODAY.strftime("%Y-%m")}
    assert by_month[non_zero[0]] == Decimal("239.56")
    assert sum(by_month.values()) == Decimal("239.56")


def test_revenue_buckets_by_paid_at_month(
    db: Session, user: User, seeded: dict[str, Invoice]
) -> None:
    paid = db.get(Invoice, seeded["paid"].id)
    paid.paid_at = datetime(2026, 3, 15, 12, 0, tzinfo=UTC)
    db.commit()

    points = get_revenue(db, user.id, today=date(2026, 6, 1))
    assert len(points) == 12
    assert points[0].month == "2025-07" and points[-1].month == "2026-06"
    by_month = {p.month: p.paid for p in points}
    assert by_month["2026-03"] == Decimal("239.56")
    assert sum(by_month.values()) == Decimal("239.56")

    # Outside the 12-month window it no longer counts.
    later = get_revenue(db, user.id, today=date(2027, 4, 1))
    assert sum(p.paid for p in later) == 0


def test_recent_returns_five_newest(
    client: TestClient,
    headers: dict[str, str],
    user: User,
    client_factory: Callable[..., Client],
    invoice_factory: Callable[..., Invoice],
) -> None:
    acme = client_factory(user, name="Acme")
    created = [invoice_factory(user, acme) for _ in range(7)]
    response = client.get(f"{API}/recent", headers=headers)
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 5
    assert [r["id"] for r in rows] == [inv.id for inv in reversed(created)][:5]
    assert rows[0]["client_name"] == "Acme"
    assert rows[0]["invoice_number"] == "INV-0007"


def test_status_breakdown(
    client: TestClient, headers: dict[str, str], seeded: dict[str, Invoice]
) -> None:
    response = client.get(f"{API}/status-breakdown", headers=headers)
    assert response.status_code == 200
    rows = response.json()
    assert [r["status"] for r in rows] == ["draft", "sent", "paid", "overdue"]
    by_status = {r["status"]: (r["count"], Decimal(r["total"])) for r in rows}
    assert by_status == {
        "draft": (1, Decimal("10.00")),
        "sent": (1, Decimal("100.00")),
        "paid": (1, Decimal("239.56")),
        "overdue": (1, Decimal("50.00")),
    }


def test_status_breakdown_empty_is_zero_filled(client: TestClient, headers: dict[str, str]) -> None:
    rows = client.get(f"{API}/status-breakdown", headers=headers).json()
    assert len(rows) == 4
    assert all(r["count"] == 0 and Decimal(r["total"]) == 0 for r in rows)


def test_dashboard_requires_auth(client: TestClient) -> None:
    for path in ("stats", "revenue", "recent", "status-breakdown"):
        assert client.get(f"{API}/{path}").status_code == 401
