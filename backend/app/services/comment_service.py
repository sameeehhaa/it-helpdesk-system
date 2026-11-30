"""Ticket comments (communication between employees and IT staff)."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import BadRequestError
from app.models.comment import Comment
from app.models.enums import TicketStatus
from app.models.ticket import Ticket
from app.models.user import User
from app.services import notification_service


def list_comments(db: Session, ticket: Ticket) -> list[Comment]:
    return list(
        db.scalars(
            select(Comment)
            .where(Comment.ticket_id == ticket.id)
            .options(selectinload(Comment.author))
            .order_by(Comment.created_at, Comment.id)
        )
    )


def add_comment(db: Session, user: User, ticket: Ticket, text: str) -> Comment:
    if ticket.status == TicketStatus.CLOSED:
        raise BadRequestError(
            "Comments cannot be added to a closed ticket; reopen it first", code="TICKET_CLOSED"
        )
    comment = Comment(ticket_id=ticket.id, user_id=user.id, comment=text)
    db.add(comment)
    preview = text if len(text) <= 120 else text[:117] + "..."
    notification_service.notify(
        db,
        [ticket.created_by, ticket.assigned_to],
        title=f"New comment on {ticket.ticket_number}",
        message=f"{user.full_name}: {preview}",
        ticket_id=ticket.id,
        exclude_user_id=user.id,
    )
    ticket.updated_at = func.now()  # new activity moves the ticket up "recently updated"
    db.commit()
    db.refresh(comment)
    return comment
