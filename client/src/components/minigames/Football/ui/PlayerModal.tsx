import { useEffect } from "react";
import { X } from "lucide-react";
import { NATIONALITIES } from "../engine/data/names";
import { POSITIONS } from "../engine/data/positions";
import { ageIn, fullName } from "../engine/players";
import { STAT_CATEGORIES, categoryAverage, overall } from "../engine/stats";
import type { Player } from "../engine/types";
import { NationBadge, PositionBadge, Rating, ratingTier } from "./badges";
import Overlay from "./Overlay";

interface PlayerModalProps {
  player: Player;
  season: number;
  clubName: string;
  onClose: () => void;
}

export default function PlayerModal({ player, season, clubName, onClose }: PlayerModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isKeeper = player.position === "GK";
  const categories = isKeeper
    ? [...STAT_CATEGORIES.filter((c) => c.id === "goalkeeping"), ...STAT_CATEGORIES.filter((c) => c.id !== "goalkeeping")]
    : STAT_CATEGORIES;

  return (
    <Overlay labelledBy="fb-player-name" onBackdropClick={onClose}>
      <div className="fb-modal fb-player" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="fb-icon-btn fb-player__close" onClick={onClose} aria-label="Kapat">
          <X size={16} />
        </button>
        <header className="fb-player__head">
          <Rating value={overall(player)} large />
          <div className="fb-player__id">
            <h3 id="fb-player-name">{fullName(player)}</h3>
            <p className="fb-player__meta">
              <PositionBadge position={player.position} /> {POSITIONS[player.position].name}
              <span aria-hidden>·</span>
              <NationBadge code={player.nationality} /> {NATIONALITIES[player.nationality].adjective}
              <span aria-hidden>·</span>
              {ageIn(player, season)} yaş
            </p>
            <p className="fb-muted">{clubName}</p>
          </div>
          <div className="fb-player__potential">
            <span>Potansiyel</span>
            <Rating value={player.potential} />
          </div>
        </header>

        <div className="fb-player__groups">
          {categories.map((category) => {
            const avg = categoryAverage(player.attributes, category.id);
            const muted = isKeeper ? category.id === "technical" || category.id === "defending" : category.id === "goalkeeping";
            return (
              <section key={category.id} className={`fb-stat-group${muted ? " is-muted" : ""}`}>
                <h4>
                  {category.label}
                  <Rating value={avg} />
                </h4>
                <ul>
                  {category.stats.map((stat) => {
                    const value = player.attributes[stat.id];
                    return (
                      <li key={stat.id}>
                        <span className="fb-stat-group__label">{stat.label}</span>
                        <span className="fb-bar" aria-hidden>
                          <span className={`fb-bar__fill is-${ratingTier(value)}`} style={{ width: `${value}%` }} />
                        </span>
                        <span className="fb-stat-group__value">{value}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        <p className="fb-dim fb-player__foot">
          Genel güç, {isKeeper ? "kalecilik, fiziksel ve mental" : "teknik, savunma, fiziksel ve mental"} alt statların
          ortalamasıdır.
        </p>
      </div>
    </Overlay>
  );
}
