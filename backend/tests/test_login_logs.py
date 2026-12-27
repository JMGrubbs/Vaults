"""Successful login attribution without changing authentication responses."""

import unittest
from uuid import UUID

from fastapi import Request

from models.login_log import LoginLog
from core.security import create_access_token, decode_access_token
from repositories.auth_events import record_auth_event


USER_ID = "b197a8c0-d020-4e38-8e2a-8d55b3c9476e"


class MemorySession:
    def __init__(self):
        self.added = []
        self.commits = 0

    def add(self, row):
        self.added.append(row)

    async def commit(self):
        self.commits += 1


def login_request(path: str, origin: str | None = None) -> Request:
    headers = [(b"origin", origin.encode())] if origin is not None else []
    request = Request({
        "type": "http", "method": "POST", "path": path, "headers": headers,
        "client": ("127.0.0.1", 1234), "server": ("testserver", 80), "scheme": "https",
    })
    request.state.request_id = "login-request-123"
    return request


class LoginLogTests(unittest.IsolatedAsyncioTestCase):
    async def test_real_signin_records_only_the_revocable_token_id(self):
        session = MemorySession()
        token = create_access_token(USER_ID)
        await record_auth_event(
            session=session, event_type="signin_success", user_id=USER_ID,
            token=token, request=login_request("/api/v1/auth/login", "https://notes.example.com"),
        )
        log = next(row for row in session.added if isinstance(row, LoginLog))
        self.assertEqual(log.token_jti, decode_access_token(token)["jti"])
        self.assertIsNotNone(log.token_expires_at)
        self.assertNotIn(token, str(log.__dict__))

    async def test_successful_vault_login_records_browser_application_origin(self):
        session = MemorySession()
        await record_auth_event(
            session=session, event_type="signin_success", user_id=USER_ID,
            token="signed-secret", request=login_request(
                "/api/v1/vault/auth/login", "https://watchtower.example.com",
            ),
        )

        logs = [row for row in session.added if isinstance(row, LoginLog)]
        self.assertEqual(len(logs), 1)
        self.assertEqual(logs[0].user_id, UUID(USER_ID))
        self.assertEqual(logs[0].application_origin, "https://watchtower.example.com")
        self.assertEqual(logs[0].login_surface, "vault")
        self.assertEqual(logs[0].request_id, "login-request-123")
        self.assertNotIn("signed-secret", str(logs[0].__dict__))
        self.assertEqual(session.commits, 1)

    async def test_internal_login_without_origin_is_logged_as_unattributed(self):
        session = MemorySession()
        await record_auth_event(
            session=session, event_type="signin_success", user_id=USER_ID,
            request=login_request("/api/v1/auth/login"),
        )
        log = next(row for row in session.added if isinstance(row, LoginLog))
        self.assertEqual(log.login_surface, "application")
        self.assertIsNone(log.application_origin)

    async def test_malformed_origin_is_ignored_without_blocking_login(self):
        for origin in ("https://app.example.com/path?token=secret",
                       "https://app.example.com:invalid", "https://" + "a" * 260):
            with self.subTest(origin=origin[:40]):
                session = MemorySession()
                await record_auth_event(
                    session=session, event_type="signin_success", user_id=USER_ID,
                    request=login_request("/api/v1/auth/login", origin),
                )
                log = next(row for row in session.added if isinstance(row, LoginLog))
                self.assertIsNone(log.application_origin)
                self.assertEqual(session.commits, 1)

    async def test_failed_signin_and_token_use_do_not_create_login_logs(self):
        session = MemorySession()
        await record_auth_event(session=session, event_type="signin_failure",
                                request=login_request("/api/v1/auth/login"), email="person@example.com")
        await record_auth_event(session=session, event_type="token_use", user_id=USER_ID,
                                request=login_request("/api/v1/auth/me"))
        self.assertFalse(any(isinstance(row, LoginLog) for row in session.added))
        self.assertEqual(session.commits, 2)


if __name__ == "__main__":
    unittest.main()
