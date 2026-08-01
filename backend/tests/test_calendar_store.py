"""Strict load/save behaviour for the JSON calendar fixture."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from eightx_hackathon.calendar_store import load_calendar, save_calendar
from eightx_hackathon.models import CalendarEvent


def test_load_then_save_preserves_calendar_data(fixture_copy: Path) -> None:
    fixture = load_calendar(fixture_copy)
    assert fixture.athlete_goal["eventName"] == "Berlin Marathon"
    assert len(fixture.events) == 94
    save_calendar(fixture_copy, fixture)
    assert json.loads(fixture_copy.read_text())["events"][0]["title"] == "Saturday social event"


def test_training_event_without_run_type_is_rejected() -> None:
    with pytest.raises(ValueError, match="runType"):
        CalendarEvent.from_dict(
            {
                "id": "training-2026-08-04-tempo",
                "title": "Tempo run",
                "startTime": "2026-08-04T07:00:00+02:00",
                "endTime": "2026-08-04T08:05:00+02:00",
                "description": "Controlled threshold work.",
                "calendar": "training",
                "distance": "12 km",
                "pace": "4:35 min/km",
            }
        )


def test_personal_event_does_not_require_training_fields() -> None:
    event = CalendarEvent.from_dict(
        {
            "id": "personal-2026-08-07",
            "title": "Friday social event",
            "startTime": "2026-08-07T19:00:00+02:00",
            "endTime": "2026-08-07T22:30:00+02:00",
            "description": "Recurring Friday evening social commitment; immutable.",
            "calendar": "personal",
        }
    )
    assert event.run_type is None
    assert "runType" not in event.to_dict()


def test_event_with_unsupported_field_is_rejected() -> None:
    with pytest.raises(ValueError, match="unsupported field"):
        CalendarEvent.from_dict(
            {
                "id": "work-2026-08-05",
                "title": "Work",
                "startTime": "2026-08-05T09:30:00+02:00",
                "endTime": "2026-08-05T19:30:00+02:00",
                "description": "Typical weekday work block; immutable.",
                "calendar": "work",
                "attendees": "someone",
            }
        )


def test_fixture_without_events_array_is_rejected(tmp_path: Path) -> None:
    broken = tmp_path / "broken.json"
    broken.write_text(
        json.dumps({"athleteGoal": {"eventName": "x", "eventDate": "2026-09-27", "goalTime": "03:15:00"}})
    )
    with pytest.raises(ValueError, match="events array"):
        load_calendar(broken)


def test_saved_fixture_round_trips_through_load(fixture_copy: Path) -> None:
    original = load_calendar(fixture_copy)
    save_calendar(fixture_copy, original)
    reloaded = load_calendar(fixture_copy)
    assert reloaded == original
    assert fixture_copy.read_text().endswith("}\n")
