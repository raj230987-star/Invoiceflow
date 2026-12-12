"""Database engine, session factory and declarative base for InvoiceFlow."""

from collections.abc import Generator

from sqlalchemy import MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# Deterministic names for constraints/indexes that are not named explicitly.
# Explicitly named constraints keep their names (none of these templates use
# %(constraint_name)s), so Alembic migrations and models stay in sync.
NAMING_CONVENTION: dict[str, str] = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Declarative base class shared by all ORM models."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def normalize_database_url(url: str) -> str:
    """
    Pin bare PostgreSQL URLs to the psycopg (v3) driver.

    The project installs ``psycopg[binary]``. Pinning the driver explicitly keeps
    ``postgresql://`` / ``postgres://`` URLs working regardless of SQLAlchemy's
    default dialect driver. URLs that already name a driver are unchanged.

    Args:
        url: Database URL from settings

    Returns:
        URL that names the psycopg driver when no driver was given
    """
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


engine = create_engine(normalize_database_url(settings.DATABASE_URL), pool_pre_ping=True)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """
    FastAPI dependency that yields a database session.

    The session is always closed when the request finishes.

    Yields:
        An open SQLAlchemy Session
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
