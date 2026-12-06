"""The JSON the API accepts and returns."""

from pydantic import BaseModel

from app.sim.species import DEFAULT_SPECIES_ID


class StartLineageRequest(BaseModel):
    species_id: str = DEFAULT_SPECIES_ID


class EvolveRequest(BaseModel):
    """Either a preset (event_id) or slider values, never both."""

    event_id: str | None = None
    values: dict[str, float] | None = None


class MutationView(BaseModel):
    trait: str
    old: str
    new: str
    adaptive: bool

class PhysiologyView(BaseModel):
    trait: str
    level: int  # 0 (very low) to 4 (very high)
    label: str

class CreatureView(BaseModel):
    id: str
    parent_id: str | None
    name: str
    depth: int
    status: str
    score: float | None
    form_key: str
    image_url: str
    traits: list[str]  # acquired in this step (the founder lists its starting traits)
    lineage_traits: list[str]  # everything the lineage remembers
    description: str | None
    story: str | None
    story_pending: bool
    event_label: str | None
    event_description: str | None
    world: dict[str, float]
    adapted_to: dict[str, float]
    mutation: MutationView | None
    physiology: list[PhysiologyView]


class LineageSummary(BaseModel):
    id: str
    species_id: str


class LineageView(BaseModel):
    id: str
    species_id: str
    creatures: list[CreatureView]  # parents always come before their children


class PresetView(BaseModel):
    id: str
    label: str
    description: str
    changes: dict[str, float]


class ParameterView(BaseModel):
    name: str
    kind: str
    unit: str
    baseline: float
    low: float
    neutral: float
    high: float


class EventsView(BaseModel):
    presets: list[PresetView]
    parameters: list[ParameterView]  # what the sliders need