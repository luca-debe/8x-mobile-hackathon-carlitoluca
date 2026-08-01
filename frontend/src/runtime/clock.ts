/**
 * The demo clock.
 *
 * `mock/*.json` is anchored to Saturday 1 August 2026, 13:14 Europe/Berlin —
 * the moment where the fixture data tells its best story: a rest day, the long
 * run tomorrow, and the hero conflict on Tuesday.
 *
 * Using the wall clock would make the demo degrade every day after the
 * hackathon. `DEMO_NOW` pins it. Set `USE_REAL_CLOCK` to true to run against
 * live time once real plan generation exists.
 */

export const DEMO_NOW = new Date('2026-08-01T13:14:00+02:00')

const USE_REAL_CLOCK = false

export const now = (): Date => (USE_REAL_CLOCK ? new Date() : new Date(DEMO_NOW))
