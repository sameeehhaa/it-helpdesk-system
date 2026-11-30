"""Authorization rules (pure functions, no I/O).

Keeping the rules here means routes and services share one definition of who
may do what, and the rules are easy to unit-test.
"""

from app.core.exceptions import BadRequestError, ForbiddenError
from app.models.enums import TicketStatus, UserRole
from app.models.ticket import Ticket
from app.models.user import User

STAFF_ROLES = frozenset({UserRole.IT_STAFF, UserRole.ADMIN})

ACTIVE_STATUSES = frozenset(
    {
        TicketStatus.OPEN,
        TicketStatus.ASSIGNED,
        TicketStatus.IN_PROGRESS,
        TicketStatus.ON_HOLD,
        TicketStatus.REOPENED,
    }
)

# Transitions allowed through PATCH /tickets/{id}/status.
# OPEN/ASSIGNED are reached only through the assign/unassign endpoints.
STATUS_TRANSITIONS: dict[TicketStatus, frozenset[TicketStatus]] = {
    TicketStatus.OPEN: frozenset({TicketStatus.CLOSED}),
    TicketStatus.ASSIGNED: frozenset(
        {TicketStatus.IN_PROGRESS, TicketStatus.ON_HOLD, TicketStatus.RESOLVED, TicketStatus.CLOSED}
    ),
    TicketStatus.IN_PROGRESS: frozenset({TicketStatus.ON_HOLD, TicketStatus.RESOLVED}),
    TicketStatus.ON_HOLD: frozenset({TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED}),
    TicketStatus.RESOLVED: frozenset({TicketStatus.CLOSED, TicketStatus.REOPENED}),
    TicketStatus.CLOSED: frozenset({TicketStatus.REOPENED}),
    TicketStatus.REOPENED: frozenset(
        {TicketStatus.IN_PROGRESS, TicketStatus.ON_HOLD, TicketStatus.RESOLVED, TicketStatus.CLOSED}
    ),
}

# Transitions the ticket's creator (a non-staff user) may perform:
# withdraw an unassigned ticket, confirm a resolution, or reopen.
CREATOR_TRANSITIONS: frozenset[tuple[TicketStatus, TicketStatus]] = frozenset(
    {
        (TicketStatus.OPEN, TicketStatus.CLOSED),
        (TicketStatus.RESOLVED, TicketStatus.CLOSED),
        (TicketStatus.RESOLVED, TicketStatus.REOPENED),
        (TicketStatus.CLOSED, TicketStatus.REOPENED),
    }
)

# Statuses that mean someone is actively responsible for the ticket.
REQUIRES_ASSIGNEE = frozenset(
    {TicketStatus.IN_PROGRESS, TicketStatus.ON_HOLD, TicketStatus.RESOLVED}
)


def is_staff(user: User) -> bool:
    return user.role in STAFF_ROLES


def can_view_ticket(user: User, ticket: Ticket) -> bool:
    return is_staff(user) or ticket.created_by == user.id


def ensure_can_view_ticket(user: User, ticket: Ticket) -> None:
    if not can_view_ticket(user, ticket):
        raise ForbiddenError("You do not have access to this ticket", code="TICKET_ACCESS_DENIED")


def ensure_can_edit_ticket(user: User, ticket: Ticket) -> None:
    """Staff may edit any non-closed ticket; creators only while it is still open."""
    if ticket.status == TicketStatus.CLOSED:
        raise BadRequestError("Closed tickets cannot be edited", code="TICKET_CLOSED")
    if is_staff(user):
        return
    if ticket.created_by != user.id:
        raise ForbiddenError("You do not have access to this ticket", code="TICKET_ACCESS_DENIED")
    if ticket.status != TicketStatus.OPEN:
        raise ForbiddenError(
            "You can only edit your ticket before IT staff start working on it",
            code="TICKET_EDIT_NOT_ALLOWED",
        )


def ensure_valid_transition(user: User, ticket: Ticket, target: TicketStatus) -> None:
    current = ticket.status
    if target == current:
        raise BadRequestError(f"Ticket is already '{current.value}'", code="STATUS_UNCHANGED")
    if target in (TicketStatus.OPEN, TicketStatus.ASSIGNED):
        raise BadRequestError(
            "Use the assign/unassign endpoints to change assignment status",
            code="INVALID_STATUS_TRANSITION",
        )
    if target not in STATUS_TRANSITIONS[current]:
        raise BadRequestError(
            f"Cannot change status from '{current.value}' to '{target.value}'",
            code="INVALID_STATUS_TRANSITION",
        )
    if not is_staff(user) and (current, target) not in CREATOR_TRANSITIONS:
        raise ForbiddenError(
            "Only IT staff can make this status change", code="STATUS_CHANGE_NOT_ALLOWED"
        )
    if target in REQUIRES_ASSIGNEE and ticket.assigned_to is None:
        raise BadRequestError(
            "Ticket must be assigned before it can be worked on or resolved",
            code="TICKET_NOT_ASSIGNED",
        )
