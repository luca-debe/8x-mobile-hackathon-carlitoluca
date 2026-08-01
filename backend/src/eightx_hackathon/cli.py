"""Terminal entry point: ask for feedback, render the proposal, gate on `y`.

``run_session`` takes its input, output, coordinator, fixture path, and today's
date as arguments so tests can drive it without a terminal, an API key, or the
checked-in calendar.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any, Protocol

import anthropic

from .calendar_store import load_calendar, save_calendar
from .claude_coordinator import (
    AgentOutcome,
    ClaudeCoordinator,
    ConfigurationError,
    CoordinatorError,
    build_client,
)
from .models import CalendarEvent, CalendarFixture, ProposedChange
from .validation import ProposalValidationError, apply_changes

DEFAULT_FIXTURE_PATH = Path("fixtures/calendar.json")

InputFn = Callable[[str], str]
OutputFn = Callable[[Any], None]


class Coordinator(Protocol):
    """Anything that turns feedback into an :class:`AgentOutcome`."""

    def propose(
        self, fixture: CalendarFixture, feedback: str, today: date
    ) -> AgentOutcome: ...


def render_change(
    change: ProposedChange, event: CalendarEvent | None, output_fn: OutputFn
) -> None:
    """Print one proposed change as a before/after diff."""
    output_fn(f"\n  {change.action.upper()} {change.training_event_id}")
    output_fn(f"    why:    {change.reason}")
    if event is None:
        output_fn("    before: (unknown event — validation will reject this)")
    else:
        before = event.to_dict()
        for field_name, after_value in change.after.items():
            output_fn(f"    before: {field_name} = {before.get(field_name)!r}")
            output_fn(f"    after:  {field_name} = {after_value!r}")


def run_session(
    input_fn: InputFn,
    output_fn: OutputFn,
    coordinator: Coordinator,
    fixture_path: Path,
    today: date,
) -> int:
    """One check-in. Returns the process exit code; writes only after an exact `y`."""
    feedback = input_fn("How did training go today? ").strip()
    if not feedback:
        output_fn("Feedback cannot be empty.")
        return 2

    fixture = load_calendar(fixture_path)
    outcome = coordinator.propose(fixture, feedback, today)
    output_fn(outcome.message)

    if outcome.status != "proposal":
        return 0

    by_id = {event.id: event for event in fixture.events}
    output_fn("\nProposed changes:")
    for change in outcome.changes:
        render_change(change, by_id.get(change.training_event_id), output_fn)

    if input_fn("\nApply proposal? [y/N] ").strip() != "y":
        output_fn("Declined. Calendar unchanged.")
        return 0

    save_calendar(fixture_path, apply_changes(fixture, outcome.changes, today))
    output_fn("Applied approved training changes.")
    return 0


def main() -> None:
    """Production entry point. Prints a clear error and never writes on failure."""
    try:
        coordinator = ClaudeCoordinator(build_client())
        exit_code = run_session(
            input, print, coordinator, DEFAULT_FIXTURE_PATH, date.today()
        )
    except ConfigurationError as error:
        print(f"Setup problem: {error}")
        raise SystemExit(2) from error
    except FileNotFoundError as error:
        print(f"Calendar fixture not found: {error}")
        raise SystemExit(2) from error
    except (json.JSONDecodeError, ValueError) as error:
        print(f"Calendar fixture is unreadable: {error}")
        raise SystemExit(2) from error
    except ProposalValidationError as error:
        print(f"Proposal rejected, calendar unchanged: {error}")
        raise SystemExit(1) from error
    except CoordinatorError as error:
        print(f"Claude returned something unusable, calendar unchanged: {error}")
        raise SystemExit(1) from error
    except anthropic.APIError as error:
        print(f"Claude API error, calendar unchanged: {error}")
        raise SystemExit(1) from error
    except OSError as error:
        print(f"Could not read or write the calendar: {error}")
        raise SystemExit(1) from error
    except KeyboardInterrupt:
        print("\nCancelled. Calendar unchanged.")
        raise SystemExit(130) from None

    raise SystemExit(exit_code)
