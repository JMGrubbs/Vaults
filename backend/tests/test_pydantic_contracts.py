"""Pydantic contracts for persisted records and HTTP responses."""

import unittest
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import get_args

from fastapi.routing import APIRoute
from fastapi import Request
from pydantic import BaseModel, TypeAdapter, ValidationError

from main import app
from schemas.database import AllowedOriginData, AuthEventData, BlacklistedTokenData, UserRecord
from repositories.auth_events import record_auth_event
from repositories.jwt_token_blacklist import insert_blacklisted_token
from repositories.user import create_user, get_user_by_email
from services.cors_origins import load_allowed_origins


class DatabaseSchemaTests(unittest.TestCase):
    def test_database_rows_validate_into_typed_models(self):
        user_id = uuid.uuid4()
        user = UserRecord.model_validate(SimpleNamespace(
            id=user_id, email="person@example.com", hashed_password="hashed",
            is_active=True, is_admin=False,
        ))
        self.assertEqual(user.id, user_id)
        self.assertEqual(user.email, "person@example.com")

        origin = AllowedOriginData.model_validate(SimpleNamespace(
            origin="https://vaults.example.com", is_active=True,
        ))
        self.assertEqual(origin.origin, "https://vaults.example.com")

        event = AuthEventData(event_type="token_use", user_id=user_id,
                              token_fingerprint="a" * 64, method="GET", path="/api/v1/auth/me")
        self.assertEqual(event.user_id, user_id)

        revoked = BlacklistedTokenData(token="jti-123", blacklisted_at=datetime.now(timezone.utc))
        self.assertEqual(revoked.token, "jti-123")

    def test_malformed_database_user_is_rejected(self):
        with self.assertRaises(ValidationError):
            UserRecord.model_validate(SimpleNamespace(
                id=uuid.uuid4(), email="bad-email", hashed_password="hashed",
                is_active=True, is_admin=False,
            ))

    def test_invalid_audit_event_type_is_rejected(self):
        with self.assertRaises(ValidationError):
            AuthEventData(event_type="raw_token", token_fingerprint="a" * 64)


class EndpointSchemaTests(unittest.TestCase):
    def test_every_active_endpoint_has_a_pydantic_response_contract(self):
        routes = [route for route in app.routes if isinstance(route, APIRoute)]
        self.assertTrue(routes)
        for route in routes:
            with self.subTest(path=route.path, methods=route.methods):
                self.assertIsNotNone(route.response_model)
                models = get_args(route.response_model) or (route.response_model,)
                self.assertTrue(all(isinstance(model, type) and issubclass(model, BaseModel)
                                    for model in models))
                self.assertIsInstance(TypeAdapter(route.response_model).json_schema(), dict)

    def test_response_contract_rejects_missing_required_fields(self):
        route = next(route for route in app.routes if isinstance(route, APIRoute)
                     and route.path == "/api/v1/auth/token-check")
        with self.assertRaises(ValidationError):
            TypeAdapter(route.response_model).validate_python({"message": "valid"})


class PersistenceBoundaryTests(unittest.IsolatedAsyncioTestCase):
    async def test_invalid_user_row_is_rejected_before_leaving_repository(self):
        class Result:
            def scalar_one_or_none(self):
                return SimpleNamespace(id=uuid.uuid4(), email="bad-email",
                                       hashed_password="hashed", is_active=True, is_admin=False)

        class Session:
            async def execute(self, _query):
                return Result()

        with self.assertRaises(ValidationError):
            await get_user_by_email(Session(), "person@example.com")

    async def test_invalid_audit_event_is_rejected_before_write(self):
        class Session:
            def __init__(self):
                self.added = []

            def add(self, event):
                self.added.append(event)

            async def commit(self):
                return None

        session = Session()
        request = Request({"type": "http", "method": "POST", "path": "/api/v1/auth/login",
                           "headers": [], "client": ("127.0.0.1", 1234),
                           "server": ("testserver", 80), "scheme": "http"})
        with self.assertRaises(ValidationError):
            await record_auth_event(session=session, event_type="raw_token", request=request)
        self.assertEqual(session.added, [])

    async def test_invalid_origin_row_is_rejected_before_cors_setup(self):
        class Result:
            def all(self):
                return [SimpleNamespace(origin="https://vaults.example.com", is_active="not-a-bool")]

        class Session:
            async def scalars(self, _query):
                return Result()

        with self.assertRaises(ValidationError):
            await load_allowed_origins(Session())

    async def test_invalid_user_insert_is_rejected_before_database_access(self):
        with self.assertRaises(ValidationError):
            await create_user(object(), "bad-email", "hashed")

    async def test_invalid_blacklist_insert_is_rejected_before_database_access(self):
        with self.assertRaises(ValidationError):
            await insert_blacklisted_token(object(), 123, object())


if __name__ == "__main__":
    unittest.main()
