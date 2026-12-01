"""Regression tests for credentialed browser CORS."""

import unittest

from core.cors import parse_origins
from main import _cors_origins, app


class CredentialedCorsTests(unittest.TestCase):
    def test_cors_accepts_json_array_configuration(self) -> None:
        configured_origins = [
            "https://dauth.johnmgrubbs.io",
            "https://dvaults.johnmgrubbs.io",
        ]

        self.assertEqual(parse_origins('["https://dauth.johnmgrubbs.io", "https://dvaults.johnmgrubbs.io"]'), configured_origins)

    def test_cors_accepts_comma_separated_configuration(self) -> None:
        self.assertEqual(parse_origins("http://localhost:5175, https://dauth.johnmgrubbs.io"), ["http://localhost:5175", "https://dauth.johnmgrubbs.io"])

    def test_cors_uses_explicit_origins_for_cookie_auth(self) -> None:
        cors_middleware = next(
            middleware
            for middleware in app.user_middleware
            if middleware.cls.__name__ == "CORSMiddleware"
        )

        self.assertNotIn("*", cors_middleware.kwargs["allow_origins"])
        self.assertTrue(cors_middleware.kwargs["allow_credentials"])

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
