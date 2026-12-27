"""add application-attributed login logs

Revision ID: f1c2d3e4a5b6
Revises: e9a1b2c3d4e5
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1c2d3e4a5b6"
down_revision: Union[str, Sequence[str], None] = "e9a1b2c3d4e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "login_logs",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("application_origin", sa.String(length=255), nullable=True),
        sa.Column("login_surface", sa.String(length=16), nullable=False),
        sa.Column("logged_in_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("request_id", sa.String(length=64), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        schema="auth",
    )
    op.create_index("ix_auth_login_logs_user_time", "login_logs", ["user_id", "logged_in_at"], schema="auth")
    op.create_index("ix_auth_login_logs_origin_time", "login_logs", ["application_origin", "logged_in_at"], schema="auth")


def downgrade() -> None:
    op.drop_index("ix_auth_login_logs_origin_time", table_name="login_logs", schema="auth")
    op.drop_index("ix_auth_login_logs_user_time", table_name="login_logs", schema="auth")
    op.drop_table("login_logs", schema="auth")
