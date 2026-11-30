"""Ticket lifecycle: creation, listing/search, updates, status, priority, history.

Every mutating operation stages the ticket change, its history record(s) and any
notifications, then commits once, so they succeed or fail together.
"""

import logging
from datetime import UTC, datetime, time, timedelta

from sqlalchemy import Select, asc, case, desc, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import BadRequestError, ForbiddenError
from app.core.permissions import (
    ACTIVE_STATUSES,
    ensure_can_edit_ticket,
    ensure_valid_transition,
    is_staff,
)
from app.models.enums import (
    ActivityAction,
    HistoryAction,
    TicketPriority,
    TicketStatus,
)
from app.models.ticket import Ticket, ticket_number_seq
from app.models.ticket_history import TicketHistory
from app.models.user import User
from app.schemas.common import Page, escape_like
from app.schemas.ticket import (
    TicketCreate,
    TicketListItem,
    TicketListParams,
    TicketPriorityUpdate,
    TicketStatusUpdate,
    TicketSummary,
    TicketUpdate,
)
from app.services import notification_service, user_service
from app.services.activity_service import log_activity

logger = logging.getLogger("app.tickets")

PRIORITY_RANK = {
    TicketPriority.LOW: 1,
    TicketPriority.MEDIUM: 2,
    TicketPriority.HIGH: 3,
    TicketPriority.CRITICAL: 4,
}
STATUS_RANK = {
    TicketStatus.OPEN: 1,
    TicketStatus.REOPENED: 2,
    TicketStatus.ASSIGNED: 3,
    TicketStatus.IN_PROGRESS: 4,
    TicketStatus.ON_HOLD: 5,
    TicketStatus.RESOLVED: 6,
    TicketStatus.CLOSED: 7,
}
HIGH_PRIORITIES = (TicketPriority.HIGH, TicketPriority.CRITICAL)


def label(value: TicketStatus | TicketPriority | str) -> str:
    raw = value.value if hasattr(value, "value") else str(value)
    return raw.replace("_", " ").title()


def _now() -> datetime:
    return datetime.now(UTC)


def add_history(
    db: Session,
    ticket: Ticket,
    actor: User | None,
    action: HistoryAction,
    description: str,
    old_value: str | None = None,
    new_value: str | None = None,
) -> None:
    db.add(
        TicketHistory(
            ticket_id=ticket.id,
            changed_by=actor.id if actor else None,
            action_type=action,
            old_value=old_value[:255] if old_value else old_value,
            new_value=new_value[:255] if new_value else new_value,
            description=description,
        )
    )


def _with_people(stmt: Select) -> Select:
    return stmt.options(selectinload(Ticket.creator), selectinload(Ticket.assignee))


def _next_ticket_number(db: Session) -> str:
    return f"HD-{db.scalar(select(ticket_number_seq.next_value())):06d}"


def create_ticket(db: Session, user: User, data: TicketCreate) -> Ticket:
    ticket = Ticket(
        ticket_number=_next_ticket_number(db),
        title=data.title,
        description=data.description,
        category=data.category,
        priority=data.priority,
        status=TicketStatus.OPEN,
        created_by=user.id,
    )
    db.add(ticket)
    db.flush()
    add_history(
        db,
        ticket,
        user,
        HistoryAction.CREATED,
        f"Ticket created by {user.full_name}",
        new_value=TicketStatus.OPEN.value,
    )
    notification_service.notify(
        db,
        notification_service.active_it_staff_ids(db),
        title=f"New ticket {ticket.ticket_number}",
        message=f"{user.full_name} raised a {label(data.priority)} priority "
        f"{label(data.category)} ticket: {data.title}",
        ticket_id=ticket.id,
        exclude_user_id=user.id,
    )
    db.commit()
    logger.info(
        "Ticket created",
        extra={"ticket_id": ticket.id, "ticket_number": ticket.ticket_number, "actor_id": user.id},
    )
    return ticket


def _list_conditions(user: User, params: TicketListParams, mine_only: bool) -> list:
    conditions = []
    if mine_only or not is_staff(user):
        conditions.append(Ticket.created_by == user.id)
    if params.search and params.search.strip():
        term = f"%{escape_like(params.search.strip())}%"
        conditions.append(
            or_(
                Ticket.ticket_number.ilike(term, escape="\\"), Ticket.title.ilike(term, escape="\\")
            )
        )
    if params.status:
        conditions.append(Ticket.status.in_(params.status))
    if params.priority:
        conditions.append(Ticket.priority.in_(params.priority))
    if params.category:
        conditions.append(Ticket.category.in_(params.category))
    if params.assigned_to is not None:
        conditions.append(Ticket.assigned_to == params.assigned_to)
    if params.unassigned is True:
        conditions.append(Ticket.assigned_to.is_(None))
    elif params.unassigned is False:
        conditions.append(Ticket.assigned_to.is_not(None))
    if params.created_by is not None:
        conditions.append(Ticket.created_by == params.created_by)
    if params.created_from:
        conditions.append(Ticket.created_at >= datetime.combine(params.created_from, time.min, UTC))
    if params.created_to:
        end = datetime.combine(params.created_to + timedelta(days=1), time.min, UTC)
        conditions.append(Ticket.created_at < end)
    return conditions


def _sort_column(sort_by: str):
    if sort_by == "priority":
        return case(PRIORITY_RANK, value=Ticket.priority)
    if sort_by == "status":
        return case(STATUS_RANK, value=Ticket.status)
    return getattr(Ticket, sort_by)


def list_tickets(
    db: Session, user: User, params: TicketListParams, *, mine_only: bool = False
) -> Page[TicketListItem]:
    """Filtered, sorted, paginated listing. Employees only ever see their own tickets."""
    conditions = _list_conditions(user, params, mine_only)
    total = db.scalar(select(func.count()).select_from(Ticket).where(*conditions)) or 0
    order = asc if params.sort_order == "asc" else desc
    rows = db.scalars(
        _with_people(select(Ticket))
        .where(*conditions)
        .order_by(order(_sort_column(params.sort_by)), order(Ticket.id))
        .offset(params.offset)
        .limit(params.page_size)
    ).all()
    return Page[TicketListItem].build(
        [TicketListItem.model_validate(t) for t in rows], total, params
    )


def update_ticket(db: Session, user: User, ticket: Ticket, data: TicketUpdate) -> Ticket:
    ensure_can_edit_ticket(user, ticket)
    fields = data.model_fields_set
    if "resolution_notes" in fields and not is_staff(user):
        raise ForbiddenError(
            "Only IT staff can add resolution notes", code="RESOLUTION_NOTES_NOT_ALLOWED"
        )

    changed: list[str] = []
    if "title" in fields and data.title != ticket.title:
        add_history(
            db,
            ticket,
            user,
            HistoryAction.UPDATED,
            f"{user.full_name} changed the title",
            ticket.title,
            data.title,
        )
        ticket.title = data.title  # type: ignore[assignment]
        changed.append("title")
    if "description" in fields and data.description != ticket.description:
        add_history(
            db, ticket, user, HistoryAction.UPDATED, f"{user.full_name} updated the description"
        )
        ticket.description = data.description  # type: ignore[assignment]
        changed.append("description")
    if "category" in fields and data.category != ticket.category:
        add_history(
            db,
            ticket,
            user,
            HistoryAction.UPDATED,
            f"{user.full_name} changed the category from {label(ticket.category)} "
            f"to {label(data.category)}",  # type: ignore[arg-type]
            ticket.category.value,
            data.category.value,  # type: ignore[union-attr]
        )
        ticket.category = data.category  # type: ignore[assignment]
        changed.append("category")
    if "resolution_notes" in fields and data.resolution_notes != ticket.resolution_notes:
        add_history(
            db,
            ticket,
            user,
            HistoryAction.RESOLUTION_UPDATED,
            f"{user.full_name} updated the resolution notes",
        )
        ticket.resolution_notes = data.resolution_notes
        changed.append("resolution notes")

    if changed:
        notification_service.notify(
            db,
            [ticket.created_by, ticket.assigned_to],
            title=f"Ticket {ticket.ticket_number} updated",
            message=f"{user.full_name} updated the {', '.join(changed)}.",
            ticket_id=ticket.id,
            exclude_user_id=user.id,
        )
        db.commit()
        db.refresh(ticket)
    return ticket


def change_status(db: Session, user: User, ticket: Ticket, data: TicketStatusUpdate) -> Ticket:
    target = data.status
    ensure_valid_transition(user, ticket, target)
    if data.resolution_notes and target != TicketStatus.RESOLVED:
        raise BadRequestError(
            "Resolution notes can only be supplied when resolving a ticket",
            code="RESOLUTION_NOTES_NOT_EXPECTED",
        )

    old = ticket.status
    now = _now()
    if target == TicketStatus.RESOLVED:
        if not (data.resolution_notes or ticket.resolution_notes):
            raise BadRequestError(
                "Resolution notes are required to resolve a ticket",
                code="RESOLUTION_NOTES_REQUIRED",
            )
        if data.resolution_notes and data.resolution_notes != ticket.resolution_notes:
            ticket.resolution_notes = data.resolution_notes
            add_history(
                db,
                ticket,
                user,
                HistoryAction.RESOLUTION_UPDATED,
                f"{user.full_name} added resolution notes",
            )
        ticket.resolved_at = now
        ticket.closed_at = None
    elif target == TicketStatus.CLOSED:
        ticket.closed_at = now
    elif target == TicketStatus.REOPENED:
        ticket.resolved_at = None
        ticket.closed_at = None

    ticket.status = target
    action = {
        TicketStatus.REOPENED: HistoryAction.REOPENED,
        TicketStatus.CLOSED: HistoryAction.CLOSED,
    }.get(target, HistoryAction.STATUS_CHANGED)
    verb = {
        TicketStatus.REOPENED: "reopened the ticket",
        TicketStatus.CLOSED: "closed the ticket",
    }.get(target, f"changed the status from {label(old)} to {label(target)}")
    add_history(db, ticket, user, action, f"{user.full_name} {verb}", old.value, target.value)

    message = f"{user.full_name} {verb}."
    if target == TicketStatus.RESOLVED:
        message = f"{user.full_name} resolved your ticket. Review the resolution notes."
    notification_service.notify(
        db,
        [ticket.created_by, ticket.assigned_to],
        title=f"Ticket {ticket.ticket_number} is now {label(target)}",
        message=message,
        ticket_id=ticket.id,
        exclude_user_id=user.id,
    )
    db.commit()
    db.refresh(ticket)
    logger.info(
        "Ticket status changed",
        extra={"ticket_id": ticket.id, "from": old.value, "to": target.value, "actor_id": user.id},
    )
    return ticket


def change_priority(db: Session, user: User, ticket: Ticket, data: TicketPriorityUpdate) -> Ticket:
    if ticket.status == TicketStatus.CLOSED:
        raise BadRequestError("Closed tickets cannot be changed", code="TICKET_CLOSED")
    if data.priority == ticket.priority:
        raise BadRequestError(
            f"Priority is already '{data.priority.value}'", code="PRIORITY_UNCHANGED"
        )
    old = ticket.priority
    ticket.priority = data.priority
    add_history(
        db,
        ticket,
        user,
        HistoryAction.PRIORITY_CHANGED,
        f"{user.full_name} changed the priority from {label(old)} to {label(data.priority)}",
        old.value,
        data.priority.value,
    )
    notification_service.notify(
        db,
        [ticket.created_by, ticket.assigned_to],
        title=f"Ticket {ticket.ticket_number} priority changed",
        message=f"Priority changed from {label(old)} to {label(data.priority)}.",
        ticket_id=ticket.id,
        exclude_user_id=user.id,
    )
    db.commit()
    db.refresh(ticket)
    return ticket


def delete_ticket(db: Session, admin: User, ticket: Ticket) -> None:
    log_activity(
        db,
        ActivityAction.TICKET_DELETED,
        f"{admin.full_name} deleted ticket {ticket.ticket_number} ({ticket.title})",
        actor_id=admin.id,
    )
    db.delete(ticket)  # comments and history cascade in the database
    db.commit()
    logger.info("Ticket deleted", extra={"ticket_id": ticket.id, "actor_id": admin.id})


def list_history(db: Session, ticket: Ticket) -> list[TicketHistory]:
    return list(
        db.scalars(
            select(TicketHistory)
            .where(TicketHistory.ticket_id == ticket.id)
            .options(selectinload(TicketHistory.actor))
            .order_by(TicketHistory.changed_at, TicketHistory.id)
        )
    )


def get_summary(db: Session, user: User) -> TicketSummary:
    staff = is_staff(user)
    scope = [] if staff else [Ticket.created_by == user.id]

    status_counts = {s.value: 0 for s in TicketStatus}
    for status, count in db.execute(
        select(Ticket.status, func.count()).where(*scope).group_by(Ticket.status)
    ):
        status_counts[status.value] = count
    active = sum(status_counts[s.value] for s in ACTIVE_STATUSES)

    def count(*conditions) -> int:
        return db.scalar(select(func.count()).select_from(Ticket).where(*scope, *conditions)) or 0

    high_priority_active = count(
        Ticket.priority.in_(HIGH_PRIORITIES), Ticket.status.in_(ACTIVE_STATUSES)
    )
    recent = db.scalars(
        _with_people(select(Ticket))
        .where(*scope)
        .order_by(Ticket.updated_at.desc(), Ticket.id.desc())
        .limit(5)
    ).all()

    summary = TicketSummary(
        scope="all" if staff else "mine",
        total=sum(status_counts.values()),
        active=active,
        status_counts=status_counts,
        high_priority_active=high_priority_active,
        recent_tickets=[TicketListItem.model_validate(t) for t in recent],
    )
    if staff:
        summary.unassigned = count(Ticket.assigned_to.is_(None), Ticket.status.in_(ACTIVE_STATUSES))
        summary.assigned_to_me_active = count(
            Ticket.assigned_to == user.id, Ticket.status.in_(ACTIVE_STATUSES)
        )
        summary.workload = user_service.list_it_staff(db)
    return summary
