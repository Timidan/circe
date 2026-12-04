// The game's clock and limits. The env overrides exist so a full round can be rehearsed in minutes before a real one runs.
const num = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/** The first deadline: Sunday 6 December 2026, 18:00 in Lagos (17:00 UTC). */
export const FIRST_DEADLINE = num("LONGBALL_FIRST_DEADLINE", Date.UTC(2026, 11, 6, 17, 0, 0) / 1000);
/** A round runs from one deadline to the next. */
export const ROUND_SECONDS = num("LONGBALL_ROUND_SECONDS", 7 * 86_400);
/** Chips and season tables reset after this many rounds. */
export const ROUNDS_PER_SEASON = num("LONGBALL_ROUNDS_PER_SEASON", 4);
/** How long the lists shown to players may go without a refresh while a round is open. */
export const LIST_REFRESH_SECONDS = Math.min(6 * 3600, ROUND_SECONDS / 4);
/** At a deadline, a price older than this is not used as a starting price; the asset is void for the round instead. */
export const LOCK_PRICE_MAX_AGE = 3600;
export const MAX_LEAGUE_MEMBERS = 50;
export const MAX_LEAGUES_PER_PLAYER = 20;

export const seasonOf = (roundId: number) => Math.floor((roundId - 1) / ROUNDS_PER_SEASON) + 1;
export const firstRoundOf = (season: number) => (season - 1) * ROUNDS_PER_SEASON + 1;
/** The season a week belongs to, said as its weeks: "weeks 1–4". Players see weeks, never a season number. */
export const seasonWeeks = (roundId: number) => {
  const first = firstRoundOf(seasonOf(roundId));
  return `weeks ${first}–${first + ROUNDS_PER_SEASON - 1}`;
};
