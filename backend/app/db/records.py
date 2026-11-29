"""What the rest of the application sees: plain objects, never database rows."""

from pydantic import BaseModel, ConfigDict

from app.ai.lineage import Chronicle
from app.ai.schemas import Narration
from app.sim.events import Event
from app.sim.models import Creature


class LineageRecord(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    session_id: str
    species_id: str


class CreatureRecord(BaseModel):
    """One node of a lineage's tree, with everything needed to show or continue it."""

    model_config = ConfigDict(frozen=True)

    id: str
    lineage_id: str
    parent_id: str | None
    creature: Creature
    chronicle: Chronicle
    narration: Narration | None  # None for the founder and while the story is pending
    event: Event | None  # the event that created it; None for the founder
    form_key: str
    story_pending: bool