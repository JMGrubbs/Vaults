"""seed approved production browser origins

Revision ID: e9a1b2c3d4e5
Revises: d8f5e0a2b3c4
"""

from typing import Sequence, Union

from alembic import op


revision: str = "e9a1b2c3d4e5"
down_revision: Union[str, Sequence[str], None] = "d8f5e0a2b3c4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


_PRODUCTION_BROWSER_ORIGINS = (
    "https://vaults.johnmgrubbs.io",
    "https://watchtower.johnmgrubbs.io",
    "https://scrappy.johnmgrubbs.io",
)


def upgrade() -> None:
    values = ",\n          ".join(
        f"('{origin}', TRUE, CURRENT_TIMESTAMP)"
        for origin in _PRODUCTION_BROWSER_ORIGINS
    )
    op.execute(
        f"""
        INSERT INTO auth.allowed_origins (origin, is_active, created_at)
        VALUES
          {values}
        ON CONFLICT (origin) DO UPDATE SET is_active = EXCLUDED.is_active
        """
    )


def downgrade() -> None:
    origins = ", ".join(f"'{origin}'" for origin in _PRODUCTION_BROWSER_ORIGINS)
    op.execute(
        f"""
        DELETE FROM auth.allowed_origins
        WHERE origin IN ({origins})
        """
    )
