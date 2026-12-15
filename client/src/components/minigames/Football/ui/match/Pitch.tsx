import type { ReactNode } from "react";

/** Horizontal pitch. Token x is a percent of the width; y is 0–64 in the same space as the lines. */
export function pitchTop(y: number): string {
  return `${(y / 64) * 100}%`;
}

export default function Pitch({
  children,
  ball,
  arrow,
  flash,
}: {
  children?: ReactNode;
  ball?: { x: number; y: number } | null;
  arrow?: { x1: number; y1: number; x2: number; y2: number; shot: boolean } | null;
  flash?: string | null;
}) {
  return (
    <div className={`fb-pitch${flash ? ` is-${flash}` : ""}`}>
      <svg viewBox="0 0 100 64" aria-hidden="true">
        <defs>
          <pattern id="fb-mow" width="7" height="64" patternUnits="userSpaceOnUse">
            <rect width="7" height="64" fill="#1c7a44" />
            <rect width="3.5" height="64" fill="#176b3b" />
          </pattern>
        </defs>
        <rect width="100" height="64" fill="url(#fb-mow)" />
        <defs>
          <marker id="fb-arrow-head" markerWidth="5" markerHeight="5" refX="2.2" refY="2.5" orient="auto">
            <path d="M0 0 L5 2.5 L0 5 Z" fill="#f8fafc" />
          </marker>
        </defs>
        <g fill="none" stroke="#e7f6ea" strokeWidth="0.35">
          <rect x="2" y="2" width="96" height="60" />
          <line x1="50" y1="2" x2="50" y2="62" />
          <circle cx="50" cy="32" r="8" />
          <circle cx="50" cy="32" r="0.6" fill="#e7f6ea" stroke="none" />
          <rect x="2" y="18" width="14" height="28" />
          <rect x="84" y="18" width="14" height="28" />
          <rect x="2" y="24" width="6" height="16" />
          <rect x="92" y="24" width="6" height="16" />
          <circle cx="12" cy="32" r="0.55" fill="#e7f6ea" stroke="none" />
          <circle cx="88" cy="32" r="0.55" fill="#e7f6ea" stroke="none" />
          <path d="M16 26 a6 6 0 0 1 0 12" />
          <path d="M84 26 a6 6 0 0 0 0 12" />
        </g>
        <g stroke="#d7efe0" strokeWidth="0.7">
          <path d="M0.6 24 v16" />
          <path d="M99.4 24 v16" />
          <path d="M0.6 24 h-1.4 v16 h1.4" fill="none" />
          <path d="M99.4 24 h1.4 v16 h-1.4" fill="none" />
        </g>
        {arrow && (
          <line
            className={`fb-arrow${arrow.shot ? " is-shot" : ""}`}
            x1={arrow.x1}
            y1={arrow.y1}
            x2={arrow.x2}
            y2={arrow.y2}
            markerEnd="url(#fb-arrow-head)"
          />
        )}
      </svg>
      {children}
      {ball && <span className="fb-ball" style={{ left: `${ball.x}%`, top: pitchTop(ball.y) }} />}
      {flash === "goal" && <strong className="fb-flash">GOL</strong>}
      {flash === "red" && <strong className="fb-flash is-card">KIRMIZI</strong>}
      {flash === "penalty" && <strong className="fb-flash is-pen">PENALTI</strong>}
      {flash === "injury" && <strong className="fb-flash is-hurt">SAKATLIK</strong>}
      {flash === "corner" && <strong className="fb-flash is-corner">KORNER</strong>}
      {flash === "yellow" && <strong className="fb-flash is-yellow">SARI</strong>}
    </div>
  );
}

export function ink(hex: string): string {
  const value = hex.replace("#", "");
  if (value.length < 6) return "#10221c";
  const n = Number.parseInt(value.slice(0, 6), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.64 ? "#10221c" : "#fff";
}
