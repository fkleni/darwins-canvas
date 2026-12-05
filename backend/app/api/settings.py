"""Everything the server reads from the environment, in one place."""

import os
from pathlib import Path

from pydantic import BaseModel, Field

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseModel):
    database_url: str | None = None  # None: the default SQLite file
    forms_dir: Path = BACKEND_DIR / "assets" / "forms"
    allowed_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"])
    evolve_per_minute: int = Field(default=10, ge=1)
    daily_budget: int = Field(default=300, ge=1)

    @classmethod
    def from_env(cls) -> "Settings":
        env = os.environ
        values: dict = {}
        if "DATABASE_URL" in env:
            values["database_url"] = env["DATABASE_URL"]
        if "FORMS_DIR" in env:
            values["forms_dir"] = Path(env["FORMS_DIR"])
        if "ALLOWED_ORIGINS" in env:
            values["allowed_origins"] = [o.strip() for o in env["ALLOWED_ORIGINS"].split(",") if o.strip()]
        if "EVOLVE_PER_MINUTE" in env:
            values["evolve_per_minute"] = int(env["EVOLVE_PER_MINUTE"])
        if "DAILY_BUDGET" in env:
            values["daily_budget"] = int(env["DAILY_BUDGET"])
        return cls(**values)