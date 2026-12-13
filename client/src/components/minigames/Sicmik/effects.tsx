import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import ReactConfetti from "react-confetti";

const CONFETTI_COLORS = ["#f472b6", "#a855f7", "#facc15", "#4ade80", "#60a5fa", "#fb923c", "#ffffff"];

function useViewport() {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}

/**
 * One-shot confetti over the whole screen. With `from` it bursts out of that
 * box (viewport coordinates); without it, it rains down from the top edge.
 */
export function ConfettiBurst({
  from,
  pieces = 160,
  onDone,
}: {
  from?: DOMRect | null;
  pieces?: number;
  onDone?: () => void;
}) {
  const { width, height } = useViewport();
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const motion = useMemo(() => {
    if (!from) {
      return {
        gravity: 0.15,
        confettiSource: { x: 0, y: -20, w: width, h: 0 },
        initialVelocityY: { min: -3, max: 3 },
        tweenDuration: 2200,
      };
    }
    const y = from.top + from.height / 2;
    const gravity = 0.35;
    // Pieces more than 100px above the viewport are dropped, so cards near the top burst lower.
    const lift = Math.min(18, Math.sqrt(2 * gravity * Math.max(40, y + 60)));
    return {
      gravity,
      confettiSource: { x: from.left + from.width * 0.2, y, w: from.width * 0.6, h: 0 },
      initialVelocityX: { min: -9, max: 9 },
      initialVelocityY: { min: -lift, max: -lift * 0.35 },
      tweenDuration: 200,
    };
  }, [from, width]);

  return createPortal(
    <ReactConfetti
      width={width}
      height={height}
      numberOfPieces={pieces}
      recycle={false}
      colors={CONFETTI_COLORS}
      {...motion}
      onConfettiComplete={() => doneRef.current?.()}
      style={{ position: "fixed", inset: 0, zIndex: 60, pointerEvents: "none" }}
    />,
    document.body,
  );
}

/** The opposite of confetti: for the moment you find out you fell for a fake. */
export function PoopRain({ drops = 28, onDone }: { drops?: number; onDone?: () => void }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const rain = useMemo(
    () =>
      Array.from({ length: drops }, (_, i) => ({
        id: i,
        left: Math.random() * 96,
        delay: Math.random() * 900,
        duration: 1500 + Math.random() * 1100,
        size: 22 + Math.random() * 26,
        spin: (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 300),
        drift: (Math.random() - 0.5) * 140,
      })),
    [drops],
  );

  useEffect(() => {
    const longest = Math.max(...rain.map((d) => d.delay + d.duration));
    const timer = window.setTimeout(() => doneRef.current?.(), longest + 100);
    return () => window.clearTimeout(timer);
  }, [rain]);

  return createPortal(
    <div className="sc-rain" aria-hidden>
      {rain.map((d) => (
        <span
          key={d.id}
          className="sc-rain__drop"
          style={
            {
              left: `${d.left}%`,
              fontSize: `${d.size}px`,
              animationDelay: `${d.delay}ms`,
              animationDuration: `${d.duration}ms`,
              "--spin": `${d.spin}deg`,
              "--drift": `${d.drift}px`,
            } as CSSProperties
          }
        >
          💩
        </span>
      ))}
    </div>,
    document.body,
  );
}
