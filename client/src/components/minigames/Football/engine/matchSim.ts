import type { Rng } from "./rng";
import type { MatchResult } from "./types";

/**
 * Phase 2 resolves a match from the two teams' strength. Phase 3 replaces this
 * function with the minute-by-minute engine; the calendar keeps calling it.
 */

/** Expected goals when the sides are equal. Home already includes the crowd. */
const HOME_BASE = 1.35;
const AWAY_BASE = 1.05;

/** How many overall points shift the expected score by one goal. */
const STRENGTH_PER_GOAL = 25;

export function poisson(rng: Rng, lambda: number): number {
  const limit = Math.exp(-lambda);
  let count = 0;
  let product = 1;
  do {
    count += 1;
    product *= rng.next();
  } while (product > limit);
  return count - 1;
}

export function simulateMatch(rng: Rng, homeStrength: number, awayStrength: number): MatchResult {
  const swing = (homeStrength - awayStrength) / STRENGTH_PER_GOAL;
  const homeXG = Math.max(0.2, HOME_BASE + swing);
  const awayXG = Math.max(0.15, AWAY_BASE - swing);
  return { homeGoals: poisson(rng, homeXG), awayGoals: poisson(rng, awayXG) };
}
