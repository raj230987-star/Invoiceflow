"""Business rule 2: server-side totals with ROUND_HALF_UP (pure, no database)."""

from dataclasses import dataclass
from decimal import Decimal

import pytest

from app.services.invoice_service import calculate_totals, quantize_money


@dataclass
class Line:
    quantity: Decimal
    unit_price: Decimal


def line(quantity: str, unit_price: str) -> Line:
    return Line(Decimal(quantity), Decimal(unit_price))


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("0.005", "0.01"),
        ("0.004", "0.00"),
        ("1.005", "1.01"),
        ("2.675", "2.68"),
        ("10", "10.00"),
        ("0.015", "0.02"),
        ("-0.005", "-0.01"),
    ],
)
def test_quantize_money_rounds_half_up(value: str, expected: str) -> None:
    assert quantize_money(Decimal(value)) == Decimal(expected)
    assert str(quantize_money(Decimal(value))) == expected


def test_empty_items_give_zero_totals() -> None:
    amounts, subtotal, tax, total = calculate_totals([], Decimal("19"))
    assert amounts == []
    assert subtotal == Decimal("0.00")
    assert tax == Decimal("0.00")
    assert total == Decimal("0.00")


def test_tax_19_percent_on_201_31() -> None:
    # 201.31 * 0.19 = 38.2489 -> 38.25
    amounts, subtotal, tax, total = calculate_totals([line("1", "201.31")], Decimal("19"))
    assert amounts == [Decimal("201.31")]
    assert subtotal == Decimal("201.31")
    assert tax == Decimal("38.25")
    assert total == Decimal("239.56")


def test_tax_half_cent_rounds_up() -> None:
    # 0.50 * 1% = 0.005 -> 0.01 (banker's rounding would give 0.00)
    _, subtotal, tax, total = calculate_totals([line("1", "0.50")], Decimal("1"))
    assert subtotal == Decimal("0.50")
    assert tax == Decimal("0.01")
    assert total == Decimal("0.51")


def test_line_amount_rounding_half_up() -> None:
    # 0.5 * 0.01 = 0.005 -> 0.01 ; 1.5 * 0.33 = 0.495 -> 0.50
    amounts, subtotal, _, _ = calculate_totals(
        [line("0.5", "0.01"), line("1.5", "0.33")], Decimal("0")
    )
    assert amounts == [Decimal("0.01"), Decimal("0.50")]
    assert subtotal == Decimal("0.51")


def test_multiple_items_and_tax() -> None:
    items = [line("2", "50.00"), line("3", "19.99"), line("0.25", "100")]
    amounts, subtotal, tax, total = calculate_totals(items, Decimal("7.5"))
    assert amounts == [Decimal("100.00"), Decimal("59.97"), Decimal("25.00")]
    assert subtotal == Decimal("184.97")
    # 184.97 * 7.5 / 100 = 13.872750 -> 13.87
    assert tax == Decimal("13.87")
    assert total == Decimal("198.84")


def test_zero_tax_and_hundred_percent_tax() -> None:
    _, subtotal, tax, total = calculate_totals([line("1", "10.00")], Decimal("0"))
    assert (subtotal, tax, total) == (Decimal("10.00"), Decimal("0.00"), Decimal("10.00"))
    _, _, tax, total = calculate_totals([line("1", "10.00")], Decimal("100"))
    assert (tax, total) == (Decimal("10.00"), Decimal("20.00"))


def test_results_always_have_two_decimal_places() -> None:
    amounts, subtotal, tax, total = calculate_totals([line("3", "3")], Decimal("10"))
    for value in (*amounts, subtotal, tax, total):
        assert value.as_tuple().exponent == -2


def test_accepts_pydantic_line_items() -> None:
    from app.schemas.invoice import InvoiceItemIn

    items = [InvoiceItemIn(description="A", quantity=Decimal("2"), unit_price=Decimal("1.25"))]
    amounts, subtotal, tax, total = calculate_totals(items, Decimal("20"))
    assert amounts == [Decimal("2.50")]
    assert (subtotal, tax, total) == (Decimal("2.50"), Decimal("0.50"), Decimal("3.00"))
