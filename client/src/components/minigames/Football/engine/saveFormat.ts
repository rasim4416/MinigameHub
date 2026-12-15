import { buildSeasonCalendar } from "./calendar";
import { ANADOLU, findCountry } from "./data/countries";
import { ensureMatchState, ensurePlans } from "./form";
import { welcomeMail } from "./training";
import { Rng } from "./rng";
import { standingsFromEvents } from "./standings";
import type { CareerMeta, CareerSave, Club, ClubIdentity, Difficulty, GameDate, Player, World } from "./types";
import { generateWorld } from "./world";

export const SAVE_VERSION = 7;

type AnySave = Record<string, unknown> & { version: number };

/**
 * `MIGRATIONS[n]` upgrades a version-n save to version n+1. Each step must be
 * pure and must keep working on saves written by older builds forever.
 */
const MIGRATIONS: Record<number, (save: AnySave) => AnySave> = {
  /** v1 only knew the user's club; v2 adds the generated pyramid around it. */
  1: (save) => {
    const { club, ...rest } = save as AnySave & {
      club: ClubIdentity;
      difficulty: Difficulty;
      date: GameDate;
      rngState: number;
    };
    const rng = new Rng(rest.rngState);
    const { world, userClubId } = generateWorld(rng.fork("world"), {
      country: findCountry(club.countryId) ?? ANADOLU,
      season: rest.date.season,
      difficulty: rest.difficulty,
      userClub: club,
    });
    return { ...rest, rngState: rng.state, world, userClubId };
  },
  /** v2 had a world but no clock. v3 schedules the season and starts on opening day. */
  2: (save) => {
    const date = save.date as { season: number };
    const world = save.world as World;
    const country = findCountry(world.countryId) ?? ANADOLU;
    const calendar = buildSeasonCalendar(world, date.season);
    return {
      ...save,
      date: { season: date.season, day: 0 },
      calendar,
      standings: standingsFromEvents(world, calendar.events, country),
    };
  },
  /** v3 had a calendar but no fitness, tactics or pitch. v4 fills them without touching the career rng. */
  3: (save) => {
    const world = save.world as World;
    return { ...save, world: ensureMatchState(world) };
  },
  /** v4 had fitness but no shape, mentality or a held match. v5 fills the plan without touching the career rng. */
  4: (save) => {
    const world = ensurePlans(save.world as World);
    return { ...save, world, heldMatch: null };
  },
  /** v5 had no weekly training plan and no inbox. v6 adds both without touching the career rng. */
  5: (save) => {
    const date = save.date as { season: number; day: number };
    return { ...save, trainingPlans: {}, inbox: [welcomeMail(date.season, date.day)] };
  },
  /** v6 mailed every day. v7 keeps a weekday template and the gains for the weekly report. */
  6: (save) => ({ ...save, trainingPrefs: null, weekGains: [] }),
};

export class SaveFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaveFormatError";
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertCurrentShape(save: AnySave): asserts save is AnySave & CareerSave {
  const world = save.world;
  const date = save.date;
  const calendar = save.calendar;
  const standings = save.standings;
  const ok =
    typeof save.id === "string" &&
    typeof save.seed === "string" &&
    typeof save.rngState === "number" &&
    typeof save.createdAt === "number" &&
    typeof save.updatedAt === "number" &&
    typeof save.userClubId === "string" &&
    isObject(save.manager) &&
    isObject(world) &&
    isObject(world.clubs) &&
    isObject(world.players) &&
    Array.isArray(world.divisions) &&
    isObject(world.clubs[save.userClubId]) &&
    isObject((world.clubs[save.userClubId] as Club).tactic) &&
    isObject((world.clubs[save.userClubId] as Club).plan) &&
    typeof (world.clubs[save.userClubId] as Club).cohesion === "number" &&
    typeof (world.clubs[save.userClubId] as Club).pitch === "number" &&
    Object.values(world.players as Record<string, Player>)
      .filter((player) => player.clubId === save.userClubId)
      .every((player) => isObject(player.form)) &&
    isObject(date) &&
    typeof date.season === "number" &&
    typeof date.day === "number" &&
    isObject(calendar) &&
    Array.isArray(calendar.events) &&
    isObject(standings) &&
    isObject(standings.tables) &&
    isObject(save.finances) &&
    isObject(save.trainingPlans) &&
    (save.trainingPrefs === null || (isObject(save.trainingPrefs) && Array.isArray(save.trainingPrefs.days))) &&
    Array.isArray(save.weekGains) &&
    Array.isArray(save.inbox);
  if (!ok) throw new SaveFormatError("Kayıt dosyası bozuk görünüyor.");
}

/** Brings any stored save up to SAVE_VERSION, or throws a SaveFormatError. */
export function migrateSave(raw: unknown): CareerSave {
  if (!isObject(raw) || typeof raw.version !== "number" || !Number.isInteger(raw.version) || raw.version < 1) {
    throw new SaveFormatError("Kayıt dosyası tanınmadı.");
  }
  if (raw.version > SAVE_VERSION) {
    throw new SaveFormatError("Bu kayıt oyunun daha yeni bir sürümüyle oluşturulmuş.");
  }
  let save = raw as AnySave;
  while (save.version < SAVE_VERSION) {
    const step = MIGRATIONS[save.version];
    if (!step) throw new SaveFormatError(`Sürüm ${save.version} kaydı yükseltilemiyor.`);
    try {
      save = { ...step(save), version: save.version + 1 };
    } catch (error) {
      if (error instanceof SaveFormatError) throw error;
      throw new SaveFormatError(`Sürüm ${save.version} kaydı yükseltilemedi.`);
    }
  }
  assertCurrentShape(save);
  return save;
}

export function toMeta(save: CareerSave): CareerMeta {
  const { name, shortName, cityId, countryId, colors, pattern } = save.world.clubs[save.userClubId].identity;
  return {
    id: save.id,
    version: save.version,
    createdAt: save.createdAt,
    updatedAt: save.updatedAt,
    managerName: save.manager.name,
    club: { name, shortName, cityId, countryId, colors: { ...colors }, pattern },
    season: save.date.season,
    difficulty: save.difficulty,
  };
}
