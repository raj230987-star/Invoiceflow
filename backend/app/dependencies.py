"""Shared FastAPI dependencies: DB session, current user and admin guard."""

from typing import Annotated

from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.auth.jwt import ACCESS_TOKEN_TYPE, decode_token
from app.database import get_db
from app.exceptions import ForbiddenError, UnauthorizedError
from app.models import User

__all__ = ["oauth2_scheme", "get_db", "get_current_user", "require_admin"]

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Resolve the active user from a Bearer access token; 401 otherwise."""
    payload = decode_token(token, ACCESS_TOKEN_TYPE)
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise UnauthorizedError("User not found or inactive")
    return user


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Return the current user if they are an admin; 403 otherwise."""
    if not user.is_admin:
        raise ForbiddenError("Admin privileges required")
    return user
