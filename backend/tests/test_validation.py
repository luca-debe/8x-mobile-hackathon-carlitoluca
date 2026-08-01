"""Deterministic safety rules: what may change, when, and to what."""

from __future__ import annotations

from datetime import date

import pytest

from eightx_hackathon.models import CalendarFixture, ProposedChange
from eightx_hackathon.validation import (
    ProposalValidationError,
    apply_changes,
    validate_changes,
)

TODAY = date(2026, 8, 1)


def test_rejects_a_change_to_a_personal_event(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="personal-2026-08-07",
        action="move",
        after={"startTime": "2026-08-08T07:00:00+02:00", "endTime": "2026-08-08T08:00:00+02:00"},
        reason="invalid",
    )
    with pytest.raises(ProposalValidationError, match="training"):
        validate_changes(calendar_fixture, [change], TODAY)


def test_valid_change_updates_only_its_training_event(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-03T07:00:00+02:00", "endTime": "2026-08-03T08:05:00+02:00"},
        reason="make room for recovery",
    )
    updated = apply_changes(calendar_fixture, [change], TODAY)
    moved = next(event for event in updated.events if event.id == change.training_event_id)
    assert moved.start_time == "2026-08-03T07:00:00+02:00"


def test_apply_changes_does_not_mutate_its_argument(calendar_fixture: CalendarFixture) -> None:
    before = [event.to_dict() for event in calendar_fixture.events]
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-03T07:00:00+02:00", "endTime": "2026-08-03T08:05:00+02:00"},
        reason="make room for recovery",
    )
    apply_changes(calendar_fixture, [change], TODAY)
    assert [event.to_dict() for event in calendar_fixture.events] == before


def test_rejects_a_change_to_a_past_training_event(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-21T07:00:00+02:00", "endTime": "2026-08-21T08:05:00+02:00"},
        reason="rewriting history",
    )
    with pytest.raises(ProposalValidationError, match="past events are immutable"):
        validate_changes(calendar_fixture, [change], date(2026, 8, 20))


def test_rejects_a_move_past_the_tenth_day(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-12T07:00:00+02:00", "endTime": "2026-08-12T08:05:00+02:00"},
        reason="too far out",
    )
    with pytest.raises(ProposalValidationError, match="beyond the planning window"):
        validate_changes(calendar_fixture, [change], TODAY)


def test_accepts_a_move_on_the_tenth_day(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-11T07:00:00+02:00", "endTime": "2026-08-11T08:05:00+02:00"},
        reason="last slot inside the window",
    )
    validated = validate_changes(calendar_fixture, [change], TODAY)
    assert validated[0].start_time == "2026-08-11T07:00:00+02:00"


def test_rejects_an_overlap_with_a_work_event(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-05T10:00:00+02:00", "endTime": "2026-08-05T11:05:00+02:00"},
        reason="collides with the work block",
    )
    with pytest.raises(ProposalValidationError, match="work-2026-08-05"):
        validate_changes(calendar_fixture, [change], TODAY)


def test_rejects_reversed_start_and_end(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-03T08:05:00+02:00", "endTime": "2026-08-03T07:00:00+02:00"},
        reason="reversed",
    )
    with pytest.raises(ProposalValidationError, match="start must be before end"):
        validate_changes(calendar_fixture, [change], TODAY)


def test_rejects_an_unsupported_field(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="edit",
        after={"calendar": "personal"},
        reason="escaping the training calendar",
    )
    with pytest.raises(ProposalValidationError, match="unsupported field"):
        validate_changes(calendar_fixture, [change], TODAY)


def test_rejects_an_unsupported_action(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="delete",
        after={"title": "gone"},
        reason="deletion is not offered",
    )
    with pytest.raises(ProposalValidationError, match="Unsupported action"):
        validate_changes(calendar_fixture, [change], TODAY)


def test_rejects_a_change_to_an_unknown_event(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-does-not-exist",
        action="move",
        after={"startTime": "2026-08-03T07:00:00+02:00", "endTime": "2026-08-03T08:00:00+02:00"},
        reason="invented",
    )
    with pytest.raises(ProposalValidationError, match="training"):
        validate_changes(calendar_fixture, [change], TODAY)


def test_rejects_the_same_event_twice_in_one_proposal(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-03T07:00:00+02:00", "endTime": "2026-08-03T08:05:00+02:00"},
        reason="first",
    )
    with pytest.raises(ProposalValidationError, match="changed twice"):
        validate_changes(calendar_fixture, [change, change], TODAY)


def test_session_edit_keeps_the_slot_and_updates_content(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="edit",
        after={"distance": "8 km", "pace": "5:00 min/km", "description": "Shortened after a hard day."},
        reason="reduce load",
    )
    updated = apply_changes(calendar_fixture, [change], TODAY)
    edited = next(event for event in updated.events if event.id == change.training_event_id)
    assert edited.distance == "8 km"
    assert edited.pace == "5:00 min/km"
    assert edited.start_time == "2026-08-04T07:00:00+02:00"


def test_rejects_an_empty_proposal(calendar_fixture: CalendarFixture) -> None:
    with pytest.raises(ProposalValidationError, match="at least one change"):
        validate_changes(calendar_fixture, [], TODAY)
