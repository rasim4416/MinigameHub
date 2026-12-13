/** Wire protocol and shared limits for the Sıçmık party game (server: server/sicmik). */

export const SICMIK_WS_PATH = "/sicmik-ws";

export const SICMIK_MIN_PLAYERS = 2;
export const SICMIK_MAX_PLAYERS = 6;
export const SICMIK_NAME_MAX_LENGTH = 16;
export const SICMIK_FAKE_MAX_LENGTH = 60;
export const SICMIK_CODE_LENGTH = 5;

export const SICMIK_POINTS = {
  /** Picking the real answer. */
  correct: 1,
  /** Each other player who picks your fake answer. */
  perFooled: 2,
} as const;

export const SICMIK_MIN_ROUNDS = 3;
export const SICMIK_MAX_ROUNDS = 20;
export const SICMIK_WRITE_SECONDS_OPTIONS = [10, 15, 20, 30, 45] as const;
export const SICMIK_VOTE_SECONDS_OPTIONS = [10, 15, 20, 30] as const;

export const SICMIK_MIXED_CATEGORY_ID = "karisik";

/** Characters a player can pick; anything else gets a random free one from the server. */
export const SICMIK_AVATARS = [
  "🦊", "🐸", "🐼", "🐙", "🦄", "🐵", "🐷", "🐔",
  "🦖", "🐢", "🦉", "🐝", "🐳", "🦀", "🐌", "🦥",
  "👽", "🤖", "👻", "🤡", "🤠", "😈", "😎", "🤓",
] as const;

export function isSicmikAvatar(value: unknown): value is string {
  return typeof value === "string" && (SICMIK_AVATARS as readonly string[]).includes(value);
}

/**
 * Reveal timeline in ms, shared so the server's reveal phase lasts exactly as
 * long as the client's show: one beat per fake someone fell for, then the
 * truth, the fakes nobody picked, and the round summary.
 */
export const SICMIK_REVEAL_TIMING = {
  intro: 700,
  perFake: 2200,
  truth: 2200,
  rest: 700,
  summary: 6000,
} as const;

export function sicmikRevealMs(fooledOptions: number): number {
  const t = SICMIK_REVEAL_TIMING;
  return t.intro + fooledOptions * t.perFake + t.truth + t.rest + t.summary;
}

export interface SicmikSettings {
  rounds: number;
  writeSeconds: number;
  voteSeconds: number;
  categoryId: string;
}

export const SICMIK_DEFAULT_SETTINGS: SicmikSettings = {
  rounds: 5,
  writeSeconds: 15,
  voteSeconds: 15,
  categoryId: SICMIK_MIXED_CATEGORY_ID,
};

export type SicmikPhase = "lobby" | "writing" | "voting" | "reveal" | "finished";

export type SicmikFinishReason = "completed" | "not_enough_players";

export interface SicmikCategoryInfo {
  id: string;
  label: string;
  emoji: string;
  questionCount: number;
}

export interface SicmikPlayerStats {
  correct: number;
  fooledOthers: number;
  gotFooled: number;
}

export interface SicmikPlayerView {
  id: string;
  name: string;
  /** Stable palette index (0–5) within the room. */
  color: number;
  avatar: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  score: number;
  submitted: boolean;
  voted: boolean;
  stats: SicmikPlayerStats;
}

export interface SicmikPersonRef {
  id: string;
  name: string;
  color: number;
  avatar: string;
}

export interface SicmikOptionView {
  id: string;
  text: string;
  /** The viewer wrote this option (it can't be picked by them). */
  mine: boolean;
  /** Only sent once the round is revealed. */
  correct?: boolean;
  authors?: SicmikPersonRef[];
  voters?: SicmikPersonRef[];
}

export interface SicmikRoundView {
  number: number;
  total: number;
  prompt: string;
  categoryId: string;
  yourFake: string | null;
  yourVote: string | null;
  /** Null while fake answers are being written. */
  options: SicmikOptionView[] | null;
  /** Only sent once the round is revealed. */
  answer: string | null;
  deltas: Record<string, number> | null;
}

export interface SicmikRoomState {
  code: string;
  youId: string;
  hostId: string;
  phase: SicmikPhase;
  settings: SicmikSettings;
  categories: SicmikCategoryInfo[];
  players: SicmikPlayerView[];
  timer: { remainingMs: number; totalMs: number } | null;
  round: SicmikRoundView | null;
  finishReason: SicmikFinishReason | null;
}

export type SicmikClientMessage =
  | { type: "create"; name: string; avatar?: string }
  | { type: "join"; code: string; name: string; avatar?: string }
  | { type: "resume"; code: string; playerId: string; token: string }
  | { type: "leave" }
  | { type: "update_settings"; settings: Partial<SicmikSettings> }
  | { type: "set_ready"; ready: boolean }
  | { type: "start" }
  | { type: "submit_fake"; text: string }
  | { type: "vote"; optionId: string }
  | { type: "next" }
  | { type: "back_to_lobby" }
  | { type: "ping" };

export type SicmikErrorCode =
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "GAME_IN_PROGRESS"
  | "NAME_REQUIRED"
  | "SESSION_EXPIRED"
  | "SESSION_REPLACED"
  | "NOT_HOST"
  | "NOT_ENOUGH_PLAYERS"
  | "PLAYERS_NOT_READY"
  | "NO_QUESTIONS"
  | "ANSWER_TOO_CLOSE"
  | "ANSWER_TAKEN"
  | "EMPTY_ANSWER"
  | "OWN_ANSWER"
  | "INVALID"
  | "SERVER_BUSY";

export type SicmikServerMessage =
  | { type: "session"; code: string; playerId: string; token: string }
  | { type: "state"; state: SicmikRoomState }
  | { type: "error"; code: SicmikErrorCode; message: string }
  | { type: "left" }
  | { type: "pong" };

/** Collapses whitespace and caps length by code point so emoji are never split. */
export function cleanText(raw: unknown, maxLength: number): string {
  if (typeof raw !== "string") return "";
  return Array.from(raw.replace(/\s+/g, " ").trim()).slice(0, maxLength).join("").trim();
}

/**
 * Answers are shown in lowercase so capitals can't give the real one away.
 * Turkish rules apply (I → ı, İ → i), so foreign words with a dotless capital I
 * ("Isaac", "VIII") have to be written in lowercase at the source.
 */
export function lowercaseTr(text: string): string {
  return text.toLocaleLowerCase("tr-TR");
}

export function cleanRoomCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, SICMIK_CODE_LENGTH);
}
