"""Dashboard & analytics routes (PRP Module 4), mounted under /api/v1."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import User
from app.schemas.dashboard import DashboardStats, RecentInvoice, RevenuePoint, StatusBreakdown
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get("/stats", response_model=DashboardStats)
def get_stats(db: DbSession, user: CurrentUser) -> DashboardStats:
    """Headline totals: invoiced, paid, outstanding, overdue and client count."""
    return dashboard_service.get_stats(db, user)


@router.get("/revenue", response_model=list[RevenuePoint])
def get_revenue(db: DbSession, user: CurrentUser) -> list[RevenuePoint]:
    """Paid revenue per month for the last 12 months, zero-filled, oldest first."""
    return dashboard_service.get_revenue(db, user.id)


@router.get("/recent", response_model=list[RecentInvoice])
def get_recent(db: DbSession, user: CurrentUser) -> list[RecentInvoice]:
    """The 5 most recently created invoices."""
    return dashboard_service.get_recent(db, user.id)


@router.get("/status-breakdown", response_model=list[StatusBreakdown])
def get_status_breakdown(db: DbSession, user: CurrentUser) -> list[StatusBreakdown]:
    """Invoice count and total per status (all four statuses, zero-filled)."""
    return dashboard_service.get_status_breakdown(db, user.id)
