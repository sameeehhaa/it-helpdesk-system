"""Development-only seed data.

Creates sample accounts (and a few demo tickets) so the application can be
explored immediately. Run from backend/:

    python -m app.seed

The command refuses to run when ENVIRONMENT=production. Running it again is
safe: existing accounts are left untouched and demo tickets are only created
when the database has no tickets yet.
"""

import sys

from sqlalchemy import func, select

from app.core.config import get_settings
from app.database import get_session_factory
from app.models import Ticket, User
from app.models.enums import TicketCategory, TicketPriority, TicketStatus, UserRole
from app.schemas.ticket import TicketCreate, TicketStatusUpdate
from app.services import assignment_service, comment_service, ticket_service, user_service

# Development-only credentials (documented in README). Never use in production.
DEV_USERS = [
    ("System Administrator", "admin@example.com", "Admin@12345", UserRole.ADMIN, "IT"),
    ("Ian Support", "it.staff@example.com", "Staff@12345", UserRole.IT_STAFF, "IT"),
    ("Sara Support", "it.staff2@example.com", "Staff@12345", UserRole.IT_STAFF, "IT"),
    ("Emma Employee", "employee@example.com", "Employee@123", UserRole.EMPLOYEE, "Finance"),
    ("Eric Employee", "employee2@example.com", "Employee@123", UserRole.EMPLOYEE, "Sales"),
]


def seed() -> None:
    settings = get_settings()
    if settings.is_production:
        sys.exit("Refusing to seed development data when ENVIRONMENT=production.")

    db = get_session_factory()()
    try:
        users: dict[str, User] = {}
        for full_name, email, password, role, department in DEV_USERS:
            user = db.scalars(select(User).where(User.email == email)).first()
            if user is None:
                user = user_service.create_user_record(
                    db,
                    full_name=full_name,
                    email=email,
                    password=password,
                    role=role,
                    department=department,
                )
                print(f"  created {role.value:<9} {email}")
            else:
                print(f"  exists  {role.value:<9} {email}")
            users[email] = user
        db.commit()

        if (db.scalar(select(func.count()).select_from(Ticket)) or 0) == 0:
            _seed_tickets(db, users)
        else:
            print("  tickets already present; skipping demo tickets")
    finally:
        db.close()


def _seed_tickets(db, users: dict[str, User]) -> None:
    emma = users["employee@example.com"]
    eric = users["employee2@example.com"]
    ian = users["it.staff@example.com"]

    t1 = ticket_service.create_ticket(
        db,
        emma,
        TicketCreate(
            title="Laptop will not power on",
            description="My laptop does not start since this morning. The charging light is off.",
            category=TicketCategory.HARDWARE,
            priority=TicketPriority.HIGH,
        ),
    )
    assignment_service.assign_ticket(db, ian, t1, ian.id)
    ticket_service.change_status(db, ian, t1, TicketStatusUpdate(status=TicketStatus.IN_PROGRESS))
    comment_service.add_comment(db, ian, t1, "Please bring the laptop and charger to the IT desk.")

    t2 = ticket_service.create_ticket(
        db,
        eric,
        TicketCreate(
            title="Cannot access shared drive",
            description="Getting 'access denied' when opening the Sales shared drive.",
            category=TicketCategory.ACCOUNT_ACCESS,
            priority=TicketPriority.MEDIUM,
        ),
    )
    assignment_service.assign_ticket(db, ian, t2, ian.id)
    ticket_service.change_status(
        db,
        ian,
        t2,
        TicketStatusUpdate(
            status=TicketStatus.RESOLVED,
            resolution_notes="Added the user to the Sales-Share security group.",
        ),
    )

    ticket_service.create_ticket(
        db,
        emma,
        TicketCreate(
            title="Outlook keeps asking for password",
            description="Outlook prompts for my password every few minutes since yesterday.",
            category=TicketCategory.EMAIL,
            priority=TicketPriority.LOW,
        ),
    )
    print("  created 3 demo tickets")


if __name__ == "__main__":
    print("Seeding development data...")
    seed()
    print("Done.")
