import type { Rng } from "../rng";
import type { CommentaryLine, Weather } from "../types";
import type { MatchAction } from "./types";

export interface NarrationContext {
  homeClubId: string;
  awayClubId: string;
  homeShort: string;
  awayShort: string;
  weather: Weather;
  nameOf: (id: string) => string;
}

const WEATHER: Record<Exclude<Weather, "clear">, readonly string[]> = {
  rain: ["Yağmur altında başlıyoruz.", "Zemin ıslak, maç başlıyor."],
  wind: ["Rüzgarlı bir hava.", "Rüzgar oyunu etkiliyor, maç başlıyor."],
  snow: ["Kar altında başlıyoruz.", "Zemin karlı, maç başlıyor."],
};

const GOAL_SOLO = [
  "{m} GOOOL! {scorer} ağları buluyor!",
  "{m} GOOOL! {scorer} vuruyor, {keeper} uzanamıyor!",
  "{m} GOOOL! {scorer} bitiriyor!",
];

const GOAL_LONG = [
  "{m} GOOOL! {scorer} uzaktan bırakıyor, {keeper} yetişemiyor!",
  "{m} GOOOL! {scorer} ceza sahası dışından yazdırıyor!",
  "{m} GOOOL! {scorer} uzaktan vuruyor!",
];

const GOAL_PASS = [
  "{m} GOOOL! {scorer}, {assist} pas veriyor!",
  "{m} GOOOL! {assist} ara pası bırakıyor, {scorer} bitiriyor!",
  "{m} GOOOL! {scorer} vuruyor, pasın sahibi {assist}!",
];

const GOAL_CROSS = [
  "{m} GOOOL! {scorer}, {assist} ortalıyor!",
  "{m} GOOOL! {assist} çeviriyor, {scorer} kafayla indiriyor!",
  "{m} GOOOL! {scorer} kafayı koyuyor, ortayı {assist} açtı!",
];

const GOAL_HEADER = [
  "{m} GOOOL! {scorer} kafayla ağları buluyor!",
  "{m} GOOOL! {scorer} kafayı vuruyor, {keeper} çaresiz!",
];

const GOAL_HEADER_PASS = [
  "{m} GOOOL! {assist} pas veriyor, {scorer} kafayla bitiriyor!",
  "{m} GOOOL! {scorer} kafayı vuruyor, pasın sahibi {assist}!",
];

const GOAL_PENALTY = [
  "{m} GOOOL! {scorer} penaltıyı gole çeviriyor!",
  "{m} GOOOL! {scorer} noktadan vuruyor, {keeper} uzanamıyor!",
  "{m} GOOOL! {scorer} penaltıyı ağlara gönderiyor!",
];

const SAVE = [
  "{m} {keeper} kurtarıyor! Şut {shooter}.",
  "{m} {shooter} vuruyor, {keeper} çıkarıyor.",
  "{m} {keeper} topu çeldi. Şut {shooter}.",
];

const SAVE_PENALTY = [
  "{m} {keeper} penaltıyı çıkarıyor!",
  "{m} {shooter} penaltıdan vuruyor, {keeper} kurtarıyor.",
];

const MISS = ["{m} {shooter} kaçırıyor!", "{m} {shooter} auta yolluyor.", "{m} {shooter} hedefini bulamıyor."];

const BLOCK = ["{m} {defender} araya giriyor, şut {shooter}.", "{m} {shooter} vuruyor, {defender} kapatıyor."];

const YELLOW = [
  "{m} {player} rakibine çok sert faul yapıyor. Sarı kart!",
  "{m} {player} uyarılıyor. Sarı kart!",
  "{m} {player} geç geliyor. Sarı kart!",
];

const RED = ["{m} KIRMIZI KART! {player} oyun dışında!", "{m} {player} oyun dışı kalıyor. KIRMIZI KART!"];

const SECOND_YELLOW = [
  "{m} {player} ikinci sarısını görüyor. KIRMIZI KART!",
  "{m} KIRMIZI KART! {player} ikinci sarıdan gidiyor!",
];

const PENALTY = ["{m} PENALTI! {player} ceza sahasında indiriyor.", "{m} PENALTI! Hakem noktayı gösteriyor, faul {player}."];

const PENALTY_YELLOW = [
  "{m} PENALTI! {player} ceza sahasında faul yapıyor. Sarı kart!",
  "{m} PENALTI ve sarı kart! {player} indiriyor.",
];

const PENALTY_RED = ["{m} PENALTI ve KIRMIZI KART! {player} oyun dışında!", "{m} PENALTI! {player} kırmızı kartla da oyun dışında."];

const PENALTY_SECOND = ["{m} PENALTI! {player} ikinci sarısını da görüyor. KIRMIZI KART!"];

const KNOCK = ["{m} {player} bir süre yerde kalıyor.", "{m} {player} sakatlanıyor, oyuna devam ediyor."];

const SERIOUS = ["{m} {player} yerde kalıyor. Sakatlık!", "{m} {player} tutunarak çıkmak zorunda kalıyor."];

function say(rng: Rng, templates: readonly string[], vars: Record<string, string>): string {
  const usable = templates.filter((template) => [...template.matchAll(/\{(\w+)\}/g)].every((match) => vars[match[1]]));
  const pool = usable.length > 0 ? usable : [templates[0]];
  const template = pool[Math.floor(rng.next() * pool.length)];
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

function named(ctx: NarrationContext, id: string | null): string {
  if (!id) return "";
  return ctx.nameOf(id);
}

/** The last pass or cross by a teammate in this move. A dribble by the scorer is not an assist. */
function assistOf(actions: readonly MatchAction[], goal: MatchAction): MatchAction | null {
  let found: MatchAction | null = null;
  for (const action of actions) {
    if (action.moveId !== goal.moveId || action.teamId !== goal.teamId) continue;
    if (action === goal) break;
    if (action.playerId === goal.playerId) continue;
    if (action.result !== "kept") continue;
    if (action.kind === "pass" || action.kind === "long" || action.kind === "cross") found = action;
  }
  return found;
}

function worthSaying(action: MatchAction): boolean {
  if (action.result === "goal" || action.result === "saved" || action.result === "penalty") return true;
  if (action.card !== "none" || action.injury) return true;
  if (action.result === "miss" && action.zone === "box") return true;
  if (action.result === "blocked" && action.zone === "box") return true;
  return false;
}

function toneOf(action: MatchAction): CommentaryLine["tone"] {
  if (action.card === "red" || action.card === "second-yellow") return "red";
  if (action.result === "goal") return "goal";
  if (action.result === "penalty") return "penalty";
  if (action.injury) return "injury";
  return "normal";
}

function importanceOf(action: MatchAction): CommentaryLine["importance"] {
  if (action.result === "goal" || action.result === "penalty") return "major";
  if (action.card === "red" || action.card === "second-yellow") return "major";
  if (action.injury === "serious") return "major";
  return "notable";
}

function sentence(rng: Rng, action: MatchAction, actions: readonly MatchAction[], ctx: NarrationContext): string {
  const minute = `${action.minute}'`;
  const player = named(ctx, action.playerId);
  const other = named(ctx, action.opponentId);

  if (action.kind === "injury" || action.injury) {
    return say(rng, action.injury === "serious" ? SERIOUS : KNOCK, { m: minute, player });
  }

  if (action.result === "penalty") {
    const pool =
      action.card === "red" ? PENALTY_RED : action.card === "second-yellow" ? PENALTY_SECOND : action.card === "yellow" ? PENALTY_YELLOW : PENALTY;
    return say(rng, pool, { m: minute, player });
  }

  if (action.card === "second-yellow") return say(rng, SECOND_YELLOW, { m: minute, player });
  if (action.card === "red") return say(rng, RED, { m: minute, player });
  if (action.card === "yellow") return say(rng, YELLOW, { m: minute, player });

  if (action.result === "goal") {
    const keeper = other;
    const assist = action.penalty ? null : assistOf(actions, action);
    const vars = { m: minute, scorer: player, keeper, assist: assist ? named(ctx, assist.playerId) : "" };
    if (action.penalty) return say(rng, GOAL_PENALTY, vars);
    if (assist?.kind === "cross") return say(rng, GOAL_CROSS, vars);
    if (action.kind === "header" && assist) return say(rng, GOAL_HEADER_PASS, vars);
    if (action.kind === "header") return say(rng, GOAL_HEADER, vars);
    if (assist) return say(rng, GOAL_PASS, vars);
    if (action.zone === "middle") return say(rng, GOAL_LONG, vars);
    return say(rng, GOAL_SOLO, vars);
  }

  if (action.result === "saved") {
    return say(rng, action.penalty ? SAVE_PENALTY : SAVE, { m: minute, keeper: other, shooter: player });
  }

  if (action.result === "blocked") return say(rng, BLOCK, { m: minute, shooter: player, defender: other });
  return say(rng, MISS, { m: minute, shooter: player });
}

/**
 * Sentences for what the match actually did. A goal line can name the scorer,
 * the passer and the keeper only when those actions are in the log.
 */
export function narrate(actions: readonly MatchAction[], rng: Rng, ctx: NarrationContext): CommentaryLine[] {
  const lines: CommentaryLine[] = [];
  let home = 0;
  let away = 0;
  let halfShown = false;

  const push = (minute: number, text: string, importance: CommentaryLine["importance"], tone: CommentaryLine["tone"]) => {
    lines.push({ minute, text, importance, tone, homeGoals: home, awayGoals: away });
  };

  if (ctx.weather !== "clear") push(0, say(rng, WEATHER[ctx.weather], {}), "note", "normal");

  for (const action of actions) {
    if (!halfShown && action.half === 2) {
      push(45, `45' İlk yarı sona erdi. ${ctx.homeShort} ${home}-${away} ${ctx.awayShort}.`, "note", "normal");
      halfShown = true;
    }
    if (action.result === "goal") {
      if (action.teamId === ctx.homeClubId) home += 1;
      else away += 1;
    }
    if (!worthSaying(action)) continue;
    push(action.minute, sentence(rng, action, actions, ctx), importanceOf(action), toneOf(action));
  }

  if (!halfShown) push(45, `45' İlk yarı sona erdi. ${ctx.homeShort} ${home}-${away} ${ctx.awayShort}.`, "note", "normal");
  const lastMinute = actions.reduce((max, action) => Math.max(max, action.minute), 90);
  push(lastMinute, `${lastMinute}' Maç bitti. ${ctx.homeShort} ${home}-${away} ${ctx.awayShort}.`, "note", "normal");
  return lines;
}
