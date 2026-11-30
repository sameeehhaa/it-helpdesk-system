"""Reusable FastAPI dependencies for authentication and authorization."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, Path
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import ForbiddenError, NotFoundError, UnauthorizedError
from app.core.permissions import ensure_can_view_ticket
from app.core.security import decode_access_token
from app.database import get_db
from app.models.enums import UserRole
from app.models.ticket import Ticket
from app.models.user import User

bearer_scheme = HTTPBearer(
    auto_error=False,
    description="JWT access token from POST /api/v1/auth/login (Authorization: Bearer <token>)",
)

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> User:
    """Authenticate the request and return the active user it belongs to."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication required", code="NOT_AUTHENTICATED")
    payload = decode_access_token(credentials.credentials)
    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError):
        raise UnauthorizedError("Invalid access token", code="INVALID_TOKEN") from None
    user = db.get(User, user_id)
    if user is None:
        raise UnauthorizedError("Invalid access token", code="INVALID_TOKEN")
    if not user.is_active:
        raise UnauthorizedError("This account has been deactivated", code="ACCOUNT_INACTIVE")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*roles: UserRole) -> Callable[[User], User]:
    """Dependency factory: allow only users whose role is in ``roles``."""
    allowed = frozenset(roles)

    def dependency(user: CurrentUser) -> User:
        if user.role not in allowed:
            raise ForbiddenError(
                "You do not have permission to perform this action", code="INSUFFICIENT_ROLE"
            )
        return user

    return dependency


StaffUser = Annotated[User, Depends(require_roles(UserRole.IT_STAFF, UserRole.ADMIN))]
AdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN))]

TicketId = Annotated[int, Path(ge=1, description="Ticket ID")]


def _load_ticket(db: Session, ticket_id: int, *, lock: bool) -> Ticket:
    stmt = (
        select(Ticket)
        .where(Ticket.id == ticket_id)
        .options(selectinload(Ticket.creator), selectinload(Ticket.assignee))
    )
    if lock:
        # Serialise concurrent changes to the same ticket for the transaction.
        stmt = stmt.with_for_update(of=Ticket)
    ticket = db.scalars(stmt).first()
    if ticket is None:
        raise NotFoundError("Ticket not found", code="TICKET_NOT_FOUND")
    return ticket


def get_viewable_ticket(ticket_id: TicketId, db: DbSession, user: CurrentUser) -> Ticket:
    """Load a ticket the current user may view (404 if missing, 403 if not theirs)."""
    ticket = _load_ticket(db, ticket_id, lock=False)
    ensure_can_view_ticket(user, ticket)
    return ticket


def get_ticket_for_update(ticket_id: TicketId, db: DbSession, user: CurrentUser) -> Ticket:
    """Like ``get_viewable_ticket`` but row-locks the ticket for a write."""
    ticket = _load_ticket(db, ticket_id, lock=True)
    ensure_can_view_ticket(user, ticket)
    return ticket


ViewableTicket = Annotated[Ticket, Depends(get_viewable_ticket)]
TicketForUpdate = Annotated[Ticket, Depends(get_ticket_for_update)]
