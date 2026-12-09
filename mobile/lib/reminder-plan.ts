import { OpenRound } from '@/lib/api'
import { when } from '@/lib/format'

const WEEK = 604_800

/** How long before a deadline each reminder rings, in seconds, and how it says so. */
const BEFORE: [number, string][] = [
  [86_400, 'tomorrow'],
  [7200, 'in 2 hours'],
]

/** Mid-week and final-stretch check-ins during a live week (seconds before scoring ends). */
const CHECKINS: { before: number; title: (id: number) => string; body: string }[] = [
  {
    before: 3.5 * 86_400,
    body: 'See how your five and all five lists have moved so far.',
    title: (id) => `Week ${id} halfway check`,
  },
  {
    before: 6 * 3600,
    body: 'Check your place before final prices lock.',
    title: (id) => `Week ${id} ends in 6 hours`,
  },
]

export type PlannedNotification = {
  id: string
  at: number
  title: string
  body: string
  route: '/pick' | `/week/${number}`
}

/** Pure planner for local notifications so scheduling logic can be tested without native alarms. */
export function planNotifications(
  week: OpenRound,
  opts: { deadlines: boolean; checkins: boolean },
  nowMs: number,
): PlannedNotification[] {
  const out: PlannedNotification[] = []
  if (opts.deadlines) {
    const weeks = [
      ...(week.me?.squad ? [] : [{ deadline: week.round.deadline, id: week.round.id }]),
      { deadline: week.round.deadline + WEEK, id: week.round.id + 1 },
    ]
    for (const w of weeks)
      for (const [before, words] of BEFORE) {
        const at = (w.deadline - before) * 1000
        if (at <= nowMs) continue
        out.push({
          at,
          body: `Picks close ${when(w.deadline)}. Pick your five.`,
          id: `deadline-${w.id}-${before}`,
          route: '/pick',
          title: `Week ${w.id} closes ${words}`,
        })
      }
  }
  if (opts.checkins) {
    // The live week is open.id - 1 and ends when the open week's picks close; the next live week is open.id.
    const liveWeeks = [
      ...(week.round.id > 1 ? [{ endsAt: week.round.deadline, id: week.round.id - 1 }] : []),
      { endsAt: week.round.deadline + WEEK, id: week.round.id },
    ]
    for (const w of liveWeeks)
      for (const c of CHECKINS) {
        const at = (w.endsAt - c.before) * 1000
        if (at <= nowMs) continue
        out.push({
          at,
          body: c.body,
          id: `checkin-${w.id}-${c.before}`,
          route: `/week/${w.id}`,
          title: c.title(w.id),
        })
      }
  }
  return out
}
