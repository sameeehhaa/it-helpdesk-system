"""Database constraints, cascades and migration consistency."""

import pytest
from alembic import command
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.models import Comment, Notification, TicketHistory
from tests.conftest import alembic_config, auth_headers


def test_models_match_migrations():
    """Fails if a model change was made without generating a migration."""
    command.check(alembic_config())


def test_email_is_unique_at_database_level(db, employee):
    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO users (full_name, email, password_hash, role) "
                "VALUES ('Dup', :email, 'x', 'employee')"
            ),
            {"email": employee.email},
        )
    db.rollback()


def test_invalid_enum_value_rejected_by_check_constraint(db, employee):
    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO users (full_name, email, password_hash, role) "
                "VALUES ('Bad', 'bad@example.com', 'x', 'superuser')"
            )
        )
    db.rollback()


def test_ticket_number_is_unique(db, employee, create_ticket):
    ticket = create_ticket(employee)
    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO tickets (ticket_number, title, description, category, priority, "
                "status, created_by) VALUES (:n, 'title', 'desc', 'other', 'low', 'open', :u)"
            ),
            {"n": ticket["ticket_number"], "u": employee.id},
        )
    db.rollback()


def test_ticket_requires_existing_creator(db):
    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO tickets (ticket_number, title, description, category, priority, "
                "status, created_by) VALUES ('HD-X', 'title', 'desc', 'other', 'low', 'open', 999)"
            )
        )
    db.rollback()


def test_deleting_ticket_cascades_and_nulls_notifications(
    client, db, admin, staff, employee, create_ticket
):
    ticket = create_ticket(employee)
    client.post(
        f"/api/v1/tickets/{ticket['id']}/comments",
        json={"comment": "hello"},
        headers=auth_headers(employee),
    )
    assert (
        client.delete(f"/api/v1/tickets/{ticket['id']}", headers=auth_headers(admin)).status_code
        == 204
    )
    db.expire_all()
    assert db.query(Comment).count() == 0
    assert db.query(TicketHistory).count() == 0
    notifications = db.query(Notification).all()
    assert notifications  # staff "new ticket" notification survives ...
    assert all(n.ticket_id is None for n in notifications)  # ... without the dangling link


def test_user_with_tickets_cannot_be_hard_deleted(db, employee, create_ticket):
    create_ticket(employee)
    with pytest.raises(IntegrityError):
        db.execute(text("DELETE FROM users WHERE id = :id"), {"id": employee.id})
    db.rollback()
