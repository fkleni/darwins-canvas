import random
from pathlib import Path

import pytest

from app.ai.fake import FakeProvider
from app.ai.provider import LLMError
from app.catalog import FormCatalog
from app.db.engine import create_tables, make_engine, make_session_factory
from app.db.repository import NotFoundError, Repository
from app.service import (
    FALLBACK_NAME,
    GameService,
    InvalidEventError,
    StoryNotPendingError,
    StoryPendingError,
    UnknownSpeciesError,
    resolve_event,
)
from app.sim.events import EVENTS
from app.sim.evolve import ExtinctLineageError
from app.sim.species import DEFAULT_SPECIES_ID

SHIPPED = Path(__file__).parent.parent / "assets" / "forms"
SESSION = "session-a"
OTHER = "session-b"
HEAVY = EVENTS["heavy_gravity"]


def story(name="Heavyframe Walker"):
    return {
        "name": name,
        "description": "A stocky descendant with a lowered stance and dense bones.",
        "traits": ["denser leg bones", "lowered center of mass"],
        "story": "As gravity doubled, only the sturdiest bodies kept walking on.",
    }


@pytest.fixture
def session():
    engine = make_engine("sqlite://")
    create_tables(engine)
    with make_session_factory(engine)() as session:
        yield session


def make_service(session, responses=()):
    provider = FakeProvider(list(responses))
    service = GameService(
        Repository(session), FormCatalog.load(SHIPPED), provider, rng_factory=lambda: random.Random(0)
    )
    return service, provider


def start(service, session_id=SESSION):
    return service.start_lineage(session_id, DEFAULT_SPECIES_ID)


# --- starting -----------------------------------------------------------


def test_a_new_lineage_starts_with_the_founder_and_the_base_picture(session):
    service, _ = make_service(session)
    lineage, root = start(service)
    assert root.creature.depth == 0
    assert root.form_key == "base"
    assert root.parent_id is None
    assert lineage.species_id == DEFAULT_SPECIES_ID


def test_an_unknown_species_is_refused(session):
    service, _ = make_service(session)
    with pytest.raises(UnknownSpeciesError):
        service.start_lineage(SESSION, "dragon")


# --- choosing the event -------------------------------------------------


def test_a_preset_event_is_found_by_id():
    assert resolve_event("ice_age", None) is EVENTS["ice_age"]


def test_slider_values_make_a_custom_event():
    assert resolve_event(None, {"gravity": 2.0}).changes == {"gravity": 2.0}


@pytest.mark.parametrize(
    "event_id, values",
    [
        (None, None),
        ("ice_age", {"gravity": 2.0}),
        ("no_such_event", None),
        (None, {"gravity": 99.0}),
        (None, {"gravity": 1.0}),
    ],
)
def test_an_unusable_event_request_is_refused(event_id, values):
    with pytest.raises(InvalidEventError):
        resolve_event(event_id, values)


# --- evolving -----------------------------------------------------------


def test_evolving_saves_a_narrated_child_under_its_parent(session):
    service, provider = make_service(session, [story()])
    _, root = start(service)
    child = service.evolve(SESSION, root.id, HEAVY)
    assert child.parent_id == root.id
    assert child.creature.name == "Heavyframe Walker"
    assert child.narration is not None and not child.story_pending
    assert child.event == HEAVY
    assert child.form_key == "gravity_up"
    assert "The picture shows:" in provider.prompts[0]


def test_the_simulation_decides_the_outcome_not_the_story(session):
    service, _ = make_service(session, [story()])
    _, root = start(service)
    child = service.evolve(SESSION, root.id, HEAVY)
    assert round(child.creature.score) == 94
    assert child.creature.status.value == "alive"


def test_the_second_evolution_remembers_the_first(session):
    service, provider = make_service(session, [story("First"), story("Second")])
    _, root = start(service)
    first = service.evolve(SESSION, root.id, HEAVY)
    service.evolve(SESSION, first.id, EVENTS["ice_age"])
    assert "Recent events (oldest first): Heavy Gravity" in provider.prompts[1]


def test_a_custom_slider_event_can_be_evolved(session):
    service, _ = make_service(session, [story()])
    _, root = start(service)
    child = service.evolve(SESSION, root.id, resolve_event(None, {"gravity": 2.0}))
    assert child.event.label == "Custom event"


def test_someone_elses_creature_cannot_be_evolved(session):
    service, _ = make_service(session, [story()])
    _, root = start(service)
    with pytest.raises(NotFoundError):
        service.evolve(OTHER, root.id, HEAVY)


def test_an_extinct_creature_cannot_evolve_and_nothing_is_saved(session):
    service, _ = make_service(session, [story("Alpha"), story("Beta"), story("Gamma")])
    lineage, root = start(service)
    node = root
    for _ in range(3):
        node = service.evolve(SESSION, node.id, HEAVY)
    assert node.creature.status.value == "extinct"
    with pytest.raises(ExtinctLineageError):
        service.evolve(SESSION, node.id, HEAVY)
    assert len(service.lineage_tree(SESSION, lineage.id)[1]) == 4


# --- when the story teller fails ----------------------------------------


def test_a_failing_story_teller_does_not_lose_the_simulation_result(session):
    service, _ = make_service(session, [LLMError("down")])
    _, root = start(service)
    child = service.evolve(SESSION, root.id, HEAVY)
    assert child.story_pending
    assert child.narration is None
    assert child.creature.name == FALLBACK_NAME
    assert round(child.creature.score) == 94
    assert child.chronicle.recent_events == ("Heavy Gravity",)
    assert child.chronicle.traits == root.chronicle.traits


def test_three_malformed_answers_in_a_row_also_fall_back(session):
    service, provider = make_service(session, [{"wrong": 1}] * 3)
    _, root = start(service)
    child = service.evolve(SESSION, root.id, HEAVY)
    assert child.story_pending
    assert len(provider.prompts) == 3


def test_a_creature_waiting_for_its_story_cannot_evolve(session):
    service, _ = make_service(session, [LLMError("down")])
    _, root = start(service)
    pending = service.evolve(SESSION, root.id, HEAVY)
    with pytest.raises(StoryPendingError):
        service.evolve(SESSION, pending.id, EVENTS["ice_age"])


def test_retrying_completes_the_story_and_the_memory(session):
    service, _ = make_service(session, [LLMError("down"), story("Late Walker")])
    _, root = start(service)
    pending = service.evolve(SESSION, root.id, HEAVY)
    done = service.retry_story(SESSION, pending.id)
    assert not done.story_pending
    assert done.creature.name == "Late Walker"
    assert done.narration is not None
    assert done.chronicle.name == "Late Walker"
    assert done.chronicle.recent_events == ("Heavy Gravity",)
    assert done.creature.score == pending.creature.score


def test_a_creature_can_evolve_again_once_its_story_is_told(session):
    service, _ = make_service(session, [LLMError("down"), story("Late"), story("Next")])
    _, root = start(service)
    pending = service.evolve(SESSION, root.id, HEAVY)
    service.retry_story(SESSION, pending.id)
    assert service.evolve(SESSION, pending.id, EVENTS["ice_age"]).narration is not None


def test_a_failed_retry_leaves_the_creature_pending(session):
    service, _ = make_service(session, [LLMError("down"), LLMError("still down")])
    _, root = start(service)
    pending = service.evolve(SESSION, root.id, HEAVY)
    with pytest.raises(LLMError):
        service.retry_story(SESSION, pending.id)
    assert service._repository.get_creature(pending.id, SESSION).story_pending


def test_a_creature_with_a_story_has_nothing_to_retry(session):
    service, _ = make_service(session, [story()])
    _, root = start(service)
    child = service.evolve(SESSION, root.id, HEAVY)
    with pytest.raises(StoryNotPendingError):
        service.retry_story(SESSION, child.id)


def test_only_the_owner_can_retry_a_story(session):
    service, _ = make_service(session, [LLMError("down")])
    _, root = start(service)
    pending = service.evolve(SESSION, root.id, HEAVY)
    with pytest.raises(NotFoundError):
        service.retry_story(OTHER, pending.id)