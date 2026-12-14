import type { Position } from "../types";

export const POSITIONS: Record<Position, { short: string; name: string; line: "Kaleci" | "Defans" | "Orta saha" | "Forvet" }> = {
  GK: { short: "KL", name: "Kaleci", line: "Kaleci" },
  CB: { short: "STP", name: "Stoper", line: "Defans" },
  LB: { short: "SLB", name: "Sol bek", line: "Defans" },
  RB: { short: "SĞB", name: "Sağ bek", line: "Defans" },
  DM: { short: "DOS", name: "Defansif orta saha", line: "Orta saha" },
  CM: { short: "MOS", name: "Merkez orta saha", line: "Orta saha" },
  AM: { short: "OOS", name: "Ofansif orta saha", line: "Orta saha" },
  LW: { short: "SLK", name: "Sol kanat", line: "Forvet" },
  RW: { short: "SĞK", name: "Sağ kanat", line: "Forvet" },
  ST: { short: "SNT", name: "Santrfor", line: "Forvet" },
};

export const POSITION_ORDER: readonly Position[] = ["GK", "CB", "LB", "RB", "DM", "CM", "AM", "LW", "RW", "ST"];

/** Positions of a freshly generated 22-man squad. */
export const SQUAD_TEMPLATE: readonly Position[] = [
  "GK", "GK",
  "CB", "CB", "CB", "CB", "LB", "LB", "RB", "RB",
  "DM", "DM", "CM", "CM", "CM", "AM",
  "LW", "LW", "RW", "RW", "ST", "ST",
];
