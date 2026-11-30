"""Ticket CRUD, listing, status and priority endpoints."""

from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.core.dependencies import (
    AdminUser,
    CurrentUser,
    DbSession,
    StaffUser,
    TicketForUpdate,
    ViewableTicket,
)
from app.core.responses import APIResponse, error_responses, success
from app.schemas.common import Page
from app.schemas.ticket import (
    TicketCreate,
    TicketCreated,
    TicketListItem,
    TicketListParams,
    TicketOut,
    TicketPriorityUpdate,
    TicketStatusUpdate,
    TicketSummary,
    TicketUpdate,
)
from app.services import ticket_service

router = APIRouter(prefix="/tickets", tags=["Tickets"])

LIST_DESCRIPTION = (
    "Search (`search` matches ticket number or title), filter by `status`, `priority`, "
    "`category` (each repeatable), `assigned_to`, `unassigned`, `created_by`, "
    "`created_from`/`created_to` (YYYY-MM-DD, UTC), sort by `created_at`, `updated_at`, "
    "`priority`, `status` or `ticket_number`, and paginate with `page`/`page_size`."
)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[TicketCreated],
    summary="Create a ticket",
    description="Any authenticated user. The ticket gets a unique number (HD-000001), "
    "status `open`, and IT staff are notified.",
    responses=error_responses(401, 415, 422),
)
def create_ticket(data: TicketCreate, user: CurrentUser, db: DbSession):
    ticket = ticket_service.create_ticket(db, user, data)
    payload = TicketCreated(
        ticket_id=ticket.id,
        ticket_number=ticket.ticket_number,
        status=ticket.status,
        ticket=TicketOut.model_validate(ticket),
    )
    return success(payload, "Ticket created successfully")


@router.get(
    "",
    response_model=APIResponse[Page[TicketListItem]],
    summary="List tickets",
    description="IT staff and admins see all tickets; employees see only their own. "
    + LIST_DESCRIPTION,
    responses=error_responses(401, 422),
)
def list_tickets(params: Annotated[TicketListParams, Query()], user: CurrentUser, db: DbSession):
    return success(ticket_service.list_tickets(db, user, params), "Tickets retrieved")


@router.get(
    "/my-tickets",
    response_model=APIResponse[Page[TicketListItem]],
    summary="List my tickets",
    description="Tickets created by the current user. " + LIST_DESCRIPTION,
    responses=error_responses(401, 422),
)
def my_tickets(params: Annotated[TicketListParams, Query()], user: CurrentUser, db: DbSession):
    return success(
        ticket_service.list_tickets(db, user, params, mine_only=True), "Tickets retrieved"
    )


@router.get(
    "/summary",
    response_model=APIResponse[TicketSummary],
    summary="Dashboard summary",
    description="Employees get counts for their own tickets; IT staff/admins get "
    "system-wide counts, unassigned and personal workload figures.",
    responses=error_responses(401),
)
def summary(user: CurrentUser, db: DbSession):
    return success(ticket_service.get_summary(db, user), "Summary retrieved")


@router.get(
    "/{ticket_id}",
    response_model=APIResponse[TicketOut],
    summary="Get a ticket",
    description="Creator, IT staff or admin. Other employees receive 403.",
    responses=error_responses(401, 403, 404, 422),
)
def get_ticket(ticket: ViewableTicket):
    return success(TicketOut.model_validate(ticket), "Ticket retrieved")


@router.put(
    "/{ticket_id}",
    response_model=APIResponse[TicketOut],
    summary="Update ticket details",
    description="IT staff/admins may edit any non-closed ticket and set `resolution_notes`. "
    "Creators may edit title, description and category while the ticket is still `open`.",
    responses=error_responses(400, 401, 403, 404, 415, 422),
)
def update_ticket(data: TicketUpdate, ticket: TicketForUpdate, user: CurrentUser, db: DbSession):
    ticket = ticket_service.update_ticket(db, user, ticket, data)
    return success(TicketOut.model_validate(ticket), "Ticket updated successfully")


@router.delete(
    "/{ticket_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a ticket",
    description="**Admin only.** Permanently deletes the ticket, its comments and history.",
    responses=error_responses(401, 403, 404, 422),
)
def delete_ticket(ticket: TicketForUpdate, admin: AdminUser, db: DbSession):
    ticket_service.delete_ticket(db, admin, ticket)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch(
    "/{ticket_id}/status",
    response_model=APIResponse[TicketOut],
    summary="Change ticket status",
    description="Valid transitions: assigned→in_progress/on_hold/resolved/closed, "
    "in_progress⇄on_hold, →resolved (needs resolution notes), resolved→closed/reopened, "
    "closed→reopened, reopened→in_progress/on_hold/resolved/closed, open→closed. "
    "Creators may only close an open or resolved ticket and reopen resolved/closed ones.",
    responses=error_responses(400, 401, 403, 404, 415, 422),
)
def change_status(
    data: TicketStatusUpdate, ticket: TicketForUpdate, user: CurrentUser, db: DbSession
):
    ticket = ticket_service.change_status(db, user, ticket, data)
    return success(TicketOut.model_validate(ticket), "Ticket status updated successfully")


@router.patch(
    "/{ticket_id}/priority",
    response_model=APIResponse[TicketOut],
    summary="Change ticket priority",
    description="**IT staff or admin.** Not allowed on closed tickets.",
    responses=error_responses(400, 401, 403, 404, 415, 422),
)
def change_priority(
    data: TicketPriorityUpdate, ticket: TicketForUpdate, user: StaffUser, db: DbSession
):
    ticket = ticket_service.change_priority(db, user, ticket, data)
    return success(TicketOut.model_validate(ticket), "Ticket priority updated successfully")
