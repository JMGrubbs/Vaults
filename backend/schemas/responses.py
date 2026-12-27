"""Stable HTTP response shapes validated by FastAPI."""

import uuid
from typing import Literal

from pydantic import BaseModel


class MessageResponse(BaseModel):
    message: str


class RegistrationSuccess(BaseModel):
    ok: Literal[True]
    user_id: uuid.UUID


class TokenCheckResponse(MessageResponse):
    status: bool


class AdminStatusResponse(BaseModel):
    is_admin: bool


class HealthStatusResponse(BaseModel):
    status: Literal["ok", "ready", "unavailable"]


class LivenessResponse(BaseModel):
    status: Literal["alive"]
    timestamp: str
