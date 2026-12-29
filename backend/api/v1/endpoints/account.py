from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from auth.dependencies import get_current_vault_user, invalidate_user_profile
from cache.dependencies import get_cache_helper
from cache.helpers import CacheHelper
from db.dependencies import get_session
from repositories.account import (
    change_account_password, delete_profile_photo, read_account, read_profile_photo,
    save_profile_photo, update_account,
)
from repositories.app_sessions import disconnect_app_sessions, list_app_sessions
from schemas.account import (
    MAX_PROFILE_PHOTO_BYTES, AccountDetails, AccountUpdate, AppDisconnect, AppSummary,
    PasswordChange, ProfilePhotoData, ProfilePhotoStatus, SessionsEnded,
)
from schemas.responses import MessageResponse
from schemas.user import UserSchema


router = APIRouter(tags=["vault-account"])


@router.get(
    "/photo", status_code=200, response_model=ProfilePhotoData, response_class=Response,
    responses={200: {"content": {
        "image/png": {"schema": {"type": "string", "format": "binary"}},
        "image/jpeg": {"schema": {"type": "string", "format": "binary"}},
        "image/webp": {"schema": {"type": "string", "format": "binary"}},
    }}},
)
async def read_profile_photo_route(
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    photo = await read_profile_photo(session, current_user.id)
    return Response(
        content=photo.content, media_type=photo.content_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.put("/photo", status_code=200, response_model=ProfilePhotoStatus)
async def save_profile_photo_route(
    photo: UploadFile = File(...),
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
) -> ProfilePhotoStatus:
    try:
        data = await photo.read(MAX_PROFILE_PHOTO_BYTES + 1)
        validated = ProfilePhotoData(content=data, content_type=photo.content_type or "")
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail="Use a PNG, JPEG, or WebP image up to 2 MB") from exc
    finally:
        await photo.close()
    await save_profile_photo(session, current_user.id, validated)
    return ProfilePhotoStatus(has_photo=True)


@router.delete("/photo", status_code=200, response_model=ProfilePhotoStatus)
async def delete_profile_photo_route(
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
) -> ProfilePhotoStatus:
    await delete_profile_photo(session, current_user.id)
    return ProfilePhotoStatus(has_photo=False)


@router.get("/apps", response_model=list[AppSummary])
async def list_apps_route(
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
) -> list[AppSummary]:
    return await list_app_sessions(session, current_user.id)


@router.post("/apps/disconnect", response_model=SessionsEnded)
async def disconnect_app_route(
    request: AppDisconnect,
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
    cache: CacheHelper = Depends(get_cache_helper),
) -> SessionsEnded:
    count = await disconnect_app_sessions(session, current_user.id, request.origin, cache)
    return SessionsEnded(sessions_ended=count)


@router.get("", response_model=AccountDetails)
async def read_account_route(
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
) -> AccountDetails:
    return await read_account(session, current_user)


@router.patch("", response_model=AccountDetails)
async def update_account_route(
    changes: AccountUpdate,
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
    cache: CacheHelper = Depends(get_cache_helper),
) -> AccountDetails:
    result = await update_account(session, current_user, changes)
    if result.email != current_user.email:
        await invalidate_user_profile(current_user.id, cache)
    return result


@router.post("/password", response_model=MessageResponse)
async def change_password_route(
    change: PasswordChange,
    current_user: UserSchema = Depends(get_current_vault_user),
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    await change_account_password(session, current_user, change)
    return MessageResponse(message="Password updated")
