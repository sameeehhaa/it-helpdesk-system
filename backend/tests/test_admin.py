"""Administrator dashboard and statistics."""

from tests.conftest import auth_headers


def test_admin_dashboard_counts(client, admin, staff, employee, employee2, create_ticket):
    t1 = create_ticket(employee)
    create_ticket(employee2, priority="critical")
    client.post(
        f"/api/v1/tickets/{t1['id']}/assign",
        json={"assignee_id": staff.id},
        headers=auth_headers(staff),
    )
    response = client.get("/api/v1/admin/dashboard", headers=auth_headers(admin))
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["users"] == {
        "total": 4,
        "active": 4,
        "inactive": 0,
        "employees": 2,
        "it_staff": 1,
        "admins": 1,
    }
    tickets = data["tickets"]
    assert tickets["total"] == 2
    assert tickets["open"] == 1
    assert tickets["pending_assignment"] == 1
    assert tickets["status_counts"]["assigned"] == 1
    assert data["recent_activity"]
    assert data["recent_activity"][0]["source"] == "ticket"


def test_admin_statistics(client, admin, staff, employee, create_ticket):
    ticket = create_ticket(employee, category="network", priority="high")
    client.post(
        f"/api/v1/tickets/{ticket['id']}/assign",
        json={"assignee_id": staff.id},
        headers=auth_headers(staff),
    )
    client.patch(
        f"/api/v1/tickets/{ticket['id']}/status",
        json={"status": "resolved", "resolution_notes": "Restarted the switch."},
        headers=auth_headers(staff),
    )
    data = client.get("/api/v1/admin/statistics", headers=auth_headers(admin)).json()["data"]
    assert {i["key"]: i["count"] for i in data["by_category"]}["network"] == 1
    assert {i["key"]: i["count"] for i in data["by_priority"]}["high"] == 1
    assert {i["key"]: i["count"] for i in data["by_status"]}["resolved"] == 1
    assert len(data["daily"]) == 30
    assert data["daily"][-1]["created"] == 1
    assert data["daily"][-1]["resolved"] == 1
    assert data["average_resolution_hours"] is not None
    assert data["staff_performance"][0]["resolved_tickets"] == 1


def test_admin_endpoints_forbidden_for_others(client, employee, staff):
    for user in (employee, staff):
        for path in ("dashboard", "statistics"):
            response = client.get(f"/api/v1/admin/{path}", headers=auth_headers(user))
            assert response.status_code == 403
    assert client.get("/api/v1/admin/dashboard").status_code == 401
