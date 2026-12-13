/** Sıçmık game rules and multiplayer protocol. Run: npx tsx scripts/test-sicmik.mts */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import {
  SICMIK_AVATARS,
  SICMIK_DEFAULT_SETTINGS,
  SICMIK_MAX_PLAYERS,
  SICMIK_MAX_ROUNDS,
  SICMIK_MIN_ROUNDS,
  SICMIK_REVEAL_TIMING,
  SICMIK_WS_PATH,
  isSicmikAvatar,
  sicmikRevealMs,
  type SicmikOptionView,
  type SicmikRoomState,
  type SicmikServerMessage,
} from "../shared/sicmik.ts";
import {
  BEAT_CUES,
  creditedPoints,
  revealStageAt,
  revealTimeline,
} from "../client/src/components/minigames/Sicmik/reveal.ts";
import {
  answerTokens,
  applySettingsPatch,
  buildOptions,
  isSameAnswer,
  isTooCloseToTruth,
  pickQuestions,
  scoreRound,
  type RoundOption,
} from "../server/sicmik/game.ts";
import { setupSicmik } from "../server/sicmik/index.ts";
import { SICMIK_CATEGORIES, SICMIK_QUESTIONS, type SicmikQuestion } from "../server/sicmik/questions/index.ts";

// ─── Rules ───────────────────────────────────────────────────────────────────

assert.deepEqual(answerTokens("  Atatürk!! "), ["ataturk"]);
assert.deepEqual(answerTokens("İSMET İNÖNÜ"), ["ismet", "inonu"]);
assert.deepEqual(answerTokens("ISPARTA"), ["isparta"]);
assert.deepEqual(answerTokens("H₂O"), ["h2o"]);
assert.deepEqual(answerTokens("Mustafa   Kemal\tAtatürk"), ["mustafa", "kemal", "ataturk"]);
assert.deepEqual(answerTokens("10.900 m"), ["10900", "metre"]);
assert.deepEqual(answerTokens("bin dokuz yüz kırk beş"), ["1945"]);
assert.deepEqual(answerTokens("Faktör VIII"), ["faktor", "8"]);
assert.deepEqual(answerTokens("36,5 °C"), ["36,5", "derece"]);
assert.deepEqual(answerTokens("Eritrositler"), ["eritrosit"]);

const same: Array<[string, string]> = [
  ["Mustafa Kemal Atatürk", "mustafa kemal attrk"],
  ["Mustafa Kemal Atatürk", "mustafakemal atatürk"],
  ["Mustafa Kemal Atatürk", "m. kemal atatürk"],
  ["Watson ve Crick", "Crick ve Watson"],
  ["10.900 metre", "10900 m"],
  ["10.900 metre", "10 bin 900 metre"],
  ["Üç", "3"],
  ["12 çift", "on iki çift"],
  ["36,5 °C", "36.5 derece"],
  ["4,5 saat", "dört buçuk saat"],
  ["Eritrosit", "eritrositler"],
  ["Leonardo da Vinci", "leonardo davinchi"],
  ["Zambiya ve Zimbabve", "zambia ve zimbabwe"],
  ["Kilimanjaro", "kilimancaro"],
  ["Faktör VIII", "faktör 8"],
  ["Tip IV kollajen", "tip 4 kollajen"],
];
for (const [a, b] of same) assert.ok(isSameAnswer(a, b), `"${a}" and "${b}" are the same answer`);

const different: Array<[string, string]> = [
  ["Gambiya", "Zambiya"],
  ["İran", "Irak"],
  ["Slovakya", "Slovenya"],
  ["Avusturya", "Avustralya"],
  ["Mali", "Malawi"],
  ["Nijer", "Nijerya"],
  ["Tuna Nehri", "Tana Nehri"],
  ["Volga Nehri", "Volta Nehri"],
  ["1920", "1921"],
  ["1975-76", "1975-1976"],
  ["3,5 g", "5,3 g"],
  ["C vitamini", "D vitamini"],
  ["Protein C", "Protein S"],
  ["Faktör VIII", "Faktör VII"],
  ["ATP7A", "ATP7B"],
  ["Laktaz", "Laktoz"],
  ["Kuzey Kore", "Güney Kore"],
  ["Düşük anyon açıklı metabolik asidoz", "Yüksek anyon açıklı metabolik asidoz"],
];
for (const [a, b] of different) assert.ok(!isSameAnswer(a, b), `"${a}" and "${b}" are different answers`);

const ataturk = ["Mustafa Kemal Atatürk"];
assert.ok(isTooCloseToTruth("Mustafa Kemal Atatürk", ataturk));
assert.ok(isTooCloseToTruth("mustafa kemal attrk", ataturk), "typos of the truth count as the truth");
assert.ok(isTooCloseToTruth("ataturk", ataturk), "a partial name is still the truth");
assert.ok(isTooCloseToTruth("Gazi Mustafa Kemal Atatürk", ataturk));
assert.ok(isTooCloseToTruth("dostoyevsky", ["Fyodor Dostoyevski"]));
assert.ok(isTooCloseToTruth("atlantik ve pasifik", ["Atlantik Okyanusu ve Pasifik Okyanusu"]));
assert.ok(!isTooCloseToTruth("İsmet İnönü", ataturk));
assert.ok(!isTooCloseToTruth("Kemal Sunal", ataturk));
assert.ok(isTooCloseToTruth("11 kişi", ["11"]), "numbers count even when short");
assert.ok(!isTooCloseToTruth("110", ["11"]));
assert.ok(!isTooCloseToTruth("Tuzlu su", ["Su"]), "very short words don't block longer fakes");
assert.ok(isTooCloseToTruth("Büyük Ağrı Dağı", ["Ağrı Dağı"]));
assert.ok(!isTooCloseToTruth("Küçük Ağrı Dağı", ["Ağrı Dağı"]), "a qualifier names a different place");
assert.ok(!isTooCloseToTruth("Güney Sudan", ["Sudan"]));
assert.ok(!isTooCloseToTruth("Afrika", ["Güney Afrika"]));
assert.ok(!isTooCloseToTruth("Tuz Gölü", ["Van Gölü"]));
assert.ok(!isTooCloseToTruth("   ", ataturk));

let nextId = 0;
const makeId = () => `o${++nextId}`;

{
  const options = buildOptions({
    answer: "Mustafa Kemal Atatürk",
    fakes: [
      { playerId: "p1", text: "TAYYİP" },
      { playerId: "p2", text: "Isaac Newton" },
    ],
    makeId,
  });
  assert.equal(options.length, 3, "the truth plus one option per fake");
  assert.deepEqual(options.map((o) => o.text).sort(), ["mustafa kemal atatürk", "tayyip", "ısaac newton"]);
  assert.equal(options.filter((o) => o.correct).length, 1);
  assert.deepEqual(options.find((o) => o.text === "tayyip")?.authorIds, ["p1"]);
  assert.equal(new Set(options.map((o) => o.id)).size, options.length);
}

{
  // The worked example from the game brief.
  const truth: RoundOption = { id: "t", text: "mustafa kemal atatürk", correct: true, authorIds: [] };
  const options: RoundOption[] = [
    truth,
    { id: "f1", text: "tayyip", correct: false, authorIds: ["p1"] },
    { id: "f2", text: "angela merkel", correct: false, authorIds: ["p2"] },
    { id: "f3", text: "ismet inönü", correct: false, authorIds: ["p3"] },
  ];
  const result = scoreRound(options, new Map([["p1", "t"], ["p2", "t"], ["p3", "f1"]]));
  assert.deepEqual(result.deltas, { p1: 3, p2: 1 });
  assert.deepEqual(result.correctVoterIds, ["p1", "p2"]);
  assert.deepEqual(result.fooled, [{ authorId: "p1", voterId: "p3" }]);

  const twice = scoreRound(options, new Map([["p2", "f1"], ["p3", "f1"]]));
  assert.deepEqual(twice.deltas, { p1: 4 }, "2 points per fooled player");
}

{
  // The reveal show hands out exactly the round's points, one beat at a time.
  const person = (id: string) => ({ id, name: id, color: 0, avatar: "🦊" });
  const options: RoundOption[] = [
    { id: "t", text: "mustafa kemal atatürk", correct: true, authorIds: [] },
    { id: "f1", text: "tayyip", correct: false, authorIds: ["p1"] },
    { id: "f2", text: "angela merkel", correct: false, authorIds: ["p2"] },
    { id: "f3", text: "ismet inönü", correct: false, authorIds: ["p3"] },
  ];
  const votes = new Map([["p1", "t"], ["p2", "f1"], ["p3", "f1"], ["p4", "f2"]]);
  const views: SicmikOptionView[] = options.map((o) => ({
    id: o.id,
    text: o.text,
    mine: false,
    correct: o.correct,
    authors: o.authorIds.map(person),
    voters: Array.from(votes)
      .filter(([, optionId]) => optionId === o.id)
      .map(([voterId]) => person(voterId)),
  }));
  const show = revealTimeline(views);
  assert.deepEqual(show.beats.map((b) => b.option.id), ["f2", "f1", "t"], "fewest victims first, the truth last");
  assert.equal(show.summaryAt + SICMIK_REVEAL_TIMING.summary, sicmikRevealMs(2), "the show fills the reveal phase");
  const firstCredit = show.beats[0].start + BEAT_CUES.credit;
  assert.deepEqual(creditedPoints(show, firstCredit - 1), {});
  assert.deepEqual(creditedPoints(show, firstCredit), { p2: 2 });
  assert.deepEqual(creditedPoints(show, show.summaryAt), scoreRound(options, votes).deltas);
  assert.deepEqual(revealStageAt(show, 0), { kind: "intro" });
  assert.deepEqual(revealStageAt(show, show.beats[1].start + 5), { kind: "beat", index: 1, elapsed: 5 });
  assert.deepEqual(revealStageAt(show, show.restAt), { kind: "rest" });
  assert.deepEqual(revealStageAt(show, show.summaryAt), { kind: "summary" });

  const nobodyWrote = revealTimeline([views[0]]);
  assert.equal(nobodyWrote.beats.length, 1);
  assert.equal(nobodyWrote.summaryAt + SICMIK_REVEAL_TIMING.summary, sicmikRevealMs(0));
}

{
  const q = (id: string, prompt: string, answer: string) => ({ id, prompt, answer });
  const pool = [q("a", "Soru a?", "Ankara"), q("b", "Soru b?", "İzmir"), q("c", "Soru c?", "Bursa")];
  assert.deepEqual(
    pickQuestions(pool, 2, new Set(["a"])).map((x) => x.id).sort(),
    ["b", "c"],
    "unused questions come first",
  );
  assert.equal(pickQuestions(pool, 10, new Set()).length, 3, "rounds cap at the pool size");

  const giveaways = [
    q("capital", "Türkiye'nin başkenti neresidir?", "Ankara"),
    q("castle", "Ankara Kalesi hangi şehirdedir?", "Ankara"),
    q("hint", "Anıtkabir hangi şehirdedir?", "Ankara"),
    q("other", "Ege'nin incisi hangi şehirdir?", "İzmir"),
  ];
  for (let i = 0; i < 30; i++) {
    const picked = pickQuestions(giveaways, 2, new Set()).map((x) => x.id);
    assert.ok(picked.includes("other"), "questions sharing an answer, or naming another's answer, stay apart");
  }
  assert.equal(pickQuestions(giveaways, 4, new Set()).length, 4, "they still fill a game when nothing else is left");
}

{
  const ids = ["karisik", "tip"];
  const s = applySettingsPatch(SICMIK_DEFAULT_SETTINGS, { rounds: 7, writeSeconds: 999, categoryId: "tip" }, ids);
  assert.deepEqual(s, { ...SICMIK_DEFAULT_SETTINGS, rounds: 7, categoryId: "tip" });
  assert.deepEqual(applySettingsPatch(s, { categoryId: "nope", voteSeconds: "10" }, ids), s);
  assert.equal(applySettingsPatch(s, { rounds: SICMIK_MAX_ROUNDS }, ids).rounds, 20);
  assert.equal(applySettingsPatch(s, { rounds: SICMIK_MIN_ROUNDS }, ids).rounds, 3);
  for (const rounds of [2, 21, 12.5, "12", null]) {
    assert.equal(applySettingsPatch(s, { rounds }, ids).rounds, 7, `rounds ${rounds} is rejected`);
  }
}

{
  assert.deepEqual(
    SICMIK_CATEGORIES.map((c) => [c.id, SICMIK_QUESTIONS.filter((q) => q.category === c.id).length]),
    [["genel", 120], ["cografya", 130], ["spor", 117], ["tip", 120]],
  );
  const ids = new Set<string>();
  for (const q of SICMIK_QUESTIONS) {
    assert.ok(!ids.has(q.id), `duplicate question id ${q.id}`);
    ids.add(q.id);
    assert.ok(q.prompt.trim() && q.answer.trim(), `${q.id}: empty prompt or answer`);
    assert.ok((q.alternatives ?? []).every((a) => a.trim()), `${q.id}: empty alternative`);
    // Turkish lowercasing turns these into "ı": "VIII" → "vııı", "PIGA" → "pıga".
    assert.ok(
      !/(?<![\p{L}\p{N}])[\p{Lu}\p{N}]*I[\p{Lu}\p{N}]*(?![\p{L}\p{N}])/u.test(q.answer),
      `${q.id}: write "${q.answer}" in lowercase`,
    );
    const prompt = answerTokens(q.prompt).join(" ");
    assert.ok(!` ${prompt} `.includes(` ${answerTokens(q.answer).join(" ")} `), `${q.id}: the prompt gives the answer away`);
  }
}

console.log("rules ok");

// ─── Protocol ────────────────────────────────────────────────────────────────

const TEST_QUESTIONS: SicmikQuestion[] = [1, 2, 3].map((n) => ({
  id: `q${n}`,
  category: "test",
  prompt: `Soru ${n}: Türkiye Cumhuriyeti'nin ilk cumhurbaşkanı kimdir?`,
  answer: "Mustafa Kemal Atatürk",
  alternatives: ["Gazi Mustafa Kemal"],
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
    return msg.type === "error" ? msg.message : "";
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
const byName = (s: SicmikRoomState, name: string) => s.players.find((p) => p.name === name)!;

async function voteFor(client: Client, pick: (s: SicmikRoomState) => string) {
  const state = await client.waitState(inPhase("voting"), "voting");
  client.send({ type: "vote", optionId: pick(state) });
}

const truthId = (s: SicmikRoomState) => {
  // The client can't know the truth before the reveal; pick the option nobody in this test wrote.
  const written = new Set(["tayyip", "angela merkel", "ismet inönü", "celal bayar", "recep peker"]);
  return s.round!.options!.find((o) => !written.has(o.text))!.id;
};

const ayse = await Client.open("Ayşe");
ayse.send({ type: "create", name: "  Ayşe  ", avatar: "🦊" });
const lobby = await ayse.waitState(inPhase("lobby"), "room created");
assert.equal(lobby.players.length, 1);
assert.equal(lobby.hostId, lobby.youId);
assert.equal(ayse.me().name, "Ayşe");
assert.equal(ayse.me().avatar, "🦊");
assert.ok(ayse.session?.token, "a resume token is issued");
const code = lobby.code;
assert.match(code, /^[A-Z]{5}$/);

const bora = await Client.open("Bora");
bora.send({ type: "join", code: "zzzzz", name: "Bora" });
await bora.expectError("ROOM_NOT_FOUND");
bora.send({ type: "join", code, name: "   " });
await bora.expectError("NAME_REQUIRED");
bora.send({ type: "join", code: code.toLowerCase(), name: "Bora", avatar: "💩" });
await bora.waitState((s) => s.players.length === 2, "Bora in lobby");
const boraAvatar = bora.me().avatar;
assert.ok(isSicmikAvatar(boraAvatar) && boraAvatar !== "🦊", "an unknown pick gets a free character instead");

const cem = await Client.open("Cem");
const cemAvatar = SICMIK_AVATARS.find((a) => a !== "🦊" && a !== boraAvatar)!;
cem.send({ type: "join", code, name: "Cem", avatar: cemAvatar });
await ayse.waitState((s) => s.players.length === 3, "three players");
assert.deepEqual(ayse.state!.players.map((p) => p.color), [0, 1, 2], "each player gets their own color");
assert.equal(byName(ayse.state!, "Cem").avatar, cemAvatar);

bora.send({ type: "update_settings", settings: { rounds: 7 } });
await bora.expectError("NOT_HOST");
ayse.send({ type: "update_settings", settings: { rounds: 20 } });
await cem.waitState((s) => s.settings.rounds === 20, "rounds slider at its maximum");
ayse.send({ type: "update_settings", settings: { rounds: 21, writeSeconds: 10 } });
const outOfRange = await cem.waitState((s) => s.settings.writeSeconds === 10, "valid part of the patch applied");
assert.equal(outOfRange.settings.rounds, 20, "rounds above the slider's range are ignored");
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
  assert.ok(!JSON.stringify(c.state).toLocaleLowerCase("tr-TR").includes("atatürk"), "the answer stays on the server");
}

bora.send({ type: "submit_fake", text: "atatürk" });
assert.equal(await bora.expectError("ANSWER_TOO_CLOSE"), "Cevabı buldun ;) Başka bir cevapla diğerlerini sıçırt");
bora.send({ type: "submit_fake", text: "mustafa kemal attrk" });
await bora.expectError("ANSWER_TOO_CLOSE");
ayse.send({ type: "submit_fake", text: "Tayyip" });
await cem.waitState((s) => s.players.find((p) => p.name === "Ayşe")!.submitted, "submitted flag");
assert.ok(!JSON.stringify(cem.state).toLowerCase().includes("tayyip"), "fakes stay hidden while writing");
assert.equal(ayse.state!.round!.yourFake, "tayyip", "fakes are kept in lowercase");
bora.send({ type: "submit_fake", text: "  TAYYİP " });
assert.equal(await bora.expectError("ANSWER_TAKEN"), "Bunu yazamazsın");
assert.equal(byName(ayse.state!, "Bora").submitted, false, "a taken fake isn't accepted");
bora.send({ type: "submit_fake", text: "Angela Merkel" });
cem.send({ type: "submit_fake", text: "İsmet İnönü" });

const voting = await cem.waitState(inPhase("voting", 1), "round 1 voting (early)");
assert.deepEqual(
  voting.round!.options!.map((o) => o.text).sort(),
  ["angela merkel", "ismet inönü", "mustafa kemal atatürk", "tayyip"],
  "every option, the truth included, is shown in lowercase",
);
assert.equal(voting.round!.options!.filter((o) => o.mine).length, 1);
assert.ok(voting.round!.options!.every((o) => o.correct === undefined && o.authors === undefined));
const cemsOwn = voting.round!.options!.find((o) => o.mine)!;
cem.send({ type: "vote", optionId: cemsOwn.id });
await cem.expectError("OWN_ANSWER");

await voteFor(ayse, truthId);
await voteFor(bora, truthId);
await voteFor(cem, (s) => s.round!.options!.find((o) => o.text === "tayyip")!.id);

const reveal = await ayse.waitState(inPhase("reveal", 1), "round 1 reveal");
assert.equal(reveal.round!.answer, "mustafa kemal atatürk");
assert.equal(byName(reveal, "Ayşe").score, 3, "1 for the truth + 2 for fooling Cem");
assert.equal(byName(reveal, "Bora").score, 1);
assert.equal(byName(reveal, "Cem").score, 0);
const tayyip = reveal.round!.options!.find((o) => o.text === "tayyip")!;
assert.deepEqual(tayyip.authors!.map((p) => p.name), ["Ayşe"]);
assert.deepEqual(tayyip.voters!.map((p) => p.name), ["Cem"]);
assert.deepEqual([tayyip.authors![0].avatar, tayyip.voters![0].avatar], ["🦊", cemAvatar]);
assert.equal(reveal.timer!.totalMs, (sicmikRevealMs(1) * 20) / 1000, "the reveal lasts as long as its show");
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
assert.equal(voting2.round!.options!.length, 3, "no filler option for Bora's missing fake");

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
const reveal3 = await ayse.waitState(inPhase("reveal", 3), "writing timed out", 3000);
assert.equal(reveal3.round!.options!.length, 1, "only the truth is left");
assert.equal(reveal3.timer!.totalMs, (sicmikRevealMs(0) * 20) / 1000);
assert.ok(
  !ayse.messages.some((m) => m.type === "state" && inPhase("voting", 3)(m.state)),
  "without fakes there is nothing to vote on",
);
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
  c.send({ type: "join", code, name: `Ek ${i}`, ...(i === 0 ? { avatar: cemAvatar } : {}) });
  await c.waitState((s) => s.players.length === 3 + i, `extra ${i} joined`);
  extras.push(c);
}
const full = await bora2.waitState((s) => s.players.length === SICMIK_MAX_PLAYERS, "room full");
assert.equal(byName(full, "Ek 0").avatar, cemAvatar, "two players may pick the same character");
const autoPicked = full.players.filter((p) => /^Ek [1-9]/.test(p.name)).map((p) => p.avatar);
assert.equal(
  new Set([...autoPicked, boraAvatar, cemAvatar]).size,
  autoPicked.length + 2,
  "players without a pick get a character nobody has yet",
);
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
