"""FastAPI application entry point."""

import importlib
import logging

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy.exc import DataError, IntegrityError

from app.config import settings
from app.exceptions import AppException
from app.rate_limit import limiter

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)

API_PREFIX = "/api/v1"
ROUTER_MODULES = ("auth", "clients", "invoices", "dashboard", "admin")

app = FastAPI(title=settings.APP_NAME, version="1.0.0")

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppException)
def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
    """Render application errors as ``{"detail": message, "code": code}``."""
    headers = {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.message, "code": exc.code},
        headers=headers,
    )


@app.exception_handler(RequestValidationError)
def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Keep FastAPI's per-field error list but add the common ``code`` field."""
    return JSONResponse(
        status_code=422,
        content={"detail": jsonable_encoder(exc.errors()), "code": "VALIDATION_ERROR"},
    )


@app.exception_handler(IntegrityError)
def integrity_error_handler(request: Request, exc: IntegrityError) -> JSONResponse:
    """Constraint violations that slipped past service checks become 409, not 500."""
    logger.warning("Integrity error on %s %s: %s", request.method, request.url.path, exc.orig)
    return JSONResponse(
        status_code=409,
        content={"detail": "The request conflicts with existing data", "code": "CONFLICT"},
    )


@app.exception_handler(DataError)
def data_error_handler(request: Request, exc: DataError) -> JSONResponse:
    """Out-of-range or malformed values rejected by the database become 422, not 500."""
    logger.warning("Data error on %s %s: %s", request.method, request.url.path, exc.orig)
    return JSONResponse(
        status_code=422,
        content={"detail": "A value is out of the allowed range", "code": "VALIDATION_ERROR"},
    )


def include_routers(application: FastAPI) -> None:
    """Mount each ``app.routers.<name>.router`` under ``/api/v1``.

    Router modules that do not exist yet are skipped with a warning. Any other
    import error (e.g. a broken import inside an existing router) is re-raised.
    """
    for name in ROUTER_MODULES:
        module_path = f"app.routers.{name}"
        try:
            module = importlib.import_module(module_path)
        except ModuleNotFoundError as exc:
            if exc.name != module_path:
                raise
            logger.warning("Router module %s not found; skipping", module_path)
            continue
        application.include_router(module.router, prefix=API_PREFIX)


include_routers(app)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    """Liveness probe."""
    return {"status": "healthy"}
