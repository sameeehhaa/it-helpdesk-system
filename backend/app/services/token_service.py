"""Refresh-token revocation shared by auth and user management."""

from datetime import UTC, datetime

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models.refresh_token import RefreshToken


def revoke_all_refresh_tokens(db: Session, user_id: int) -> None:
    """Stage revocation of every active refresh token belonging to ``user_id``."""
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
