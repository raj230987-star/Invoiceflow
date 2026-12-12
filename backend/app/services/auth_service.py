"""Authentication business logic: registration, login, token rotation, profile."""

import logging
from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.jwt import (
    REFRESH_TOKEN_TYPE,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_token_jti,
)
from app.auth.passwords import hash_password, verify_password
from app.exceptions import ConflictError, UnauthorizedError
from app.models import RefreshToken, User
from app.schemas.auth import ProfileUpdate, RegisterRequest, TokenPair

logger = logging.getLogger(__name__)

# Verified against when the email is unknown, so response time does not reveal
# whether an account exists.
_DUMMY_HASH = hash_password("invoiceflow-timing-equalizer")


def get_user_by_email(db: Session, email: str) -> User | None:
    """
    Look up a user by email (case-insensitive).

    Args:
        db: Database session
        email: Email address in any case

    Returns:
        The matching User, or None
    """
    return db.scalar(select(User).where(User.email == email.strip().lower()))


def register(db: Session, data: RegisterRequest) -> User:
    """
    Create a new user account.

    Args:
        db: Database session
        data: Validated registration payload

    Returns:
        The newly created User

    Raises:
        ConflictError: If the email is already registered
    """
    email = data.email.strip().lower()
    if get_user_by_email(db, email) is not None:
        raise ConflictError("Email already registered")

    user = User(
        email=email,
        hashed_password=hash_password(data.password),
        full_name=data.full_name,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:  # concurrent registration with the same email
        db.rollback()
        raise ConflictError("Email already registered") from exc
    db.refresh(user)
    logger.info("Registered user id=%s", user.id)
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    """
    Verify credentials for an active user.

    Args:
        db: Database session
        email: Login email
        password: Plain-text password

    Returns:
        The authenticated User

    Raises:
        UnauthorizedError: If the credentials are wrong or the account is inactive
    """
    user = get_user_by_email(db, email)
    if user is None:
        verify_password(password, _DUMMY_HASH)
        raise UnauthorizedError("Incorrect email or password")
    if not verify_password(password, user.hashed_password):
        raise UnauthorizedError("Incorrect email or password")
    if not user.is_active:
        raise UnauthorizedError("Account is inactive")
    return user


def issue_tokens(db: Session, user: User) -> TokenPair:
    """
    Create an access/refresh token pair and persist the hashed refresh token.

    Args:
        db: Database session
        user: Token owner

    Returns:
        The new TokenPair
    """
    access_token = create_access_token(user.id)
    refresh_token, jti, expires_at = create_refresh_token(user.id)
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token_jti(jti),
            expires_at=expires_at,
        )
    )
    db.commit()
    return TokenPair(access_token=access_token, refresh_token=refresh_token)


def _find_active_refresh_row(db: Session, user_id: int, jti: str) -> RefreshToken | None:
    """Return the non-revoked, unexpired stored token for ``jti`` (row-locked)."""
    return db.scalar(
        select(RefreshToken)
        .where(
            RefreshToken.token_hash == hash_token_jti(jti),
            RefreshToken.user_id == user_id,
            RefreshToken.revoked.is_(False),
            RefreshToken.expires_at > datetime.now(UTC),
        )
        .with_for_update()
    )


def _handle_refresh_reuse(db: Session, user_id: int, jti: str) -> None:
    """
    Detect reuse of an already-rotated refresh token and contain it.

    A validly signed refresh token whose stored row is revoked means the token was
    used twice: either the user and an attacker both hold it, or it was stolen.
    All of that user's active refresh tokens are revoked so every session must log
    in again. The change is committed here because the caller raises afterwards.

    Args:
        db: Database session
        user_id: Owner of the presented token
        jti: Token id from the presented refresh token
    """
    reused = db.scalar(
        select(RefreshToken.id).where(
            RefreshToken.token_hash == hash_token_jti(jti),
            RefreshToken.user_id == user_id,
            RefreshToken.revoked.is_(True),
        )
    )
    if reused is None:
        return
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False))
        .values(revoked=True)
    )
    db.commit()
    logger.warning("Refresh token reuse detected for user %s; revoked all sessions", user_id)


def refresh(db: Session, refresh_token: str) -> TokenPair:
    """
    Rotate a refresh token: revoke the presented one and issue a new pair.

    Args:
        db: Database session
        refresh_token: Refresh JWT presented by the client

    Returns:
        A new TokenPair

    Raises:
        UnauthorizedError: If the token is invalid, expired, revoked or the user is inactive
    """
    payload = decode_token(refresh_token, REFRESH_TOKEN_TYPE)
    user_id = int(payload["sub"])
    jti = str(payload["jti"])
    row = _find_active_refresh_row(db, user_id, jti)
    if row is None:
        _handle_refresh_reuse(db, user_id, jti)
        raise UnauthorizedError("Invalid or revoked refresh token")

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("User not found or inactive")

    row.revoked = True
    db.flush()
    return issue_tokens(db, user)


def logout(db: Session, refresh_token: str) -> None:
    """
    Revoke a refresh token. Idempotent: invalid or already-revoked tokens are ignored.

    Args:
        db: Database session
        refresh_token: Refresh JWT to revoke
    """
    try:
        payload = decode_token(refresh_token, REFRESH_TOKEN_TYPE)
    except UnauthorizedError:
        return
    row = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token_jti(str(payload["jti"])))
    )
    if row is not None and not row.revoked:
        row.revoked = True
        db.commit()


def update_profile(db: Session, user: User, data: ProfileUpdate) -> User:
    """
    Apply a partial profile update to ``user``.

    Args:
        db: Database session
        user: The current user
        data: Fields to change (only those explicitly sent are applied)

    Returns:
        The updated User
    """
    changes = data.model_dump(exclude_unset=True)
    # Non-nullable columns cannot be cleared with an explicit null.
    for field in ("full_name", "default_currency", "default_tax_rate", "payment_terms_days"):
        if field in changes and changes[field] is None:
            del changes[field]
    for field, value in changes.items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user
