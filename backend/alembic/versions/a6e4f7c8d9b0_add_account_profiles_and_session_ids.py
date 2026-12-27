"""add account profiles and revocable login session identifiers

Revision ID: a6e4f7c8d9b0
Revises: f1c2d3e4a5b6
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a6e4f7c8d9b0"
down_revision: Union[str, Sequence[str], None] = "f1c2d3e4a5b6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_profiles",
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=True),
        sa.Column("phone_number", sa.String(length=40), nullable=True),
        sa.Column("location", sa.String(length=120), nullable=True),
        sa.Column("job_title", sa.String(length=120), nullable=True),
        sa.Column("organization", sa.String(length=120), nullable=True),
        sa.Column("time_zone", sa.String(length=64), server_default="UTC", nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["auth.users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
        schema="auth",
    )
    op.add_column("login_logs", sa.Column("token_jti", sa.String(length=36), nullable=True), schema="auth")
    op.add_column("login_logs", sa.Column("token_expires_at", sa.DateTime(timezone=True), nullable=True), schema="auth")
    op.create_index("ix_auth_login_logs_token_jti", "login_logs", ["token_jti"], schema="auth")


def downgrade() -> None:
    op.drop_index("ix_auth_login_logs_token_jti", table_name="login_logs", schema="auth")
    op.drop_column("login_logs", "token_expires_at", schema="auth")
    op.drop_column("login_logs", "token_jti", schema="auth")
    op.drop_table("user_profiles", schema="auth")
