import {
  formatGoalTime,
  formatDelta,
  formatDuration,
  formatRelativeDay,
  formatClock,
  formatDateLine,
} from './time'

describe('formatGoalTime', () => {
  it.each([
    [5340, '1:29:00'],
    [5352, '1:29:12'],
    [5480, '1:31:20'],
    [3600, '1:00:00'],
    [0, '0:00:00'],
  ])('renders %i seconds as %s', (seconds, expected) => {
    expect(formatGoalTime(seconds)).toBe(expected)
  })

  it('pads minutes and seconds to two digits', () => {
    expect(formatGoalTime(3661)).toBe('1:01:01')
  })

  it('handles times over ten hours without truncating', () => {
    expect(formatGoalTime(36061)).toBe('10:01:01')
  })
})

describe('formatDelta', () => {
  it('renders a cost with a leading plus', () => {
    expect(formatDelta(128)).toBe('+2:08')
  })

  it('renders an improvement with a leading minus', () => {
    expect(formatDelta(-45)).toBe('-0:45')
  })

  it('renders zero as no change rather than a signed zero', () => {
    expect(formatDelta(0)).toBe('No change')
  })

  it('pads seconds under ten', () => {
    expect(formatDelta(65)).toBe('+1:05')
  })

  it('renders sub-minute costs with a zero minute component', () => {
    expect(formatDelta(16)).toBe('+0:16')
  })
})

describe('formatDuration', () => {
  it.each([
    [45, '45m'],
    [75, '1h15m'],
    [80, '1h20m'],
    [60, '1h'],
    [120, '2h'],
  ])('renders %i minutes as %s', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected)
  })
})

describe('formatRelativeDay', () => {
  const now = new Date('2026-08-01T13:14:00+02:00')

  it('renders the same calendar day as Today', () => {
    expect(formatRelativeDay(new Date('2026-08-01T20:00:00+02:00'), now)).toBe('Today')
  })

  it('renders the next calendar day as Tomorrow', () => {
    expect(formatRelativeDay(new Date('2026-08-02T08:00:00+02:00'), now)).toBe('Tomorrow')
  })

  it('renders further-out days by weekday name', () => {
    expect(formatRelativeDay(new Date('2026-08-04T19:00:00+02:00'), now)).toBe('Tuesday')
  })

  it('renders beyond a week out with a date rather than an ambiguous weekday', () => {
    expect(formatRelativeDay(new Date('2026-08-20T09:00:00+02:00'), now)).toBe('20 Aug')
  })

  it('treats one minute past midnight as Tomorrow, not as hours away', () => {
    const lateNight = new Date('2026-08-01T23:59:00+02:00')
    expect(formatRelativeDay(new Date('2026-08-02T00:01:00+02:00'), lateNight)).toBe(
      'Tomorrow',
    )
  })
})

describe('formatClock', () => {
  it('renders 24-hour time zero-padded', () => {
    expect(formatClock(new Date('2026-08-02T08:00:00+02:00'))).toBe('08:00')
  })

  it('renders evening times without a meridiem', () => {
    expect(formatClock(new Date('2026-08-04T19:30:00+02:00'))).toBe('19:30')
  })
})

describe('formatDateLine', () => {
  it('renders the uppercase weekday and date used above the greeting', () => {
    expect(formatDateLine(new Date('2026-08-01T13:14:00+02:00'))).toBe(
      'SATURDAY, 1 AUGUST',
    )
  })
})
