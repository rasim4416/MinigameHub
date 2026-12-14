import { ageIn, fullName, generatePlayer, retirementChance, YOUTH_AGE } from "./players";
import type { Rng } from "./rng";
import type { Country, Player, World } from "./types";

export interface Retirement {
  playerId: string;
  name: string;
  age: number;
  clubId: string | null;
  /** The 16-year-old who took the retired player's place in the pool. */
  replacementId: string;
}

export interface SeasonEndResult {
  world: World;
  retirements: Retirement[];
}

/**
 * End-of-season player turnover, run by the calendar when the season rolls.
 * From 33 every player may retire, with odds that grow each year; a retired
 * player leaves the pool and a 16-year-old of the same position is spawned at
 * his club, so squad sizes stay constant.
 */
export function processSeasonEnd(world: World, country: Country, endedSeason: number, rng: Rng): SeasonEndResult {
  const players: Record<string, Player> = { ...world.players };
  const retirements: Retirement[] = [];
  let nextId = world.nextId;

  for (const player of Object.values(world.players)) {
    const age = ageIn(player, endedSeason);
    if (!rng.chance(retirementChance(age))) continue;

    delete players[player.id];
    const club = player.clubId ? world.clubs[player.clubId] : undefined;
    const id = `p${nextId++}`;
    players[id] = generatePlayer(rng, {
      id,
      clubId: club ? club.id : null,
      position: player.position,
      age: YOUTH_AGE,
      season: endedSeason + 1,
      level: club ? club.level : country.pyramid[country.pyramid.length - 1].level,
      nationalityWeights: country.nationalityWeights,
    });
    retirements.push({ playerId: player.id, name: fullName(player), age, clubId: player.clubId, replacementId: id });
  }

  return { world: { ...world, players, nextId }, retirements };
}
