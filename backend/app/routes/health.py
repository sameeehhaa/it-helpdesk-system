"""Health check endpoint used by Docker health checks and monitoring."""

from typing import Literal

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.responses import APIResponse, error_payload, error_responses, success
from app.database import check_database_connection

router = APIRouter(tags=["Health"])


class HealthData(BaseModel):
    status: Literal["ok"]
    database: Literal["ok"]


@router.get(
    "/health",
    response_model=APIResponse[HealthData],
    summary="Service health check",
    description="Returns 200 when the API and database are reachable, 503 otherwise. "
    "No authentication required.",
    responses=error_responses(503),
)
def health_check():
    if not check_database_connection():
        return JSONResponse(
            status_code=503,
            content=error_payload("Database is unavailable", "SERVICE_UNAVAILABLE"),
        )
    return success({"status": "ok", "database": "ok"}, "Service is healthy")
