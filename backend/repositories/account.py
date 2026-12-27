import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.security import hash_password, verify_password
from models.user_profile import UserProfile
from repositories.user import get_user_by_email, get_user_by_id
from schemas.account import AccountDetails, AccountUpdate, PasswordChange
from schemas.database import UserProfileData
from schemas.user import UserSchema


PROFILE_FIELDS = ("display_name", "phone_number", "location", "job_title", "organization", "time_zone")


async def _get_profile(session: AsyncSession, user_id: str) -> UserProfile | None:
    result = await session.execute(
        select(UserProfile).where(UserProfile.user_id == uuid.UUID(user_id))
    )
    profile = result.scalar_one_or_none()
    if profile is not None:
        UserProfileData.model_validate(profile)
    return profile


async def read_account(session: AsyncSession, user: UserSchema) -> AccountDetails:
    profile = await _get_profile(session, user.id)
    details = UserProfileData.model_validate(profile).model_dump(exclude={"user_id"}) if profile else {}
    return AccountDetails(email=user.email, is_admin=user.is_admin, **details)


async def update_account(
    session: AsyncSession, current_user: UserSchema, changes: AccountUpdate,
) -> AccountDetails:
    changed = changes.model_fields_set
    email = current_user.email
    if "email" in changed and changes.email is not None and changes.email != current_user.email:
        user = await get_user_by_id(session, current_user.id)
        if user is None:
            raise HTTPException(status_code=404, detail="Account not found")
        if not changes.current_password or not verify_password(changes.current_password, user.hashed_password):
            raise HTTPException(status_code=403, detail="Current password is incorrect")
        if await get_user_by_email(session, changes.email) is not None:
            raise HTTPException(status_code=409, detail="Email address is already in use")
        user.email = changes.email
        session.add(user)
        email = user.email

    profile_changes = {field: getattr(changes, field) for field in PROFILE_FIELDS if field in changed}
    if profile_changes:
        profile = await _get_profile(session, current_user.id)
        if profile is None:
            profile = UserProfile(user_id=uuid.UUID(current_user.id), time_zone="UTC")
        for field, value in profile_changes.items():
            setattr(profile, field, value)
        UserProfileData.model_validate(profile)
        session.add(profile)

    if profile_changes or email != current_user.email:
        try:
            await session.commit()
        except IntegrityError as exc:
            await session.rollback()
            raise HTTPException(status_code=409, detail="Email address is already in use") from exc
    return await read_account(session, current_user.model_copy(update={"email": email}))


async def change_account_password(
    session: AsyncSession, current_user: UserSchema, change: PasswordChange,
) -> None:
    user = await get_user_by_id(session, current_user.id)
    if user is None:
        raise HTTPException(status_code=404, detail="Account not found")
    if not verify_password(change.current_password, user.hashed_password):
        raise HTTPException(status_code=403, detail="Current password is incorrect")
    user.hashed_password = hash_password(change.new_password)
    session.add(user)
    await session.commit()
