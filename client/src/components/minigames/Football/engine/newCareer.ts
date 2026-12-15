import { buildSeasonCalendar } from "./calendar";
import { ANADOLU, findCity, findCountry } from "./data/countries";
import { standingsFromEvents } from "./standings";
import { CLUB_COLORS, CLUB_NAME_TEMPLATES, CREST_PATTERNS } from "./data/clubStyle";
import { SHORT_NAME_MAX, cleanShortName, collapseSpaces, suggestShortName } from "./naming";
import { Rng, hashSeed, randomSeedText } from "./rng";
import { SAVE_VERSION } from "./saveFormat";
import { welcomeMail } from "./training";
import type { CareerSave, ClubColors, Country, CrestPattern, Difficulty } from "./types";
import { generateWorld } from "./world";

export { cleanShortName, suggestShortName };

export const MANAGER_NAME_LIMITS = { min: 2, max: 24 } as const;
export const CLUB_NAME_LIMITS = { min: 3, max: 32 } as const;
export const SHORT_NAME_LIMITS = { min: 2, max: SHORT_NAME_MAX } as const;
export const SEED_MAX_LENGTH = 24;

export const DIFFICULTIES: Record<Difficulty, { label: string; description: string; startingBalance: number }> = {
  easy: {
    label: "Kolay",
    description: "Cömert bir başlangıç bütçesi ve sabırlı bir taraftar.",
    startingBalance: 400_000,
  },
  normal: {
    label: "Normal",
    description: "Bütçe kısıtlı, her harcama düşünülerek yapılmalı.",
    startingBalance: 250_000,
  },
  hard: {
    label: "Zor",
    description: "Kasa neredeyse boş. Her kuruşun hesabını vereceksin.",
    startingBalance: 120_000,
  },
};

export interface NewCareerInput {
  managerName: string;
  clubName: string;
  shortName: string;
  countryId: string;
  cityId: string;
  colors: ClubColors;
  pattern: CrestPattern;
  difficulty: Difficulty;
  /** Empty means "pick one for me". */
  seed: string;
  startYear: number;
}

export type NewCareerErrors = Partial<Record<keyof NewCareerInput, string>>;

export function validateNewCareer(input: NewCareerInput): NewCareerErrors {
  const errors: NewCareerErrors = {};
  const manager = collapseSpaces(input.managerName);
  const club = collapseSpaces(input.clubName);
  const short = cleanShortName(input.shortName);

  if (manager.length < MANAGER_NAME_LIMITS.min) errors.managerName = "Menajer adı en az 2 harf olmalı.";
  else if (manager.length > MANAGER_NAME_LIMITS.max) errors.managerName = `Menajer adı en fazla ${MANAGER_NAME_LIMITS.max} karakter olabilir.`;

  if (club.length < CLUB_NAME_LIMITS.min) errors.clubName = "Kulüp adı en az 3 harf olmalı.";
  else if (club.length > CLUB_NAME_LIMITS.max) errors.clubName = `Kulüp adı en fazla ${CLUB_NAME_LIMITS.max} karakter olabilir.`;

  if (short.length < SHORT_NAME_LIMITS.min) errors.shortName = "Kısaltma 2–4 harf olmalı.";

  if (!findCountry(input.countryId)) errors.countryId = "Bilinmeyen ülke.";
  else if (!findCity(input.countryId, input.cityId)) errors.cityId = "Bir şehir seç.";

  if (input.colors.primary.toLowerCase() === input.colors.secondary.toLowerCase()) {
    errors.colors = "Ana renk ile ikinci renk farklı olmalı.";
  }
  if (!CREST_PATTERNS.some((p) => p.id === input.pattern)) errors.pattern = "Bilinmeyen arma deseni.";
  if (!(input.difficulty in DIFFICULTIES)) errors.difficulty = "Bir zorluk seç.";
  if (input.seed.trim().length > SEED_MAX_LENGTH) errors.seed = `Tohum en fazla ${SEED_MAX_LENGTH} karakter olabilir.`;

  return errors;
}

export interface RandomIdentity {
  clubName: string;
  shortName: string;
  cityId: string;
  colors: ClubColors;
  pattern: CrestPattern;
}

/** A plausible small-club identity, preferring towns since careers start in the amateur tier. */
export function randomIdentity(rng: Rng, country: Country = ANADOLU): RandomIdentity {
  const city = rng.weighted(country.cities.map((c) => ({ value: c, weight: 4 - c.size })));
  const clubName = rng.pick(CLUB_NAME_TEMPLATES)(city.name);
  const [primary, secondary] = rng.shuffle(CLUB_COLORS).slice(0, 2);
  return {
    clubName,
    shortName: suggestShortName(clubName),
    cityId: city.id,
    colors: { primary: primary.hex, secondary: secondary.hex },
    pattern: rng.pick(CREST_PATTERNS).id,
  };
}

export class InvalidCareerError extends Error {
  constructor(readonly errors: NewCareerErrors) {
    super(Object.values(errors)[0] ?? "Geçersiz kariyer bilgisi.");
    this.name = "InvalidCareerError";
  }
}

export function createCareer(input: NewCareerInput, opts: { id: string; now: number }): CareerSave {
  const errors = validateNewCareer(input);
  if (Object.keys(errors).length > 0) throw new InvalidCareerError(errors);

  const seed = input.seed.trim() || randomSeedText();
  const rng = new Rng(hashSeed(seed));
  const founded = rng.int(1920, input.startYear - 10);
  const country = findCountry(input.countryId)!;
  const { world, userClubId } = generateWorld(rng.fork("world"), {
    country,
    season: input.startYear,
    difficulty: input.difficulty,
    userClub: {
      name: collapseSpaces(input.clubName),
      shortName: cleanShortName(input.shortName),
      countryId: input.countryId,
      cityId: input.cityId,
      colors: { ...input.colors },
      pattern: input.pattern,
      founded,
    },
  });
  const calendar = buildSeasonCalendar(world, input.startYear);

  return {
    version: SAVE_VERSION,
    id: opts.id,
    createdAt: opts.now,
    updatedAt: opts.now,
    seed,
    rngState: rng.state,
    difficulty: input.difficulty,
    manager: { name: collapseSpaces(input.managerName) },
    userClubId,
    world,
    date: { season: input.startYear, day: 0 },
    calendar,
    standings: standingsFromEvents(world, calendar.events, country),
    finances: { balance: DIFFICULTIES[input.difficulty].startingBalance },
    heldMatch: null,
    trainingPlans: {},
    trainingPrefs: null,
    weekGains: [],
    inbox: [welcomeMail(input.startYear, 0)],
  };
}

export function seasonLabel(season: number): string {
  return `${season}/${String((season + 1) % 100).padStart(2, "0")}`;
}
