"""Ticket creation, visibility, updates, deletion, search, filtering, pagination."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.models import Notification, Ticket
from tests.conftest import auth_headers

TICKETS = "/api/v1/tickets"


def test_employee_creates_ticket(client, employee, staff, staff2, db):
    response = client.post(
        TICKETS,
        json={
            "title": "  Laptop will not boot  ",
            "description": "Black screen after the vendor logo appears.",
            "category": "hardware",
            "priority": "high",
        },
        headers=auth_headers(employee),
    )
    assert response.status_code == 201
    body = response.json()
    assert body["message"] == "Ticket created successfully"
    data = body["data"]
    assert data["ticket_number"] == "HD-000001"
    assert data["status"] == "open"
    ticket = data["ticket"]
    assert ticket["title"] == "Laptop will not boot"  # whitespace trimmed
    assert ticket["creator"]["id"] == employee.id
    assert ticket["assignee"] is None
    assert ticket["created_at"]
    notified = set(db.scalars(select(Notification.user_id)))
    assert notified == {staff.id, staff2.id}


def test_ticket_numbers_are_unique_and_sequential(create_ticket, employee):
    numbers = [create_ticket(employee)["ticket_number"] for _ in range(3)]
    assert numbers == ["HD-000001", "HD-000002", "HD-000003"]


def test_create_ticket_validation(client, employee):
    response = client.post(
        TICKETS,
        json={"title": "abc", "description": "short", "category": "food", "priority": "urgent"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 422
    fields = {d["field"] for d in response.json()["error"]["details"]}
    assert fields == {"title", "description", "category", "priority"}


def test_create_ticket_requires_auth(client):
    assert client.post(TICKETS, json={}).status_code == 401


def test_create_ticket_rejects_non_json(client, employee):
    response = client.post(
        TICKETS, content="title=x", headers=auth_headers(employee) | {"Content-Type": "text/plain"}
    )
    assert response.status_code == 415


def test_employee_sees_only_own_tickets(client, employee, employee2, staff, create_ticket):
    own = create_ticket(employee)
    create_ticket(employee2)
    emp_list = client.get(TICKETS, headers=auth_headers(employee)).json()["data"]
    assert [t["id"] for t in emp_list["items"]] == [own["id"]]
    staff_list = client.get(TICKETS, headers=auth_headers(staff)).json()["data"]
    assert staff_list["total"] == 2


def test_my_tickets_for_staff_shows_only_their_own(client, staff, employee, create_ticket):
    create_ticket(employee)
    mine = create_ticket(staff)
    data = client.get(f"{TICKETS}/my-tickets", headers=auth_headers(staff)).json()["data"]
    assert [t["id"] for t in data["items"]] == [mine["id"]]


def test_employee_cannot_view_other_employees_ticket(client, employee, employee2, create_ticket):
    ticket = create_ticket(employee2)
    for path in ("", "/comments", "/history"):
        response = client.get(f"{TICKETS}/{ticket['id']}{path}", headers=auth_headers(employee))
        assert response.status_code == 403, path
        assert response.json()["error"]["code"] == "TICKET_ACCESS_DENIED"


def test_ticket_details_visible_to_creator_and_staff(client, employee, staff, create_ticket):
    ticket = create_ticket(employee)
    for user in (employee, staff):
        response = client.get(f"{TICKETS}/{ticket['id']}", headers=auth_headers(user))
        assert response.status_code == 200
        assert response.json()["data"]["description"]


def test_missing_ticket_returns_404(client, staff):
    response = client.get(f"{TICKETS}/999", headers=auth_headers(staff))
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "TICKET_NOT_FOUND"


def test_invalid_ticket_id_returns_422(client, staff):
    assert client.get(f"{TICKETS}/0", headers=auth_headers(staff)).status_code == 422
    assert client.get(f"{TICKETS}/abc", headers=auth_headers(staff)).status_code == 422


def test_creator_can_edit_open_ticket(client, employee, create_ticket):
    ticket = create_ticket(employee)
    response = client.put(
        f"{TICKETS}/{ticket['id']}",
        json={"title": "Printer jams on tray 2", "category": "other"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 200
    assert response.json()["data"]["title"] == "Printer jams on tray 2"
    history = client.get(f"{TICKETS}/{ticket['id']}/history", headers=auth_headers(employee))
    actions = [h["action_type"] for h in history.json()["data"]]
    assert actions == ["created", "updated", "updated"]


def test_creator_cannot_edit_after_assignment(client, employee, staff, create_ticket):
    ticket = create_ticket(employee)
    client.post(
        f"{TICKETS}/{ticket['id']}/assign",
        json={"assignee_id": staff.id},
        headers=auth_headers(staff),
    )
    response = client.put(
        f"{TICKETS}/{ticket['id']}", json={"title": "Changed title"}, headers=auth_headers(employee)
    )
    assert response.status_code == 403


def test_employee_cannot_set_resolution_notes(client, employee, create_ticket):
    ticket = create_ticket(employee)
    response = client.put(
        f"{TICKETS}/{ticket['id']}",
        json={"resolution_notes": "I fixed it myself"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 403


def test_staff_adds_resolution_notes(client, employee, staff, create_ticket):
    ticket = create_ticket(employee)
    response = client.put(
        f"{TICKETS}/{ticket['id']}",
        json={"resolution_notes": "Cleared the paper path."},
        headers=auth_headers(staff),
    )
    assert response.status_code == 200
    assert response.json()["data"]["resolution_notes"] == "Cleared the paper path."


def test_update_rejects_null_fields(client, employee, create_ticket):
    ticket = create_ticket(employee)
    response = client.put(
        f"{TICKETS}/{ticket['id']}", json={"title": None}, headers=auth_headers(employee)
    )
    assert response.status_code == 422


def test_only_admin_can_delete(client, employee, staff, admin, create_ticket, db):
    ticket = create_ticket(employee)
    url = f"{TICKETS}/{ticket['id']}"
    assert client.delete(url, headers=auth_headers(employee)).status_code == 403
    assert client.delete(url, headers=auth_headers(staff)).status_code == 403
    response = client.delete(url, headers=auth_headers(admin))
    assert response.status_code == 204
    assert response.content == b""
    assert db.get(Ticket, ticket["id"]) is None
    assert client.get(url, headers=auth_headers(admin)).status_code == 404


# --- search / filter / sort / pagination ------------------------------------


def _ids(response):
    assert response.status_code == 200, response.text
    return [t["id"] for t in response.json()["data"]["items"]]


def test_search_by_ticket_number_and_title(client, staff, employee, create_ticket):
    a = create_ticket(employee, title="VPN keeps disconnecting")
    b = create_ticket(employee, title="Monitor flickers badly")
    headers = auth_headers(staff)
    assert _ids(client.get(f"{TICKETS}?search=vpn", headers=headers)) == [a["id"]]
    assert _ids(client.get(f"{TICKETS}?search={b['ticket_number']}", headers=headers)) == [b["id"]]
    assert _ids(client.get(f"{TICKETS}?search=%25", headers=headers)) == []  # literal %


def test_filter_by_status_priority_category(client, staff, employee, create_ticket):
    low = create_ticket(employee, priority="low", category="software")
    crit = create_ticket(employee, priority="critical", category="network")
    client.post(
        f"{TICKETS}/{crit['id']}/assign",
        json={"assignee_id": staff.id},
        headers=auth_headers(staff),
    )
    headers = auth_headers(staff)
    assert _ids(client.get(f"{TICKETS}?priority=critical", headers=headers)) == [crit["id"]]
    assert _ids(client.get(f"{TICKETS}?category=software", headers=headers)) == [low["id"]]
    assert _ids(client.get(f"{TICKETS}?status=assigned", headers=headers)) == [crit["id"]]
    both = client.get(f"{TICKETS}?priority=low&priority=critical", headers=headers)
    assert sorted(_ids(both)) == sorted([low["id"], crit["id"]])


def test_filter_by_assignment(client, staff, staff2, employee, create_ticket):
    a = create_ticket(employee)
    b = create_ticket(employee)
    client.post(
        f"{TICKETS}/{a['id']}/assign", json={"assignee_id": staff2.id}, headers=auth_headers(staff)
    )
    headers = auth_headers(staff)
    assert _ids(client.get(f"{TICKETS}?assigned_to={staff2.id}", headers=headers)) == [a["id"]]
    assert _ids(client.get(f"{TICKETS}?unassigned=true", headers=headers)) == [b["id"]]


def test_filter_by_creation_date(client, staff, employee, create_ticket, db):
    old = create_ticket(employee)
    new = create_ticket(employee)
    db.get(Ticket, old["id"]).created_at = datetime.now(UTC) - timedelta(days=10)
    db.commit()
    headers = auth_headers(staff)
    today = datetime.now(UTC).date()
    recent = client.get(f"{TICKETS}?created_from={today - timedelta(days=1)}", headers=headers)
    assert _ids(recent) == [new["id"]]
    older = client.get(f"{TICKETS}?created_to={today - timedelta(days=5)}", headers=headers)
    assert _ids(older) == [old["id"]]


def test_invalid_date_range_returns_422(client, staff):
    response = client.get(
        f"{TICKETS}?created_from=2026-05-02&created_to=2026-05-01", headers=auth_headers(staff)
    )
    assert response.status_code == 422


def test_sort_by_priority(client, staff, employee, create_ticket):
    ids = {
        p: create_ticket(employee, priority=p)["id"] for p in ("medium", "critical", "low", "high")
    }
    desc = _ids(
        client.get(f"{TICKETS}?sort_by=priority&sort_order=desc", headers=auth_headers(staff))
    )
    assert desc == [ids["critical"], ids["high"], ids["medium"], ids["low"]]


def test_sort_by_created_date(client, staff, employee, create_ticket):
    first = create_ticket(employee)["id"]
    second = create_ticket(employee)["id"]
    asc = _ids(
        client.get(f"{TICKETS}?sort_by=created_at&sort_order=asc", headers=auth_headers(staff))
    )
    assert asc == [first, second]


def test_pagination(client, staff, employee, create_ticket):
    for _ in range(5):
        create_ticket(employee)
    page2 = client.get(f"{TICKETS}?page=2&page_size=2", headers=auth_headers(staff)).json()["data"]
    assert page2["total"] == 5
    assert page2["page"] == 2
    assert page2["total_pages"] == 3
    assert len(page2["items"]) == 2
    empty = client.get(f"{TICKETS}?page=9&page_size=2", headers=auth_headers(staff)).json()["data"]
    assert empty["items"] == []


def test_invalid_pagination_and_unknown_params_return_422(client, staff):
    headers = auth_headers(staff)
    assert client.get(f"{TICKETS}?page_size=500", headers=headers).status_code == 422
    assert client.get(f"{TICKETS}?page=0", headers=headers).status_code == 422
    assert client.get(f"{TICKETS}?sort_by=password", headers=headers).status_code == 422
    assert client.get(f"{TICKETS}?status=bogus", headers=headers).status_code == 422


# --- summary ----------------------------------------------------------------


def test_employee_summary_counts_own_tickets(client, employee, employee2, create_ticket):
    create_ticket(employee, priority="critical")
    create_ticket(employee)
    create_ticket(employee2)
    data = client.get(f"{TICKETS}/summary", headers=auth_headers(employee)).json()["data"]
    assert data["scope"] == "mine"
    assert data["total"] == 2
    assert data["status_counts"]["open"] == 2
    assert data["high_priority_active"] == 1
    assert data["unassigned"] is None and data["workload"] is None
    assert len(data["recent_tickets"]) == 2


def test_staff_summary_includes_workload(client, staff, employee, create_ticket):
    a = create_ticket(employee)
    create_ticket(employee)
    client.post(
        f"{TICKETS}/{a['id']}/assign", json={"assignee_id": staff.id}, headers=auth_headers(staff)
    )
    data = client.get(f"{TICKETS}/summary", headers=auth_headers(staff)).json()["data"]
    assert data["scope"] == "all"
    assert data["total"] == 2
    assert data["unassigned"] == 1
    assert data["assigned_to_me_active"] == 1
    assert data["workload"][0]["active_tickets"] == 1
