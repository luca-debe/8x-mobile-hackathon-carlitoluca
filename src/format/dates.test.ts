import { dayIndexOf, mondayFirstIndex, sameDay, weekOf } from './dates'

describe('sameDay', () => {
  it('ignores the time component', () => {
    expect(
      sameDay(new Date('2026-08-01T00:01:00+02:00'), new Date('2026-08-01T23:59:00+02:00')),
    ).toBe(true)
  })

  it('separates adjacent days', () => {
    expect(
      sameDay(new Date('2026-08-01T23:59:00+02:00'), new Date('2026-08-02T00:01:00+02:00')),
    ).toBe(false)
  })

  it('separates the same day-of-month in different months', () => {
    expect(
      sameDay(new Date('2026-08-01T09:00:00+02:00'), new Date('2026-09-01T09:00:00+02:00')),
    ).toBe(false)
  })
})

describe('mondayFirstIndex', () => {
  it('puts Monday at 0', () => {
    expect(mondayFirstIndex(new Date('2026-08-03T09:00:00+02:00'))).toBe(0)
  })

  it('puts Sunday at 6 rather than 0', () => {
    expect(mondayFirstIndex(new Date('2026-08-02T09:00:00+02:00'))).toBe(6)
  })
})

describe('weekOf', () => {
  it('returns seven days', () => {
    expect(weekOf(new Date('2026-08-01T13:14:00+02:00'))).toHaveLength(7)
  })

  it('starts on the Monday of the containing week', () => {
    const [monday] = weekOf(new Date('2026-08-01T13:14:00+02:00'))
    expect(monday!.getDate()).toBe(27)
    expect(monday!.getMonth()).toBe(6) // July
  })

  // Sunday is the trap: a Sunday-is-day-0 calculation jumps to the wrong week.
  it('treats Sunday as the end of its week, not the start of the next', () => {
    const [monday] = weekOf(new Date('2026-08-02T09:00:00+02:00'))
    expect(monday!.getDate()).toBe(27)
  })

  it('starts each day at local midnight', () => {
    const [monday] = weekOf(new Date('2026-08-01T13:14:00+02:00'))
    expect(monday!.getHours()).toBe(0)
    expect(monday!.getMinutes()).toBe(0)
  })

  it('spans a month boundary without repeating a date', () => {
    const days = weekOf(new Date('2026-08-01T13:14:00+02:00')).map((d) => d.getDate())
    expect(days).toEqual([27, 28, 29, 30, 31, 1, 2])
  })
})

describe('dayIndexOf', () => {
  const days = weekOf(new Date('2026-08-01T13:14:00+02:00'))

  it('finds a day regardless of its time component', () => {
    expect(dayIndexOf(days, new Date('2026-08-01T19:00:00+02:00'))).toBe(5)
  })

  it('returns -1 for a day outside the week', () => {
    expect(dayIndexOf(days, new Date('2026-08-09T09:00:00+02:00'))).toBe(-1)
  })
})
