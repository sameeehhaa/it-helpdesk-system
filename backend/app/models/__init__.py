"""Import every model so SQLAlchemy relationships and Alembic metadata are complete."""

from app.models.activity_log import ActivityLog
from app.models.comment import Comment
from app.models.enums import (
    ActivityAction,
    HistoryAction,
    TicketCategory,
    TicketPriority,
    TicketStatus,
    UserRole,
)
from app.models.notification import Notification
from app.models.refresh_token import RefreshToken
from app.models.ticket import Ticket, ticket_number_seq
from app.models.ticket_history import TicketHistory
from app.models.user import User

__all__ = [
    "ActivityAction",
    "ActivityLog",
    "Comment",
    "HistoryAction",
    "Notification",
    "RefreshToken",
    "Ticket",
    "TicketCategory",
    "TicketHistory",
    "TicketPriority",
    "TicketStatus",
    "User",
    "UserRole",
    "ticket_number_seq",
]
