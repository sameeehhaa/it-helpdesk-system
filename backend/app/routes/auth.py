"""Authentication endpoints.

Access tokens are returned in the response body (the SPA keeps them in memory).
Refresh tokens are set as an httpOnly, SameSite=Strict cookie scoped to the
auth path, so JavaScript can never read them.
"""

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.dependencies import CurrentUser, DbSession
from app.core.exceptions import UnauthorizedError
from app.core.rate_limit import rate_limit
from app.core.responses import APIResponse, error_payload, error_responses, success
from app.schemas.auth import ChangePasswordRequest, LoginRequest, RegisterRequest, TokenData
from app.schemas.user import UserOut
from app.services import auth_service
from app.services.auth_service import AuthResult

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _cookie_path() -> str:
    return f"{get_settings().api_prefix}/auth"


def _set_refresh_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=token,
        max_age=settings.refresh_token_expire_days * 24 * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path=_cookie_path(),
    )


def _clear_refresh_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        path=_cookie_path(),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
    )


def _token_data(result: AuthResult) -> dict:
    return TokenData(
        access_token=result.access_token,
        expires_in=result.expires_in,
        user=UserOut.model_validate(result.user),
    ).model_dump(mode="json")


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[UserOut],
    summary="Register an employee account",
    description="Public. Creates an **Employee** account. Roles cannot be self-assigned; "
    "sending a `role` field is rejected with 422. Rate limited per IP.",
    dependencies=[Depends(rate_limit("register"))],
    responses=error_responses(409, 415, 422, 429),
)
def register(data: RegisterRequest, request: Request, db: DbSession):
    user = auth_service.register(db, data, _client_ip(request))
    return success(UserOut.model_validate(user), "Registration successful. You can now sign in.")


@router.post(
    "/login",
    response_model=APIResponse[TokenData],
    summary="Sign in",
    description="Public. Returns a short-lived JWT access token and sets an httpOnly "
    "refresh-token cookie. Rate limited per IP.",
    dependencies=[Depends(rate_limit("login"))],
    responses=error_responses(401, 403, 415, 422, 429),
)
def login(data: LoginRequest, request: Request, response: Response, db: DbSession):
    result = auth_service.login(db, data.email, data.password, _client_ip(request))
    _set_refresh_cookie(response, result.refresh_token)
    return success(_token_data(result), "Login successful")


@router.post(
    "/refresh",
    response_model=APIResponse[TokenData],
    summary="Refresh the access token",
    description="Uses the httpOnly refresh cookie (no body). The refresh token is rotated "
    "on every call; re-using an old token revokes all of the user's sessions.",
    dependencies=[Depends(rate_limit("refresh", multiplier=6))],
    responses=error_responses(401, 429),
)
def refresh(request: Request, response: Response, db: DbSession):
    raw = request.cookies.get(get_settings().refresh_cookie_name)
    try:
        result = auth_service.refresh(db, raw)
    except UnauthorizedError as exc:
        error = JSONResponse(
            status_code=exc.status_code,
            content=error_payload(exc.message, exc.code),
            headers=exc.headers,
        )
        _clear_refresh_cookie(error)
        return error
    _set_refresh_cookie(response, result.refresh_token)
    return success(_token_data(result), "Token refreshed")


@router.post(
    "/logout",
    response_model=APIResponse[None],
    summary="Sign out",
    description="Revokes the current refresh token and clears the cookie. Works even if "
    "the access token has already expired.",
)
def logout(request: Request, response: Response, db: DbSession):
    auth_service.logout(db, request.cookies.get(get_settings().refresh_cookie_name))
    _clear_refresh_cookie(response)
    return success(None, "Logged out successfully")


@router.get(
    "/me",
    response_model=APIResponse[UserOut],
    summary="Current user",
    description="Requires authentication. Returns the signed-in user's profile.",
    responses=error_responses(401),
)
def me(user: CurrentUser):
    return success(UserOut.model_validate(user), "Current user retrieved")


@router.post(
    "/change-password",
    response_model=APIResponse[TokenData],
    summary="Change password",
    description="Requires authentication. Verifies the current password, enforces the "
    "password policy, signs out all other sessions and returns fresh tokens.",
    dependencies=[Depends(rate_limit("change-password"))],
    responses=error_responses(400, 401, 415, 422, 429),
)
def change_password(
    data: ChangePasswordRequest,
    request: Request,
    response: Response,
    user: CurrentUser,
    db: DbSession,
):
    result = auth_service.change_password(
        db, user, data.current_password, data.new_password, _client_ip(request)
    )
    _set_refresh_cookie(response, result.refresh_token)
    return success(_token_data(result), "Password changed successfully")
