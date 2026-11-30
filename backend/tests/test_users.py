"""User management, profile and IT staff endpoints."""

from app.models.enums import UserRole
from tests.conftest import auth_headers

USERS = "/api/v1/users"


def test_admin_lists_users_with_pagination(client, admin, make_user):
    for _ in range(4):
        make_user()
    response = client.get(f"{USERS}?page=1&page_size=2", headers=auth_headers(admin))
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["total"] == 5
    assert data["total_pages"] == 3
    assert len(data["items"]) == 2


def test_admin_filters_users_by_role_and_search(client, admin, staff, employee):
    by_role = client.get(f"{USERS}?role=it_staff", headers=auth_headers(admin)).json()["data"]
    assert [u["id"] for u in by_role["items"]] == [staff.id]
    by_search = client.get(f"{USERS}?search=emma", headers=auth_headers(admin)).json()["data"]
    assert [u["id"] for u in by_search["items"]] == [employee.id]


def test_user_list_forbidden_for_employee_and_staff(client, employee, staff):
    assert client.get(USERS, headers=auth_headers(employee)).status_code == 403
    assert client.get(USERS, headers=auth_headers(staff)).status_code == 403


def test_get_user_permissions(client, employee, employee2, staff, admin):
    assert client.get(f"{USERS}/{employee.id}", headers=auth_headers(employee)).status_code == 200
    other = client.get(f"{USERS}/{employee2.id}", headers=auth_headers(employee))
    assert other.status_code == 403
    assert client.get(f"{USERS}/{employee.id}", headers=auth_headers(staff)).status_code == 200
    assert client.get(f"{USERS}/9999", headers=auth_headers(admin)).status_code == 404


def test_admin_creates_user_with_role(client, admin):
    response = client.post(
        USERS,
        json={
            "full_name": "New Staff",
            "email": "new.staff@example.com",
            "password": "Str0ng!Pass",
            "role": "it_staff",
        },
        headers=auth_headers(admin),
    )
    assert response.status_code == 201
    assert response.json()["data"]["role"] == "it_staff"


def test_admin_create_duplicate_email_returns_409(client, admin, employee):
    response = client.post(
        USERS,
        json={"full_name": "Dup", "email": employee.email, "password": "Str0ng!Pass"},
        headers=auth_headers(admin),
    )
    assert response.status_code == 409


def test_non_admin_cannot_create_users(client, staff):
    response = client.post(
        USERS,
        json={"full_name": "X Y", "email": "x@example.com", "password": "Str0ng!Pass"},
        headers=auth_headers(staff),
    )
    assert response.status_code == 403


def test_admin_updates_user_role(client, admin, employee):
    response = client.put(
        f"{USERS}/{employee.id}",
        json={"role": "it_staff", "department": "IT"},
        headers=auth_headers(admin),
    )
    assert response.status_code == 200
    assert response.json()["data"]["role"] == "it_staff"
    assert response.json()["data"]["department"] == "IT"


def test_admin_cannot_change_own_role_or_status(client, admin):
    role = client.put(f"{USERS}/{admin.id}", json={"role": "employee"}, headers=auth_headers(admin))
    assert role.status_code == 400
    status = client.patch(
        f"{USERS}/{admin.id}/status", json={"is_active": False}, headers=auth_headers(admin)
    )
    assert status.status_code == 400


def test_update_user_email_conflict(client, admin, employee, employee2):
    response = client.put(
        f"{USERS}/{employee.id}", json={"email": employee2.email}, headers=auth_headers(admin)
    )
    assert response.status_code == 409


def test_update_user_requires_a_field(client, admin, employee):
    response = client.put(f"{USERS}/{employee.id}", json={}, headers=auth_headers(admin))
    assert response.status_code == 422


def test_deactivate_and_reactivate_user(client, admin, employee):
    off = client.patch(
        f"{USERS}/{employee.id}/status", json={"is_active": False}, headers=auth_headers(admin)
    )
    assert off.status_code == 200 and off.json()["data"]["is_active"] is False
    login = client.post(
        "/api/v1/auth/login", json={"email": employee.email, "password": "Passw0rd!x"}
    )
    assert login.status_code == 403
    on = client.patch(
        f"{USERS}/{employee.id}/status", json={"is_active": True}, headers=auth_headers(admin)
    )
    assert on.json()["data"]["is_active"] is True


def test_cannot_deactivate_staff_with_active_tickets(client, admin, staff, employee, create_ticket):
    ticket = create_ticket(employee)
    client.post(
        f"/api/v1/tickets/{ticket['id']}/assign",
        json={"assignee_id": staff.id},
        headers=auth_headers(admin),
    )
    response = client.patch(
        f"{USERS}/{staff.id}/status", json={"is_active": False}, headers=auth_headers(admin)
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "STAFF_HAS_ACTIVE_TICKETS"


def test_it_staff_listing_with_workload(client, staff, staff2, employee, create_ticket, make_user):
    make_user(UserRole.IT_STAFF, is_active=False)
    ticket = create_ticket(employee)
    client.post(
        f"/api/v1/tickets/{ticket['id']}/assign",
        json={"assignee_id": staff.id},
        headers=auth_headers(staff),
    )
    response = client.get(f"{USERS}/it-staff", headers=auth_headers(staff))
    assert response.status_code == 200
    workload = {u["id"]: u["active_tickets"] for u in response.json()["data"]}
    assert workload == {staff.id: 1, staff2.id: 0}


def test_it_staff_listing_forbidden_for_employee(client, employee):
    assert client.get(f"{USERS}/it-staff", headers=auth_headers(employee)).status_code == 403


def test_update_own_profile(client, employee):
    response = client.put(
        f"{USERS}/me",
        json={"full_name": "Emma Updated", "department": "Legal"},
        headers=auth_headers(employee),
    )
    assert response.status_code == 200
    assert response.json()["data"]["full_name"] == "Emma Updated"


def test_profile_update_cannot_change_role_or_email(client, employee):
    response = client.put(f"{USERS}/me", json={"role": "admin"}, headers=auth_headers(employee))
    assert response.status_code == 422
    response = client.put(
        f"{USERS}/me", json={"email": "x@example.com"}, headers=auth_headers(employee)
    )
    assert response.status_code == 422
