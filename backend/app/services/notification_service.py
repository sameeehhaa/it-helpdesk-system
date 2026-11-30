"""In-app notifications."""

from collections.abc import Iterable

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.enums import UserRole
from app.models.notification import Notification
from app.models.user import User
from app.schemas.notification import NotificationListParams, NotificationOut, NotificationPage


def notify(
    db: Session,
    user_ids: Iterable[int | None],
    *,
    title: str,
    message: str,
    ticket_id: int | None = None,
    exclude_user_id: int | None = None,
) -> None:
    """Stage notifications for each distinct recipient (never the acting user)."""
    recipients = {uid for uid in user_ids if uid is not None and uid != exclude_user_id}
    for user_id in sorted(recipients):
        db.add(Notification(user_id=user_id, ticket_id=ticket_id, title=title, message=message))


def active_it_staff_ids(db: Session) -> list[int]:
    return list(
        db.scalars(select(User.id).where(User.role == UserRole.IT_STAFF, User.is_active.is_(True)))
    )


def list_notifications(db: Session, user: User, params: NotificationListParams) -> NotificationPage:
    conditions = [Notification.user_id == user.id]
    if params.unread_only:
        conditions.append(Notification.is_read.is_(False))
    total = db.scalar(select(func.count()).select_from(Notification).where(*conditions)) or 0
    unread = (
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user.id, Notification.is_read.is_(False))
        )
        or 0
    )
    rows = db.scalars(
        select(Notification)
        .where(*conditions)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(params.offset)
        .limit(params.page_size)
    ).all()
    items = [NotificationOut.model_validate(n) for n in rows]
    return NotificationPage.build(items, total, params, unread_count=unread)  # type: ignore[return-value]


def mark_read(db: Session, user: User, notification_id: int) -> Notification:
    notification = db.get(Notification, notification_id)
    # Another user's notification is reported as not found to avoid leaking IDs.
    if notification is None or notification.user_id != user.id:
        raise NotFoundError("Notification not found", code="NOTIFICATION_NOT_FOUND")
    if not notification.is_read:
        notification.is_read = True
        db.commit()
    return notification


def mark_all_read(db: Session, user: User) -> int:
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    db.commit()
    return result.rowcount or 0
