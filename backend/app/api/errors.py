"""One error format for the whole API: {"code": ..., "message": ...}."""

import math

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.ai.provider import LLMError
from app.db.repository import NotFoundError
from app.service import (
    InvalidEventError,
    StoryNotPendingError,
    StoryPendingError,
    UnknownSpeciesError,
)
from app.sim.evolve import ExtinctLineageError

NARRATION_RETRY_SECONDS = 30
NARRATION_MESSAGE = "The story teller is unavailable right now. Try again shortly."


class ApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str, retry_after: float | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.retry_after = retry_after


def _respond(status: int, code: str, message: str, retry_after: float | None = None) -> JSONResponse:
    headers = {"Retry-After": str(max(1, math.ceil(retry_after)))} if retry_after else None
    return JSONResponse({"code": code, "message": message}, status_code=status, headers=headers)


def _handler(status: int, code: str):
    async def handle(request, error):
        if isinstance(error, LLMError):  # never leak the provider's own error text
            return _respond(status, code, NARRATION_MESSAGE, NARRATION_RETRY_SECONDS)
        return _respond(status, code, str(error))

    return handle


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(request, error: ApiError):
        return _respond(error.status_code, error.code, error.message, error.retry_after)

    for exception_type, status, code in (
        (NotFoundError, 404, "not_found"),
        (ExtinctLineageError, 409, "extinct"),
        (StoryPendingError, 409, "story_pending"),
        (StoryNotPendingError, 409, "story_not_pending"),
        (InvalidEventError, 422, "invalid_event"),
        (UnknownSpeciesError, 422, "unknown_species"),
        (LLMError, 503, "narration_unavailable"),
    ):
        app.add_exception_handler(exception_type, _handler(status, code))