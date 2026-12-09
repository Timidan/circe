import { RoundDetail, Slot, TableRow, WeekAsset } from '@/lib/api'

// Pure per-pick scoring helpers matching src/lib/scoring.ts on the server, so cards reflect the safety net and a
// backup captain taking over even before SERVER-NEEDS.md (2) adds `parts` to `GET /api/rounds/{id}`.

export const SLOTS: Slot[] = ['blue', 'sol', 'new', 'stock', 'gold']
const HALFWAY = 5.5

export type PickScore = {
  slot: Slot
  asset: WeekAsset
  at: number | null
  size: number
  moved: number | null
  points: number
  times: number
  role?: 'captain' | 'vice'
  lifted: boolean
  backupActive: boolean
}

/** Rank of an asset within its list (1 is best), or null when it has no price. */
export function rankInList(
  assets: WeekAsset[],
  slot: Slot,
  points: number | null,
): { at: number | null; size: number } {
  const inList = assets.filter((x) => x.slot === slot && x.points != null).map((x) => x.points!)
  return {
    at: points == null ? null : 1 + inList.filter((p) => p > points).length,
    size: inList.length,
  }
}

/** Score every pick in a squad row, using the server's `parts` when present and matching server rules otherwise. */
export function scoreRow(
  week: RoundDetail,
  row: Pick<TableRow, 'picks' | 'captain' | 'vice' | 'chip' | 'parts' | 'armband'>,
): PickScore[] {
  const picks = row.picks ?? {}
  const bySlot = new Map<Slot, WeekAsset>()
  for (const slot of SLOTS) {
    const asset = week.assets.find((x) => x.slot === slot && x.key === picks[slot])
    if (asset) bySlot.set(slot, asset)
  }

  // Determine which slot wears the armband (passes to backup when captain has no price).
  const hasPrice = (slot: Slot | null | undefined) => !!slot && bySlot.get(slot)?.points != null
  let armband: Slot | null = row.armband ?? row.captain ?? null
  let backupActive = false
  if (row.armband === undefined && row.captain && !hasPrice(row.captain) && row.vice && hasPrice(row.vice)) {
    armband = row.vice
    backupActive = true
  } else if (row.armband && row.captain && row.armband !== row.captain) {
    backupActive = true
  }

  // Safety net lifts the worst real pick to 5.5 (never helps one already at or above 5.5).
  const realSlots = SLOTS.filter((s) => hasPrice(s))
  const worstSlot =
    row.chip === 'shield' && realSlots.length
      ? realSlots.reduce((a, b) => (bySlot.get(b)!.points! < bySlot.get(a)!.points! ? b : a))
      : null

  return SLOTS.flatMap((slot) => {
    const asset = bySlot.get(slot)
    if (!asset) return []
    const { at, size } = rankInList(week.assets, slot, asset.points)
    const serverPart = row.parts?.[slot]
    const isArmband = armband === slot
    const times = serverPart ? serverPart.times : isArmband ? (row.chip === 'triple' ? 3 : 2) : 1
    const lifted = !serverPart && slot === worstSlot && asset.points != null && asset.points < HALFWAY
    const base = serverPart ? serverPart.points : asset.points == null ? HALFWAY : lifted ? HALFWAY : asset.points
    const total = Math.round((base * times + (serverPart?.bonus ?? 0)) * 10) / 10
    return [
      {
        asset,
        at,
        backupActive: backupActive && isArmband,
        lifted: lifted || (!!serverPart && asset.points != null && serverPart.points > asset.points),
        moved: asset.change == null ? null : asset.change * 100,
        points: total,
        role: isArmband ? 'captain' : row.vice === slot ? 'vice' : undefined,
        size,
        slot,
        times,
      },
    ]
  })
}
