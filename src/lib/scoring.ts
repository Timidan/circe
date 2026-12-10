// Scoring is pure: no database, no clock, no network. Everything a league can switch on is decided here.
//
// Points come from where a pick finished among the assets in its list, not from how far it moved.
// A simulation on 13 weeks of prices showed raw change lets the most volatile list decide every result.

export const SLOTS = ["blue", "sol", "new", "stock", "gold"] as const;
export type Slot = (typeof SLOTS)[number];
export const isSlot = (s: unknown): s is Slot => SLOTS.includes(s as Slot);

export const TOP_POINTS = 10;
export const BOTTOM_POINTS = 1;
/** A pick at or above this finished in the top half of its list. Survivor leagues use it as the pass mark. */
export const HALFWAY = (TOP_POINTS + BOTTOM_POINTS) / 2;

/** Price change over the round, or null when either price is missing. An asset that went to zero is -1. */
export function change(lock: number | null, final: number | null): number | null {
  if (lock == null || final == null || !(lock > 0) || final < 0) return null;
  return final / lock - 1;
}

/** A list this long or longer pays the full 10 down to 1. */
export const FULL_RANGE_FROM = 10;
/** The shortest list that plays: four places pay 7, 6, 5 and 4. Below that, places barely matter and one token can decide. */
export const MIN_LIST = 4;
const halfRange = (n: number) => ((TOP_POINTS - BOTTOM_POINTS) / 2) * Math.min(1, Math.max(0, n - 1) / (FULL_RANGE_FROM - 1));
/** What first and last place pay in a list of `n`: [10, 1] from 10 entries up, narrower below. */
export const pointsRange = (n: number): [number, number] => [round1(HALFWAY + halfRange(n)), round1(HALFWAY - halfRange(n))];

/**
 * Points for every asset in one list, evenly spaced from best change to worst. A list of 10 or more pays 10 down
 * to 1. A smaller list pays a narrower range around the middle, one point a place (five coins pay 7.5 down to 3.5),
 * so a thin list cannot decide the week; the middle, and so every list's average, stays 5.5.
 * Ties share the average of the places they cover. An asset with no change (a missing price) is left out:
 * a pick on it is "void", and the squad rules below decide what a void pick earns.
 */
export function slotPoints(changes: Record<string, number | null>): Record<string, number> {
  const out: Record<string, number> = {};
  const ranked = Object.keys(changes).filter((k) => changes[k] != null).sort((a, b) => changes[b]! - changes[a]!);
  const n = ranked.length;
  const half = halfRange(n);
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && changes[ranked[j + 1]] === changes[ranked[i]]) j++;
    const place = (i + j) / 2; // 0 is best
    const pts = n === 1 ? HALFWAY : HALFWAY + half * (1 - (2 * place) / (n - 1));
    for (let k = i; k <= j; k++) out[ranked[k]] = round1(pts);
    i = j + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// League rules. One squad is scored under each league's own rules, so a player picks once a week.

export type Rules = {
  /** classic: most points wins. h2h: weekly fixtures, 3 for a win and 1 for a draw. survivor: captain must finish top half. */
  format: "classic" | "h2h" | "survivor";
  /** double: captain scores x2. confidence: the five are ranked and score x5 down to x1. none: no multiplier. */
  captain: "double" | "confidence" | "none";
  /** fallback: the vice-captain takes the armband if the captain's pick is void. half: the vice-captain scores x1.5 as well. */
  vice: "off" | "fallback" | "half";
  /** Whether the once-a-season triple captain chip counts in this league. */
  chips: boolean;
  /** +2 for a pick that finished with 8 points or more and was chosen by fewer than one squad in ten. */
  differential: boolean;
  /** Head-to-head only: everyone also plays the league's median score each round, so one unlucky draw matters less. */
  median: boolean;
  /** Survivor only: how many failed rounds a player may have before going out. */
  lives: 1 | 2 | 3;
  /** Only players whose linked wallet holds a Seeker Genesis Token may start or join it: one Seeker phone, one seat. */
  seeker: boolean;
};

export const DEFAULT_RULES: Rules = { format: "classic", captain: "double", vice: "fallback", chips: true, differential: false, median: true, lives: 2, seeker: false };

const CHOICES: { [K in keyof Rules]: readonly Rules[K][] } = {
  format: ["classic", "h2h", "survivor"],
  captain: ["double", "confidence", "none"],
  vice: ["off", "fallback", "half"],
  chips: [true, false],
  differential: [true, false],
  median: [true, false],
  lives: [1, 2, 3],
  seeker: [true, false],
};

/** Build rules from untrusted input: unknown keys are dropped and anything invalid falls back to the default. */
export function parseRules(input: unknown): Rules {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_RULES } as Record<string, unknown>;
  for (const key of Object.keys(CHOICES) as (keyof Rules)[]) {
    if ((CHOICES[key] as readonly unknown[]).includes(src[key])) out[key] = src[key];
  }
  return out as Rules;
}

/** triple: the captain scores x3. shield: the squad's worst pick is lifted to the halfway mark. Each can be played once a season. */
export const CHIPS = ["triple", "shield"] as const;
export type Chip = (typeof CHIPS)[number];
/** What players call a chip: a boost, named for what it does. */
export const CHIP_NAME: Record<Chip, string> = { triple: "Captain ×3", shield: "Safety net" };

export const DIFFERENTIAL_BONUS = 2;
export const DIFFERENTIAL_MIN_POINTS = 8;
export const DIFFERENTIAL_MAX_SHARE = 0.1;
export const CONFIDENCE_WEIGHTS = [5, 4, 3, 2, 1];

export type Entry = {
  picks: Partial<Record<Slot, string>>;
  captain: Slot;
  vice?: Slot | null;
  /** Slots from most to least confident. Only confidence leagues use it. */
  ranking?: Slot[] | null;
  chip?: Chip | null;
};

export type Scored = { total: number; parts: Record<Slot, { points: number; times: number; bonus: number; void: boolean }>; captain: Slot | null };

/**
 * A squad's score under one set of rules.
 * `points` is the per-list points from slotPoints. `share` is how much of the field chose each asset, 0 to 1,
 * keyed like `points`; leave it out and no differential bonus is paid.
 */
export function squadScore(
  entry: Entry,
  points: Record<Slot, Record<string, number>>,
  rules: Rules = DEFAULT_RULES,
  share?: Record<Slot, Record<string, number>>,
): Scored {
  const has = (slot: Slot) => entry.picks[slot] != null && points[slot]?.[entry.picks[slot]!] != null;
  const times = Object.fromEntries(SLOTS.map((s) => [s, 1])) as Record<Slot, number>;
  let captain: Slot | null = null;

  if (rules.captain === "confidence") {
    // An unranked squad falls back to list order, so a missing ranking never zeroes a player.
    const order = entry.ranking?.length === SLOTS.length ? entry.ranking : [...SLOTS];
    order.forEach((slot, i) => (times[slot] = CONFIDENCE_WEIGHTS[i]));
  } else if (rules.captain === "double") {
    captain = entry.captain;
    // The armband passes to the vice-captain only when the captain's pick has no result at all.
    if (!has(captain) && rules.vice === "fallback" && entry.vice && has(entry.vice)) captain = entry.vice;
    times[captain] = rules.chips && entry.chip === "triple" ? 3 : 2;
    if (rules.vice === "half" && entry.vice && entry.vice !== captain) times[entry.vice] = 1.5;
  }

  // The shield lifts the worst real result to the halfway mark. It never helps a pick that already reached it.
  const real = SLOTS.filter(has);
  const worst = rules.chips && entry.chip === "shield" && real.length ? real.reduce((a, b) => (points[b][entry.picks[b]!] < points[a][entry.picks[a]!] ? b : a)) : null;

  const parts = {} as Scored["parts"];
  let total = 0;
  for (const slot of SLOTS) {
    const key = entry.picks[slot];
    const isVoid = !has(slot);
    // A void pick earns the halfway mark: the player did nothing wrong, and it must not beat a real result.
    const base = key == null ? 0 : isVoid ? HALFWAY : slot === worst ? Math.max(HALFWAY, points[slot][key]) : points[slot][key];
    const rare = !isVoid && share?.[slot]?.[key!] != null && share[slot][key!] < DIFFERENTIAL_MAX_SHARE;
    const bonus = rules.differential && rare && base >= DIFFERENTIAL_MIN_POINTS ? DIFFERENTIAL_BONUS : 0;
    parts[slot] = { points: base, times: times[slot], bonus, void: isVoid && key != null };
    total += base * times[slot] + bonus;
  }
  return { total: round1(total), parts, captain };
}

// ---------------------------------------------------------------------------------------------------------------
// Head-to-head and survivor.

/**
 * Round-robin fixtures by the circle method. `turn` is how many rounds the league has already played.
 * With an odd number of players one gets a bye each round, shown as a null opponent.
 */
export function fixtures(players: string[], turn: number): [string, string | null][] {
  const ids: (string | null)[] = [...players].sort();
  if (ids.length < 2) return [];
  if (ids.length % 2) ids.push(null);
  const n = ids.length;
  const rest = ids.slice(1);
  const shift = turn % (n - 1);
  const rotated = [ids[0], ...rest.slice(shift), ...rest.slice(0, shift)];
  const out: [string, string | null][] = [];
  for (let i = 0; i < n / 2; i++) {
    const a = rotated[i];
    const b = rotated[n - 1 - i];
    if (a == null) out.push([b!, null]);
    else out.push([a, b]);
  }
  return out;
}

/** Match points for one side: 3 for a win, 1 for a draw, 0 for a loss. A bye is played against the league average. */
export const matchPoints = (mine: number, theirs: number) => (mine > theirs ? 3 : mine === theirs ? 1 : 0);

/** The middle score of a round. With an even number of scores it is the mean of the two in the middle. */
export function median(scores: number[]): number {
  if (!scores.length) return 0;
  const s = [...scores].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return round1(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

/** A survivor passes a round when the captain's pick finished in the top half of its list. A void pick is a pass. */
export function survives(entry: Entry, points: Record<Slot, Record<string, number>>): boolean {
  const key = entry.picks[entry.captain];
  if (key == null) return false;
  const p = points[entry.captain]?.[key];
  return p == null || p >= HALFWAY;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
