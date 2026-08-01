import { greeting, greetingPeriod } from './greeting'

const at = (iso: string) => new Date(iso)

describe('greetingPeriod', () => {
  it.each([
    ['2026-08-01T00:00:00+02:00', 'morning'],
    ['2026-08-01T06:30:00+02:00', 'morning'],
    ['2026-08-01T11:59:00+02:00', 'morning'],
    ['2026-08-01T12:00:00+02:00', 'afternoon'],
    ['2026-08-01T13:14:00+02:00', 'afternoon'],
    ['2026-08-01T17:59:00+02:00', 'afternoon'],
    ['2026-08-01T18:00:00+02:00', 'evening'],
    ['2026-08-01T23:59:00+02:00', 'evening'],
  ])('%s is %s', (iso, expected) => {
    expect(greetingPeriod(at(iso))).toBe(expected)
  })
})

describe('greeting', () => {
  it('addresses the user by first name', () => {
    expect(greeting('Luca', at('2026-08-01T13:14:00+02:00'))).toBe('Good afternoon, Luca')
  })

  // Copy rules are product-critical, not cosmetic. SPEC.md § Copy rules.
  it('never ends in an exclamation mark', () => {
    const samples = ['2026-08-01T08:00:00+02:00', '2026-08-01T13:00:00+02:00', '2026-08-01T20:00:00+02:00']
    for (const iso of samples) {
      expect(greeting('Luca', at(iso))).not.toContain('!')
    }
  })

  it('is a single clause with no appended encouragement', () => {
    const result = greeting('Luca', at('2026-08-01T08:00:00+02:00'))
    expect(result).toBe('Good morning, Luca')
    expect(result.split(/[.!?]/).filter(Boolean)).toHaveLength(1)
  })
})
