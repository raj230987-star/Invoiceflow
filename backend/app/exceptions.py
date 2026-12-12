"""Application exception hierarchy, rendered as ``{"detail": ..., "code": ...}``."""


class AppException(Exception):
    """Base class for errors that map to an HTTP response."""

    def __init__(self, message: str, code: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class NotFoundError(AppException):
    """Resource does not exist (or belongs to another user)."""

    def __init__(self, resource: str) -> None:
        super().__init__(f"{resource} not found", "NOT_FOUND", 404)


class ConflictError(AppException):
    """Request conflicts with the current state of the resource."""

    def __init__(self, message: str) -> None:
        super().__init__(message, "CONFLICT", 409)


class ForbiddenError(AppException):
    """Authenticated user lacks permission."""

    def __init__(self, message: str = "Not enough permissions") -> None:
        super().__init__(message, "FORBIDDEN", 403)


class BadRequestError(AppException):
    """Request is invalid for a reason not covered by schema validation."""

    def __init__(self, message: str) -> None:
        super().__init__(message, "BAD_REQUEST", 400)


class UnauthorizedError(AppException):
    """Missing, invalid or expired credentials."""

    def __init__(self, message: str = "Could not validate credentials") -> None:
        super().__init__(message, "UNAUTHORIZED", 401)
