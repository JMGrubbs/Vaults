from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from api.v1.api import api_router
from cache.redis import redis_manager
from core.config import settings
from core.cors import parse_origins
from db.session import AsyncSessionLocal, engine
from middleware.request_id import RequestIDMiddleware
from services.cors_origins import load_allowed_origins


def _cors_origins() -> list[str]:
    return parse_origins(settings.cors_origins)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await redis_manager.connect()
    try:
        async with AsyncSessionLocal() as session:
            origins = await load_allowed_origins(session, _cors_origins())
        stack = app.build_middleware_stack()
        current = stack
        while current is not None:
            if isinstance(current, CORSMiddleware):
                current.allow_origins = origins
                break
            current = getattr(current, "app", None)
        app.middleware_stack = stack
        yield
    finally:
        await redis_manager.disconnect()
        await engine.dispose()


app = FastAPI(
    title="Auth Service",
    description="Central authentication and OAuth 2.1-style PKCE login service",
    lifespan=lifespan,
)

app.add_middleware(RequestIDMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Accept", "Authorization", "Content-Type", "Origin", "X-Requested-With", "token"],
)

app.include_router(api_router, prefix="/api/v1")
