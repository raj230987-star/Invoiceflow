"""``python -m app.scripts.create_admin <email>`` (needs PostgreSQL)."""

from collections.abc import Callable

import pytest
from sqlalchemy.orm import Session, sessionmaker

from app.models import User
from app.scripts import create_admin

pytestmark = pytest.mark.db


@pytest.fixture(autouse=True)
def _script_uses_test_session(
    monkeypatch: pytest.MonkeyPatch, session_factory: sessionmaker[Session]
) -> None:
    monkeypatch.setattr(create_admin, "SessionLocal", session_factory)


def test_promotes_existing_user(db: Session, user_factory: Callable[..., User]) -> None:
    target = user_factory(email="boss@example.com")
    assert target.is_admin is False
    assert create_admin.main(["  BOSS@example.com "]) == 0
    db.expire_all()
    assert db.get(User, target.id).is_admin is True
    # Running it again is idempotent.
    assert create_admin.main(["boss@example.com"]) == 0


def test_missing_user_exits_with_1(caplog: pytest.LogCaptureFixture) -> None:
    assert create_admin.main(["ghost@example.com"]) == 1
    assert "ghost@example.com" in caplog.text


def test_promote_to_admin_returns_bool(user_factory: Callable[..., User]) -> None:
    user_factory(email="x@example.com")
    assert create_admin.promote_to_admin("x@example.com") is True
    assert create_admin.promote_to_admin("nobody@example.com") is False


def test_email_argument_is_required() -> None:
    with pytest.raises(SystemExit) as exc:
        create_admin.main([])
    assert exc.value.code == 2
