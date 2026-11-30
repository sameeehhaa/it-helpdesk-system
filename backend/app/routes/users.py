"""User management (admin), profile updates and IT staff listing."""

from typing import Annotated

from fastapi import APIRouter, Path, Query, status

from app.core.dependencies import AdminUser, CurrentUser, DbSession, StaffUser
from app.core.exceptions import ForbiddenError
from app.core.permissions import is_staff
from app.core.responses import APIResponse, error_responses, success
from app.schemas.common import Page
from app.schemas.user import (
    ProfileUpdate,
    StaffWorkload,
    UserCreate,
    UserListParams,
    UserOut,
    UserStatusUpdate,
    UserUpdate,
)
from app.services import user_service

router = APIRouter(prefix="/users", tags=["Users"])

UserId = Annotated[int, Path(ge=1, description="User ID")]


@router.get(
    "",
    response_model=APIResponse[Page[UserOut]],
    summary="List users",
    description="**Admin only.** Search by name/e-mail, filter by role and active status, "
    "sort and paginate.",
    responses=error_responses(401, 403, 422),
)
def list_users(params: Annotated[UserListParams, Query()], _: AdminUser, db: DbSession):
    return success(user_service.list_users(db, params), "Users retrieved")


@router.get(
    "/it-staff",
    response_model=APIResponse[list[StaffWorkload]],
    summary="List active IT staff with workload",
    description="**IT staff or admin.** Used for assignment; includes each staff member's "
    "number of active assigned tickets.",
    responses=error_responses(401, 403),
)
def list_it_staff(_: StaffUser, db: DbSession):
    return success(user_service.list_it_staff(db), "IT staff retrieved")


@router.put(
    "/me",
    response_model=APIResponse[UserOut],
    summary="Update own profile",
    description="Any authenticated user. Only `full_name` and `department` can be changed.",
    responses=error_responses(401, 415, 422),
)
def update_profile(data: ProfileUpdate, user: CurrentUser, db: DbSession):
    user = user_service.update_profile(db, user, data)
    return success(UserOut.model_validate(user), "Profile updated successfully")


@router.get(
    "/{user_id}",
    response_model=APIResponse[UserOut],
    summary="Get a user",
    description="IT staff and admins may view any user (for support context); other users "
    "may only view themselves.",
    responses=error_responses(401, 403, 404, 422),
)
def get_user(user_id: UserId, current: CurrentUser, db: DbSession):
    if not is_staff(current) and current.id != user_id:
        raise ForbiddenError("You can only view your own profile", code="USER_ACCESS_DENIED")
    return success(
        UserOut.model_validate(user_service.get_user_or_404(db, user_id)), "User retrieved"
    )


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[UserOut],
    summary="Create a user",
    description="**Admin only.** Create an account with any role.",
    responses=error_responses(401, 403, 409, 415, 422),
)
def create_user(data: UserCreate, admin: AdminUser, db: DbSession):
    user = user_service.create_user(db, admin, data)
    return success(UserOut.model_validate(user), "User created successfully")


@router.put(
    "/{user_id}",
    response_model=APIResponse[UserOut],
    summary="Update a user",
    description="**Admin only.** Update name, e-mail, department or role. Admins cannot "
    "change their own role.",
    responses=error_responses(400, 401, 403, 404, 409, 415, 422),
)
def update_user(user_id: UserId, data: UserUpdate, admin: AdminUser, db: DbSession):
    user = user_service.get_user_or_404(db, user_id)
    user = user_service.update_user(db, admin, user, data)
    return success(UserOut.model_validate(user), "User updated successfully")


@router.patch(
    "/{user_id}/status",
    response_model=APIResponse[UserOut],
    summary="Activate or deactivate a user",
    description="**Admin only.** Deactivation immediately revokes the user's sessions. "
    "Admins cannot deactivate themselves.",
    responses=error_responses(400, 401, 403, 404, 415, 422),
)
def set_user_status(user_id: UserId, data: UserStatusUpdate, admin: AdminUser, db: DbSession):
    user = user_service.get_user_or_404(db, user_id)
    user = user_service.set_user_status(db, admin, user, data.is_active)
    state = "activated" if user.is_active else "deactivated"
    return success(UserOut.model_validate(user), f"User {state} successfully")
