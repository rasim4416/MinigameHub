import { narrate } from "./commentary";
import { formationSlots } from "./formations";
import { ballPoint, goalMouth, placeTeam, spread, statsOf, type Marker, type PitchPhase } from "./layout";
import { mentalityLean, planOf, shotBias } from "./plan";
import type { ActionKind, ActionResult, Card, Contest, MatchAction, Zone } from "./types";
import { fullName } from "../players";
import { hashSeed, Rng } from "../rng";
import { overall } from "../stats";
import type { Club, CommentaryLine, FormationId, MatchPlan, MatchResult, Mentality, PitchFrame, Player, PlayerForm, Position, StatId, Weather } from "../types";

/** Home players are a little sharper. The crowd is a factor, not the result. */
export const HOME_BOOST = 1.06;

const SUBS_MAX = 5;

const ZONE_WEIGHT: Record<Zone, Record<Position, number>> = {
  own: { GK: 10, CB: 26, LB: 14, RB: 14, DM: 16, CM: 10, AM: 3, LW: 3, RW: 3, ST: 2 },
  middle: { GK: 1, CB: 6, LB: 8, RB: 8, DM: 16, CM: 22, AM: 14, LW: 8, RW: 8, ST: 6 },
  wing: { GK: 0, CB: 2, LB: 16, RB: 16, DM: 4, CM: 6, AM: 8, LW: 22, RW: 22, ST: 6 },
  attack: { GK: 0, CB: 2, LB: 4, RB: 4, DM: 6, CM: 10, AM: 16, LW: 14, RW: 14, ST: 24 },
  box: { GK: 0, CB: 4, LB: 5, RB: 5, DM: 5, CM: 7, AM: 12, LW: 10, RW: 10, ST: 28 },
};

/** Short passes stay with a neighbour: keeper to a centre-back, full-back to the winger. */
const SHORT_LINK: Record<Position, Partial<Record<Position, number>>> = {
  GK: { CB: 12, LB: 3, RB: 3 },
  CB: { CB: 5, LB: 6, RB: 6, DM: 4, CM: 2, GK: 1 },
  LB: { LW: 8, CM: 3, CB: 3, DM: 2, ST: 1 },
  RB: { RW: 8, CM: 3, CB: 3, DM: 2, ST: 1 },
  DM: { CM: 7, CB: 3, AM: 3, LB: 2, RB: 2 },
  CM: { AM: 5, ST: 4, LW: 3, RW: 3, DM: 3, CM: 2 },
  AM: { ST: 8, LW: 3, RW: 3, CM: 2 },
  LW: { ST: 8, AM: 3, CM: 2, LB: 1 },
  RW: { ST: 8, AM: 3, CM: 2, RB: 1 },
  ST: { ST: 3, AM: 4, LW: 3, RW: 3, CM: 1 },
};

/** A long ball looks for someone further up, still a named teammate rather than a random shirt. */
const LONG_LINK: Record<Position, Partial<Record<Position, number>>> = {
  GK: { CB: 2, ST: 5, LW: 4, RW: 4, AM: 3 },
  CB: { ST: 6, LW: 4, RW: 4, AM: 4, CM: 2 },
  LB: { ST: 5, RW: 4, AM: 3 },
  RB: { ST: 5, LW: 4, AM: 3 },
  DM: { ST: 6, LW: 4, RW: 4, AM: 3 },
  CM: { ST: 7, LW: 3, RW: 3 },
  AM: { ST: 6 },
  LW: { ST: 6 },
  RW: { ST: 6 },
  ST: { ST: 3, AM: 2 },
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
  /** Chosen eleven, in slot order. Empty uses the club plan, then the best fit. */
  homeLineup?: readonly string[];
  awayLineup?: readonly string[];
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
  frames: PitchFrame[];
}

interface Body {
  player: Player;
  form: PlayerForm;
  out: boolean;
  yellows: number;
  started: boolean;
  /** The job they were given, which is what the move weights. */
  slot: Position;
  slotIndex: number;
  onAt: number;
  offAt: number | null;
}

interface Side {
  club: Club;
  bodies: Body[];
  home: boolean;
  sat: PlayerEffect[];
  bench: Player[];
  withdrawn: Body[];
  subsUsed: number;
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
  frames: PitchFrame[];
  seenHome: string;
  seenAway: string;
  seenHomeShape: string;
  seenAwayShape: string;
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

function attackRating(side: Side, body: Body, stat: StatId, minute: number, factor: number): number {
  return rated(body, stat, minute, factor * mentalityLean(planOf(side.club).mentality, body.player.attributes[stat], "attack"));
}

function defendRating(side: Side, body: Body, stat: StatId, minute: number, factor: number): number {
  return rated(body, stat, minute, factor * mentalityLean(planOf(side.club).mentality, body.player.attributes[stat], "defend"));
}

function contestOf(attackStat: StatId, attackRating: number, defendStat: StatId, defendRating: number): Contest {
  return { attackStat, attackRating, defendStat, defendRating, chance: duelChance(attackRating, defendRating) };
}

function slotFit(player: Player, slot: Position): number {
  const line = (position: Position) => (position === "GK" ? 0 : position === "CB" || position === "LB" || position === "RB" ? 1 : position === "ST" || position === "LW" || position === "RW" ? 3 : 2);
  const fit = player.position === slot ? 14 : line(player.position) === line(slot) ? 0 : -16;
  return overall(player) + fit + player.form.condition / 40 - player.form.fatigue / 25 + player.form.morale / 80;
}

/** Best available eleven for the shape. A chosen id is kept when that player can be picked. */
export function pickXI(squad: readonly Player[], formation: FormationId = "4-4-2", lineup: readonly string[] = []): Player[] {
  const slots = formationSlots(formation);
  const available = squad.filter((player) => player.form.injuryDays <= 0 && player.form.banMatches <= 0);
  const byId = new Map(available.map((player) => [player.id, player]));
  const used = new Set<string>();
  const xi: Player[] = [];
  for (let index = 0; index < slots.length; index++) {
    const chosen = lineup[index] ? byId.get(lineup[index]) : undefined;
    if (chosen && !used.has(chosen.id)) {
      used.add(chosen.id);
      xi.push(chosen);
      continue;
    }
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const player of available) {
      if (used.has(player.id)) continue;
      const score = slotFit(player, slots[index].role);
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

function prepare(club: Club, squad: readonly Player[], home: boolean, lineup?: readonly string[]): Side {
  const plan = planOf(club);
  const chosen = lineup && lineup.length > 0 ? lineup : plan.lineup;
  const xi = pickXI(squad, plan.formation, chosen);
  const ids = new Set(xi.map((player) => player.id));
  const slots = formationSlots(plan.formation);
  const sat: PlayerEffect[] = [];
  const bench: Player[] = [];
  for (const player of squad) {
    if (ids.has(player.id)) continue;
    if (player.form.banMatches > 0) {
      sat.push({ playerId: player.id, form: { ...player.form, banMatches: player.form.banMatches - 1 } });
      continue;
    }
    if (player.form.injuryDays <= 0) bench.push(player);
  }
  return {
    club,
    home,
    sat,
    bench,
    withdrawn: [],
    subsUsed: 0,
    bodies: xi.map((player, index) => ({
      player,
      form: { ...player.form },
      out: false,
      yellows: 0,
      started: true,
      slot: slots[index]?.role ?? player.position,
      slotIndex: index,
      onAt: 0,
      offAt: null,
    })),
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

function giveBall(state: State, side: Side, zone: Zone, rng: Rng, prefer?: Body | null): void {
  state.attack = side;
  state.defend = other(state, side);
  state.zone = zone;
  state.move += 1;
  state.setPiece = false;
  const claimed = prefer && !prefer.out && side.bodies.includes(prefer) ? prefer : null;
  if (claimed) {
    state.holder = claimed;
    return;
  }
  if (zone === "own") {
    const keeper = alive(side).find((body) => body.slot === "GK");
    if (keeper) {
      state.holder = keeper;
      return;
    }
  }
  const holder = pickBody(rng, side.bodies, (body) => ZONE_WEIGHT[zone][body.slot] + 0.2);
  if (holder) state.holder = holder;
}

function linkWeight(from: Position, to: Position, long: boolean): number {
  const listed = (long ? LONG_LINK : SHORT_LINK)[from][to];
  if (listed !== undefined) return listed;
  return long ? 0.2 : 0.04;
}

function slotPoint(side: Side, body: Body): { x: number; y: number } {
  const slots = formationSlots(planOf(side.club).formation);
  return slots[body.slotIndex] ?? { x: 50, y: 40 };
}

/** Distance on the formation sheet. Neighbours are a short pass; a striker is not. */
function shapeGap(side: Side, from: Body, to: Body): number {
  const a = slotPoint(side, from);
  const b = slotPoint(side, to);
  return Math.hypot(a.x - b.x, (a.y - b.y) * 0.85);
}

/** The same sheet, drawn on the pitch, so the nearest opponent can step in. */
function pitchShape(side: Side, body: Body): { x: number; y: number } {
  const slot = slotPoint(side, body);
  const x = side.home ? 8 + slot.y * 0.76 : 92 - slot.y * 0.76;
  const y = 32 + (slot.x - 50) * 0.5;
  return { x, y };
}

/** The next pass goes to a teammate standing nearby, not a random shirt. */
function receiverFor(rng: Rng, side: Side, actor: Body, long: boolean): Body | null {
  return pickBody(
    rng,
    side.bodies,
    (body) => {
      const gap = shapeGap(side, actor, body);
      const reach = long ? Math.max(0.3, 1.05 - gap / 95) : gap > 38 ? 0.03 : Math.max(0.2, 1.4 - gap / 30);
      return linkWeight(actor.slot, body.slot, long) * reach * (0.72 + body.player.attributes.firstTouch / 220);
    },
    actor.player.id,
  );
}

function zoneAfterPass(slot: Position, rng: Rng, from: Zone): Zone {
  if (slot === "GK" || slot === "CB" || slot === "LB" || slot === "RB") return "own";
  if (slot === "DM" || slot === "CM") return "middle";
  if (slot === "LW" || slot === "RW") return from === "attack" || from === "box" || rng.chance(0.4) ? "attack" : "wing";
  if (slot === "AM") return rng.chance(0.32) ? "box" : "attack";
  return from === "middle" || from === "own" ? "attack" : rng.chance(0.55) ? "box" : "attack";
}

function mirror(zone: Zone): Zone {
  if (zone === "own") return "attack";
  if (zone === "attack" || zone === "box") return "own";
  if (zone === "wing") return "middle";
  return "middle";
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
  const full: MatchAction = { ...action, minute, half: state.half, moveId: state.move };
  state.actions.push(full);
  state.frames.push(capture(state, full));
}

function slotIds(side: Side): string[] {
  const count = formationSlots(planOf(side.club).formation).length;
  const ids = Array.from({ length: count }, () => "");
  for (const body of side.bodies) {
    if (!body.out && body.slotIndex >= 0 && body.slotIndex < count) ids[body.slotIndex] = body.player.id;
  }
  return ids;
}

function markersOf(side: Side): Marker[] {
  return side.bodies.map((body) => ({ id: body.player.id, slotIndex: body.slotIndex, out: body.out, role: body.slot }));
}

function sideOf(state: State, id: string): Side {
  const onHome = state.home.bodies.some((body) => body.player.id === id) || state.home.withdrawn.some((body) => body.player.id === id);
  return onHome ? state.home : state.away;
}

/** Where that player is standing on this step, so the ball can sit at their feet. */
function liveSpot(state: State, id: string): { x: number; y: number } {
  const side = sideOf(state, id);
  const plan = planOf(side.club);
  const previous = state.frames.length > 1 ? state.frames[state.frames.length - 2] : null;
  const ball = previous ? { x: previous.bx, y: previous.by } : { x: 50, y: 32 };
  const phase: PitchPhase = { zone: state.zone, step: state.actions.length, hasBall: state.attack === side };
  const placed = placeTeam(markersOf(side), plan.formation, side.home ? "home" : "away", plan, ball, id, false, phase);
  return placed.find((marker) => marker.id === id) ?? ball;
}

/** A goal leaves the ball in the net. Every other action leaves it with whoever has it now. */
function settleBall(state: State): void {
  const frame = state.frames[state.frames.length - 1];
  if (!frame) return;
  if (frame.goal) {
    const net = goalMouth(frame.home ? "home" : "away");
    frame.bx = net.x;
    frame.by = net.y;
    frame.tx = net.x;
    frame.ty = net.y;
    return;
  }
  const holder = state.holder;
  if (!holder) return;
  const spot = liveSpot(state, holder.player.id);
  frame.bx = spot.x;
  frame.by = spot.y;
  frame.fx = spot.x;
  frame.fy = spot.y;
  frame.tx = spot.x;
  frame.ty = spot.y;
}

function capture(state: State, action: MatchAction): PitchFrame {
  const attackSide = state.attack === state.home ? "home" : "away";
  const actor = [...state.home.bodies, ...state.away.bodies, ...state.home.withdrawn, ...state.away.withdrawn].find((body) => body.player.id === action.playerId);
  const across = actor ? (formationSlots(planOf(actorSide(state, actor).club).formation)[actor.slotIndex]?.x ?? 50) : 50;
  const ball = ballPoint(action.zone, attackSide, across, action.corner === true);
  const homePlan = planOf(state.home.club);
  const awayPlan = planOf(state.away.club);
  const holderId = state.holder?.player.id ?? null;
  const placed = [
    ...placeTeam(markersOf(state.home), homePlan.formation, "home", homePlan, ball, holderId),
    ...placeTeam(markersOf(state.away), awayPlan.formation, "away", awayPlan, ball, holderId),
  ];
  spread(placed, new Set(holderId ? [holderId] : []));
  const from = placed.find((marker) => marker.id === action.playerId) ?? ball;
  const aimed = action.targetId ? placed.find((marker) => marker.id === action.targetId) : undefined;
  const to = action.kind === "shot" || action.kind === "header" ? goalMouth(attackSide) : (aimed ?? ball);
  const frame: PitchFrame = {
    minute: action.minute,
    half: action.half,
    home: action.teamId === state.home.club.id,
    bx: ball.x,
    by: ball.y,
    fx: from.x,
    fy: from.y,
    tx: to.x,
    ty: to.y,
    actorId: action.playerId,
    kind: action.kind,
    result: action.result,
    card: action.card,
    corner: action.corner === true,
    goal: action.result === "goal",
    penalty: action.penalty || action.result === "penalty",
    injury: action.injury === "serious",
  };
  const homeIds = slotIds(state.home);
  const awayIds = slotIds(state.away);
  const homeShape = homePlan.formation;
  const awayShape = awayPlan.formation;
  if (homeIds.join("|") !== state.seenHome || homeShape !== state.seenHomeShape) {
    frame.homeXI = homeIds;
    frame.homeFormation = homeShape;
    state.seenHome = homeIds.join("|");
    state.seenHomeShape = homeShape;
  }
  if (awayIds.join("|") !== state.seenAway || awayShape !== state.seenAwayShape) {
    frame.awayXI = awayIds;
    frame.awayFormation = awayShape;
    state.seenAway = awayIds.join("|");
    state.seenAwayShape = awayShape;
  }
  return frame;
}

function actorSide(state: State, body: Body): Side {
  if (state.home.bodies.includes(body) || state.home.withdrawn.includes(body)) return state.home;
  return state.away;
}

function blank(card: Card = "none"): Pick<MatchAction, "penalty" | "card" | "injury" | "setupPlayerId"> {
  return { penalty: false, card, injury: null, setupPlayerId: null };
}

function pickDefender(rng: Rng, state: State, kind: ActionKind): Body | null {
  const actor = state.holder;
  const actorSpot = actor ? pitchShape(state.attack, actor) : { x: 50, y: 32 };
  return pickBody(rng, state.defend.bodies, (body) => {
    const position = body.slot;
    let role = 4;
    if (position === "GK") role = kind === "shot" || kind === "header" ? 0 : 1;
    else if (kind === "cross") role = position === "LB" || position === "RB" ? 18 : position === "CB" ? 16 : position === "DM" ? 8 : 3;
    else if (kind === "dribble") role = position === "CB" ? 16 : position === "LB" || position === "RB" || position === "DM" ? 14 : 4;
    else if (kind === "shot" || kind === "header") role = position === "CB" ? 22 : position === "DM" ? 12 : 6;
    else if (state.zone === "own" || state.zone === "middle") role = position === "DM" ? 18 : position === "CM" ? 14 : position === "CB" ? 12 : 5;
    else role = position === "CB" ? 20 : position === "DM" ? 12 : 6;
    const spot = pitchShape(state.defend, body);
    const dist = Math.hypot(spot.x - actorSpot.x, (spot.y - actorSpot.y) * 1.2);
    const close = Math.max(0.05, 2.4 - dist / 12);
    return role * close;
  });
}

function pickKeeper(rng: Rng, side: Side): Body | null {
  const keepers = alive(side).filter((body) => body.slot === "GK");
  const pool = keepers.length > 0 ? keepers : alive(side);
  if (pool.length === 0) return null;
  return pool[pickIndex(rng, pool.map((body) => body.player.attributes.reflexes + body.player.attributes.gkPositioning))];
}

function chooseKind(rng: Rng, actor: Body, zone: Zone, tempo: number, width: number, mentality: Mentality): ActionKind {
  const attrs = actor.player.attributes;
  const bias = shotBias(mentality);
  const keep = clamp(1.45 - bias * 0.4, 0.5, 1.7);
  const passW = 0.75 + attrs.passing / 90;
  const dribbleW = 0.75 + attrs.dribbling / 90;
  const shotW = 0.7 + attrs.finishing / 80;
  const crossW = 0.75 + attrs.crossing / 90;
  const t = tempo / 100;
  const w = width / 100;
  if (zone === "box") return (["shot", "header", "pass"] as const)[pickIndex(rng, [44 * shotW * bias, 12 + attrs.heading / 8, 30 * passW * keep])];
  if (zone === "wing") return (["cross", "dribble", "pass", "shot"] as const)[pickIndex(rng, [26 * crossW + w * 16, 22 * dribbleW, 28 * passW * keep, 5 * shotW * bias + t * 4])];
  if (zone === "attack") return (["shot", "pass", "dribble", "cross"] as const)[pickIndex(rng, [12 * shotW * bias + t * 5, 36 * passW * keep, 22 * dribbleW, 12 * crossW + w * 8])];
  if (zone === "middle") return (["pass", "dribble", "long", "shot"] as const)[pickIndex(rng, [54 * passW * keep, 16 * dribbleW, 14 + t * 14, (2 * shotW + t * 3) * bias])];
  return (["pass", "long", "dribble"] as const)[pickIndex(rng, [60 * passW * keep, 20 + t * 16, 10 * dribbleW])];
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
  const restart = alive(state.attack).includes(victim) ? victim : pickBody(rng, state.attack.bodies, (body) => ZONE_WEIGHT[state.zone][body.slot] + 0.2);
  if (restart) state.holder = restart;
}

function takePenalty(state: State, rng: Rng): void {
  const taker = pickBody(rng, state.attack.bodies, (body) => (body.slot === "GK" ? 0.2 : body.player.attributes.finishing + body.player.attributes.composure / 3));
  const keeper = pickKeeper(rng, state.defend);
  if (!taker || !keeper) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  state.move += 1;
  state.zone = "box";
  const shot = attackRating(state.attack, taker, "finishing", state.clock, (0.92 + taker.player.attributes.composure / 480) * sideFactor(state.attack));
  const keep = defendRating(state.defend, keeper, "reflexes", state.clock, 0.5 * sideFactor(state.defend));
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
  const attack = attackRating(state.attack, actor, stat, state.clock, weatherFactor(state.weather, "shot") * composure * sideFactor(state.attack) * (header ? 1 : pitchFactor(state.pitch)));
  if (!defender || !keeper) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  const blockRating = defendRating(state.defend, defender, header ? "heading" : "positioning", state.clock, (box ? 0.7 : 1) * sideFactor(state.defend) * (0.94 + defender.player.attributes.workRate / 800));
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

  const accuracyDefend = defendRating(state.defend, defender, "positioning", state.clock, (box ? 0.62 : state.zone === "attack" ? 0.85 : 1.15) * sideFactor(state.defend));
  const accuracy = contestOf(stat, attackRating(state.attack, actor, stat, state.clock, composure), "positioning", accuracyDefend);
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
    defendRating(state.defend, keeper, "reflexes", state.clock, 0.96 * sideFactor(state.defend)) +
    defendRating(state.defend, keeper, keeperStat === "reflexes" ? "gkPositioning" : "oneOnOnes", state.clock, 0.55 * sideFactor(state.defend));
  const finish = contestOf(stat, attackRating(state.attack, actor, stat, state.clock, composure * sideFactor(state.attack)), keeperStat, keeperRating);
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

function resolveCross(state: State, rng: Rng, actor: Body, corner: boolean): void {
  const defender = pickDefender(rng, state, "cross");
  if (!defender) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  const width = 0.9 + state.attack.club.tactic.width / 500;
  const attack = attackRating(
    state.attack,
    actor,
    "crossing",
    state.clock,
    weatherFactor(state.weather, "cross") * pitchFactor(state.pitch) * (0.88 + state.attack.club.cohesion / 400) * width * sideFactor(state.attack),
  );
  const defend = defendRating(state.defend, defender, "marking", state.clock, sideFactor(state.defend));
  const duel = contestOf("crossing", attack, "marking", defend);
  const placed = rng.chance(duel.chance);
  const target = placed
    ? pickBody(
        rng,
        state.attack.bodies,
        (body) => (body.slot === "ST" ? 28 : body.slot === "AM" ? 12 : 6) + body.player.attributes.heading / 6,
        actor.player.id,
      )
    : null;
  log(state, {
    teamId: state.attack.club.id,
    playerId: actor.player.id,
    opponentId: defender.player.id,
    zone: state.zone,
    kind: "cross",
    result: placed ? "kept" : "lost",
    contest: duel,
    ...blank(),
    corner,
    targetId: target?.player.id ?? null,
  });
  if (!placed || !target) {
    giveBall(state, state.defend, "own", rng, defender);
    return;
  }
  state.zone = "box";
  state.holder = target;
  resolveShot(state, rng, target, true, actor.player.id, false);
}

function takeCorner(state: State, rng: Rng): void {
  state.setPiece = true;
  state.move += 1;
  state.zone = "wing";
  state.clock += 0.35;
  const taker = pickBody(rng, state.attack.bodies, (body) => ZONE_WEIGHT.wing[body.slot] + body.player.attributes.crossing / 8);
  if (!taker) {
    giveBall(state, state.defend, "own", rng);
    return;
  }
  resolveCross(state, rng, taker, true);
}

function resolveDribble(state: State, rng: Rng, actor: Body): void {
  const defender = pickDefender(rng, state, "dribble");
  if (!defender) {
    giveBall(state, state.defend, mirror(state.zone), rng);
    return;
  }
  const pace = 0.86 + actor.player.attributes.pace / 450;
  const attack = attackRating(state.attack, actor, "dribbling", state.clock, weatherFactor(state.weather, "dribble") * pitchFactor(state.pitch) * pace * (1 - state.defend.club.tactic.pressing / 500) * sideFactor(state.attack));
  const defend = defendRating(state.defend, defender, "tackling", state.clock, sideFactor(state.defend) * (0.94 + defender.player.attributes.workRate / 800));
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
  const foulDuel = contestOf("dribbling", attackRating(state.attack, actor, "dribbling", state.clock, state.zone === "box" ? 1.15 : 0.85), "composure", defendRating(state.defend, defender, "composure", state.clock, 1.7));
  if (rng.chance(foulDuel.chance)) foul(state, rng, defender, actor, foulDuel);
  else giveBall(state, state.defend, mirror(state.zone), rng, defender);
}

function resolvePass(state: State, rng: Rng, actor: Body, long: boolean): void {
  const defender = pickDefender(rng, state, long ? "long" : "pass");
  if (!defender) {
    giveBall(state, state.defend, "middle", rng);
    return;
  }
  const stat: StatId = actor.slot === "GK" && !long ? "distribution" : "passing";
  const kindFactor = long
    ? weatherFactor(state.weather, "long") * (0.9 + state.defend.club.tactic.line / 400) * (0.9 + actor.player.attributes.vision / 500)
    : weatherFactor(state.weather, "pass") * pitchFactor(state.pitch) * (0.88 + state.attack.club.cohesion / 400) * (1 - state.defend.club.tactic.pressing / 500);
  const attack = attackRating(state.attack, actor, stat, state.clock, kindFactor * sideFactor(state.attack));
  const defendStat: StatId = long ? "positioning" : state.zone === "own" || state.zone === "middle" ? "interceptions" : "marking";
  const defend = defendRating(state.defend, defender, defendStat, state.clock, sideFactor(state.defend));
  const duel = contestOf(stat, attack, defendStat, defend);
  const completed = rng.chance(duel.chance);
  let targetId: string | null = null;
  if (completed) {
    const next = receiverFor(rng, state.attack, actor, long);
    targetId = next?.player.id ?? null;
    if (next) {
      state.holder = next;
      state.zone = zoneAfterPass(next.slot, rng, state.zone);
    }
  }
  log(state, {
    teamId: state.attack.club.id,
    playerId: actor.player.id,
    opponentId: defender.player.id,
    zone: state.zone,
    kind: long ? "long" : "pass",
    result: completed ? "kept" : "lost",
    contest: duel,
    ...blank(),
    targetId,
  });
  if (completed) return;
  if (!long) {
    const pressed = contestOf("tackling", rated(defender, "tackling", state.clock, state.defend.club.tactic.pressing / 110), "composure", rated(defender, "composure", state.clock, 3.1));
    if (rng.chance(pressed.chance)) {
      foul(state, rng, defender, actor, pressed);
      return;
    }
  }
  giveBall(state, state.defend, long ? "middle" : mirror(state.zone), rng, defender);
}

function closeSide(side: Side, goalsFor: number, goalsAgainst: number, scorers: Set<string>, clock: number): PlayerEffect[] {
  const swing = goalsFor > goalsAgainst ? 5 : goalsFor === goalsAgainst ? 1 : -4;
  const effects = side.sat.slice();
  for (const body of [...side.bodies, ...side.withdrawn]) {
    const stamina = body.player.attributes.stamina;
    const share = clamp(Math.max(0, (body.offAt ?? clock) - body.onAt) / 90, 0.15, 1);
    const form = roundForm({
      ...body.form,
      fatigue: body.form.fatigue + (18 + (100 - stamina) * 0.35) * share,
      condition: body.form.condition - 6 * share,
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

export interface MatchSession {
  rng: Rng;
  state: State;
  talkSeed: number;
  finished: boolean;
  whistle: "half" | "full" | null;
  names: Map<string, string>;
  result: MatchPlayed | null;
}

export interface SlotView {
  id: string | null;
  fatigue: number;
  condition: number;
  injured: boolean;
  yellows: number;
  out: boolean;
}

export interface TokenView {
  id: string;
  x: number;
  y: number;
  slotIndex: number;
  fatigue: number;
  injured: boolean;
  yellows: number;
}

export interface BenchView {
  id: string;
  fatigue: number;
  condition: number;
  injured: boolean;
}

export interface SideView {
  clubId: string;
  formation: FormationId;
  plan: MatchPlan;
  subsLeft: number;
  slots: SlotView[];
  tokens: TokenView[];
  bench: BenchView[];
}

export interface SessionView {
  finished: boolean;
  whistle: "half" | "full" | null;
  weather: Weather;
  minuteLabel: string;
  score: MatchResult;
  home: SideView;
  away: SideView;
  ball: { x: number; y: number };
  holderId: string | null;
  arrow: { x1: number; y1: number; x2: number; y2: number; shot: boolean } | null;
  flash: "goal" | "red" | "penalty" | "injury" | "corner" | "yellow" | null;
  commentary: CommentaryLine[];
  stats: ReturnType<typeof statsOf>;
  frames: PitchFrame[];
}

/**
 * Opens a match without playing it. The desk can change the plan between steps.
 * Narration uses its own seed, so a sentence never consumes the match rng.
 */
export function createSession(rng: Rng, input: MatchInput): MatchSession {
  const weather = rollWeather(rng, input.day);
  const home = prepare(input.homeClub, input.homeSquad, true, input.homeLineup);
  const away = prepare(input.awayClub, input.awaySquad, false, input.awayLineup);
  const opening = pickBody(rng, home.bodies, (body) => ZONE_WEIGHT.middle[body.slot] + 0.2) ?? home.bodies[0];
  const names = new Map<string, string>();
  for (const player of [...input.homeSquad, ...input.awaySquad]) names.set(player.id, fullName(player));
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
    frames: [],
    seenHome: "",
    seenAway: "",
    seenHomeShape: "",
    seenAwayShape: "",
    record: input.record,
    weather,
    pitch: input.homeClub.pitch,
  };
  return {
    rng,
    state,
    talkSeed: hashSeed(`anlatim:${input.homeClub.id}:${input.awayClub.id}:${weather}`),
    finished: home.bodies.length === 0 || away.bodies.length === 0 || !opening,
    whistle: null,
    names,
    result: null,
  };
}

/** One possession action. A half or the final whistle returns without playing another one. */
export function stepSession(session: MatchSession): void {
  if (session.finished) return;
  session.whistle = null;
  const state = session.state;
  const rng = session.rng;
  if (!state.holder || alive(state.home).length === 0 || alive(state.away).length === 0) {
    finishClock(session);
    return;
  }
  const cap = (state.half === 1 ? 45 : 90) + state.added;
  if (state.clock >= cap) {
    if (state.half === 1) {
      state.halfTime = { ...state.score };
      state.half = 2;
      state.clock = 45;
      state.added = 1;
      giveBall(state, state.away, "middle", rng);
      session.whistle = "half";
      return;
    }
    finishClock(session);
    return;
  }
  if (!alive(state.attack).includes(state.holder)) {
    const next = pickBody(rng, state.attack.bodies, () => 1);
    if (!next) {
      finishClock(session);
      return;
    }
    state.holder = next;
  }
  const actor = state.holder;
  const tempo = state.attack.club.tactic.tempo;
  const kind = chooseKind(rng, actor, state.zone, tempo, state.attack.club.tactic.width, planOf(state.attack.club).mentality);
  if (kind === "shot" || kind === "header") resolveShot(state, rng, actor, kind === "header", null, true);
  else if (kind === "cross") resolveCross(state, rng, actor, false);
  else if (kind === "dribble") resolveDribble(state, rng, actor);
  else resolvePass(state, rng, actor, kind === "long");
  state.clock += duration(kind, tempo);
  settleBall(state);
}

export function playOut(session: MatchSession): void {
  let guard = 0;
  while (!session.finished && guard++ < 640) stepSession(session);
  if (!session.finished) finishClock(session);
}

function finishClock(session: MatchSession): void {
  if (session.state.half === 1) session.state.halfTime = { ...session.state.score };
  session.finished = true;
  session.whistle = "full";
}

function startedIds(side: Side): string[] {
  return [...side.bodies, ...side.withdrawn].filter((body) => body.started).map((body) => body.player.id);
}

export function completeSession(session: MatchSession): MatchPlayed {
  if (session.result) return session.result;
  if (!session.finished) playOut(session);
  const state = session.state;
  const played: MatchPlayed = {
    result: state.score,
    weather: state.weather,
    actions: state.actions,
    commentary: state.record
      ? narrate(state.actions, new Rng(session.talkSeed), {
          homeClubId: state.home.club.id,
          awayClubId: state.away.club.id,
          homeShort: state.home.club.identity.shortName,
          awayShort: state.away.club.identity.shortName,
          weather: state.weather,
          nameOf: (id) => session.names.get(id) ?? "",
        })
      : [],
    effects: [
      ...closeSide(state.home, state.score.homeGoals, state.score.awayGoals, state.scorers, state.clock),
      ...closeSide(state.away, state.score.awayGoals, state.score.homeGoals, state.scorers, state.clock),
    ],
    homeXI: startedIds(state.home),
    awayXI: startedIds(state.away),
    halfTime: state.halfTime,
    frames: state.frames,
  };
  session.result = played;
  return played;
}

/** Puts the new numbers and shape on one side. The next action reads them. */
export function applyPlan(session: MatchSession, sideName: "home" | "away", club: Club): void {
  const side = session.state[sideName];
  side.club = club;
  const slots = formationSlots(planOf(club).formation);
  const alive = side.bodies.filter((body) => !body.out);
  const used = new Set<string>();
  const order: Body[] = [];
  for (let index = 0; index < slots.length; index++) {
    let best: Body | null = null;
    let bestScore = -Infinity;
    for (const body of alive) {
      if (used.has(body.player.id)) continue;
      const score = slotFit(body.player, slots[index].role) + (body.slot === slots[index].role ? 4 : 0);
      if (!best || score > bestScore) {
        best = body;
        bestScore = score;
      }
    }
    if (!best) break;
    used.add(best.player.id);
    best.slot = slots[index].role;
    best.slotIndex = index;
    order.push(best);
  }
  const rest = side.bodies.filter((body) => !order.includes(body));
  side.bodies = [...order, ...rest];
}

/** Five changes. A player who comes off cannot return. */
export function substitute(session: MatchSession, sideName: "home" | "away", offId: string, onId: string): string | null {
  if (session.finished) return "Maç bitti.";
  const side = session.state[sideName];
  if (side.subsUsed >= SUBS_MAX) return "Değişiklik hakkın kalmadı.";
  const index = side.bodies.findIndex((body) => body.player.id === offId);
  if (index < 0) return "Oyuncu sahada değil.";
  const onIndex = side.bench.findIndex((player) => player.id === onId);
  if (onIndex < 0) return "Yedek kulübesinde değil.";
  const coming = side.bench[onIndex];
  if (coming.form.injuryDays > 0 || coming.form.banMatches > 0) return "Bu oyuncu forma giyemez.";
  const off = side.bodies[index];
  off.out = true;
  off.offAt = session.state.clock;
  side.withdrawn.push(off);
  const next: Body = {
    player: coming,
    form: { ...coming.form },
    out: false,
    yellows: 0,
    started: false,
    slot: off.slot,
    slotIndex: off.slotIndex,
    onAt: session.state.clock,
    offAt: null,
  };
  side.bodies[index] = next;
  side.bench.splice(onIndex, 1);
  side.subsUsed += 1;
  if (session.state.holder === off) session.state.holder = next;
  return null;
}

/** Applies a new eleven. New names are substitutions; the same names can move slots. */
export function arrangeXI(session: MatchSession, sideName: "home" | "away", ids: readonly (string | null)[]): string | null {
  const side = session.state[sideName];
  const current = new Set(side.bodies.map((body) => body.player.id));
  const nextIds = ids.filter((id): id is string => !!id);
  const leaving = [...current].filter((id) => !nextIds.includes(id));
  const arriving = nextIds.filter((id) => !current.has(id));
  if (leaving.length !== arriving.length) return "Değişiklik eşleşmedi.";
  if (arriving.length > SUBS_MAX - side.subsUsed) return "Değişiklik hakkın kalmadı.";
  for (let index = 0; index < leaving.length; index++) {
    const error = substitute(session, sideName, leaving[index], arriving[index]);
    if (error) return error;
  }
  const slots = formationSlots(planOf(side.club).formation);
  const byId = new Map(side.bodies.map((body) => [body.player.id, body]));
  const order: Body[] = [];
  ids.forEach((id, index) => {
    if (!id) return;
    const body = byId.get(id);
    if (!body || index >= slots.length) return;
    body.slot = slots[index].role;
    body.slotIndex = index;
    order.push(body);
  });
  side.bodies = [...order, ...side.bodies.filter((body) => !order.includes(body))];
  return null;
}

function liveFatigue(body: Body, clock: number): number {
  const minutes = Math.max(0, (body.offAt ?? clock) - body.onAt);
  return clamp(body.form.fatigue + minutes * (0.22 + (100 - body.player.attributes.stamina) / 260), 0, 100);
}

/** Match fitness falls as the minutes pile up. A tired runner loses it faster. */
function liveCondition(body: Body, clock: number): number {
  const gained = Math.max(0, liveFatigue(body, clock) - body.form.fatigue);
  return clamp(Math.round(body.form.condition - gained * 0.9), 1, 100);
}

function sideView(side: Side, ball: { x: number; y: number }, holderId: string | null, clock: number, phase: PitchPhase): SideView {
  const plan = planOf(side.club);
  const slots = formationSlots(plan.formation);
  const slotViews: SlotView[] = slots.map(() => ({ id: null, fatigue: 0, condition: 0, injured: false, yellows: 0, out: false }));
  for (const body of side.bodies) {
    if (body.slotIndex < 0 || body.slotIndex >= slotViews.length) continue;
    slotViews[body.slotIndex] = {
      id: body.player.id,
      fatigue: liveFatigue(body, clock),
      condition: liveCondition(body, clock),
      injured: body.form.injuryDays > 0 || body.out,
      yellows: body.yellows,
      out: body.out,
    };
  }
  const tokens = placeTeam(markersOf(side), plan.formation, side.home ? "home" : "away", plan, ball, holderId, false, phase).map((placed) => {
    const body = side.bodies.find((item) => item.player.id === placed.id);
    return {
      id: placed.id,
      x: placed.x,
      y: placed.y,
      slotIndex: placed.slotIndex,
      fatigue: body ? liveFatigue(body, clock) : 0,
      injured: body ? body.form.injuryDays > 0 : false,
      yellows: body?.yellows ?? 0,
    };
  });
  return {
    clubId: side.club.id,
    formation: plan.formation,
    plan,
    subsLeft: SUBS_MAX - side.subsUsed,
    slots: slotViews,
    tokens,
    bench: side.bench.map((player) => ({ id: player.id, fatigue: player.form.fatigue, condition: player.form.condition, injured: player.form.injuryDays > 0 })),
  };
}

function minuteLabel(state: State): string {
  if (state.half === 1 && state.clock > 45) return `45+${Math.max(1, Math.floor(state.clock - 45))}`;
  if (state.half === 2 && state.clock > 90) return `90+${Math.max(1, Math.floor(state.clock - 90))}`;
  const raw = Math.max(0, Math.floor(state.clock));
  return state.half === 1 ? String(Math.min(45, raw)) : String(Math.max(45, raw));
}

function flashOf(action: MatchAction | undefined): SessionView["flash"] {
  if (!action) return null;
  if (action.result === "goal") return "goal";
  if (action.card === "red" || action.card === "second-yellow") return "red";
  if (action.penalty || action.result === "penalty") return "penalty";
  if (action.injury === "serious") return "injury";
  if (action.card === "yellow") return "yellow";
  if (action.corner) return "corner";
  return null;
}

/** What the pitch draws right now. Sentences stay tied to actions that already happened. */
export function projectSession(session: MatchSession): SessionView {
  const state = session.state;
  const last = state.frames[state.frames.length - 1];
  const holderId = state.holder?.player.id ?? null;
  const provisional = last ? { x: last.bx, y: last.by } : { x: 50, y: 32 };
  const lines = narrate(state.actions, new Rng(session.talkSeed), {
    homeClubId: state.home.club.id,
    awayClubId: state.away.club.id,
    homeShort: state.home.club.identity.shortName,
    awayShort: state.away.club.identity.shortName,
    weather: state.weather,
    nameOf: (id) => session.names.get(id) ?? "",
  });
  let commentary = lines;
  if (!session.finished) {
    commentary = lines.slice(0, -1);
    if (state.half === 1 && session.whistle !== "half") commentary = commentary.filter((line) => !line.text.includes("İlk yarı sona erdi"));
  }
  const action = state.actions[state.actions.length - 1];
  const scoring = action?.result === "goal";
  const attackHome = action?.result === "goal" ? action.teamId === state.home.club.id : state.attack === state.home;
  const shapeBall = scoring ? { x: attackHome ? 82 : 18, y: 32 } : provisional;
  const step = state.actions.length;
  const pinId = scoring ? null : holderId;
  const home = sideView(state.home, shapeBall, pinId, state.clock, { zone: scoring ? "box" : state.zone, step, hasBall: attackHome, loose: scoring });
  const away = sideView(state.away, shapeBall, pinId, state.clock, { zone: scoring ? "box" : state.zone, step, hasBall: !attackHome, loose: scoring });
  spread([...home.tokens, ...away.tokens], new Set(pinId ? [pinId] : []));
  const carrier = pinId ? [...home.tokens, ...away.tokens].find((token) => token.id === pinId) : undefined;
  const ball = scoring ? goalMouth(attackHome ? "home" : "away") : (carrier ?? provisional);
  return {
    finished: session.finished,
    whistle: session.whistle,
    weather: state.weather,
    minuteLabel: minuteLabel(state),
    score: state.score,
    home,
    away,
    ball,
    holderId: pinId,
    arrow: null,
    flash: flashOf(action),
    commentary,
    stats: statsOf(state.actions.map((item) => ({ ...item, corner: item.corner === true })), state.home.club.id),
    frames: state.frames,
  };
}

/**
 * Plays one match as a chain of possessions. Each action compares the player
 * on the ball with the opponent who reacts, then the rng accepts that chance.
 * A goal is the end of that chain: the moves before it, the shot, and the keeper.
 */
export function playMatch(rng: Rng, input: MatchInput): MatchPlayed {
  return completeSession(createSession(rng, input));
}
