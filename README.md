# Cadence

Adaptive marathon training for people whose calendars fight back.

The app treats your work calendar as a hard constraint and your training plan
as movable, then prices every disruption in the only currency that matters:
your goal time.

```
Tuesday's tempo  →  collides with the Acme kickoff (06:30–09:00)

  Target 3:15:00        →  3:19:15 if dropped

  Wed 06:00   full session   3:15:42   +0:12   mobility moves to the evening
  Thu 06:00   full session   3:16:08   +0:38   displaces Thursday's easy run
  Tue 19:45   80% session    3:16:42   +1:12   straight after a ten-hour day
  Skip it     —              3:19:15   +3:45   2 skips remaining
```

## Layout

| | |
|---|---|
| `backend/` | Python / uv. Claude calendar agent, planner tools, fixtures. |
| `frontend/` | Expo / React Native. Dark-first, iOS-targeted. |
| `shared/` | The contract. Belongs to neither half. |

## The seam

One boundary between the two halves:

```
POST /resolve
  → { planId, disruption: { type, sessionId, collidesWith[] }, context }
  ← { conflictId, doNothing, options[], revisedTargetSeconds, voice }
```

`shared/contract.ts` is the single source of truth for that shape. Change it
deliberately and tell the other person.

`shared/wire.ts` describes what the backend emits *today*, which is not yet the
contract. `frontend/src/integration/calendarAdapter.ts` bridges the gap. Both
are meant to shrink.

Until `POST /resolve` exists the frontend runs off recorded fixtures in
`frontend/mock/conflicts.json`, so the app is fully demoable with the backend
absent. Point `baseUrl` in `frontend/src/runtime/store.ts` at the real endpoint
and nothing else changes.

## Running the frontend

```bash
cd frontend && npm install && npx expo start
```

Scan the QR with Expo Go. Simulator needs Xcode and an accepted licence
(`sudo xcodebuild -license accept`); Expo Go on a real phone needs neither, and
is the only way to feel the haptics.

```bash
cd frontend && npm test && npx tsc --noEmit
```

## Running the backend

```bash
cd backend && uv run 8x-hackathon
```

Needs `CLAUDE_API_KEY` in `backend/.env`. This repo is public — never commit it.

## What is still open

- `POST /resolve` does not exist yet; the backend is a terminal CLI.
- The backend computes no goal-time pricing. Every option needs
  `projectedTimeSeconds` and `deltaSeconds`, plus a `doNothing` block. The
  frontend currently derives these locally with a documented heuristic
  (`frontend/src/plan/projection.ts`).
- The backend returns one proposal; the sheet renders two to three ranked
  options with one marked recommended.
- Training events carry no `load`, `goalContribution` or `constraints`, so the
  adapter synthesises them in `SESSION_DEFAULTS`.
