from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.cors import normalize_origins
from models.allowed_origin import AllowedOrigin


async def load_allowed_origins(
    session: AsyncSession,
    bootstrap_origins: list[str],
) -> list[str]:
    rows = list(
        (await session.scalars(select(AllowedOrigin).order_by(AllowedOrigin.id))).all()
    )
    if not rows:
        origins = normalize_origins(bootstrap_origins)
        session.add_all([AllowedOrigin(origin=origin) for origin in origins])
        await session.commit()
        return origins

    return normalize_origins([row.origin for row in rows if row.is_active])
