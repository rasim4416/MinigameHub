import type { FormationId, Position } from "../types";

export interface Slot {
  role: Position;
  /** 0–100, left to right as the team looks at the opponent's goal. */
  x: number;
  /** 0–100, own goal to the opponent's goal. */
  y: number;
}

function row(roles: readonly Position[], depth: number): Slot[] {
  const count = roles.length;
  return roles.map((role, index) => ({ role, x: ((index + 1) / (count + 1)) * 100, y: depth }));
}

function shape(lines: readonly (readonly [readonly Position[], number])[]): Slot[] {
  return [{ role: "GK", x: 50, y: 8 }, ...lines.flatMap(([roles, depth]) => row(roles, depth))];
}

const SHAPES: Record<FormationId, Slot[]> = {
  "4-4-2": shape([
    [["LB", "CB", "CB", "RB"], 24],
    [["LW", "CM", "CM", "RW"], 48],
    [["ST", "ST"], 76],
  ]),
  "4-3-3": shape([
    [["LB", "CB", "CB", "RB"], 24],
    [["CM", "DM", "CM"], 48],
    [["LW", "ST", "RW"], 76],
  ]),
  "4-2-3-1": shape([
    [["LB", "CB", "CB", "RB"], 22],
    [["DM", "DM"], 40],
    [["LW", "AM", "RW"], 60],
    [["ST"], 80],
  ]),
  "4-1-4-1": shape([
    [["LB", "CB", "CB", "RB"], 22],
    [["DM"], 38],
    [["LW", "CM", "CM", "RW"], 58],
    [["ST"], 80],
  ]),
  "4-5-1": shape([
    [["LB", "CB", "CB", "RB"], 24],
    [["LW", "CM", "DM", "CM", "RW"], 50],
    [["ST"], 78],
  ]),
  "4-4-1-1": shape([
    [["LB", "CB", "CB", "RB"], 22],
    [["LW", "CM", "CM", "RW"], 46],
    [["AM"], 64],
    [["ST"], 80],
  ]),
  "4-2-2-2": shape([
    [["LB", "CB", "CB", "RB"], 22],
    [["DM", "DM"], 40],
    [["LW", "RW"], 58],
    [["ST", "ST"], 78],
  ]),
  "4-1-2-1-2": shape([
    [["LB", "CB", "CB", "RB"], 22],
    [["DM"], 36],
    [["CM", "CM"], 50],
    [["AM"], 64],
    [["ST", "ST"], 80],
  ]),
  "4-3-1-2": shape([
    [["LB", "CB", "CB", "RB"], 22],
    [["CM", "DM", "CM"], 44],
    [["AM"], 62],
    [["ST", "ST"], 80],
  ]),
  "3-5-2": shape([
    [["CB", "CB", "CB"], 24],
    [["LB", "CM", "DM", "CM", "RB"], 48],
    [["ST", "ST"], 76],
  ]),
  "3-4-3": shape([
    [["CB", "CB", "CB"], 24],
    [["LB", "CM", "CM", "RB"], 48],
    [["LW", "ST", "RW"], 76],
  ]),
  "3-4-1-2": shape([
    [["CB", "CB", "CB"], 22],
    [["LB", "CM", "CM", "RB"], 44],
    [["AM"], 62],
    [["ST", "ST"], 80],
  ]),
  "5-3-2": shape([
    [["LB", "CB", "CB", "CB", "RB"], 24],
    [["CM", "DM", "CM"], 48],
    [["ST", "ST"], 76],
  ]),
  "5-4-1": shape([
    [["LB", "CB", "CB", "CB", "RB"], 24],
    [["LW", "CM", "CM", "RW"], 50],
    [["ST"], 78],
  ]),
  "5-2-3": shape([
    [["LB", "CB", "CB", "CB", "RB"], 24],
    [["CM", "CM"], 46],
    [["LW", "ST", "RW"], 74],
  ]),
};

export const FORMATION_IDS = Object.keys(SHAPES) as FormationId[];

export function formationSlots(id: FormationId): readonly Slot[] {
  return SHAPES[id];
}
