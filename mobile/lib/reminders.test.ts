import { describe, expect, it } from 'vitest'
import { OpenRound } from '@/lib/api'
import { planNotifications } from '@/lib/reminder-plan'

const DAY = 86_400
const NOW_SEC = 1_800_000_000

const baseWeek: OpenRound = {
  attribution: 'Powered by Coingecko API',
  lists: [],
  me: null,
  now: NOW_SEC,
  round: {
    deadline: NOW_SEC + 5 * DAY,
    ends_at: NOW_SEC + 12 * DAY,
    id: 2,
    lists_ready: true,
    season: 1,
    status: 'open',
  },
}

describe('planNotifications', () => {
  it('plans deadline reminders for open and next week when no squad is saved', () => {
    const items = planNotifications(baseWeek, { checkins: false, deadlines: true }, NOW_SEC * 1000)
    expect(items.map((i) => i.id)).toEqual([
      'deadline-2-86400',
      'deadline-2-7200',
      'deadline-3-86400',
      'deadline-3-7200',
    ])
    expect(items.every((i) => i.route === '/pick')).toBe(true)
  })

  it('silences current-week deadline reminders once five are entered', () => {
    const withSquad: OpenRound = {
      ...baseWeek,
      me: {
        chips: { shield: 1, triple: 1 },
        player: { id: 'p1', nickname: 'Ada' },
        squad: {
          captain: 'blue',
          carried: false,
          chip: null,
          guess: null,
          id: 's1',
          picks: { blue: 'bitcoin' },
          round: 2,
          updated_at: NOW_SEC,
          vice: null,
        },
        streak: 1,
      },
    }
    const items = planNotifications(withSquad, { checkins: false, deadlines: true }, NOW_SEC * 1000)
    expect(items.map((i) => i.id)).toEqual(['deadline-3-86400', 'deadline-3-7200'])
  })

  it('plans mid-week and final-stretch live check-ins pointing to the live week', () => {
    const items = planNotifications(baseWeek, { checkins: true, deadlines: false }, NOW_SEC * 1000)
    expect(items.map((i) => ({ id: i.id, route: i.route }))).toEqual([
      { id: 'checkin-1-302400', route: '/week/1' },
      { id: 'checkin-1-21600', route: '/week/1' },
      { id: 'checkin-2-302400', route: '/week/2' },
      { id: 'checkin-2-21600', route: '/week/2' },
    ])
  })
})
