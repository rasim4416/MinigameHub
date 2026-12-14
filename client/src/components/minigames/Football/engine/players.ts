import { NAME_POOLS } from "./data/names";
import { freshForm } from "./form";
import type { Rng } from "./rng";
import { ALL_STATS, CATEGORY_OF, clampStat, overall, overallStats } from "./stats";
import type { Attributes, Nationality, Player, Position, StatCategory, StatId } from "./types";

export const YOUTH_AGE = 16;

/** How far each position's stat groups sit above or below the player's level. */
const CATEGORY_OFFSETS: Record<Position, Record<StatCategory, number>> = {
  GK: { technical: -25, defending: -20, physical: -3, mental: 0, goalkeeping: 5 },
  CB: { technical: -8, defending: 10, physical: 4, mental: 0, goalkeeping: 0 },
  LB: { technical: -2, defending: 6, physical: 6, mental: -2, goalkeeping: 0 },
  RB: { technical: -2, defending: 6, physical: 6, mental: -2, goalkeeping: 0 },
  DM: { technical: 0, defending: 6, physical: 3, mental: 3, goalkeeping: 0 },
  CM: { technical: 4, defending: 0, physical: 1, mental: 4, goalkeeping: 0 },
  AM: { technical: 9, defending: -12, physical: -2, mental: 5, goalkeeping: 0 },
  LW: { technical: 7, defending: -12, physical: 7, mental: -1, goalkeeping: 0 },
  RW: { technical: 7, defending: -12, physical: 7, mental: -1, goalkeeping: 0 },
  ST: { technical: 8, defending: -18, physical: 5, mental: 1, goalkeeping: 0 },
};

/** Signature stats of a position, on top of its category offset. */
const STAT_OFFSETS: Partial<Record<Position, Partial<Record<StatId, number>>>> = {
  CB: { heading: 6, marking: 4, strength: 5, dribbling: -6, crossing: -8 },
  LB: { crossing: 8, pace: 4, finishing: -8 },
  RB: { crossing: 8, pace: 4, finishing: -8 },
  DM: { interceptions: 6, tackling: 4, finishing: -6 },
  CM: { passing: 6, vision: 4, stamina: 4 },
  AM: { vision: 6, passing: 4, longShots: 4 },
  LW: { pace: 6, crossing: 6, dribbling: 6, heading: -6 },
  RW: { pace: 6, crossing: 6, dribbling: 6, heading: -6 },
  ST: { finishing: 10, composure: 4, crossing: -6 },
  GK: { reflexes: 4, handling: 2, distribution: -4 },
};

const mean = (values: readonly number[]) => values.reduce((s, v) => s + v, 0) / values.length;

/** Players are below their level while young and fade after thirty. */
export function ageCurve(age: number): number {
  if (age < 24) return -(24 - age) * 2;
  if (age > 30) return -(age - 30) * 1.5;
  return 0;
}

export function generateAttributes(rng: Rng, position: Position, target: number): Attributes {
  const attributes = {} as Attributes;
  const isKeeper = position === "GK";
  for (const id of ALL_STATS) {
    const category = CATEGORY_OF[id];
    if (category === "goalkeeping" && !isKeeper) {
      attributes[id] = clampStat(rng.normal(6 + target * 0.08, 3));
      continue;
    }
    const offset = CATEGORY_OFFSETS[position][category] + (STAT_OFFSETS[position]?.[id] ?? 0);
    attributes[id] = clampStat(target + offset + rng.normal(0, 6));
  }

  const counted = overallStats(position);
  for (let pass = 0; pass < 3; pass++) {
    const diff = target - mean(counted.map((id) => attributes[id]));
    if (Math.abs(diff) < 0.5) break;
    for (const id of counted) attributes[id] = clampStat(attributes[id] + diff);
  }
  return attributes;
}

export interface SpawnOptions {
  id: string;
  clubId: string | null;
  position: Position;
  age: number;
  season: number;
  /** Typical overall of the club the player is spawned for. */
  level: number;
  nationalityWeights: Readonly<Record<Nationality, number>>;
}

export function generatePlayer(rng: Rng, opts: SpawnOptions): Player {
  const nationality = rng.weighted(
    (Object.entries(opts.nationalityWeights) as [Nationality, number][]).map(([value, weight]) => ({ value, weight })),
  );
  const names = NAME_POOLS[nationality];
  const target = Math.min(95, Math.max(5, opts.level + ageCurve(opts.age) + rng.normal(0, 5)));
  const attributes = generateAttributes(rng, opts.position, target);
  const current = overall({ position: opts.position, attributes });
  const headroom = opts.age < 24 ? Math.max(0, rng.normal((24 - opts.age) * 2.2, 5)) : 0;

  return {
    id: opts.id,
    firstName: rng.pick(names.first),
    lastName: rng.pick(names.last),
    nationality,
    birthYear: opts.season - opts.age,
    position: opts.position,
    attributes,
    potential: clampStat(current + headroom),
    clubId: opts.clubId,
    form: freshForm(rng),
  };
}

export function ageIn(player: Pick<Player, "birthYear">, season: number): number {
  return season - player.birthYear;
}

export function fullName(player: Pick<Player, "firstName" | "lastName">): string {
  return `${player.firstName} ${player.lastName}`;
}

/** Chance that a player of this age (in the season just ended) retires; certain from 39. */
const RETIREMENT_CHANCE: Readonly<Record<number, number>> = {
  33: 0.1,
  34: 0.18,
  35: 0.28,
  36: 0.42,
  37: 0.6,
  38: 0.8,
};
export const RETIREMENT_START_AGE = 33;
const RETIREMENT_CERTAIN_AGE = 39;

export function retirementChance(age: number): number {
  if (age < RETIREMENT_START_AGE) return 0;
  if (age >= RETIREMENT_CERTAIN_AGE) return 1;
  return RETIREMENT_CHANCE[age];
}
