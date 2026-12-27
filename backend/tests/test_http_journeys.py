"""HTTP journeys through the registered FastAPI router and authentication dependencies."""

import asyncio
import unittest
import uuid
from unittest.mock import AsyncMock, patch

from httpx import ASGITransport, AsyncClient

from cache.dependencies import get_cache_helper
from db.dependencies import get_session
from main import app
from models.login_log import LoginLog
from models.user import User
from services import user_registration


class MemoryCache:
    def __init__(self):
        self.values = {}

    async def get_json(self, key):
        return self.values.get(key)

    async def set_json(self, key, value, ttl=None):
        self.values[key] = value
        return True

    async def delete_json(self, key):
        return int(self.values.pop(key, None) is not None)


class MemorySession:
    def __init__(self):
        self.events = []

    def add(self, value):
        self.events.append(value)

    async def commit(self):
        return None

    async def execute(self, _query):
        class EmptyResult:
            @staticmethod
            def scalar_one_or_none():
                return None
        return EmptyResult()


class HttpJourneysTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        asyncio.get_running_loop().slow_callback_duration = 1.0
        self.cache = MemoryCache()
        self.session = MemorySession()
        self.users = {}
        async def cache_override():
            return self.cache

        async def session_override():
            return self.session

        app.dependency_overrides[get_cache_helper] = cache_override
        app.dependency_overrides[get_session] = session_override
        self.client = AsyncClient(transport=ASGITransport(app=app), base_url="https://testserver")

        async def exists(_session, email):
            return email in self.users

        async def create(_session, email, hashed_password):
            user = User(id=uuid.uuid4(), email=email, hashed_password=hashed_password,
                        is_active=True, is_admin=False)
            self.users[email] = user
            return user

        async def by_email(_session, email):
            return self.users.get(email)

        async def by_id(_session, user_id):
            return next((user for user in self.users.values() if str(user.id) == str(user_id)), None)

        self.patches = [
            patch.object(user_registration, "check_user_exists", side_effect=exists),
            patch.object(user_registration, "create_user", side_effect=create),
            patch("repositories.user.get_user_by_email", side_effect=by_email),
            patch("auth.dependencies.get_user_by_id", side_effect=by_id),
        ]
        for item in self.patches:
            item.start()

    async def asyncTearDown(self):
        await self.client.aclose()
        for item in reversed(self.patches):
            item.stop()
        app.dependency_overrides.clear()

    async def test_browser_registration_login_session_and_logout(self):
        registration = await self.client.post("/api/v1/vault/auth/register", json={
            "email": " Person@Example.com ", "password": "Valid1!Password",
        })
        self.assertEqual(registration.status_code, 201)
        self.assertTrue(registration.json()["ok"])
        self.assertEqual(len(self.users), 1)
        self.assertNotEqual(self.users["person@example.com"].hashed_password, "Valid1!Password")

        login = await self.client.post("/api/v1/vault/auth/login", json={
            "email": "person@example.com", "password": "Valid1!Password",
        }, headers={"Origin": "https://vaults.example.com"})
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json(), {"username": "person@example.com"})
        self.assertIn("HttpOnly", login.headers["set-cookie"])
        self.assertIn("Secure", login.headers["set-cookie"])
        login_logs = [row for row in self.session.events if isinstance(row, LoginLog)]
        self.assertEqual(len(login_logs), 1)
        self.assertEqual(login_logs[0].application_origin, "https://vaults.example.com")
        self.assertEqual((await self.client.get("/api/v1/vault/auth/me")).json(),
                         {"username": "person@example.com"})
        self.assertTrue((await self.client.get("/api/v1/vault/auth/token-check")).json()["status"])
        self.assertEqual((await self.client.get("/api/v1/vault/auth/is-admin")).json(),
                         {"is_admin": False})

        logout = await self.client.post("/api/v1/vault/auth/logout")
        self.assertEqual(logout.status_code, 200)
        self.assertEqual((await self.client.get("/api/v1/vault/auth/me")).status_code, 401)
        self.assertTrue(any(key.startswith("blacklisted_token:") for key in self.cache.values))

    async def test_internal_token_is_separate_from_browser_cookie(self):
        await self.client.post("/api/v1/vault/auth/register", json={
            "email": "person@example.com", "password": "Valid1!Password",
        })
        login = await self.client.post("/api/v1/auth/login", json={
            "email": "person@example.com", "password": "Valid1!Password",
        }, headers={"Origin": "https://watchtower.example.com"})
        self.assertEqual(login.status_code, 200)
        token = login.json()["token"]
        self.assertTrue(token)
        self.assertNotIn("set-cookie", login.headers)
        login_logs = [row for row in self.session.events if isinstance(row, LoginLog)]
        self.assertEqual(len(login_logs), 1)
        self.assertEqual(login_logs[0].application_origin, "https://watchtower.example.com")
        self.assertEqual((await self.client.get("/api/v1/vault/auth/me")).status_code, 401)
        self.assertEqual((await self.client.get("/api/v1/auth/me", headers={"token": token})).json()["token"], token)
        self.assertEqual((await self.client.get("/api/v1/auth/is-admin", headers={"Authorization": f"Bearer {token}"})).json(), {"is_admin": False})
        self.assertEqual((await self.client.post("/api/v1/auth/blacklist", headers={"token": token})).status_code, 200)
        self.assertEqual((await self.client.get("/api/v1/auth/me", headers={"token": token})).status_code, 401)

    async def test_invalid_registration_and_credentials_are_rejected(self):
        invalid = await self.client.post("/api/v1/vault/auth/register", json={
            "email": "person@example.com", "password": "weak",
        })
        self.assertEqual(invalid.status_code, 422)
        self.assertFalse(self.users)
        wrong_login = await self.client.post("/api/v1/vault/auth/login", json={
            "email": "person@example.com", "password": "wrong",
        })
        self.assertEqual(wrong_login.status_code, 401)
        self.assertFalse(any(isinstance(row, LoginLog) for row in self.session.events))
        self.assertEqual((await self.client.get("/api/v1/auth/me")).status_code, 401)

    async def test_legacy_user_creation_keeps_success_and_duplicate_response_shapes(self):
        payload = {"email": "person@example.com", "password": "Valid1!Password"}
        created = await self.client.post("/api/v1/users/create", json=payload)
        self.assertEqual(created.status_code, 200)
        self.assertEqual(set(created.json()), {"ok", "user_id"})
        self.assertTrue(created.json()["ok"])

        duplicate = await self.client.post("/api/v1/users/create", json=payload)
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(duplicate.json(), {"message": "User with this email already exists"})


if __name__ == "__main__":
    unittest.main()
