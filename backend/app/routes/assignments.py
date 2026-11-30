"""Ticket assignment endpoints."""

from fastapi import APIRouter

from app.core.dependencies import DbSession, StaffUser, TicketForUpdate
from app.core.responses import APIResponse, error_responses, success
from app.schemas.ticket import TicketAssign, TicketOut
from app.services import assignment_service

router = APIRouter(prefix="/tickets", tags=["Assignment"])


@router.post(
    "/{ticket_id}/assign",
    response_model=APIResponse[TicketOut],
    summary="Assign a ticket",
    description="**IT staff or admin.** Assign to yourself or another active IT staff "
    "member. An open/reopened ticket becomes `assigned`. Re-assigning to the current "
    "assignee returns 409.",
    responses=error_responses(400, 401, 403, 404, 409, 415, 422),
)
def assign(data: TicketAssign, ticket: TicketForUpdate, user: StaffUser, db: DbSession):
    ticket = assignment_service.assign_ticket(db, user, ticket, data.assignee_id)
    return success(TicketOut.model_validate(ticket), "Ticket assigned successfully")


@router.patch(
    "/{ticket_id}/unassign",
    response_model=APIResponse[TicketOut],
    summary="Unassign a ticket",
    description="**IT staff or admin.** Removes the assignee and returns the ticket to `open`.",
    responses=error_responses(400, 401, 403, 404, 422),
)
def unassign(ticket: TicketForUpdate, user: StaffUser, db: DbSession):
    ticket = assignment_service.unassign_ticket(db, user, ticket)
    return success(TicketOut.model_validate(ticket), "Ticket unassigned successfully")
