"""Account settings are private, validated, and persisted through the account API."""

import base64
import unittest
from unittest.mock import AsyncMock, patch

from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from auth.dependencies import get_current_vault_user
from cache.dependencies import get_cache_helper
from db.dependencies import get_session
from main import app
from schemas.account import AccountDetails, ProfilePhotoData
from schemas.user import UserSchema


SAMPLE_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9sWNJkQAAAAASUVORK5CYII="
)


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

    async def test_extended_profile_fields_and_preferences_are_validated(self):
        async def user_override():
            return self.user

        app.dependency_overrides[get_current_vault_user] = user_override
        profile = {"email": self.user.email, "is_admin": False}

        async def read(_session, _user):
            return AccountDetails.model_validate(profile)

        async def update(_session, _user, changes):
            profile.update(changes.model_dump(exclude_unset=True))
            return AccountDetails.model_validate(profile)

        with patch("api.v1.endpoints.account.read_account", side_effect=read), patch(
            "api.v1.endpoints.account.update_account", side_effect=update
        ):
            response = await self.client.patch("/api/v1/vault/account", json={
                "given_name": "  Ada  ", "family_name": " Lovelace ",
                "bio": "  Mathematician  ", "website_url": "https://example.org/ada",
                "pronouns": " she/her ", "date_of_birth": "1815-12-10",
                "city": " London ", "country": " United Kingdom ",
                "language": "es", "theme": "light",
            })
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["given_name"], "Ada")
            self.assertEqual(response.json()["family_name"], "Lovelace")
            self.assertEqual(response.json()["bio"], "Mathematician")
            self.assertEqual(response.json()["website_url"], "https://example.org/ada")
            self.assertEqual(response.json()["pronouns"], "she/her")
            self.assertEqual(response.json()["date_of_birth"], "1815-12-10")
            self.assertEqual(response.json()["city"], "London")
            self.assertEqual(response.json()["country"], "United Kingdom")
            self.assertEqual(response.json()["language"], "es")
            self.assertEqual(response.json()["theme"], "light")
            for invalid in (
                {"website_url": "javascript:alert(1)"},
                {"website_url": "https://user:pass@example.org"},
                {"theme": "neon"}, {"language": "invalid"},
                {"bio": "x" * 1001},
                {"date_of_birth": "2999-01-01"},
                {"pronouns": "x" * 81},
            ):
                with self.subTest(invalid=invalid):
                    rejected = await self.client.patch("/api/v1/vault/account", json=invalid)
                    self.assertEqual(rejected.status_code, 422)

    async def test_profile_photo_upload_validates_format_and_size(self):
        async def user_override():
            return self.user

        app.dependency_overrides[get_current_vault_user] = user_override
        with patch("api.v1.endpoints.account.save_profile_photo", new_callable=AsyncMock) as save:
            uploaded = await self.client.put("/api/v1/vault/account/photo", files={
                "photo": ("avatar.png", SAMPLE_PNG, "image/png"),
            })
            self.assertEqual(uploaded.status_code, 200)
            self.assertEqual(uploaded.json(), {"has_photo": True})
            save.assert_awaited_once()
            for content, mime in ((b"<svg></svg>", "image/svg+xml"),
                                  (b"not an image", "image/png")):
                with self.subTest(mime=mime, size=len(content)):
                    invalid = await self.client.put("/api/v1/vault/account/photo", files={
                        "photo": ("avatar", content, mime),
                    })
                    self.assertEqual(invalid.status_code, 422)
            save.assert_awaited_once()
        with self.assertRaises(ValidationError):
            ProfilePhotoData(content=SAMPLE_PNG + b"x" * (2 * 1024 * 1024), content_type="image/png")

    async def test_profile_photo_download_is_private_and_not_cached(self):
        unauthorized = await self.client.get("/api/v1/vault/account/photo")
        self.assertEqual(unauthorized.status_code, 401)

        async def user_override():
            return self.user

        app.dependency_overrides[get_current_vault_user] = user_override
        with patch("api.v1.endpoints.account.read_profile_photo", new_callable=AsyncMock) as read:
            read.return_value = ProfilePhotoData(content=SAMPLE_PNG, content_type="image/png")
            response = await self.client.get("/api/v1/vault/account/photo")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, SAMPLE_PNG)
        self.assertEqual(response.headers["content-type"], "image/png")
        self.assertEqual(response.headers["cache-control"], "private, no-store")
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")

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
