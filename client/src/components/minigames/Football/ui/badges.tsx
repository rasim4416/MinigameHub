import { NATIONALITIES } from "../engine/data/names";
import { POSITIONS } from "../engine/data/positions";
import type { Nationality, Position } from "../engine/types";

export function ratingTier(value: number): string {
  if (value >= 80) return "elite";
  if (value >= 70) return "great";
  if (value >= 60) return "good";
  if (value >= 50) return "fair";
  if (value >= 40) return "weak";
  return "poor";
}

export function Rating({ value, large = false }: { value: number; large?: boolean }) {
  return <span className={`fb-rating is-${ratingTier(value)}${large ? " fb-rating--large" : ""}`}>{value}</span>;
}

export function NationBadge({ code }: { code: Nationality }) {
  return (
    <span className={`fb-nation fb-nation--${code}`} title={NATIONALITIES[code].name}>
      {code === "EN" ? "ENG" : code}
    </span>
  );
}

export function PositionBadge({ position }: { position: Position }) {
  const info = POSITIONS[position];
  return (
    <span className={`fb-pos fb-pos--${info.line === "Orta saha" ? "mid" : info.line === "Forvet" ? "fwd" : info.line === "Defans" ? "def" : "gk"}`} title={info.name}>
      {info.short}
    </span>
  );
}
