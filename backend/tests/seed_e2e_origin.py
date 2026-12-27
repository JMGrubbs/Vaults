"""Allow only the disposable browser test origin in the disposable database."""

import asyncio

from sqlalchemy import text

from db.session import engine


async def main() -> None:
    async with engine.begin() as connection:
        await connection.execute(text("""
            INSERT INTO auth.allowed_origins (origin, is_active, created_at)
            VALUES ('http://localhost:15175', TRUE, CURRENT_TIMESTAMP)
            ON CONFLICT (origin) DO UPDATE SET is_active = TRUE
        """))
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
