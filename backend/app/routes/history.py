"""Ticket history endpoint."""

from fastapi import APIRouter

from app.core.dependencies import DbSession, ViewableTicket
from app.core.responses import APIResponse, error_responses, success
from app.schemas.ticket import HistoryOut
from app.services import ticket_service

router = APIRouter(prefix="/tickets", tags=["History"])


@router.get(
    "/{ticket_id}/history",
    response_model=APIResponse[list[HistoryOut]],
    summary="Ticket history",
    description="Ticket creator, IT staff or admin. Chronological audit trail of creation, "
    "assignment, status, priority and resolution changes.",
    responses=error_responses(401, 403, 404, 422),
)
def get_history(ticket: ViewableTicket, db: DbSession):
    history = ticket_service.list_history(db, ticket)
    return success([HistoryOut.model_validate(h) for h in history], "History retrieved")
