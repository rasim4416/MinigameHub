import { useState, type CSSProperties } from "react";
import { CalendarDays, Landmark, MapPin, Trophy, Wallet } from "lucide-react";
import { findCity, findCountry } from "../engine/data/countries";
import { DIFFICULTIES, seasonLabel } from "../engine/newCareer";
import type { CareerSave } from "../engine/types";
import { divisionOf, squadOf, teamStrength, userClubOf } from "../engine/world";
import { Rating } from "./badges";
import Crest from "./Crest";
import { formatMoney } from "./format";
import LeagueView from "./LeagueView";
import SquadView from "./SquadView";

type Section = "overview" | "squad" | "league";

const SECTIONS: readonly { id: Section | null; label: string }[] = [
  { id: "overview", label: "Genel Bakış" },
  { id: "squad", label: "Kadro" },
  { id: "league", label: "Lig" },
  { id: null, label: "Fikstür" },
  { id: null, label: "Taktik" },
  { id: null, label: "Transfer" },
  { id: null, label: "Tesisler" },
  { id: null, label: "Finans" },
];

export default function CareerDashboard({ career }: { career: CareerSave }) {
  const [section, setSection] = useState<Section>("overview");
  const { world } = career;
  const club = userClubOf(career).identity;
  const country = findCountry(club.countryId);
  const city = findCity(club.countryId, club.cityId);
  const division = divisionOf(world, career.userClubId);
  const season = career.date.season;

  return (
    <div className="fb-screen fb-dashboard">
      <section
        className="fb-club-banner"
        style={{ "--fb-club-a": club.colors.primary, "--fb-club-b": club.colors.secondary } as CSSProperties}
      >
        <Crest colors={club.colors} pattern={club.pattern} shortName={club.shortName} size={76} />
        <div className="fb-club-banner__info">
          <h2>{club.name}</h2>
          <p>
            <span>
              <MapPin size={13} /> {city?.name ?? "?"}, {country?.name ?? "?"}
            </span>
            <span>
              <Landmark size={13} /> Kuruluş {club.founded}
            </span>
            <span>
              <Trophy size={13} /> {division?.name ?? "?"}
            </span>
          </p>
        </div>
        <dl className="fb-club-banner__stats">
          <div>
            <dt>
              <CalendarDays size={13} /> Sezon
            </dt>
            <dd>{seasonLabel(season)}</dd>
          </div>
          <div>
            <dt>
              <Wallet size={13} /> Kasa
            </dt>
            <dd>{formatMoney(career.finances.balance)}</dd>
          </div>
        </dl>
      </section>

      <nav className="fb-tabs" aria-label="Kulüp menüsü">
        {SECTIONS.map((s) => (
          <button
            key={s.label}
            type="button"
            className={`fb-tab${s.id === section ? " is-on" : ""}`}
            aria-current={s.id === section ? "page" : undefined}
            disabled={s.id === null}
            title={s.id === null ? "Yakında" : undefined}
            onClick={() => s.id && setSection(s.id)}
          >
            {s.label}
            {s.id === null && <span className="fb-tab__soon">Yakında</span>}
          </button>
        ))}
      </nav>

      {section === "overview" && <Overview career={career} />}
      {section === "squad" && <SquadView world={world} clubId={career.userClubId} season={season} />}
      {section === "league" && <LeagueView world={world} userClubId={career.userClubId} season={season} />}
    </div>
  );
}

function Overview({ career }: { career: CareerSave }) {
  const { world } = career;
  const country = findCountry(world.countryId);
  const ladder = [...(country?.pyramid.map((t) => t.name) ?? [])].reverse().concat("Şampiyonlar Ligi");
  const tier = divisionOf(world, career.userClubId)?.tier ?? country?.pyramid.length ?? 1;
  const currentRung = (country?.pyramid.length ?? 1) - tier;
  const strength = teamStrength(squadOf(world, career.userClubId));

  return (
    <div className="fb-overview">
      <section className="fb-card fb-ladder" aria-labelledby="fb-ladder-title">
        <h3 id="fb-ladder-title">Zirveye giden yol</h3>
        <p className="fb-muted">Her sezon bir üst lige çıkmak için mücadele et. Son durak: Şampiyonlar Ligi.</p>
        <ol className="fb-ladder__rungs">
          {ladder
            .map((name, i) => ({ name, i }))
            .reverse()
            .map(({ name, i }) => (
              <li
                key={name}
                className={`fb-rung${i === currentRung ? " is-current" : ""}${i === ladder.length - 1 ? " is-goal" : ""}`}
              >
                <span className="fb-rung__dot" aria-hidden />
                <span className="fb-rung__name">{name}</span>
                {i === currentRung && <span className="fb-rung__tag">Buradasın</span>}
                {i === ladder.length - 1 && <span className="fb-rung__tag fb-rung__tag--goal">Hedef</span>}
              </li>
            ))}
        </ol>
      </section>

      <section className="fb-card fb-desk" aria-labelledby="fb-desk-title">
        <h3 id="fb-desk-title">Başkanlık masası</h3>
        <dl className="fb-facts">
          <div>
            <dt>Başkan & Teknik direktör</dt>
            <dd>{career.manager.name}</dd>
          </div>
          <div>
            <dt>Zorluk</dt>
            <dd>{DIFFICULTIES[career.difficulty].label}</dd>
          </div>
          <div>
            <dt>Takım gücü</dt>
            <dd>
              <Rating value={strength} />
            </dd>
          </div>
          <div>
            <dt>Kasa</dt>
            <dd>{formatMoney(career.finances.balance)}</dd>
          </div>
          <div>
            <dt>Ülkedeki kulüpler</dt>
            <dd>{Object.keys(world.clubs).length}</dd>
          </div>
          <div>
            <dt>Oyuncu havuzu</dt>
            <dd>{Object.keys(world.players).length.toLocaleString("tr-TR")}</dd>
          </div>
          <div>
            <dt>Dünya tohumu</dt>
            <dd className="fb-mono">{career.seed}</dd>
          </div>
        </dl>
        <p className="fb-note">Kadro ve rakipler hazır. Fikstür ve maçlar bir sonraki güncellemede geliyor.</p>
      </section>
    </div>
  );
}
