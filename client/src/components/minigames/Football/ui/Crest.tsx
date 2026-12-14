import { useId } from "react";
import type { ClubColors, CrestPattern } from "../engine/types";

const SHIELD = "M50 4 L92 16 V58 C92 86 72 104 50 116 C28 104 8 86 8 58 V16 Z";

function PatternLayer({ pattern, color }: { pattern: CrestPattern; color: string }) {
  switch (pattern) {
    case "stripes":
      return (
        <>
          {[20, 44, 68].map((x) => (
            <rect key={x} x={x} y={0} width={12} height={120} fill={color} />
          ))}
        </>
      );
    case "halves":
      return <rect x={50} y={0} width={50} height={120} fill={color} />;
    case "sash":
      return <polygon points="0,30 30,0 100,80 100,110" fill={color} />;
    case "hoops":
      return (
        <>
          {[22, 50, 78].map((y) => (
            <rect key={y} x={0} y={y} width={100} height={14} fill={color} />
          ))}
        </>
      );
    case "chevron":
      return <polygon points="0,42 50,72 100,42 100,62 50,92 0,62" fill={color} />;
    case "solid":
      return null;
  }
}

/** Perceived brightness, used to keep the short name readable on any colour. */
function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

interface CrestProps {
  colors: ClubColors;
  pattern: CrestPattern;
  shortName: string;
  size?: number;
  className?: string;
}

export default function Crest({ colors, pattern, shortName, size = 64, className }: CrestProps) {
  const clipId = `fb-crest-${useId().replace(/:/g, "")}`;
  const bandLight = isLight(colors.primary) && isLight(colors.secondary);
  return (
    <svg
      viewBox="0 0 100 120"
      width={size}
      height={size * 1.2}
      className={className}
      role="img"
      aria-label={`${shortName} arması`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={SHIELD} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x={0} y={0} width={100} height={120} fill={colors.primary} />
        <PatternLayer pattern={pattern} color={colors.secondary} />
        <rect x={0} y={46} width={100} height={26} fill={bandLight ? "rgba(15,23,42,0.82)" : "rgba(2,6,23,0.55)"} />
        <path d="M8 16 L50 4 L92 16 V30 H8 Z" fill="rgba(255,255,255,0.14)" />
      </g>
      <path d={SHIELD} fill="none" stroke="rgba(2,6,23,0.65)" strokeWidth={6} />
      <path d={SHIELD} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth={2.5} />
      <text
        x={50}
        y={64}
        textAnchor="middle"
        fill="#fff"
        fontSize={shortName.length > 3 ? 17 : 20}
        fontWeight={900}
        letterSpacing={1.5}
        fontFamily="Inter, system-ui, sans-serif"
      >
        {shortName || "?"}
      </text>
    </svg>
  );
}
