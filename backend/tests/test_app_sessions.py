"""Application sessions expose real sign-ins and can revoke issued tokens."""

import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
from uuid import UUID

from httpx import ASGITransport, AsyncClient

from auth.dependencies import get_current_vault_user
from cache.dependencies import get_cache_helper
from db.dependencies import get_session
from main import app
from models.login_log import LoginLog
from repositories.app_sessions import summarize_app_sessions
from schemas.user import UserSchema


USER_ID = "9f11ee15-2a70-4265-8c0c-c90a5ac1bf42"


class AppSessionTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        async def session_override():
            yield object()

        async def cache_override():
            return object()

        async def user_override():
            return UserSchema(id=USER_ID, email="person@example.com", is_active=True, is_admin=False)

        app.dependency_overrides[get_session] = session_override
        app.dependency_overrides[get_cache_helper] = cache_override
        app.dependency_overrides[get_current_vault_user] = user_override
        self.client = AsyncClient(transport=ASGITransport(app=app), base_url="https://testserver")

    async def asyncTearDown(self):
        await self.client.aclose()
        app.dependency_overrides.clear()

    async def test_app_list_groups_real_signins_and_excludes_revoked_sessions(self):
        now = datetime.now(timezone.utc)
        rows = [
            LoginLog(user_id=UUID(USER_ID), application_origin="https://example.com",
                     login_surface="application", logged_in_at=now - timedelta(days=1),
                     token_jti="active-jti", token_expires_at=now + timedelta(minutes=20)),
            LoginLog(user_id=UUID(USER_ID), application_origin="https://example.com",
                     login_surface="application", logged_in_at=now - timedelta(days=2),
                     token_jti="revoked-jti", token_expires_at=now + timedelta(minutes=20)),
        ]
        summaries = summarize_app_sessions(rows, {"revoked-jti"}, now)
        self.assertEqual(len(summaries), 1)
        self.assertEqual(summaries[0].origin, "https://example.com")
        self.assertEqual(summaries[0].sign_in_count, 2)
        self.assertEqual(summaries[0].active_sessions, 1)

    async def test_disconnect_route_reports_the_number_of_revoked_sessions(self):
        with patch("api.v1.endpoints.account.disconnect_app_sessions", new_callable=AsyncMock, return_value=2) as disconnect:
            response = await self.client.post("/api/v1/vault/account/apps/disconnect", json={
                "origin": "https://example.com",
            })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"sessions_ended": 2})
        disconnect.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
