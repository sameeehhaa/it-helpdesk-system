from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

from app.models.enums import HistoryAction, TicketCategory, TicketPriority, TicketStatus
from app.schemas.common import ORMModel, PageParams, StrictModel
from app.schemas.user import StaffWorkload, UserSummary

TicketTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=200)]
TicketDescription = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=10, max_length=5000)
]
ResolutionNotes = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=5, max_length=5000)
]


class TicketCreate(StrictModel):
    title: TicketTitle
    description: TicketDescription
    category: TicketCategory
    priority: TicketPriority = TicketPriority.MEDIUM

    model_config = StrictModel.model_config | {
        "json_schema_extra": {
            "examples": [
                {
                    "title": "Laptop does not power on",
                    "description": "My laptop will not start since this morning; "
                    "the charging light is off.",
                    "category": "hardware",
                    "priority": "high",
                }
            ]
        }
    }


class TicketUpdate(StrictModel):
    """Edit ticket details. ``resolution_notes`` may only be set by IT staff/admins."""

    title: TicketTitle | None = None
    description: TicketDescription | None = None
    category: TicketCategory | None = None
    resolution_notes: ResolutionNotes | None = None

    @model_validator(mode="after")
    def at_least_one_field(self) -> "TicketUpdate":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")
        for name in self.model_fields_set:
            if getattr(self, name) is None:
                raise ValueError(f"'{name}' cannot be null")
        return self


class TicketStatusUpdate(StrictModel):
    status: TicketStatus
    resolution_notes: ResolutionNotes | None = Field(
        default=None, description="Required when resolving a ticket that has no notes yet"
    )

    model_config = StrictModel.model_config | {
        "json_schema_extra": {
            "examples": [
                {"status": "in_progress"},
                {"status": "resolved", "resolution_notes": "Replaced the faulty power adapter."},
            ]
        }
    }


class TicketPriorityUpdate(StrictModel):
    priority: TicketPriority


class TicketAssign(StrictModel):
    assignee_id: int = Field(ge=1, description="ID of an active IT staff user")


class TicketListItem(ORMModel):
    id: int
    ticket_number: str
    title: str
    category: TicketCategory
    priority: TicketPriority
    status: TicketStatus
    creator: UserSummary
    assignee: UserSummary | None
    created_at: datetime
    updated_at: datetime


class TicketOut(TicketListItem):
    description: str
    resolution_notes: str | None
    resolved_at: datetime | None
    closed_at: datetime | None


class TicketCreated(BaseModel):
    ticket_id: int
    ticket_number: str
    status: TicketStatus
    ticket: TicketOut


class TicketListParams(PageParams):
    search: str | None = Field(
        default=None, max_length=100, description="Matches ticket number or title"
    )
    status: list[TicketStatus] | None = Field(default=None, description="Repeatable")
    priority: list[TicketPriority] | None = Field(default=None, description="Repeatable")
    category: list[TicketCategory] | None = Field(default=None, description="Repeatable")
    assigned_to: int | None = Field(default=None, ge=1, description="Assignee user ID")
    unassigned: bool | None = Field(default=None, description="true = only unassigned")
    created_by: int | None = Field(default=None, ge=1, description="Creator user ID (staff)")
    created_from: date | None = Field(default=None, description="Created on/after (YYYY-MM-DD)")
    created_to: date | None = Field(default=None, description="Created on/before (YYYY-MM-DD)")
    sort_by: Literal["created_at", "updated_at", "priority", "status", "ticket_number"] = (
        "created_at"
    )
    sort_order: Literal["asc", "desc"] = "desc"

    @model_validator(mode="after")
    def valid_date_range(self) -> "TicketListParams":
        if self.created_from and self.created_to and self.created_from > self.created_to:
            raise ValueError("created_from must be on or before created_to")
        return self


class HistoryOut(ORMModel):
    id: int
    ticket_id: int
    action_type: HistoryAction
    old_value: str | None
    new_value: str | None
    description: str
    changed_at: datetime
    actor: UserSummary | None


class StatusCount(BaseModel):
    status: TicketStatus
    count: int


class TicketSummary(BaseModel):
    """Dashboard figures. Employees get their own tickets; staff get system-wide."""

    scope: Literal["mine", "all"]
    total: int
    active: int
    status_counts: dict[str, int]
    high_priority_active: int
    unassigned: int | None = None
    assigned_to_me_active: int | None = None
    recent_tickets: list[TicketListItem]
    workload: list[StaffWorkload] | None = None
