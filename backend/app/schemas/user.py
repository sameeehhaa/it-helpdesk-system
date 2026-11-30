from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from app.models.enums import UserRole
from app.schemas.common import (
    Department,
    FullName,
    NormalizedEmail,
    ORMModel,
    PageParams,
    StrictModel,
    StrongPassword,
)


class UserSummary(ORMModel):
    """Compact user reference embedded in tickets, comments and history."""

    id: int
    full_name: str
    email: str
    role: UserRole
    department: str | None = None


class UserOut(ORMModel):
    id: int
    full_name: str
    email: str
    role: UserRole
    department: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ORMModel.model_config | {
        "json_schema_extra": {
            "examples": [
                {
                    "id": 1,
                    "full_name": "Jane Employee",
                    "email": "jane@example.com",
                    "role": "employee",
                    "department": "Finance",
                    "is_active": True,
                    "created_at": "2026-01-01T09:00:00Z",
                    "updated_at": "2026-01-01T09:00:00Z",
                }
            ]
        }
    }


class UserCreate(StrictModel):
    """Admin-only: create a user with any role."""

    full_name: FullName
    email: NormalizedEmail
    password: StrongPassword
    role: UserRole = UserRole.EMPLOYEE
    department: Department | None = None


class UserUpdate(StrictModel):
    """Admin-only: update a user's details. Omitted fields are left unchanged."""

    full_name: FullName | None = None
    email: NormalizedEmail | None = None
    role: UserRole | None = None
    department: Department | None = None

    @model_validator(mode="after")
    def at_least_one_field(self) -> "UserUpdate":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")
        return self


class ProfileUpdate(StrictModel):
    """Fields any user may change on their own profile."""

    full_name: FullName | None = None
    department: Department | None = None

    @model_validator(mode="after")
    def at_least_one_field(self) -> "ProfileUpdate":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")
        return self


class UserStatusUpdate(StrictModel):
    is_active: bool


class UserListParams(PageParams):
    search: str | None = Field(default=None, max_length=100, description="Name or e-mail")
    role: UserRole | None = None
    is_active: bool | None = None
    sort_by: Literal["created_at", "full_name", "email", "role"] = "created_at"
    sort_order: Literal["asc", "desc"] = "desc"


class StaffWorkload(UserSummary):
    active_tickets: int = Field(description="Assigned tickets that are not resolved/closed")
