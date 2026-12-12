"""``GET /health`` and app wiring (no database)."""

from fastapi.testclient import TestClient

from app.main import API_PREFIX, app


def test_health() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_all_routers_mounted_under_api_v1() -> None:
    paths = set(app.openapi()["paths"])
    for expected in (
        "/auth/login",
        "/auth/register",
        "/clients",
        "/invoices",
        "/invoices/{invoice_id}/pdf",
        "/dashboard/stats",
        "/dashboard/revenue",
        "/admin/users",
    ):
        assert f"{API_PREFIX}{expected}" in paths


def test_protected_route_without_token_is_401() -> None:
    # The bearer scheme rejects the request before any DB session is used.
    with TestClient(app) as client:
        response = client.get(f"{API_PREFIX}/auth/me")
    assert response.status_code == 401


def test_invalid_token_is_401_with_error_shape() -> None:
    # get_db is a lazy generator: SessionLocal() does not connect until a query runs,
    # and token decoding fails first.
    with TestClient(app) as client:
        response = client.get(f"{API_PREFIX}/auth/me", headers={"Authorization": "Bearer garbage"})
    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHORIZED"
    assert response.headers.get("www-authenticate") == "Bearer"


def test_validation_errors_carry_code() -> None:
    with TestClient(app) as client:
        response = client.post(f"{API_PREFIX}/auth/register", json={"email": "nope"})
    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "VALIDATION_ERROR"
    assert isinstance(body["detail"], list)
