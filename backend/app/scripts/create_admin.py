"""Promote an existing user to admin.

Usage (from ``backend/``)::

    python -m app.scripts.create_admin <email>
"""

import argparse
import logging
import sys

from sqlalchemy import select

from app.database import SessionLocal
from app.models import User

logger = logging.getLogger("create_admin")


def promote_to_admin(email: str) -> bool:
    """
    Set ``is_admin=True`` on the user with ``email``.

    Args:
        email: Email of an existing user (case-insensitive)

    Returns:
        True if the user was found (and is now an admin), False otherwise
    """
    normalized = email.strip().lower()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == normalized))
        if user is None:
            return False
        if not user.is_admin:
            user.is_admin = True
            db.commit()
        return True


def main(argv: list[str] | None = None) -> int:
    """
    CLI entry point.

    Args:
        argv: Command-line arguments (defaults to ``sys.argv[1:]``)

    Returns:
        Process exit code: 0 on success, 1 if the user does not exist
    """
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    parser = argparse.ArgumentParser(description="Grant admin rights to an existing user.")
    parser.add_argument("email", help="Email of the user to promote")
    args = parser.parse_args(argv)

    if not promote_to_admin(args.email):
        logger.error(
            "No user with email %r. Register the account first, then run this again.",
            args.email,
        )
        return 1
    logger.info("User %s is now an admin.", args.email.strip().lower())
    return 0


if __name__ == "__main__":
    sys.exit(main())
