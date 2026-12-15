import { formationSlots } from "./formations";
import type { FormationId, MatchPlan, Position } from "../types";
import type { Zone } from "./types";

/** Horizontal pitch. x is 0–100 left to right, y is 0–64 top to bottom. Home attacks to the right. */
export interface PitchPoint {
  x: number;
  y: number;
}

export interface Marker {
  id: string;
  slotIndex: number;
  out: boolean;
  role: Position;
}

const DEPTH: Record<Zone, number> = { own: 18, middle: 44, wing: 58, attack: 72, box: 84 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function ballPoint(zone: Zone, attack: "home" | "away", across: number, corner: boolean): PitchPoint {
  if (corner) return { x: attack === "home" ? 96 : 4, y: across < 50 ? 5 : 59 };
  const depth = DEPTH[zone];
  const x = attack === "home" ? depth : 100 - depth;
  let y = 6 + (across / 100) * 52;
  if (zone === "wing") y = across < 50 ? 8 : 56;
  if (zone === "box") y = 32 + (across - 50) * 0.2;
  return { x: clamp(x, 4, 96), y: clamp(y, 4, 60) };
}

/** Just past the goal line, between the posts. A ball here has gone in. */
export function goalMouth(attack: "home" | "away"): PitchPoint {
  return { x: attack === "home" ? 99.15 : 0.85, y: 32 };
}

/** How the outfield shifts while the ball is live. The desk omits this and stays put. */
export interface PitchPhase {
  zone: Zone;
  step: number;
  hasBall: boolean;
  loose?: boolean;
}

const ATTACK_PUSH: Record<Zone, number> = { own: 0, middle: 8, wing: 12, attack: 16, box: 20 };
const DEFEND_SHIFT: Record<Zone, number> = { own: 8, middle: 3, wing: -2, attack: -8, box: -12 };

export interface Placed {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
}

export function placeTeam(
  members: readonly Marker[],
  formation: FormationId,
  side: "home" | "away",
  plan: MatchPlan,
  ball: PitchPoint,
  holderId: string | null,
  hold = false,
  phase?: PitchPhase | null,
): Placed[] {
  const slots = formationSlots(formation);
  const press = plan.pressing === "high" ? 0.16 : plan.pressing === "low" ? 0.08 : 0.12;
  const width = plan.width === "wide" ? 1.16 : plan.width === "narrow" ? 0.78 : 1;
  const depthPush = (plan.line === "high" ? 4.5 : plan.line === "deep" ? -4.5 : 0) + mentalityPush(plan.mentality);
  const sign = side === "home" ? 1 : -1;
  const placed: Placed[] = [];
  for (const member of members) {
    if (member.out) continue;
    const slot = slots[member.slotIndex] ?? slots[0];
    let x = side === "home" ? 8 + slot.y * 0.76 : 92 - slot.y * 0.76;
    let y = 32 + (slot.x - 50) * 0.5 * width;
    if (slot.role === "GK") {
      x = side === "home" ? 5.5 : 94.5;
      const follow = phase ? 0.22 : 0.05;
      y = 32 + (ball.y - 32) * follow;
      if (phase) y += ((phase.step + member.slotIndex) % 5 - 2) * 0.7;
    } else if (phase) {
      const shift = phase.hasBall ? ATTACK_PUSH[phase.zone] : DEFEND_SHIFT[phase.zone];
      x += sign * depthPush * 0.55;
      x += sign * shift * 0.72;
      const wanderY = ((phase.step * 3 + member.slotIndex * 5) % 9) - 4;
      const wanderX = ((phase.step + member.slotIndex * 4) % 7) - 3;
      y += wanderY * 1.25;
      x += sign * wanderX * 1.05;
      const support = phase.loose ? 0.06 : phase.hasBall ? 0.18 : 0.1 + press;
      x += (ball.x - x) * support;
      y += (ball.y - y) * support * 0.5;
      if (!phase.loose && member.id === holderId) x += sign * 2.2;
    } else {
      x += sign * depthPush * 0.55;
      const pull = hold ? 0.05 : press;
      x += (ball.x - x) * pull;
      y += (ball.y - y) * pull * 0.55;
      if (member.id === holderId) x += sign * 1.1;
    }
    placed.push({ id: member.id, slotIndex: member.slotIndex, x: clamp(x, 3, 97), y: clamp(y, 3, 61) });
  }
  return placed;
}

/** Nudge markers apart so 22 shirts stay readable. The ball carrier stays pinned to the ball. */
export function spread(placed: Placed[], pinned: ReadonlySet<string> = new Set()): void {
  const minX = 5.6;
  const minY = 4.4;
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const nx = dx / minX;
        const ny = dy / minY;
        const dist = Math.hypot(nx, ny) || 0.001;
        if (dist >= 1) continue;
        const push = (1 - dist) / 2;
        const ux = (nx / dist) * minX * push;
        const uy = (ny / dist) * minY * push;
        if (!pinned.has(a.id)) {
          a.x -= ux;
          a.y -= uy;
        }
        if (!pinned.has(b.id)) {
          b.x += ux;
          b.y += uy;
        }
      }
    }
    for (const point of placed) {
      point.x = clamp(point.x, 3, 97);
      point.y = clamp(point.y, 3, 61);
    }
  }
}

function mentalityPush(mentality: MatchPlan["mentality"]): number {
  if (mentality === "very-attacking") return 4;
  if (mentality === "attacking") return 2;
  if (mentality === "defensive") return -2;
  if (mentality === "very-defensive") return -4;
  return 0;
}

export function statsOf(actions: readonly { teamId: string; kind: string; result: string; card: string; corner?: boolean }[], homeId: string) {
  const blank = () => ({ shots: 0, onTarget: 0, fouls: 0, corners: 0, yellows: 0, reds: 0, passes: 0, completed: 0, touches: 0 });
  const home = blank();
  const away = blank();
  for (const action of actions) {
    const side = action.teamId === homeId ? home : away;
    side.touches += 1;
    if (action.kind === "shot" || action.kind === "header") {
      side.shots += 1;
      if (action.result === "goal" || action.result === "saved") side.onTarget += 1;
    }
    if (action.kind === "foul") side.fouls += 1;
    if (action.corner) side.corners += 1;
    if (action.card === "yellow" || action.card === "second-yellow") side.yellows += 1;
    if (action.card === "red" || action.card === "second-yellow") side.reds += 1;
    if (action.kind === "pass" || action.kind === "long" || action.kind === "cross") {
      side.passes += 1;
      if (action.result === "kept") side.completed += 1;
    }
  }
  const total = home.touches + away.touches;
  return {
    home: { ...home, possession: total === 0 ? 50 : Math.round((home.touches / total) * 100) },
    away: { ...away, possession: total === 0 ? 50 : Math.round((away.touches / total) * 100) },
  };
}
