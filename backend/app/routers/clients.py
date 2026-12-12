"""Clients API (PRP Module 2). Mounted under ``/api/v1`` by ``app.main``."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import User
from app.schemas.client import (
    ClientCreate,
    ClientDetailResponse,
    ClientResponse,
    ClientUpdate,
)
from app.schemas.common import Page, PaginationParams, pagination_params
from app.services import client_service

router = APIRouter(prefix="/clients", tags=["clients"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get("", response_model=Page[ClientResponse])
def list_clients(
    db: DbSession,
    current_user: CurrentUser,
    pagination: Annotated[PaginationParams, Depends(pagination_params)],
    search: Annotated[str | None, Query(max_length=255)] = None,
) -> Page[ClientResponse]:
    """List the current user's clients (search on name, email and company)."""
    return client_service.list_clients(db, current_user.id, pagination, search)


@router.post("", response_model=ClientResponse, status_code=status.HTTP_201_CREATED)
def create_client(data: ClientCreate, db: DbSession, current_user: CurrentUser) -> ClientResponse:
    """Create a client for the current user."""
    client = client_service.create_client(db, current_user.id, data)
    return ClientResponse.model_validate(client)


@router.get("/{client_id}", response_model=ClientDetailResponse)
def get_client(client_id: int, db: DbSession, current_user: CurrentUser) -> ClientDetailResponse:
    """Get one client with its invoice summary; 404 if not owned."""
    return client_service.get_client_detail(db, current_user.id, client_id)


@router.put("/{client_id}", response_model=ClientResponse)
def update_client(
    client_id: int, data: ClientUpdate, db: DbSession, current_user: CurrentUser
) -> ClientResponse:
    """Update a client; 404 if not owned."""
    client = client_service.update_client(db, current_user.id, client_id, data)
    return ClientResponse.model_validate(client)


@router.delete("/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_client(client_id: int, db: DbSession, current_user: CurrentUser) -> Response:
    """Delete a client; 409 if it has non-draft invoices, 404 if not owned."""
    client_service.delete_client(db, current_user.id, client_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
