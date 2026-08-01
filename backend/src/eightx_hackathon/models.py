"""Calendar, proposal, and outcome data structures.

The fixture on disk uses camelCase keys; the Python layer uses snake_case and
converts at the boundary in :meth:`CalendarEvent.from_dict` / :meth:`to_dict`.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Any

TRAINING_CALENDAR = "training"
IMMUTABLE_CALENDARS = ("work", "personal")

COMMON_FIELDS = ("id", "title", "startTime", "endTime", "description", "calendar")
TRAINING_FIELDS = ("runType", "distance", "pace")

#: The only camelCase keys a proposal may put into ``ProposedChange.after``.
EDITABLE_FIELDS = ("startTime", "endTime", "title", "description", "runType", "distance", "pace")
ALLOWED_ACTIONS = ("move", "edit")

#: Maps an editable camelCase key to its ``CalendarEvent`` attribute.
FIELD_TO_ATTRIBUTE = {
    "startTime": "start_time",
    "endTime": "end_time",
    "title": "title",
    "description": "description",
    "runType": "run_type",
    "distance": "distance",
    "pace": "pace",
}


@dataclass(frozen=True)
class CalendarEvent:
    """A single calendar entry. Frozen so changes always produce a new value."""

    id: str
    title: str
    start_time: str
    end_time: str
    description: str
    calendar: str
    run_type: str | None = None
    distance: str | None = None
    pace: str | None = None

    @property
    def is_training(self) -> bool:
        return self.calendar == TRAINING_CALENDAR

    @classmethod
    def from_dict(cls, payload: dict) -> CalendarEvent:
        """Parse one fixture event, rejecting anything malformed."""
        if not isinstance(payload, dict):
            raise ValueError(f"Calendar event must be an object, got {type(payload).__name__}")

        required = COMMON_FIELDS
        if payload.get("calendar") == TRAINING_CALENDAR:
            required = COMMON_FIELDS + TRAINING_FIELDS

        missing = [field for field in required if field not in payload]
        if missing:
            event_id = payload.get("id", "<unknown>")
            raise ValueError(f"Event {event_id} is missing required field(s): {', '.join(missing)}")

        for field in required:
            if not isinstance(payload[field], str) or not payload[field]:
                event_id = payload.get("id", "<unknown>")
                raise ValueError(f"Event {event_id} field {field} must be a non-empty string")

        unknown = set(payload) - set(COMMON_FIELDS) - set(TRAINING_FIELDS)
        if unknown:
            raise ValueError(
                f"Event {payload['id']} has unsupported field(s): {', '.join(sorted(unknown))}"
            )

        return cls(
            id=payload["id"],
            title=payload["title"],
            start_time=payload["startTime"],
            end_time=payload["endTime"],
            description=payload["description"],
            calendar=payload["calendar"],
            run_type=payload.get("runType"),
            distance=payload.get("distance"),
            pace=payload.get("pace"),
        )

    def to_dict(self) -> dict:
        """Serialize back to the fixture's camelCase shape and key order."""
        payload = {
            "id": self.id,
            "title": self.title,
            "startTime": self.start_time,
            "endTime": self.end_time,
            "description": self.description,
            "calendar": self.calendar,
        }
        if self.is_training:
            payload["runType"] = self.run_type
            payload["distance"] = self.distance
            payload["pace"] = self.pace
        return payload

    def with_fields(self, **updates: Any) -> CalendarEvent:
        """Return a copy with the given snake_case fields replaced."""
        return replace(self, **updates)


@dataclass(frozen=True)
class ProposedChange:
    """One candidate change Claude proposed. Never applied without validation."""

    training_event_id: str
    action: str
    after: dict[str, str]
    reason: str


@dataclass
class CalendarFixture:
    """The whole calendar store: the athlete's goal plus every event."""

    athlete_goal: dict[str, str]
    events: list[CalendarEvent]

    def event_by_id(self, event_id: str) -> CalendarEvent | None:
        for event in self.events:
            if event.id == event_id:
                return event
        return None

    def to_dict(self) -> dict:
        return {
            "athleteGoal": dict(self.athlete_goal),
            "events": [event.to_dict() for event in self.events],
        }
