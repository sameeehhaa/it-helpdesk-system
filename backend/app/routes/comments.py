"""Ticket comment endpoints."""

from fastapi import APIRouter, status

from app.core.dependencies import CurrentUser, DbSession, ViewableTicket
from app.core.responses import APIResponse, error_responses, success
from app.schemas.comment import CommentCreate, CommentOut
from app.services import comment_service

router = APIRouter(prefix="/tickets", tags=["Comments"])


@router.post(
    "/{ticket_id}/comments",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[CommentOut],
    summary="Add a comment",
    description="Ticket creator, IT staff or admin. Not allowed on closed tickets. "
    "The other participants are notified.",
    responses=error_responses(400, 401, 403, 404, 415, 422),
)
def add_comment(data: CommentCreate, ticket: ViewableTicket, user: CurrentUser, db: DbSession):
    comment = comment_service.add_comment(db, user, ticket, data.comment)
    return success(CommentOut.model_validate(comment), "Comment added successfully")


@router.get(
    "/{ticket_id}/comments",
    response_model=APIResponse[list[CommentOut]],
    summary="List comments",
    description="Ticket creator, IT staff or admin. Oldest first.",
    responses=error_responses(401, 403, 404, 422),
)
def list_comments(ticket: ViewableTicket, db: DbSession):
    comments = comment_service.list_comments(db, ticket)
    return success([CommentOut.model_validate(c) for c in comments], "Comments retrieved")
