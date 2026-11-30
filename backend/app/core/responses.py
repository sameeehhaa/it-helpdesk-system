"""Standard API response envelopes.

Success:  {"success": true,  "message": "...", "data": {...}}
Error:    {"success": false, "message": "...", "error": {"code": "...", "details": ...}}
"""

from typing import Any, Generic, Literal, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class APIResponse(BaseModel, Generic[T]):  # noqa: UP046 - keeps Python 3.11 compatibility
    success: Literal[True] = True
    message: str
    data: T | None = None


class ErrorBody(BaseModel):
    code: str = Field(examples=["TICKET_NOT_FOUND"])
    details: Any = None


class ErrorResponse(BaseModel):
    success: Literal[False] = False
    message: str = Field(examples=["Ticket not found"])
    error: ErrorBody


def success(data: Any = None, message: str = "Request successful") -> dict[str, Any]:
    return {"success": True, "message": message, "data": data}


def error_payload(message: str, code: str, details: Any = None) -> dict[str, Any]:
    return {"success": False, "message": message, "error": {"code": code, "details": details}}


def error_responses(*status_codes: int) -> dict[int | str, dict[str, Any]]:
    """Build an OpenAPI ``responses=`` mapping documenting error envelopes."""
    descriptions = {
        400: "Bad request / invalid business operation",
        401: "Missing or invalid authentication",
        403: "Authenticated user lacks permission",
        404: "Resource not found",
        409: "Conflicting or duplicate resource",
        415: "Unsupported media type",
        422: "Request validation failed",
        429: "Too many requests",
        503: "Service temporarily unavailable",
    }
    return {
        code: {"model": ErrorResponse, "description": descriptions.get(code, "Error")}
        for code in status_codes
    }
