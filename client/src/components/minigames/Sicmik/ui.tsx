import { useEffect, useMemo, useState, type CSSProperties } from "react";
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

export interface Countdown {
  remainingMs: number;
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
