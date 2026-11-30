"""Shared pytest fixtures.

Environment variables are set BEFORE the application is imported so the app
never reads the developer's backend/.env or touches the development database.
Tests run against a separate PostgreSQL database (TEST_DATABASE_URL, default
``helpdesk_test``) that is migrated with Alembic and truncated between tests.
"""

import os

os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://helpdesk:helpdesk@localhost:5432/helpdesk_test"
)
os.environ["JWT_SECRET_KEY"] = "test-secret-key-that-is-long-enough-for-hs256-signing"
os.environ["CORS_ORIGINS"] = "http://localhost:5173"
os.environ["LOG_LEVEL"] = "WARNING"
os.environ["AUTH_RATE_LIMIT_PER_MINUTE"] = "1000"

from pathlib import Path  # noqa: E402

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.rate_limit import limiter  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.database import get_engine, get_session_factory  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models.enums import UserRole  # noqa: E402
from app.services import user_service  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_PASSWORD = "Passw0rd!x"
TABLES = "notifications, comments, ticket_history, tickets, refresh_tokens, activity_logs, users"


def alembic_config() -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["configure_logger"] = False
    return cfg


@pytest.fixture(scope="session", autouse=True)
def migrated_database():
    database = make_url(get_settings().database_url).database or ""
    if not database.endswith("_test"):
        pytest.exit(
            f"Refusing to run destructive tests against database '{database}'. "
            "Point TEST_DATABASE_URL at a database whose name ends with '_test'.",
            returncode=2,
        )
    cfg = alembic_config()
    command.downgrade(cfg, "base")  # proves downgrade works and starts from scratch
    command.upgrade(cfg, "head")
    yield
    get_engine().dispose()


@pytest.fixture(autouse=True)
def clean_database():
    yield
    with get_engine().begin() as conn:
        conn.execute(text(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE"))
        conn.execute(text("ALTER SEQUENCE ticket_number_seq RESTART WITH 1"))
    limiter.reset()


@pytest.fixture
def app():
    return create_app()


@pytest.fixture
def client(app):
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture
def db():
    session = get_session_factory()()
    yield session
    session.close()


@pytest.fixture
def make_user(db):
    counter = {"n": 0}

    def _make(
        role: UserRole = UserRole.EMPLOYEE,
        *,
        email: str | None = None,
        full_name: str | None = None,
        password: str = DEFAULT_PASSWORD,
        is_active: bool = True,
        department: str | None = None,
    ):
        counter["n"] += 1
        user = user_service.create_user_record(
            db,
            full_name=full_name or f"{role.value.title()} User {counter['n']}",
            email=email or f"{role.value}{counter['n']}@example.com",
            password=password,
            role=role,
            department=department,
        )
        user.is_active = is_active
        db.commit()
        return user

    return _make


def auth_headers(user) -> dict[str, str]:
    token, _ = create_access_token(user.id, user.role)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def employee(make_user):
    return make_user(UserRole.EMPLOYEE, full_name="Emma Employee")


@pytest.fixture
def employee2(make_user):
    return make_user(UserRole.EMPLOYEE, full_name="Eric Employee")


@pytest.fixture
def staff(make_user):
    return make_user(UserRole.IT_STAFF, full_name="Ian Support")


@pytest.fixture
def staff2(make_user):
    return make_user(UserRole.IT_STAFF, full_name="Sara Support")


@pytest.fixture
def admin(make_user):
    return make_user(UserRole.ADMIN, full_name="Ada Admin")


@pytest.fixture
def create_ticket(client):
    def _create(user, **overrides):
        payload = {
            "title": "Printer not working",
            "description": "The office printer shows a paper jam error constantly.",
            "category": "hardware",
            "priority": "medium",
        } | overrides
        response = client.post("/api/v1/tickets", json=payload, headers=auth_headers(user))
        assert response.status_code == 201, response.text
        return response.json()["data"]["ticket"]

    return _create
