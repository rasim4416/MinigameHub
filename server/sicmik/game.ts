import { randomBytes, randomInt } from "crypto";
import {
  SICMIK_MAX_ROUNDS,
  SICMIK_MIN_ROUNDS,
  SICMIK_POINTS,
  SICMIK_VOTE_SECONDS_OPTIONS,
  SICMIK_WRITE_SECONDS_OPTIONS,
  type SicmikSettings,
} from "@shared/sicmik";

export type RandomInt = (maxExclusive: number) => number;

const cryptoRandomInt: RandomInt = (maxExclusive) => randomInt(maxExclusive);

export function shuffle<T>(items: readonly T[], rand: RandomInt = cryptoRandomInt): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Case-, accent- and punctuation-insensitive form ("Atatürk!" and "ataturk" match). */
export function normalizeAnswer(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function tokens(normalized: string): string[] {
  return normalized ? normalized.split(" ") : [];
}

function containsRun(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

/** Short words like "su" are too common to count as a partial match; numbers always count. */
function isSignificant(run: string[]): boolean {
  const joined = run.join("");
  return joined.length >= 3 || /^\d+$/.test(joined);
}

/**
 * A fake answer may not be the truth in disguise: an exact match, or one side
 * containing the other as whole words ("Atatürk" vs "Mustafa Kemal Atatürk").
 */
export function isTooCloseToTruth(fake: string, truths: readonly string[]): boolean {
  const fakeTokens = tokens(normalizeAnswer(fake));
  if (fakeTokens.length === 0) return false;
  return truths.some((truth) => {
    const truthTokens = tokens(normalizeAnswer(truth));
    if (truthTokens.length === 0) return false;
    if (truthTokens.join(" ") === fakeTokens.join(" ")) return true;
    return (
      (isSignificant(fakeTokens) && containsRun(truthTokens, fakeTokens)) ||
      (isSignificant(truthTokens) && containsRun(fakeTokens, truthTokens))
    );
  });
}

export interface RoundOption {
  id: string;
  text: string;
  correct: boolean;
  /** A decoy from the question bank standing in for a player who wrote nothing. */
  house: boolean;
  authorIds: string[];
}

export interface BuildOptionsInput {
  answer: string;
  /** In submission order; identical fakes merge into one option with several authors. */
  fakes: ReadonlyArray<{ playerId: string; text: string }>;
  decoys?: readonly string[];
  /** Decoys top the list up to this many options (players + 1). */
  targetCount: number;
  rand?: RandomInt;
  makeId?: () => string;
}

export function buildOptions(input: BuildOptionsInput): RoundOption[] {
  const rand = input.rand ?? cryptoRandomInt;
  const makeId = input.makeId ?? (() => randomBytes(4).toString("hex"));
  const byKey = new Map<string, RoundOption>();
  const options: RoundOption[] = [];

  const add = (text: string, kind: "truth" | "fake" | "house", authorId?: string) => {
    const key = normalizeAnswer(text);
    if (!key) return;
    const existing = byKey.get(key);
    if (existing) {
      if (authorId && !existing.correct && !existing.house && !existing.authorIds.includes(authorId)) {
        existing.authorIds.push(authorId);
      }
      return;
    }
    const option: RoundOption = {
      id: makeId(),
      text,
      correct: kind === "truth",
      house: kind === "house",
      authorIds: authorId ? [authorId] : [],
    };
    byKey.set(key, option);
    options.push(option);
  };

  add(input.answer, "truth");
  for (const fake of input.fakes) add(fake.text, "fake", fake.playerId);
  for (const decoy of shuffle(input.decoys ?? [], rand)) {
    if (options.length >= input.targetCount) break;
    add(decoy, "house");
  }
  return shuffle(options, rand);
}

export interface RoundScore {
  deltas: Record<string, number>;
  correctVoterIds: string[];
  fooled: Array<{ authorId: string; voterId: string }>;
}

/** votes: voter id → option id. */
export function scoreRound(
  options: readonly RoundOption[],
  votes: ReadonlyMap<string, string>,
): RoundScore {
  const byId = new Map(options.map((o) => [o.id, o]));
  const deltas: Record<string, number> = {};
  const correctVoterIds: string[] = [];
  const fooled: RoundScore["fooled"] = [];
  const add = (playerId: string, points: number) => {
    deltas[playerId] = (deltas[playerId] ?? 0) + points;
  };

  for (const [voterId, optionId] of Array.from(votes)) {
    const option = byId.get(optionId);
    if (!option) continue;
    if (option.correct) {
      add(voterId, SICMIK_POINTS.correct);
      correctVoterIds.push(voterId);
      continue;
    }
    for (const authorId of option.authorIds) {
      if (authorId === voterId) continue;
      add(authorId, SICMIK_POINTS.perFooled);
      fooled.push({ authorId, voterId });
    }
  }
  return { deltas, correctVoterIds, fooled };
}

/** Prefers questions this room hasn't seen yet. */
export function pickQuestions<T extends { id: string }>(
  pool: readonly T[],
  count: number,
  used: ReadonlySet<string>,
  rand: RandomInt = cryptoRandomInt,
): T[] {
  const fresh = shuffle(pool.filter((q) => !used.has(q.id)), rand);
  const seen = shuffle(pool.filter((q) => used.has(q.id)), rand);
  return [...fresh, ...seen].slice(0, Math.max(0, Math.min(count, pool.length)));
}

function pickAllowed(value: unknown, allowed: readonly number[], fallback: number): number {
  return typeof value === "number" && allowed.includes(value) ? value : fallback;
}

function pickInRange(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

export function applySettingsPatch(
  current: SicmikSettings,
  patch: unknown,
  categoryIds: readonly string[],
): SicmikSettings {
  if (!patch || typeof patch !== "object") return current;
  const p = patch as Record<string, unknown>;
  return {
    rounds: pickInRange(p.rounds, SICMIK_MIN_ROUNDS, SICMIK_MAX_ROUNDS, current.rounds),
    writeSeconds: pickAllowed(p.writeSeconds, SICMIK_WRITE_SECONDS_OPTIONS, current.writeSeconds),
    voteSeconds: pickAllowed(p.voteSeconds, SICMIK_VOTE_SECONDS_OPTIONS, current.voteSeconds),
    categoryId:
      typeof p.categoryId === "string" && categoryIds.includes(p.categoryId)
        ? p.categoryId
        : current.categoryId,
  };
}
