"""Registration, login, token refresh/rotation, logout and password changes."""

import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, ForbiddenError, UnauthorizedError
from app.core.security import (
    burn_password_check,
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_token,
    verify_and_update_password,
    verify_password,
)
from app.models.enums import ActivityAction, UserRole
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.schemas.auth import RegisterRequest
from app.services import user_service
from app.services.activity_service import log_activity
from app.services.token_service import revoke_all_refresh_tokens

logger = logging.getLogger("app.auth")


@dataclass
class AuthResult:
    user: User
    access_token: str
    expires_in: int
    refresh_token: str


def _now() -> datetime:
    return datetime.now(UTC)


def _issue_tokens(db: Session, user: User) -> AuthResult:
    """Create an access token and stage a new hashed refresh token."""
    access_token, expires_in = create_access_token(user.id, user.role)
    refresh_token = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(refresh_token),
            expires_at=_now() + timedelta(days=get_settings().refresh_token_expire_days),
        )
    )
    return AuthResult(user, access_token, expires_in, refresh_token)


def register(db: Session, data: RegisterRequest, ip_address: str | None) -> User:
    user = user_service.create_user_record(
        db,
        full_name=data.full_name,
        email=data.email,
        password=data.password,
        role=UserRole.EMPLOYEE,
        department=data.department,
    )
    log_activity(
        db,
        ActivityAction.USER_REGISTERED,
        f"{user.full_name} registered an employee account",
        actor_id=user.id,
        target_user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    logger.info("User registered", extra={"user_id": user.id})
    return user


def login(db: Session, email: str, password: str, ip_address: str | None) -> AuthResult:
    user = db.scalars(select(User).where(User.email == email)).first()
    if user is None:
        burn_password_check(password)
        raise UnauthorizedError("Invalid email or password", code="INVALID_CREDENTIALS")
    valid, new_hash = verify_and_update_password(password, user.password_hash)
    if not valid:
        logger.info("Login failed", extra={"user_id": user.id})
        raise UnauthorizedError("Invalid email or password", code="INVALID_CREDENTIALS")
    if not user.is_active:
        raise ForbiddenError(
            "Your account has been deactivated. Please contact an administrator.",
            code="ACCOUNT_INACTIVE",
        )
    if new_hash:  # transparently upgrade outdated Argon2 parameters
        user.password_hash = new_hash
    result = _issue_tokens(db, user)
    log_activity(
        db,
        ActivityAction.USER_LOGIN,
        f"{user.full_name} signed in",
        actor_id=user.id,
        target_user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    logger.info("Login succeeded", extra={"user_id": user.id})
    return result


def refresh(db: Session, raw_token: str | None) -> AuthResult:
    if not raw_token:
        raise UnauthorizedError("Session expired. Please sign in again.", code="NO_REFRESH_TOKEN")
    record = db.scalars(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_token(raw_token))
        .with_for_update()
    ).first()
    if record is None:
        raise UnauthorizedError(
            "Session expired. Please sign in again.", code="INVALID_REFRESH_TOKEN"
        )
    if record.revoked_at is not None:
        # A rotated token was presented again: possible theft. Revoke the whole family.
        revoke_all_refresh_tokens(db, record.user_id)
        db.commit()
        logger.warning("Refresh token reuse detected", extra={"user_id": record.user_id})
        raise UnauthorizedError(
            "Session expired. Please sign in again.", code="INVALID_REFRESH_TOKEN"
        )
    if record.expires_at <= _now():
        raise UnauthorizedError(
            "Session expired. Please sign in again.", code="REFRESH_TOKEN_EXPIRED"
        )
    user = db.get(User, record.user_id)
    if user is None or not user.is_active:
        record.revoked_at = _now()
        db.commit()
        raise UnauthorizedError("This account has been deactivated", code="ACCOUNT_INACTIVE")
    record.revoked_at = _now()  # rotation: each refresh token is single-use
    result = _issue_tokens(db, user)
    db.commit()
    return result


def logout(db: Session, raw_token: str | None) -> None:
    if not raw_token:
        return
    record = db.scalars(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_token))
    ).first()
    if record is not None and record.revoked_at is None:
        record.revoked_at = _now()
        db.commit()
        logger.info("User logged out", extra={"user_id": record.user_id})


def change_password(
    db: Session, user: User, current_password: str, new_password: str, ip_address: str | None
) -> AuthResult:
    if not verify_password(current_password, user.password_hash):
        # 400 (not 401): the session itself is valid; only the supplied password is wrong.
        raise BadRequestError("Current password is incorrect", code="INVALID_CURRENT_PASSWORD")
    user.password_hash = hash_password(new_password)
    revoke_all_refresh_tokens(db, user.id)  # sign out every other session
    result = _issue_tokens(db, user)
    log_activity(
        db,
        ActivityAction.PASSWORD_CHANGED,
        f"{user.full_name} changed their password",
        actor_id=user.id,
        target_user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    logger.info("Password changed", extra={"user_id": user.id})
    return result
