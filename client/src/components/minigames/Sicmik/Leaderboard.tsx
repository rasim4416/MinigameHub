import { useRef } from "react";
import { Crown, Trophy } from "lucide-react";
import type { SicmikPhase, SicmikPlayerView, SicmikRoomState } from "@shared/sicmik";
import { Avatar, rankPlayers, useCountUp, useFlip } from "./ui";

function statusOf(phase: SicmikPhase, p: SicmikPlayerView): { text: string; tone: string } | null {
  if (!p.connected) return { text: "Bağlantı koptu", tone: "off" };
  if (phase === "writing") return p.submitted ? { text: "Yazdı", tone: "done" } : { text: "Yazıyor…", tone: "wait" };
  if (phase === "voting") return p.voted ? { text: "Seçti", tone: "done" } : { text: "Seçiyor…", tone: "wait" };
  return null;
}

function Score({ value }: { value: number }) {
  return <span className="sc-board__score">{useCountUp(value)}</span>;
}

/**
 * During the reveal, `credited` holds the points the show has handed out so
 * far, so scores and places move with the show rather than all at once.
 */
export default function Leaderboard({
  room,
  credited,
}: {
  room: SicmikRoomState;
  credited: Record<string, number> | null;
}) {
  const deltas = room.phase === "reveal" ? room.round?.deltas ?? {} : null;
  const shown = (p: SicmikPlayerView) =>
    deltas && credited ? p.score - (deltas[p.id] ?? 0) + (credited[p.id] ?? 0) : p.score;
  const ranked = rankPlayers(room.players.map((p) => ({ ...p, score: shown(p) })));
  const listRef = useRef<HTMLOListElement>(null);
  useFlip(listRef, ranked.map((r) => r.player.id).join(","));

  return (
    <aside className="sc-board" aria-label="Canlı skor">
      <div className="sc-board__head">
        <Trophy size={14} aria-hidden /> Canlı skor
      </div>
      <ol ref={listRef} className="sc-board__list">
        {ranked.map(({ player: p, rank }) => {
          const status = statusOf(room.phase, p);
          const gained = deltas ? credited?.[p.id] ?? 0 : 0;
          return (
            <li
              key={p.id}
              data-flip={p.id}
              className={`sc-board__row${p.id === room.youId ? " is-me" : ""}${p.connected ? "" : " is-offline"}`}
            >
              <span className={`sc-board__rank sc-rank-${rank}`}>{rank}</span>
              <Avatar name={p.name} color={p.color} avatar={p.avatar} size={30} dim={!p.connected} />
              <span className="sc-board__who">
                <span className="sc-board__name">
                  <span className="sc-board__name-text">{p.name}</span>
                  {p.isHost && <Crown size={11} aria-label="Oda sahibi" />}
                </span>
                {status && <span className={`sc-board__status is-${status.tone}`}>{status.text}</span>}
              </span>
              {gained > 0 && (
                <span key={gained} className="sc-board__delta">
                  +{gained}
                </span>
              )}
              <Score value={p.score} />
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
