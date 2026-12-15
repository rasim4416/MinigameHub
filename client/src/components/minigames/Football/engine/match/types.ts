import type { StatId } from "../types";

/** Where the ball is from the team that has it. */
export type Zone = "own" | "middle" | "wing" | "attack" | "box";

export type ActionKind = "pass" | "long" | "dribble" | "cross" | "shot" | "header" | "foul" | "injury";

export type ActionResult = "kept" | "lost" | "blocked" | "miss" | "saved" | "goal" | "foul" | "penalty";

export type Card = "none" | "yellow" | "red" | "second-yellow";

/**
 * The comparison that decided an action. `chance` is the probability the roll
 * then used. Ratings already include fitness, morale, tactics and conditions.
 */
export interface Contest {
  attackStat: StatId;
  attackRating: number;
  defendStat: StatId;
  defendRating: number;
  chance: number;
}

/** One thing that happened. A goal points at the shot and the keeper contest, and at the pass that made it. */
export interface MatchAction {
  minute: number;
  /** Stoppage of the first half can also read 45, so the half is stored on its own. */
  half: 1 | 2;
  moveId: number;
  teamId: string;
  playerId: string;
  opponentId: string | null;
  zone: Zone;
  kind: ActionKind;
  result: ActionResult;
  contest: Contest | null;
  /** Teammate whose pass or cross set this up, when there was one. */
  setupPlayerId: string | null;
  penalty: boolean;
  card: Card;
  injury: "knock" | "serious" | null;
  /** Who the pass, cross or shot was aimed at, when the move named them. */
  targetId?: string | null;
  /** A corner is a cross that restarted from the flag. */
  corner?: boolean;
}
