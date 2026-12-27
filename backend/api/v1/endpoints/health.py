from datetime import datetime, timezone

from fastapi import APIRouter, Response, status
from sqlalchemy import text

from cache.redis import redis_manager
from db.session import engine
from schemas.responses import HealthStatusResponse, LivenessResponse

router = APIRouter(tags=["health"])


@router.get("", response_model=HealthStatusResponse)
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/ready", response_model=HealthStatusResponse)
async def readiness_check(response: Response) -> dict[str, str]:
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
        await redis_manager.get_client().ping()
    except Exception:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"status": "unavailable"}
    return {"status": "ready"}


@router.get("/live", response_model=LivenessResponse)
async def liveness_check() -> dict[str, str]:
    return {"status": "alive", "timestamp": datetime.now(timezone.utc).isoformat()}
