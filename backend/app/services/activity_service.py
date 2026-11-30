"""System activity log (account and administrative events)."""

from sqlalchemy.orm import Session

from app.models.activity_log import ActivityLog
from app.models.enums import ActivityAction


def log_activity(
    db: Session,
    action: ActivityAction,
    description: str,
    *,
    actor_id: int | None = None,
    target_user_id: int | None = None,
    ip_address: str | None = None,
) -> None:
    """Stage an activity entry; it is committed with the caller's transaction."""
    db.add(
        ActivityLog(
            action=action,
            description=description,
            actor_id=actor_id,
            target_user_id=target_user_id,
            ip_address=ip_address,
        )
    )
