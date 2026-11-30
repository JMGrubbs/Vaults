import unittest
from types import SimpleNamespace
from services.cors_origins import load_allowed_origins


class FakeResult:
    def __init__(self, rows):
        self.rows = rows

    def all(self):
        return self.rows


class FakeSession:
    def __init__(self, rows):
        self.rows = rows
        self.added = []
        self.committed = False

    async def scalars(self, _query):
        return FakeResult(self.rows)

    def add_all(self, values):
        self.added.extend(values)

    async def commit(self):
        self.committed = True


class DatabaseCorsOriginTests(unittest.IsolatedAsyncioTestCase):
    async def test_bootstraps_empty_table_from_environment_origins(self):
        session = FakeSession([])
        origins = await load_allowed_origins(
            session,
            ["https://dvaults.johnmgrubbs.io", "https://dwatchtower.johnmgrubbs.io"],
        )

        self.assertEqual(origins, ["https://dvaults.johnmgrubbs.io", "https://dwatchtower.johnmgrubbs.io"])
        self.assertEqual([item.origin for item in session.added], origins)
        self.assertTrue(session.committed)

    async def test_returns_only_active_database_origins(self):
        session = FakeSession([
            SimpleNamespace(origin="https://dvaults.johnmgrubbs.io", is_active=True),
            SimpleNamespace(origin="https://old.example.test", is_active=False),
        ])

        origins = await load_allowed_origins(session, ["https://bootstrap.example.test"])

        self.assertEqual(origins, ["https://dvaults.johnmgrubbs.io"])
        self.assertFalse(session.committed)


if __name__ == "__main__":
    unittest.main()
