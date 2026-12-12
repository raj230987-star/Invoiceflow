# InvoiceFlow

Simple invoicing for freelancers: manage clients, create invoices with line items, track their status
(draft, sent, paid, overdue), export them as PDF or email them, and see revenue on a dashboard.

## Tech stack

| Layer | Technology |
|-------|------------|
| Backend | FastAPI (Python 3.11+), SQLAlchemy 2, Alembic, Pydantic v2 |
| Auth | Email/password, JWT access + refresh tokens (PyJWT, bcrypt) |
| Database | PostgreSQL |
| Frontend | React + TypeScript + Vite, React Router, TanStack Query, Axios |
| UI | Tailwind CSS v4, Framer Motion, Recharts |
| PDF / Email | reportlab / SMTP (emails are logged to the console when `SMTP_HOST` is empty) |
| Tooling | ruff, mypy, pytest, ESLint, Vitest, Docker Compose, GitHub Actions |

All API routes live under `/api/v1`; `GET /health` is at the root.

## Prerequisites

- Python 3.11+ (`py --version`)
- Node.js 20.19+ (`node --version`)
- PostgreSQL 15+ installed locally, with its `bin` folder on PATH so `psql` works
  (typically `C:\Program Files\PostgreSQL\<version>\bin`).
  No local install? See [Docker alternative](#docker-alternative).

## Run on Windows (PowerShell)

Run from the repository root unless stated otherwise.

1. **Create the databases** (`invoiceflow` and `invoiceflow_test`):

   ```powershell
   .\scripts\setup-db.ps1                    # defaults: -User postgres -Host localhost
   ```

   > If PowerShell refuses to run scripts, allow local scripts once for your user:
   > `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

2. **Configure the backend** — copy the example and set your postgres password and a `SECRET_KEY`:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   notepad backend\.env
   ```

   Generate a secret with `py -c "import secrets; print(secrets.token_urlsafe(64))"`.

3. **Install the backend and apply migrations:**

   ```powershell
   cd backend
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   alembic upgrade head
   ```

4. **Start the API** (leave this terminal running):

   ```powershell
   uvicorn app.main:app --reload
   ```

5. **Make yourself an admin** (optional). Register an account in the UI first, then in another
   terminal with the venv active:

   ```powershell
   cd backend
   .\.venv\Scripts\Activate.ps1
   python -m app.scripts.create_admin you@example.com
   ```

6. **Start the frontend** in a new terminal:

   ```powershell
   cd frontend
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

7. **Open the app:**
   - Frontend: http://localhost:5173
   - API docs (Swagger): http://localhost:8000/docs
   - Health check: http://localhost:8000/health

VS Code users: the workspace recommends extensions, and `.vscode/launch.json` has
"Backend: FastAPI" and "Frontend: Chrome" debug configurations.

## Running tests and checks

Backend (uses `TEST_DATABASE_URL` / `invoiceflow_test`):

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
ruff check .
mypy app --ignore-missing-imports
pytest --cov=app --cov-fail-under=80
```

Frontend:

```powershell
cd frontend
npm run lint
npm run type-check
npm run test
npm run build
```

The same checks run in GitHub Actions (`.github/workflows/ci.yml`) on every push and pull request to `main`.

## Docker alternative

Docker is optional. Two ways to use it:

**Only PostgreSQL in Docker** (instead of a local install) — creates `invoiceflow` and
`invoiceflow_test` on `localhost:5432` with user `postgres` / password `postgres`:

```powershell
docker compose -f docker-compose.dev.yml up -d
```

Then use `postgres:postgres@localhost:5432` in `backend\.env` and continue from step 3 above.

**The full stack in Docker** (database, backend, frontend):

```powershell
docker compose up --build
```

- Frontend: http://localhost:5173 · API: http://localhost:8000/docs
- The backend runs `alembic upgrade head` on start.
- Create a root `.env` with at least `SECRET_KEY=<32+ random bytes>` (compose refuses to start without it); optionally override `DB_PASSWORD`, `SMTP_*` etc.
- Create an admin: `docker compose exec backend python -m app.scripts.create_admin you@example.com`

## Project structure

```
.
├── backend/
│   ├── app/                 # FastAPI app: main.py, config, models, schemas, routers, services, auth, scripts
│   ├── alembic/             # database migrations
│   ├── tests/               # pytest suite
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/                 # components, pages, hooks, services, context, types, lib
│   ├── .env.example
│   ├── Dockerfile
│   └── nginx.conf
├── docker/postgres-init/    # creates invoiceflow_test in Docker Postgres
├── scripts/setup-db.ps1     # creates the local databases
├── docker-compose.yml       # full stack
├── docker-compose.dev.yml   # PostgreSQL only
├── docker-compose.prod.yml  # production stack (API :8100, frontend :5180)
├── .github/workflows/ci.yml
└── CLAUDE.md
```
