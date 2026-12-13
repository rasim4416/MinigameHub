import { Crown, Trophy } from "lucide-react";
import type { SicmikPhase, SicmikPlayerView, SicmikRoomState } from "@shared/sicmik";
import { Avatar, rankPlayers } from "./ui";

function statusOf(phase: SicmikPhase, p: SicmikPlayerView): { text: string; tone: string } | null {
  if (!p.connected) return { text: "Bağlantı koptu", tone: "off" };
  if (phase === "writing") return p.submitted ? { text: "Yazdı", tone: "done" } : { text: "Yazıyor…", tone: "wait" };
  if (phase === "voting") return p.voted ? { text: "Seçti", tone: "done" } : { text: "Seçiyor…", tone: "wait" };
  return null;
}

export default function Leaderboard({ room }: { room: SicmikRoomState }) {
  const deltas = room.phase === "reveal" ? room.round?.deltas ?? {} : null;

  return (
    <aside className="sc-board" aria-label="Canlı skor">
      <div className="sc-board__head">
        <Trophy size={14} aria-hidden /> Canlı skor
      </div>
      <ol className="sc-board__list">
        {rankPlayers(room.players).map(({ player: p, rank }) => {
          const status = statusOf(room.phase, p);
          const delta = deltas?.[p.id] ?? 0;
          return (
            <li
              key={p.id}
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
              {delta > 0 && <span className="sc-board__delta">+{delta}</span>}
              <span className="sc-board__score">{p.score}</span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
