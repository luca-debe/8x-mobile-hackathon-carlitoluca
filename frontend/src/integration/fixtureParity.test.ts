import { readFileSync } from 'node:fs'
import path from 'node:path'
import frontendCopy from './__fixtures__/backendCalendar.json'
import type { BackendCalendar } from '@shared/wire'

/**
 * The frontend seeds itself from a COPY of `backend/fixtures/calendar.json`.
 *
 * The copy exists so the frontend builds and bundles standalone: Metro would
 * otherwise need the backend directory on its watch list, which couples the
 * app bundle to a Python project it has no other reason to know about.
 *
 * The cost of a copy is drift, so this test is the thing that makes the copy
 * safe. If Carlo changes his fixture and nobody re-copies it, the app quietly
 * demos against stale data — a failing test here is the only warning.
 *
 * To refresh:
 *   cp backend/fixtures/calendar.json \
 *      frontend/src/integration/__fixtures__/backendCalendar.json
 */

// src/integration -> src -> frontend -> repo root
const BACKEND_FIXTURE = path.resolve(
  __dirname,
  '../../../backend/fixtures/calendar.json',
)

describe('backend calendar fixture parity', () => {
  const backend = JSON.parse(
    readFileSync(BACKEND_FIXTURE, 'utf8'),
  ) as BackendCalendar
  const copy = frontendCopy as unknown as BackendCalendar

  it('matches the backend fixture exactly', () => {
    expect(copy).toEqual(backend)
  })

  it('still describes the same race', () => {
    expect(copy.athleteGoal).toEqual(backend.athleteGoal)
  })

  it('still has the same event ids', () => {
    expect(copy.events.map((e) => e.id)).toEqual(backend.events.map((e) => e.id))
  })
})
