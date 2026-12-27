from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.cors import normalize_origins
from models.allowed_origin import AllowedOrigin
from schemas.database import AllowedOriginData


async def load_allowed_origins(
    session: AsyncSession,
) -> list[str]:
    rows = list(
        (await session.scalars(select(AllowedOrigin).order_by(AllowedOrigin.id))).all()
    )
    origins = [AllowedOriginData.model_validate(row) for row in rows]
    return normalize_origins([row.origin for row in origins if row.is_active])
