from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.user import UserSummary


class UserCounts(BaseModel):
    total: int
    active: int
    inactive: int
    employees: int
    it_staff: int
    admins: int


class TicketCounts(BaseModel):
    total: int
    active: int
    open: int
    resolved: int
    closed: int
    pending_assignment: int
    status_counts: dict[str, int]


class ActivityItem(BaseModel):
    source: Literal["ticket", "account"]
    action: str
    description: str
    actor_name: str | None
    ticket_id: int | None = None
    ticket_number: str | None = None
    timestamp: datetime


class AdminDashboard(BaseModel):
    users: UserCounts
    tickets: TicketCounts
    recent_activity: list[ActivityItem]


class CountItem(BaseModel):
    key: str
    count: int


class DailyCount(BaseModel):
    date: date
    created: int
    resolved: int


class StaffPerformance(BaseModel):
    user: UserSummary
    active_tickets: int
    resolved_tickets: int


class AdminStatistics(BaseModel):
    by_status: list[CountItem]
    by_priority: list[CountItem]
    by_category: list[CountItem]
    daily: list[DailyCount]
    average_resolution_hours: float | None
    staff_performance: list[StaffPerformance]
