"""Regression tests for credentialed browser CORS."""

import asyncio
import unittest
from pathlib import Path

from core.cors import parse_origins
from main import _cors_origins, app
from starlette.middleware.cors import CORSMiddleware


async def _run_request(method: str, origin: str, request_headers: list[tuple[bytes, bytes]]) -> list[dict]:
    messages: list[dict] = []

    async def downstream(_scope, _receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    middleware = CORSMiddleware(
        downstream,
        allow_origins=["https://vaults.johnmgrubbs.io"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Accept", "Authorization", "Content-Type", "Origin", "X-Requested-With", "token"],
    )
    scope = {
        "type": "http",
        "http_version": "1.1",
        "method": method,
        "path": "/api/v1/vault/auth/me",
        "raw_path": b"/api/v1/vault/auth/me",
        "query_string": b"",
        "headers": [(b"origin", origin.encode()), *request_headers],
        "server": ("test", 443),
        "client": ("test", 1),
        "scheme": "https",
    }

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    await middleware(scope, receive, send)
    return messages


class CredentialedCorsTests(unittest.TestCase):
    def test_cors_accepts_json_array_configuration(self) -> None:
        configured_origins = [
            "https://auth.johnmgrubbs.io",
            "https://vaults.johnmgrubbs.io",
        ]

        self.assertEqual(
            parse_origins('["https://auth.johnmgrubbs.io", "https://vaults.johnmgrubbs.io"]'),
            configured_origins,
        )

    def test_cors_accepts_comma_separated_configuration(self) -> None:
        self.assertEqual(
            parse_origins("http://localhost:5175, https://auth.johnmgrubbs.io"),
            ["http://localhost:5175", "https://auth.johnmgrubbs.io"],
        )

    def test_cors_uses_explicit_origins_for_cookie_auth(self) -> None:
        cors_middleware = next(
            middleware
            for middleware in app.user_middleware
            if middleware.cls.__name__ == "CORSMiddleware"
        )

        self.assertNotIn("*", cors_middleware.kwargs["allow_origins"])
        self.assertTrue(cors_middleware.kwargs["allow_credentials"])
        self.assertEqual(
            cors_middleware.kwargs["allow_methods"],
            ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        )
        self.assertEqual(
            cors_middleware.kwargs["allow_headers"],
            ["Accept", "Authorization", "Content-Type", "Origin", "X-Requested-With", "token"],
        )

    def test_preflight_and_credentialed_request_return_cors_headers(self) -> None:
        preflight = asyncio.run(
            _run_request(
                "OPTIONS",
                "https://vaults.johnmgrubbs.io",
                [(b"access-control-request-method", b"POST"), (b"access-control-request-headers", b"authorization, content-type")],
            )
        )
        preflight_headers = dict(preflight[0]["headers"])
        self.assertEqual(preflight[0]["status"], 200)
        self.assertEqual(preflight_headers[b"access-control-allow-origin"], b"https://vaults.johnmgrubbs.io")
        self.assertEqual(preflight_headers[b"access-control-allow-credentials"], b"true")

        actual = asyncio.run(_run_request("GET", "https://vaults.johnmgrubbs.io", [(b"cookie", b"session=redacted")]))
        actual_headers = dict(actual[0]["headers"])
        self.assertEqual(actual[0]["status"], 200)
        self.assertEqual(actual_headers[b"access-control-allow-origin"], b"https://vaults.johnmgrubbs.io")
        self.assertEqual(actual_headers[b"access-control-allow-credentials"], b"true")

    def test_production_browser_origins_are_seeded(self) -> None:
        migration_text = next(
            path.read_text()
            for path in Path("alembic/versions").glob("*_seed_production_browser_origins.py")
        )
        for origin in (
            "https://vaults.johnmgrubbs.io",
            "https://watchtower.johnmgrubbs.io",
            "https://scrappy.johnmgrubbs.io",
        ):
            self.assertIn(origin, migration_text)

    def test_cors_rejects_wildcard_for_credentialed_requests(self) -> None:
        with self.assertRaises(ValueError):
            parse_origins("*")

    def test_cors_rejects_non_origin_urls(self) -> None:
        with self.assertRaises(ValueError):
            parse_origins("https://example.test/path")

    def test_startup_middleware_fails_closed_before_database_load(self) -> None:
        self.assertEqual(_cors_origins(), [])


if __name__ == "__main__":
    unittest.main()
