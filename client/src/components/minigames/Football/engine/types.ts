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

/** How the side tries to play. Each axis is 1–100. The match plan writes these when a control is moved. */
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

/** Outfield shape, not counting the goalkeeper. Every shape has ten outfield slots. */
export type FormationId =
  | "4-4-2"
  | "4-3-3"
  | "4-2-3-1"
  | "4-1-4-1"
  | "4-5-1"
  | "4-4-1-1"
  | "4-2-2-2"
  | "4-1-2-1-2"
  | "4-3-1-2"
  | "3-5-2"
  | "3-4-3"
  | "3-4-1-2"
  | "5-3-2"
  | "5-4-1"
  | "5-2-3";

/** Risk the side is willing to take. It scales attacking and defending chances. */
export type Mentality = "very-defensive" | "defensive" | "balanced" | "attacking" | "very-attacking";

export type TempoLevel = "low" | "normal" | "high";
export type PressLevel = "low" | "medium" | "high";
export type LineLevel = "deep" | "normal" | "high";
export type WidthLevel = "narrow" | "normal" | "wide";

/** What the desk sends the team out with. The engine reads it on the next action. */
export interface MatchPlan {
  formation: FormationId;
  mentality: Mentality;
  tempo: TempoLevel;
  pressing: PressLevel;
  line: LineLevel;
  width: WidthLevel;
  /** Eleven player ids in slot order. Empty until someone picks a side. */
  lineup: string[];
}

export interface Club {
  id: string;
  identity: ClubIdentity;
  /** Typical overall of the players this club produces; youth intake is drawn around it. */
  level: number;
  tactic: Tactic;
  /** Shape, mentality and the chosen eleven. Derived from the tactic until the desk edits it. */
  plan: MatchPlan;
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
  /** The user's match only. One frame per logged action, so a reload can replay the pitch. */
  frames?: PitchFrame[] | null;
}

/** A saved picture of one action, compact enough to keep for the user's match. */
export interface PitchFrame {
  minute: number;
  half: 1 | 2;
  /** The side that played the action. */
  home: boolean;
  bx: number;
  by: number;
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  actorId: string;
  kind: string;
  result: string;
  card: string;
  corner: boolean;
  goal: boolean;
  penalty: boolean;
  injury: boolean;
  homeXI?: string[];
  awayXI?: string[];
  homeFormation?: FormationId;
  awayFormation?: FormationId;
}

/** The forked rng of a user match that is waiting for a lineup. */
export interface HeldMatch {
  eventId: string;
  rngState: number;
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
  /** Set on a match day until the user's match is played. Null on every other day. */
  heldMatch: HeldMatch | null;
  /** Plans for the user's squad, keyed by `season:day`. A missing day is a rest day. */
  trainingPlans: Record<string, TrainingSession[]>;
  /** Monday-first template. Null until the user saves a week. */
  trainingPrefs: TrainingPrefs | null;
  /** Stat gains waiting for the Sunday report. */
  weekGains: TrainingGainRecord[];
  /** Newest first. Weekly reports, injuries and the user's own match. */
  inbox: ClubMail[];
}

export type TrainingCategory = "technical" | "mental" | "physical" | "defending" | "attacking" | "mixed" | "goalkeeping";

export type TrainingTempo = "light" | "medium" | "heavy";

/** One of the three groups on a training day. */
export interface TrainingSession {
  category: TrainingCategory;
  tempo: TrainingTempo;
  playerIds: string[];
}

/** Seven days, Monday first. An empty day is a rest day. */
export interface TrainingPrefs {
  days: TrainingSession[][];
}

export interface TrainingGainRecord {
  playerId: string;
  stat: StatId;
}

export interface ClubMail {
  id: string;
  season: number;
  day: number;
  title: string;
  body: string;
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
