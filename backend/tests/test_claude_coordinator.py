"""The Claude tool loop: Claude picks skills, Python collects candidates in memory."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Any

import pytest

from eightx_hackathon.claude_coordinator import (
    MODEL,
    ClaudeCoordinator,
    CoordinatorError,
)
from eightx_hackathon.models import CalendarFixture

TODAY = date(2026, 8, 1)


# --- fake Anthropic client -------------------------------------------------
#
# Mirrors only what the coordinator touches: `client.messages.create(...)`
# returning an object with `.content` blocks and `.stop_reason`.


@dataclass
class FakeTextBlock:
    text: str
    type: str = "text"


@dataclass
class FakeToolUseBlock:
    name: str
    input: dict[str, Any]
    id: str = "toolu_fake"
    type: str = "tool_use"


@dataclass
class FakeResponse:
    content: list[Any]
    stop_reason: str


def tool_response(name: str, tool_input: dict[str, Any]) -> FakeResponse:
    return FakeResponse(content=[FakeToolUseBlock(name=name, input=tool_input)], stop_reason="tool_use")


def text_response(text: str) -> FakeResponse:
    return FakeResponse(content=[FakeTextBlock(text=text)], stop_reason="end_turn")


@dataclass
class FakeMessagesClient:
    """Returns the queued responses in order and records every request."""

    responses: list[FakeResponse]
    requests: list[dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        self.messages = self

    def create(self, **kwargs: Any) -> FakeResponse:
        self.requests.append(kwargs)
        if not self.responses:
            raise AssertionError("The coordinator made more API calls than the test queued")
        return self.responses.pop(0)


# --- tests ----------------------------------------------------------------


def test_tool_loop_collects_a_reschedule(calendar_fixture: CalendarFixture) -> None:
    client = FakeMessagesClient([
        tool_response("propose_reschedule", {
            "trainingEventId": "training-2026-08-04-tempo",
            "startTime": "2026-08-03T07:00:00+02:00",
            "endTime": "2026-08-03T08:05:00+02:00",
            "reason": "The athlete missed the session and has recovered.",
        }),
        text_response("I moved Tuesday's tempo run to Monday morning."),
    ])
    outcome = ClaudeCoordinator(client).propose(
        calendar_fixture, "I missed Tuesday but feel rested.", TODAY
    )
    assert outcome.status == "proposal"
    assert outcome.changes[0].training_event_id == "training-2026-08-04-tempo"
    assert outcome.changes[0].action == "move"
    assert outcome.message == "I moved Tuesday's tempo run to Monday morning."


def test_tool_loop_collects_a_session_edit(calendar_fixture: CalendarFixture) -> None:
    client = FakeMessagesClient([
        tool_response("propose_training_session_edit", {
            "trainingEventId": "training-2026-08-04-tempo",
            "distance": "8 km",
            "pace": "5:00 min/km",
            "reason": "Reduce load after a hard day at work.",
        }),
        text_response("I shortened Tuesday's tempo run instead of moving it."),
    ])
    outcome = ClaudeCoordinator(client).propose(
        calendar_fixture, "Legs are heavy but the slot works.", TODAY
    )
    assert outcome.status == "proposal"
    assert outcome.changes[0].action == "edit"
    assert outcome.changes[0].after == {"distance": "8 km", "pace": "5:00 min/km"}


def test_goal_revision_returns_no_changes(calendar_fixture: CalendarFixture) -> None:
    client = FakeMessagesClient([
        tool_response("request_goal_revision", {
            "reason": "Three weeks of missed long runs make 03:15:00 no longer credible.",
        }),
        text_response("Your goal time is at risk. Please give me a revised target."),
    ])
    outcome = ClaudeCoordinator(client).propose(
        calendar_fixture, "I have not run in three weeks.", TODAY
    )
    assert outcome.status == "goal_revision_required"
    assert outcome.changes == []
    assert "revised target" in outcome.message


def test_text_only_response_is_no_change(calendar_fixture: CalendarFixture) -> None:
    client = FakeMessagesClient([text_response("Today went to plan; no changes needed.")])
    outcome = ClaudeCoordinator(client).propose(calendar_fixture, "Felt great.", TODAY)
    assert outcome.status == "no_change"
    assert outcome.changes == []


def test_unknown_tool_is_rejected(calendar_fixture: CalendarFixture) -> None:
    client = FakeMessagesClient([
        tool_response("delete_work_event", {"id": "work-2026-08-05"}),
    ])
    with pytest.raises(CoordinatorError, match="unknown tool"):
        ClaudeCoordinator(client).propose(calendar_fixture, "Work is in the way.", TODAY)


def test_malformed_tool_input_is_rejected(calendar_fixture: CalendarFixture) -> None:
    client = FakeMessagesClient([
        tool_response("propose_reschedule", {
            "trainingEventId": "training-2026-08-04-tempo",
            "startTime": "2026-08-03T07:00:00+02:00",
            "reason": "forgot the end time",
        }),
    ])
    with pytest.raises(CoordinatorError, match="missing endTime"):
        ClaudeCoordinator(client).propose(calendar_fixture, "I missed Tuesday.", TODAY)


@pytest.mark.parametrize("feedback", ["", "   ", "\n\t"])
def test_blank_feedback_is_rejected_before_any_api_call(
    calendar_fixture: CalendarFixture, feedback: str
) -> None:
    client = FakeMessagesClient([])
    with pytest.raises(CoordinatorError, match="must not be empty"):
        ClaudeCoordinator(client).propose(calendar_fixture, feedback, TODAY)
    assert client.requests == []


def test_endless_tool_calling_is_bounded(calendar_fixture: CalendarFixture) -> None:
    forever = [
        tool_response("propose_reschedule", {
            "trainingEventId": f"training-2026-08-0{day}-tempo",
            "startTime": f"2026-08-0{day}T07:00:00+02:00",
            "endTime": f"2026-08-0{day}T08:00:00+02:00",
            "reason": "again",
        })
        for day in (4, 5, 6, 7)
    ]
    client = FakeMessagesClient(forever)
    with pytest.raises(CoordinatorError, match="more than 3 rounds"):
        ClaudeCoordinator(client).propose(calendar_fixture, "Everything hurts.", TODAY)


def test_requests_use_the_configured_model_and_windowed_events(
    calendar_fixture: CalendarFixture,
) -> None:
    client = FakeMessagesClient([text_response("No change needed.")])
    ClaudeCoordinator(client).propose(calendar_fixture, "All good.", TODAY)

    request = client.requests[0]
    assert request["model"] == MODEL == "claude-haiku-4-5-20251001"
    assert request["tools"][0]["name"] == "propose_reschedule"

    prompt = request["messages"][0]["content"]
    assert "Berlin Marathon" in prompt
    # 2026-08-11 is the last day inside the window; 2026-08-12 is outside it.
    assert "2026-08-11" in prompt
    assert "2026-08-12" not in prompt


def test_coordinator_never_writes_the_fixture(fixture_copy) -> None:
    from eightx_hackathon.calendar_store import load_calendar

    before = fixture_copy.read_bytes()
    client = FakeMessagesClient([
        tool_response("propose_reschedule", {
            "trainingEventId": "training-2026-08-04-tempo",
            "startTime": "2026-08-03T07:00:00+02:00",
            "endTime": "2026-08-03T08:05:00+02:00",
            "reason": "recovered",
        }),
        text_response("Moved it."),
    ])
    ClaudeCoordinator(client).propose(load_calendar(fixture_copy), "I missed Tuesday.", TODAY)
    assert fixture_copy.read_bytes() == before
