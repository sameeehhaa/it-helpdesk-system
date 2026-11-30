"""FastAPI application factory and entry point.

Run locally with:  uvicorn app.main:app --reload
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import Settings, get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging_config import setup_logging
from app.middleware.content_type import JSONContentTypeMiddleware
from app.middleware.logging import RequestLoggingMiddleware
from app.routes import (
    admin,
    assignments,
    auth,
    comments,
    health,
    history,
    notifications,
    tickets,
    users,
)

logger = logging.getLogger("app")

OPENAPI_TAGS = [
    {"name": "Authentication", "description": "Registration, login, token refresh, logout."},
    {"name": "Users", "description": "User management (admin), profiles and IT staff."},
    {"name": "Tickets", "description": "Ticket creation, listing, updates, status, priority."},
    {"name": "Assignment", "description": "Assign tickets to IT staff."},
    {"name": "Comments", "description": "Conversation on a ticket."},
    {"name": "History", "description": "Audit trail of ticket changes."},
    {"name": "Notifications", "description": "In-app notifications for the current user."},
    {"name": "Admin", "description": "Administrator dashboard and statistics."},
    {"name": "Health", "description": "Service health checks."},
]

ROUTERS = (
    auth.router,
    users.router,
    tickets.router,
    assignments.router,
    comments.router,
    history.router,
    notifications.router,
    admin.router,
    health.router,
)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    setup_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        logger.info(
            "Application startup",
            extra={"environment": settings.environment, "app_name": settings.app_name},
        )
        yield
        logger.info("Application shutdown")

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="REST API for the IT Helpdesk Management System. "
        "All responses use a standard JSON envelope: "
        "`{success, message, data}` on success and `{success, message, error}` on failure.\n\n"
        "**Authentication:** call `POST /api/v1/auth/login`, then click *Authorize* and paste "
        "the `access_token`. Access tokens expire after a few minutes; the browser app renews "
        "them using the httpOnly refresh cookie.",
        openapi_tags=OPENAPI_TAGS,
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # Middleware order: the last added runs first (outermost).
    app.add_middleware(JSONContentTypeMiddleware, path_prefix=settings.api_prefix)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(RequestLoggingMiddleware)

    register_exception_handlers(app)

    for router in ROUTERS:
        app.include_router(router, prefix=settings.api_prefix)

    return app


app = create_app()
