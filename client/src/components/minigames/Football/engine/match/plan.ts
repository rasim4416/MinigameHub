import { FORMATION_IDS, formationSlots } from "./formations";
import { hashSeed } from "../rng";
import type { Club, FormationId, LineLevel, MatchPlan, Mentality, PressLevel, Tactic, TempoLevel, WidthLevel } from "../types";

export const BALANCED_PLAN: MatchPlan = {
  formation: "4-4-2",
  mentality: "balanced",
  tempo: "normal",
  pressing: "medium",
  line: "normal",
  width: "normal",
  lineup: [],
};

const MULT: Record<Mentality, { attack: number; defend: number; shot: number }> = {
  "very-defensive": { attack: 0.7, defend: 1.34, shot: 0.38 },
  defensive: { attack: 0.86, defend: 1.14, shot: 0.68 },
  balanced: { attack: 1, defend: 1, shot: 1 },
  attacking: { attack: 1.14, defend: 0.86, shot: 1.4 },
  "very-attacking": { attack: 1.3, defend: 0.7, shot: 1.85 },
};

/**
 * How much a mentality moves one side of a duel.
 * A strong player gains more from an instruction that asks for that skill,
 * and a weak player loses more when the instruction works against them.
 */
export function mentalityLean(mentality: Mentality, stat: number, direction: "attack" | "defend"): number {
  const base = MULT[mentality][direction];
  const skill = 0.6 + Math.min(100, Math.max(1, stat)) / 250;
  const delta = base - 1;
  if (delta === 0) return 1;
  const weight = delta > 0 ? skill : 1.2 - skill * 0.45;
  return 1 + delta * weight;
}

/** How often the side looks for a shot instead of keeping the ball. */
export function shotBias(mentality: Mentality): number {
  return MULT[mentality].shot;
}

export function planOf(club: Pick<Club, "id" | "tactic" | "plan">): MatchPlan {
  return club.plan ?? planFromTactic(club.tactic, club.id);
}

function band<T extends string>(value: number, low: T, mid: T, high: T): T {
  if (value < 40) return low;
  if (value > 64) return high;
  return mid;
}

export function mentalityFromTactic(tactic: Tactic): Mentality {
  const lean = (tactic.line + tactic.tempo) / 2;
  if (lean < 38) return "very-defensive";
  if (lean < 46) return "defensive";
  if (lean > 70) return "very-attacking";
  if (lean > 60) return "attacking";
  return "balanced";
}

export function formationFromId(id: string): FormationId {
  const index = hashSeed(`formation:${id}`) % FORMATION_IDS.length;
  return FORMATION_IDS[index];
}

/** Discrete plan read off the numbers a club was given. Does not rewrite those numbers. */
export function planFromTactic(tactic: Tactic, id: string): MatchPlan {
  return {
    formation: formationFromId(id),
    mentality: mentalityFromTactic(tactic),
    tempo: band<TempoLevel>(tactic.tempo, "low", "normal", "high"),
    pressing: band<PressLevel>(tactic.pressing, "low", "medium", "high"),
    line: band<LineLevel>(tactic.line, "deep", "normal", "high"),
    width: band<WidthLevel>(tactic.width, "narrow", "normal", "wide"),
    lineup: [],
  };
}

/** The number the engine already understands, for the one control the desk just moved. */
export function axisValue(level: TempoLevel | PressLevel | LineLevel | WidthLevel): number {
  if (level === "low" || level === "deep" || level === "narrow") return 30;
  if (level === "high" || level === "wide") return 76;
  return 52;
}

export function tacticWithPlan(tactic: Tactic, plan: MatchPlan, touched?: keyof MatchPlan): Tactic {
  if (!touched || touched === "formation" || touched === "mentality" || touched === "lineup") return tactic;
  if (touched === "tempo") return { ...tactic, tempo: axisValue(plan.tempo) };
  if (touched === "pressing") return { ...tactic, pressing: axisValue(plan.pressing) };
  if (touched === "line") return { ...tactic, line: axisValue(plan.line) };
  return { ...tactic, width: axisValue(plan.width) };
}

export function withPlan(club: Club, plan: MatchPlan, touched?: keyof MatchPlan): Club {
  return { ...club, plan, tactic: tacticWithPlan(club.tactic, plan, touched) };
}

/** Every shape fields a keeper and ten outfield players. */
export function formationIsEleven(id: FormationId): boolean {
  const slots = formationSlots(id);
  return slots.length === 11 && slots[0]?.role === "GK";
}
