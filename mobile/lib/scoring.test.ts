import { describe, expect, it } from 'vitest'
import { RoundDetail, Slot, WeekAsset } from '@/lib/api'
import { scoreRow } from '@/lib/scoring'

function asset(slot: Slot, key: string, points: number | null, change: number | null = 0.05): WeekAsset {
  return {
    change,
    image: null,
    key,
    name: key,
    points,
    price: 100,
    price_start: 95,
    share: 0.2,
    slot,
    symbol: key.toUpperCase(),
  }
}

const week: RoundDetail = {
  assets: [
    asset('blue', 'btc', 9.0, 0.08),
    asset('blue', 'eth', 5.0, 0.01),
    asset('sol', 'jup', 2.0, -0.06),
    asset('sol', 'bonk', 8.0, 0.05),
    asset('new', 'voidcoin', null, null),
    asset('stock', 'nvda', 7.0, 0.04),
    asset('gold', 'xau', 6.0, 0.02),
  ],
  results_seal: null,
  round: { deadline: 1000, ends_at: 2000, id: 1, season: 1, status: 'live' },
  seal: null,
  table: [],
}

describe('scoreRow', () => {
  it('doubles the captain and ranks each pick in its list', () => {
    const cards = scoreRow(week, {
      captain: 'blue',
      chip: null,
      picks: { blue: 'btc', gold: 'xau', sol: 'jup', stock: 'nvda' },
      vice: 'stock',
    })
    const btc = cards.find((c) => c.slot === 'blue')!
    expect(btc.points).toBe(18)
    expect(btc.at).toBe(1)
    expect(btc.size).toBe(2)
    expect(btc.role).toBe('captain')
  })

  it('applies the safety net to lift the worst real pick to 5.5', () => {
    const cards = scoreRow(week, {
      captain: 'blue',
      chip: 'shield',
      picks: { blue: 'btc', gold: 'xau', sol: 'jup', stock: 'nvda' },
    })
    const jup = cards.find((c) => c.slot === 'sol')!
    expect(jup.points).toBe(5.5)
    expect(jup.lifted).toBe(true)
  })

  it('passes the armband to the backup when the captain has no price', () => {
    const cards = scoreRow(week, {
      captain: 'new',
      chip: 'triple',
      picks: { blue: 'btc', new: 'voidcoin', stock: 'nvda' },
      vice: 'stock',
    })
    const voidPick = cards.find((c) => c.slot === 'new')!
    const nvda = cards.find((c) => c.slot === 'stock')!
    expect(voidPick.points).toBe(5.5)
    expect(voidPick.times).toBe(1)
    expect(nvda.role).toBe('captain')
    expect(nvda.backupActive).toBe(true)
    expect(nvda.times).toBe(3)
    expect(nvda.points).toBe(21)
  })
})
