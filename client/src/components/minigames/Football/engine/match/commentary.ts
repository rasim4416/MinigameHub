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
  rain: ["Yağmur altında başlıyoruz.", "Zemin ıslak, maç başlıyor.", "Yağmur çiseliyor, top sekmiyor.", "Islak zeminde ilk düdük geldi."],
  wind: ["Rüzgarlı bir hava.", "Rüzgar oyunu etkiliyor, maç başlıyor.", "Rüzgar uzun topları savuruyor.", "Sert bir rüzgar var, oyun kurulumu zor."],
  snow: ["Kar altında başlıyoruz.", "Zemin karlı, maç başlıyor.", "Kar yağıyor, çizgiler silik.", "Soğuk bir hava, ilk temaslar temkinli."],
};

const GOAL_SOLO = [
  "{m} GOOOL! {scorer} ağları buluyor!",
  "{m} GOOOL! {scorer} vuruyor, {keeper} uzanamıyor!",
  "{m} GOOOL! {scorer} bitiriyor!",
  "{m} GOOOL! {scorer} soğukkanlı vuruyor!",
  "{m} GOOOL! {scorer} kaleciyi avlıyor!",
  "{m} GOOOL! {scorer} boş alanı görüp bırakıyor!",
];

const GOAL_LONG = [
  "{m} GOOOL! {scorer} uzaktan bırakıyor, {keeper} yetişemiyor!",
  "{m} GOOOL! {scorer} ceza sahası dışından yazdırıyor!",
  "{m} GOOOL! {scorer} uzaktan vuruyor!",
  "{m} GOOOL! {scorer} uzaktan deniyor, top köşeye gidiyor!",
  "{m} GOOOL! {scorer} uzak mesafeden kaleyi yokluyor!",
];

const GOAL_PASS = [
  "{m} GOOOL! {scorer}, {assist} pas veriyor!",
  "{m} GOOOL! {assist} ara pası bırakıyor, {scorer} bitiriyor!",
  "{m} GOOOL! {scorer} vuruyor, pasın sahibi {assist}!",
  "{m} GOOOL! {assist} içeri kesiyor, {scorer} tamamlıyor!",
  "{m} GOOOL! {scorer} tek dokunuşta bitiriyor, pas {assist}!",
  "{m} GOOOL! {assist} önüne bırakıyor, {scorer} ağları buluyor!",
];

const GOAL_CROSS = [
  "{m} GOOOL! {scorer}, {assist} ortalıyor!",
  "{m} GOOOL! {assist} çeviriyor, {scorer} kafayla indiriyor!",
  "{m} GOOOL! {scorer} kafayı koyuyor, ortayı {assist} açtı!",
  "{m} GOOOL! {assist} ortası geliyor, {scorer} tamamlıyor!",
  "{m} GOOOL! {scorer} altı pasta, ortanın sahibi {assist}!",
];

const GOAL_HEADER = [
  "{m} GOOOL! {scorer} kafayla ağları buluyor!",
  "{m} GOOOL! {scorer} kafayı vuruyor, {keeper} çaresiz!",
  "{m} GOOOL! {scorer} havadan bitiriyor!",
  "{m} GOOOL! {scorer} kafa vuruşuyla köşeyi buluyor!",
];

const GOAL_HEADER_PASS = [
  "{m} GOOOL! {assist} pas veriyor, {scorer} kafayla bitiriyor!",
  "{m} GOOOL! {scorer} kafayı vuruyor, pasın sahibi {assist}!",
  "{m} GOOOL! {assist} yükseltiyor, {scorer} kafayla indiriyor!",
];

const GOAL_PENALTY = [
  "{m} GOOOL! {scorer} penaltıyı gole çeviriyor!",
  "{m} GOOOL! {scorer} noktadan vuruyor, {keeper} uzanamıyor!",
  "{m} GOOOL! {scorer} penaltıyı ağlara gönderiyor!",
  "{m} GOOOL! {scorer} penaltıda köşeyi seçiyor!",
  "{m} GOOOL! {scorer} soğukkanlı, penaltı gol oldu!",
];

const SAVE = [
  "{m} {keeper} kurtarıyor! Şut {shooter}.",
  "{m} {shooter} vuruyor, {keeper} çıkarıyor.",
  "{m} {keeper} topu çeldi. Şut {shooter}.",
  "{m} {shooter} kaleyi yokluyor, {keeper} ayaklarıyla çıkarıyor.",
  "{m} {keeper} köşeye uzanıyor. Şut {shooter}.",
  "{m} {shooter} vuruyor, {keeper} son anda müdahale ediyor.",
];

const SAVE_PENALTY = [
  "{m} {keeper} penaltıyı çıkarıyor!",
  "{m} {shooter} penaltıdan vuruyor, {keeper} kurtarıyor.",
  "{m} {keeper} köşeyi okuyor, penaltı dışarıda. Vuran {shooter}.",
  "{m} {shooter} noktadan deniyor, {keeper} topu çeliyor.",
];

const MISS = [
  "{m} {shooter} kaçırıyor!",
  "{m} {shooter} auta yolluyor.",
  "{m} {shooter} hedefini bulamıyor.",
  "{m} {shooter} üstten aşırtıyor.",
  "{m} {shooter} yan direğin dibinden dışarı bırakıyor.",
  "{m} {shooter} pozisyonu harcıyor.",
  "{m} {shooter} vuruyor, top az farkla dışarıda.",
];

const BLOCK = [
  "{m} {defender} araya giriyor, şut {shooter}.",
  "{m} {shooter} vuruyor, {defender} kapatıyor.",
  "{m} {defender} vücudunu koyuyor. Şut {shooter}.",
  "{m} {shooter} deniyor, {defender} çizgiden çıkarıyor.",
  "{m} {defender} zamanında kapanıyor, şut {shooter}.",
];

const YELLOW = [
  "{m} {player} rakibine çok sert faul yapıyor. Sarı kart!",
  "{m} {player} uyarılıyor. Sarı kart!",
  "{m} {player} geç geliyor. Sarı kart!",
  "{m} {player} itiraz ediyor. Sarı kart!",
  "{m} {player} arkadan giriyor. Sarı kart!",
  "{m} Hakem {player} için cebine gidiyor. Sarı kart!",
];

const RED = [
  "{m} KIRMIZI KART! {player} oyun dışında!",
  "{m} {player} oyun dışı kalıyor. KIRMIZI KART!",
  "{m} KIRMIZI KART! {player} sert müdahalesiyle gidiyor!",
  "{m} {player} doğrudan kırmızı görüyor. On kişi kaldılar!",
];

const SECOND_YELLOW = [
  "{m} {player} ikinci sarısını görüyor. KIRMIZI KART!",
  "{m} KIRMIZI KART! {player} ikinci sarıdan gidiyor!",
  "{m} {player} ikinci uyarıyı da alıyor. KIRMIZI KART!",
];

const PENALTY = [
  "{m} PENALTI! {player} ceza sahasında indiriyor.",
  "{m} PENALTI! Hakem noktayı gösteriyor, faul {player}.",
  "{m} PENALTI! {player} ceza sahasında geç kalıyor.",
  "{m} PENALTI! Hakem düdüğü basıyor, faulün sahibi {player}.",
];

const PENALTY_YELLOW = [
  "{m} PENALTI! {player} ceza sahasında faul yapıyor. Sarı kart!",
  "{m} PENALTI ve sarı kart! {player} indiriyor.",
  "{m} PENALTI! {player} sarı kartla da uyarılıyor.",
];

const PENALTY_RED = [
  "{m} PENALTI ve KIRMIZI KART! {player} oyun dışında!",
  "{m} PENALTI! {player} kırmızı kartla da oyun dışında.",
  "{m} PENALTI ve KIRMIZI! {player} son adam olarak indiriyor.",
];

const PENALTY_SECOND = ["{m} PENALTI! {player} ikinci sarısını da görüyor. KIRMIZI KART!", "{m} PENALTI ve ikinci sarı! {player} oyun dışında."];

const KNOCK = [
  "{m} {player} bir süre yerde kalıyor.",
  "{m} {player} sakatlanıyor, oyuna devam ediyor.",
  "{m} {player} tedavide, birazdan dönecek.",
  "{m} {player} topallıyor ama sahada kalıyor.",
];

const SERIOUS = [
  "{m} {player} yerde kalıyor. Sakatlık!",
  "{m} {player} tutunarak çıkmak zorunda kalıyor.",
  "{m} {player} sedye çağrısına kalıyor. Ciddi sakatlık!",
  "{m} {player} oyuna devam edemiyor. Sakatlık!",
];

const CORNER = [
  "{m} Korner. {player} kullanacak.",
  "{m} Köşe vuruşu. Top {player} ile.",
  "{m} Korner geliyor, kullanan {player}.",
  "{m} {player} korneri hazırlıyor.",
];

const CROSS = [
  "{m} {player} ortayı açıyor.",
  "{m} {player} ceza sahasına çeviriyor.",
  "{m} {player} kanattan ortalıyor.",
  "{m} {player} içeri kesiyor.",
];

const CROSS_LOST = [
  "{m} {player} ortası kesiliyor.",
  "{m} {opponent} ortayı karşılıyor. Orta {player}.",
  "{m} {player} çeviriyor, savunma çıkarıyor.",
];

const DRIBBLE = [
  "{m} {player} adam geçiyor.",
  "{m} {player} çalımlıyor.",
  "{m} {player} topu ayağında taşıyor.",
  "{m} {player} rakibini ekarte ediyor.",
];

const LONG_BALL = [
  "{m} {player} uzun oynuyor.",
  "{m} {player} diyagonal deniyor.",
  "{m} {player} uzun topu bırakıyor.",
  "{m} {player} uzun topu {target} önüne atıyor.",
];

const TACKLE = [
  "{m} {opponent} topu kapıyor.",
  "{m} {player} kaybediyor, {opponent} araya giriyor.",
  "{m} {opponent} müdahale ediyor. Topu kaybeden {player}.",
  "{m} {player} topu kaptırıyor.",
];

const APPROACH = [
  "{m} {passer} topu {shooter} önüne bırakıyor.",
  "{m} {passer} oyunu {shooter} tarafına yıkıyor.",
  "{m} {passer} ara pası deniyor, {shooter} koşuya başlıyor.",
  "{m} {passer} içeri kesiyor, {shooter} kaleye dönüyor.",
];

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
  if (action.kind === "shot" || action.kind === "header") return true;
  if (action.corner || action.kind === "cross") return true;
  if (action.kind === "long" && action.result === "kept") return true;
  if (action.kind === "dribble" && action.result === "kept" && (action.zone === "box" || action.zone === "attack" || action.zone === "wing")) return true;
  if (action.result === "lost" && (action.zone === "attack" || action.zone === "box" || action.zone === "wing")) return true;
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

function periodLine(minute: number, label: string, ctx: NarrationContext, home: number, away: number): string {
  const lead = home === away ? "Berabere." : home > away ? `${ctx.homeShort} önde.` : `${ctx.awayShort} önde.`;
  return `${minute}' ${label}. ${ctx.homeShort} ${home}-${away} ${ctx.awayShort}. ${lead}`;
}

function approach(rng: Rng, action: MatchAction, actions: readonly MatchAction[], ctx: NarrationContext): string | null {
  if (action.kind !== "shot" && action.kind !== "header" && action.result !== "goal") return null;
  const assist = action.penalty ? null : assistOf(actions, action);
  if (!assist) return null;
  const passer = named(ctx, assist.playerId);
  const shooter = named(ctx, action.playerId);
  if (!passer || !shooter) return null;
  return say(rng, APPROACH, { m: `${action.minute}'`, passer, shooter });
}

function sentence(rng: Rng, action: MatchAction, actions: readonly MatchAction[], ctx: NarrationContext): string {
  const minute = `${action.minute}'`;
  const player = named(ctx, action.playerId);
  const other = named(ctx, action.opponentId);
  const target = named(ctx, action.targetId ?? null);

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
  if (action.corner) return say(rng, CORNER, { m: minute, player });
  if (action.kind === "cross" && action.result === "kept") return say(rng, CROSS, { m: minute, player });
  if (action.kind === "cross") return say(rng, CROSS_LOST, { m: minute, player, opponent: other });
  if (action.kind === "dribble" && action.result === "kept") return say(rng, DRIBBLE, { m: minute, player });
  if (action.kind === "long" && action.result === "kept") return say(rng, LONG_BALL, { m: minute, player, target });
  if (action.result === "lost") return say(rng, TACKLE, { m: minute, player, opponent: other });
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
      push(45, periodLine(45, "İlk yarı sona erdi", ctx, home, away), "note", "normal");
      halfShown = true;
    }
    if (action.result === "goal") {
      if (action.teamId === ctx.homeClubId) home += 1;
      else away += 1;
    }
    if (!worthSaying(action)) continue;
    const setup = approach(rng, action, actions, ctx);
    if (setup) push(action.minute, setup, "note", "normal");
    push(action.minute, sentence(rng, action, actions, ctx), importanceOf(action), toneOf(action));
    if (action.result === "goal") {
      push(action.minute, `${action.minute}' Skor ${ctx.homeShort} ${home}-${away} ${ctx.awayShort}.`, "notable", "normal");
    }
  }

  if (!halfShown) push(45, periodLine(45, "İlk yarı sona erdi", ctx, home, away), "note", "normal");
  const lastMinute = actions.reduce((max, action) => Math.max(max, action.minute), 90);
  push(lastMinute, periodLine(lastMinute, "Maç bitti", ctx, home, away), "note", "normal");
  return lines;
}
