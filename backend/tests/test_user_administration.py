"""Account administration outcomes and authorization boundaries."""

import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from api.v1.endpoints import users
from schemas.user import DeleteUser, UserCreate, UserSchema


class UserAdministrationTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.admin = UserSchema(id="admin-id", email="admin@example.com", is_active=True, is_admin=True)
        self.member = UserSchema(id="member-id", email="member@example.com", is_active=True, is_admin=False)
        self.target = SimpleNamespace(id="target-id", email="target@example.com", is_active=True, is_admin=False)
        self.subject = DeleteUser(email="target@example.com")

    async def test_non_admin_cannot_delete_an_account(self):
        with self.assertRaises(HTTPException) as raised:
            await users.delete_user_route(self.subject, self.member, object(), object())
        self.assertEqual(raised.exception.status_code, 403)

    async def test_admin_deletes_target_and_invalidates_its_cache(self):
        with (
            patch.object(users, "get_user_by_email", new=AsyncMock(return_value=self.target)),
            patch.object(users, "delete_user", new=AsyncMock(return_value=True)) as delete,
            patch.object(users, "invalidate_user_profile", new=AsyncMock()) as invalidate,
        ):
            result = await users.delete_user_route(self.subject, self.admin, object(), object())
        self.assertIn("has been deleted", result["message"])
        delete.assert_awaited_once()
        invalidate.assert_awaited_once_with("target-id", unittest.mock.ANY)

    async def test_admin_gets_not_found_for_missing_delete_target(self):
        with patch.object(users, "get_user_by_email", new=AsyncMock(return_value=None)):
            with self.assertRaises(HTTPException) as raised:
                await users.delete_user_route(self.subject, self.admin, object(), object())
        self.assertEqual(raised.exception.status_code, 404)

    async def test_deactivation_marks_user_inactive_and_invalidates_cache(self):
        with (
            patch.object(users, "get_user_by_id", new=AsyncMock(return_value=self.target)),
            patch.object(users, "deactivate_user", new=AsyncMock(return_value=self.target)) as deactivate,
            patch.object(users, "invalidate_user_profile", new=AsyncMock()) as invalidate,
        ):
            result = await users.deactivate_user_route(self.member, object(), object())
        self.assertIn("target@example.com", result["message"])
        deactivate.assert_awaited_once()
        invalidate.assert_awaited_once_with("member-id", unittest.mock.ANY)

    async def test_deactivation_of_missing_user_returns_not_found(self):
        with patch.object(users, "get_user_by_id", new=AsyncMock(return_value=None)):
            with self.assertRaises(HTTPException) as raised:
                await users.deactivate_user_route(self.member, object(), object())
        self.assertEqual(raised.exception.status_code, 404)

    async def test_only_admin_can_grant_admin_status(self):
        with self.assertRaises(HTTPException) as raised:
            await users.make_admin_route(self.subject, self.member, object(), object())
        self.assertEqual(raised.exception.status_code, 403)

    async def test_admin_grant_invalidates_target_cache(self):
        with (
            patch.object(users, "get_user_by_email", new=AsyncMock(return_value=self.target)),
            patch.object(users, "make_user_admin", new=AsyncMock(return_value=self.target)) as grant,
            patch.object(users, "invalidate_user_profile", new=AsyncMock()) as invalidate,
        ):
            result = await users.make_admin_route(self.subject, self.admin, object(), object())
        self.assertIn("now an admin", result["message"])
        grant.assert_awaited_once()
        invalidate.assert_awaited_once_with("target-id", unittest.mock.ANY)

    async def test_create_reports_duplicate_registration(self):
        with patch.object(users, "register_user", new=AsyncMock(side_effect=users.RegistrationConflict("duplicate"))):
            with self.assertRaises(HTTPException) as raised:
                await users.create_new_user_route(UserCreate(email="person@example.com", password="Valid1!Password"), object())
        self.assertEqual(raised.exception.status_code, 400)


if __name__ == "__main__":
    unittest.main()
