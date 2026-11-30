"""Notification endpoints (always scoped to the current user)."""

from typing import Annotated

from fastapi import APIRouter, Path, Query

from app.core.dependencies import CurrentUser, DbSession
from app.core.responses import APIResponse, error_responses, success
from app.schemas.notification import (
    NotificationListParams,
    NotificationOut,
    NotificationPage,
    ReadAllResult,
)
from app.services import notification_service

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get(
    "",
    response_model=APIResponse[NotificationPage],
    summary="List my notifications",
    description="Newest first, paginated. Includes `unread_count`. Set `unread_only=true` "
    "to filter.",
    responses=error_responses(401, 422),
)
def list_notifications(
    params: Annotated[NotificationListParams, Query()], user: CurrentUser, db: DbSession
):
    return success(
        notification_service.list_notifications(db, user, params), "Notifications retrieved"
    )


@router.patch(
    "/read-all",
    response_model=APIResponse[ReadAllResult],
    summary="Mark all notifications as read",
    responses=error_responses(401),
)
def read_all(user: CurrentUser, db: DbSession):
    updated = notification_service.mark_all_read(db, user)
    return success(ReadAllResult(updated=updated), "All notifications marked as read")


@router.patch(
    "/{notification_id}/read",
    response_model=APIResponse[NotificationOut],
    summary="Mark a notification as read",
    description="Only the owner's notifications can be marked; others return 404.",
    responses=error_responses(401, 404, 422),
)
def read_one(notification_id: Annotated[int, Path(ge=1)], user: CurrentUser, db: DbSession):
    notification = notification_service.mark_read(db, user, notification_id)
    return success(NotificationOut.model_validate(notification), "Notification marked as read")
