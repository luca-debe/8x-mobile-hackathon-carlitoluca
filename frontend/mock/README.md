# Mock data — the frontend/backend contract

Everything here is the boundary between the two halves of the app. Frontend renders straight from these files; backend produces this exact shape.

**`../../shared/contract.ts` is the single source of truth** (plus `../../shared/coach.ts` for the coach turn). All JSON here validates against those. Change a type there deliberately, and tell the other person.

## Files

| File | Owner after hackathon | What it is |
|---|---|---|
| `../../shared/contract.ts` | **both** | TypeScript types. The resolver contract. |
| `../../shared/coach.ts` | **both** | TypeScript types. The coach turn. |
| `user.json` | backend | Profile, preferences, goal, target time, skip budget |
| `plan.json` | backend | 20-week periodized plan. Weeks 12–13 fully populated, others stubbed |
| `calendar.json` | frontend (from `expo-calendar`) | Fixed commitments, 14-day horizon |
| `conflicts.json` | **backend — the seam** | Recorded `POST /resolve` exchanges. Three scenarios |
| `coach.json` | **backend — the second seam** | Recorded `POST /coach` exchanges. Keyword-matched |
| `digests.json` | backend | Bubble row content |
| `insights.json` | either | Derived carousel cards |

## The seams

Two endpoints. Everything AI and solver lives behind them.

```
POST /resolve      # what the app noticed
  → { planId, disruption: { type, sessionId, collidesWith[] }, context: { calendar[], preferences } }
  ← { conflictId, doNothing, options[], revisedTargetSeconds, voice }

POST /coach        # what only the athlete knows
  → { feedback, today }
  ← { status, changes[], message }
```

`/coach` mirrors the backend's `AgentOutcome` (`claude_coordinator.py`): `status` is `proposal`,
`goal_revision_required`, or `no_change`, and `changes[]` are candidates the athlete approves.
Nothing is applied without that approval.

Both have a fixture fallback: if the backend is unreachable the frontend reads `conflicts.json` /
`coach.json` and the demo still runs end to end. Build against the fixture first, swap in the live
endpoint when it exists.

**Audio does not cross either seam.** Speech-to-text runs on the device, so `feedback` is plain text
and the backend cannot tell whether it was spoken or typed. `message` comes back as plain text and is
synthesised on the device. See `../src/voice/`.

## Scenarios in `conflicts.json`

1. **Hero demo** — Tuesday tempo vs the Acme kickoff. Three options, one recommended, do-nothing costs 2:08. This is the pitch.
2. **Dead end** — travel weekend, `options: []`, `revisedTargetSeconds` set. Tests that the UI is honest when nothing works instead of inventing a bad option.
3. **Free move** — one option at `deltaSeconds: 0`. Tests that the UI does not manufacture drama when the fix is genuinely costless.

Build all three. Scenario 2 and 3 are where a demo normally falls apart.

## Conventions

- Timestamps: ISO 8601 with explicit offset. Never bare local time.
- Durations: integer minutes, unless the field name ends in `Seconds`.
- Goal times: integer **seconds**. Never a formatted string — `5340`, not `"1:29:00"`. Formatting is the frontend's job.
- Ids: prefixed and greppable (`ses_`, `evt_`, `cft_`, `opt_`, `dig_`).
- `voice.audioUrl` may be `null`. The frontend renders `voice.script` as a transcript and hides the play control. **Every path must work with audio absent.**

## The one rule that matters

`Mobility` is the axis, not Personal vs Work.

- `FIXED` — a commitment. We never move it, never write to the user's calendar.
- `MOVABLE` — a session. The solver and drag gestures move it, within `constraints`.

A dentist appointment is personal and immovable. A gym session is movable. `source: WORK | PERSONAL` exists only to drive colour and filtering.

## Exchanges in `coach.json`

Matched on a lowercase substring of the athlete's feedback, with a `default` fallback so no input
produces nothing. Crude on purpose — it exists so the demo survives a dead backend, not to imitate
the planner.

1. **`knee`** — an `edit` proposal. Intensity comes out before volume does.
2. **`munich`** — a `move` proposal. Travel, and the only slot that keeps 48h before the long run.
3. **`slept`** — `no_change`. One bad night is noise; not every report needs a plan change.

## Copy rules apply to `voice.script`

Factual. No encouragement, no exclamation marks, no "you've got this". See the Copy rules section of `../SPEC.md`. The script is backend-authored and has to clear the same bar as on-screen text.

The same applies to `CoachOutcome.message` in `coach.json`, which is both spoken and displayed —
`coach/client.test.ts` asserts every recorded message is free of exclamation marks.

## Scenario timeline

Today is **Saturday 1 August 2026, 13:14, Europe/Berlin**. Week 12 of 20. Race is HYROX Berlin on 27 September, target 1:29:00, currently projected 1:29:12.

```
Sat Aug 1   rest day + brunch 11:00        ← today, "Good afternoon, Luca"
Sun Aug 2   16.2km long run 08:00          ← Next Up card
Mon Aug 3   strength 18:30, standup, pipeline review 14:00   ← free-move conflict
Tue Aug 4   tempo 19:00 ✕ kickoff 19:00    ← HERO CONFLICT
Wed Aug 5   recovery 07:00, workshop 13:00–17:00
Thu Aug 6   HYROX sim 18:00, board prep 09:00
Fri Aug 7   strength 18:30, dentist 08:30
Sat Aug 8   flight BER→MUC 17:20
Sun Aug 9   18km long run ✕ wedding        ← DEAD-END CONFLICT
```
