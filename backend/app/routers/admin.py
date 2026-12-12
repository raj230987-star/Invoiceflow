"""Admin panel endpoints (PRP Module 5). Every route requires an admin (403 otherwise)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_admin
from app.models import User
from app.schemas.admin import AdminStats, AdminUserResponse, AdminUserUpdate
from app.schemas.common import Page, PaginationParams, pagination_params
from app.services import admin_service

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=Page[AdminUserResponse])
def list_users(
    _admin: Annotated[User, Depends(require_admin)],
    db: Annotated[Session, Depends(get_db)],
    params: Annotated[PaginationParams, Depends(pagination_params)],
    search: Annotated[str | None, Query(max_length=255)] = None,
) -> Page[AdminUserResponse]:
    """List all users with invoice and client counts (`?search=&page=&page_size=`)."""
    return admin_service.list_users(db, params, search)


@router.put("/users/{user_id}", response_model=AdminUserResponse)
def update_user(
    user_id: int,
    data: AdminUserUpdate,
    admin: Annotated[User, Depends(require_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> AdminUserResponse:
    """Activate or deactivate a user. An admin cannot deactivate themselves (400)."""
    return admin_service.update_user(db, admin, user_id, data)


@router.get("/stats", response_model=AdminStats)
def get_stats(
    _admin: Annotated[User, Depends(require_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> AdminStats:
    """Platform-wide statistics: user counts, invoice count and total invoiced."""
    return admin_service.get_stats(db)
