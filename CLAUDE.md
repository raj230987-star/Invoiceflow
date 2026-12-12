# CLAUDE.md - InvoiceFlow Project Rules

> Project-specific rules for Claude Code. This file is read automatically.

---

## Project Overview

**Project Name:** InvoiceFlow
**Description:** Simple invoicing for freelancers: clients, invoices with line items, status tracking, PDF/email, dashboard.
**Tech Stack:**
- Backend: FastAPI + Python 3.11+ (dev machine: Python 3.13, Windows)
- Frontend: React + Vite + TypeScript
- Database: PostgreSQL (local install) + SQLAlchemy 2 + Alembic
- Auth: Email/password, JWT access + refresh (PyJWT, bcrypt). **No Google OAuth.**
- UI: Tailwind CSS v4 (`@tailwindcss/vite`) + Framer Motion + Recharts
- PDF: reportlab · Email: SMTP (logged to the console when `SMTP_HOST` is empty)

---

## Project Structure

```
invoiceflow/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── dependencies.py
│   │   ├── exceptions.py
│   │   ├── models/
│   │   │   ├── base.py
│   │   │   ├── user.py          # User, RefreshToken
│   │   │   ├── client.py
│   │   │   └── invoice.py       # Invoice, InvoiceItem, InvoiceStatus
│   │   ├── schemas/
│   │   ├── routers/             # auth, clients, invoices, dashboard, admin
│   │   ├── services/            # business logic, pdf_service, email_service
│   │   ├── auth/                # jwt.py, passwords.py, dependencies.py
│   │   └── scripts/create_admin.py
│   ├── alembic/
│   ├── tests/
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/ (ui/, layout/, forms/, charts/)
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── context/
│   │   ├── types/
│   │   └── lib/
│   ├── .env.example
│   └── package.json
└── docker/
```

---

## Code Standards

### Python (Backend)
```python
# ALWAYS use type hints
def get_invoice(db: Session, user_id: int, invoice_id: int) -> Invoice:
    pass

# ALWAYS add docstrings for public functions
def create_invoice(db: Session, user_id: int, data: InvoiceCreate) -> Invoice:
    """
    Create a new invoice and calculate its totals on the server.

    Args:
        db: Database session
        user_id: Owner of the invoice
        data: Invoice creation data, including line items

    Returns:
        Created Invoice object
    """
    pass
```
- Money uses `Decimal` / `Numeric(12, 2)`, never `float`.

### TypeScript (Frontend)
```typescript
// ALWAYS define interfaces for props and data
interface Invoice {
  id: number;
  invoice_number: string;
  status: 'draft' | 'sent' | 'paid' | 'overdue';
  total: string; // decimal string from the API
}

// NO any types allowed
const fetchInvoice = async (id: number): Promise<Invoice> => {
  // ...
};
```

---

## Forbidden Patterns

### Backend
- ❌ Never use `print()` - use the `logging` module
- ❌ Never store passwords in plain text - use `bcrypt`
- ❌ Never hardcode secrets - use environment variables
- ❌ Never use `SELECT *` or raw SQL strings - use the ORM
- ❌ Never skip input validation
- ❌ Never use `float` for money
- ❌ Never use `passlib`, `python-jose`, or Google OAuth code

### Frontend
- ❌ Never use the `any` type
- ❌ Never leave console.log in production
- ❌ Never skip error handling in async operations
- ❌ Never use inline styles - use Tailwind classes

---

## Module-Specific Rules

### Clients Module
- Every client belongs to a user (`user_id` FK); every query is filtered by `current_user.id`
- Deleting a client that has non-draft invoices returns 409

### Invoices Module
- Every invoice belongs to a user and a client of that same user
- Status is one of: `draft`, `sent`, `paid`, `overdue`
- Allowed status changes: draft→sent, sent→paid, sent→overdue, overdue→paid
- Only drafts can be edited or deleted
- The server recalculates subtotal, tax_amount and total from the items
- `invoice_number` is auto-generated (`INV-0001`…) and unique per user
- A sent invoice past its due_date is marked overdue when it is read

### Admin Module
- Requires `current_user.is_admin`; otherwise return 403

---

## API Conventions

- All endpoints prefixed with `/api/v1/` (including auth: `/api/v1/auth/login`)
- Use plural nouns for resources: `/invoices`, `/clients`
- Return appropriate HTTP status codes:
  - 200: Success
  - 201: Created
  - 400: Bad Request
  - 401: Unauthorized
  - 403: Forbidden
  - 404: Not Found (also used for another user's resources)
  - 409: Conflict
  - 422: Validation error

---

## Authentication

### JWT Configuration
- Access token expires: 30 minutes
- Refresh token expires: 7 days (stored hashed in `refresh_tokens`, revoked on logout)
- Algorithm: HS256
- Login takes OAuth2 password form data (`username` = email)

---

## Environment Variables

```env
# backend/.env
DATABASE_URL=postgresql://postgres:<password>@localhost:5432/invoiceflow
TEST_DATABASE_URL=postgresql://postgres:<password>@localhost:5432/invoiceflow_test
SECRET_KEY=change-me-to-a-long-random-string
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7
FRONTEND_URL=http://localhost:5173
ALLOWED_ORIGINS=http://localhost:5173

# Email (leave SMTP_HOST empty in dev to log emails instead of sending)
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=InvoiceFlow <no-reply@example.com>

# frontend/.env
VITE_API_URL=http://localhost:8000
```

---

## Development Commands (Windows PowerShell)

```powershell
# One-time: create the databases (psql from the PostgreSQL install)
psql -U postgres -c "CREATE DATABASE invoiceflow;"
psql -U postgres -c "CREATE DATABASE invoiceflow_test;"

# Backend
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload          # http://localhost:8000/docs

# Frontend (second terminal)
cd frontend
npm install
npm run dev                            # http://localhost:5173

# Tests
cd backend; pytest -v --cov=app
cd frontend; npm test

# Linting
cd backend; ruff check .
cd frontend; npm run lint; npm run type-check

# Docker (optional)
docker compose up -d
```

---

## Commit Message Format

```
feat([module]): add [feature]
fix([module]): fix [bug]
refactor([module]): refactor [component]
test([module]): add tests for [feature]
docs: update [documentation]
```
