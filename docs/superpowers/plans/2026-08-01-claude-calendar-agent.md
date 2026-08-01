# Claude Calendar Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a uv-managed terminal app that asks for training feedback, gets a Claude proposal, and edits the mock calendar only after a `y` approval.

**Architecture:** The CLI loads the JSON fixture and calls a Claude coordinator. Claude selects proposal tools that collect candidate changes in memory; deterministic Python validates all candidates, renders a diff, and writes the fixture only after explicit approval.

**Tech Stack:** Python 3.12+, uv, Anthropic Python SDK, python-dotenv, pytest, JSON.

## Global Constraints

- Use uv for all dependency management and commands.
- Set `requires-python` to `>=3.12`.
- Read `CLAUDE_API_KEY` from `.env`; do not print it.
- Default to configurable model ID `claude-haiku-4-5-20251001`.
- Claude interprets feedback, reasoning about recovery, goal feasibility, and skill selection.
- Python validates safety and performs all file mutation.
- Only future training events may change; moved starts must be no more than 10 days after injected `today`.
- Only an exact lowercase `y` applies a valid proposal.
- Tests use temporary fixture copies and never write the checked-in calendar.
- Do not introduce a database, web framework, dependency-injection container, model router, live-calendar adapter, or persistence layer beyond `fixtures/calendar.json`.

---

## File Structure

- Modify: `pyproject.toml` — Python floor, dependencies, script entry point, pytest configuration.
- Modify: `.python-version` — pin uv's project interpreter to `3.12`.
- Create: `src/8x_hackathon/models.py` — calendar, proposal, and outcome data structures.
- Create: `src/8x_hackathon/calendar_store.py` — strict JSON load/save functions.
- Create: `src/8x_hackathon/validation.py` — deterministic validation and application.
- Create: `src/8x_hackathon/claude_coordinator.py` — Messages API tool loop and in-memory tool handlers.
- Create: `src/8x_hackathon/cli.py` — interactive input, rendering, approval, and safe errors.
- Create: `tests/conftest.py` and four focused test modules.
- Modify: `AGENTS.md` — Claude provider and terminal-prototype instructions.
- Create: `uv.lock` — uv lockfile.

## Task 1: Set up the Package and Calendar Store

**Files:**
- Create: `src/8x_hackathon/__init__.py`
- Create: `src/8x_hackathon/models.py`
- Create: `src/8x_hackathon/calendar_store.py`
- Create: `tests/conftest.py`
- Create: `tests/test_calendar_store.py`
- Modify: `pyproject.toml`
- Modify: `.python-version`
- Create: `uv.lock`

**Interfaces:**
- `CalendarEvent.from_dict(payload: dict) -> CalendarEvent`
- `CalendarEvent.to_dict() -> dict`
- `load_calendar(path: Path) -> CalendarFixture`
- `save_calendar(path: Path, fixture: CalendarFixture) -> None`

- [ ] **Step 1: Add the uv dependencies and package configuration**

Run:

```bash
uv add anthropic python-dotenv
uv add --dev pytest
```

Update `pyproject.toml` with `requires-python = ">=3.12"`, `8x-hackathon = "8x_hackathon.cli:main"`, and:

```toml
[tool.pytest.ini_options]
testpaths = ["tests"]
```

Set `.python-version` to `3.12`.

- [ ] **Step 2: Write the failing round-trip test**

```python
def test_load_then_save_preserves_calendar_data(fixture_copy: Path) -> None:
    fixture = load_calendar(fixture_copy)
    assert fixture.athlete_goal["eventName"] == "Berlin Marathon"
    assert len(fixture.events) == 94
    save_calendar(fixture_copy, fixture)
    assert json.loads(fixture_copy.read_text())["events"][0]["title"] == "Saturday social event"
```

- [ ] **Step 3: Verify the test fails before implementation**

Run: `uv run pytest tests/test_calendar_store.py::test_load_then_save_preserves_calendar_data -v`

Expected: FAIL during collection because `8x_hackathon` does not exist.

- [ ] **Step 4: Implement the minimum data model and strict store**

```python
@dataclass(frozen=True)
class CalendarEvent:
    id: str
    title: str
    start_time: str
    end_time: str
    description: str
    calendar: str
    run_type: str | None = None
    distance: str | None = None
    pace: str | None = None

@dataclass
class CalendarFixture:
    athlete_goal: dict[str, str]
    events: list[CalendarEvent]
```

`from_dict` requires the common six fixture fields, and also `runType`, `distance`, and `pace` for training events. It raises `ValueError` for malformed input. `to_dict` restores camelCase keys. `load_calendar` parses JSON into a `CalendarFixture`; `save_calendar` serializes it with two-space indentation and a final newline. `fixture_copy` copies `fixtures/calendar.json` into `tmp_path`.

- [ ] **Step 5: Add malformed-training coverage and verify green**

Run: `uv run pytest tests/test_calendar_store.py -v`

Expected: PASS for the round-trip and malformed-training tests.

- [ ] **Step 6: Commit the isolated setup**

```bash
git add .python-version pyproject.toml uv.lock src/8x_hackathon tests/conftest.py tests/test_calendar_store.py
git commit -m "feat: add calendar fixture store"
```

## Task 2: Implement Deterministic Validation and Application

**Files:**
- Modify: `src/8x_hackathon/models.py`
- Create: `src/8x_hackathon/validation.py`
- Create: `tests/test_validation.py`

**Interfaces:**
- `ProposedChange(training_event_id: str, action: str, after: dict[str, str], reason: str)`
- `validate_changes(fixture: CalendarFixture, changes: list[ProposedChange], today: date) -> list[CalendarEvent]`
- `apply_changes(fixture: CalendarFixture, changes: list[ProposedChange], today: date) -> CalendarFixture`

- [ ] **Step 1: Write failing safety tests**

```python
def test_rejects_a_change_to_a_personal_event(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="personal-2026-08-07",
        action="move",
        after={"startTime": "2026-08-08T07:00:00+02:00", "endTime": "2026-08-08T08:00:00+02:00"},
        reason="invalid",
    )
    with pytest.raises(ProposalValidationError, match="training"):
        validate_changes(calendar_fixture, [change], date(2026, 8, 1))

def test_valid_change_updates_only_its_training_event(calendar_fixture: CalendarFixture) -> None:
    change = ProposedChange(
        training_event_id="training-2026-08-04-tempo",
        action="move",
        after={"startTime": "2026-08-03T07:00:00+02:00", "endTime": "2026-08-03T08:05:00+02:00"},
        reason="make room for recovery",
    )
    updated = apply_changes(calendar_fixture, [change], date(2026, 8, 1))
    moved = next(event for event in updated.events if event.id == change.training_event_id)
    assert moved.start_time == "2026-08-03T07:00:00+02:00"
```

- [ ] **Step 2: Verify the tests fail before validation exists**

Run: `uv run pytest tests/test_validation.py -v`

Expected: FAIL with missing `8x_hackathon.validation`.

- [ ] **Step 3: Implement validator and immutable application**

```python
def validate_changes(fixture: CalendarFixture, changes: list[ProposedChange], today: date) -> list[CalendarEvent]:
    by_id = {event.id: event for event in fixture.events}
    validated: list[CalendarEvent] = []
    for change in changes:
        event = by_id.get(change.training_event_id)
        if event is None or event.calendar != "training":
            raise ProposalValidationError("Only existing training events can change")
        candidate = merge_change(event, change)
        validate_time_window(candidate, today)
        validate_no_immutable_overlap(candidate, fixture.events)
        validated.append(candidate)
    return validated
```

`merge_change` allows only `startTime`, `endTime`, `title`, `description`, `runType`, `distance`, and `pace`, and accepts only actions `move` and `edit`. Validate start before end, reject an event in the past, reject a moved start after `today + timedelta(days=10)`, and reject half-open interval overlap with work/personal events. `apply_changes` calls validation first and returns a replacement fixture without mutating its argument.

- [ ] **Step 4: Add edge cases and verify green**

Add one test each for a past event, an eleventh-day move, a work overlap, reversed times, and an unsupported field. Run: `uv run pytest tests/test_validation.py -v`

Expected: PASS for every rejection and the valid application.

- [ ] **Step 5: Commit the validation boundary**

```bash
git add src/8x_hackathon/models.py src/8x_hackathon/validation.py tests/test_validation.py
git commit -m "feat: validate training proposals"
```

## Task 3: Implement the Claude Tool Loop

**Files:**
- Create: `src/8x_hackathon/claude_coordinator.py`
- Create: `tests/test_claude_coordinator.py`

**Interfaces:**
- `ClaudeCoordinator(client).propose(fixture: CalendarFixture, feedback: str, today: date) -> AgentOutcome`
- `AgentOutcome(status: str, changes: list[ProposedChange], message: str)` where status is `proposal`, `goal_revision_required`, or `no_change`.

- [ ] **Step 1: Write the failing native-tool-call test**

```python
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
    outcome = ClaudeCoordinator(client).propose(calendar_fixture, "I missed Tuesday but feel rested.", date(2026, 8, 1))
    assert outcome.status == "proposal"
    assert outcome.changes[0].training_event_id == "training-2026-08-04-tempo"
```

- [ ] **Step 2: Verify the test fails before the coordinator exists**

Run: `uv run pytest tests/test_claude_coordinator.py::test_tool_loop_collects_a_reschedule -v`

Expected: FAIL with missing `8x_hackathon.claude_coordinator`.

- [ ] **Step 3: Implement the bounded coordinator**

Define `MODEL = "claude-haiku-4-5-20251001"` and `MAX_TOOL_ROUNDS = 3`. The production client factory must call `load_dotenv()`, read `CLAUDE_API_KEY`, raise `ConfigurationError` if absent, and call `Anthropic(api_key=api_key)`.

Pass the goal, feedback, current date, and only calendar events in the 10-day window to the Messages API. The system prompt must forbid modifications to work/personal/past entries and require `request_goal_revision` when the goal is not credible. Supply `propose_reschedule`, `propose_training_session_edit`, and `request_goal_revision` tool schemas. Tool handlers build `ProposedChange` values in memory and return tool-result messages; they never call `save_calendar`.

Return `no_change` for text-only responses, `goal_revision_required` with zero changes after that tool, and `proposal` after change tools. Reject blank feedback, unknown tool names, malformed tool input, and more than three rounds with `CoordinatorError`.

- [ ] **Step 4: Add behavior cases and verify green**

Add fake-client tests for session editing, goal revision, text-only no change, unknown tools, blank feedback, and the configured model ID. Run: `uv run pytest tests/test_claude_coordinator.py -v`

Expected: PASS without any fixture write.

- [ ] **Step 5: Commit the Claude boundary**

```bash
git add src/8x_hackathon/claude_coordinator.py tests/test_claude_coordinator.py
git commit -m "feat: add Claude proposal coordinator"
```

## Task 4: Implement the CLI Approval Gate and Documentation Update

**Files:**
- Create: `src/8x_hackathon/cli.py`
- Create: `tests/test_cli.py`
- Modify: `AGENTS.md`

**Interfaces:**
- `run_session(input_fn, output_fn, coordinator, fixture_path: Path, today: date) -> int`
- `main() -> None`

- [ ] **Step 1: Write failing decline and approval tests**

```python
def test_declining_a_proposal_does_not_write_the_fixture(fixture_copy: Path) -> None:
    before = fixture_copy.read_bytes()
    result = run_session(answers("Training was too hard.", "n"), messages.append, ProposalCoordinator(valid_move), fixture_copy, date(2026, 8, 1))
    assert result == 0
    assert fixture_copy.read_bytes() == before

def test_approving_a_proposal_writes_the_fixture(fixture_copy: Path) -> None:
    result = run_session(answers("Training was too hard.", "y"), lambda _: None, ProposalCoordinator(valid_move), fixture_copy, date(2026, 8, 1))
    assert result == 0
    assert "2026-08-03T07:00:00+02:00" in fixture_copy.read_text()
```

- [ ] **Step 2: Verify the tests fail before the CLI exists**

Run: `uv run pytest tests/test_cli.py -v`

Expected: FAIL with missing `8x_hackathon.cli`.

- [ ] **Step 3: Implement the interactive flow**

```python
feedback = input_fn("How did training go today? ").strip()
if not feedback:
    output_fn("Feedback cannot be empty.")
    return 2
fixture = load_calendar(fixture_path)
outcome = coordinator.propose(fixture, feedback, today)
output_fn(outcome.message)
if outcome.status != "proposal":
    return 0
if input_fn("Apply proposal? [y/N] ").strip() != "y":
    output_fn("Declined. Calendar unchanged.")
    return 0
save_calendar(fixture_path, apply_changes(fixture, outcome.changes, today))
output_fn("Applied approved training changes.")
return 0
```

Render each proposed before/after change before prompting. `main()` uses `Path("fixtures/calendar.json")`, `date.today()`, and a production coordinator. It catches configuration, API, validation, JSON, and I/O exceptions; prints a clear error; and never writes on an error.

Update `AGENTS.md` to replace OpenAI-specific text with Anthropic/Claude, identify `CLAUDE_API_KEY`, name the configurable Haiku default, and describe the terminal `y/n` approval flow. Retain all existing product rules.

- [ ] **Step 4: Add failure cases and verify all tests green**

Add tests for empty feedback, goal revision bypassing the approval prompt, a malformed proposal preserving bytes, and a coordinator failure preserving bytes. Run:

```bash
uv run pytest tests/test_cli.py -v
uv run pytest -v
```

Expected: PASS with only temporary fixture writes.

- [ ] **Step 5: Smoke-test the command with a declined proposal**

Run `uv run 8x-hackathon`, enter feedback, and reply `n`. Then run `git diff -- fixtures/calendar.json`; expected output is empty.

- [ ] **Step 6: Commit the CLI and documentation**

```bash
git add AGENTS.md src/8x_hackathon/cli.py tests/test_cli.py docs/superpowers/specs/2026-08-01-claude-calendar-agent-design.md
git commit -m "feat: add interactive training planner"
```

## Plan Self-Review

- Spec coverage: Task 1 supplies uv and strict fixture I/O; Task 2 supplies deterministic safety and mutation; Task 3 supplies Claude reasoning and skill selection; Task 4 supplies the interactive approval flow, error boundaries, and documentation alignment.
- Placeholder scan: every task has file paths, interfaces, a failing test, a test command, concrete implementation behavior, and a green verification command.
- Type consistency: `CalendarFixture`, `CalendarEvent`, `ProposedChange`, `AgentOutcome`, and injected `today: date` are defined before each downstream consumer.
