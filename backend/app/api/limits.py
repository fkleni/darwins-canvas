"""Protection for the expensive endpoints (every evolution calls the language model).

Both limiters live in memory: they reset when the server restarts and do not see other
server processes. Enough for one small server; a shared store (Redis) would be the next step.
"""

import time
from collections import deque
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from threading import Lock

MAX_KEYS = 10_000  # how many sessions the rate limiter remembers before it forgets idle ones


class RateLimiter:
    """At most `max_calls` calls per `window` seconds for each key (a sliding window)."""

    def __init__(self, max_calls: int, window: float, clock: Callable[[], float] = time.monotonic):
        self._max_calls = max_calls
        self._window = window
        self._clock = clock
        self._calls: dict[str, deque[float]] = {}
        self._lock = Lock()

    def acquire(self, key: str) -> float | None:
        """Record a call and return None, or return the seconds to wait when over the limit."""
        now = self._clock()
        with self._lock:
            if len(self._calls) > MAX_KEYS:
                self._purge(now)
            calls = self._calls.setdefault(key, deque())
            while calls and now - calls[0] >= self._window:
                calls.popleft()
            if len(calls) >= self._max_calls:
                return self._window - (now - calls[0])
            calls.append(now)
            return None

    def _purge(self, now: float) -> None:
        idle = [k for k, calls in self._calls.items() if not calls or now - calls[-1] >= self._window]
        for key in idle:
            del self._calls[key]


class DailyBudget:
    """At most `limit` uses per UTC day, shared by all players: protects the free LLM quota."""

    def __init__(self, limit: int, now: Callable[[], datetime] = lambda: datetime.now(UTC)):
        self._limit = limit
        self._now = now
        self._day = None
        self._used = 0
        self._lock = Lock()

    def acquire(self) -> float | None:
        """Use one unit and return None, or return the seconds until the budget resets."""
        now = self._now()
        with self._lock:
            today = now.date()
            if today != self._day:
                self._day, self._used = today, 0
            if self._used >= self._limit:
                midnight = datetime.combine(today + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
                return (midnight - now).total_seconds()
            self._used += 1
            return None