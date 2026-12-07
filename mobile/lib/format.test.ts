import { describe, expect, it } from 'vitest'
import { clock, move, ordinal, pointsRange, usd } from '@/lib/format'

// These must agree with the server's own wording (src/lib/time.ts, src/lib/scoring.ts), or the app and the site disagree.
describe('format', () => {
  it('writes prices as market screens do', () => {
    expect(usd(58683.4)).toBe('$58,683')
    expect(usd(72.186)).toBe('$72.19')
    expect(usd(0.0024123)).toBe('$0.002412')
    expect(usd(null)).toBe('')
  })

  it('counts down as a clock', () => {
    expect(clock(5 * 86_400 + 22 * 3600 + 14 * 60 + 3)).toBe('5d 22:14:03')
    expect(clock(3723)).toBe('1:02:03')
    expect(clock(-5)).toBe('0:00:00')
  })

  it('pays a short list a narrower range around 5.5', () => {
    expect(pointsRange(15)).toEqual({ first: 10, last: 1 })
    expect(pointsRange(5)).toEqual({ first: 7.5, last: 3.5 })
  })

  it('signs moves and places', () => {
    expect(move(-3.4)).toBe('−3.40%')
    expect(move(12.2)).toBe('+12.20%')
    expect([1, 2, 3, 4, 11, 21].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '21st'])
  })
})
