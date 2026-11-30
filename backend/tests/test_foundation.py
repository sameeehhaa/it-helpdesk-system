"""Health check, error envelope, middleware and CORS behaviour."""

import logging

import pytest
from fastapi import Body
from pydantic import BaseModel, Field

from app.core.exceptions import NotFoundError


class _Item(BaseModel):
    name: str = Field(min_length=3)
    password: str


@pytest.fixture
def app_with_test_routes(app):
    @app.post("/api/v1/_test/items", status_code=201)
    def create_item(item: _Item = Body(...)):
        return {"success": True, "message": "created", "data": {"name": item.name}}

    @app.get("/api/v1/_test/missing")
    def missing():
        raise NotFoundError("Ticket not found", code="TICKET_NOT_FOUND")

    @app.get("/api/v1/_test/boom")
    def boom():
        raise RuntimeError("secret internal detail: db password=hunter2")

    return app


@pytest.fixture
def test_client(app_with_test_routes):
    from fastapi.testclient import TestClient

    with TestClient(app_with_test_routes, raise_server_exceptions=False) as c:
        yield c


def assert_error_envelope(response, status, code):
    assert response.status_code == status
    body = response.json()
    assert body["success"] is False
    assert isinstance(body["message"], str) and body["message"]
    assert body["error"]["code"] == code
    return body


def test_health_ok_when_database_reachable(client, monkeypatch):
    monkeypatch.setattr("app.routes.health.check_database_connection", lambda: True)
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {
        "success": True,
        "message": "Service is healthy",
        "data": {"status": "ok", "database": "ok"},
    }


def test_health_returns_503_when_database_down(client, monkeypatch):
    monkeypatch.setattr("app.routes.health.check_database_connection", lambda: False)
    assert_error_envelope(client.get("/api/v1/health"), 503, "SERVICE_UNAVAILABLE")


def test_unknown_route_returns_404_envelope(client):
    assert_error_envelope(client.get("/api/v1/does-not-exist"), 404, "NOT_FOUND")


def test_wrong_method_returns_405_envelope(client):
    response = client.post("/api/v1/health")
    assert_error_envelope(response, 405, "METHOD_NOT_ALLOWED")
    assert "GET" in response.headers["allow"]


def test_app_exception_uses_custom_code(test_client):
    body = assert_error_envelope(test_client.get("/api/v1/_test/missing"), 404, "TICKET_NOT_FOUND")
    assert body["message"] == "Ticket not found"


def test_validation_error_returns_422_without_echoing_input(test_client):
    response = test_client.post("/api/v1/_test/items", json={"name": "x", "password": "hunter2"})
    body = assert_error_envelope(response, 422, "VALIDATION_ERROR")
    assert body["error"]["details"][0]["field"] == "name"
    assert "hunter2" not in response.text


def test_valid_json_request_succeeds(test_client):
    response = test_client.post("/api/v1/_test/items", json={"name": "abc", "password": "p"})
    assert response.status_code == 201


def test_non_json_body_returns_415(test_client):
    response = test_client.post(
        "/api/v1/_test/items",
        content="name=abc",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert_error_envelope(response, 415, "UNSUPPORTED_MEDIA_TYPE")


def test_unhandled_exception_returns_500_without_internal_details(test_client):
    response = test_client.get("/api/v1/_test/boom")
    assert_error_envelope(response, 500, "INTERNAL_SERVER_ERROR")
    assert "hunter2" not in response.text
    assert "Traceback" not in response.text


def test_responses_include_request_id(client):
    response = client.get("/api/v1/does-not-exist")
    assert len(response.headers["x-request-id"]) == 32


def test_request_log_excludes_query_string(client, caplog):
    with caplog.at_level(logging.INFO, logger="app.requests"):
        client.get("/api/v1/does-not-exist?token=supersecret")
    records = [r for r in caplog.records if r.name == "app.requests"]
    assert records, "request was not logged"
    record = records[-1]
    assert record.path == "/api/v1/does-not-exist"
    assert record.status_code == 404
    assert "supersecret" not in caplog.text


def test_cors_allows_configured_origin(client):
    response = client.options(
        "/api/v1/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_cors_rejects_unknown_origin(client):
    response = client.options(
        "/api/v1/health",
        headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in response.headers


def test_openapi_docs_available(client):
    assert client.get("/docs").status_code == 200
    assert client.get("/redoc").status_code == 200
    assert client.get("/openapi.json").json()["info"]["title"] == "IT Helpdesk Management System"
