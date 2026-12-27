"""Dependency health and cache behavior used by live API routes."""

import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from fastapi import Response

from api.v1.endpoints import health
from cache.helpers import CacheHelper
from repositories.jwt_token_blacklist import is_token_blacklisted_db, load_recent_blacklisted_tokens


class MemoryRedis:
    def __init__(self):
        self.values = {}

    async def get(self, key):
        return self.values.get(key)

    async def set(self, key, value, ex=None):
        self.values[key] = value
        return True

    async def delete(self, key):
        return int(self.values.pop(key, None) is not None)


class ActiveUtilitiesTests(unittest.IsolatedAsyncioTestCase):
    async def test_cache_serializes_reads_and_deletes_json(self):
        cache = CacheHelper(MemoryRedis())
        self.assertIsNone(await cache.get_json("missing"))
        self.assertTrue(await cache.set_json("user", {"active": True}, ttl=300))
        self.assertEqual(await cache.get_json("user"), {"active": True})
        self.assertEqual(await cache.delete_json("user"), 1)
        self.assertIsNone(await cache.get_json("user"))

    async def test_invalid_cached_json_is_rejected(self):
        redis = MemoryRedis()
        redis.values["user"] = "not-json"
        with self.assertRaisesRegex(ValueError, "not valid JSON"):
            await CacheHelper(redis).get_json("user")

    async def test_blacklist_cache_lookup_distinguishes_absent_and_present(self):
        cache = CacheHelper(MemoryRedis())
        result = Mock()
        result.scalar_one_or_none.return_value = None
        session = AsyncMock()
        session.execute.return_value = result
        self.assertFalse(await is_token_blacklisted_db(session, "jti-1", cache))
        await cache.set_json("blacklisted_token:jti-1", True)
        self.assertTrue(await is_token_blacklisted_db(session, "jti-1", cache))
        session.execute.assert_awaited_once()

    async def test_blacklist_survives_an_empty_cache(self):
        cache = CacheHelper(MemoryRedis())
        result = Mock()
        result.scalar_one_or_none.return_value = 1
        session = AsyncMock()
        session.execute.return_value = result
        self.assertTrue(await is_token_blacklisted_db(session, "persisted-jti", cache))
        self.assertTrue(await cache.get_json("blacklisted_token:persisted-jti"))

    async def test_recent_revocations_are_loaded_into_cache(self):
        cache = CacheHelper(MemoryRedis())
        result = Mock()
        result.fetchall.return_value = [("first-jti",), ("second-jti",)]
        session = AsyncMock()
        session.execute.return_value = result
        self.assertTrue(await load_recent_blacklisted_tokens(session, minutes=5, cache=cache))
        self.assertTrue(await cache.get_json("blacklisted_token:first-jti"))
        self.assertTrue(await cache.get_json("blacklisted_token:second-jti"))

    async def test_readiness_reports_failed_dependency(self):
        response = Response()
        with patch.object(health, "engine", SimpleNamespace(connect=Mock(side_effect=OSError("database unavailable")))):
            result = await health.readiness_check(response)
        self.assertEqual(result, {"status": "unavailable"})
        self.assertEqual(response.status_code, 503)

    async def test_health_and_liveness_return_process_status(self):
        self.assertEqual(await health.health_check(), {"status": "ok"})
        liveness = await health.liveness_check()
        self.assertEqual(liveness["status"], "alive")
        self.assertIn("+00:00", liveness["timestamp"])


if __name__ == "__main__":
    unittest.main()
