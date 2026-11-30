from datetime import datetime

from pydantic import BaseModel

from app.schemas.common import ORMModel, Page, PageParams


class NotificationOut(ORMModel):
    id: int
    ticket_id: int | None
    title: str
    message: str
    is_read: bool
    created_at: datetime


class NotificationPage(Page[NotificationOut]):
    unread_count: int


class NotificationListParams(PageParams):
    unread_only: bool = False


class ReadAllResult(BaseModel):
    updated: int
