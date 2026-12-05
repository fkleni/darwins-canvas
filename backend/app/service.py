"""The game's use cases: start a lineage, evolve a creature, retry a story."""

import logging
import random
from collections.abc import Callable

from app.ai.lineage import RECENT_EVENTS, descend, founder_chronicle
from app.ai.narrator import narrate
from app.ai.provider import LLMError, LLMProvider
from app.catalog import FormCatalog
from app.db.records import CreatureRecord, LineageRecord
from app.db.repository import NotFoundError, Repository
from app.sim.events import EVENTS, Event, custom_event
from app.sim.evolve import evolve as evolve_creature
from app.sim.species import SPECIES

logger = logging.getLogger(__name__)

FALLBACK_NAME = "Unnamed descendant"


class GameError(Exception):
    """A request the game cannot honour."""


class UnknownSpeciesError(GameError):
    pass


class InvalidEventError(GameError):
    pass


class StoryPendingError(GameError):
    """The creature still waits for its story, so it cannot evolve further yet."""


class StoryNotPendingError(GameError):
    pass


def resolve_event(event_id: str | None, values: dict[str, float] | None) -> Event:
    """The event a player asked for: a preset by id, or custom slider values (exactly one)."""
    if (event_id is None) == (values is None):
        raise InvalidEventError("give either event_id or values, not both and not neither")
    if event_id is not None:
        event = EVENTS.get(event_id)
        if event is None:
            raise InvalidEventError(f"unknown event {event_id!r}")
        return event
    try:
        return custom_event(values)
    except ValueError as error:
        raise InvalidEventError(str(error)) from error


class GameService:
    def __init__(
        self,
        repository: Repository,
        catalog: FormCatalog,
        provider: LLMProvider,
        rng_factory: Callable[[], random.Random] = random.Random,
    ):
        self._repository = repository
        self._catalog = catalog
        self._provider = provider
        self._rng_factory = rng_factory

    def start_lineage(
        self, session_id: str, species_id: str
    ) -> tuple[LineageRecord, CreatureRecord]:
        species = SPECIES.get(species_id)
        if species is None:
            raise UnknownSpeciesError(f"unknown species {species_id!r}")
        founder = species.founder()
        form = self._catalog.resolve(founder)
        return self._repository.create_lineage(
            session_id, species.id, founder, founder_chronicle(species), form.key
        )

    def evolve(self, session_id: str, parent_id: str, event: Event) -> CreatureRecord:
        parent = self._repository.get_creature(parent_id, session_id)
        if parent is None:
            raise NotFoundError(f"creature {parent_id} not found")
        if parent.story_pending:
            raise StoryPendingError("tell this creature's story before evolving it further")
        child = evolve_creature(parent.creature, event, self._rng_factory())  # may raise Extinct...
        form = self._catalog.resolve(child)
        try:
            narration = narrate(self._provider, parent.chronicle, child, event, form)
        except LLMError as error:
            logger.warning("narration failed, saving the creature with a pending story: %s", error)
            placeholder = parent.chronicle.model_copy(
                update={
                    "name": FALLBACK_NAME,
                    "recent_events": (*parent.chronicle.recent_events, event.label)[-RECENT_EVENTS:],
                }
            )
            return self._repository.add_child(
                session_id,
                parent.id,
                child.model_copy(update={"name": FALLBACK_NAME}),
                placeholder,
                None,
                event,
                form.key,
                story_pending=True,
            )
        return self._repository.add_child(
            session_id,
            parent.id,
            child.model_copy(update={"name": narration.name}),
            descend(parent.chronicle, narration, event.label),
            narration,
            event,
            form.key,
        )

    def retry_story(self, session_id: str, creature_id: str) -> CreatureRecord:
        """Ask for the story of a creature saved without one. LLM errors propagate."""
        record = self._repository.get_creature(creature_id, session_id)
        if record is None:
            raise NotFoundError(f"creature {creature_id} not found")
        if not record.story_pending:
            raise StoryNotPendingError("this creature already has its story")
        parent = self._repository.get_creature(record.parent_id, session_id)
        form = self._catalog.resolve(record.creature)
        narration = narrate(self._provider, parent.chronicle, record.creature, record.event, form)
        return self._repository.complete_story(
            session_id,
            record.id,
            record.creature.model_copy(update={"name": narration.name}),
            descend(parent.chronicle, narration, record.event.label),
            narration,
        )

    def lineage_tree(
        self, session_id: str, lineage_id: str
    ) -> tuple[LineageRecord, list[CreatureRecord]]:
        lineage = self._repository.get_lineage(lineage_id, session_id)
        if lineage is None:
            raise NotFoundError(f"lineage {lineage_id} not found")
        return lineage, self._repository.get_tree(lineage_id, session_id)

    def lineages(self, session_id: str) -> list[LineageRecord]:
        return self._repository.list_lineages(session_id)