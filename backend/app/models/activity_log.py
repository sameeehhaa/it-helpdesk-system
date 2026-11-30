from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import str_enum
from app.models.enums import ActivityAction

if TYPE_CHECKING:
    from app.models.user import User


class ActivityLog(Base):
    """System-wide audit log of account and administrative events.

    Ticket-level changes live in ``ticket_history``; this table records events
    such as logins, registrations, role changes and deactivations so that
    administrators can monitor application activity.
    """

    __tablename__ = "activity_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action: Mapped[ActivityAction] = mapped_column(
        str_enum(ActivityAction, "activity_action"), nullable=False
    )
    target_user_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(45), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    actor: Mapped["User | None"] = relationship()
