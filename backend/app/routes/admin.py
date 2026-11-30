"""Administrator dashboard and statistics."""

from fastapi import APIRouter

from app.core.dependencies import AdminUser, DbSession
from app.core.responses import APIResponse, error_responses, success
from app.schemas.admin import AdminDashboard, AdminStatistics
from app.services import admin_service

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get(
    "/dashboard",
    response_model=APIResponse[AdminDashboard],
    summary="Administrator dashboard",
    description="**Admin only.** User and ticket totals, pending assignments and recent "
    "system activity (ticket changes and account events).",
    responses=error_responses(401, 403),
)
def dashboard(_: AdminUser, db: DbSession):
    return success(admin_service.get_dashboard(db), "Dashboard retrieved")


@router.get(
    "/statistics",
    response_model=APIResponse[AdminStatistics],
    summary="System statistics",
    description="**Admin only.** Tickets by status/priority/category, daily created vs "
    "resolved for the last 30 days, average resolution time and IT staff performance.",
    responses=error_responses(401, 403),
)
def statistics(_: AdminUser, db: DbSession):
    return success(admin_service.get_statistics(db), "Statistics retrieved")
