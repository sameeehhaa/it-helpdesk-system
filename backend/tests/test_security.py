"""Password hashing and JWT primitives."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.config import get_settings
from app.core.exceptions import UnauthorizedError
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.enums import UserRole


def test_password_is_hashed_with_argon2id():
    hashed = hash_password("S3cure!pass")
    assert hashed.startswith("$argon2id$")
    assert "S3cure!pass" not in hashed


def test_same_password_produces_different_hashes():
    assert hash_password("S3cure!pass") != hash_password("S3cure!pass")


def test_verify_password_accepts_correct_and_rejects_wrong():
    hashed = hash_password("S3cure!pass")
    assert verify_password("S3cure!pass", hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_verify_password_handles_malformed_hash():
    assert verify_password("anything", "not-a-real-hash") is False


def test_access_token_round_trip():
    token, expires_in = create_access_token(42, UserRole.IT_STAFF)
    payload = decode_access_token(token)
    assert payload["sub"] == "42"
    assert payload["role"] == "it_staff"
    assert payload["type"] == "access"
    assert expires_in == get_settings().access_token_expire_minutes * 60


def _encode(payload: dict, secret: str | None = None) -> str:
    settings = get_settings()
    return jwt.encode(
        payload,
        secret or settings.jwt_secret_key.get_secret_value(),
        algorithm=settings.jwt_algorithm,
    )


def test_expired_token_rejected():
    now = datetime.now(UTC)
    token = _encode(
        {
            "sub": "1",
            "type": "access",
            "iat": now - timedelta(hours=1),
            "exp": now - timedelta(minutes=1),
        }
    )
    with pytest.raises(UnauthorizedError) as exc:
        decode_access_token(token)
    assert exc.value.code == "TOKEN_EXPIRED"


def test_token_with_wrong_signature_rejected():
    now = datetime.now(UTC)
    token = _encode(
        {"sub": "1", "type": "access", "iat": now, "exp": now + timedelta(minutes=5)},
        secret="another-secret-that-is-also-long-enough-123",
    )
    with pytest.raises(UnauthorizedError) as exc:
        decode_access_token(token)
    assert exc.value.code == "INVALID_TOKEN"


def test_token_with_wrong_type_rejected():
    now = datetime.now(UTC)
    token = _encode({"sub": "1", "type": "refresh", "iat": now, "exp": now + timedelta(minutes=5)})
    with pytest.raises(UnauthorizedError):
        decode_access_token(token)


def test_token_missing_claims_rejected():
    with pytest.raises(UnauthorizedError):
        decode_access_token(_encode({"sub": "1"}))


def test_garbage_token_rejected():
    with pytest.raises(UnauthorizedError):
        decode_access_token("not.a.jwt")


def test_refresh_token_hash_is_deterministic_sha256():
    assert hash_token("abc") == hash_token("abc")
    assert len(hash_token("abc")) == 64
