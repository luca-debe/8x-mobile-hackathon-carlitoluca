"""Strict JSON load/save for the calendar fixture.

This is the only module that reads or writes ``fixtures/calendar.json``.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

from .models import CalendarEvent, CalendarFixture

GOAL_FIELDS = ("eventName", "eventDate", "goalTime")


def load_calendar(path: Path) -> CalendarFixture:
    """Parse the fixture at ``path``, raising ``ValueError`` on malformed data."""
    payload = json.loads(Path(path).read_text(encoding="utf-8"))

    if not isinstance(payload, dict):
        raise ValueError("Calendar fixture must be a JSON object")

    goal = payload.get("athleteGoal")
    if not isinstance(goal, dict):
        raise ValueError("Calendar fixture is missing an athleteGoal object")
    missing_goal = [field for field in GOAL_FIELDS if field not in goal]
    if missing_goal:
        raise ValueError(f"athleteGoal is missing field(s): {', '.join(missing_goal)}")

    raw_events = payload.get("events")
    if not isinstance(raw_events, list):
        raise ValueError("Calendar fixture is missing an events array")

    events = [CalendarEvent.from_dict(raw_event) for raw_event in raw_events]

    counts = Counter(event.id for event in events)
    duplicates = sorted(event_id for event_id, count in counts.items() if count > 1)
    if duplicates:
        raise ValueError(f"Calendar fixture has duplicate event id(s): {', '.join(duplicates)}")

    return CalendarFixture(athlete_goal=dict(goal), events=events)


def save_calendar(path: Path, fixture: CalendarFixture) -> None:
    """Write the fixture with two-space indentation and a trailing newline."""
    serialized = json.dumps(fixture.to_dict(), indent=2, ensure_ascii=False)
    Path(path).write_text(serialized + "\n", encoding="utf-8")
