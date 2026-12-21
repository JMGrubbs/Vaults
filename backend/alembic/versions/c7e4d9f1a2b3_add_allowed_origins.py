"""add database-backed CORS origins

Revision ID: c7e4d9f1a2b3
Revises: b2a5d7e3c901
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c7e4d9f1a2b3"
down_revision: Union[str, Sequence[str], None] = "b2a5d7e3c901"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "allowed_origins",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("origin", sa.String(length=255), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("origin"),
        schema="auth",
    )


def downgrade() -> None:
    op.drop_table("allowed_origins", schema="auth")
