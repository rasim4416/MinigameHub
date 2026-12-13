import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { toast } from "sonner";
import type { SicmikPersonRef, SicmikPlayerView, SicmikRoomState } from "@shared/sicmik";

export const PLAYER_COLORS = ["#f472b6", "#60a5fa", "#34d399", "#fbbf24", "#fb7185", "#a78bfa"];

export const playerColor = (index: number) => PLAYER_COLORS[index % PLAYER_COLORS.length];

export const optionLetter = (index: number) => String.fromCharCode(65 + index);

function initialOf(name: string) {
  return (Array.from(name.trim())[0] ?? "?").toLocaleUpperCase("tr-TR");
}

export function Avatar({
  name,
  color,
  avatar,
  size = 36,
  dim = false,
}: {
  name: string;
  color: number;
  avatar?: string;
  size?: number;
  dim?: boolean;
}) {
  return (
    <span
      className={`sc-avatar${avatar ? " is-emoji" : ""}${dim ? " is-dim" : ""}`}
      style={{ "--c": playerColor(color), "--s": `${size}px` } as CSSProperties}
      aria-hidden
    >
      {avatar ?? initialOf(name)}
    </span>
  );
}

export function Person({ person }: { person: SicmikPersonRef }) {
  return (
    <span className="sc-person" style={{ "--c": playerColor(person.color) } as CSSProperties}>
      <span className="sc-person__face" aria-hidden>
        {person.avatar}
      </span>
      {person.name}
    </span>
  );
}

export function People({ people }: { people: SicmikPersonRef[] }) {
  return (
    <span className="sc-people">
      {people.map((p) => (
        <Person key={p.id} person={p} />
      ))}
    </span>
  );
}

export function usePrefersReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** Rolls a number up to its new value; drops (a new game) jump straight there. */
export function useCountUp(
  value: number,
  { from = value, durationMs = 700, delayMs = 0 }: { from?: number; durationMs?: number; delayMs?: number } = {},
): number {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(reduced ? value : from);
  const shownRef = useRef(shown);

  useEffect(() => {
    const start = shownRef.current;
    if (reduced || value <= start) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const begin = performance.now() + delayMs;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begin) / durationMs));
      const next = Math.round(start + (value - start) * (1 - (1 - t) ** 3));
      shownRef.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs, delayMs, reduced]);

  return shown;
}

/**
 * Slides the children of `list` (each tagged with data-flip) from where they
 * were to where they are whenever `order` changes. The list must be the
 * children's offsetParent.
 */
export function useFlip(list: RefObject<HTMLElement>, order: string) {
  const last = useRef<{ order: string; at: Map<string, { x: number; y: number }> } | null>(null);
  const reduced = usePrefersReducedMotion();

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const prev = last.current;
    const reordered = prev !== null && prev.order !== order && !reduced;
    const at = new Map<string, { x: number; y: number }>();
    for (const node of Array.from(el.children) as HTMLElement[]) {
      const key = node.dataset.flip;
      if (!key) continue;
      const now = { x: node.offsetLeft, y: node.offsetTop };
      at.set(key, now);
      const was = reordered ? prev?.at.get(key) : undefined;
      if (!was || typeof node.animate !== "function") continue;
      const dx = was.x - now.x;
      const dy = was.y - now.y;
      if (dx === 0 && dy === 0) continue;
      const slide = node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], {
        duration: 650,
        easing: "cubic-bezier(0.4, 0, 0.2, 1)",
      });
      // A row that climbs passes over the rows it overtakes.
      if (dy > 0 || (dy === 0 && dx > 0)) {
        node.style.zIndex = "1";
        slide.onfinish = slide.oncancel = () => {
          node.style.zIndex = "";
        };
      }
    }
    last.current = { order, at };
  });
}

export interface Countdown {
  remainingMs: number;
  /** Time since the phase started. */
  elapsedMs: number;
  seconds: number;
  fraction: number;
}

/** Re-syncs to the server's remaining time on every state update, so clock skew doesn't matter. */
export function useCountdown(timer: SicmikRoomState["timer"]): Countdown | null {
  const deadline = useMemo(() => (timer ? performance.now() + timer.remainingMs : null), [timer]);
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (deadline === null) return;
    setNow(performance.now());
    const id = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(id);
  }, [deadline]);

  if (!timer || deadline === null) return null;
  const remainingMs = Math.max(0, deadline - now);
  return {
    remainingMs,
    elapsedMs: Math.max(0, timer.totalMs - remainingMs),
    seconds: Math.ceil(remainingMs / 1000),
    fraction: timer.totalMs > 0 ? remainingMs / timer.totalMs : 0,
  };
}

export function TimerBar({ countdown }: { countdown: Countdown | null }) {
  if (!countdown) return null;
  return (
    <div className={`sc-timer${countdown.seconds <= 5 ? " is-urgent" : ""}`} role="timer">
      <span className="sc-timer__num">{countdown.seconds}</span>
      <span className="sc-timer__track" aria-hidden>
        <span className="sc-timer__fill" style={{ transform: `scaleX(${countdown.fraction})` }} />
      </span>
    </div>
  );
}

/** Competition ranking: equal scores share a place (1, 1, 3). */
export function rankPlayers(players: SicmikPlayerView[]) {
  const sorted = [...players].sort(
    (a, b) => b.score - a.score || a.name.localeCompare(b.name, "tr"),
  );
  let rank = 0;
  return sorted.map((player, i) => {
    if (i === 0 || player.score !== sorted[i - 1].score) rank = i + 1;
    return { player, rank };
  });
}

export async function copyText(text: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
    return;
  } catch {
    // Clipboard API needs a secure context; fall back to a hidden textarea.
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (ok) toast.success(successMessage);
  else toast.error(`Kopyalanamadı: ${text}`);
}
