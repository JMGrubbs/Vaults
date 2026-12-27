from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from core.cors import normalize_origins
from schemas.user import validate_password_strength


class AccountDetails(BaseModel):
    email: EmailStr
    is_admin: bool
    display_name: str | None = None
    phone_number: str | None = None
    location: str | None = None
    job_title: str | None = None
    organization: str | None = None
    time_zone: str = "UTC"


class AccountUpdate(BaseModel):
    email: EmailStr | None = None
    current_password: str | None = Field(default=None, max_length=1024)
    display_name: str | None = Field(default=None, max_length=120)
    phone_number: str | None = Field(default=None, max_length=40)
    location: str | None = Field(default=None, max_length=120)
    job_title: str | None = Field(default=None, max_length=120)
    organization: str | None = Field(default=None, max_length=120)
    time_zone: str | None = Field(default=None, max_length=64)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("display_name", "phone_number", "location", "job_title", "organization")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @field_validator("time_zone")
    @classmethod
    def validate_time_zone(cls, value: str | None) -> str:
        if value is None:
            return "UTC"
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError) as exc:
            raise ValueError("Unknown time zone") from exc
        return value


class PasswordChange(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return validate_password_strength(value)


class AppSummary(BaseModel):
    origin: str | None
    last_sign_in: datetime
    sign_in_count: int
    active_sessions: int
    recent_sign_ins: list[datetime]


class AppDisconnect(BaseModel):
    origin: str | None = None

    @field_validator("origin")
    @classmethod
    def validate_origin(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_origins([value])[0]


class SessionsEnded(BaseModel):
    sessions_ended: int
