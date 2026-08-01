"""Deterministic validation and application of proposed calendar changes.

Claude decides *what* to propose; this module decides whether a proposal is
allowed to touch the calendar at all. Nothing here talks to an API, and nothing
here writes a file — :func:`apply_changes` returns a new fixture and leaves its
argument untouched.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

from .models import (
    ALLOWED_ACTIONS,
    EDITABLE_FIELDS,
    FIELD_TO_ATTRIBUTE,
    IMMUTABLE_CALENDARS,
    CalendarEvent,
    CalendarFixture,
    ProposedChange,
)

#: A proposed start may not be further out than this many days after ``today``.
PLANNING_WINDOW_DAYS = 10


class ProposalValidationError(Exception):
    """A proposal violates a product rule and must be rejected in full."""


def parse_timestamp(value: str, label: str) -> datetime:
    try:
        return datetime.fromisoformat(value)
    except (TypeError, ValueError) as error:
        raise ProposalValidationError(f"{label} is not a valid ISO timestamp: {value!r}") from error


def merge_change(event: CalendarEvent, change: ProposedChange) -> CalendarEvent:
    """Apply one change's ``after`` payload to ``event``, rejecting anything unsupported."""
    if change.action not in ALLOWED_ACTIONS:
        raise ProposalValidationError(
            f"Unsupported action {change.action!r}; expected one of {', '.join(ALLOWED_ACTIONS)}"
        )
    if not change.after:
        raise ProposalValidationError(
            f"Change for {change.training_event_id} does not specify any new values"
        )

    unsupported = sorted(set(change.after) - set(EDITABLE_FIELDS))
    if unsupported:
        raise ProposalValidationError(
            f"Change for {change.training_event_id} touches unsupported field(s): "
            f"{', '.join(unsupported)}"
        )

    updates = {}
    for field, value in change.after.items():
        if not isinstance(value, str) or not value:
            raise ProposalValidationError(
                f"Change for {change.training_event_id} field {field} must be a non-empty string"
            )
        updates[FIELD_TO_ATTRIBUTE[field]] = value

    return event.with_fields(**updates)


def validate_time_window(
    original: CalendarEvent, candidate: CalendarEvent, today: date
) -> None:
    """Enforce ordering, the past-is-immutable rule, and the 10-day planning window."""
    original_start = parse_timestamp(original.start_time, f"{original.id} current startTime")
    if original_start.date() < today:
        raise ProposalValidationError(
            f"{original.id} already happened on {original_start.date()}; past events are immutable"
        )

    start = parse_timestamp(candidate.start_time, f"{candidate.id} startTime")
    end = parse_timestamp(candidate.end_time, f"{candidate.id} endTime")
    if start >= end:
        raise ProposalValidationError(
            f"{candidate.id} would start at {candidate.start_time} and end at "
            f"{candidate.end_time}; start must be before end"
        )

    if start.date() < today:
        raise ProposalValidationError(
            f"{candidate.id} would be moved into the past ({start.date()})"
        )

    latest = today + timedelta(days=PLANNING_WINDOW_DAYS)
    if start.date() > latest:
        raise ProposalValidationError(
            f"{candidate.id} would start on {start.date()}, beyond the planning window "
            f"ending {latest}"
        )


def validate_no_immutable_overlap(candidate: CalendarEvent, events: list[CalendarEvent]) -> None:
    """Reject a candidate that overlaps any work or personal event (half-open intervals)."""
    start = parse_timestamp(candidate.start_time, f"{candidate.id} startTime")
    end = parse_timestamp(candidate.end_time, f"{candidate.id} endTime")

    for other in events:
        if other.calendar not in IMMUTABLE_CALENDARS:
            continue
        other_start = parse_timestamp(other.start_time, f"{other.id} startTime")
        other_end = parse_timestamp(other.end_time, f"{other.id} endTime")
        if start < other_end and other_start < end:
            raise ProposalValidationError(
                f"{candidate.id} would overlap the immutable {other.calendar} event {other.id} "
                f"({other.start_time} – {other.end_time})"
            )


def validate_changes(
    fixture: CalendarFixture, changes: list[ProposedChange], today: date
) -> list[CalendarEvent]:
    """Return the validated replacement events, or raise on the first violated rule."""
    if not changes:
        raise ProposalValidationError("A proposal must contain at least one change")

    seen: set[str] = set()
    by_id = {event.id: event for event in fixture.events}
    validated: list[CalendarEvent] = []

    for change in changes:
        if change.training_event_id in seen:
            raise ProposalValidationError(
                f"{change.training_event_id} is changed twice in one proposal"
            )
        seen.add(change.training_event_id)

        event = by_id.get(change.training_event_id)
        if event is None or not event.is_training:
            raise ProposalValidationError(
                f"Only existing training events can change; {change.training_event_id} is not one"
            )

        candidate = merge_change(event, change)
        validate_time_window(event, candidate, today)
        validate_no_immutable_overlap(candidate, fixture.events)
        validated.append(candidate)

    return validated


def apply_changes(
    fixture: CalendarFixture, changes: list[ProposedChange], today: date
) -> CalendarFixture:
    """Validate, then return a new fixture with the changes applied."""
    validated = validate_changes(fixture, changes, today)
    replacements = {event.id: event for event in validated}
    return CalendarFixture(
        athlete_goal=dict(fixture.athlete_goal),
        events=[replacements.get(event.id, event) for event in fixture.events],
    )
