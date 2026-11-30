"""Assigning and unassigning tickets to IT staff."""

import logging

from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ConflictError
from app.models.enums import HistoryAction, TicketStatus, UserRole
from app.models.ticket import Ticket
from app.models.user import User
from app.services import notification_service
from app.services.ticket_service import add_history

logger = logging.getLogger("app.assignments")

FINISHED = (TicketStatus.RESOLVED, TicketStatus.CLOSED)


def assign_ticket(db: Session, actor: User, ticket: Ticket, assignee_id: int) -> Ticket:
    if ticket.status in FINISHED:
        raise BadRequestError(
            "Resolved or closed tickets cannot be assigned; reopen the ticket first",
            code="TICKET_NOT_ASSIGNABLE",
        )
    assignee = db.get(User, assignee_id)
    if assignee is None or assignee.role != UserRole.IT_STAFF or not assignee.is_active:
        raise BadRequestError(
            "Tickets can only be assigned to active IT staff", code="INVALID_ASSIGNEE"
        )
    if ticket.assigned_to == assignee.id:
        raise ConflictError(
            f"Ticket is already assigned to {assignee.full_name}", code="ALREADY_ASSIGNED"
        )

    previous = ticket.assignee
    ticket.assigned_to = assignee.id
    old_status = ticket.status
    if ticket.status in (TicketStatus.OPEN, TicketStatus.REOPENED):
        ticket.status = TicketStatus.ASSIGNED

    who = "themselves" if assignee.id == actor.id else assignee.full_name
    description = (
        f"{actor.full_name} reassigned the ticket from {previous.full_name} to {who}"
        if previous
        else f"{actor.full_name} assigned the ticket to {who}"
    )
    add_history(
        db,
        ticket,
        actor,
        HistoryAction.ASSIGNED,
        description,
        previous.full_name if previous else None,
        assignee.full_name,
    )
    if ticket.status != old_status:
        add_history(
            db,
            ticket,
            actor,
            HistoryAction.STATUS_CHANGED,
            f"Status changed from {old_status.value.replace('_', ' ').title()} to Assigned",
            old_status.value,
            ticket.status.value,
        )

    notification_service.notify(
        db,
        [assignee.id],
        title=f"Ticket {ticket.ticket_number} assigned to you",
        message=f"{actor.full_name} assigned you: {ticket.title}",
        ticket_id=ticket.id,
        exclude_user_id=actor.id,
    )
    notification_service.notify(
        db,
        [ticket.created_by, previous.id if previous else None],
        title=f"Ticket {ticket.ticket_number} assigned",
        message=f"{assignee.full_name} is now handling this ticket.",
        ticket_id=ticket.id,
        exclude_user_id=actor.id,
    )
    db.commit()
    db.refresh(ticket)
    logger.info(
        "Ticket assigned",
        extra={"ticket_id": ticket.id, "assignee_id": assignee.id, "actor_id": actor.id},
    )
    return ticket


def unassign_ticket(db: Session, actor: User, ticket: Ticket) -> Ticket:
    if ticket.assigned_to is None:
        raise BadRequestError("Ticket is not assigned", code="TICKET_NOT_ASSIGNED")
    if ticket.status in FINISHED:
        raise BadRequestError(
            "Resolved or closed tickets cannot be unassigned", code="TICKET_NOT_ASSIGNABLE"
        )
    previous = ticket.assignee
    old_status = ticket.status
    ticket.assigned_to = None
    ticket.status = TicketStatus.OPEN
    add_history(
        db,
        ticket,
        actor,
        HistoryAction.UNASSIGNED,
        f"{actor.full_name} removed {previous.full_name if previous else 'the assignee'} "
        "from the ticket",
        previous.full_name if previous else None,
        None,
    )
    if old_status != TicketStatus.OPEN:
        add_history(
            db,
            ticket,
            actor,
            HistoryAction.STATUS_CHANGED,
            f"Status changed from {old_status.value.replace('_', ' ').title()} to Open",
            old_status.value,
            TicketStatus.OPEN.value,
        )
    notification_service.notify(
        db,
        [previous.id if previous else None],
        title=f"Ticket {ticket.ticket_number} unassigned",
        message=f"{actor.full_name} removed you from this ticket.",
        ticket_id=ticket.id,
        exclude_user_id=actor.id,
    )
    db.commit()
    db.refresh(ticket)
    return ticket
