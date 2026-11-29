import random
from types import SimpleNamespace

import pytest
from sqlalchemy import inspect, select
from sqlalchemy.exc import IntegrityError

from app.ai.lineage import descend, founder_chronicle
from app.ai.schemas import Narration
from app.db.engine import create_tables, make_engine, make_session_factory
from app.db.models import CreatureRow
from app.db.repository import NotFoundError, Repository
from app.sim.events import EVENTS
from app.sim.evolve import evolve
from app.sim.species import DEFAULT_SPECIES, DEFAULT_SPECIES_ID

SESSION = "session-a"
OTHER = "session-b"


@pytest.fixture
def factory():
    engine = make_engine("sqlite://")
    create_tables(engine)
    return make_session_factory(engine)


@pytest.fixture
def repo(factory):
    with factory() as session:
        yield Repository(session)


def narration(name="Heavyframe Walker"):
    return Narration(
        name=name,
        description="A stocky descendant with a lowered stance and dense bones.",
        traits=["denser leg bones", "lowered center of mass"],
        story="As gravity doubled, only the sturdiest bodies kept walking on.",
    )


def start(repo, session_id=SESSION):
    return repo.create_lineage(
        session_id,
        DEFAULT_SPECIES_ID,
        DEFAULT_SPECIES.founder(),
        founder_chronicle(DEFAULT_SPECIES),
        "base",
    )


def make_child(repo, parent, event_id="heavy_gravity", name="Heavyframe Walker", narrated=True,
               session_id=SESSION):
    """Evolve and save a child. Returns the saved record and the objects that went in."""
    event = EVENTS[event_id]
    story = narration(name) if narrated else None
    evolved = evolve(parent.creature, event, random.Random(0))
    creature = evolved.model_copy(update={"name": name}) if narrated else evolved
    chronicle = descend(parent.chronicle, story, event.label) if narrated else parent.chronicle
    record = repo.add_child(
        session_id, parent.id, creature, chronicle, story, event, "gravity_up",
        story_pending=not narrated,
    )
    return SimpleNamespace(
        record=record, creature=creature, chronicle=chronicle, narration=story, event=event
    )


# --- starting a lineage -------------------------------------------------


def test_a_new_lineage_has_the_founder_as_its_root(repo):
    lineage, root = start(repo)
    assert (lineage.session_id, lineage.species_id) == (SESSION, DEFAULT_SPECIES_ID)
    assert root.lineage_id == lineage.id
    assert root.parent_id is None
    assert root.creature.depth == 0
    assert root.narration is None and root.event is None
    assert not root.story_pending


# --- adding children ----------------------------------------------------


def test_a_child_is_linked_to_its_parent_and_lineage(repo):
    lineage, root = start(repo)
    made = make_child(repo, root)
    assert made.record.parent_id == root.id
    assert made.record.lineage_id == lineage.id
    assert made.record.creature.depth == 1


def test_a_saved_child_comes_back_identical(repo):
    _, root = start(repo)
    made = make_child(repo, root)
    loaded = repo.get_creature(made.record.id, SESSION)
    assert loaded.creature == made.creature
    assert loaded.chronicle == made.chronicle
    assert loaded.narration == made.narration
    assert loaded.event == made.event
    assert loaded.form_key == "gravity_up"
    assert not loaded.story_pending


def test_the_queryable_columns_mirror_the_creature(repo):
    _, root = start(repo)
    made = make_child(repo, root)
    row = repo._session.get(CreatureRow, made.record.id)
    assert (row.depth, row.name, row.status) == (1, "Heavyframe Walker", made.creature.status.value)
    assert row.score == made.creature.score


def test_a_child_without_a_story_must_be_marked_pending(repo):
    _, root = start(repo)
    pending = make_child(repo, root, narrated=False)
    assert pending.record.story_pending
    assert pending.record.narration is None


def test_the_pending_flag_must_match_the_story(repo):
    _, root = start(repo)
    child = evolve(root.creature, EVENTS["heavy_gravity"], random.Random(0))
    with pytest.raises(ValueError):
        repo.add_child(SESSION, root.id, child, root.chronicle, None, EVENTS["heavy_gravity"], "base")
    with pytest.raises(ValueError):
        repo.add_child(
            SESSION, root.id, child, root.chronicle, narration(), EVENTS["heavy_gravity"], "base",
            story_pending=True,
        )


def test_an_absent_story_is_stored_as_sql_null(repo):
    _, root = start(repo)
    told = make_child(repo, root)
    untold = make_child(repo, root, narrated=False)
    nulls = repo._session.scalars(select(CreatureRow.id).where(CreatureRow.narration_json.is_(None)))
    assert set(nulls) == {root.id, untold.record.id}
    assert told.record.id not in set(nulls)


# --- the tree -----------------------------------------------------------


def test_the_tree_lists_parents_before_children(repo):
    lineage, root = start(repo)
    first = make_child(repo, root, "heavy_gravity")
    second = make_child(repo, first.record, "ice_age", name="Glacial Walker")
    tree = repo.get_tree(lineage.id, SESSION)
    assert [node.id for node in tree] == [root.id, first.record.id, second.record.id]


def test_a_parent_can_have_several_children(repo):
    lineage, root = start(repo)
    a = make_child(repo, root, "heavy_gravity")
    b = make_child(repo, root, "ice_age", name="Glacial Walker")
    tree = repo.get_tree(lineage.id, SESSION)
    assert [node.id for node in tree] == [root.id, a.record.id, b.record.id]
    assert {node.parent_id for node in tree[1:]} == {root.id}


# --- other players' data ------------------------------------------------


def test_another_session_cannot_read_a_lineage_or_its_creatures(repo):
    lineage, root = start(repo)
    assert repo.get_lineage(lineage.id, OTHER) is None
    assert repo.get_creature(root.id, OTHER) is None
    with pytest.raises(NotFoundError):
        repo.get_tree(lineage.id, OTHER)


def test_another_session_cannot_add_to_a_lineage(repo):
    _, root = start(repo)
    child = evolve(root.creature, EVENTS["heavy_gravity"], random.Random(0))
    with pytest.raises(NotFoundError):
        repo.add_child(
            OTHER, root.id, child, root.chronicle, narration(), EVENTS["heavy_gravity"], "base"
        )


def test_unknown_ids_are_not_found(repo):
    assert repo.get_creature("nothing", SESSION) is None
    assert repo.get_lineage("nothing", SESSION) is None
    with pytest.raises(NotFoundError):
        repo.get_tree("nothing", SESSION)


def test_a_session_lists_only_its_own_lineages(repo):
    mine, _ = start(repo)
    start(repo, session_id=OTHER)
    assert [lineage.id for lineage in repo.list_lineages(SESSION)] == [mine.id]


# --- persistence --------------------------------------------------------


def test_everything_survives_a_commit_and_a_fresh_session(factory):
    with factory() as session:
        repo = Repository(session)
        _, root = start(repo)
        made = make_child(repo, root)
        session.commit()
    with factory() as session:
        loaded = Repository(session).get_creature(made.record.id, SESSION)
    assert loaded == made.record


def test_a_pending_story_can_be_completed_later(factory):
    with factory() as session:
        repo = Repository(session)
        _, root = start(repo)
        pending = make_child(repo, root, narrated=False)
        story = narration("Late Walker")
        named = pending.creature.model_copy(update={"name": "Late Walker"})
        chronicle = descend(root.chronicle, story, EVENTS["heavy_gravity"].label)
        repo.complete_story(SESSION, pending.record.id, named, chronicle, story)
        session.commit()
    with factory() as session:
        repo = Repository(session)
        loaded = repo.get_creature(pending.record.id, SESSION)
        name_column = session.scalar(select(CreatureRow.name).where(CreatureRow.id == loaded.id))
    assert loaded.creature.name == "Late Walker"
    assert loaded.narration == story
    assert loaded.chronicle == chronicle
    assert not loaded.story_pending
    assert name_column == "Late Walker"


def test_only_the_owner_can_complete_a_story(repo):
    _, root = start(repo)
    pending = make_child(repo, root, narrated=False)
    with pytest.raises(NotFoundError):
        repo.complete_story(OTHER, pending.record.id, pending.creature, root.chronicle, narration())


# --- the engine ---------------------------------------------------------


def test_the_expected_tables_exist():
    engine = make_engine("sqlite://")
    create_tables(engine)
    assert set(inspect(engine).get_table_names()) == {"lineages", "creatures"}


def test_creating_tables_twice_is_harmless():
    engine = make_engine("sqlite://")
    create_tables(engine)
    create_tables(engine)


def test_a_file_database_gets_its_folder_created(tmp_path):
    path = tmp_path / "nested" / "game.db"
    make_engine(f"sqlite:///{path}")
    assert path.parent.is_dir()


def test_a_creature_cannot_point_at_a_lineage_that_does_not_exist(factory):
    with factory() as session:
        session.add(
            CreatureRow(
                id="c1", lineage_id="missing", parent_id=None, position=0, depth=0, name="x",
                status="alive", score=None, form_key="base", story_pending=False,
                creature_json={}, chronicle_json={}, narration_json=None, event_json=None,
            )
        )
        with pytest.raises(IntegrityError):
            session.flush()