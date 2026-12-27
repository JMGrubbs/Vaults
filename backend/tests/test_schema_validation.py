"""Request object validation at the API boundary."""

import unittest

from pydantic import ValidationError

from schemas.user import DeleteUser, UserCreate, UserLogin


class UserSchemaValidationTests(unittest.TestCase):
    def test_email_is_normalized_for_create_login_and_delete(self) -> None:
        for schema, values in (
            (UserCreate, {"password": "Valid1!Password"}),
            (UserLogin, {"password": "anything"}),
            (DeleteUser, {}),
        ):
            with self.subTest(schema=schema.__name__):
                self.assertEqual(
                    schema(email="  PERSON@Example.COM  ", **values).email,
                    "person@example.com",
                )

    def test_invalid_email_is_rejected(self) -> None:
        with self.assertRaises(ValidationError):
            UserCreate(email="not-an-email", password="Valid1!Password")

    def test_registration_rejects_each_missing_password_requirement(self) -> None:
        for password, expected in (
            ("Aa1!", "at least 8"),
            ("Password!", "digit"),
            ("12345678!", "letter"),
            ("Password1", "special character"),
        ):
            with self.subTest(password=password), self.assertRaises(ValidationError) as raised:
                UserCreate(email="person@example.com", password=password)
            self.assertIn(expected, str(raised.exception))

    def test_login_does_not_export_internal_flag(self) -> None:
        credentials = UserLogin(email="person@example.com", password="password", internal=True)
        self.assertNotIn("internal", credentials.model_dump())


if __name__ == "__main__":
    unittest.main()
