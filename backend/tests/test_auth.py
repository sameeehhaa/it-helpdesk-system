"""Registration, login, current user, refresh, logout, change password."""

from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import select

from app.core.config import get_settings
from app.models import RefreshToken, User
from tests.conftest import DEFAULT_PASSWORD, auth_headers

REGISTER = "/api/v1/auth/register"
LOGIN = "/api/v1/auth/login"
COOKIE = "helpdesk_refresh"


def register_payload(**overrides):
    return {
        "full_name": "New Person",
        "email": "new.person@example.com",
        "password": "Str0ng!Pass",
        "department": "HR",
    } | overrides


def login(client, email, password=DEFAULT_PASSWORD):
    return client.post(LOGIN, json={"email": email, "password": password})


# --- registration -----------------------------------------------------------


def test_register_creates_employee_with_hashed_password(client, db):
    response = client.post(REGISTER, json=register_payload())
    assert response.status_code == 201
    body = response.json()
    assert body["success"] is True
    assert body["data"]["role"] == "employee"
    assert body["data"]["is_active"] is True
    assert "password" not in response.text
    assert "password_hash" not in body["data"]
    stored = db.scalars(select(User).where(User.email == "new.person@example.com")).one()
    assert stored.password_hash.startswith("$argon2id$")


def test_register_normalizes_email_case(client):
    response = client.post(REGISTER, json=register_payload(email="Mixed.Case@Example.COM"))
    assert response.json()["data"]["email"] == "mixed.case@example.com"


def test_register_duplicate_email_returns_409(client):
    client.post(REGISTER, json=register_payload())
    response = client.post(REGISTER, json=register_payload(email="NEW.person@example.com"))
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "EMAIL_ALREADY_REGISTERED"


def test_register_cannot_choose_admin_role(client):
    response = client.post(REGISTER, json=register_payload(role="admin"))
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "role"


def test_register_rejects_weak_password(client):
    response = client.post(REGISTER, json=register_payload(password="password"))
    assert response.status_code == 422
    message = response.json()["error"]["details"][0]["message"]
    assert "uppercase" in message and "number" in message and "special" in message


def test_register_rejects_invalid_email(client):
    response = client.post(REGISTER, json=register_payload(email="not-an-email"))
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "email"


def test_register_requires_fields(client):
    response = client.post(REGISTER, json={})
    assert response.status_code == 422
    fields = {d["field"] for d in response.json()["error"]["details"]}
    assert {"full_name", "email", "password"} <= fields


# --- login ------------------------------------------------------------------


def test_login_success_returns_token_and_sets_httponly_cookie(client, employee):
    response = login(client, employee.email)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["token_type"] == "bearer"
    assert data["user"]["id"] == employee.id
    assert data["expires_in"] == 15 * 60
    set_cookie = response.headers["set-cookie"]
    assert COOKIE in set_cookie
    assert "HttpOnly" in set_cookie
    assert "SameSite=strict" in set_cookie
    assert "Path=/api/v1/auth" in set_cookie


def test_login_wrong_password_returns_401(client, employee):
    response = login(client, employee.email, "Wrong!Pass1")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_login_unknown_email_returns_same_401(client):
    response = login(client, "nobody@example.com")
    assert response.status_code == 401
    assert response.json()["message"] == "Invalid email or password"


def test_login_inactive_account_returns_403(client, make_user):
    user = make_user(is_active=False)
    response = login(client, user.email)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "ACCOUNT_INACTIVE"


def test_login_is_rate_limited(client, employee, monkeypatch):
    monkeypatch.setattr(get_settings(), "auth_rate_limit_per_minute", 3)
    codes = [login(client, employee.email, "Wrong!Pass1").status_code for _ in range(4)]
    assert codes == [401, 401, 401, 429]
    last = login(client, employee.email)
    assert last.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"
    assert "retry-after" in last.headers


# --- current user / protected endpoints -------------------------------------


def test_me_returns_current_user(client, employee):
    response = client.get("/api/v1/auth/me", headers=auth_headers(employee))
    assert response.status_code == 200
    assert response.json()["data"]["email"] == employee.email


def test_protected_endpoint_without_token_returns_401(client):
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"
    assert response.headers["www-authenticate"] == "Bearer"


def test_protected_endpoint_with_invalid_token_returns_401(client):
    response = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer garbage"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_TOKEN"


def test_expired_token_returns_401(client, employee):
    settings = get_settings()
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": str(employee.id),
            "type": "access",
            "iat": now - timedelta(hours=1),
            "exp": now - timedelta(seconds=1),
        },
        settings.jwt_secret_key.get_secret_value(),
        algorithm=settings.jwt_algorithm,
    )
    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "TOKEN_EXPIRED"


def test_token_of_deactivated_user_is_rejected(client, employee, db):
    headers = auth_headers(employee)
    employee.is_active = False
    db.commit()
    response = client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "ACCOUNT_INACTIVE"


# --- refresh / logout -------------------------------------------------------


def test_refresh_rotates_token(client, employee):
    login(client, employee.email)
    old = client.cookies.get(COOKIE)
    response = client.post("/api/v1/auth/refresh")
    assert response.status_code == 200
    assert response.json()["data"]["access_token"]
    new = client.cookies.get(COOKIE)
    assert new and new != old


def test_refresh_without_cookie_returns_401(client):
    response = client.post("/api/v1/auth/refresh")
    assert response.status_code == 401


def test_reusing_rotated_refresh_token_revokes_all_sessions(client, employee, db):
    login(client, employee.email)
    stolen = client.cookies.get(COOKIE)
    client.post("/api/v1/auth/refresh")  # legitimate rotation
    client.cookies.clear()
    client.cookies.set(COOKIE, stolen, path="/api/v1/auth")
    response = client.post("/api/v1/auth/refresh")
    assert response.status_code == 401
    active = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == employee.id, RefreshToken.revoked_at.is_(None)
        )
    ).all()
    assert active == []


def test_logout_revokes_refresh_token(client, employee):
    login(client, employee.email)
    token = client.cookies.get(COOKIE)
    response = client.post("/api/v1/auth/logout")
    assert response.status_code == 200
    assert response.json()["message"] == "Logged out successfully"
    client.cookies.set(COOKIE, token, path="/api/v1/auth")
    assert client.post("/api/v1/auth/refresh").status_code == 401


# --- change password --------------------------------------------------------


def test_change_password_success(client, employee):
    response = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": "N3w!Password"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 200
    assert login(client, employee.email, DEFAULT_PASSWORD).status_code == 401
    assert login(client, employee.email, "N3w!Password").status_code == 200


def test_change_password_wrong_current_returns_400(client, employee):
    response = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "Wrong!Pass1", "new_password": "N3w!Password"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_CURRENT_PASSWORD"


def test_change_password_rejects_same_or_weak_password(client, employee):
    headers = auth_headers(employee)
    same = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": DEFAULT_PASSWORD},
        headers=headers,
    )
    weak = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": "short"},
        headers=headers,
    )
    assert same.status_code == 422
    assert weak.status_code == 422


def test_change_password_requires_authentication(client):
    response = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "x", "new_password": "N3w!Password"},
    )
    assert response.status_code == 401
