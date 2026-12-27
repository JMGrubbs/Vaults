"""Validated shapes at the SQLAlchemy persistence boundary."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr


AuthEventType = Literal[
    "signin_success", "signin_failure", "token_use", "logout", "registration_success",
]


class DatabaseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class NewUserRecord(DatabaseSchema):
    email: EmailStr
    hashed_password: str


class UserRecord(NewUserRecord):
    id: uuid.UUID
    is_active: bool
    is_admin: bool


class UserProfileData(DatabaseSchema):
    user_id: uuid.UUID
    display_name: str | None = None
    phone_number: str | None = None
    location: str | None = None
    job_title: str | None = None
    organization: str | None = None
    time_zone: str = "UTC"


class AllowedOriginData(DatabaseSchema):
    origin: str
    is_active: bool
    id: int | None = None
    created_at: datetime | None = None


class AuthEventData(DatabaseSchema):
    event_type: AuthEventType
    user_id: uuid.UUID | None = None
    request_id: str | None = None
    token_fingerprint: str | None = None
    email_fingerprint: str | None = None
    ip_address: str | None = None
    user_agent: str | None = None
    method: str | None = None
    path: str | None = None
    id: uuid.UUID | None = None
    occurred_at: datetime | None = None


class BlacklistedTokenData(DatabaseSchema):
    token: str
    blacklisted_at: datetime
    id: int | None = None


class BlacklistedTokenKey(BaseModel):
    token: str


class LoginLogData(DatabaseSchema):
    user_id: uuid.UUID
    application_origin: str | None = None
    login_surface: Literal["vault", "application"]
    request_id: str | None = None
    id: uuid.UUID | None = None
    logged_in_at: datetime | None = None
    token_jti: str | None = None
    token_expires_at: datetime | None = None
