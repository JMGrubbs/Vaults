"""Startup dependency wiring and Redis connection lifecycle."""

import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from starlette.middleware.cors import CORSMiddleware

import main
from cache.redis import RedisManager


class SessionContext:
    async def __aenter__(self):
        return object()

    async def __aexit__(self, *_args):
        return None


class StartupTests(unittest.IsolatedAsyncioTestCase):
    async def test_redis_manager_connects_once_and_closes_both_resources(self):
        manager = RedisManager()
        client = SimpleNamespace(ping=AsyncMock(), aclose=AsyncMock())
        pool = SimpleNamespace(aclose=AsyncMock())
        with (
            patch("cache.redis.ConnectionPool.from_url", return_value=pool) as create_pool,
            patch("cache.redis.Redis", return_value=client) as create_client,
        ):
            await manager.connect()
            await manager.connect()
        self.assertIs(manager.get_client(), client)
        self.assertEqual(create_pool.call_count, 1)
        self.assertEqual(create_client.call_count, 1)
        client.ping.assert_awaited_once()
        await manager.disconnect()
        client.aclose.assert_awaited_once()
        pool.aclose.assert_awaited_once()
        with self.assertRaisesRegex(RuntimeError, "not been initialized"):
            manager.get_client()

    async def test_lifespan_loads_database_origins_into_cors_and_closes_resources(self):
        original_stack = main.app.middleware_stack
        main.app.middleware_stack = None
        connect = AsyncMock()
        disconnect = AsyncMock()
        dispose = AsyncMock()
        try:
            with (
                patch.object(main.redis_manager, "connect", new=connect),
                patch.object(main.redis_manager, "disconnect", new=disconnect),
                patch.object(main, "AsyncSessionLocal", return_value=SessionContext()),
                patch.object(main, "load_allowed_origins", new=AsyncMock(return_value=["http://localhost:15175"])),
                patch.object(main, "engine", SimpleNamespace(dispose=dispose)),
            ):
                async with main.lifespan(main.app):
                    middleware = main.app.middleware_stack
                    while middleware and not isinstance(middleware, CORSMiddleware):
                        middleware = getattr(middleware, "app", None)
                    self.assertIsInstance(middleware, CORSMiddleware)
                    self.assertEqual(middleware.allow_origins, ["http://localhost:15175"])
        finally:
            main.app.middleware_stack = original_stack
        connect.assert_awaited_once()
        disconnect.assert_awaited_once()
        dispose.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
