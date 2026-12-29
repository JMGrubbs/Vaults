from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from datetime import date, datetime
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from core.cors import normalize_origins
from schemas.user import validate_password_strength


class AccountDetails(BaseModel):
    email: EmailStr
    is_admin: bool
    display_name: str | None = None
    given_name: str | None = None
    family_name: str | None = None
    bio: str | None = None
    website_url: str | None = None
    pronouns: str | None = None
    date_of_birth: date | None = None
    city: str | None = None
    country: str | None = None
    has_photo: bool = False
    phone_number: str | None = None
    location: str | None = None
    job_title: str | None = None
    organization: str | None = None
    time_zone: str = "UTC"
    language: Literal["en", "es"] = "en"
    theme: Literal["dark", "light", "system"] = "dark"


class AccountUpdate(BaseModel):
    email: EmailStr | None = None
    current_password: str | None = Field(default=None, max_length=1024)
    display_name: str | None = Field(default=None, max_length=120)
    given_name: str | None = Field(default=None, max_length=120)
    family_name: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=1000)
    website_url: str | None = Field(default=None, max_length=2048)
    pronouns: str | None = Field(default=None, max_length=80)
    date_of_birth: date | None = None
    city: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=120)
    phone_number: str | None = Field(default=None, max_length=40)
    location: str | None = Field(default=None, max_length=120)
    job_title: str | None = Field(default=None, max_length=120)
    organization: str | None = Field(default=None, max_length=120)
    time_zone: str | None = Field(default=None, max_length=64)
    language: Literal["en", "es"] | None = None
    theme: Literal["dark", "light", "system"] | None = None

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("display_name", "given_name", "family_name", "bio", "website_url", "pronouns", "city", "country", "phone_number", "location", "job_title", "organization")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @field_validator("date_of_birth", mode="before")
    @classmethod
    def normalize_date_of_birth(cls, value: str | date | None) -> str | date | None:
        return None if value == "" else value

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value: date | None) -> date | None:
        if value is not None and value > date.today():
            raise ValueError("Birthday cannot be in the future")
        return value

    @field_validator("website_url")
    @classmethod
    def validate_website_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        try:
            parsed = urlsplit(value)
            if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username is not None or parsed.password is not None:
                raise ValueError("Website must be an http(s) URL without credentials")
            if any(character.isspace() for character in value):
                raise ValueError("Website cannot contain whitespace")
            _ = parsed.port
        except ValueError as exc:
            raise ValueError("Website must be an http(s) URL without credentials") from exc
        return value

    @field_validator("language", "theme", mode="before")
    @classmethod
    def normalize_preferences(cls, value: str | None, info) -> str:
        if value is None:
            return "en" if info.field_name == "language" else "dark"
        return value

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


MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024
PhotoContentType = Literal["image/jpeg", "image/png", "image/webp"]


class ProfilePhotoData(BaseModel):
    content: bytes = Field(max_length=MAX_PROFILE_PHOTO_BYTES)
    content_type: PhotoContentType

    @model_validator(mode="after")
    def validate_image_signature(self) -> "ProfilePhotoData":
        data = self.content
        matches = {
            "image/png": data.startswith(b"\x89PNG\r\n\x1a\n") and data[12:16] == b"IHDR" and data.endswith(b"IEND\xaeB`\x82"),
            "image/jpeg": data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9"),
            "image/webp": len(data) >= 16 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
            and int.from_bytes(data[4:8], "little") == len(data) - 8,
        }
        if not matches[self.content_type]:
            raise ValueError("Invalid image data for declared content type")
        return self


class ProfilePhotoStatus(BaseModel):
    has_photo: bool
