"""Invoice endpoints (PRP Module 3), mounted under ``/api/v1``."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import InvoiceStatus, User
from app.schemas.common import Page, PaginationParams, pagination_params
from app.schemas.invoice import (
    InvoiceCreate,
    InvoiceListItem,
    InvoiceResponse,
    InvoiceUpdate,
    StatusUpdate,
)
from app.services import invoice_service
from app.services.pdf_service import render_invoice_pdf

router = APIRouter(prefix="/invoices", tags=["invoices"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get("", response_model=Page[InvoiceListItem])
def list_invoices(
    db: DbSession,
    user: CurrentUser,
    pagination: Annotated[PaginationParams, Depends(pagination_params)],
    status_filter: Annotated[InvoiceStatus | None, Query(alias="status")] = None,
    client_id: Annotated[int | None, Query(gt=0)] = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> Page[InvoiceListItem]:
    """List the current user's invoices (filters on status, client and issue date)."""
    invoices, total = invoice_service.list_invoices(
        db,
        user.id,
        status=status_filter,
        client_id=client_id,
        date_from=date_from,
        date_to=date_to,
        offset=pagination.offset,
        limit=pagination.limit,
    )
    return Page[InvoiceListItem](
        items=[InvoiceListItem.model_validate(invoice) for invoice in invoices],
        total=total,
        page=pagination.page,
        page_size=pagination.page_size,
    )


@router.post("", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED)
def create_invoice(data: InvoiceCreate, db: DbSession, user: CurrentUser) -> InvoiceResponse:
    """Create a draft invoice; numbering, defaults and totals are set by the server."""
    invoice = invoice_service.create_invoice(db, user.id, data)
    return InvoiceResponse.model_validate(invoice)


@router.get("/{invoice_id}", response_model=InvoiceResponse)
def get_invoice(invoice_id: int, db: DbSession, user: CurrentUser) -> InvoiceResponse:
    """Get one invoice with its client and items."""
    return InvoiceResponse.model_validate(invoice_service.get_invoice(db, user.id, invoice_id))


@router.put("/{invoice_id}", response_model=InvoiceResponse)
def update_invoice(
    invoice_id: int, data: InvoiceUpdate, db: DbSession, user: CurrentUser
) -> InvoiceResponse:
    """Update a draft invoice (items, if given, replace the existing ones). 409 if not draft."""
    invoice = invoice_service.update_invoice(db, user.id, invoice_id, data)
    return InvoiceResponse.model_validate(invoice)


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_invoice(invoice_id: int, db: DbSession, user: CurrentUser) -> Response:
    """Delete a draft invoice. 409 if not draft."""
    invoice_service.delete_invoice(db, user.id, invoice_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{invoice_id}/status", response_model=InvoiceResponse)
def change_invoice_status(
    invoice_id: int, data: StatusUpdate, db: DbSession, user: CurrentUser
) -> InvoiceResponse:
    """Change the status (draft->sent, sent->paid, sent->overdue, overdue->paid); 409 otherwise."""
    invoice = invoice_service.change_status(db, user.id, invoice_id, data.status)
    return InvoiceResponse.model_validate(invoice)


@router.get(
    "/{invoice_id}/pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "Invoice PDF"}},
)
def download_invoice_pdf(invoice_id: int, db: DbSession, user: CurrentUser) -> Response:
    """Download the invoice as a PDF attachment."""
    invoice = invoice_service.get_invoice(db, user.id, invoice_id)
    pdf_bytes = render_invoice_pdf(invoice, user)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{invoice.invoice_number}.pdf"'},
    )


@router.post("/{invoice_id}/send", response_model=InvoiceResponse)
def send_invoice(invoice_id: int, db: DbSession, user: CurrentUser) -> InvoiceResponse:
    """Email the invoice PDF to the client; a draft becomes sent."""
    invoice = invoice_service.send_invoice(db, user, invoice_id)
    return InvoiceResponse.model_validate(invoice)
