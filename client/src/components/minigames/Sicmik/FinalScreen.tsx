import { Crown, RotateCcw } from "lucide-react";
import type { SicmikPlayerStats, SicmikPlayerView, SicmikRoomState } from "@shared/sicmik";
import { Avatar, rankPlayers } from "./ui";

interface FinalScreenProps {
  room: SicmikRoomState;
  onBackToLobby: () => void;
}

const AWARDS: Array<{
  stat: keyof SicmikPlayerStats;
  emoji: string;
  title: string;
  describe: (n: number) => string;
}> = [
  { stat: "fooledOthers", emoji: "🎭", title: "Baş Sıçırtıcı", describe: (n) => `${n} kez sıçırttı` },
  { stat: "gotFooled", emoji: "💩", title: "En Çok Sıçan", describe: (n) => `${n} kez sıçtı` },
  { stat: "correct", emoji: "🧠", title: "Bilgi Küpü", describe: (n) => `${n} doğru cevap` },
];

function awardWinners(players: SicmikPlayerView[], stat: keyof SicmikPlayerStats) {
  const best = Math.max(0, ...players.map((p) => p.stats[stat]));
  return best > 0 ? { best, winners: players.filter((p) => p.stats[stat] === best) } : null;
}

/** Podium columns left to right: 2nd, 1st, 3rd. */
const PODIUM_ORDER = [1, 0, 2];

export default function FinalScreen({ room, onBackToLobby }: FinalScreenProps) {
  const ranked = rankPlayers(room.players);
  const winners = ranked.filter((r) => r.rank === 1).map((r) => r.player);
  const forfeit = room.finishReason === "not_enough_players";
  const isHost = room.hostId === room.youId;
  const podium = PODIUM_ORDER.map((i) => ranked[i]).filter(Boolean);
  const awards = AWARDS.map((a) => ({ ...a, result: awardWinners(room.players, a.stat) })).filter(
    (a) => a.result,
  );

  return (
    <div className="sc-screen sc-final">
      {forfeit && (
        <p className="sc-banner" role="status">
          Diğer oyuncular ayrıldığı için oyun erken bitti.
        </p>
      )}

      <header className="sc-final__head">
        <span className="sc-label">{forfeit ? "Oyun erken bitti" : "Oyun bitti"}</span>
        <h2 className="sc-title">
          {forfeit
            ? "Hükmen galibiyet!"
            : winners.length > 1
              ? "Berabere!"
              : `${winners[0]?.name ?? ""} kazandı!`}
        </h2>
        {!forfeit && winners.length > 1 && (
          <p className="sc-tagline">{winners.map((w) => w.name).join(" & ")} zirveyi paylaştı.</p>
        )}
      </header>

      <div className={`sc-final__top${awards.length > 0 ? " has-awards" : ""}`}>
        <div className="sc-podium">
          {podium.map(({ player, rank }) => (
            <div key={player.id} className={`sc-podium__spot sc-podium__spot--${rank}`}>
              {rank === 1 && <Crown className="sc-podium__crown" size={24} aria-hidden />}
              <Avatar name={player.name} color={player.color} avatar={player.avatar} size={rank === 1 ? 60 : 46} />
              <span className="sc-podium__name">{player.name}</span>
              <span className="sc-podium__score">{player.score} puan</span>
              <span className="sc-podium__block">{rank}</span>
            </div>
          ))}
        </div>

        {awards.length > 0 && (
          <div className="sc-awards">
            {awards.map((a) => (
              <div key={a.stat} className="sc-card sc-award">
                <span className="sc-award__emoji" aria-hidden>
                  {a.emoji}
                </span>
                <span className="sc-award__body">
                  <span className="sc-label">{a.title}</span>
                  <strong>{a.result!.winners.map((w) => w.name).join(", ")}</strong>
                  <span className="sc-hint">{a.describe(a.result!.best)}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sc-card sc-final__table">
        <table className="sc-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Oyuncu</th>
              <th scope="col">Puan</th>
              <th scope="col">Doğru</th>
              <th scope="col">Sıçırttı</th>
              <th scope="col">Sıçtı</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map(({ player: p, rank }) => (
              <tr key={p.id} className={p.id === room.youId ? "is-me" : ""}>
                <td>{rank}</td>
                <td>
                  <span className="sc-table__who">
                    <Avatar name={p.name} color={p.color} avatar={p.avatar} size={26} dim={!p.connected} />
                    {p.name}
                  </span>
                </td>
                <td className="sc-table__score">{p.score}</td>
                <td>{p.stats.correct}</td>
                <td>{p.stats.fooledOthers}</td>
                <td>{p.stats.gotFooled}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sc-final__actions">
        {isHost ? (
          <button type="button" className="sc-btn sc-btn--primary sc-btn--big" onClick={onBackToLobby}>
            <RotateCcw size={17} /> Lobiye dön
          </button>
        ) : (
          <p className="sc-hint">Oda sahibinin yeni oyun için lobiye dönmesi bekleniyor…</p>
        )}
      </div>
    </div>
  );
}
