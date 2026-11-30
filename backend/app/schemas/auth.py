from typing import Literal

from pydantic import Field, model_validator

from app.schemas.common import (
    PASSWORD_MAX_LENGTH,
    Department,
    FullName,
    NormalizedEmail,
    StrictModel,
    StrongPassword,
)
from app.schemas.user import UserOut


class RegisterRequest(StrictModel):
    """Self-registration always creates an Employee; a ``role`` field is rejected."""

    full_name: FullName
    email: NormalizedEmail
    password: StrongPassword
    department: Department | None = None

    model_config = StrictModel.model_config | {
        "json_schema_extra": {
            "examples": [
                {
                    "full_name": "Jane Employee",
                    "email": "jane@example.com",
                    "password": "Str0ng!Passw0rd",
                    "department": "Finance",
                }
            ]
        }
    }


class LoginRequest(StrictModel):
    email: NormalizedEmail
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)

    model_config = StrictModel.model_config | {
        "json_schema_extra": {
            "examples": [{"email": "employee@example.com", "password": "Employee@123"}]
        }
    }


class ChangePasswordRequest(StrictModel):
    current_password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)
    new_password: StrongPassword

    @model_validator(mode="after")
    def passwords_differ(self) -> "ChangePasswordRequest":
        if self.current_password == self.new_password:
            raise ValueError("New password must be different from the current password")
        return self


class TokenData(StrictModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"  # noqa: S105 - OAuth2 token type
    expires_in: int = Field(description="Access token lifetime in seconds")
    user: UserOut
