export type Difficulty = "easy" | "normal" | "hard";

export type CrestPattern = "solid" | "stripes" | "halves" | "sash" | "hoops" | "chevron";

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

export interface Country {
  id: string;
  name: string;
  cities: readonly City[];
  /** Domestic leagues from the top tier down. */
  leagueNames: readonly string[];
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
  club: ClubIdentity;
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
