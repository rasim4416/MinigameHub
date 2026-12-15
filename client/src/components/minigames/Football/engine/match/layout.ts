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

export function goalMouth(attack: "home" | "away"): PitchPoint {
  return { x: attack === "home" ? 98 : 2, y: 32 };
}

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
): Placed[] {
  const slots = formationSlots(formation);
  const press = plan.pressing === "high" ? 0.2 : plan.pressing === "low" ? 0.05 : 0.11;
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
      x = side === "home" ? 6 : 94;
      y = 32 + (hold ? 0 : (ball.y - 32) * 0.08);
    } else {
      x += sign * depthPush * 0.55;
      if (!hold) {
        x += (ball.x - x) * press;
        y += (ball.y - y) * press * 0.7;
      }
    }
    if (!hold && member.id === holderId) {
      x = ball.x - sign * 1.7;
      y = ball.y;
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
