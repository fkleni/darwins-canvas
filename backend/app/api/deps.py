"""What every request needs: the session, the database, the service and the guards."""

import re
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.db.repository import Repository
from app.service import GameService

SESSION_PATTERN = re.compile(r"[A-Za-z0-9_-]{8,64}")


def get_session_id(x_session_id: Annotated[str | None, Header()] = None) -> str:
    if x_session_id is None or not SESSION_PATTERN.fullmatch(x_session_id):
        raise ApiError(
            400, "invalid_session", "Send an X-Session-Id header of 8-64 letters, digits, - or _."
        )
    return x_session_id


def get_db(request: Request) -> Iterator[Session]:
    """One database session per request: committed on success, rolled back on any error."""
    with request.app.state.session_factory() as session:
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise


def get_service(request: Request, db: Annotated[Session, Depends(get_db)]) -> GameService:
    state = request.app.state
    return GameService(Repository(db), state.catalog, state.provider)


def guard_expensive_call(
    request: Request, session_id: Annotated[str, Depends(get_session_id)]
) -> None:
    """Every evolution calls the language model: limit each player, then the whole day."""
    state = request.app.state
    wait = state.limiter.acquire(session_id)
    if wait is not None:
        raise ApiError(429, "rate_limited", "Too many evolutions too fast. Slow down a little.", wait)
    wait = state.budget.acquire()
    if wait is not None:
        raise ApiError(
            429,
            "daily_budget_exhausted",
            "Today's evolution budget is used up. Come back tomorrow.",
            wait,
        )