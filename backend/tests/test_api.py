from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.ai.fake import FakeProvider
from app.ai.provider import LLMError
from app.api.factory import create_app
from app.api.limits import DailyBudget, RateLimiter
from app.api.settings import Settings
from app.db.engine import make_engine

HEADERS = {"X-Session-Id": "session-aaaa"}
OTHER = {"X-Session-Id": "session-bbbb"}


def story(name="Heavyframe Walker"):
    return {
        "name": name,
        "description": "A stocky descendant with a lowered stance and dense bones.",
        "traits": ["denser leg bones", "lowered center of mass"],
        "story": "As gravity doubled, only the sturdiest bodies kept walking on.",
    }


def make_client(responses=(), **kwargs):
    provider = FakeProvider(list(responses))
    app = create_app(Settings(), provider=provider, engine=make_engine("sqlite://"), **kwargs)
    return TestClient(app), provider


def start(client, headers=HEADERS):
    response = client.post("/lineages", headers=headers)
    assert response.status_code == 201
    return response.json()


def evolve(client, creature_id, headers=HEADERS, **body):
    return client.post(f"/creatures/{creature_id}/evolve", json=body, headers=headers)


# --- the basics ---------------------------------------------------------


def test_the_server_reports_it_is_healthy():
    client, _ = make_client()
    assert client.get("/health").json() == {"status": "ok"}


def test_the_events_endpoint_describes_presets_and_sliders():
    client, _ = make_client()
    body = client.get("/events").json()
    assert len(body["presets"]) == 7
    gravity = next(p for p in body["parameters"] if p["name"] == "gravity")
    assert gravity["high"] == 3.0 and gravity["neutral"] == 1.0 and gravity["unit"] == "x"
    assert len(body["parameters"]) == 5


@pytest.mark.parametrize("headers", [{}, {"X-Session-Id": "short"}, {"X-Session-Id": "bad chars!!!!"}])
def test_a_missing_or_malformed_session_id_is_refused(headers):
    client, _ = make_client()
    response = client.post("/lineages", headers=headers)
    assert response.status_code == 400
    assert response.json()["code"] == "invalid_session"


# --- lineages -----------------------------------------------------------


def test_starting_a_lineage_returns_the_founder():
    client, _ = make_client()
    lineage = start(client)
    (founder,) = lineage["creatures"]
    assert founder["depth"] == 0 and founder["parent_id"] is None
    assert founder["form_key"] == "base"
    assert founder["image_url"] == "/images/base.webp"
    assert founder["story"] is None and not founder["story_pending"]
    assert "upright bipedal posture" in founder["traits"]


def test_an_unknown_species_is_refused():
    client, _ = make_client()
    response = client.post("/lineages", json={"species_id": "dragon"}, headers=HEADERS)
    assert (response.status_code, response.json()["code"]) == (422, "unknown_species")


def test_a_session_lists_only_its_own_lineages():
    client, _ = make_client()
    mine = start(client)
    start(client, OTHER)
    listed = client.get("/lineages", headers=HEADERS).json()
    assert [item["id"] for item in listed] == [mine["id"]]


def test_another_session_cannot_open_a_lineage():
    client, _ = make_client()
    lineage = start(client)
    assert client.get(f"/lineages/{lineage['id']}", headers=OTHER).status_code == 404


def test_the_tree_lists_parents_before_children():
    client, _ = make_client([story()])
    lineage = start(client)
    root_id = lineage["creatures"][0]["id"]
    child = evolve(client, root_id, event_id="heavy_gravity").json()
    tree = client.get(f"/lineages/{lineage['id']}", headers=HEADERS).json()["creatures"]
    assert [node["id"] for node in tree] == [root_id, child["id"]]


# --- evolving -----------------------------------------------------------


def test_evolving_a_preset_returns_a_narrated_child():
    client, _ = make_client([story()])
    root_id = start(client)["creatures"][0]["id"]
    response = evolve(client, root_id, event_id="heavy_gravity")
    child = response.json()
    assert response.status_code == 201
    assert child["parent_id"] == root_id
    assert child["name"] == "Heavyframe Walker"
    assert child["form_key"] == "gravity_up"
    assert child["image_url"] == "/images/gravity_up.webp"
    assert child["event_label"] == "Heavy Gravity"
    assert 93.5 < child["score"] < 94.5
    assert not child["story_pending"]
    assert child["mutation"]["old"] in {"very low", "low", "average", "high", "very high"}


def test_evolving_with_slider_values_works_too():
    client, _ = make_client([story()])
    root_id = start(client)["creatures"][0]["id"]
    child = evolve(client, root_id, values={"gravity": 2.0}).json()
    assert child["event_label"] == "Custom event"


@pytest.mark.parametrize(
    "body",
    [{}, {"event_id": "heavy_gravity", "values": {"gravity": 2.0}}, {"event_id": "nope"}, {"values": {"gravity": 50}}],
)
def test_an_unusable_event_is_refused(body):
    client, _ = make_client()
    root_id = start(client)["creatures"][0]["id"]
    response = evolve(client, root_id, **body)
    assert (response.status_code, response.json()["code"]) == (422, "invalid_event")


def test_an_unknown_creature_is_not_found():
    client, _ = make_client()
    assert evolve(client, "nothing", event_id="ice_age").status_code == 404


def test_someone_elses_creature_is_not_found():
    client, _ = make_client([story()])
    root_id = start(client)["creatures"][0]["id"]
    assert evolve(client, root_id, OTHER, event_id="ice_age").status_code == 404


def test_an_extinct_creature_cannot_evolve():
    client, _ = make_client([story("Alpha"), story("Beta"), story("Gamma")])
    node = start(client)["creatures"][0]["id"]
    for _ in range(3):
        node = evolve(client, node, event_id="heavy_gravity").json()["id"]
    response = evolve(client, node, event_id="heavy_gravity")
    assert (response.status_code, response.json()["code"]) == (409, "extinct")


# --- when the story teller fails ----------------------------------------


def test_a_failing_story_teller_still_gives_a_playable_creature():
    client, _ = make_client([LLMError("secret provider details")])
    root_id = start(client)["creatures"][0]["id"]
    response = evolve(client, root_id, event_id="heavy_gravity")
    child = response.json()
    assert response.status_code == 201
    assert child["story_pending"] and child["story"] is None
    assert child["name"] == "Unnamed descendant"
    assert 93.5 < child["score"] < 94.5


def test_a_pending_creature_cannot_evolve_until_its_story_is_told():
    client, _ = make_client([LLMError("down")])
    root_id = start(client)["creatures"][0]["id"]
    pending = evolve(client, root_id, event_id="heavy_gravity").json()
    response = evolve(client, pending["id"], event_id="ice_age")
    assert (response.status_code, response.json()["code"]) == (409, "story_pending")


def test_retrying_the_story_fails_politely_then_succeeds():
    client, _ = make_client([LLMError("down"), LLMError("secret provider details"), story("Late Walker")])
    root_id = start(client)["creatures"][0]["id"]
    pending = evolve(client, root_id, event_id="heavy_gravity").json()

    failed = client.post(f"/creatures/{pending['id']}/story", headers=HEADERS)
    assert (failed.status_code, failed.json()["code"]) == (503, "narration_unavailable")
    assert failed.headers["Retry-After"] == "30"
    assert "secret" not in failed.text

    done = client.post(f"/creatures/{pending['id']}/story", headers=HEADERS)
    assert done.status_code == 200
    assert done.json()["name"] == "Late Walker" and not done.json()["story_pending"]

    again = client.post(f"/creatures/{pending['id']}/story", headers=HEADERS)
    assert (again.status_code, again.json()["code"]) == (409, "story_not_pending")


# --- pictures -----------------------------------------------------------


def test_a_listed_picture_is_served():
    client, _ = make_client()
    response = client.get("/images/base.webp")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/webp"


@pytest.mark.parametrize("name", ["forms.json", "nothing.webp", "..%2Fconfig.py"])
def test_anything_else_in_the_folder_is_not_served(name):
    client, _ = make_client()
    assert client.get(f"/images/{name}").status_code == 404


# --- protection ---------------------------------------------------------


def test_the_allowed_origin_passes_the_cors_preflight():
    client, _ = make_client()
    response = client.options(
        "/lineages",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "X-Session-Id",
        },
    )
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_another_origin_is_not_allowed():
    client, _ = make_client()
    response = client.options(
        "/lineages",
        headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in response.headers


def test_a_player_who_evolves_too_fast_is_slowed_down_before_the_model_is_called():
    client, provider = make_client([story(), story()], limiter=RateLimiter(2, 60.0))
    root_id = start(client)["creatures"][0]["id"]
    assert evolve(client, root_id, event_id="ice_age").status_code == 201
    assert evolve(client, root_id, event_id="ice_age").status_code == 201
    blocked = evolve(client, root_id, event_id="ice_age")
    assert (blocked.status_code, blocked.json()["code"]) == (429, "rate_limited")
    assert int(blocked.headers["Retry-After"]) >= 1
    assert len(provider.prompts) == 2


def test_one_players_speed_does_not_slow_another_player():
    client, _ = make_client([story(), story()], limiter=RateLimiter(1, 60.0))
    mine = start(client)["creatures"][0]["id"]
    theirs = start(client, OTHER)["creatures"][0]["id"]
    assert evolve(client, mine, event_id="ice_age").status_code == 201
    assert evolve(client, theirs, OTHER, event_id="ice_age").status_code == 201


def test_when_the_daily_budget_is_used_up_nobody_can_evolve():
    client, provider = make_client([story()], budget=DailyBudget(1))
    root_id = start(client)["creatures"][0]["id"]
    assert evolve(client, root_id, event_id="ice_age").status_code == 201
    blocked = evolve(client, root_id, event_id="ice_age")
    assert (blocked.status_code, blocked.json()["code"]) == (429, "daily_budget_exhausted")
    assert len(provider.prompts) == 1


def test_reading_is_never_rate_limited():
    client, _ = make_client(limiter=RateLimiter(1, 60.0))
    lineage = start(client)
    for _ in range(30):
        assert client.get(f"/lineages/{lineage['id']}", headers=HEADERS).status_code == 200

def test_a_creature_exposes_its_inner_traits_as_levels():
    client, _ = make_client()
    founder = start(client)["creatures"][0]
    assert {item["trait"] for item in founder["physiology"]} == {
        "bone_density", "cellular_repair", "metabolic_rate",
        "lung_efficiency", "water_retention", "night_vision",
    }
    assert all(item["level"] == 2 and item["label"] == "average" for item in founder["physiology"])