"""Assignment, status lifecycle, priority, history, comments and notifications."""

import pytest

from tests.conftest import auth_headers

TICKETS = "/api/v1/tickets"


def assign(client, actor, ticket_id, assignee_id):
    return client.post(
        f"{TICKETS}/{ticket_id}/assign",
        json={"assignee_id": assignee_id},
        headers=auth_headers(actor),
    )


def set_status(client, actor, ticket_id, status, **extra):
    return client.patch(
        f"{TICKETS}/{ticket_id}/status",
        json={"status": status} | extra,
        headers=auth_headers(actor),
    )


def history_actions(client, user, ticket_id):
    response = client.get(f"{TICKETS}/{ticket_id}/history", headers=auth_headers(user))
    assert response.status_code == 200
    return [h["action_type"] for h in response.json()["data"]]


@pytest.fixture
def ticket(create_ticket, employee):
    return create_ticket(employee)


# --- assignment -------------------------------------------------------------


def test_staff_assigns_ticket_to_self(client, staff, employee, ticket):
    response = assign(client, staff, ticket["id"], staff.id)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["status"] == "assigned"
    assert data["assignee"]["id"] == staff.id
    assert history_actions(client, employee, ticket["id"]) == [
        "created",
        "assigned",
        "status_changed",
    ]


def test_staff_assigns_to_other_staff_and_reassigns(client, staff, staff2, ticket):
    assert assign(client, staff, ticket["id"], staff2.id).status_code == 200
    response = assign(client, staff, ticket["id"], staff.id)
    assert response.status_code == 200
    assert response.json()["data"]["assignee"]["id"] == staff.id


def test_assign_same_assignee_returns_409(client, staff, ticket):
    assign(client, staff, ticket["id"], staff.id)
    response = assign(client, staff, ticket["id"], staff.id)
    assert response.status_code == 409


def test_cannot_assign_to_employee_or_inactive_staff(client, staff, employee, make_user, ticket):
    from app.models.enums import UserRole

    inactive = make_user(UserRole.IT_STAFF, is_active=False)
    for assignee in (employee.id, inactive.id, 9999):
        response = assign(client, staff, ticket["id"], assignee)
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "INVALID_ASSIGNEE"


def test_employee_cannot_assign(client, employee, staff, ticket):
    assert assign(client, employee, ticket["id"], staff.id).status_code == 403


def test_admin_can_assign(client, admin, staff, ticket):
    assert assign(client, admin, ticket["id"], staff.id).status_code == 200


def test_unassign_returns_ticket_to_open(client, staff, ticket):
    assign(client, staff, ticket["id"], staff.id)
    response = client.patch(f"{TICKETS}/{ticket['id']}/unassign", headers=auth_headers(staff))
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "open"
    assert response.json()["data"]["assignee"] is None
    again = client.patch(f"{TICKETS}/{ticket['id']}/unassign", headers=auth_headers(staff))
    assert again.status_code == 400


# --- status lifecycle -------------------------------------------------------


def test_full_ticket_lifecycle(client, staff, employee, ticket):
    tid = ticket["id"]
    assign(client, staff, tid, staff.id)
    assert set_status(client, staff, tid, "in_progress").json()["data"]["status"] == "in_progress"
    assert set_status(client, staff, tid, "on_hold").status_code == 200
    assert set_status(client, staff, tid, "in_progress").status_code == 200

    no_notes = set_status(client, staff, tid, "resolved")
    assert no_notes.status_code == 400
    assert no_notes.json()["error"]["code"] == "RESOLUTION_NOTES_REQUIRED"

    resolved = set_status(client, staff, tid, "resolved", resolution_notes="Replaced the toner.")
    data = resolved.json()["data"]
    assert data["status"] == "resolved"
    assert data["resolution_notes"] == "Replaced the toner."
    assert data["resolved_at"] is not None

    # The employee can see the resolution and confirm (close) it.
    seen = client.get(f"{TICKETS}/{tid}", headers=auth_headers(employee)).json()["data"]
    assert seen["resolution_notes"] == "Replaced the toner."
    closed = set_status(client, employee, tid, "closed")
    assert closed.status_code == 200
    assert closed.json()["data"]["closed_at"] is not None

    reopened = set_status(client, employee, tid, "reopened")
    assert reopened.status_code == 200
    assert reopened.json()["data"]["resolved_at"] is None
    assert reopened.json()["data"]["closed_at"] is None

    assert history_actions(client, staff, tid) == [
        "created",
        "assigned",
        "status_changed",  # open -> assigned
        "status_changed",  # -> in_progress
        "status_changed",  # -> on_hold
        "status_changed",  # -> in_progress
        "resolution_updated",
        "status_changed",  # -> resolved
        "closed",
        "reopened",
    ]


@pytest.mark.parametrize(
    ("target", "code"),
    [
        ("resolved", "INVALID_STATUS_TRANSITION"),
        ("in_progress", "INVALID_STATUS_TRANSITION"),
        ("assigned", "INVALID_STATUS_TRANSITION"),
        ("open", "INVALID_STATUS_TRANSITION"),
    ],
)
def test_invalid_transitions_from_open(client, staff, ticket, target, code):
    response = set_status(client, staff, ticket["id"], target)
    assert response.status_code == 400
    assert response.json()["error"]["code"] in (code, "STATUS_UNCHANGED")


def test_same_status_is_rejected(client, staff, ticket):
    assign(client, staff, ticket["id"], staff.id)
    set_status(client, staff, ticket["id"], "in_progress")
    response = set_status(client, staff, ticket["id"], "in_progress")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "STATUS_UNCHANGED"


def test_employee_cannot_move_ticket_into_progress(client, staff, employee, ticket):
    assign(client, staff, ticket["id"], staff.id)
    response = set_status(client, employee, ticket["id"], "in_progress")
    assert response.status_code == 403


def test_employee_can_withdraw_open_ticket(client, employee, ticket):
    assert set_status(client, employee, ticket["id"], "closed").status_code == 200


def test_other_employee_cannot_change_status(client, employee2, ticket):
    assert set_status(client, employee2, ticket["id"], "closed").status_code == 403


def test_resolution_notes_only_with_resolve(client, staff, ticket):
    assign(client, staff, ticket["id"], staff.id)
    response = set_status(client, staff, ticket["id"], "in_progress", resolution_notes="Some notes")
    assert response.status_code == 400


def test_reopened_ticket_can_be_reassigned(client, staff, staff2, employee, ticket):
    tid = ticket["id"]
    assign(client, staff, tid, staff.id)
    set_status(client, staff, tid, "resolved", resolution_notes="Fixed the issue.")
    set_status(client, employee, tid, "reopened")
    assert assign(client, staff, tid, staff2.id).json()["data"]["status"] == "assigned"


def test_resolved_ticket_cannot_be_assigned(client, staff, staff2, ticket):
    assign(client, staff, ticket["id"], staff.id)
    set_status(client, staff, ticket["id"], "resolved", resolution_notes="Fixed the issue.")
    response = assign(client, staff, ticket["id"], staff2.id)
    assert response.status_code == 400


# --- priority ---------------------------------------------------------------


def test_staff_changes_priority_with_history(client, staff, employee, ticket):
    response = client.patch(
        f"{TICKETS}/{ticket['id']}/priority",
        json={"priority": "critical"},
        headers=auth_headers(staff),
    )
    assert response.status_code == 200
    assert response.json()["data"]["priority"] == "critical"
    history = client.get(f"{TICKETS}/{ticket['id']}/history", headers=auth_headers(employee))
    last = history.json()["data"][-1]
    assert last["action_type"] == "priority_changed"
    assert (last["old_value"], last["new_value"]) == ("medium", "critical")
    assert last["actor"]["id"] == staff.id


def test_employee_cannot_change_priority(client, employee, ticket):
    response = client.patch(
        f"{TICKETS}/{ticket['id']}/priority",
        json={"priority": "critical"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 403


def test_priority_unchanged_and_closed_rejected(client, staff, employee, ticket):
    url = f"{TICKETS}/{ticket['id']}/priority"
    same = client.patch(url, json={"priority": "medium"}, headers=auth_headers(staff))
    assert same.status_code == 400
    set_status(client, employee, ticket["id"], "closed")
    closed = client.patch(url, json={"priority": "high"}, headers=auth_headers(staff))
    assert closed.status_code == 400


# --- comments ---------------------------------------------------------------


def test_creator_and_staff_exchange_comments(client, employee, staff, ticket):
    url = f"{TICKETS}/{ticket['id']}/comments"
    first = client.post(url, json={"comment": "Any update?"}, headers=auth_headers(employee))
    assert first.status_code == 201
    assert first.json()["data"]["author"]["id"] == employee.id
    client.post(url, json={"comment": "Looking into it now."}, headers=auth_headers(staff))
    comments = client.get(url, headers=auth_headers(employee)).json()["data"]
    assert [c["comment"] for c in comments] == ["Any update?", "Looking into it now."]


def test_other_employee_cannot_comment(client, employee2, ticket):
    response = client.post(
        f"{TICKETS}/{ticket['id']}/comments",
        json={"comment": "Hi"},
        headers=auth_headers(employee2),
    )
    assert response.status_code == 403


def test_comment_validation(client, employee, ticket):
    url = f"{TICKETS}/{ticket['id']}/comments"
    assert (
        client.post(url, json={"comment": "   "}, headers=auth_headers(employee)).status_code == 422
    )
    too_long = {"comment": "x" * 2001}
    assert client.post(url, json=too_long, headers=auth_headers(employee)).status_code == 422


def test_cannot_comment_on_closed_ticket(client, employee, ticket):
    set_status(client, employee, ticket["id"], "closed")
    response = client.post(
        f"{TICKETS}/{ticket['id']}/comments",
        json={"comment": "Hello"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "TICKET_CLOSED"


# --- notifications ----------------------------------------------------------


def test_notifications_flow(client, employee, staff, ticket):
    assign(client, staff, ticket["id"], staff.id)
    client.post(
        f"{TICKETS}/{ticket['id']}/comments", json={"comment": "On it"}, headers=auth_headers(staff)
    )
    response = client.get("/api/v1/notifications", headers=auth_headers(employee))
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["unread_count"] == 2
    titles = [n["title"] for n in data["items"]]
    assert titles[0].startswith("New comment")  # newest first

    first_id = data["items"][0]["id"]
    read = client.patch(f"/api/v1/notifications/{first_id}/read", headers=auth_headers(employee))
    assert read.status_code == 200 and read.json()["data"]["is_read"] is True
    unread = client.get("/api/v1/notifications?unread_only=true", headers=auth_headers(employee))
    assert unread.json()["data"]["total"] == 1

    all_read = client.patch("/api/v1/notifications/read-all", headers=auth_headers(employee))
    assert all_read.json()["data"]["updated"] == 1
    after = client.get("/api/v1/notifications", headers=auth_headers(employee)).json()["data"]
    assert after["unread_count"] == 0


def test_actor_is_not_notified_of_own_actions(client, staff, ticket):
    assign(client, staff, ticket["id"], staff.id)
    data = client.get("/api/v1/notifications", headers=auth_headers(staff)).json()["data"]
    # Only the "new ticket" notification; not the self-assignment.
    assert [n["title"] for n in data["items"]] == [f"New ticket {ticket['ticket_number']}"]


def test_cannot_read_another_users_notification(client, employee, employee2, staff, ticket):
    assign(client, staff, ticket["id"], staff.id)
    notification_id = client.get("/api/v1/notifications", headers=auth_headers(employee)).json()[
        "data"
    ]["items"][0]["id"]
    response = client.patch(
        f"/api/v1/notifications/{notification_id}/read", headers=auth_headers(employee2)
    )
    assert response.status_code == 404
