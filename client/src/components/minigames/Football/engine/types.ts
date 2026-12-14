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
  /** Clubs each group sends up. The top tier is 0. */
  promotePerGroup: number;
  /**
   * Extra promotion places for the best runners-up across this tier's groups.
   * A runner-up is the club that finishes immediately outside the direct places.
   */
  promoteBestRunnersUp: number;
  /** Clubs each group sends down. The bottom tier is 0. */
  relegatePerGroup: number;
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

/** How the side tries to play. Each axis is 1–100. Edited in a later phase; the engine reads it now. */
export interface Tactic {
  /** How hard the team steps onto the opponent. */
  pressing: number;
  /** How quickly the ball is moved forward. */
  tempo: number;
  /** How much of the play goes through the wings. */
  width: number;
  /** How high the defensive line holds. */
  line: number;
}

export interface Club {
  id: string;
  identity: ClubIdentity;
  /** Typical overall of the players this club produces; youth intake is drawn around it. */
  level: number;
  tactic: Tactic;
  /** 1–100. How well the squad understands each other. Passes lean on this. */
  cohesion: number;
  /** 1–100. The home pitch. A poor surface makes the first touch and the pass less sure. */
  pitch: number;
}

/** Condition that carries from match to match. The engine reads it; the squad shows an injury or a ban. */
export interface PlayerForm {
  /** 1–100 freshness. */
  condition: number;
  /** 0–100 tiredness. A hard match leaves some of it for the next one. */
  fatigue: number;
  /** 1–100. Confidence, including decisions under pressure. */
  morale: number;
  /** Days until the player can be picked again. */
  injuryDays: number;
  /** Matches left to sit out after a red card. */
  banMatches: number;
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
  form: PlayerForm;
}

export type Weather = "clear" | "rain" | "wind" | "snow";

export type CommentaryTone = "normal" | "goal" | "red" | "penalty" | "injury";

/** One sentence the ticker can show. Written when the match is played, so a reload repeats the same text. */
export interface CommentaryLine {
  minute: number;
  text: string;
  importance: "note" | "notable" | "major";
  tone: CommentaryTone;
  homeGoals: number;
  awayGoals: number;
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
  /**
   * Days since 1 August of `season`. 0 is opening day, before any match.
   * Training, transfers and finances will schedule against this same index.
   */
  day: number;
}

/** Result from one club's point of view. */
export type MatchOutcome = "W" | "D" | "L";

export interface MatchResult {
  homeGoals: number;
  awayGoals: number;
}

interface ScheduledEvent {
  id: string;
  season: number;
  /** Same scale as `GameDate.day`. */
  day: number;
  status: "pending" | "done";
}

export interface MatchEvent extends ScheduledEvent {
  kind: "match";
  divisionId: string;
  /** 1-based round inside the division. */
  round: number;
  homeClubId: string;
  awayClubId: string;
  result: MatchResult | null;
  /** The user's match only. Other fixtures keep the score and leave this empty. */
  commentary?: CommentaryLine[] | null;
  weather?: Weather | null;
}

export interface SeasonEndEvent extends ScheduledEvent {
  kind: "season_end";
}

/**
 * One thing the clock knows how to run. A new system adds a `kind` and a
 * branch in `advanceDay` instead of keeping its own clock.
 */
export type CalendarEvent = MatchEvent | SeasonEndEvent;

export interface Calendar {
  events: CalendarEvent[];
}

export interface VenueRecord {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

/** Where the row sits in the promotion and relegation picture. */
export type TableZone = "title" | "promotion" | "safe" | "relegation";

/** Whether the club can still finish the season as champion. */
export type TitleStatus = "champion" | "leader" | "contending" | "eliminated";

export interface StandingRow {
  clubId: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** Oldest match first. The table shows the last five. */
  form: MatchOutcome[];
  home: VenueRecord;
  away: VenueRecord;
  zone: TableZone;
  title: TitleStatus;
}

export interface Standings {
  /** Division id → rows, leader first. */
  tables: Record<string, StandingRow[]>;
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
  /** Every dated event for the current season. Rebuilt when a season rolls. */
  calendar: Calendar;
  standings: Standings;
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
