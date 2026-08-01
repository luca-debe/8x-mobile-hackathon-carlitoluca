# Cadence — Frontend Spec

> Working codename. Rename before demo.
> Status: ready-for-agent. No issue tracker configured in this repo, so this spec lives on disk.
> Stack: Expo (React Native), Expo Router, New Architecture on.

---

## Problem Statement

I work a demanding job and I have a real athletic goal — a HYROX or a marathon with a target time, not a vague "get fitter". Hitting that time needs a structured, periodized plan. But every plan I have ever used is a static PDF or a rigid app schedule that assumes my life is empty.

So the plan and my life collide, constantly. A client call lands on my tempo run. A trip kills my long-run Saturday. Two late nights in a row and Wednesday's intervals are gone.

When that happens I get nothing useful. The app either silently marks the session missed, or it nags me with a cheerful notification, or it tells me to "skip or add to this week" with no idea which choice is right. Nobody tells me the thing I actually need to know: **does this still work? Am I still going to hit my time?**

So I do the maths in my head, badly, and either overtrain to compensate or quietly give up on the target. The plan stops being a plan and becomes a source of guilt.

## Solution

An app that treats your work calendar as a **hard constraint** and your training plan as a **movable, continuously re-solved** thing — and that prices every disruption in the only currency you care about: **your goal time**.

When a conflict appears, you do not get a nag. You get a decision:

```
Tuesday tempo  →  collides with Kickoff call (19:00–20:30)

  Target 1:29:00  →  1:31:20 if dropped

  A  Thu 06:30    full session    1:29:00    costs Sat long-run quality
  B  Wed 21:00    80% session     1:29:40    holds the week
  C  Drop it      —               1:31:20    2 skips left before 1:30 goes
```

Three properties make this a different product rather than another calendar:

1. **Every option is priced in goal time.** Not "you missed a workout" — "this costs you 2:20".
2. **Zero manual logging.** Work calendar in, completed sessions in from Health/Strava. You never type anything after setup. Manual logging burden is the single most-cited churn cause in the category; we design it out rather than mitigating it.
3. **Factual voice, never coddling.** No "Be kind to yourself today!". The most emotionally charged wearable complaint we found in the last 30 days was users hating exactly that tone. We state facts and consequences and let the adult decide.

## User Stories

### Onboarding and goal setup

1. As a time-poor athlete, I want to pick my race type (HYROX, Marathon, Half, 10K) in one tap, so that setup does not feel like a form.
2. As an athlete with a specific ambition, I want to enter a target finish time, so that the app has a concrete objective to defend.
3. As a user, I want to enter my race date, so that the app can build a periodized plan backwards from it.
4. As a user, I want to state how many days a week I can realistically train, so that the plan is not fantasy from day one.
5. As a user, I want to state my typical earliest and latest training windows on weekdays vs weekends, so that the solver never proposes a 05:00 session I would never do.
6. As a user, I want to grant read-only access to my work calendar during onboarding, so that my first generated plan already routes around my real commitments.
7. As a privacy-conscious user, I want to see plainly that calendar access is read-only and that event titles never leave my device unless I opt in, so that I trust connecting my work account.
8. As a user, I want to see my generated plan and its projected finish time immediately after setup, so that I know whether the goal is realistic before I commit.
9. As a user whose target is unrealistic for the time available, I want the app to tell me so with a concrete alternative time, so that I do not train for twelve weeks toward a number I was never going to hit.
10. As a returning user, I want to skip straight past onboarding, so that opening the app is instant.

### Today screen — the daily surface

11. As a user opening the app, I want a row of digest bubbles at the top, so that I can catch up on briefs without leaving the home screen.
12. As a user, I want unread bubbles visually distinct from read ones via an accent ring, so that I can see at a glance what is new.
13. As a user, I want the current date and weekday displayed prominently, so that I am oriented instantly.
14. As a user, I want a time-aware greeting ("Good morning, Luca" / "Good afternoon" / "Good evening"), so that the app feels present rather than generic.
15. As a user, I want the greeting to be a greeting and nothing more — no motivational quote, no encouragement, no exclamation marks — so that the app respects me.
16. As a busy user, I want to see exactly one thing below the greeting: my next upcoming item, so that the home screen answers "what now?" without me scrolling or deciding.
17. As a user, I want that Next Up card to show whether the item is training or a commitment, when it starts, how long it takes, and where, so that I need no second screen to act.
18. As a user whose next item is a training session, I want to see the session's role in the plan (long run, tempo, intervals), so that I know whether it matters.
19. As a user, I want a countdown on the Next Up card when the item starts within two hours, so that urgency is visible without a notification.
20. As a user, I want the Next Up card to become the conflict-resolution entry point when the next session is in conflict, so that problems surface where I am already looking.
21. As a user who has finished everything today, I want an explicit "done for today" state rather than an empty screen, so that I get closure.
22. As a user on a rest day, I want a distinct, calm rest-day treatment, so that rest reads as part of the plan rather than an absence of one.
23. As a user, I want rest-day copy to state why the rest exists in plan terms ("48h before Sunday's long run"), so that it is information, not reassurance.
24. As a user, I want a week strip at the top showing all seven days with coloured dots per scheduled discipline, so that I can read my week without navigating.
25. As a user, I want today and my selected day to be visually distinct from each other, so that I never lose my place.
26. As a user, I want to drag the week strip down to expand it into a month, so that zooming out is a gesture and not a menu.
27. As a user, I want a persistent goal ring in the header showing progress through the plan, so that the objective is always in view.
28. As a user, I want to tap the header to jump to the full plan view, so that the ring is a control and not decoration.
29. As a user, I want the header to collapse smoothly as I scroll, so that content gets the screen when I am reading.
30. As a user, I want horizontally scrolling insight cards (week completion, weekly distance, days to race, current projected time), so that I can glance at status without a dashboard screen.

### Week view — fixed vs movable

31. As a user, I want a time-gridded week view showing work commitments and training sessions together, so that I see one life instead of two calendars.
32. As a user, I want fixed commitments rendered visually recessive (muted, no accent bar), so that my eye goes to the things I can act on.
33. As a user, I want movable training sessions rendered with a discipline-coloured accent bar and full contrast, so that the actionable items dominate.
34. As a user, I want to filter the week to Training only, Work only, or Everything, so that I can focus without losing the combined default.
35. As a user, I want Everything to be the default view, so that the app's whole premise — one integrated life — is what I see first.
36. As a user, I want to long-press and drag a training session to a new slot, so that rescheduling is direct manipulation and not a form.
37. As a user, I want a haptic tick when I pick a block up, so that the gesture confirms itself physically.
38. As a user dragging a block, I want invalid slots to dim and valid slots to show a ghost outline, so that the constraints are visible while I decide.
39. As a user, I want the block to snap to 15-minute increments with a haptic, so that placement feels precise rather than fiddly.
40. As a user, I want to see the goal-time consequence of my drag update live as I move the block, so that I understand the cost before I commit.
41. As a user who drops a block somewhere invalid, I want a warning haptic and a spring back to origin, so that the app never silently accepts a broken plan.
42. As a user, I want tapping any block to open its detail sheet, so that depth is one tap away everywhere.
43. As a user, I want to mark a session complete from its detail sheet, so that I can correct auto-detection when it is wrong.
44. As a user, I want completed sessions rendered as visually settled (filled, checked, desaturated), so that progress is legible at a glance.

### Conflict resolution — the core mechanic

45. As a user whose calendar just changed, I want conflicts detected automatically, so that I never discover a collision by missing a session.
46. As a user, I want a conflict presented as a decision sheet with two to three concrete options, so that I am choosing rather than problem-solving.
47. As a user, I want each option labelled with its new slot, its session fidelity (full or reduced), and its resulting projected time, so that the tradeoff is explicit.
48. As a user, I want the "do nothing" cost shown as prominently as the alternatives, so that inaction is priced rather than free.
49. As a user, I want the recommended option visually marked, so that I can accept the default in one tap when I am busy.
50. As a user, I want each option's second-order effects named ("costs Saturday long-run quality"), so that I am not trading one problem for a hidden one.
51. As a user, I want to see how many further skips my target can absorb, so that I understand my remaining margin.
52. As a user, I want the projected-time number to animate as a rolling counter when it changes, so that the consequence registers emotionally, not just numerically.
53. As a user, I want to accept an option with one tap and see the calendar update instantly, so that resolution is not a multi-step flow.
54. As a user, I want to undo a resolution from a toast, so that a mis-tap is cheap.
55. As a user, I want to dismiss a conflict and resolve it later, so that the app does not block me at a bad moment.
56. As a user, I want to hear the resolution spoken aloud, so that I can process it while commuting or cooking.
57. As a user, I want voice to be strictly opt-in per interaction, so that the app never speaks unprompted.
58. As a user, I want to see the spoken script as text simultaneously, so that voice is an accessibility affordance rather than a replacement.
59. As a user in a no-window week, I want to be told plainly that no option preserves the target and be offered a revised target, so that the app is honest instead of optimistic.

### Plan view — the long horizon

60. As a user, I want a month/phase view showing build, peak, taper, and race day, so that I understand the shape of my training.
61. As a user, I want the current week highlighted within its phase, so that I know where I am in the arc.
62. As a user, I want to see my projected finish time trend over the plan, so that I can tell whether I am converging on or drifting from the target.
63. As a user, I want to see days remaining until race day, so that the deadline stays real.
64. As a user, I want to tap any future week to preview its sessions, so that I can plan ahead around known travel.

### Data ingestion and trust

65. As a user, I want completed workouts pulled automatically from Apple Health, so that I never log a session by hand.
66. As a user, I want auto-detected sessions matched against my plan, so that a run I did is credited to the session it satisfies.
67. As a user, I want to correct a bad auto-match in one tap, so that wrong data does not poison my projection.
68. As a user, I want to see what the projection is based on, so that I can trust the number rather than take it on faith.
69. As a user, I want the app to work offline for viewing and local rescheduling, so that a bad connection never blocks me.
70. As a user, I want a clear degraded state when the resolver is unavailable rather than a spinner, so that I know whether to wait.

### Craft and feel

71. As a user, I want every state change confirmed by an appropriate haptic, so that the app feels physical.
72. As a user, I want all animation to be spring-based rather than linear, so that motion feels natural rather than mechanical.
73. As a user, I want skeleton loaders that match the final layout exactly, so that content never jumps.
74. As a user, I want my actions applied optimistically, so that I never wait on a network round trip.
75. As a user, I want the app to be dark-first and legible in bright sunlight, so that it works where I actually train.
76. As a user with accessibility needs, I want full screen-reader labels, Dynamic Type support, and a reduced-motion path, so that the app is usable.
77. As a user, I want tap targets no smaller than 44pt, so that I can hit them while walking.

## Implementation Decisions

### Architecture and the seam

**One seam: a single resolver endpoint.** The frontend owns rendering, gesture, local plan state, and optimistic updates. Everything else — plan generation, the constraint solver, goal-time projection, LLM reasoning — lives behind one boundary.

```
POST /resolve
  → { plan, calendar, disruption, preferences }
  ← { options[], doNothing, voice }
```

Rationale: it is the highest seam available, it lets frontend and backend proceed fully in parallel, and it makes the entire backend swappable for a JSON fixture. `mock/conflicts.json` is a recorded response of exactly this shape, so the frontend is buildable and demoable with the backend absent.

**A second seam: the coach turn.** `/resolve` handles what the app noticed. It has no way to carry what only the athlete knows — a sore knee, an unlogged trip — so that gets its own endpoint, shaped around the backend's existing Claude tool loop rather than bolted onto the resolver.

```
POST /coach
  → { feedback, today }
  ← { status, changes[], message }
```

`status` is `proposal`, `goal_revision_required`, or `no_change`; `changes[]` are candidate calendar edits the athlete then approves. Nothing is applied without that approval, which is the backend's own rule carried into the UI. `mock/coach.json` records responses of this shape.

**Audio does not cross either seam.** Speech-to-text runs on the device, because that is where the audio is; `feedback` arrives as plain text and the backend cannot tell whether it was spoken or typed. `message` comes back as plain text and is synthesised on the device too. See § Voice below.

The contract is defined in `shared/contract.ts` and `shared/coach.ts`. Those files are the single source of truth for both sides. Change them deliberately and tell the other person.

### Core domain model

The load-bearing distinction is **not Personal vs Work**. It is **Fixed vs Movable**.

A dentist appointment is personal and immovable. A gym session is movable within constraints. The solver only cares about mobility, so mobility is the axis in the data model; Personal/Work is a `source` field that drives colour and filtering only.

```ts
type Mobility = 'FIXED' | 'MOVABLE'

// Commitment  — Mobility.FIXED   — from the user's calendar, never moved by us
// Session     — Mobility.MOVABLE — from the plan, moved by the solver or by drag
```

Every `Session` carries a `constraints` object (`minHoursFromHardSession`, `requiresLocation`, `earliestStart`, `latestEnd`, `minDurationMinutes`). The frontend reads these to render valid/invalid drop zones during drag without a network call. The backend uses the same fields authoritatively. This is why local drag feels instant and still respects real rules.

### Modules

- **`calendar/`** — WeekStrip, WeekGrid, MonthSheet, DayDetail. Owns the time-grid geometry and the drag system. The WeekGrid is custom-built on Reanimated; no off-the-shelf calendar library does draggable time-blocked weeks well enough, and this component is the differentiator rather than boilerplate.
- **`plan/`** — plan state, session status transitions, local constraint evaluation, optimistic reschedule with rollback.
- **`resolve/`** — the single API client. Wraps `/resolve`, handles the fixture fallback, owns retry and degraded state.
- **`insights/`** — projection ring, countdown, distance and completion cards. Pure presentational, fed by plan state.
- **`digest/`** — bubble row and the full-screen digest reader. Mock-fed for the hackathon.
- **`voice/`** — ElevenLabs synthesis and transcription, playback, opt-in gating. Calls ElevenLabs from the device in `DIRECT` mode, or through our backend in `PROXY` mode; degrades to transcript-only when neither is configured. Plays `VoicePayload.audioUrl` as-is when the backend pre-rendered it.
- **`coach/`** — the `POST /coach` client and the turn state machine that joins the microphone, the seam, and the reply. The keyboard reaches the same `submit`, so voice is never required.
- **`design/`** — tokens, typography, motion configs, haptic map. Everything visual imports from here; no hardcoded colours in feature code.

### Stack

| Layer | Choice | Why |
|---|---|---|
| Runtime | Expo, New Architecture | Native gestures and haptics; QR demo on a judge's phone |
| Routing | Expo Router | File-based, typed, deep-linkable |
| Styling | NativeWind | Tailwind vocabulary, tokens stay centralised |
| Animation | Reanimated + Gesture Handler | UI-thread animation; the drag must not drop frames |
| Lists | FlashList | Month view and activity history |
| State | Zustand | Plan state is small and mostly local; Redux is overkill |
| Native | expo-calendar, expo-haptics, expo-audio, expo-file-system | Read-only calendar, haptic map, voice playback and recording, audio cache |

### Voice

**Three modes, resolved from the environment** (`src/voice/config.ts`). A proxy URL puts the app in `PROXY` mode and the key stays server-side; a key alone puts it in `DIRECT` mode and the key ships in the bundle; neither gives `DISABLED`. The proxy wins whenever both are set, so the safer transport is chosen by configuration rather than by remembering to unset the key.

`DIRECT` is the hackathon default because it needs nothing from the backend. It is not safe for a real key — anything `EXPO_PUBLIC_*` is readable by anyone who unzips the app. `PROXY` expects `POST /voice/tts` and `POST /voice/stt`. See `.env.example`.

**`DISABLED` is a supported state, not a broken one.** Story 58 makes voice an accessibility affordance rather than a channel of its own, so every script renders as text regardless. Only the play control appears and disappears. An unconfigured, expired, or rate-limited key costs the audio and nothing else.

**Nothing plays unprompted.** Story 57 is enforced structurally: `useCoachSpeech` has no autoplay path, and the spoken and written words come from the same string so they cannot drift.

**Transcription is shown before it is acted on.** The athlete sees what was heard before a plan changes because of it — "felt off" misheard as "felt fine" is a plan change nobody asked for.

### Design system

Dark-first. Light mode is out of scope for the hackathon.

**Colour**

```
bg/base          #0B0E14
bg/surface       #151A23
bg/elevated      #1D2430
border/hairline  rgba(255,255,255,0.08)

text/primary     #F2F5F9
text/secondary   #8A93A3
text/tertiary    #5A6273

accent/goal      #2DD4BF   goal ring, primary progress

discipline/run       #5B8DEF
discipline/strength  #F5A524
discipline/hyrox     #A78BFA
discipline/mobility  #4ADE80
source/work          #6B7280   deliberately muted — work is background
source/personal      #22D3EE

state/onTrack    #34D399
state/compromise #FBBF24
state/atRisk     #F87171
```

Work is grey on purpose. The user cannot move it, so it should not compete for attention.

**Type** — system font (SF Pro / Roboto), tight tracking on large sizes.

```
display   34/40  -0.5  700
title1    28/34  -0.3  700
title2    22/28  -0.2  600
headline  17/22  -0.1  600
body      16/22   0    400
callout   15/20   0    400
subhead   13/18   0    500
caption   12/16  +0.6  500  uppercase (section labels)
```

**Spacing** — 4pt grid. Screen gutter 20. Card padding 16–20. Section gap 32. Dividers inset 20, hairline only.

**Radii** — card 20, inner element 12, pill 999, bubble fully round.

**Depth** — elevation by surface lightness, not shadow. One exception: a dragged block gets a real shadow, because it is genuinely lifted.

**Motion** — spring only. Linear easing is banned outside opacity fades.

```
spring/standard  damping 18  stiffness 220  mass 1     screen and sheet transitions
spring/snappy    damping 22  stiffness 380  mass 0.8   drag snap, press feedback
spring/sheet     damping 20  stiffness 200  mass 1     bottom sheets
fade             180ms ease-out                        opacity only
```

**Haptics**

| Trigger | Haptic |
|---|---|
| Day tap, filter change | `selectionAsync` |
| Drag pickup | `selectionAsync` |
| Snap to valid slot | `impactAsync(Light)` |
| Resolution option chosen | `impactAsync(Medium)` |
| Session marked complete | `notificationAsync(Success)` |
| Drop on invalid slot | `notificationAsync(Warning)` |

### Signature interactions

These are what separate this from a competent calendar. Build them properly or cut the feature.

**Drag-to-reschedule.** Long-press 180ms → block scales to 1.03, gains shadow, haptic tick. Invalid slots drop to 30% opacity; valid slots show a dashed ghost outline. The projected-time delta pinned to the drag updates live. Snap on 15-min increments with a light haptic. Invalid drop → warning haptic, spring back to origin. Runs entirely on the UI thread.

**The rolling projected time.** When the number changes it rolls digit by digit over ~600ms rather than cutting. This is the emotional centre of the product; the animation is what makes a number feel like a consequence.

**Scroll-linked header.** Week strip compresses from 88pt to 44pt as you scroll, goal ring shrinks and moves inline with the title, hairline border fades in at the collapse threshold. Driven by scroll offset, interpolated on the UI thread — not a scroll listener with `setState`.

**Pull-to-refresh.** The goal ring fills as you pull, snaps to true progress on release. The refresh affordance *is* the goal indicator.

**Conflict sheet entrance.** Detented bottom sheet. Options stagger in at 40ms intervals with `spring/sheet`. The do-nothing cost animates in last, after the alternatives — you read the escape routes before the price of standing still.

### Screen anatomy — Today

Top to bottom. The discipline here is that **the screen answers exactly one question: what now?** Everything below the Next Up card is optional reading.

```
┌─────────────────────────────────────────┐
│  ⬤ avatar   🔔        ◐ Week 12/20 ▾   │  sticky header, 88pt → 44pt on scroll
│  MON TUE WED THU FRI SAT SUN            │  week strip
│   27  28  29  30  31 [1]  2             │  today = filled, selected = white
│   ••      ••   •      •  ·  ·           │  discipline dots
├─────────────────────────────────────────┤
│  ◯    ◯    ◯    ◯                       │  digest bubbles, h-scroll
│ Today Conf Wk12 57d                     │  unread = animated gradient ring
├─────────────────────────────────────────┤
│  SATURDAY, 1 AUGUST                     │  caption, tertiary, uppercase
│  Good afternoon, Luca                   │  title1, primary. nothing after it.
├─────────────────────────────────────────┤
│  NEXT UP                                │  caption label
│  ┌───────────────────────────────────┐  │
│  │▌ 16.2km Long Run              ○   │  │  ← the hero. exactly one item.
│  │  Tomorrow 08:00 · 1h20m           │  │
│  │  Long Run · Zone 2, last 3km RP   │  │
│  └───────────────────────────────────┘  │
├─────────────────────────────────────────┤
│  MY INSIGHTS                    EXPAND ›│  h-scroll carousel
│  [projection] [week] [distance] [57d]   │
├─────────────────────────────────────────┤
│  WEEK 12 OVERVIEW                     › │  segmented progress
└─────────────────────────────────────────┘
       ▁▁▁▁▁ Record workout ▁▁▁▁▁            floating pill CTA
  ☀ Today   Plan   Activities   Community
```

**Bubbles.** Horizontal scroll, 64pt circles, 12pt gap. Unread carry a 2pt gradient ring using `accentGradient` from `digests.json`, slowly rotating (8s linear loop — the one permitted linear animation, because it is ambient rather than responsive). Read bubbles get a static hairline ring at 20% opacity. Tap opens a full-screen reader with the headline, body, and a play control when `voice.audioUrl` is non-null. Mock-fed from `digests.json` for the hackathon.

**Greeting block.** Date line in `caption` uppercase tertiary. Greeting in `title1` primary. Boundaries: `<12:00` morning, `<18:00` afternoon, else evening. Nothing else in this block — no quote, no stat, no encouragement. This is the highest-risk place for the app to sound like every other fitness app, so it stays bare.

**Next Up.** One item. Whichever comes first chronologically from now — session or commitment. Left accent bar in the discipline colour (4pt, full height, rounded). Title in `title2`. Relative day ("Tomorrow", "Today", weekday name beyond that) plus time and duration in `body` secondary. Session subtitle carries the plan role. Tap-and-hold scales to 0.98 on `spring/snappy`.

Three variants:
- **Normal** — as drawn, with a completion circle at top right.
- **Conflicted** — accent bar switches to `state/atRisk`, a cost row appears (`1:29:12 → 1:31:20`), and the card's primary action becomes *Resolve*, opening the conflict sheet. Conflicts surface where the user is already looking; no separate inbox.
- **Rest day** — full-bleed gradient card, no accent bar, states the plan reason: `Rest. 48h before Sunday's long run.` Not a mood.

**Done state.** When nothing remains today, the Next Up slot becomes a single settled line — `Week 12 · 5 of 6 done` — rather than an empty container or a congratulation.

### Copy rules

Non-negotiable, and the reason the product feels adult.

- State facts and consequences. Never encouragement.
- Banned: exclamation marks, "you've got this", "amazing work", "gift of a rest day", "let's keep your progress going".
- Rest days state their plan reason: "Rest. 48h before Sunday's long run." Not "Recovery fuels success!"
- Missed sessions state their cost: "Tempo missed. Projection 1:29:00 → 1:31:20." Not "Don't worry, it happens."
- Greeting is a greeting. "Good morning, Luca." Full stop. Nothing after it.
- Voice scripts follow identical rules. The `voice.script` field is written by the backend and must pass the same bar.

### API contract

Full types in `shared/contract.ts` (and `shared/coach.ts` for the coach turn). Shape:

```
POST /resolve
  request  { planId, disruption: {type, sessionId, collidesWith[]}, context: {calendar[], preferences} }
  response { conflictId, doNothing: {projectedTimeSeconds, deltaSeconds, skipBudgetRemaining},
             options: Option[], voice: {script, audioUrl, durationMs} }
```

`voice.audioUrl` may be `null` — the frontend renders the transcript and hides the play control. Voice is additive; the product works fully without it.

All times are ISO 8601 with explicit offset. All durations are integers. Goal times are `targetTimeSeconds`, never formatted strings — formatting is a frontend concern.

## Testing Decisions

A good test here asserts external behaviour a user could observe. It does not assert that a hook was called, that state has a shape, or that a component rendered a particular child.

**What gets tested**

- **Constraint evaluation (`plan/`)** — pure functions, the highest-value tests in the codebase. Given a session with constraints, a calendar, and a candidate slot, is the slot valid? Table-driven, no rendering. This is the logic the drag UI depends on and it must be right.
- **Optimistic reschedule with rollback (`plan/`)** — apply a move, have the resolver reject it, assert the plan returns to its prior state and a toast is surfaced.
- **Resolver client (`resolve/`)** — MSW-intercepted. Assert fixture fallback on network failure and correct degraded state, not that `fetch` was called.
- **Conflict sheet (`calendar/`)** — React Native Testing Library. Render with a fixture conflict, assert the do-nothing cost and every option's projected time are present and that choosing one emits the right resolution. Query by accessible text, never by test ID where text exists.
- **Time-aware greeting** — trivial pure function, but it has three branches and a boundary at each. Test it.

**What does not get tested**

Animation timing, spring physics, haptic invocation, and drag gesture mechanics are verified by hand on device. Automated tests for these are expensive, brittle, and prove nothing a human eye would not catch faster.

**Prior art** — none; this is a greenfield repo. Establish the pattern with the constraint-evaluation suite first and let the rest follow it.

## Out of Scope

- Light mode
- Authentication and multi-user accounts — single hardcoded local user
- Real plan generation — `mock/plan.json` is the plan for the hackathon
- Calendar write-back — read-only, always
- Strava, Garmin, Whoop integrations — Apple Health only, and stubbed if time runs short
- Social, community, leaderboards, streaks, badges
- Push notifications — conflicts surface in-app
- Android-specific polish — build and demo on iOS
- Nutrition, sleep, HRV, recovery scoring
- Onboarding beyond a hardcoded happy path
- Offline write queue — offline is read-and-local-edit only
- Localisation — English only, though the team is German-speaking

## Further Notes

**Saturation warning, taken seriously.** Four "AI fitness coach" Show HN launches shipped in the last 30 days, plus an indie iOS app whose stated origin was "frustrated switching between apps to track workouts". Generic AI coaching and fitness-data aggregation are the two most crowded squares on the board. The only thing that makes this project distinct is the **priced tradeoff** — goal-time cost attached to every option. If build time gets tight, cut insights, cut the month view, cut voice. Do not cut the projected-time delta. It is the product.

**Voice is a bonus, not a dependency.** ElevenLabs makes the demo memorable but every path must work with `audioUrl: null`. Wire the transcript first and the audio second. This holds in both directions: the coach's mic is additive, and the keyboard reaches the same code path.

**Runna as reference.** Visual language borrowed deliberately: sticky header with goal ring, week strip with discipline dots, horizontal insight carousels, left-accent-bar session cards, floating primary CTA. Voice deliberately rejected — see Copy rules.

**What the research actually supports, and what it does not.** Community evidence directly backs the target user ([r/xxfitness, "I'm having trouble balancing work and health"](https://www.reddit.com/r/xxfitness/comments/1v90ozh/im_having_trouble_balancing_work_and_health_how/), 110 comments), the zero-logging constraint (manual logging is a top-cited churn driver; ~80% of fitness apps lose users by day 30 and 46.8% of paying subscribers churn within 90 days), and the anti-coddling copy rules (the [most charged wearable thread in the window](https://www.reddit.com/r/ouraring/comments/1vccw2w/be_kind_to_yourself_today_etc/) is about exactly this). The premise that "training plans are too static" did **not** surface in the 30-day corpus — it is a reasonable inference from the founder's own experience, not a validated finding. Do not present it as research-backed in the pitch.

**Open question for the backend owner.** Is `projectedTimeSeconds` a real model output or a plausible-looking heuristic for the demo? Either is fine, but the frontend renders it as authoritative and the pitch leans on it entirely, so both of us need to know which it is before we present.
