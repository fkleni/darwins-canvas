"""The endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse

from app.api.deps import get_service, get_session_id, guard_expensive_call
from app.api.schemas import (
    CreatureView,
    EventsView,
    EvolveRequest,
    LineageSummary,
    LineageView,
    ParameterView,
    PresetView,
    StartLineageRequest,
)
from app.api.views import creature_view
from app.db.repository import NotFoundError
from app.service import GameService, resolve_event
from app.sim import config
from app.sim.events import EVENTS, parameter_range
from app.sim.species import DEFAULT_SPECIES_ID

router = APIRouter()
SessionId = Annotated[str, Depends(get_session_id)]
Service = Annotated[GameService, Depends(get_service)]


def _lineage_view(request: Request, lineage, records) -> LineageView:
    catalog = request.app.state.catalog
    return LineageView(
        id=lineage.id,
        species_id=lineage.species_id,
        creatures=[creature_view(record, catalog) for record in records],
    )


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/events", response_model=EventsView)
def list_events():
    presets = [
        PresetView(id=e.id, label=e.label, description=e.description, changes=e.changes)
        for e in EVENTS.values()
    ]
    parameters = []
    for name, spec in config.PARAMETERS.items():
        low, neutral, high = parameter_range(name)
        parameters.append(
            ParameterView(
                name=name, kind=spec["kind"], unit=spec["unit"], baseline=spec["baseline"],
                low=low, neutral=neutral, high=high,
            )
        )
    return EventsView(presets=presets, parameters=parameters)


@router.post("/lineages", status_code=201, response_model=LineageView)
def start_lineage(
    request: Request,
    session_id: SessionId,
    service: Service,
    body: StartLineageRequest | None = None,
):
    species_id = body.species_id if body else DEFAULT_SPECIES_ID
    lineage, root = service.start_lineage(session_id, species_id)
    return _lineage_view(request, lineage, [root])


@router.get("/lineages", response_model=list[LineageSummary])
def list_lineages(session_id: SessionId, service: Service):
    return [LineageSummary(id=l.id, species_id=l.species_id) for l in service.lineages(session_id)]


@router.get("/lineages/{lineage_id}", response_model=LineageView)
def get_lineage(request: Request, lineage_id: str, session_id: SessionId, service: Service):
    lineage, records = service.lineage_tree(session_id, lineage_id)
    return _lineage_view(request, lineage, records)


@router.post(
    "/creatures/{creature_id}/evolve",
    status_code=201,
    response_model=CreatureView,
    dependencies=[Depends(guard_expensive_call)],
)
def evolve(
    request: Request, creature_id: str, body: EvolveRequest, session_id: SessionId, service: Service
):
    event = resolve_event(body.event_id, body.values)
    record = service.evolve(session_id, creature_id, event)
    return creature_view(record, request.app.state.catalog)


@router.post(
    "/creatures/{creature_id}/story",
    response_model=CreatureView,
    dependencies=[Depends(guard_expensive_call)],
)
def retry_story(request: Request, creature_id: str, session_id: SessionId, service: Service):
    record = service.retry_story(session_id, creature_id)
    return creature_view(record, request.app.state.catalog)


@router.get("/images/{filename}")
def get_image(request: Request, filename: str):
    path = request.app.state.catalog.picture_path(filename)
    if path is None:
        raise NotFoundError(f"picture {filename} not found")
    return FileResponse(path, headers={"Cache-Control": "public, max-age=86400"})