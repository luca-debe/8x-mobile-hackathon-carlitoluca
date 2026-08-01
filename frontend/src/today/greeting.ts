/**
 * Time-aware greeting. SPEC.md § Screen anatomy, § Copy rules.
 *
 * A greeting and nothing more. No encouragement, no quote, no exclamation
 * mark. This is the single highest-risk place for the product to start
 * sounding like every other fitness app, so the function returns exactly
 * one sentence and there is nowhere to append to it.
 */

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening'

/** `<12:00` morning, `<18:00` afternoon, else evening. */
export function greetingPeriod(now: Date): GreetingPeriod {
  const hour = now.getHours()
  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'
  return 'evening'
}

export function greeting(firstName: string, now: Date): string {
  return `Good ${greetingPeriod(now)}, ${firstName}`
}
