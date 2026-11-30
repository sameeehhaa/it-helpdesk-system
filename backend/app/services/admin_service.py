"""System-wide statistics and activity for the administrator dashboard."""

from datetime import UTC, date, datetime, timedelta

from sqlalchemy import Date, cast, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.permissions import ACTIVE_STATUSES
from app.models.activity_log import ActivityLog
from app.models.enums import TicketCategory, TicketPriority, TicketStatus, UserRole
from app.models.ticket import Ticket
from app.models.ticket_history import TicketHistory
from app.models.user import User
from app.schemas.admin import (
    ActivityItem,
    AdminDashboard,
    AdminStatistics,
    CountItem,
    DailyCount,
    StaffPerformance,
    TicketCounts,
    UserCounts,
)
from app.schemas.user import UserSummary

STATISTICS_DAYS = 30


def _count(db: Session, model, *conditions) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0


def _status_counts(db: Session) -> dict[str, int]:
    counts = {s.value: 0 for s in TicketStatus}
    for status, count in db.execute(select(Ticket.status, func.count()).group_by(Ticket.status)):
        counts[status.value] = count
    return counts


def recent_activity(db: Session, limit: int = 15) -> list[ActivityItem]:
    history = db.scalars(
        select(TicketHistory)
        .options(selectinload(TicketHistory.actor), selectinload(TicketHistory.ticket))
        .order_by(TicketHistory.changed_at.desc(), TicketHistory.id.desc())
        .limit(limit)
    ).all()
    accounts = db.scalars(
        select(ActivityLog)
        .options(selectinload(ActivityLog.actor))
        .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
        .limit(limit)
    ).all()
    items = [
        ActivityItem(
            source="ticket",
            action=h.action_type.value,
            description=h.description,
            actor_name=h.actor.full_name if h.actor else None,
            ticket_id=h.ticket_id,
            ticket_number=h.ticket.ticket_number,
            timestamp=h.changed_at,
        )
        for h in history
    ] + [
        ActivityItem(
            source="account",
            action=a.action.value,
            description=a.description,
            actor_name=a.actor.full_name if a.actor else None,
            timestamp=a.created_at,
        )
        for a in accounts
    ]
    items.sort(key=lambda item: item.timestamp, reverse=True)
    return items[:limit]


def get_dashboard(db: Session) -> AdminDashboard:
    role_counts = {r.value: 0 for r in UserRole}
    for role, count in db.execute(select(User.role, func.count()).group_by(User.role)):
        role_counts[role.value] = count
    total_users = sum(role_counts.values())
    active_users = _count(db, User, User.is_active.is_(True))

    status_counts = _status_counts(db)
    return AdminDashboard(
        users=UserCounts(
            total=total_users,
            active=active_users,
            inactive=total_users - active_users,
            employees=role_counts[UserRole.EMPLOYEE.value],
            it_staff=role_counts[UserRole.IT_STAFF.value],
            admins=role_counts[UserRole.ADMIN.value],
        ),
        tickets=TicketCounts(
            total=sum(status_counts.values()),
            active=sum(status_counts[s.value] for s in ACTIVE_STATUSES),
            open=status_counts[TicketStatus.OPEN.value]
            + status_counts[TicketStatus.REOPENED.value],
            resolved=status_counts[TicketStatus.RESOLVED.value],
            closed=status_counts[TicketStatus.CLOSED.value],
            pending_assignment=_count(
                db, Ticket, Ticket.assigned_to.is_(None), Ticket.status.in_(ACTIVE_STATUSES)
            ),
            status_counts=status_counts,
        ),
        recent_activity=recent_activity(db),
    )


def get_statistics(db: Session) -> AdminStatistics:
    status_counts = _status_counts(db)

    def grouped(column, enum_cls) -> list[CountItem]:
        counts = {m.value: 0 for m in enum_cls}
        for key, count in db.execute(select(column, func.count()).group_by(column)):
            counts[key.value] = count
        return [CountItem(key=k, count=v) for k, v in counts.items()]

    today = datetime.now(UTC).date()
    start = today - timedelta(days=STATISTICS_DAYS - 1)
    start_dt = datetime.combine(start, datetime.min.time(), UTC)

    def per_day(column) -> dict[date, int]:
        day = cast(func.timezone("UTC", column), Date)
        return {
            d: c
            for d, c in db.execute(
                select(day, func.count()).where(column >= start_dt).group_by(day)
            )
        }

    created = per_day(Ticket.created_at)
    resolved = per_day(Ticket.resolved_at)
    daily = [
        DailyCount(date=d, created=created.get(d, 0), resolved=resolved.get(d, 0))
        for d in (start + timedelta(days=i) for i in range(STATISTICS_DAYS))
    ]

    avg_seconds = db.scalar(
        select(func.avg(func.extract("epoch", Ticket.resolved_at - Ticket.created_at))).where(
            Ticket.resolved_at.is_not(None)
        )
    )

    active_sq = (
        select(func.count())
        .select_from(Ticket)
        .where(Ticket.assigned_to == User.id, Ticket.status.in_(ACTIVE_STATUSES))
        .scalar_subquery()
    )
    resolved_sq = (
        select(func.count())
        .select_from(Ticket)
        .where(
            Ticket.assigned_to == User.id,
            Ticket.status.in_((TicketStatus.RESOLVED, TicketStatus.CLOSED)),
        )
        .scalar_subquery()
    )
    staff_rows = db.execute(
        select(User, active_sq, resolved_sq)
        .where(User.role == UserRole.IT_STAFF)
        .order_by(User.full_name)
    ).all()

    return AdminStatistics(
        by_status=[CountItem(key=k, count=v) for k, v in status_counts.items()],
        by_priority=grouped(Ticket.priority, TicketPriority),
        by_category=grouped(Ticket.category, TicketCategory),
        daily=daily,
        average_resolution_hours=round(float(avg_seconds) / 3600, 2) if avg_seconds else None,
        staff_performance=[
            StaffPerformance(
                user=UserSummary.model_validate(u), active_tickets=a, resolved_tickets=r
            )
            for u, a, r in staff_rows
        ],
    )
