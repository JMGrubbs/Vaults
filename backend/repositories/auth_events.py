from __future__ import annotations

import hashlib
import uuid
from datetime import datetime, timezone

from fastapi import Request
from jwt import PyJWTError
from pydantic import AnyHttpUrl, TypeAdapter, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from core.cors import normalize_origins
from core.security import decode_access_token
from models.auth_event import AuthEvent
from models.login_log import LoginLog
from schemas.database import AuthEventData, AuthEventType, LoginLogData


ORIGIN_ADAPTER = TypeAdapter(AnyHttpUrl)


def fingerprint(value: str | None) -> str | None:
    if value is None:
        return None
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _application_origin(request: Request) -> str | None:
    raw = request.headers.get("origin")
    if not raw or len(raw) > 255:
        return None
    try:
        origin = normalize_origins([raw])[0]
        ORIGIN_ADAPTER.validate_python(origin)
    except (ValueError, ValidationError):
        return None
    return origin if len(origin) <= 255 and not any(char.isspace() for char in origin) else None


async def record_auth_event(
    *,
    session: AsyncSession,
    event_type: AuthEventType,
    request: Request,
    user_id: uuid.UUID | str | None = None,
    token: str | None = None,
    email: str | None = None,
) -> AuthEvent:
    client = request.client
    data = AuthEventData(
        event_type=event_type,
        user_id=uuid.UUID(str(user_id)) if user_id is not None else None,
        request_id=getattr(request.state, "request_id", None),
        token_fingerprint=fingerprint(token),
        email_fingerprint=fingerprint(email.strip().lower() if email else None),
        ip_address=client.host if client is not None else None,
        user_agent=request.headers.get("user-agent"),
        method=request.method,
        path=request.url.path,
    )
    event = AuthEvent(**data.model_dump(exclude_none=True))
    session.add(event)
    if event_type == "signin_success" and data.user_id is not None:
        token_jti = None
        token_expires_at = None
        if token is not None:
            try:
                payload = decode_access_token(token)
                token_jti = str(payload["jti"])
                token_expires_at = datetime.fromtimestamp(float(payload["exp"]), timezone.utc)
            except (PyJWTError, KeyError, TypeError, ValueError, OverflowError):
                # Auditing must never prevent a valid login. Legacy test tokens may not be JWTs.
                token_jti = None
                token_expires_at = None
        login = LoginLogData(
            user_id=data.user_id,
            application_origin=_application_origin(request),
            login_surface="vault" if request.url.path == "/api/v1/vault/auth/login" else "application",
            request_id=data.request_id,
            token_jti=token_jti,
            token_expires_at=token_expires_at,
        )
        session.add(LoginLog(**login.model_dump(exclude_none=True)))
    await session.commit()
    return event
