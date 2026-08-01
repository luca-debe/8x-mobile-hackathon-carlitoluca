# Claude Calendar-Agent Design

## Goal

Create a terminal MVP for adaptive marathon training. A user starts the app, enters free-form feedback, reviews Claude's proposed calendar changes, and approves or declines them.

## Boundaries

- The app uses the existing `fixtures/calendar.json` as its only calendar store.
- The only secret is `CLAUDE_API_KEY`, read from `.env` and passed explicitly to the Anthropic client.
- The project is uv-managed. Dependencies are added with `uv add`; commands run with `uv run`.
- `requires-python` is set to `>=3.12` for this project. This exceeds the current Anthropic Python SDK requirement.
- The default model is `claude-haiku-4-5-20251001`, stored in a configuration constant so it can later be changed to Sonnet without changing planner logic.
- No frontend, live calendar integration, speech-to-text, or multi-coach features are included.

## Architecture

The application contains four small layers:

1. **CLI**: prompts for feedback, prints the proposal and its calendar diff, and asks `Apply proposal? [y/N]`.
2. **Claude coordinator**: sends the goal, the current date, the 10-day relevant calendar context, and feedback to Claude through the Anthropic Messages API. Claude chooses and invokes proposal tools.
3. **Proposal tools**: represent the three allowed skills:
   - `propose_reschedule`
   - `propose_training_session_edit`
   - `request_goal_revision`
4. **Deterministic validator and applier**: validates proposal candidates, then mutates the fixture only after explicit approval.

Claude reasons about feedback, recovery, goal feasibility, and which skill to use. Python enforces structural safety and performs file I/O.

Keep this a thin vertical slice: no database, web framework, model router, live calendar adapter, or persistence layer beyond the existing JSON fixture.

## Tool and mutation flow

1. Load the fixture and inject a testable current date.
2. Ask for feedback interactively. Empty feedback is rejected before an API request.
3. Call Claude with the planning rules and the relevant calendar context.
4. Process Claude tool calls in a bounded loop. Tool handlers create candidate changes in memory only; they never write the fixture.
5. Validate all candidates as a complete proposal. A valid candidate must:
   - affect only an existing `training` event;
   - not modify a past event;
   - start within the next 10 days;
   - not overlap work or personal events after the proposed change;
   - keep start time before end time;
   - use only `move` or `edit` actions.
6. Print Claude's rationale, proposal status, and before/after diff.
7. For a normal proposal, request approval. Only an exact `y` applies the entire validated proposal to `fixtures/calendar.json`; all other responses decline it.
8. For `goal_revision_required`, do not apply changes and ask the user to supply a revised goal in a future interaction.

## Error handling

- Missing `CLAUDE_API_KEY`: stop before an API call with a clear setup message.
- Missing or malformed fixture: stop without writing data.
- Anthropic API error or unexpected tool payload: print a safe error and leave the fixture unchanged.
- Invalid candidate proposal: reject the full proposal, explain the violated rule, and leave the fixture unchanged.
- No changes proposed: show Claude's explanation and do not request approval.

## Tests

Tests use fixture copies and a fake Claude client. They cover:

- declined proposal leaves the fixture byte-for-byte unchanged;
- approved valid move or edit updates only the targeted training event;
- work and personal events cannot be proposed or changed;
- past events and changes outside the 10-day window are rejected;
- overlapping immutable events are rejected;
- a goal-revision result never mutates the fixture;
- API failures and malformed data never mutate the fixture.

## Documentation alignment

Update `AGENTS.md` during implementation to describe Anthropic/Claude instead of OpenAI and the terminal approval workflow.
