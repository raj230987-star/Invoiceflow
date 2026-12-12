"""Settings parsing and database URL normalisation (pure, no database)."""

import pytest

from app.config import Settings
from app.database import normalize_database_url

REQUIRED = {"DATABASE_URL": "postgresql://u:p@localhost/db", "SECRET_KEY": "k" * 40}


def _settings(**overrides: object) -> Settings:
    return Settings(_env_file=None, **{**REQUIRED, **overrides})  # type: ignore[arg-type]


def test_allowed_origins_comma_separated_string() -> None:
    settings = _settings(ALLOWED_ORIGINS=" http://a.test , http://b.test,, ")
    assert settings.ALLOWED_ORIGINS == ["http://a.test", "http://b.test"]


def test_allowed_origins_json_list() -> None:
    settings = _settings(ALLOWED_ORIGINS='["http://a.test", "http://b.test"]')
    assert settings.ALLOWED_ORIGINS == ["http://a.test", "http://b.test"]


def test_allowed_origins_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    settings = Settings(_env_file=None)  # type: ignore[call-arg]
    assert settings.ALLOWED_ORIGINS == ["http://localhost:5173", "http://127.0.0.1:5173"]


def test_allowed_origins_list_passthrough_and_default() -> None:
    assert _settings(ALLOWED_ORIGINS=["http://x.test"]).ALLOWED_ORIGINS == ["http://x.test"]
    assert _settings().ALLOWED_ORIGINS == ["http://localhost:5173"]


def test_required_settings_have_no_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("SECRET_KEY", raising=False)
    with pytest.raises(Exception):  # noqa: B017 - pydantic ValidationError
        Settings(_env_file=None)  # type: ignore[call-arg]


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("postgresql://u:p@h:5432/db", "postgresql+psycopg://u:p@h:5432/db"),
        ("postgres://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
        ("postgresql+psycopg://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
        ("postgresql+psycopg2://u:p@h/db", "postgresql+psycopg2://u:p@h/db"),
        ("sqlite:///./x.db", "sqlite:///./x.db"),
    ],
)
def test_normalize_database_url(url: str, expected: str) -> None:
    assert normalize_database_url(url) == expected


@pytest.mark.parametrize("bad", ["short", "change-me-to-a-long-random-string", "x" * 31])
def test_secret_key_must_be_long_and_not_a_placeholder(bad: str) -> None:
    with pytest.raises(Exception):  # noqa: B017 - pydantic ValidationError
        _settings(SECRET_KEY=bad)
    assert _settings(SECRET_KEY="y" * 32).SECRET_KEY == "y" * 32
