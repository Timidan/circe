import { describe, expect, it } from 'vitest'
import { agoLabel, computeVisitDelta, VisitSnapshot } from '@/lib/visit'

describe('visit delta', () => {
  const base: VisitSnapshot = {
    at: 1_000_000,
    place: 5,
    ranks: { blue: 4, sol: 6 },
    total: 32.8,
  }

  it('returns null when no prior visit exists or nothing changed', () => {
    expect(computeVisitDelta(null, { place: 5, ranks: { blue: 4 }, total: 32.8 }, 2_000_000)).toBeNull()
    expect(
      computeVisitDelta(base, { place: 5, ranks: { blue: 4, sol: 6 }, total: 32.8 }, base.at + 3600_000),
    ).toBeNull()
  })

  it('computes score, place, and per-pick rank shifts', () => {
    const delta = computeVisitDelta(
      base,
      { place: 3, ranks: { blue: 2, sol: 8 }, total: 36.2 },
      base.at + 24 * 3600_000,
    )
    expect(delta).not.toBeNull()
    expect(delta!.pointsDiff).toBe(3.4)
    expect(delta!.placeDiff).toBe(2)
    expect(delta!.rankShifts).toEqual({ blue: 2, sol: -2 })
    expect(delta!.summary).toBe('+3.4 points · up 2 places since yesterday')
  })

  it('formats elapsed visit ages cleanly', () => {
    expect(agoLabel(10 * 60_000)).toBe('your last visit')
    expect(agoLabel(5 * 3600_000)).toBe('5h ago')
    expect(agoLabel(24 * 3600_000)).toBe('yesterday')
    expect(agoLabel(72 * 3600_000)).toBe('3d ago')
  })
})
