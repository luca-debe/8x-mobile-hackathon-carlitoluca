# Adaptive Training Planner — Agent Guide

# General
- Project is uv managed. Take that into account when making changes
- The project root is `backend/`. Run every command from there.
- The Python package is `eightx_hackathon` (`src/eightx_hackathon/`). The distribution and CLI are named `8x-hackathon`; `8x_hackathon` is not a valid Python identifier, so the module name differs deliberately.

## Purpose

Build the backend decision layer for a mobile training app for event goals such as marathons and HYROX races. The app adapts an athlete's near-term training plan to what they actually did and how their day went.

This repository focuses on proposing training reschedules with a Claude-powered agent. The frontend lives elsewhere.

## MVP scope

Use local mock JSON data. The initial domain model has:

- An athlete goal: `eventDate` and `goalTime`.
- Calendar events categorized as `work`, `personal`, or `training`.
- A free-form, end-of-day feedback message from the athlete.

The feedback can say that a session was hard, missed, shortened, or otherwise affected by the day. It is the only feedback input in the MVP.

After a check-in, propose adjustments only for training events in the coming 10 days. Do not make changes beyond that window.

## Product rules

1. Work and personal events are immutable. Never create, edit, move, or delete them.
2. Only training events may be proposed for editing or rescheduling.
3. When moving training, select the best available calendar slot by default. Do not ask the athlete to choose between slots unless no credible option exists.
4. Treat the goal time as the strongest planning constraint.
5. If the agent determines that the goal time is no longer credible, it must explain the risk and ask for a revised goal. Do not silently relax the goal or produce a revised plan until the athlete supplies the new goal.
6. The agent never applies a change autonomously. Every proposed plan must be approved by the athlete first.
7. The athlete may decline a proposal or provide extra detail to edit it. Extra detail produces a new proposal; it does not apply the prior proposal.
8. Preserve all events in the past. Never rewrite historical training data.

## Required agent workflow

The coordinator follows this sequence:

1. Read the athlete goal, calendar fixtures, current date, and free-form feedback.
2. Interpret the feedback into explicit planning facts and uncertainties.
3. Assess whether the goal remains credible and whether the next 10 days can be safely adjusted.
4. If the goal is no longer credible, return a goal-revision request only.
5. Otherwise invoke the specialist skills needed to prepare a proposed 10-day training adjustment.
6. Return the proposal, rationale, and expected goal impact for user review.
7. If the user asks for revisions, repeat the assessment using their added detail and return a replacement proposal.
8. Apply a proposal only after an explicit approval action from the user-facing system.

## Specialist skills

Keep the agent's responsibilities separated. The coordinator may compose these skills, but individual skills should have one narrow job and structured inputs/outputs.

### `rescheduling`

Use for calendar placement and sequencing.

- Input: training events, immutable calendar events, relevant feedback facts, current date, and the 10-day planning window.
- Output: a proposed list of training-event moves and rest-day changes; each change includes its reason and the selected slot.
- It must not mutate source calendar data.
- It must not propose changes to `work` or `personal` events.

### `training-session-editing`

Use for changing the content of a training session when calendar placement alone is insufficient.

- Input: the affected training session, feedback facts, athlete goal, and rescheduling context.
- Output: proposed session-content edits and a concise rationale.
- It must not decide calendar availability or move non-training events.

### Coordinator

The coordinator validates all specialist outputs, checks the MVP rules, combines them into one proposal, and decides whether user approval or a revised goal is required. It is responsible for emitting the contract below.

## Proposal contract

Return structured data that the frontend can render and approve. Keep natural-language reasoning concise and user-facing; keep extracted facts machine-readable.

```json
{
  "status": "proposal",
  "planningWindow": {
    "start": "YYYY-MM-DD",
    "end": "YYYY-MM-DD"
  },
  "feedbackSummary": ["string"],
  "goalAssessment": {
    "goalTime": "HH:MM:SS",
    "credible": true,
    "reason": "string"
  },
  "changes": [
    {
      "trainingEventId": "string",
      "action": "move | edit",
      "before": {},
      "after": {},
      "reason": "string"
    }
  ],
  "userMessage": "string",
  "requiresApproval": true
}
```

When the goal is not credible, return this instead:

```json
{
  "status": "goal_revision_required",
  "goalAssessment": {
    "goalTime": "HH:MM:SS",
    "credible": false,
    "reason": "string"
  },
  "userMessage": "string",
  "requiresApproval": false
}
```

Do not emit `status: "applied"` unless a separate, explicit user-approval input has been received.

## Fixtures and boundaries

- Use JSON fixtures for the MVP; do not depend on a live calendar provider.
- Make the event category explicit and validate it before acting.
- Model training events with enough detail to reschedule and edit them, such as an ID, start/end times, title, and session content.
- Keep provider-specific Anthropic calls behind a small adapter so planner logic is testable with fixture inputs and deterministic mocked responses. `ClaudeCoordinator` takes an injected client for exactly this reason.
- Do not hard-code a Claude model name at a call site. The default lives in the `MODEL` constant in `src/eightx_hackathon/claude_coordinator.py` and is currently `claude-haiku-4-5-20251001`; it can be raised to a Sonnet or Opus id without touching planner logic.
- Design the free-form feedback boundary so future ElevenLabs speech-to-text can supply its transcript unchanged.

## Deferred work

Do not build these in the MVP unless explicitly asked:

- Frontend or mobile UI integration.
- Real calendar synchronization.
- Automatic application of proposals.
- Multiple coach personas or coach-to-coach feedback.
- Health-tracker integrations.
- ElevenLabs transcription integration.
- Long-range replanning beyond the next 10 days.

## Terminal prototype

The current implementation is a single interactive terminal app — no HTTP layer, no database, no persistence beyond `fixtures/calendar.json`.

- **Secret:** `CLAUDE_API_KEY`, read from `backend/.env` via `python-dotenv` and passed explicitly to `Anthropic(api_key=...)`. Never log or print it. `.env` is gitignored.
- **Run it:** `uv run 8x-hackathon` from `backend/`.
- **Flow:** the CLI asks `How did training go today?`, rejects empty feedback before any API call, sends the goal plus the events inside the 10-day window to Claude, prints Claude's rationale and a before/after diff of every proposed change, then asks `Apply proposal? [y/N]`.
- **Approval gate:** only an exact lowercase `y` applies the proposal. Every other answer declines and leaves the calendar byte-for-byte unchanged.
- **`goal_revision_required`** and no-change outcomes skip the approval prompt entirely and never write.

### Layer boundaries

| Module | Responsibility |
| --- | --- |
| `cli.py` | Interactive input, rendering, the `y` gate, error boundaries |
| `claude_coordinator.py` | Messages API tool loop; tool handlers collect candidates **in memory only** |
| `validation.py` | Deterministic safety rules and the only place a fixture is mutated (immutably) |
| `calendar_store.py` | The only module that reads or writes `fixtures/calendar.json` |
| `models.py` | `CalendarEvent`, `CalendarFixture`, `ProposedChange` |

Claude reasons about feedback, recovery, goal feasibility, and skill selection. Python enforces structural safety and performs all file I/O. A tool handler must never call `save_calendar`.

### Proposal tools exposed to Claude

`propose_reschedule`, `propose_training_session_edit`, `request_goal_revision` — the three specialist skills below, as native Messages API tools. The tool loop is bounded at `MAX_TOOL_ROUNDS = 3`; blank feedback, unknown tool names, malformed tool input, and exceeding the round budget all raise `CoordinatorError` and leave the calendar untouched.

### Errors that must never write

Missing `CLAUDE_API_KEY`, missing or malformed fixture, Anthropic API error, unexpected tool payload, and any rejected candidate all print a clear message and leave `fixtures/calendar.json` unchanged.

## Implementation and testing expectations

- Start with fixtures that cover work, personal, and training conflicts; missed training; hard training; an available-slot move; a user-requested revision; and a goal that is no longer credible.
- Validate every proposal against the product rules before returning it.
- Test that no code path changes a work or personal event.
- Test that no proposal is applied without explicit approval.
- Prefer deterministic scheduling logic for availability and use the LLM for interpreting feedback, explaining trade-offs, and proposing session-content changes.
