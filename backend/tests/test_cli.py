"""The interactive approval gate: only an exact `y` may write the fixture."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

import pytest

from eightx_hackathon.claude_coordinator import AgentOutcome, CoordinatorError
from eightx_hackathon.cli import run_session
from eightx_hackathon.models import CalendarFixture, ProposedChange
from eightx_hackathon.validation import ProposalValidationError

TODAY = date(2026, 8, 1)

valid_move = ProposedChange(
    training_event_id="training-2026-08-04-tempo",
    action="move",
    after={"startTime": "2026-08-03T07:00:00+02:00", "endTime": "2026-08-03T08:05:00+02:00"},
    reason="make room for recovery",
)

personal_event_move = ProposedChange(
    training_event_id="personal-2026-08-07",
    action="move",
    after={"startTime": "2026-08-08T07:00:00+02:00", "endTime": "2026-08-08T08:00:00+02:00"},
    reason="not allowed",
)


def answers(*replies: str) -> Callable[[str], str]:
    """An ``input_fn`` that returns the given replies in order."""
    queue = list(replies)

    def _input(_prompt: str) -> str:
        if not queue:
            raise AssertionError("The CLI asked more questions than the test answered")
        return queue.pop(0)

    return _input


@dataclass
class ProposalCoordinator:
    """A stand-in coordinator that always returns the same proposal."""

    change: ProposedChange
    status: str = "proposal"
    message: str = "Here is my suggestion."

    def propose(self, fixture: CalendarFixture, feedback: str, today: date) -> AgentOutcome:
        return AgentOutcome(status=self.status, changes=[self.change], message=self.message)


@dataclass
class GoalRevisionCoordinator:
    def propose(self, fixture: CalendarFixture, feedback: str, today: date) -> AgentOutcome:
        return AgentOutcome(
            status="goal_revision_required",
            changes=[],
            message="03:15:00 is no longer credible. Please send a revised goal.",
        )


@dataclass
class FailingCoordinator:
    error: Exception

    def propose(self, fixture: CalendarFixture, feedback: str, today: date) -> AgentOutcome:
        raise self.error


@dataclass
class Recorder:
    """Collects everything the CLI printed."""

    lines: list[str] = field(default_factory=list)

    def __call__(self, line: Any) -> None:
        self.lines.append(str(line))

    @property
    def text(self) -> str:
        return "\n".join(self.lines)


def test_declining_a_proposal_does_not_write_the_fixture(fixture_copy: Path) -> None:
    before = fixture_copy.read_bytes()
    messages = Recorder()
    result = run_session(
        answers("Training was too hard.", "n"),
        messages,
        ProposalCoordinator(valid_move),
        fixture_copy,
        TODAY,
    )
    assert result == 0
    assert fixture_copy.read_bytes() == before
    assert "Declined" in messages.text


def test_approving_a_proposal_writes_the_fixture(fixture_copy: Path) -> None:
    result = run_session(
        answers("Training was too hard.", "y"),
        lambda _: None,
        ProposalCoordinator(valid_move),
        fixture_copy,
        TODAY,
    )
    assert result == 0
    assert "2026-08-03T07:00:00+02:00" in fixture_copy.read_text()


@pytest.mark.parametrize("reply", ["Y", "yes", "", " ", "n", "no", "j"])
def test_only_an_exact_lowercase_y_applies_the_proposal(
    fixture_copy: Path, reply: str
) -> None:
    before = fixture_copy.read_bytes()
    result = run_session(
        answers("Training was too hard.", reply),
        lambda _: None,
        ProposalCoordinator(valid_move),
        fixture_copy,
        TODAY,
    )
    assert result == 0
    assert fixture_copy.read_bytes() == before


def test_empty_feedback_is_rejected_without_asking_for_approval(fixture_copy: Path) -> None:
    before = fixture_copy.read_bytes()
    messages = Recorder()
    result = run_session(
        answers("   "), messages, ProposalCoordinator(valid_move), fixture_copy, TODAY
    )
    assert result == 2
    assert fixture_copy.read_bytes() == before
    assert "Feedback cannot be empty." in messages.text


def test_goal_revision_bypasses_the_approval_prompt(fixture_copy: Path) -> None:
    before = fixture_copy.read_bytes()
    messages = Recorder()
    # Only one answer is queued: a second prompt would raise inside `answers`.
    result = run_session(
        answers("I have not run in three weeks."),
        messages,
        GoalRevisionCoordinator(),
        fixture_copy,
        TODAY,
    )
    assert result == 0
    assert fixture_copy.read_bytes() == before
    assert "revised goal" in messages.text


def test_a_malformed_proposal_preserves_the_fixture_bytes(fixture_copy: Path) -> None:
    before = fixture_copy.read_bytes()
    with pytest.raises(ProposalValidationError, match="training"):
        run_session(
            answers("Move my Friday evening.", "y"),
            lambda _: None,
            ProposalCoordinator(personal_event_move),
            fixture_copy,
            TODAY,
        )
    assert fixture_copy.read_bytes() == before


def test_a_coordinator_failure_preserves_the_fixture_bytes(fixture_copy: Path) -> None:
    before = fixture_copy.read_bytes()
    with pytest.raises(CoordinatorError, match="unknown tool"):
        run_session(
            answers("Something went wrong."),
            lambda _: None,
            FailingCoordinator(CoordinatorError("Claude called an unknown tool: nope")),
            fixture_copy,
            TODAY,
        )
    assert fixture_copy.read_bytes() == before


def test_the_proposal_is_rendered_before_the_approval_prompt(fixture_copy: Path) -> None:
    messages = Recorder()
    run_session(
        answers("Training was too hard.", "n"),
        messages,
        ProposalCoordinator(valid_move),
        fixture_copy,
        TODAY,
    )
    text = messages.text
    assert "Proposed changes:" in text
    assert "MOVE training-2026-08-04-tempo" in text
    assert "make room for recovery" in text
    assert "'2026-08-04T07:00:00+02:00'" in text  # before
    assert "'2026-08-03T07:00:00+02:00'" in text  # after
