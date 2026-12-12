"""Authentication endpoints: register, login, refresh, logout and profile."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import User
from app.rate_limit import limiter
from app.schemas.auth import (
    ProfileUpdate,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    UserResponse,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
def register(request: Request, data: RegisterRequest, db: DbSession) -> User:
    """Create a new account (409 if the email is already registered)."""
    return auth_service.register(db, data)


@router.post("/login", response_model=TokenPair)
@limiter.limit("10/minute")
def login(
    request: Request,
    form: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: DbSession,
) -> TokenPair:
    """Exchange email (``username``) and password for an access/refresh token pair."""
    user = auth_service.authenticate(db, form.username, form.password)
    return auth_service.issue_tokens(db, user)


@router.post("/refresh", response_model=TokenPair)
@limiter.limit("30/minute")
def refresh(request: Request, data: RefreshRequest, db: DbSession) -> TokenPair:
    """Rotate a refresh token: the old one is revoked and a new pair is returned."""
    return auth_service.refresh(db, data.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(data: RefreshRequest, db: DbSession) -> Response:
    """Revoke a refresh token (idempotent)."""
    auth_service.logout(db, data.refresh_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserResponse)
def read_me(current_user: CurrentUser) -> User:
    """Return the current user's profile."""
    return current_user


@router.put("/me", response_model=UserResponse)
def update_me(data: ProfileUpdate, current_user: CurrentUser, db: DbSession) -> User:
    """Update the current user's profile and business defaults."""
    return auth_service.update_profile(db, current_user, data)
