"""Startup configuration validation."""

import pytest
from pydantic import ValidationError

from app.core.config import Settings

VALID = {
    "database_url": "postgresql+psycopg://u:p@localhost:5432/db",
    "jwt_secret_key": "x" * 40,
    "cors_origins": "http://localhost:5173",
}


def make(**overrides):
    return Settings(_env_file=None, **{**VALID, **overrides})


def test_valid_settings_load():
    settings = make()
    assert settings.jwt_algorithm == "HS256"
    assert settings.access_token_expire_minutes == 15
    assert settings.cors_origins == ["http://localhost:5173"]


def test_plain_postgres_url_is_normalized_to_psycopg():
    assert (
        make(database_url="postgresql://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
    )
    assert make(database_url="postgres://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"


def test_non_postgres_database_rejected():
    with pytest.raises(ValidationError):
        make(database_url="sqlite:///test.db")


def test_short_jwt_secret_rejected():
    with pytest.raises(ValidationError):
        make(jwt_secret_key="short")


def test_placeholder_jwt_secret_rejected():
    with pytest.raises(ValidationError):
        make(jwt_secret_key="replace-with-a-long-random-secret-of-at-least-32-characters")


def test_wildcard_cors_rejected():
    with pytest.raises(ValidationError):
        make(cors_origins="*")


def test_multiple_cors_origins_parsed():
    settings = make(cors_origins="http://a.test, http://b.test/")
    assert settings.cors_origins == ["http://a.test", "http://b.test"]


def test_missing_required_settings_rejected(monkeypatch):
    for var in ("DATABASE_URL", "JWT_SECRET_KEY", "CORS_ORIGINS"):
        monkeypatch.delenv(var, raising=False)
    with pytest.raises(ValidationError) as exc:
        Settings(_env_file=None)
    missing = {err["loc"][0] for err in exc.value.errors()}
    assert {"database_url", "jwt_secret_key", "cors_origins"} <= missing


def test_secret_not_exposed_in_repr():
    assert "x" * 40 not in repr(make())
