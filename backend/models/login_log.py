"""Application attribution for successful sign-ins."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Index, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class LoginLog(Base):
    __tablename__ = "login_logs"
    __table_args__ = (
        Index("ix_auth_login_logs_user_time", "user_id", "logged_in_at"),
        Index("ix_auth_login_logs_origin_time", "application_origin", "logged_in_at"),
        {"schema": "auth"},
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    application_origin: Mapped[str | None] = mapped_column(String(255), nullable=True)
    login_surface: Mapped[str] = mapped_column(String(16), nullable=False)
    logged_in_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False,
    )
    request_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    token_jti: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    token_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
