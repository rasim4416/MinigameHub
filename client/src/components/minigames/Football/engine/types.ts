export type Difficulty = "easy" | "normal" | "hard";

export type CrestPattern = "solid" | "stripes" | "halves" | "sash" | "hoops" | "chevron";

export type Nationality = "TR" | "IT" | "ES" | "FR" | "EN";

export type Position = "GK" | "CB" | "LB" | "RB" | "DM" | "CM" | "AM" | "LW" | "RW" | "ST";

export type StatCategory = "technical" | "defending" | "physical" | "mental" | "goalkeeping";

export type StatId =
  | "finishing"
  | "passing"
  | "dribbling"
  | "firstTouch"
  | "crossing"
  | "longShots"
  | "tackling"
  | "marking"
  | "positioning"
  | "heading"
  | "interceptions"
  | "pace"
  | "acceleration"
  | "stamina"
  | "strength"
  | "agility"
  | "vision"
  | "decisions"
  | "composure"
  | "workRate"
  | "concentration"
  | "reflexes"
  | "handling"
  | "oneOnOnes"
  | "gkPositioning"
  | "distribution";

/** Every stat is an integer from 1 to 100. */
export type Attributes = Record<StatId, number>;

export interface ClubColors {
  primary: string;
  secondary: string;
}

export interface City {
  id: string;
  name: string;
  /** 1 = town, 2 = mid-sized city, 3 = metropolis; drives fan base and income later on. */
  size: 1 | 2 | 3;
}

export interface TierSpec {
  name: string;
  /** One name per group; a single-group tier lists just the league name. */
  groups: readonly string[];
  clubsPerGroup: number;
  /** Typical player overall in this tier. */
  level: number;
}

export interface Country {
  id: string;
  name: string;
  cities: readonly City[];
  /** Domestic tiers from the top down. */
  pyramid: readonly TierSpec[];
  /** Relative odds of each nationality when this country's clubs spawn players. */
  nationalityWeights: Readonly<Record<Nationality, number>>;
}

export interface ClubIdentity {
  name: string;
  shortName: string;
  countryId: string;
  cityId: string;
  colors: ClubColors;
  pattern: CrestPattern;
  founded: number;
}

export interface Club {
  id: string;
  identity: ClubIdentity;
  /** Typical overall of the players this club produces; youth intake is drawn around it. */
  level: number;
}

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  nationality: Nationality;
  birthYear: number;
  position: Position;
  attributes: Attributes;
  /** Overall the player can grow towards (1–100). */
  potential: number;
  clubId: string | null;
}

export interface Division {
  id: string;
  /** 1 is the top tier. */
  tier: number;
  name: string;
  clubIds: string[];
}

export interface World {
  countryId: string;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  divisions: Division[];
  /** Next free number for generated club and player ids. */
  nextId: number;
}

export interface GameDate {
  /** Calendar year the season starts in: 2026 is the 2026/27 season. */
  season: number;
  week: number;
}

export interface CareerSave {
  version: number;
  id: string;
  createdAt: number;
  updatedAt: number;
  seed: string;
  rngState: number;
  difficulty: Difficulty;
  manager: { name: string };
  userClubId: string;
  world: World;
  date: GameDate;
  finances: { balance: number };
}

/** The small summary kept beside each save so the career list loads without reading whole saves. */
export interface CareerMeta {
  id: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  managerName: string;
  club: Pick<ClubIdentity, "name" | "shortName" | "cityId" | "countryId" | "colors" | "pattern">;
  season: number;
  difficulty: Difficulty;
}
