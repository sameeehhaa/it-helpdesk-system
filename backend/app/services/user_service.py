"""User management (admin), profile updates and IT staff listings."""

import logging

from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ConflictError, NotFoundError
from app.core.permissions import ACTIVE_STATUSES
from app.core.security import hash_password
from app.models.enums import ActivityAction, UserRole
from app.models.ticket import Ticket
from app.models.user import User
from app.schemas.common import Page, escape_like
from app.schemas.user import (
    ProfileUpdate,
    StaffWorkload,
    UserCreate,
    UserListParams,
    UserOut,
    UserUpdate,
)
from app.services.activity_service import log_activity
from app.services.token_service import revoke_all_refresh_tokens

logger = logging.getLogger("app.users")


def get_user_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found", code="USER_NOT_FOUND")
    return user


def _ensure_email_available(db: Session, email: str, exclude_user_id: int | None = None) -> None:
    stmt = select(User.id).where(User.email == email)
    if exclude_user_id is not None:
        stmt = stmt.where(User.id != exclude_user_id)
    if db.scalar(stmt) is not None:
        raise ConflictError(
            "An account with this email already exists", code="EMAIL_ALREADY_REGISTERED"
        )


def count_active_assignments(db: Session, user_id: int) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Ticket)
            .where(Ticket.assigned_to == user_id, Ticket.status.in_(ACTIVE_STATUSES))
        )
        or 0
    )


def create_user_record(
    db: Session,
    *,
    full_name: str,
    email: str,
    password: str,
    role: UserRole,
    department: str | None,
) -> User:
    """Stage a new user (password hashed with Argon2). Caller commits."""
    _ensure_email_available(db, email)
    user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password(password),
        role=role,
        department=department or None,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def create_user(db: Session, admin: User, data: UserCreate) -> User:
    user = create_user_record(
        db,
        full_name=data.full_name,
        email=data.email,
        password=data.password,
        role=data.role,
        department=data.department,
    )
    log_activity(
        db,
        ActivityAction.USER_CREATED,
        f"{admin.full_name} created {data.role.value} account for {user.full_name}",
        actor_id=admin.id,
        target_user_id=user.id,
    )
    db.commit()
    logger.info("User created by admin", extra={"user_id": user.id, "actor_id": admin.id})
    return user


def list_users(db: Session, params: UserListParams) -> Page[UserOut]:
    conditions = []
    if params.search:
        term = f"%{escape_like(params.search.strip())}%"
        conditions.append(
            or_(User.full_name.ilike(term, escape="\\"), User.email.ilike(term, escape="\\"))
        )
    if params.role is not None:
        conditions.append(User.role == params.role)
    if params.is_active is not None:
        conditions.append(User.is_active.is_(params.is_active))

    total = db.scalar(select(func.count()).select_from(User).where(*conditions)) or 0
    order = asc if params.sort_order == "asc" else desc
    rows = db.scalars(
        select(User)
        .where(*conditions)
        .order_by(order(getattr(User, params.sort_by)), User.id)
        .offset(params.offset)
        .limit(params.page_size)
    ).all()
    return Page[UserOut].build([UserOut.model_validate(u) for u in rows], total, params)


def update_user(db: Session, admin: User, user: User, data: UserUpdate) -> User:
    fields = data.model_fields_set
    if "email" in fields and data.email and data.email != user.email:
        _ensure_email_available(db, data.email, exclude_user_id=user.id)
        user.email = data.email
    if "full_name" in fields and data.full_name:
        user.full_name = data.full_name
    if "department" in fields:
        user.department = data.department or None

    if "role" in fields and data.role is not None and data.role != user.role:
        if user.id == admin.id:
            raise BadRequestError("You cannot change your own role", code="CANNOT_MODIFY_SELF")
        if user.role == UserRole.IT_STAFF and count_active_assignments(db, user.id):
            raise BadRequestError(
                "Reassign this staff member's active tickets before changing their role",
                code="STAFF_HAS_ACTIVE_TICKETS",
            )
        old_role = user.role
        user.role = data.role
        log_activity(
            db,
            ActivityAction.USER_ROLE_CHANGED,
            f"{admin.full_name} changed {user.full_name}'s role from "
            f"{old_role.value} to {data.role.value}",
            actor_id=admin.id,
            target_user_id=user.id,
        )

    log_activity(
        db,
        ActivityAction.USER_UPDATED,
        f"{admin.full_name} updated {user.full_name}'s details",
        actor_id=admin.id,
        target_user_id=user.id,
    )
    db.commit()
    return user


def set_user_status(db: Session, admin: User, user: User, is_active: bool) -> User:
    if user.id == admin.id:
        raise BadRequestError(
            "You cannot change your own account status", code="CANNOT_MODIFY_SELF"
        )
    if user.is_active == is_active:
        return user
    if not is_active and user.role == UserRole.IT_STAFF and count_active_assignments(db, user.id):
        raise BadRequestError(
            "Reassign this staff member's active tickets before deactivating them",
            code="STAFF_HAS_ACTIVE_TICKETS",
        )
    user.is_active = is_active
    if not is_active:
        revoke_all_refresh_tokens(db, user.id)  # end all of the user's sessions
    log_activity(
        db,
        ActivityAction.USER_REACTIVATED if is_active else ActivityAction.USER_DEACTIVATED,
        f"{admin.full_name} {'reactivated' if is_active else 'deactivated'} {user.full_name}",
        actor_id=admin.id,
        target_user_id=user.id,
    )
    db.commit()
    logger.info(
        "User status changed",
        extra={"user_id": user.id, "actor_id": admin.id, "is_active": is_active},
    )
    return user


def update_profile(db: Session, user: User, data: ProfileUpdate) -> User:
    if "full_name" in data.model_fields_set and data.full_name:
        user.full_name = data.full_name
    if "department" in data.model_fields_set:
        user.department = data.department or None
    db.commit()
    return user


def list_it_staff(db: Session) -> list[StaffWorkload]:
    """Active IT staff with their number of active assigned tickets (for assignment)."""
    active_count = (
        select(func.count())
        .select_from(Ticket)
        .where(Ticket.assigned_to == User.id, Ticket.status.in_(ACTIVE_STATUSES))
        .scalar_subquery()
    )
    rows = db.execute(
        select(User, active_count.label("active"))
        .where(User.role == UserRole.IT_STAFF, User.is_active.is_(True))
        .order_by(User.full_name)
    ).all()
    return [
        StaffWorkload(
            id=u.id,
            full_name=u.full_name,
            email=u.email,
            role=u.role,
            department=u.department,
            active_tickets=active,
        )
        for u, active in rows
    ]
