"""Business rule 6: allowed status transitions (pure, no database)."""

from datetime import date
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.exceptions import ConflictError
from app.models import Invoice, InvoiceStatus
from app.schemas.invoice import InvoiceCreate, InvoiceUpdate
from app.services.invoice_service import ALLOWED_TRANSITIONS, _apply_status

S = InvoiceStatus

EXPECTED = {
    S.draft: {S.sent},
    S.sent: {S.paid, S.overdue},
    S.overdue: {S.paid},
    S.paid: set(),
}


def test_allowed_transitions_match_rule_6() -> None:
    assert set(ALLOWED_TRANSITIONS) == set(InvoiceStatus)
    assert {k: set(v) for k, v in ALLOWED_TRANSITIONS.items()} == EXPECTED


ALL_PAIRS = [(a, b) for a in InvoiceStatus for b in InvoiceStatus]


def _invoice(status: InvoiceStatus) -> Invoice:
    return Invoice(status=status, sent_at=None, paid_at=None)


@pytest.mark.parametrize(("current", "target"), ALL_PAIRS)
def test_apply_status_enforces_transitions(current: InvoiceStatus, target: InvoiceStatus) -> None:
    invoice = _invoice(current)
    if target in EXPECTED[current]:
        _apply_status(invoice, target)
        assert invoice.status == target
    else:
        with pytest.raises(ConflictError) as exc:
            _apply_status(invoice, target)
        assert exc.value.status_code == 409
        assert invoice.status == current


def test_timestamps_set_on_sent_and_paid() -> None:
    invoice = _invoice(S.draft)
    _apply_status(invoice, S.sent)
    assert invoice.sent_at is not None and invoice.paid_at is None
    _apply_status(invoice, S.paid)
    assert invoice.paid_at is not None

    overdue = _invoice(S.sent)
    _apply_status(overdue, S.overdue)
    assert overdue.paid_at is None
    _apply_status(overdue, S.paid)
    assert overdue.paid_at is not None


ITEM = {"description": "x", "quantity": "1", "unit_price": "1"}


def test_create_schema_rejects_due_before_issue() -> None:
    with pytest.raises(ValidationError):
        InvoiceCreate(
            client_id=1, issue_date=date(2026, 2, 1), due_date=date(2026, 1, 31), items=[ITEM]
        )
    ok = InvoiceCreate(client_id=1, issue_date=date(2026, 2, 1), items=[ITEM])
    assert ok.due_date is None and ok.tax_rate is None


def test_create_schema_validates_items_and_tax() -> None:
    with pytest.raises(ValidationError):
        InvoiceCreate(client_id=1, issue_date=date(2026, 1, 1), items=[])
    with pytest.raises(ValidationError):
        InvoiceCreate(
            client_id=1,
            issue_date=date(2026, 1, 1),
            items=[{**ITEM, "quantity": "0"}],
        )
    with pytest.raises(ValidationError):
        InvoiceCreate(
            client_id=1, issue_date=date(2026, 1, 1), tax_rate=Decimal("100.01"), items=[ITEM]
        )


def test_update_schema_dates() -> None:
    with pytest.raises(ValidationError):
        InvoiceUpdate(issue_date=date(2026, 2, 1), due_date=date(2026, 1, 1))
    assert InvoiceUpdate(due_date=date(2026, 1, 1)).issue_date is None
