/** Sıçmık game rules and multiplayer protocol. Run: npx tsx scripts/test-sicmik.mts */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import {
  SICMIK_DEFAULT_SETTINGS,
  SICMIK_MAX_PLAYERS,
  SICMIK_WS_PATH,
  type SicmikRoomState,
  type SicmikServerMessage,
} from "../shared/sicmik.ts";
import {
  applySettingsPatch,
  buildOptions,
  isTooCloseToTruth,
  normalizeAnswer,
  pickQuestions,
  scoreRound,
  type RoundOption,
} from "../server/sicmik/game.ts";
import { setupSicmik } from "../server/sicmik/index.ts";
import { SICMIK_CATEGORIES, SICMIK_QUESTIONS, type SicmikQuestion } from "../server/sicmik/questions.ts";

// ─── Rules ───────────────────────────────────────────────────────────────────

assert.equal(normalizeAnswer("  Atatürk!! "), "ataturk");
assert.equal(normalizeAnswer("İSMET İNÖNÜ"), "ismet inonu");
assert.equal(normalizeAnswer("ISPARTA"), "isparta");
assert.equal(normalizeAnswer("H₂O"), "h2o");
assert.equal(normalizeAnswer("Mustafa   Kemal\tAtatürk"), "mustafa kemal ataturk");

const ataturk = ["Mustafa Kemal Atatürk"];
assert.ok(isTooCloseToTruth("Mustafa Kemal Atatürk", ataturk));
assert.ok(isTooCloseToTruth("ataturk", ataturk), "a partial name is still the truth");
assert.ok(isTooCloseToTruth("Gazi Mustafa Kemal Atatürk", ataturk));
assert.ok(!isTooCloseToTruth("İsmet İnönü", ataturk));
assert.ok(!isTooCloseToTruth("Kemal Sunal", ataturk));
assert.ok(isTooCloseToTruth("11 kişi", ["11"]), "numbers count even when short");
assert.ok(!isTooCloseToTruth("110", ["11"]));
assert.ok(!isTooCloseToTruth("Tuzlu su", ["Su"]), "very short words don't block longer fakes");
assert.ok(isTooCloseToTruth("Büyük Ağrı Dağı", ["Ağrı Dağı"]));
assert.ok(!isTooCloseToTruth("Tuz Gölü", ["Van Gölü"]));
assert.ok(!isTooCloseToTruth("   ", ataturk));

let nextId = 0;
const makeId = () => `o${++nextId}`;
const identity = (n: number) => n - 1;

{
  const options = buildOptions({
    answer: "Mustafa Kemal Atatürk",
    fakes: [
      { playerId: "p1", text: "Tayyip" },
      { playerId: "p2", text: "Angela Merkel" },
      { playerId: "p3", text: "  TAYYİP " },
    ],
    decoys: [],
    targetCount: 4,
    makeId,
  });
  assert.equal(options.length, 3, "identical fakes merge into one option");
  assert.equal(options.filter((o) => o.correct).length, 1);
  const merged = options.find((o) => o.text === "Tayyip");
  assert.deepEqual(merged?.authorIds, ["p1", "p3"]);
  assert.equal(new Set(options.map((o) => o.id)).size, options.length);
}

{
  const options = buildOptions({
    answer: "1453",
    fakes: [{ playerId: "p1", text: "1071" }],
    decoys: ["1071", "1299", "1461", "1923"],
    targetCount: 4,
    makeId,
    rand: identity,
  });
  assert.equal(options.length, 4, "decoys top up the missing fakes");
  assert.equal(options.filter((o) => o.house).length, 2);
  assert.equal(options.filter((o) => normalizeAnswer(o.text) === "1071").length, 1, "decoys never duplicate");
  assert.deepEqual(options.find((o) => o.text === "1071")?.authorIds, ["p1"]);
}

{
  // The worked example from the game brief.
  const truth: RoundOption = { id: "t", text: "Mustafa Kemal Atatürk", correct: true, house: false, authorIds: [] };
  const options: RoundOption[] = [
    truth,
    { id: "f1", text: "Tayyip", correct: false, house: false, authorIds: ["p1"] },
    { id: "f2", text: "Angela Merkel", correct: false, house: false, authorIds: ["p2"] },
    { id: "f3", text: "İsmet İnönü", correct: false, house: false, authorIds: ["p3"] },
  ];
  const result = scoreRound(options, new Map([["p1", "t"], ["p2", "t"], ["p3", "f1"]]));
  assert.deepEqual(result.deltas, { p1: 3, p2: 1 });
  assert.deepEqual(result.correctVoterIds, ["p1", "p2"]);
  assert.deepEqual(result.fooled, [{ authorId: "p1", voterId: "p3" }]);

  const shared: RoundOption[] = [
    truth,
    { id: "m", text: "Tayyip", correct: false, house: false, authorIds: ["p1", "p2"] },
    { id: "h", text: "Celal Bayar", correct: false, house: true, authorIds: [] },
  ];
  const sharedResult = scoreRound(shared, new Map([["p3", "m"], ["p4", "m"], ["p1", "h"]]));
  assert.deepEqual(sharedResult.deltas, { p1: 4, p2: 4 }, "co-authors each earn per fooled player; house picks pay nobody");
}

{
  const pool = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(
    pickQuestions(pool, 2, new Set(["a"])).map((q) => q.id).sort(),
    ["b", "c"],
    "unused questions come first",
  );
  assert.equal(pickQuestions(pool, 10, new Set()).length, 3, "rounds cap at the pool size");
}

{
  const ids = ["karisik", "tarih"];
  const s = applySettingsPatch(SICMIK_DEFAULT_SETTINGS, { rounds: 7, writeSeconds: 999, categoryId: "tarih" }, ids);
  assert.deepEqual(s, { ...SICMIK_DEFAULT_SETTINGS, rounds: 7, categoryId: "tarih" });
  assert.deepEqual(applySettingsPatch(s, { categoryId: "nope", voteSeconds: "10" }, ids), s);
}

{
  const categoryIds = new Set(SICMIK_CATEGORIES.map((c) => c.id));
  const ids = new Set<string>();
  for (const q of SICMIK_QUESTIONS) {
    assert.ok(!ids.has(q.id), `duplicate question id ${q.id}`);
    ids.add(q.id);
    assert.ok(categoryIds.has(q.category), `${q.id}: unknown category ${q.category}`);
    assert.ok(q.prompt.trim() && q.answer.trim(), `${q.id}: empty prompt or answer`);
    const truths = [q.answer, ...(q.alternatives ?? [])];
    for (const decoy of q.decoys ?? []) {
      assert.ok(!isTooCloseToTruth(decoy, truths), `${q.id}: decoy "${decoy}" gives the answer away`);
    }
  }
}

console.log("rules ok");

// ─── Protocol ────────────────────────────────────────────────────────────────

const TEST_QUESTIONS: SicmikQuestion[] = [1, 2, 3].map((n) => ({
  id: `q${n}`,
  category: "test",
  prompt: `Soru ${n}: Türkiye Cumhuriyeti'nin ilk cumhurbaşkanı kimdir?`,
  answer: "Mustafa Kemal Atatürk",
  alternatives: ["Atatürk"],
  decoys: ["Celal Bayar", "Kazım Karabekir"],
}));

const httpServer = createServer();
const sicmik = setupSicmik(httpServer, {
  questions: TEST_QUESTIONS,
  categories: [{ id: "test", label: "Test", emoji: "🧪" }],
  msPerSecond: 20,
});
await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
const url = `ws://127.0.0.1:${(httpServer.address() as AddressInfo).port}${SICMIK_WS_PATH}`;

type Pred<T> = (value: T) => boolean;

class Client {
  readonly messages: SicmikServerMessage[] = [];
  state: SicmikRoomState | null = null;
  session: { code: string; playerId: string; token: string } | null = null;
  private cursor = 0;
  private listeners = new Set<() => void>();

  private constructor(readonly name: string, readonly ws: WebSocket) {
    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as SicmikServerMessage;
      this.messages.push(msg);
      if (msg.type === "state") this.state = msg.state;
      if (msg.type === "session") this.session = { code: msg.code, playerId: msg.playerId, token: msg.token };
      for (const listener of Array.from(this.listeners)) listener();
    });
  }

  static open(name: string) {
    const ws = new WebSocket(url);
    return new Promise<Client>((resolve, reject) => {
      ws.once("open", () => resolve(new Client(name, ws)));
      ws.once("error", reject);
    });
  }

  send(msg: object) {
    this.ws.send(JSON.stringify(msg));
  }

  private until<T>(check: () => T | undefined, label: string, timeoutMs = 4000) {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        const found = check();
        if (found === undefined) return false;
        cleanup();
        resolve(found);
        return true;
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`${this.name}: timed out waiting for ${label}`));
      }, timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        this.listeners.delete(listener);
      };
      const listener = () => void run();
      this.listeners.add(listener);
      run();
    });
  }

  waitState(pred: Pred<SicmikRoomState>, label: string, timeoutMs?: number) {
    return this.until(() => (this.state && pred(this.state) ? this.state : undefined), label, timeoutMs);
  }

  /** Next unseen message matching pred. */
  waitMessage(pred: Pred<SicmikServerMessage>, label: string) {
    return this.until(() => {
      for (let i = this.cursor; i < this.messages.length; i++) {
        if (pred(this.messages[i])) {
          this.cursor = i + 1;
          return this.messages[i];
        }
      }
      return undefined;
    }, label);
  }

  async expectError(code: string) {
    const msg = await this.waitMessage((m) => m.type === "error" && m.code === code, `error ${code}`);
    assert.equal(msg.type, "error");
  }

  me() {
    const state = this.state!;
    return state.players.find((p) => p.id === state.youId)!;
  }

  close() {
    this.ws.close();
  }
}

const inPhase = (phase: SicmikRoomState["phase"], round?: number) => (s: SicmikRoomState) =>
  s.phase === phase && (round === undefined || s.round?.number === round);

async function voteFor(client: Client, pick: (s: SicmikRoomState) => string) {
  const state = await client.waitState(inPhase("voting"), "voting");
  client.send({ type: "vote", optionId: pick(state) });
}

const truthId = (s: SicmikRoomState) => {
  // The client can't know the truth before the reveal; pick the option nobody in this test wrote.
  const written = new Set(["Tayyip", "Angela Merkel", "İsmet İnönü", "Celal Bayar", "Kazım Karabekir"]);
  return s.round!.options!.find((o) => !written.has(o.text))!.id;
};

const ayse = await Client.open("Ayşe");
ayse.send({ type: "create", name: "  Ayşe  " });
const lobby = await ayse.waitState(inPhase("lobby"), "room created");
assert.equal(lobby.players.length, 1);
assert.equal(lobby.hostId, lobby.youId);
assert.equal(ayse.me().name, "Ayşe");
assert.ok(ayse.session?.token, "a resume token is issued");
const code = lobby.code;
assert.match(code, /^[A-Z]{5}$/);

const bora = await Client.open("Bora");
bora.send({ type: "join", code: "zzzzz", name: "Bora" });
await bora.expectError("ROOM_NOT_FOUND");
bora.send({ type: "join", code, name: "   " });
await bora.expectError("NAME_REQUIRED");
bora.send({ type: "join", code: code.toLowerCase(), name: "Bora" });
await bora.waitState((s) => s.players.length === 2, "Bora in lobby");

const cem = await Client.open("Cem");
cem.send({ type: "join", code, name: "Cem" });
await ayse.waitState((s) => s.players.length === 3, "three players");
assert.deepEqual(ayse.state!.players.map((p) => p.color), [0, 1, 2], "each player gets their own color");

bora.send({ type: "update_settings", settings: { rounds: 7 } });
await bora.expectError("NOT_HOST");
ayse.send({ type: "update_settings", settings: { rounds: 3, categoryId: "test", writeSeconds: 10, voteSeconds: 10 } });
await cem.waitState((s) => s.settings.rounds === 3 && s.settings.categoryId === "test", "settings sync");

ayse.send({ type: "start" });
await ayse.expectError("PLAYERS_NOT_READY");
bora.send({ type: "set_ready", ready: true });
cem.send({ type: "set_ready", ready: true });
await ayse.waitState((s) => s.players.every((p) => p.ready), "everyone ready");
cem.send({ type: "start" });
await cem.expectError("NOT_HOST");
ayse.send({ type: "start" });

// Round 1 — the brief's example, everyone answers in time.
const writing = await bora.waitState(inPhase("writing", 1), "round 1 writing");
assert.equal(writing.round!.total, 3);
assert.equal(writing.round!.options, null);
assert.equal(writing.round!.answer, null);
assert.ok(writing.timer && writing.timer.totalMs === 200, "write timer follows the setting");
for (const c of [ayse, bora, cem]) {
  assert.ok(!JSON.stringify(c.state).includes("Mustafa Kemal Atatürk"), "the answer stays on the server");
}

bora.send({ type: "submit_fake", text: "atatürk" });
await bora.expectError("ANSWER_TOO_CLOSE");
ayse.send({ type: "submit_fake", text: "Tayyip" });
await cem.waitState((s) => s.players.find((p) => p.name === "Ayşe")!.submitted, "submitted flag");
assert.ok(!JSON.stringify(cem.state).includes("Tayyip"), "fakes stay hidden while writing");
bora.send({ type: "submit_fake", text: "Angela Merkel" });
cem.send({ type: "submit_fake", text: "İsmet İnönü" });

const voting = await cem.waitState(inPhase("voting", 1), "round 1 voting (early)");
assert.equal(voting.round!.options!.length, 4);
assert.equal(voting.round!.options!.filter((o) => o.mine).length, 1);
assert.ok(voting.round!.options!.every((o) => o.correct === undefined && o.authors === undefined));
const cemsOwn = voting.round!.options!.find((o) => o.mine)!;
cem.send({ type: "vote", optionId: cemsOwn.id });
await cem.expectError("OWN_ANSWER");

await voteFor(ayse, truthId);
await voteFor(bora, truthId);
await voteFor(cem, (s) => s.round!.options!.find((o) => o.text === "Tayyip")!.id);

const reveal = await ayse.waitState(inPhase("reveal", 1), "round 1 reveal");
const byName = (s: SicmikRoomState, name: string) => s.players.find((p) => p.name === name)!;
assert.equal(reveal.round!.answer, "Mustafa Kemal Atatürk");
assert.equal(byName(reveal, "Ayşe").score, 3, "1 for the truth + 2 for fooling Cem");
assert.equal(byName(reveal, "Bora").score, 1);
assert.equal(byName(reveal, "Cem").score, 0);
const tayyip = reveal.round!.options!.find((o) => o.text === "Tayyip")!;
assert.deepEqual(tayyip.authors!.map((p) => p.name), ["Ayşe"]);
assert.deepEqual(tayyip.voters!.map((p) => p.name), ["Cem"]);
assert.equal(reveal.round!.options!.find((o) => o.correct)!.voters!.length, 2);
assert.equal(byName(reveal, "Cem").stats.gotFooled, 1);
assert.equal(byName(reveal, "Ayşe").stats.fooledOthers, 1);

bora.send({ type: "next" });
await bora.expectError("NOT_HOST");
ayse.send({ type: "next" });

// Round 2 — Bora drops out; the others don't wait for him, and he resumes mid-round.
await ayse.waitState(inPhase("writing", 2), "round 2 writing");
const boraSession = bora.session!;
bora.close();
await ayse.waitState((s) => !byName(s, "Bora").connected, "Bora shown offline");
ayse.send({ type: "submit_fake", text: "Celal Bayar" });
cem.send({ type: "submit_fake", text: "Recep Peker" });
const voting2 = await ayse.waitState(inPhase("voting", 2), "round 2 voting without Bora");
assert.equal(voting2.round!.options!.length, 4, "a house decoy fills Bora's missing fake");

const bora2 = await Client.open("Bora (tekrar)");
bora2.send({ type: "resume", code: boraSession.code, playerId: boraSession.playerId, token: "wrong" });
await bora2.expectError("SESSION_EXPIRED");
bora2.send({ type: "resume", ...boraSession });
const resumed = await bora2.waitState(inPhase("voting", 2), "Bora resumed");
assert.equal(byName(resumed, "Bora").score, 1, "score survives the reconnect");
await ayse.waitState((s) => byName(s, "Bora").connected, "Bora back online");

for (const c of [ayse, bora2, cem]) {
  await voteFor(c, (s) => s.round!.options!.find((o) => !o.mine)!.id);
}
await ayse.waitState(inPhase("reveal", 2), "round 2 reveal");
ayse.send({ type: "next" });

// Round 3 — nobody acts: the timers move the game along; a second tab takes over Cem.
await cem.waitState(inPhase("writing", 3), "round 3 writing");
const cem2 = await Client.open("Cem (yeni sekme)");
cem2.send({ type: "resume", ...cem.session! });
await cem.expectError("SESSION_REPLACED");
await cem2.waitState(inPhase("writing", 3), "Cem in the new tab");
const voting3 = await ayse.waitState(inPhase("voting", 3), "writing timed out", 3000);
assert.equal(voting3.round!.options!.length, 3, "truth + the two decoys there are");
await ayse.waitState(inPhase("reveal", 3), "voting timed out", 3000);
const final = await ayse.waitState(inPhase("finished"), "game finished", 3000);
assert.equal(final.finishReason, "completed");
assert.equal(final.round, null);
assert.equal(final.timer, null);

bora2.send({ type: "back_to_lobby" });
await bora2.expectError("NOT_HOST");
ayse.send({ type: "back_to_lobby" });
const again = await cem2.waitState(inPhase("lobby"), "back in the lobby");
assert.ok(again.players.every((p) => p.score === 0));
assert.deepEqual(
  again.players.map((p) => p.ready),
  [true, false, false],
  "only the host stays ready for the next game",
);

// Host leaves → the next player in join order takes over.
ayse.send({ type: "leave" });
await ayse.waitMessage((m) => m.type === "left", "leave ack");
const migrated = await bora2.waitState((s) => s.players.length === 2, "Ayşe gone");
assert.equal(migrated.hostId, byName(migrated, "Bora").id);
assert.ok(byName(migrated, "Bora").ready);

// Capacity and in-progress guards.
const extras: Client[] = [];
for (let i = 0; i < SICMIK_MAX_PLAYERS - 2; i++) {
  const c = await Client.open(`Ek ${i}`);
  c.send({ type: "join", code, name: `Ek ${i}` });
  await c.waitState((s) => s.players.length === 3 + i, `extra ${i} joined`);
  extras.push(c);
}
const seventh = await Client.open("Yedinci");
seventh.send({ type: "join", code, name: "Yedinci" });
await seventh.expectError("ROOM_FULL");

for (const c of [cem2, ...extras]) c.send({ type: "set_ready", ready: true });
await bora2.waitState((s) => s.players.every((p) => p.ready), "six ready");
bora2.send({ type: "start" });
await bora2.waitState(inPhase("writing", 1), "second game started");
extras[0].send({ type: "leave" });
await bora2.waitState((s) => s.players.length === 5, "room has a free seat");
seventh.send({ type: "join", code, name: "Yedinci" });
await seventh.expectError("GAME_IN_PROGRESS");

for (const c of extras.slice(1)) c.send({ type: "leave" });
await bora2.waitState((s) => s.players.length === 2, "down to two players");
cem2.send({ type: "leave" });
const abandoned = await bora2.waitState(inPhase("finished"), "game ends without enough players");
assert.equal(abandoned.finishReason, "not_enough_players");

for (const c of [ayse, bora, bora2, cem, cem2, seventh, ...extras]) c.close();
sicmik.close();
httpServer.close();
console.log("protocol ok");
