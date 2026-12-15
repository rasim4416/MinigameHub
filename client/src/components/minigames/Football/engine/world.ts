import { CLUB_COLORS, CLUB_NAME_TEMPLATES, CREST_PATTERNS } from "./data/clubStyle";
import { SQUAD_TEMPLATE } from "./data/positions";
import { freshTactic, pitchForLevel } from "./form";
import { planFromTactic } from "./match/plan";
import { nameKey, suggestShortName } from "./naming";
import { ageIn, generatePlayer } from "./players";
import type { Rng } from "./rng";
import { clampStat, overall } from "./stats";
import type { CareerSave, Club, ClubIdentity, Country, Difficulty, Division, Player, World } from "./types";

/** How far the user's club sits from its tier's level at the start of a career. */
export const USER_LEVEL_OFFSET: Record<Difficulty, number> = { easy: 3, normal: 0, hard: -3 };

const MIN_INITIAL_AGE = 17;
const MAX_INITIAL_AGE = 36;

export interface WorldOptions {
  country: Country;
  season: number;
  userClub: ClubIdentity;
  difficulty: Difficulty;
}

/** Bigger cities are likelier to host clubs higher up the pyramid. */
function cityWeight(size: 1 | 2 | 3, tierIndex: number, tierCount: number): number {
  const height = 1 - tierIndex / Math.max(1, tierCount - 1);
  return 1 + (size - 1) * height * 2.5 + (3 - size) * (1 - height);
}

function initialAge(rng: Rng): number {
  return Math.min(MAX_INITIAL_AGE, Math.max(MIN_INITIAL_AGE, Math.round(rng.normal(25.5, 4.5))));
}

/**
 * Builds the whole domestic pyramid: every division, its clubs and their
 * 22-man squads. The user's club takes a slot in the bottom tier's first group.
 */
export function generateWorld(rng: Rng, opts: WorldOptions): { world: World; userClubId: string } {
  const { country, season } = opts;
  let nextId = 1;
  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const divisions: Division[] = [];
  const usedNames = new Set([nameKey(opts.userClub.name)]);
  const bottom = country.pyramid.length - 1;
  let userClubId = "";

  const spawnSquad = (club: Club) => {
    for (const position of SQUAD_TEMPLATE) {
      const id = `p${nextId++}`;
      players[id] = generatePlayer(rng, {
        id,
        clubId: club.id,
        position,
        age: initialAge(rng),
        season,
        level: club.level,
        nationalityWeights: country.nationalityWeights,
      });
    }
  };

  const aiIdentity = (tierIndex: number): ClubIdentity => {
    for (let attempt = 0; ; attempt++) {
      const city = rng.weighted(
        country.cities.map((c) => ({ value: c, weight: cityWeight(c.size, tierIndex, country.pyramid.length) })),
      );
      const name = rng.pick(CLUB_NAME_TEMPLATES)(city.name);
      if (usedNames.has(nameKey(name))) {
        if (attempt > 500) throw new Error("Ran out of unique club names");
        continue;
      }
      usedNames.add(nameKey(name));
      const [primary, secondary] = rng.shuffle(CLUB_COLORS).slice(0, 2);
      return {
        name,
        shortName: suggestShortName(name),
        countryId: country.id,
        cityId: city.id,
        colors: { primary: primary.hex, secondary: secondary.hex },
        pattern: rng.pick(CREST_PATTERNS).id,
        founded: rng.int(1920, season - 5),
      };
    }
  };

  country.pyramid.forEach((tier, tierIndex) => {
    tier.groups.forEach((groupName, groupIndex) => {
      const division: Division = { id: `d${tierIndex + 1}-${groupIndex + 1}`, tier: tierIndex + 1, name: groupName, clubIds: [] };
      for (let slot = 0; slot < tier.clubsPerGroup; slot++) {
        const isUser = tierIndex === bottom && groupIndex === 0 && slot === 0;
        const level = isUser ? tier.level + USER_LEVEL_OFFSET[opts.difficulty] : Math.round(tier.level + rng.normal(0, 3));
        const id = `c${nextId++}`;
        const tactic = freshTactic(rng);
        const club: Club = {
          id,
          identity: isUser ? { ...opts.userClub } : aiIdentity(tierIndex),
          level,
          tactic,
          plan: planFromTactic(tactic, id),
          cohesion: clampStat(rng.normal(62, 7)),
          pitch: pitchForLevel(level),
        };
        if (isUser) userClubId = club.id;
        clubs[club.id] = club;
        division.clubIds.push(club.id);
        spawnSquad(club);
      }
      divisions.push(division);
    });
  });

  return { world: { countryId: country.id, clubs, players, divisions, nextId }, userClubId };
}

export function userClubOf(career: Pick<CareerSave, "world" | "userClubId">): Club {
  return career.world.clubs[career.userClubId];
}

export function squadOf(world: World, clubId: string): Player[] {
  return Object.values(world.players).filter((p) => p.clubId === clubId);
}

export function divisionOf(world: World, clubId: string): Division | undefined {
  return world.divisions.find((d) => d.clubIds.includes(clubId));
}

/** Average overall of the best keeper and the ten best outfield players. */
export function teamStrength(squad: readonly Player[]): number {
  const rated = squad.map((p) => ({ p, ovr: overall(p) })).sort((a, b) => b.ovr - a.ovr);
  const keeper = rated.find((r) => r.p.position === "GK");
  const outfield = rated.filter((r) => r.p.position !== "GK").slice(0, 10);
  const xi = keeper ? [keeper, ...outfield] : outfield;
  if (xi.length === 0) return 0;
  return Math.round(xi.reduce((s, r) => s + r.ovr, 0) / xi.length);
}

export function averageAge(squad: readonly Player[], season: number): number {
  if (squad.length === 0) return 0;
  return squad.reduce((s, p) => s + ageIn(p, season), 0) / squad.length;
}
