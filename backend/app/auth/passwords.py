"""Password hashing with bcrypt (used directly, no passlib).

bcrypt only accepts passwords up to 72 bytes; request schemas must reject longer
passwords. ``hash_password`` raises ``ValueError`` for such input on bcrypt>=5.
"""

import bcrypt


def hash_password(password: str) -> str:
    """Return a bcrypt hash (utf-8 string) of ``password``."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    """Return True if ``password`` matches ``hashed_password``; never raises."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        return False
