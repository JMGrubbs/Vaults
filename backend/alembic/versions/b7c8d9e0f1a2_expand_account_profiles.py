"""Add account identity, biography, website, and display preferences.

Revision ID: b7c8d9e0f1a2
Revises: a6e4f7c8d9b0
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b7c8d9e0f1a2"
down_revision: Union[str, Sequence[str], None] = "a6e4f7c8d9b0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("user_profiles", sa.Column("given_name", sa.String(120)), schema="auth")
    op.add_column("user_profiles", sa.Column("family_name", sa.String(120)), schema="auth")
    op.add_column("user_profiles", sa.Column("bio", sa.Text()), schema="auth")
    op.add_column("user_profiles", sa.Column("website_url", sa.String(2048)), schema="auth")
    op.add_column("user_profiles", sa.Column("language", sa.String(8), nullable=False, server_default="en"), schema="auth")
    op.add_column("user_profiles", sa.Column("theme", sa.String(8), nullable=False, server_default="dark"), schema="auth")


def downgrade() -> None:
    for column in ("theme", "language", "website_url", "bio", "family_name", "given_name"):
        op.drop_column("user_profiles", column, schema="auth")
