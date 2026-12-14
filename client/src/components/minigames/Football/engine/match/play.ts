import { narrate } from "./commentary";
import type { ActionKind, ActionResult, Card, Contest, MatchAction, Zone } from "./types";
import { fullName } from "../players";
import type { Rng } from "../rng";
import { overall } from "../stats";
import type { Club, CommentaryLine, MatchResult, Player, PlayerForm, Position, StatId, Weather } from "../types";

/** Home players are a little sharper. The crowd is a factor, not the result. */
export const HOME_BOOST = 1.06;

const XI_SLOTS: readonly Position[] = ["GK", "LB", "CB", "CB", "RB", "CM", "CM", "LW", "RW", "ST", "ST"];

const ZONE_WEIGHT: Record<Zone, Record<Position, number>> = {
  own: { GK: 10, CB: 26, LB: 14, RB: 14, DM: 16, CM: 10, AM: 3, LW: 3, RW: 3, ST: 2 },
  middle: { GK: 1, CB: 6, LB: 8, RB: 8, DM: 16, CM: 22, AM: 14, LW: 8, RW: 8, ST: 6 },
  wing: { GK: 0, CB: 2, LB: 16, RB: 16, DM: 4, CM: 6, AM: 8, LW: 22, RW: 22, ST: 6 },
  attack: { GK: 0, CB: 2, LB: 4, RB: 4, DM: 6, CM: 10, AM: 16, LW: 14, RW: 14, ST: 24 },
  box: { GK: 0, CB: 4, LB: 5, RB: 5, DM: 5, CM: 7, AM: 12, LW: 10, RW: 10, ST: 28 },
};

export interface PlayerEffect {
  playerId: string;
  form: PlayerForm;
}

export interface MatchInput {
  homeClub: Club;
  awayClub: Club;
  homeSquad: readonly Player[];
  awaySquad: readonly Player[];
  /** Season day, so winter matches can be snowy and August matches cannot. */
  day: number;
  /** The user's match keeps the log and the commentary. The others keep the score and the fitness. */
  record: boolean;
}

export interface MatchPlayed {
  result: MatchResult;
  weather: Weather;
  actions: MatchAction[];
  commentary: CommentaryLine[];
  effects: PlayerEffect[];
  homeXI: string[];
  awayXI: string[];
  halfTime: MatchResult;
}

interface Body {
  player: Player;
  form: PlayerForm;
  out: boolean;
  yellows: number;
  started: boolean;
}

interface Side {
  club: Club;
  bodies: Body[];
  home: boolean;
  sat: PlayerEffect[];
}

interface State {
  home: Side;
  away: Side;
  attack: Side;
  defend: Side;
  holder: Body;
  zone: Zone;
  half: 1 | 2;
  clock: number;
  added: number;
  move: number;
  setPiece: boolean;
  score: MatchResult;
  halfTime: MatchResult;
  scorers: Set<string>;
  actions: MatchAction[];
  record: boolean;
  weather: Weather;
  pitch: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pickIndex(rng: Rng, weights: readonly number[]): number {
  let total = 0;
  for (const weight of weights) if (weight > 0) total += weight;
  if (total <= 0) return 0;
  let roll = rng.next() * total;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] > 0) roll -= weights[i];
    if (roll < 0) return i;
  }
  return weights.length - 1;
}

/** attack / (attack + defend), held inside a band so a weak side can still produce an upset. */
export function duelChance(attack: number, defend: number): number {
  const chance = Math.max(1, attack) / (Math.max(1, attack) + Math.max(1, defend));
  return clamp(chance, 0.08, 0.92);
}

export function weatherFactor(weather: Weather, kind: "pass" | "dribble" | "long" | "cross" | "shot"): number {
  if (weather === "rain" && (kind === "pass" || kind === "dribble")) return 0.93;
  if (weather === "wind" && (kind === "long" || kind === "cross" || kind === "shot")) return 0.92;
  if (weather === "snow") return kind === "shot" ? 0.94 : 0.9;
  return 1;
}

/** How much of the player's stat is left after condition, fatigue and the minute. */
export function freshnessOf(condition: number, fatigue: number, stamina: number, minute: number): number {
  const load = fatigue + (minute * (120 - stamina)) / 280;
  const tired = Math.min(0.42, load / 140);
  return (0.65 + 0.35 * (condition / 100)) * (1 - tired);
}

function rated(body: Body, stat: StatId, minute: number, factor: number): number {
  const morale = 0.9 + body.form.morale / 500;
  const focus = minute < 75 ? 1 : 0.9 + body.player.attributes.concentration / 650;
  const fresh = freshnessOf(body.form.condition, body.form.fatigue, body.player.attributes.stamina, minute);
  return Math.max(1, body.player.attributes[stat] * fresh * morale * focus * factor);
}

function contestOf(attackStat: StatId, attackRating: number, defendStat: StatId, defendRating: number): Contest {
  return { attackStat, attackRating, defendStat, defendRating, chance: duelChance(attackRating, defendRating) };
}

function slotFit(player: Player, slot: Position): number {
  const line = (position: Position) => (position === "GK" ? 0 : position === "CB" || position === "LB" || position === "RB" ? 1 : position === "ST" || position === "LW" || position === "RW" ? 3 : 2);
  const fit = player.position === slot ? 14 : line(player.position) === line(slot) ? 0 : -16;
  return overall(player) + fit + player.form.condition / 40 - player.form.fatigue / 25 + player.form.morale / 80;
}

/** Best available eleven. Injured and banned players are left out. */
export function pickXI(squad: readonly Player[]): Player[] {
  const available = squad.filter((player) => player.form.injuryDays <= 0 && player.form.banMatches <= 0);
  const used = new Set<string>();
  const xi: Player[] = [];
  for (const slot of XI_SLOTS) {
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const player of available) {
      if (used.has(player.id)) continue;
      const score = slotFit(player, slot);
      if (!best || score > bestScore || (score === bestScore && player.id < best.id)) {
        best = player;
        bestScore = score;
      }
    }
    if (!best) break;
    used.add(best.id);
    xi.push(best);
  }
  return xi;
}

function prepare(club: Club, squad: readonly Player[], home: boolean): Side {
  const xi = pickXI(squad);
  const ids = new Set(xi.map((player) => player.id));
  const sat: PlayerEffect[] = [];
  for (const player of squad) {
    if (ids.has(player.id) || player.form.banMatches <= 0) continue;
    sat.push({ playerId: player.id, form: { ...player.form, banMatches: player.form.banMatches - 1 } });
  }
  return {
    club,
    home,
    sat,
    bodies: xi.map((player) => ({ player, form: { ...player.form }, out: false, yellows: 0, started: true })),
  };
}

export function rollWeather(rng: Rng, day: number): Weather {
  const winter = day >= 122 && day <= 212;
  const values: Weather[] = ["clear", "rain", "wind", "snow"];
  return values[pickIndex(rng, [58, winter ? 18 : 28, 14, winter ? 10 : 0])];
}

function alive(side: Side): Body[] {
  return side.bodies.filter((body) => !body.out);
}

function pickBody(rng: Rng, bodies: readonly Body[], weightOf: (body: Body) => number, avoidId?: string): Body | null {
  const pool = bodies.filter((body) => !body.out);
  if (pool.length === 0) return null;
  const weights = pool.map((body) => Math.max(0, weightOf(body)) * (body.player.id === avoidId ? 0.15 : 1));
  return pool[pickIndex(rng, weights)];
}

function sideFactor(side: Side): number {
  return side.home ? HOME_BOOST : 1;
}

function pitchFactor(pitch: number): number {
  return 0.9 + pitch / 500;
}

function other(state: State, side: Side): Side {
  return side === state.home ? state.away : state.home;
}

function giveBall(state: State, side: Side, zone: Zone, rng: Rng): void {
  state.attack = side;
  state.defend = other(state, side);
  state.zone = zone;
  state.move += 1;
  state.setPiece = false;
  const holder = pickBody(rng, side.bodies, (body) => ZONE_WEIGHT[zone][body.player.position] + 0.2);
  if (holder) state.holder = holder;
}

function mirror(zone: Zone): Zone {
  if (zone === "own") return "attack";
  if (zone === "attack" || zone === "box") return "own";
  if (zone === "wing") return "middle";
  return "middle";
}

function advanceZone(zone: Zone, kind: ActionKind, width: number, rng: Rng): Zone {
  if (kind === "long") return rng.next() < 0.22 + width / 180 ? "wing" : "attack";
  if (zone === "own") return "middle";
  if (zone === "middle") return rng.next() < 0.22 + width / 220 ? "wing" : "attack";
  if (zone === "wing") return rng.next() < 0.62 ? "attack" : "wing";
  if (zone === "attack") return rng.next() < 0.42 ? "box" : "attack";
  return "box";
}

function dribbleZone(zone: Zone, rng: Rng): Zone {
  if (zone === "own") return "middle";
  if (zone === "middle") return rng.next() < 0.35 ? "wing" : "attack";
  if (zone === "wing") return rng.next() < 0.55 ? "box" : "attack";
  if (zone === "attack") return "box";
  return "box";
}

function duration(kind: ActionKind, tempo: number): number {
  const base = kind === "pass" ? 0.82 : kind === "long" ? 0.58 : kind === "dribble" ? 1.05 : kind === "cross" ? 0.52 : kind === "foul" ? 1.2 : 0.5;
  return Math.max(0.28, base * (1.18 - tempo / 200));
}

function log(state: State, action: Omit<MatchAction, "minute" | "half" | "moveId">): void {
  if (!state.record) return;
  const raw = Math.max(0, Math.floor(state.clock));
  // The first half, including its stoppage, stays on 45 so the second half does not step backwards.
  const minute = state.half === 1 ? Math.min(45, raw) : Math.max(45, raw);
  state.actions.push({ ...action, minute, half: state.half, moveId: state.move });
}

function blank(card: Card = "none"): Pick<MatchAction, "penalty" | "card" | "injury" | "setupPlayerId"> {
  return { penalty: false, card, injury: null, setupPlayerId: null };
}

function pickDefender(rng: Rng, state: State, kind: ActionKind): Body | null {
  return pickBody(rng, state.defend.bodies, (body) => {
    const position = body.player.position;
    if (position === "GK") return kind === "shot" || kind === "header" ? 0 : 1;
    if (kind === "cross") return position === "LB" || position === "RB" ? 18 : position === "CB" ? 16 : position === "DM" ? 8 : 3;
    if (kind === "dribble") return position === "CB" ? 16 : position === "LB" || position === "RB" || position === "DM" ? 14 : 4;
    if (kind === "shot" || kind === "header") return position === "CB" ? 22 : position === "DM" ? 12 : 6;
    if (state.zone === "own" || state.zone === "middle") return position === "DM" ? 18 : position === "CM" ? 14 : position === "CB" ? 12 : 5;
    return position === "CB" ? 20 : position === "DM" ? 12 : 6;
  });
}

function pickKeeper(rng: Rng, side: Side): Body | null {
  const keepers = alive(side).filter((body) => body.player.position === "GK");
  const pool = keepers.length > 0 ? keepers : alive(side);
  if (pool.length === 0) return null;
  return pool[pickIndex(rng, pool.map((body) => body.player.attributes.reflexes + body.player.attributes.gkPositioning))];
}

function chooseKind(rng: Rng, actor: Body, zone: Zone, tempo: number, width: number): ActionKind {
  const attrs = actor.player.attributes;
  const passW = 0.75 + attrs.passing / 90;
  const dribbleW = 0.75 + attrs.dribbling / 90;
  const shotW = 0.7 + attrs.finishing / 80;
  const crossW = 0.75 + attrs.crossing / 90;
  const t = tempo / 100;
  const w = width / 100;
  if (zone === "box") return (["shot", "header", "pass"] as const)[pickIndex(rng, [44 * shotW, 12 + attrs.heading / 8, 30 * passW])];
  if (zone === "wing") return (["cross", "dribble", "pass", "shot"] as const)[pickIndex(rng, [26 * crossW + w * 16, 22 * dribbleW, 28 * passW, 5 * shotW + t * 4])];
  if (zone === "attack") return (["shot", "pass", "dribble", "cross"] as const)[pickIndex(rng, [12 * shotW + t * 5, 36 * passW, 22 * dribbleW, 12 * crossW + w * 8])];
  if (zone === "middle") return (["pass", "dribble", "long", "shot"] as const)[pickIndex(rng, [54 * passW, 16 * dribbleW, 14 + t * 14, 2 * shotW + t * 3])];
  return (["pass", "long", "dribble"] as const)[pickIndex(rng, [60 * passW, 20 + t * 16, 10 * dribbleW])];
}

function scoreFor(state: State, side: Side, scorerId: string): void {
  if (side.home) state.score = { homeGoals: state.score.homeGoals + 1, awayGoals: state.score.awayGoals };
  else state.score = { homeGoals: state.score.homeGoals, awayGoals: state.score.awayGoals + 1 };
  state.scorers.add(scorerId);
  state.added = Math.min(6, state.added + 1);
}

/** A red card leaves at least seven on the pitch. Returns false when the side is already that short. */
function sendOff(state: State, side: Side, body: Body): boolean {
  if (alive(side).length <= 7) return false;
  body.out = true;
  body.form = { ...body.form, banMatches: Math.max(1, body.form.banMatches), morale: Math.max(1, body.form.morale - 8) };
  state.added = Math.min(6, state.added + 1);
  if (state.holder === body) {
    const next = alive(side)[0];
    if (next) state.holder = next;
  }
  return true;
}

function decideCard(rng: Rng, fouler: Body, zone: Zone, minute: number): Card {
  const box = zone === "box";
  const redChance = duelChance(rated(fouler, "tackling", minute, box ? 0.4 : 0.16), rated(fouler, "composure", minute, box ? 1.8 : 2.8));
  if (rng.chance(redChance * (box ? 0.12 : 0.03))) return "red";
  const yellowChance = duelChance(rated(fouler, "tackling", minute, box ? 1.05 : 0.72), rated(fouler, "composure", minute, 1.55));
  if (!rng.chance(yellowChance)) return "none";
  return fouler.yellows >= 1 ? "second-yellow" : "yellow";
}

function injure(state: State, rng: Rng, victim: Body, cause: Body | null): void {
  const chance = duelChance(18 + victim.form.fatigue / 8, rated(victim, "stamina", state.clock, 1.8));
  if (!rng.chance(chance * 0.1)) return;
  const serious = rng.chance(0.24 + victim.form.fatigue / 350);
  const days = serious ? rng.int(18, 36) : rng.int(2, 5);
  victim.form = {
    ...victim.form,
    injuryDays: Math.max(victim.form.injuryDays, days),
    condition: Math.max(1, victim.form.condition - (serious ? 22 : 8)),
  };
  if (serious) victim.out = true;
  state.added = Math.min(6, state.added + 1);
  const duel = contestOf("strength", rated(cause ?? victim, "strength", state.clock, 1), "stamina", rated(victim, "stamina", state.clock, 1));
  log(state, {
    teamId: victim.player.clubId ?? state.attack.club.id,
    playerId: victim.player.id,
    opponentId: cause?.player.id ?? null,
    zone: state.zone,
    kind: "injury",
    result: "lost",
    contest: { ...duel, chance },
    ...blank(),
    injury: serious ? "serious" : "knock",
  });
}

function foul(state: State, rng: Rng, fouler: Body, victim: Body, duel: Contest): void {
  let card = decideCard(rng, fouler, state.zone, state.clock);
  const penalty = state.zone === "box";
  if (card === "red" || card === "second-yellow") {
    if (!sendOff(state, state.defend, fouler)) card = fouler.yellows >= 1 ? "none" : "yellow";
  }
  if (card === "yellow") {
    fouler.yellows += 1;
    state.added = Math.min(6, state.added + 1);
  }
  log(state, {
    teamId: fouler.player.clubId ?? state.defend.club.id,
    playerId: fouler.player.id,
    opponentId: victim.player.id,
    zone: state.zone,
    kind: "foul",
    result: penalty ? "penalty" : "foul",
    contest: duel,
    ...blank(card),
    penalty,
  });
  injure(state, rng, victim, fouler);
  if (penalty) {
    takePenalty(state, rng);
    return;
  }
  state.move += 1;
  const restart = alive(state.attack).includes(victim) ? victim : pickBody(rng, state.attack.bodies, (body) => ZONE_WEIGHT[state.zone][body.player.position] + 0.2);
  if (restart) state.holder = restart;
}

function takePenalty(state: State, rng: Rng): void {
  const taker = pickBody(rng, state.attack.bodies, (body) => (body.player.position === "GK" ? 0.2 : body.player.attributes.finishing + body.player.attributes.composure / 3));
  const keeper = pickKeeper(rng, state.defend);
  if (!taker || !keeper) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  state.move += 1;
  state.zone = "box";
  const shot = rated(taker, "finishing", state.clock, (0.92 + taker.player.attributes.composure / 480) * sideFactor(state.attack));
  const keep = rated(keeper, "reflexes", state.clock, 0.5 * sideFactor(state.defend));
  const duel = contestOf("finishing", shot, "reflexes", keep);
  const scored = rng.chance(duel.chance);
  log(state, {
    teamId: state.attack.club.id,
    playerId: taker.player.id,
    opponentId: keeper.player.id,
    zone: "box",
    kind: "shot",
    result: scored ? "goal" : "saved",
    contest: duel,
    ...blank(),
    penalty: true,
  });
  if (scored) {
    scoreFor(state, state.attack, taker.player.id);
    giveBall(state, state.defend, "middle", rng);
  } else {
    giveBall(state, state.defend, "own", rng);
  }
}

function resolveShot(state: State, rng: Rng, actor: Body, header: boolean, setupId: string | null, allowCorner: boolean): void {
  const defender = pickDefender(rng, state, header ? "header" : "shot");
  const keeper = pickKeeper(rng, state.defend);
  const stat: StatId = header ? "heading" : state.zone === "middle" ? "longShots" : "finishing";
  const box = state.zone === "box";
  const composure = 0.86 + actor.player.attributes.composure / 420;
  const attack = rated(actor, stat, state.clock, weatherFactor(state.weather, "shot") * composure * sideFactor(state.attack) * (header ? 1 : pitchFactor(state.pitch)));
  if (!defender || !keeper) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  const blockRating = rated(defender, header ? "heading" : "positioning", state.clock, (box ? 0.7 : 1) * sideFactor(state.defend) * (0.94 + defender.player.attributes.workRate / 800));
  const block = contestOf(stat, attack, header ? "heading" : "positioning", blockRating);
  if (!rng.chance(block.chance)) {
    log(state, {
      teamId: state.attack.club.id,
      playerId: actor.player.id,
      opponentId: defender.player.id,
      zone: state.zone,
      kind: header ? "header" : "shot",
      result: "blocked",
      contest: block,
      ...blank(),
      setupPlayerId: setupId,
    });
    if (allowCorner && (box || state.zone === "attack") && rng.chance(0.4)) {
      takeCorner(state, rng);
      return;
    }
    giveBall(state, state.defend, "own", rng);
    return;
  }

  const accuracyDefend = rated(defender, "positioning", state.clock, (box ? 0.62 : state.zone === "attack" ? 0.85 : 1.15) * sideFactor(state.defend));
  const accuracy = contestOf(stat, rated(actor, stat, state.clock, composure), "positioning", accuracyDefend);
  if (!rng.chance(accuracy.chance)) {
    log(state, {
      teamId: state.attack.club.id,
      playerId: actor.player.id,
      opponentId: defender.player.id,
      zone: state.zone,
      kind: header ? "header" : "shot",
      result: "miss",
      contest: accuracy,
      ...blank(),
      setupPlayerId: setupId,
    });
    giveBall(state, state.defend, "own", rng);
    return;
  }

  const keeperStat: StatId = box ? "oneOnOnes" : "reflexes";
  const keeperRating =
    rated(keeper, "reflexes", state.clock, 0.96 * sideFactor(state.defend)) +
    rated(keeper, keeperStat === "reflexes" ? "gkPositioning" : "oneOnOnes", state.clock, 0.55 * sideFactor(state.defend));
  const finish = contestOf(stat, rated(actor, stat, state.clock, composure * sideFactor(state.attack)), keeperStat, keeperRating);
  const scored = rng.chance(finish.chance);
  log(state, {
    teamId: state.attack.club.id,
    playerId: actor.player.id,
    opponentId: keeper.player.id,
    zone: state.zone,
    kind: header ? "header" : "shot",
    result: scored ? "goal" : "saved",
    contest: finish,
    ...blank(),
    setupPlayerId: setupId,
  });
  if (scored) {
    scoreFor(state, state.attack, actor.player.id);
    giveBall(state, state.defend, "middle", rng);
  } else {
    giveBall(state, state.defend, "own", rng);
  }
}

function resolveCross(state: State, rng: Rng, actor: Body): void {
  const defender = pickDefender(rng, state, "cross");
  if (!defender) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  const width = 0.9 + state.attack.club.tactic.width / 500;
  const attack = rated(
    actor,
    "crossing",
    state.clock,
    weatherFactor(state.weather, "cross") * pitchFactor(state.pitch) * (0.88 + state.attack.club.cohesion / 400) * width * sideFactor(state.attack),
  );
  const defend = rated(defender, "marking", state.clock, sideFactor(state.defend));
  const duel = contestOf("crossing", attack, "marking", defend);
  const placed = rng.chance(duel.chance);
  log(state, {
    teamId: state.attack.club.id,
    playerId: actor.player.id,
    opponentId: defender.player.id,
    zone: state.zone,
    kind: "cross",
    result: placed ? "kept" : "lost",
    contest: duel,
    ...blank(),
  });
  if (!placed) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  const target = pickBody(
    rng,
    state.attack.bodies,
    (body) => (body.player.position === "ST" ? 28 : body.player.position === "AM" ? 12 : 6) + body.player.attributes.heading / 6,
    actor.player.id,
  );
  if (!target) return;
  state.zone = "box";
  state.holder = target;
  resolveShot(state, rng, target, true, actor.player.id, false);
}

function takeCorner(state: State, rng: Rng): void {
  state.setPiece = true;
  state.move += 1;
  state.zone = "wing";
  state.clock += 0.35;
  const taker = pickBody(rng, state.attack.bodies, (body) => ZONE_WEIGHT.wing[body.player.position] + body.player.attributes.crossing / 8);
  if (!taker) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  resolveCross(state, rng, taker);
}

function resolveDribble(state: State, rng: Rng, actor: Body): void {
  const defender = pickDefender(rng, state, "dribble");
  if (!defender) {
    giveBall(state, state.defend, mirror(state.zone), rng);
    return;
  }
  const pace = 0.86 + actor.player.attributes.pace / 450;
  const attack = rated(actor, "dribbling", state.clock, weatherFactor(state.weather, "dribble") * pitchFactor(state.pitch) * pace * (1 - state.defend.club.tactic.pressing / 500) * sideFactor(state.attack));
  const defend = rated(defender, "tackling", state.clock, sideFactor(state.defend) * (0.94 + defender.player.attributes.workRate / 800));
  const duel = contestOf("dribbling", attack, "tackling", defend);
  const beaten = rng.chance(duel.chance);
  log(state, {
    teamId: state.attack.club.id,
    playerId: actor.player.id,
    opponentId: defender.player.id,
    zone: state.zone,
    kind: "dribble",
    result: beaten ? "kept" : "lost",
    contest: duel,
    ...blank(),
  });
  if (beaten) {
    state.zone = dribbleZone(state.zone, rng);
    return;
  }
  const foulDuel = contestOf("dribbling", rated(actor, "dribbling", state.clock, state.zone === "box" ? 1.15 : 0.85), "composure", rated(defender, "composure", state.clock, 1.7));
  if (rng.chance(foulDuel.chance)) foul(state, rng, defender, actor, foulDuel);
  else giveBall(state, state.defend, mirror(state.zone), rng);
}

function resolvePass(state: State, rng: Rng, actor: Body, long: boolean): void {
  const defender = pickDefender(rng, state, long ? "long" : "pass");
  if (!defender) {
    giveBall(state, state.defend, "middle", rng);
    return;
  }
  const stat: StatId = actor.player.position === "GK" && !long ? "distribution" : "passing";
  const kindFactor = long
    ? weatherFactor(state.weather, "long") * (0.9 + state.defend.club.tactic.line / 400) * (0.9 + actor.player.attributes.vision / 500)
    : weatherFactor(state.weather, "pass") * pitchFactor(state.pitch) * (0.88 + state.attack.club.cohesion / 400) * (1 - state.defend.club.tactic.pressing / 500);
  const attack = rated(actor, stat, state.clock, kindFactor * sideFactor(state.attack));
  const defendStat: StatId = long ? "positioning" : state.zone === "own" || state.zone === "middle" ? "interceptions" : "marking";
  const defend = rated(defender, defendStat, state.clock, sideFactor(state.defend));
  const duel = contestOf(stat, attack, defendStat, defend);
  const completed = rng.chance(duel.chance);
  log(state, {
    teamId: state.attack.club.id,
    playerId: actor.player.id,
    opponentId: defender.player.id,
    zone: state.zone,
    kind: long ? "long" : "pass",
    result: completed ? "kept" : "lost",
    contest: duel,
    ...blank(),
  });
  if (completed) {
    state.zone = advanceZone(state.zone, long ? "long" : "pass", state.attack.club.tactic.width, rng);
    const next = pickBody(rng, state.attack.bodies, (body) => ZONE_WEIGHT[state.zone][body.player.position] + 0.2, actor.player.id);
    if (next) state.holder = next;
    return;
  }
  if (!long) {
    const pressed = contestOf("tackling", rated(defender, "tackling", state.clock, state.defend.club.tactic.pressing / 110), "composure", rated(defender, "composure", state.clock, 3.1));
    if (rng.chance(pressed.chance)) {
      foul(state, rng, defender, actor, pressed);
      return;
    }
  }
  giveBall(state, state.defend, long ? "middle" : mirror(state.zone), rng);
}

function closeSide(side: Side, goalsFor: number, goalsAgainst: number, scorers: Set<string>): PlayerEffect[] {
  const swing = goalsFor > goalsAgainst ? 5 : goalsFor === goalsAgainst ? 1 : -4;
  const effects = side.sat.slice();
  for (const body of side.bodies) {
    const stamina = body.player.attributes.stamina;
    const form = roundForm({
      ...body.form,
      fatigue: body.form.fatigue + 18 + (100 - stamina) * 0.35,
      condition: body.form.condition - 6,
      morale: body.form.morale + swing + (scorers.has(body.player.id) ? 3 : 0),
    });
    effects.push({ playerId: body.player.id, form });
  }
  return effects;
}

function roundForm(form: PlayerForm): PlayerForm {
  return {
    condition: clamp(Math.round(form.condition), 1, 100),
    fatigue: clamp(Math.round(form.fatigue), 0, 100),
    morale: clamp(Math.round(form.morale), 1, 100),
    injuryDays: Math.max(0, Math.round(form.injuryDays)),
    banMatches: Math.max(0, Math.round(form.banMatches)),
  };
}

/**
 * Plays one match as a chain of possessions. Each action compares the player
 * on the ball with the opponent who reacts, then the rng accepts that chance.
 * A goal is the end of that chain: the moves before it, the shot, and the keeper.
 */
export function playMatch(rng: Rng, input: MatchInput): MatchPlayed {
  const weather = rollWeather(rng, input.day);
  const home = prepare(input.homeClub, input.homeSquad, true);
  const away = prepare(input.awayClub, input.awaySquad, false);
  const opening = pickBody(rng, home.bodies, (body) => ZONE_WEIGHT.middle[body.player.position] + 0.2) ?? home.bodies[0];
  const state: State = {
    home,
    away,
    attack: home,
    defend: away,
    holder: opening,
    zone: "middle",
    half: 1,
    clock: 0,
    added: 1,
    move: 1,
    setPiece: false,
    score: { homeGoals: 0, awayGoals: 0 },
    halfTime: { homeGoals: 0, awayGoals: 0 },
    scorers: new Set(),
    actions: [],
    record: input.record,
    weather,
    pitch: input.homeClub.pitch,
  };

  if (home.bodies.length > 0 && away.bodies.length > 0 && opening) {
    let guard = 0;
    while (guard++ < 520) {
      const cap = (state.half === 1 ? 45 : 90) + state.added;
      if (state.clock >= cap) {
        if (state.half === 1) {
          state.halfTime = { ...state.score };
          state.half = 2;
          state.clock = 45;
          state.added = 1;
          giveBall(state, state.away, "middle", rng);
          continue;
        }
        break;
      }
      if (!alive(state.attack).includes(state.holder)) {
        const next = pickBody(rng, state.attack.bodies, (body) => 1);
        if (!next) break;
        state.holder = next;
      }
      const actor = state.holder;
      const tempo = state.attack.club.tactic.tempo;
      const kind = chooseKind(rng, actor, state.zone, tempo, state.attack.club.tactic.width);
      if (kind === "shot" || kind === "header") resolveShot(state, rng, actor, kind === "header", null, true);
      else if (kind === "cross") resolveCross(state, rng, actor);
      else if (kind === "dribble") resolveDribble(state, rng, actor);
      else resolvePass(state, rng, actor, kind === "long");
      state.clock += duration(kind, tempo);
    }
  }

  if (state.half === 1) state.halfTime = { ...state.score };

  const effects = [
    ...closeSide(home, state.score.homeGoals, state.score.awayGoals, state.scorers),
    ...closeSide(away, state.score.awayGoals, state.score.homeGoals, state.scorers),
  ];
  const names = new Map<string, string>();
  if (input.record) {
    for (const player of [...input.homeSquad, ...input.awaySquad]) names.set(player.id, fullName(player));
  }
  const commentary = input.record
    ? narrate(state.actions, rng, {
        homeClubId: input.homeClub.id,
        awayClubId: input.awayClub.id,
        homeShort: input.homeClub.identity.shortName,
        awayShort: input.awayClub.identity.shortName,
        weather,
        nameOf: (id) => names.get(id) ?? "",
      })
    : [];

  return {
    result: state.score,
    weather,
    actions: state.actions,
    commentary,
    effects,
    homeXI: home.bodies.map((body) => body.player.id),
    awayXI: away.bodies.map((body) => body.player.id),
    halfTime: state.halfTime,
  };
}
