"""slowapi limits on register (5/min) and login (10/min) (needs PostgreSQL)."""

import pytest
from fastapi.testclient import TestClient

from app.rate_limit import limiter

pytestmark = pytest.mark.db


@pytest.fixture
def rate_limited() -> None:
    # The autouse conftest fixture disables the limiter and resets it after the test.
    limiter.reset()
    limiter.enabled = True


def test_login_rate_limit_returns_429(client: TestClient, rate_limited: None) -> None:
    form = {"username": "nobody@example.com", "password": "WrongPassword1"}
    for _ in range(10):
        assert client.post("/api/v1/auth/login", data=form).status_code == 401
    assert client.post("/api/v1/auth/login", data=form).status_code == 429


def test_register_rate_limit_returns_429(client: TestClient, rate_limited: None) -> None:
    for i in range(5):
        response = client.post(
            "/api/v1/auth/register",
            json={"email": f"rl{i}@example.com", "password": "Secret123!", "full_name": "R"},
        )
        assert response.status_code == 201, response.text
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "rl-last@example.com", "password": "Secret123!", "full_name": "R"},
    )
    assert response.status_code == 429


def test_limiter_disabled_by_default_in_tests(client: TestClient) -> None:
    form = {"username": "nobody@example.com", "password": "WrongPassword1"}
    for _ in range(12):
        assert client.post("/api/v1/auth/login", data=form).status_code == 401
