"""``dashboard_service.last_n_months`` (pure, no database)."""

from datetime import date

from app.services.dashboard_service import last_n_months


def test_twelve_months_ending_in_current_month() -> None:
    months = last_n_months(12, date(2026, 6, 15))
    assert len(months) == 12
    assert len(set(months)) == 12
    assert months[0] == "2025-07"
    assert months[-1] == "2026-06"


def test_crosses_year_boundary_in_order() -> None:
    assert last_n_months(3, date(2026, 1, 31)) == ["2025-11", "2025-12", "2026-01"]
    assert last_n_months(2, date(2026, 12, 1)) == ["2026-11", "2026-12"]


def test_months_are_sorted_oldest_first() -> None:
    months = last_n_months(12, date(2026, 3, 1))
    assert months == sorted(months)
    assert "2025-04" in months and "2026-03" in months
    assert "2025-03" not in months


def test_zero_months_is_empty() -> None:
    assert last_n_months(0, date(2026, 5, 5)) == []


def test_single_month() -> None:
    assert last_n_months(1, date(2026, 2, 28)) == ["2026-02"]


def test_format_is_zero_padded() -> None:
    for month in last_n_months(24, date(2026, 12, 12)):
        year, mm = month.split("-")
        assert len(year) == 4 and len(mm) == 2
        assert 1 <= int(mm) <= 12
