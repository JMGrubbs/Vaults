"""seed the production CORS allowlist

Revision ID: d8f5e0a2b3c4
Revises: c7e4d9f1a2b3
"""

from typing import Sequence, Union

from alembic import op


revision: str = "d8f5e0a2b3c4"
down_revision: Union[str, Sequence[str], None] = "c7e4d9f1a2b3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO auth.allowed_origins (origin, is_active, created_at)
        VALUES
          ('https://dvaults.johnmgrubbs.io', TRUE, CURRENT_TIMESTAMP),
          ('https://dwatchtower.johnmgrubbs.io', TRUE, CURRENT_TIMESTAMP),
          ('https://dscrappy.johnmgrubbs.io', TRUE, CURRENT_TIMESTAMP),
          ('https://ddd-backend.johnmgrubbs.io', TRUE, CURRENT_TIMESTAMP)
        ON CONFLICT (origin) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute(
        """
        DELETE FROM auth.allowed_origins
        WHERE origin IN (
          'https://dvaults.johnmgrubbs.io',
          'https://dwatchtower.johnmgrubbs.io',
          'https://dscrappy.johnmgrubbs.io',
          'https://ddd-backend.johnmgrubbs.io'
        )
        """
    )
