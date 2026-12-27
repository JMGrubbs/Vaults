import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from cache.helpers import CacheHelper
from models.jwt_token_blacklist import JwtTokenBlacklist
from models.login_log import LoginLog
from repositories.jwt_token_blacklist import insert_blacklisted_token
from schemas.account import AppSummary
from schemas.database import LoginLogData


async def _application_logins(session: AsyncSession, user_id: str) -> list[LoginLog]:
    result = await session.execute(
        select(LoginLog).where(
            LoginLog.user_id == uuid.UUID(user_id), LoginLog.login_surface == "application",
        ).order_by(LoginLog.logged_in_at.desc())
    )
    rows = list(result.scalars().all())
    for row in rows:
        LoginLogData.model_validate(row)
    return rows


async def _revoked_jtis(session: AsyncSession, rows: list[LoginLog]) -> set[str]:
    jtis = [row.token_jti for row in rows if row.token_jti]
    if not jtis:
        return set()
    result = await session.execute(
        select(JwtTokenBlacklist.token).where(JwtTokenBlacklist.token.in_(jtis))
    )
    return set(result.scalars().all())


def summarize_app_sessions(
    rows: list[LoginLog], revoked_jtis: set[str], now: datetime,
) -> list[AppSummary]:
    grouped: dict[str | None, list[LoginLog]] = {}
    for row in rows:
        grouped.setdefault(row.application_origin, []).append(row)

    summaries = []
    for origin, logins in grouped.items():
        logins.sort(key=lambda item: item.logged_in_at, reverse=True)
        active = sum(
            bool(row.token_jti and row.token_expires_at
                 and row.token_expires_at > now and row.token_jti not in revoked_jtis)
            for row in logins
        )
        summaries.append(AppSummary(
            origin=origin,
            last_sign_in=logins[0].logged_in_at,
            sign_in_count=len(logins),
            active_sessions=active,
            recent_sign_ins=[row.logged_in_at for row in logins[:5]],
        ))
    return sorted(summaries, key=lambda item: item.last_sign_in, reverse=True)


async def list_app_sessions(session: AsyncSession, user_id: str) -> list[AppSummary]:
    rows = await _application_logins(session, user_id)
    return summarize_app_sessions(rows, await _revoked_jtis(session, rows), datetime.now(timezone.utc))


async def disconnect_app_sessions(
    session: AsyncSession, user_id: str, origin: str | None, cache: CacheHelper,
) -> int:
    rows = [row for row in await _application_logins(session, user_id)
            if row.application_origin == origin]
    revoked = await _revoked_jtis(session, rows)
    now = datetime.now(timezone.utc)
    active_jtis = {
        row.token_jti for row in rows
        if row.token_jti and row.token_expires_at and row.token_expires_at > now
        and row.token_jti not in revoked
    }
    for jti in active_jtis:
        await insert_blacklisted_token(session, jti, cache)
    return len(active_jtis)
