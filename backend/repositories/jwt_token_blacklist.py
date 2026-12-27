from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from fastapi import Depends
from datetime import datetime, timedelta, timezone
from sqlalchemy.ext.asyncio import AsyncSession

from models.jwt_token_blacklist import JwtTokenBlacklist
from core.config import settings
from cache.helpers import CacheHelper
from cache.dependencies import get_cache_helper
from schemas.database import BlacklistedTokenData, BlacklistedTokenKey


async def is_token_blacklisted_db(
    session: AsyncSession,
    jti: str,
    cache: CacheHelper,
) -> bool:
    blacklisted_token_in_cache = await cache.get_json(f"blacklisted_token:{jti}")
    if blacklisted_token_in_cache is not None:
        return True
    result = await session.execute(
        select(JwtTokenBlacklist.id).where(JwtTokenBlacklist.token == jti)
    )
    if result.scalar_one_or_none() is None:
        return False
    await cache.set_json(
        f"blacklisted_token:{jti}", True,
        ttl=settings.access_token_expire_minutes * 60,
    )
    return True


async def load_recent_blacklisted_tokens(
    session: AsyncSession,
    minutes: int = 60,
    cache: CacheHelper = Depends(get_cache_helper),
) -> bool:
    cutoff_time = datetime.now(timezone.utc) - timedelta(minutes=minutes)
    result = await session.execute(
        select(JwtTokenBlacklist.token).where(JwtTokenBlacklist.blacklisted_at >= cutoff_time)
    )
    for row in result.fetchall():
        blacklisted_result = BlacklistedTokenKey(token=row[0]).token
        blacklisted_result = await cache.set_json(f"blacklisted_token:{blacklisted_result}", True, ttl=minutes * 60)

    return True


async def insert_blacklisted_token(session: AsyncSession, jti: str, cache: CacheHelper) -> bool:
    data = BlacklistedTokenData(token=jti, blacklisted_at=datetime.now(timezone.utc))
    new_entry = JwtTokenBlacklist(**data.model_dump(exclude_none=True))
    try:
        session.add(new_entry)
        await session.commit()
    except IntegrityError:
        await session.rollback()
    add_blacklisted_token_to_cache = await cache.set_json(
        f"blacklisted_token:{jti}", True,
        ttl=settings.access_token_expire_minutes * 60,
    )
    assert add_blacklisted_token_to_cache, "Failed to add blacklisted token to cache"
    return True
