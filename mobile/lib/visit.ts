import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useRef, useState } from 'react'
import { Slot } from '@/lib/api'

// Remembers where your live week stood the last time you opened it, so coming back hours or a day later immediately
// shows what moved: points gained or lost, places climbed, and which picks jumped in their lists.

export type VisitSnapshot = {
  /** Epoch milliseconds when this snapshot was saved. */
  at: number
  total: number
  place: number
  ranks: Partial<Record<Slot, number>>
}

export type VisitDelta = {
  /** Human-readable summary, e.g. "+2.4 points · up 1 place since yesterday". Null when nothing changed yet. */
  summary: string | null
  pointsDiff: number
  placeDiff: number
  /** Per-slot rank change (positive means climbed, e.g. 5th -> 3rd is +2). */
  rankShifts: Partial<Record<Slot, number>>
}

const MIN_GAP_MS = 15 * 60_000
/** Opens closer together than this count as one visit. */
const VISIT_MS = 60 * 60_000
/** The baseline this visit is compared with, and where the week stood when last seen. */
type Stored = { base: VisitSnapshot | null; last: VisitSnapshot }
const KEY = (roundId: number) => `visit:round:${roundId}`

/** Plain-English age for a prior visit: "earlier", "4h ago", "yesterday", "2d ago". */
export function agoLabel(elapsedMs: number): string {
  const mins = Math.floor(elapsedMs / 60_000)
  if (mins < 60) return 'your last visit'
  const hours = Math.floor(mins / 60)
  if (hours < 20) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days <= 1) return 'yesterday'
  return `${days}d ago`
}

/** Compare the live week now against a stored visit snapshot. Returns null when nothing meaningful changed. */
export function computeVisitDelta(
  prev: VisitSnapshot | null,
  current: Omit<VisitSnapshot, 'at'>,
  nowMs: number,
): VisitDelta | null {
  if (!prev) return null
  const pointsDiff = Math.round((current.total - prev.total) * 10) / 10
  // Lower place number is better: going from 5th to 3rd is +2.
  const placeDiff = prev.place - current.place
  const rankShifts: Partial<Record<Slot, number>> = {}
  let anyRankShift = false
  for (const [slot, rank] of Object.entries(current.ranks) as [Slot, number | undefined][]) {
    const was = prev.ranks[slot]
    if (rank != null && was != null && was !== rank) {
      rankShifts[slot] = was - rank
      anyRankShift = true
    }
  }
  const elapsed = Math.max(0, nowMs - prev.at)
  const changed = Math.abs(pointsDiff) >= 0.1 || placeDiff !== 0 || anyRankShift
  if (!changed && elapsed < MIN_GAP_MS) return null
  if (!changed) return null

  const parts: string[] = []
  if (Math.abs(pointsDiff) >= 0.1) {
    parts.push(
      `${pointsDiff > 0 ? '+' : '−'}${Math.abs(pointsDiff).toFixed(1)} ${Math.abs(pointsDiff) === 1 ? 'point' : 'points'}`,
    )
  }
  if (placeDiff !== 0) {
    const n = Math.abs(placeDiff)
    parts.push(`${placeDiff > 0 ? 'up' : 'down'} ${n} ${n === 1 ? 'place' : 'places'}`)
  }
  const summary = parts.length ? `${parts.join(' · ')} since ${agoLabel(elapsed)}` : null
  return { placeDiff, pointsDiff, rankShifts, summary }
}

/**
 * Tracks a player's live week between visits on this phone. Returns the delta since their previous check-in (when
 * something moved) and updates the stored snapshot quietly in the background.
 */
export function useVisitDelta(
  roundId: number,
  enabled: boolean,
  total: number | null,
  place: number,
  ranks: Partial<Record<Slot, number>>,
): VisitDelta | null {
  const [delta, setDelta] = useState<VisitDelta | null>(null)
  // What this visit is compared with, fixed when the screen opens: the week refetches every few minutes while you look
  // at it, and each refetch must not become the new "last visit".
  const base = useRef<{ round: number; snap: VisitSnapshot | null } | null>(null)
  const ranksJson = JSON.stringify(ranks)

  useEffect(() => {
    if (!enabled || total == null) return
    let active = true
    const parsedRanks = JSON.parse(ranksJson) as Partial<Record<Slot, number>>
    const current = { place, ranks: parsedRanks, total }
    void (async () => {
      try {
        const nowMs = Date.now()
        if (base.current?.round !== roundId) {
          const raw = await AsyncStorage.getItem(KEY(roundId))
          const saved = raw ? (JSON.parse(raw) as Stored) : null
          // Opening the week again within the hour is the same visit: keep yesterday's baseline, not a minute ago's.
          const snap = !saved ? null : nowMs - saved.last.at > VISIT_MS ? saved.last : saved.base
          base.current = { round: roundId, snap }
        }
        if (active) setDelta(computeVisitDelta(base.current.snap, current, nowMs))
        const next: Stored = { base: base.current.snap, last: { ...current, at: nowMs } }
        await AsyncStorage.setItem(KEY(roundId), JSON.stringify(next))
      } catch {
        // Storage failure never blocks the week screen.
      }
    })()
    return () => {
      active = false
    }
  }, [enabled, place, ranksJson, roundId, total])

  return delta
}
