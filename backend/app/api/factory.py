"""Builds the application. Everything it needs can be passed in, so tests can swap it."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Engine

from app.ai.gemini import GeminiProvider
from app.ai.provider import LLMProvider
from app.api.errors import register_error_handlers
from app.api.limits import DailyBudget, RateLimiter
from app.api.routes import router
from app.api.settings import Settings
from app.catalog import FormCatalog
from app.db.engine import create_tables, make_engine, make_session_factory


class LazyGemini:
    """Builds the Gemini provider on first use, so the server starts even without an API key."""

    def __init__(self):
        self._provider = None

    def generate(self, prompt, schema):
        if self._provider is None:
            self._provider = GeminiProvider()  # raises LLMError when GEMINI_API_KEY is missing
        return self._provider.generate(prompt, schema)


def create_app(
    settings: Settings | None = None,
    *,
    provider: LLMProvider | None = None,
    engine: Engine | None = None,
    limiter: RateLimiter | None = None,
    budget: DailyBudget | None = None,
) -> FastAPI:
    settings = settings or Settings.from_env()
    engine = engine or make_engine(settings.database_url)
    create_tables(engine)

    app = FastAPI(title="Darwin's Canvas")
    app.state.session_factory = make_session_factory(engine)
    app.state.catalog = FormCatalog.load(settings.forms_dir)
    app.state.provider = provider or LazyGemini()
    app.state.limiter = limiter or RateLimiter(settings.evolve_per_minute, 60.0)
    app.state.budget = budget or DailyBudget(settings.daily_budget)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-Session-Id"],
    )
    register_error_handlers(app)
    app.include_router(router)
    return app