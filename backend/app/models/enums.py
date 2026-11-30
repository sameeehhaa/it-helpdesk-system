"""Domain enumerations shared by models, schemas and services.

Values are stored as lowercase strings (VARCHAR + CHECK constraint) rather than
native PostgreSQL enums, which keeps Alembic migrations simple when values change.
"""

from enum import StrEnum


class UserRole(StrEnum):
    EMPLOYEE = "employee"
    IT_STAFF = "it_staff"
    ADMIN = "admin"


class TicketStatus(StrEnum):
    OPEN = "open"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    ON_HOLD = "on_hold"
    RESOLVED = "resolved"
    CLOSED = "closed"
    REOPENED = "reopened"


class TicketPriority(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class TicketCategory(StrEnum):
    HARDWARE = "hardware"
    SOFTWARE = "software"
    NETWORK = "network"
    EMAIL = "email"
    ACCOUNT_ACCESS = "account_access"
    OTHER = "other"


class HistoryAction(StrEnum):
    CREATED = "created"
    UPDATED = "updated"
    ASSIGNED = "assigned"
    UNASSIGNED = "unassigned"
    STATUS_CHANGED = "status_changed"
    PRIORITY_CHANGED = "priority_changed"
    RESOLUTION_UPDATED = "resolution_updated"
    REOPENED = "reopened"
    CLOSED = "closed"


class ActivityAction(StrEnum):
    USER_REGISTERED = "user_registered"
    USER_LOGIN = "user_login"
    USER_CREATED = "user_created"
    USER_UPDATED = "user_updated"
    USER_ROLE_CHANGED = "user_role_changed"
    USER_DEACTIVATED = "user_deactivated"
    USER_REACTIVATED = "user_reactivated"
    PASSWORD_CHANGED = "password_changed"  # noqa: S105 - enum label
    TICKET_DELETED = "ticket_deleted"
