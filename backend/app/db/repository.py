"""Saving and loading lineages and creatures. Knows nothing about HTTP."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ai.lineage import Chronicle
from app.ai.schemas import Narration
from app.db.models import CreatureRow, LineageRow
from app.db.records import CreatureRecord, LineageRecord
from app.sim.events import Event
from app.sim.models import Creature


class NotFoundError(Exception):
    """The lineage or creature does not exist, or belongs to another session."""


def _new_id() -> str:
    return uuid.uuid4().hex


def _dump(model) -> dict | None:
    return None if model is None else model.model_dump(mode="json")


def _to_record(row: CreatureRow) -> CreatureRecord:
    return CreatureRecord(
        id=row.id,
        lineage_id=row.lineage_id,
        parent_id=row.parent_id,
        creature=Creature.model_validate(row.creature_json),
        chronicle=Chronicle.model_validate(row.chronicle_json),
        narration=None if row.narration_json is None else Narration.model_validate(row.narration_json),
        event=None if row.event_json is None else Event.model_validate(row.event_json),
        form_key=row.form_key,
        story_pending=row.story_pending,
    )


def _to_lineage(row: LineageRow) -> LineageRecord:
    return LineageRecord(id=row.id, session_id=row.session_id, species_id=row.species_id)


class Repository:
    """Every read and write is scoped to a session id: nobody sees another player's lineages."""

    def __init__(self, session: Session):
        self._session = session

    # --- writing ----------------------------------------------------

    def create_lineage(
        self,
        session_id: str,
        species_id: str,
        founder: Creature,
        chronicle: Chronicle,
        form_key: str,
    ) -> tuple[LineageRecord, CreatureRecord]:
        """Start a lineage with its founder as the root of the tree."""
        lineage = LineageRow(id=_new_id(), session_id=session_id, species_id=species_id)
        self._session.add(lineage)
        root = self._insert(lineage.id, None, founder, chronicle, None, None, form_key, False)
        return _to_lineage(lineage), root

    def add_child(
        self,
        session_id: str,
        parent_id: str,
        creature: Creature,
        chronicle: Chronicle,
        narration: Narration | None,
        event: Event,
        form_key: str,
        story_pending: bool = False,
    ) -> CreatureRecord:
        """Add a descendant under a parent. A creature without a story must be marked pending."""
        if story_pending != (narration is None):
            raise ValueError("story_pending must be true exactly when there is no narration")
        parent = self._owned_creature_row(session_id, parent_id)
        if parent is None:
            raise NotFoundError(f"creature {parent_id} not found")
        return self._insert(
            parent.lineage_id, parent.id, creature, chronicle, narration, event, form_key, story_pending
        )

    def complete_story(
        self,
        session_id: str,
        creature_id: str,
        creature: Creature,
        chronicle: Chronicle,
        narration: Narration,
    ) -> CreatureRecord:
        """Attach the real story to a creature that was saved with a pending one."""
        row = self._owned_creature_row(session_id, creature_id)
        if row is None:
            raise NotFoundError(f"creature {creature_id} not found")
        row.name = creature.name
        row.creature_json = _dump(creature)
        row.chronicle_json = _dump(chronicle)
        row.narration_json = _dump(narration)
        row.story_pending = False
        self._session.flush()
        return _to_record(row)

    # --- reading ----------------------------------------------------

    def get_lineage(self, lineage_id: str, session_id: str) -> LineageRecord | None:
        row = self._session.scalars(
            select(LineageRow).where(LineageRow.id == lineage_id, LineageRow.session_id == session_id)
        ).first()
        return None if row is None else _to_lineage(row)

    def list_lineages(self, session_id: str) -> list[LineageRecord]:
        """The session's lineages, newest first."""
        rows = self._session.scalars(
            select(LineageRow)
            .where(LineageRow.session_id == session_id)
            .order_by(LineageRow.created_at.desc(), LineageRow.id)
        )
        return [_to_lineage(row) for row in rows]

    def get_creature(self, creature_id: str, session_id: str) -> CreatureRecord | None:
        row = self._owned_creature_row(session_id, creature_id)
        return None if row is None else _to_record(row)

    def get_tree(self, lineage_id: str, session_id: str) -> list[CreatureRecord]:
        """Every creature of a lineage in creation order: parents always come before children."""
        if self.get_lineage(lineage_id, session_id) is None:
            raise NotFoundError(f"lineage {lineage_id} not found")
        rows = self._session.scalars(
            select(CreatureRow)
            .where(CreatureRow.lineage_id == lineage_id)
            .order_by(CreatureRow.position)
        )
        return [_to_record(row) for row in rows]

    # --- helpers ----------------------------------------------------

    def _owned_creature_row(self, session_id: str, creature_id: str) -> CreatureRow | None:
        return self._session.scalars(
            select(CreatureRow)
            .join(LineageRow, LineageRow.id == CreatureRow.lineage_id)
            .where(CreatureRow.id == creature_id, LineageRow.session_id == session_id)
        ).first()

    def _insert(
        self,
        lineage_id: str,
        parent_id: str | None,
        creature: Creature,
        chronicle: Chronicle,
        narration: Narration | None,
        event: Event | None,
        form_key: str,
        story_pending: bool,
    ) -> CreatureRecord:
        position = self._session.scalar(
            select(func.count()).select_from(CreatureRow).where(CreatureRow.lineage_id == lineage_id)
        )
        row = CreatureRow(
            id=_new_id(),
            lineage_id=lineage_id,
            parent_id=parent_id,
            position=position or 0,
            depth=creature.depth,
            name=creature.name,
            status=creature.status.value,
            score=creature.score,
            form_key=form_key,
            story_pending=story_pending,
            creature_json=_dump(creature),
            chronicle_json=_dump(chronicle),
            narration_json=_dump(narration),
            event_json=_dump(event),
        )
        self._session.add(row)
        self._session.flush()
        return _to_record(row)