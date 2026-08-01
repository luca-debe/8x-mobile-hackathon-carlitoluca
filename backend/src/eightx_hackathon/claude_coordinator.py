"""Claude Messages API tool loop.

Claude interprets the athlete's feedback and picks which specialist skill to
invoke; the tool handlers here only collect candidate changes in memory. Nothing
in this module validates a proposal or writes a file — that is
:mod:`eightx_hackathon.validation` and :mod:`eightx_hackathon.calendar_store`.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from dotenv import load_dotenv

from .models import CalendarFixture, ProposedChange
from .validation import PLANNING_WINDOW_DAYS

#: Configurable default. Swap for a Sonnet id without touching planner logic.
MODEL = "claude-haiku-4-5-20251001"
MAX_TOOL_ROUNDS = 3
MAX_TOKENS = 4096

RESCHEDULE_TOOL = "propose_reschedule"
SESSION_EDIT_TOOL = "propose_training_session_edit"
GOAL_REVISION_TOOL = "request_goal_revision"

SYSTEM_PROMPT = """You are the coordinator of an adaptive marathon training planner.

You receive the athlete's goal, today's date, the training and immutable calendar
entries for the next {window} days, and one free-form end-of-day feedback message.
Interpret the feedback into planning facts, judge whether the goal time is still
credible, and then select the tools you need.

Rules you must never break:
- Work and personal events are immutable. Never propose changing, moving, or
  deleting them.
- Only training events may be rescheduled or edited.
- Never touch an event that already happened, and never move a session more than
  {window} days after today.
- Treat the goal time as the strongest planning constraint. If it is no longer
  credible, call {goal_revision} instead of producing a plan, explain the risk,
  and ask for a revised goal.
- You never apply anything. Every change you propose is reviewed by the athlete.

Use {reschedule} when a different calendar slot solves the problem, and
{session_edit} when the session content itself has to change. Call no tool at all
if the feedback needs no plan change; explain why in plain language instead.
Finish by summarising your proposal for the athlete in one short paragraph."""

TOOLS: list[dict[str, Any]] = [
    {
        "name": RESCHEDULE_TOOL,
        "description": (
            "Move one existing training event to a better calendar slot. Use when "
            "placement alone solves the problem."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "trainingEventId": {
                    "type": "string",
                    "description": "The id of the training event to move.",
                },
                "startTime": {
                    "type": "string",
                    "description": "New ISO 8601 start time with offset, e.g. 2026-08-03T07:00:00+02:00.",
                },
                "endTime": {
                    "type": "string",
                    "description": "New ISO 8601 end time with offset.",
                },
                "reason": {
                    "type": "string",
                    "description": "Short athlete-facing reason for the move.",
                },
            },
            "required": ["trainingEventId", "startTime", "endTime", "reason"],
        },
    },
    {
        "name": SESSION_EDIT_TOOL,
        "description": (
            "Change the content of one existing training session without moving it. "
            "Use when a different slot would not help."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "trainingEventId": {
                    "type": "string",
                    "description": "The id of the training event to edit.",
                },
                "title": {"type": "string", "description": "New session title."},
                "description": {"type": "string", "description": "New session description."},
                "runType": {"type": "string", "description": "New run type, e.g. easy or tempo."},
                "distance": {"type": "string", "description": "New distance, e.g. 8 km."},
                "pace": {"type": "string", "description": "New pace, e.g. 5:30 min/km."},
                "reason": {
                    "type": "string",
                    "description": "Short athlete-facing reason for the edit.",
                },
            },
            "required": ["trainingEventId", "reason"],
        },
    },
    {
        "name": GOAL_REVISION_TOOL,
        "description": (
            "Ask the athlete for a revised goal. Use only when the current goal time "
            "is no longer credible; propose no changes in that case."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "reason": {
                    "type": "string",
                    "description": "Why the goal time is no longer credible, and what the risk is.",
                },
            },
            "required": ["reason"],
        },
    },
]

EDIT_FIELDS = ("title", "description", "runType", "distance", "pace")


class ConfigurationError(Exception):
    """The API key or another required setting is missing."""


class CoordinatorError(Exception):
    """Claude returned something the coordinator cannot safely use."""


@dataclass
class AgentOutcome:
    """What Claude concluded. ``status`` is proposal, goal_revision_required, or no_change."""

    status: str
    changes: list[ProposedChange] = field(default_factory=list)
    message: str = ""


def build_client() -> Any:
    """Create a production Anthropic client from ``CLAUDE_API_KEY`` in ``.env``."""
    load_dotenv()
    api_key = os.environ.get("CLAUDE_API_KEY")
    if not api_key:
        raise ConfigurationError(
            "CLAUDE_API_KEY is not set. Add it to backend/.env before running the planner."
        )

    from anthropic import Anthropic

    return Anthropic(api_key=api_key)


def relevant_events(fixture: CalendarFixture, today: date) -> list[dict]:
    """The events inside the planning window, as the fixture's camelCase dicts."""
    latest = today + timedelta(days=PLANNING_WINDOW_DAYS)
    window = []
    for event in fixture.events:
        try:
            start = datetime.fromisoformat(event.start_time).date()
        except ValueError as error:
            raise CoordinatorError(f"{event.id} has an unreadable startTime") from error
        if today <= start <= latest:
            window.append(event.to_dict())
    return window


class ClaudeCoordinator:
    """Runs a bounded Messages API tool loop and returns candidate changes."""

    def __init__(self, client: Any, model: str = MODEL) -> None:
        self.client = client
        self.model = model

    def propose(self, fixture: CalendarFixture, feedback: str, today: date) -> AgentOutcome:
        feedback = feedback.strip()
        if not feedback:
            raise CoordinatorError("Feedback must not be empty")

        messages: list[dict[str, Any]] = [
            {"role": "user", "content": self._build_prompt(fixture, feedback, today)}
        ]
        changes: list[ProposedChange] = []
        goal_revision_reason: str | None = None

        for _ in range(MAX_TOOL_ROUNDS):
            response = self.client.messages.create(
                model=self.model,
                max_tokens=MAX_TOKENS,
                system=SYSTEM_PROMPT.format(
                    window=PLANNING_WINDOW_DAYS,
                    reschedule=RESCHEDULE_TOOL,
                    session_edit=SESSION_EDIT_TOOL,
                    goal_revision=GOAL_REVISION_TOOL,
                ),
                tools=TOOLS,
                messages=messages,
            )

            tool_uses = [block for block in response.content if block.type == "tool_use"]
            if not tool_uses:
                return self._finish(changes, goal_revision_reason, self._text_of(response))

            messages.append({"role": "assistant", "content": response.content})
            results = []
            for block in tool_uses:
                reason = self._handle_tool_use(block, changes)
                if reason is not None:
                    goal_revision_reason = reason
                results.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": "Recorded as a candidate. Nothing has been applied yet.",
                    }
                )
            messages.append({"role": "user", "content": results})

        raise CoordinatorError(
            f"Claude kept calling tools for more than {MAX_TOOL_ROUNDS} rounds without a proposal"
        )

    def _handle_tool_use(self, block: Any, changes: list[ProposedChange]) -> str | None:
        """Collect one tool call in memory. Returns a goal-revision reason, if any."""
        payload = block.input
        if not isinstance(payload, dict):
            raise CoordinatorError(f"Tool {block.name} was called with a non-object input")

        if block.name == GOAL_REVISION_TOOL:
            reason = payload.get("reason")
            if not isinstance(reason, str) or not reason.strip():
                raise CoordinatorError(f"{GOAL_REVISION_TOOL} requires a reason")
            return reason

        if block.name not in (RESCHEDULE_TOOL, SESSION_EDIT_TOOL):
            raise CoordinatorError(f"Claude called an unknown tool: {block.name}")

        event_id = payload.get("trainingEventId")
        reason = payload.get("reason")
        if not isinstance(event_id, str) or not event_id:
            raise CoordinatorError(f"Tool {block.name} is missing trainingEventId")
        if not isinstance(reason, str) or not reason.strip():
            raise CoordinatorError(f"Tool {block.name} is missing a reason")

        if block.name == RESCHEDULE_TOOL:
            after = {}
            for field_name in ("startTime", "endTime"):
                value = payload.get(field_name)
                if not isinstance(value, str) or not value:
                    raise CoordinatorError(f"{RESCHEDULE_TOOL} is missing {field_name}")
                after[field_name] = value
            action = "move"
        else:
            after = {
                name: payload[name]
                for name in EDIT_FIELDS
                if isinstance(payload.get(name), str) and payload[name]
            }
            if not after:
                raise CoordinatorError(
                    f"{SESSION_EDIT_TOOL} did not specify any session content to change"
                )
            action = "edit"

        changes.append(
            ProposedChange(
                training_event_id=event_id,
                action=action,
                after=after,
                reason=reason,
            )
        )
        return None

    def _finish(
        self,
        changes: list[ProposedChange],
        goal_revision_reason: str | None,
        text: str,
    ) -> AgentOutcome:
        if goal_revision_reason is not None:
            return AgentOutcome(
                status="goal_revision_required",
                changes=[],
                message=text or goal_revision_reason,
            )
        if changes:
            return AgentOutcome(status="proposal", changes=changes, message=text)
        return AgentOutcome(status="no_change", changes=[], message=text)

    @staticmethod
    def _text_of(response: Any) -> str:
        return "\n".join(
            block.text for block in response.content if block.type == "text"
        ).strip()

    @staticmethod
    def _build_prompt(fixture: CalendarFixture, feedback: str, today: date) -> str:
        payload = {
            "today": today.isoformat(),
            "planningWindowDays": PLANNING_WINDOW_DAYS,
            "athleteGoal": fixture.athlete_goal,
            "relevantEvents": relevant_events(fixture, today),
        }
        return (
            f"Athlete feedback: {feedback}\n\n"
            f"Planning context (JSON):\n{json.dumps(payload, indent=2, ensure_ascii=False)}"
        )
