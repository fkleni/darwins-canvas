"""The database tables."""

from datetime import UTC, datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def _now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class LineageRow(Base):
    __tablename__ = "lineages"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    session_id: Mapped[str] = mapped_column(String(64), index=True)
    species_id: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class CreatureRow(Base):
    __tablename__ = "creatures"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    lineage_id: Mapped[str] = mapped_column(ForeignKey("lineages.id"), index=True)
    parent_id: Mapped[str | None] = mapped_column(ForeignKey("creatures.id"), nullable=True)
    position: Mapped[int] = mapped_column(Integer)  # creation order inside the lineage
    # Queryable copies of facts that also live inside creature_json.
    depth: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(16))
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    form_key: Mapped[str] = mapped_column(String(80))
    story_pending: Mapped[bool] = mapped_column(Boolean, default=False)
    # The full objects, stored as JSON.
    creature_json: Mapped[dict] = mapped_column(JSON)
    chronicle_json: Mapped[dict] = mapped_column(JSON)
    narration_json: Mapped[dict | None] = mapped_column(JSON(none_as_null=True), nullable=True)
    event_json: Mapped[dict | None] = mapped_column(JSON(none_as_null=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)