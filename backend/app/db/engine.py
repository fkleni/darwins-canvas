"""Creating the database engine and its sessions."""

import os
from pathlib import Path

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.models import Base

DEFAULT_URL = "sqlite:///data/darwins_canvas.db"
SQLITE_PREFIX = "sqlite:///"


def make_engine(url: str | None = None) -> Engine:
    """An engine for DATABASE_URL (or the default SQLite file). `sqlite://` means in memory."""
    url = url or os.environ.get("DATABASE_URL", DEFAULT_URL)
    options: dict = {}
    if url == "sqlite://":
        # One shared connection: otherwise every connection would see its own empty database.
        options = {"connect_args": {"check_same_thread": False}, "poolclass": StaticPool}
    elif url.startswith(SQLITE_PREFIX):
        Path(url.removeprefix(SQLITE_PREFIX)).parent.mkdir(parents=True, exist_ok=True)
        options = {"connect_args": {"check_same_thread": False}}
    engine = create_engine(url, **options)
    if engine.dialect.name == "sqlite":

        @event.listens_for(engine, "connect")
        def _enforce_foreign_keys(dbapi_connection, _record):
            dbapi_connection.execute("PRAGMA foreign_keys=ON")

    return engine


def create_tables(engine: Engine) -> None:
    """Create any missing tables. Existing tables are left as they are."""
    Base.metadata.create_all(engine)


def make_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(engine, expire_on_commit=False)