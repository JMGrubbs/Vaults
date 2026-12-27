"""Account settings are private, validated, and persisted through the account API."""

import unittest
from unittest.mock import AsyncMock, patch

from httpx import ASGITransport, AsyncClient

from auth.dependencies import get_current_vault_user
from cache.dependencies import get_cache_helper
from db.dependencies import get_session
from main import app
from schemas.account import AccountDetails
from schemas.user import UserSchema


class AccountProfileTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        async def session_override():
            yield object()

        async def cache_override():
            return object()

        app.dependency_overrides[get_session] = session_override
        app.dependency_overrides[get_cache_helper] = cache_override
        self.client = AsyncClient(transport=ASGITransport(app=app), base_url="https://testserver")
        self.user = UserSchema(
            id="9f11ee15-2a70-4265-8c0c-c90a5ac1bf42",
            email="person@example.com", is_active=True, is_admin=False,
        )

    async def asyncTearDown(self):
        await self.client.aclose()
        app.dependency_overrides.clear()

    async def test_account_details_require_a_vault_session(self):
        response = await self.client.get("/api/v1/vault/account")
        self.assertEqual(response.status_code, 401)

    async def test_profile_update_round_trips_and_rejects_invalid_time_zone(self):
        async def user_override():
            return self.user

        app.dependency_overrides[get_current_vault_user] = user_override
        profile = {
            "email": "person@example.com", "display_name": None,
            "phone_number": None, "location": None, "job_title": None,
            "organization": None, "time_zone": "UTC", "is_admin": False,
        }

        async def read(_session, _user):
            return AccountDetails.model_validate(profile)

        async def update(_session, _user, changes):
            profile.update(changes.model_dump(exclude_unset=True, exclude={"current_password"}))
            return AccountDetails.model_validate(profile)

        with patch("api.v1.endpoints.account.read_account", side_effect=read), patch(
            "api.v1.endpoints.account.update_account", side_effect=update
        ):
            before = await self.client.get("/api/v1/vault/account")
            self.assertEqual(before.status_code, 200)
            changed = await self.client.patch("/api/v1/vault/account", json={
                "display_name": "Ada Lovelace", "time_zone": "Europe/London",
            })
            self.assertEqual(changed.status_code, 200)
            after = await self.client.get("/api/v1/vault/account")
            self.assertEqual(after.json()["display_name"], "Ada Lovelace")
            self.assertEqual(after.json()["time_zone"], "Europe/London")
            invalid = await self.client.patch("/api/v1/vault/account", json={
                "time_zone": "not/a-real-zone",
            })
            self.assertEqual(invalid.status_code, 422)

    async def test_password_change_does_not_return_credentials(self):
        async def user_override():
            return self.user

        app.dependency_overrides[get_current_vault_user] = user_override
        with patch("api.v1.endpoints.account.change_account_password", new_callable=AsyncMock) as change:
            response = await self.client.post("/api/v1/vault/account/password", json={
                "current_password": "Valid1!Password", "new_password": "Another2!Password",
            })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"message": "Password updated"})
        change.assert_awaited_once()
        self.assertNotIn("current_password", response.json())
        self.assertNotIn("new_password", response.json())


if __name__ == "__main__":
    unittest.main()
