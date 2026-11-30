from datetime import datetime
from typing import Annotated

from pydantic import StringConstraints

from app.schemas.common import ORMModel, StrictModel
from app.schemas.user import UserSummary

COMMENT_MAX_LENGTH = 2000


class CommentCreate(StrictModel):
    comment: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=COMMENT_MAX_LENGTH)
    ]

    model_config = StrictModel.model_config | {
        "json_schema_extra": {"examples": [{"comment": "I restarted the router as suggested."}]}
    }


class CommentOut(ORMModel):
    id: int
    ticket_id: int
    comment: str
    created_at: datetime
    author: UserSummary
