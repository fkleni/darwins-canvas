"""Turning internal records into API responses."""

from app.api.schemas import CreatureView, MutationView, PhysiologyView
from app.catalog import FormCatalog
from app.db.records import CreatureRecord
from app.sim.physiology import LEVEL_NAMES, TRAITS
from app.sim.profile import BASE_KEY


def creature_view(record: CreatureRecord, catalog: FormCatalog) -> CreatureView:
    creature = record.creature
    narration = record.narration
    mutation = creature.mutation
    form = catalog.find(record.form_key) or catalog.find(BASE_KEY)
    if narration is not None:
        traits = list(narration.traits)
    elif record.parent_id is None:
        traits = list(record.chronicle.traits)
    else:
        traits = []

    physiology = [
        PhysiologyView(
            trait=trait,
            level=getattr(creature.physiology, trait),
            label=LEVEL_NAMES[getattr(creature.physiology, trait)],
        )
        for trait in TRAITS
    ]

    return CreatureView(
        id=record.id,
        parent_id=record.parent_id,
        name=creature.name,
        depth=creature.depth,
        status=creature.status.value,
        score=creature.score,
        form_key=record.form_key,
        image_url=f"/images/{form.image}",
        traits=traits,
        lineage_traits=list(record.chronicle.traits),
        physiology=physiology,
        description=None if narration is None else narration.description,
        story=None if narration is None else narration.story,
        story_pending=record.story_pending,
        event_label=None if record.event is None else record.event.label,
        event_description=None if record.event is None else record.event.description,
        world=creature.world.model_dump(),
        adapted_to=creature.adapted_to.model_dump(),
        mutation=None
        if mutation is None
        else MutationView(
            trait=mutation.trait,
            old=LEVEL_NAMES[mutation.old],
            new=LEVEL_NAMES[mutation.new],
            adaptive=mutation.adaptive,
        ),
    )