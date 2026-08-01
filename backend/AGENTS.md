# Adaptive Training Planner — Codex Guide

# General
- Project is uv managed. Take that into account when making changes

## Purpose

Build the backend decision layer for a mobile training app for event goals such as marathons and HYROX races. The app adapts an athlete's near-term training plan to what they actually did and how their day went.

This repository focuses on proposing training reschedules with an OpenAI-powered agent. The frontend lives elsewhere.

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
- Keep provider-specific OpenAI calls behind a small adapter so planner logic is testable with fixture inputs and deterministic mocked responses.
- Do not hard-code an OpenAI model name unless the product team selects one.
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

## Implementation and testing expectations

- Start with fixtures that cover work, personal, and training conflicts; missed training; hard training; an available-slot move; a user-requested revision; and a goal that is no longer credible.
- Validate every proposal against the product rules before returning it.
- Test that no code path changes a work or personal event.
- Test that no proposal is applied without explicit approval.
- Prefer deterministic scheduling logic for availability and use the LLM for interpreting feedback, explaining trade-offs, and proposing session-content changes.
