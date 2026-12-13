import { randomBytes, randomInt } from "crypto";
import {
  SICMIK_MAX_ROUNDS,
  SICMIK_MIN_ROUNDS,
  SICMIK_POINTS,
  SICMIK_VOTE_SECONDS_OPTIONS,
  SICMIK_WRITE_SECONDS_OPTIONS,
  lowercaseTr,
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

// ─── Answer matching ─────────────────────────────────────────────────────────

const NUMBER_WORDS: Record<string, number> = {
  sifir: 0,
  bir: 1,
  iki: 2,
  uc: 3,
  dort: 4,
  bes: 5,
  alti: 6,
  yedi: 7,
  sekiz: 8,
  dokuz: 9,
  on: 10,
  yirmi: 20,
  otuz: 30,
  kirk: 40,
  elli: 50,
  altmis: 60,
  yetmis: 70,
  seksen: 80,
  doksan: 90,
  yuz: 100,
  bin: 1_000,
  milyon: 1_000_000,
  milyar: 1_000_000_000,
};

/** Unit abbreviations, only read as units right after a number ("14 km"). */
const UNITS: Record<string, string> = {
  km: "kilometre",
  m: "metre",
  mt: "metre",
  cm: "santimetre",
  mm: "milimetre",
  kg: "kilogram",
  g: "gram",
  gr: "gram",
  mg: "miligram",
  sa: "saat",
  dk: "dakika",
  sn: "saniye",
  c: "derece",
};

const CONNECTORS = new Set(["ve", "veya", "ile"]);
/** Words that make a different place out of a name: "Güney Sudan" isn't "Sudan". */
const QUALIFIERS = new Set([
  "kuzey",
  "guney",
  "dogu",
  "bati",
  "kuzeydogu",
  "kuzeybati",
  "guneydogu",
  "guneybati",
  "orta",
  "yeni",
  "kucuk",
]);
const ROMAN_VALUES: Record<string, number> = { i: 1, v: 5, x: 10 };
const TOKEN = /\d+(?:[.,]\d+)+|[\p{L}\p{N}]+/gu;
const NUMBER = /^\d+(?:,\d+)?$/;

const hasDigit = (token: string) => /\d/.test(token);

/** I–XXIX, as written in names like "II. Selim" or "Faktör VIII". */
function romanValue(token: string): number | null {
  if (!/^x{0,2}(?:ix|iv|v?i{0,3})$/.test(token) || !token) return null;
  let total = 0;
  for (let i = 0; i < token.length; i++) {
    const value = ROMAN_VALUES[token[i]];
    total += value < (ROMAN_VALUES[token[i + 1]] ?? 0) ? -value : value;
  }
  return total;
}

/** "eritrositler" and "eritrosit", "and dağları" and "and dağ" compare equal. */
function stripPlural(token: string): string {
  return /^(.{3,}?)(?:ler|lar)i?$/.exec(token)?.[1] ?? token;
}

/** Turns written-out numbers ("bin dokuz yüz kırk beş", "10 bin 900", "4 buçuk", "VIII") into digits. */
function unifyNumbers(words: readonly string[]): string[] {
  const out: string[] = [];
  let total = 0;
  let group = 0;
  let scale = 0;
  let spelling = false;
  let afterDigits = false;
  const flush = () => {
    if (spelling) out.push(String(total + group));
    total = 0;
    group = 0;
    scale = 0;
    spelling = false;
    afterDigits = false;
  };

  for (const word of words) {
    const spelled = NUMBER_WORDS[word];
    if (spelled !== undefined) {
      if (afterDigits && spelled < 100) flush();
      if (spelled === 100) group = (group || 1) * 100;
      else if (spelled >= 1_000) {
        total += (group || 1) * spelled;
        group = 0;
        scale = spelled;
      } else group += spelled;
      spelling = true;
      afterDigits = false;
      continue;
    }
    if (/^\d+$/.test(word)) {
      const value = Number(word);
      if (!(spelling && group === 0 && value < scale)) flush();
      group = value;
      spelling = true;
      afterDigits = true;
      continue;
    }
    flush();
    const last = out[out.length - 1] ?? "";
    if (word === "bucuk" && /^\d+$/.test(last)) {
      out[out.length - 1] = `${last},5`;
      continue;
    }
    const roman = romanValue(word);
    out.push(roman === null ? word : String(roman));
  }
  flush();
  return out;
}

/**
 * Words of an answer in a comparable form: lowercase, accent- and
 * punctuation-free, with numbers, units and plurals written one way.
 */
export function answerTokens(text: string): string[] {
  const flat = lowercaseTr(text)
    .replace(/(\d)[.,](?=\d{3}(?!\d))/g, "$1")
    .replace(/°\s*c\b/g, " derece ")
    .replace(/°/g, " derece ")
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "");
  const words = (flat.match(TOKEN) ?? []).map((w) => (hasDigit(w) ? w.replace(/\./g, ",") : w));
  const out: string[] = [];
  for (const word of unifyNumbers(words)) {
    const unit = UNITS[word];
    if (unit && NUMBER.test(out[out.length - 1] ?? "")) out.push(unit);
    else out.push(hasDigit(word) ? word : stripPlural(word));
  }
  return out;
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/**
 * Typos tolerated across a whole answer. Short answers get none, so names one
 * letter apart stay different ("Gambiya"/"Zambiya", "İran"/"Irak").
 */
function allowedEdits(length: number, singleWord: boolean): number {
  if (singleWord) return length >= 9 ? 1 : 0;
  return length < 12 ? 0 : length < 16 ? 1 : length < 24 ? 2 : 3;
}

const INITIAL = -1;

/** Edits between two words; numbers must match exactly, a lone letter may stand for a name. */
function wordCost(a: string, b: string): number {
  if (a === b) return 0;
  if (hasDigit(a) || hasDigit(b)) return Infinity;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length === 1) return long.length >= 3 && long.startsWith(short) ? INITIAL : Infinity;
  const edits = levenshtein(a, b);
  return edits <= Math.floor((long.length - 1) / 3) ? edits : Infinity;
}

/** Word-by-word match of equally long runs, allowing a few typos and initials ("M. Kemal"). */
function runsMatch(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let edits = 0;
  let anchored = false;
  let initials = false;
  for (let i = 0; i < a.length; i++) {
    const cost = wordCost(a[i], b[i]);
    if (cost === Infinity) return false;
    if (cost === INITIAL) initials = true;
    else if (cost > 0) edits += cost;
    else if (a[i].length >= 3 && !CONNECTORS.has(a[i])) anchored = true;
  }
  if (initials && !anchored) return false;
  const length = Math.max(a.join("").length, b.join("").length);
  return edits <= allowedEdits(length, a.length === 1);
}

const wordBag = (tokens: readonly string[]) => tokens.filter((t) => !CONNECTORS.has(t)).sort();

function strictKey(tokens: readonly string[]): string {
  return tokens.filter((t) => t.length === 1 || hasDigit(t)).sort().join(" ");
}

function sameTokens(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  if (a.join("") === b.join("")) return true;
  const bagA = wordBag(a);
  if (bagA.length > 0 && bagA.join(" ") === wordBag(b).join(" ")) return true;
  if (runsMatch(a, b)) return true;
  if (a.length === b.length || strictKey(a) !== strictKey(b)) return false;
  const joinedA = a.join("");
  const joinedB = b.join("");
  const allowed = allowedEdits(Math.max(joinedA.length, joinedB.length), false);
  return allowed > 0 && levenshtein(joinedA, joinedB) <= allowed;
}

/** Same answer, give or take typos, spacing, word order and spelled-out numbers. */
export function isSameAnswer(a: string, b: string): boolean {
  return sameTokens(answerTokens(a), answerTokens(b));
}

/** Short words like "su" are too common to count as a partial match; numbers always count. */
function isSignificant(tokens: readonly string[]): boolean {
  const words = tokens.filter((t) => !CONNECTORS.has(t));
  return words.some(hasDigit) || words.join("").length >= 3;
}

function wordsWithin(part: readonly string[], whole: readonly string[]): boolean {
  const need = wordBag(part);
  if (need.length < 2) return false;
  const left = new Map<string, number>();
  for (const word of wordBag(whole)) left.set(word, (left.get(word) ?? 0) + 1);
  return need.every((word) => {
    const count = left.get(word) ?? 0;
    left.set(word, count - 1);
    return count > 0;
  });
}

/** `part` is a piece of `whole`: a run of its words (typos allowed) or a subset of them. */
function isPartOf(part: readonly string[], whole: readonly string[]): boolean {
  if (part.length >= whole.length || !isSignificant(part)) return false;
  for (let i = 0; i + part.length <= whole.length; i++) {
    if (QUALIFIERS.has(whole[i - 1])) continue;
    if (runsMatch(part, whole.slice(i, i + part.length))) return true;
  }
  return wordsWithin(part, whole) && !whole.some((w) => QUALIFIERS.has(w) && !part.includes(w));
}

/**
 * A fake answer may not be the truth in disguise: the same answer with typos,
 * or one side containing the other ("Atatürk" vs "Mustafa Kemal Atatürk").
 */
export function isTooCloseToTruth(fake: string, truths: readonly string[]): boolean {
  const fakeTokens = answerTokens(fake);
  if (fakeTokens.length === 0) return false;
  return truths.some((truth) => {
    const truthTokens = answerTokens(truth);
    return (
      sameTokens(fakeTokens, truthTokens) ||
      isPartOf(fakeTokens, truthTokens) ||
      isPartOf(truthTokens, fakeTokens)
    );
  });
}

// ─── Rounds ──────────────────────────────────────────────────────────────────

export interface RoundOption {
  id: string;
  /** Lowercase, like every answer shown to players. */
  text: string;
  correct: boolean;
  authorIds: string[];
}

export interface BuildOptionsInput {
  answer: string;
  /** Already checked against the truth and each other on submission. */
  fakes: ReadonlyArray<{ playerId: string; text: string }>;
  rand?: RandomInt;
  makeId?: () => string;
}

export function buildOptions(input: BuildOptionsInput): RoundOption[] {
  const rand = input.rand ?? cryptoRandomInt;
  const makeId = input.makeId ?? (() => randomBytes(4).toString("hex"));
  const options: RoundOption[] = [
    { id: makeId(), text: lowercaseTr(input.answer), correct: true, authorIds: [] },
    ...input.fakes.map((fake) => ({
      id: makeId(),
      text: lowercaseTr(fake.text),
      correct: false,
      authorIds: [fake.playerId],
    })),
  ];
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

// ─── Question picking ────────────────────────────────────────────────────────

export interface PickableQuestion {
  id: string;
  prompt: string;
  answer: string;
}

interface QuestionWords {
  prompt: string[];
  answer: string[];
  /** "Java ve Sumatra" → "Java", "Sumatra"; a decimal comma doesn't split. */
  answerParts: string[][];
}

function questionWords(q: PickableQuestion): QuestionWords {
  return {
    prompt: answerTokens(q.prompt),
    answer: answerTokens(q.answer),
    answerParts: q.answer
      .split(/,(?!\d)|\s(?:ve|veya|ile)\s/i)
      .map(answerTokens)
      .filter((part) => part.length > 0 && isSignificant(part)),
  };
}

function containsRun(haystack: readonly string[], needle: readonly string[]): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

/** Two questions that shouldn't share a game: one gives the other's answer away, or they share it. */
function clash(a: QuestionWords, b: QuestionWords): boolean {
  return (
    sameTokens(a.answer, b.answer) ||
    b.answerParts.some((part) => containsRun(a.prompt, part)) ||
    a.answerParts.some((part) => containsRun(b.prompt, part))
  );
}

/** Prefers questions this room hasn't seen yet, and keeps giveaway pairs apart. */
export function pickQuestions<T extends PickableQuestion>(
  pool: readonly T[],
  count: number,
  used: ReadonlySet<string>,
  rand: RandomInt = cryptoRandomInt,
): T[] {
  const ordered = [
    ...shuffle(pool.filter((q) => !used.has(q.id)), rand),
    ...shuffle(pool.filter((q) => used.has(q.id)), rand),
  ];
  const target = Math.max(0, Math.min(count, pool.length));
  const picked: Array<{ question: T; words: QuestionWords }> = [];
  for (const question of ordered) {
    if (picked.length >= target) break;
    const words = questionWords(question);
    if (!picked.some((p) => clash(p.words, words))) picked.push({ question, words });
  }
  const chosen = picked.map((p) => p.question);
  for (const question of ordered) {
    if (chosen.length >= target) break;
    if (!chosen.includes(question)) chosen.push(question);
  }
  return chosen;
}

// ─── Settings ────────────────────────────────────────────────────────────────

function pickAllowed(value: unknown, allowed: readonly number[], fallback: number): number {
  return typeof value === "number" && allowed.includes(value) ? value : fallback;
}

function pickInRange(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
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
