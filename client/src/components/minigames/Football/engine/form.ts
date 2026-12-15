import { planFromTactic } from "./match/plan";
import { Rng, hashSeed } from "./rng";
import type { Club, Player, PlayerForm, Tactic, World } from "./types";

function clampRange(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** A fresh player's body and mood. Fatigue starts at zero; the matches put it there. */
export function freshForm(rng: Rng): PlayerForm {
  return {
    condition: clampRange(rng.normal(88, 4), 1, 100),
    fatigue: 0,
    morale: clampRange(rng.normal(64, 6), 1, 100),
    injuryDays: 0,
    banMatches: 0,
  };
}

export function freshTactic(rng: Rng): Tactic {
  const axis = () => clampRange(rng.normal(52, 10), 1, 100);
  return { pressing: axis(), tempo: axis(), width: axis(), line: axis() };
}

/** Better clubs keep a better pitch. The surface is a property of the ground, not a dice roll. */
export function pitchForLevel(level: number): number {
  return clampRange(28 + level * 0.6, 1, 100);
}

export function formFromId(id: string): PlayerForm {
  return freshForm(new Rng(hashSeed(`form:${id}`)));
}

export function tacticFromId(id: string): Tactic {
  return freshTactic(new Rng(hashSeed(`tactic:${id}`)));
}

export function cohesionFromId(id: string): number {
  return clampRange(new Rng(hashSeed(`cohesion:${id}`)).normal(62, 7), 1, 100);
}

/**
 * One quiet day. Fatigue eases, condition comes back, an injury counts down.
 * A ban is not touched here: it is served by missing a match.
 */
export function recoverOneDay(world: World): World {
  let copy: Record<string, Player> | null = null;
  for (const player of Object.values(world.players)) {
    const form = player.form;
    if (!form) continue;
    const injuryDays = Math.max(0, form.injuryDays - 1);
    const injured = injuryDays > 0;
    const fatigue = Math.max(0, form.fatigue - (injured ? 2 : 3));
    const condition = Math.min(100, form.condition + (injured ? 1 : 3));
    if (injuryDays === form.injuryDays && fatigue === form.fatigue && condition === form.condition) continue;
    if (!copy) copy = { ...world.players };
    copy[player.id] = { ...player, form: { ...form, injuryDays, fatigue, condition } };
  }
  return copy ? { ...world, players: copy } : world;
}

/** Writes fitness, tactics and pitch onto a world that was saved before they existed. Does not touch the career rng. */
export function ensureMatchState(world: World): World {
  let clubs: Record<string, Club> | null = null;
  for (const club of Object.values(world.clubs)) {
    if (club.tactic && typeof club.cohesion === "number" && typeof club.pitch === "number") continue;
    if (!clubs) clubs = { ...world.clubs };
    clubs[club.id] = {
      ...club,
      tactic: club.tactic ?? tacticFromId(club.id),
      cohesion: typeof club.cohesion === "number" ? club.cohesion : cohesionFromId(club.id),
      pitch: typeof club.pitch === "number" ? club.pitch : pitchForLevel(club.level),
    };
  }

  let players: Record<string, Player> | null = null;
  for (const player of Object.values(world.players)) {
    if (player.form) continue;
    if (!players) players = { ...world.players };
    players[player.id] = { ...player, form: formFromId(player.id) };
  }

  if (!clubs && !players) return world;
  return { ...world, clubs: clubs ?? world.clubs, players: players ?? world.players };
}

/** Adds a match plan for clubs saved before the desk could pick a shape. Does not touch the career rng. */
export function ensurePlans(world: World): World {
  let clubs: Record<string, Club> | null = null;
  for (const club of Object.values(world.clubs)) {
    if (club.plan) continue;
    if (!clubs) clubs = { ...world.clubs };
    clubs[club.id] = { ...club, plan: planFromTactic(club.tactic, club.id) };
  }
  return clubs ? { ...world, clubs } : world;
}

export function applyEffects(world: World, effects: readonly { playerId: string; form: PlayerForm }[]): World {
  if (effects.length === 0) return world;
  const players = { ...world.players };
  for (const effect of effects) {
    const player = players[effect.playerId];
    if (!player) continue;
    players[effect.playerId] = { ...player, form: effect.form };
  }
  return { ...world, players };
}
