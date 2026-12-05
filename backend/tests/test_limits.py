from datetime import UTC, datetime

import pytest

from app.api import limits
from app.api.limits import DailyBudget, RateLimiter


class FakeClock:
    def __init__(self, now=1000.0):
        self.now = now

    def __call__(self):
        return self.now


def test_calls_up_to_the_limit_are_allowed():
    limiter = RateLimiter(3, 60.0, FakeClock())
    assert [limiter.acquire("a") for _ in range(3)] == [None, None, None]


def test_the_next_call_is_refused_with_the_time_to_wait():
    clock = FakeClock()
    limiter = RateLimiter(2, 60.0, clock)
    limiter.acquire("a")
    clock.now += 10
    limiter.acquire("a")
    assert limiter.acquire("a") == pytest.approx(50.0)


def test_a_refused_call_is_not_counted():
    clock = FakeClock()
    limiter = RateLimiter(1, 60.0, clock)
    limiter.acquire("a")
    limiter.acquire("a")
    clock.now += 60
    assert limiter.acquire("a") is None


def test_the_window_slides():
    clock = FakeClock()
    limiter = RateLimiter(1, 60.0, clock)
    limiter.acquire("a")
    clock.now += 61
    assert limiter.acquire("a") is None


def test_each_key_has_its_own_allowance():
    limiter = RateLimiter(1, 60.0, FakeClock())
    limiter.acquire("a")
    assert limiter.acquire("b") is None


def test_idle_keys_are_forgotten_when_there_are_too_many(monkeypatch):
    monkeypatch.setattr(limits, "MAX_KEYS", 3)
    clock = FakeClock()
    limiter = RateLimiter(5, 10.0, clock)
    for name in ("k0", "k1", "k2", "k3"):
        limiter.acquire(name)
    clock.now += 100
    limiter.acquire("new")
    assert list(limiter._calls) == ["new"]


def at(hour, day=1):
    return lambda: datetime(2026, 1, day, hour, 0, tzinfo=UTC)


def test_the_budget_allows_its_limit_then_reports_the_time_to_midnight():
    budget = DailyBudget(2, at(23))
    assert [budget.acquire(), budget.acquire()] == [None, None]
    assert budget.acquire() == pytest.approx(3600.0)


def test_the_budget_resets_on_the_next_day():
    current = {"now": datetime(2026, 1, 1, 12, tzinfo=UTC)}
    budget = DailyBudget(1, lambda: current["now"])
    budget.acquire()
    assert budget.acquire() is not None
    current["now"] = datetime(2026, 1, 2, 0, 1, tzinfo=UTC)
    assert budget.acquire() is None