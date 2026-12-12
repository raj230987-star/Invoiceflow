"""Shared pytest fixtures for the InvoiceFlow backend.

Environment defaults are set *before* any ``app`` import because ``app.config``
builds ``Settings()`` at import time and requires ``DATABASE_URL`` and ``SECRET_KEY``.

Tests marked ``@pytest.mark.db`` need PostgreSQL. The connection is probed once
per session; when it fails, those tests are skipped (not errored) so the pure
unit tests still run on a machine without a database.
"""

import os
from pathlib import Path


def _test_db_from_env_file() -> str | None:
    """Read only TEST_DATABASE_URL from backend/.env (local dev), if present."""
    env_file = Path(__file__).resolve().parent.parent / ".env"
    if not env_file.is_file():
        return None
    for line in env_file.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key == "TEST_DATABASE_URL" and value.strip():
            return value.strip()
    return None


_DEFAULT_TEST_DB = "postgresql://postgres:postgres@localhost:5432/invoiceflow_test"
os.environ.setdefault("TEST_DATABASE_URL", _test_db_from_env_file() or _DEFAULT_TEST_DB)
# Point the app at the TEST database too, so nothing can touch the dev database.
os.environ.setdefault("DATABASE_URL", os.environ["TEST_DATABASE_URL"])
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-only-0123456789abcdef")
# Never talk to a real SMTP server from the test suite.
os.environ["SMTP_HOST"] = ""

from collections.abc import Callable, Generator, Iterator  # noqa: E402
from datetime import date, timedelta  # noqa: E402
from decimal import Decimal  # noqa: E402
from typing import Any  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import Connection, Engine, create_engine, text  # noqa: E402
from sqlalchemy.orm import Session, sessionmaker  # noqa: E402

from app.auth.jwt import create_access_token  # noqa: E402
from app.auth.passwords import hash_password  # noqa: E402
from app.database import Base, get_db, normalize_database_url  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Client, Invoice, InvoiceStatus, User  # noqa: E402
from app.rate_limit import limiter  # noqa: E402
from app.schemas.invoice import InvoiceCreate  # noqa: E402
from app.services import invoice_service  # noqa: E402

TEST_DATABASE_URL = normalize_database_url(os.environ["TEST_DATABASE_URL"])
DEFAULT_PASSWORD = "Password123!"

_db_status: dict[str, Any] = {"probed": False, "ok": False, "reason": ""}


def _redacted(url: str) -> str:
    """Hide the password in a database URL for log/skip messages."""
    if "@" in url and "://" in url:
        scheme, rest = url.split("://", 1)
        creds, host = rest.rsplit("@", 1)
        user = creds.split(":", 1)[0]
        return f"{scheme}://{user}:***@{host}"
    return url


def _probe_database() -> tuple[bool, str]:
    """Try to connect to the test database once; return (ok, skip reason)."""
    if _db_status["probed"]:
        return _db_status["ok"], _db_status["reason"]
    reason = ""
    ok = False
    try:
        probe = create_engine(TEST_DATABASE_URL, connect_args={"connect_timeout": 3})
        try:
            with probe.connect() as conn:
                conn.execute(text("SELECT 1"))
            ok = True
        finally:
            probe.dispose()
    except Exception as exc:  # noqa: BLE001 - any failure means "not reachable"
        reason = (
            f"PostgreSQL not reachable at {_redacted(TEST_DATABASE_URL)} "
            f"({type(exc).__name__}) - run scripts/setup-db.ps1"
        )
    _db_status.update(probed=True, ok=ok, reason=reason)
    return ok, reason


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line(
        "markers", "db: test needs a reachable PostgreSQL test database (skipped otherwise)"
    )


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    db_items = [item for item in items if item.get_closest_marker("db") is not None]
    if not db_items:
        return
    ok, reason = _probe_database()
    if ok:
        return
    skip = pytest.mark.skip(reason=reason)
    for item in db_items:
        item.add_marker(skip)


# ---------------------------------------------------------------------------
# Rate limiting: disabled for the whole suite; test_rate_limit re-enables it.
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def _disable_rate_limit() -> Iterator[None]:
    limiter.enabled = False
    limiter.reset()
    yield
    limiter.enabled = False
    limiter.reset()


# ---------------------------------------------------------------------------
# Database fixtures (only ever instantiated by @pytest.mark.db tests)
# ---------------------------------------------------------------------------


@pytest.fixture(scope="session")
def db_engine() -> Iterator[Engine]:
    ok, reason = _probe_database()
    if not ok:
        pytest.skip(reason)
    engine = create_engine(TEST_DATABASE_URL)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture
def db_connection(db_engine: Engine) -> Iterator[Connection]:
    connection = db_engine.connect()
    transaction = connection.begin()
    try:
        yield connection
    finally:
        if transaction.is_active:
            transaction.rollback()
        connection.close()


@pytest.fixture
def session_factory(db_connection: Connection) -> sessionmaker[Session]:
    """Sessions bound to the per-test outer transaction; their commits become savepoints."""
    return sessionmaker(
        bind=db_connection,
        join_transaction_mode="create_savepoint",
        autoflush=False,
        expire_on_commit=False,
    )


@pytest.fixture
def db(session_factory: sessionmaker[Session]) -> Iterator[Session]:
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    def _override_get_db() -> Generator[Session, None, None]:
        yield db

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


# ---------------------------------------------------------------------------
# Factories
# ---------------------------------------------------------------------------


@pytest.fixture
def user_factory(db: Session) -> Callable[..., User]:
    counter = {"n": 0}

    def _make(
        email: str | None = None,
        password: str = DEFAULT_PASSWORD,
        full_name: str = "Test User",
        **fields: Any,
    ) -> User:
        counter["n"] += 1
        user = User(
            email=email or f"user{counter['n']}@example.com",
            hashed_password=hash_password(password),
            full_name=full_name,
            **fields,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    return _make


@pytest.fixture
def auth_headers() -> Callable[[User], dict[str, str]]:
    def _headers(user: User) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(user.id)}"}

    return _headers


@pytest.fixture
def user(user_factory: Callable[..., User]) -> User:
    return user_factory(email="owner@example.com", full_name="Owner Person")


@pytest.fixture
def headers(user: User, auth_headers: Callable[[User], dict[str, str]]) -> dict[str, str]:
    return auth_headers(user)


@pytest.fixture
def admin_user(user_factory: Callable[..., User]) -> User:
    return user_factory(email="admin@example.com", full_name="Admin Person", is_admin=True)


@pytest.fixture
def admin_headers(
    admin_user: User, auth_headers: Callable[[User], dict[str, str]]
) -> dict[str, str]:
    return auth_headers(admin_user)


@pytest.fixture
def client_factory(db: Session) -> Callable[..., Client]:
    counter = {"n": 0}

    def _make(user: User, name: str | None = None, **fields: Any) -> Client:
        counter["n"] += 1
        values: dict[str, Any] = {
            "name": name or f"Client {counter['n']}",
            "email": f"client{counter['n']}@example.com",
        }
        values.update(fields)
        row = Client(user_id=user.id, **values)
        db.add(row)
        db.commit()
        db.refresh(row)
        return row

    return _make


@pytest.fixture
def invoice_factory(db: Session) -> Callable[..., Invoice]:
    """Create invoices through ``invoice_service`` so numbering and totals are real."""

    def _make(
        user: User,
        client: Client,
        *,
        items: list[dict[str, Any]] | None = None,
        issue_date: date | None = None,
        due_date: date | None = None,
        tax_rate: Decimal | str | None = None,
        status: str | None = None,
        notes: str | None = None,
    ) -> Invoice:
        issue = issue_date or date.today()
        payload = InvoiceCreate(
            client_id=client.id,
            issue_date=issue,
            due_date=due_date,
            tax_rate=Decimal(str(tax_rate)) if tax_rate is not None else None,
            notes=notes,
            items=items or [{"description": "Work", "quantity": "1", "unit_price": "100.00"}],
        )
        invoice = invoice_service.create_invoice(db, user.id, payload)
        if status in ("sent", "paid", "overdue"):
            invoice = invoice_service.change_status(db, user.id, invoice.id, InvoiceStatus.sent)
            # A past due date makes the read-time sweep flip it to overdue already.
            if status == "overdue" and invoice.status != InvoiceStatus.overdue:
                invoice = invoice_service.change_status(
                    db, user.id, invoice.id, InvoiceStatus.overdue
                )
            elif status == "paid":
                invoice = invoice_service.change_status(db, user.id, invoice.id, InvoiceStatus.paid)
        return invoice

    return _make


@pytest.fixture
def past() -> Callable[[int], date]:
    def _past(days: int) -> date:
        return date.today() - timedelta(days=days)

    return _past
