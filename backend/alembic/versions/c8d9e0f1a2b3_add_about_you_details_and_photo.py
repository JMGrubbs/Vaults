"""Add personal details and profile photo to account profiles.

Revision ID: c8d9e0f1a2b3
Revises: b7c8d9e0f1a2
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c8d9e0f1a2b3"
down_revision: Union[str, Sequence[str], None] = "b7c8d9e0f1a2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("user_profiles", sa.Column("pronouns", sa.String(80)), schema="auth")
    op.add_column("user_profiles", sa.Column("date_of_birth", sa.Date()), schema="auth")
    op.add_column("user_profiles", sa.Column("city", sa.String(120)), schema="auth")
    op.add_column("user_profiles", sa.Column("country", sa.String(120)), schema="auth")
    op.create_table(
        "user_profile_photos",
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.Column("content_type", sa.String(16), nullable=False),
        sa.CheckConstraint(
            "content_type IN ('image/png', 'image/jpeg', 'image/webp')",
            name="ck_auth_user_profile_photos_content_type",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["auth.users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
        schema="auth",
    )


def downgrade() -> None:
    op.drop_table("user_profile_photos", schema="auth")
    for column in ("country", "city", "date_of_birth", "pronouns"):
        op.drop_column("user_profiles", column, schema="auth")
