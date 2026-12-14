import type { CSSProperties } from "react";
import { CalendarDays, Landmark, MapPin, Trophy, Wallet } from "lucide-react";
import { findCity, findCountry } from "../engine/data/countries";
import { DIFFICULTIES, seasonLabel } from "../engine/newCareer";
import type { CareerSave } from "../engine/types";
import Crest from "./Crest";
import { formatMoney } from "./format";

const SECTIONS = ["Genel Bakış", "Kadro", "Fikstür", "Puan Durumu", "Taktik", "Transfer", "Tesisler", "Finans"] as const;

export default function CareerDashboard({ career }: { career: CareerSave }) {
  const { club } = career;
  const country = findCountry(club.countryId);
  const city = findCity(club.countryId, club.cityId);
  const domestic = country ? [...country.leagueNames].reverse() : [];
  const ladder = [...domestic, "Şampiyonlar Ligi"];
  const currentRung = 0;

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
              <Trophy size={13} /> {ladder[currentRung]}
            </span>
          </p>
        </div>
        <dl className="fb-club-banner__stats">
          <div>
            <dt>
              <CalendarDays size={13} /> Sezon
            </dt>
            <dd>{seasonLabel(career.date.season)}</dd>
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
        {SECTIONS.map((s, i) => (
          <button
            key={s}
            type="button"
            className={`fb-tab${i === 0 ? " is-on" : ""}`}
            aria-current={i === 0 ? "page" : undefined}
            disabled={i !== 0}
            title={i === 0 ? undefined : "Yakında"}
          >
            {s}
            {i !== 0 && <span className="fb-tab__soon">Yakında</span>}
          </button>
        ))}
      </nav>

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
              <dt>Kasa</dt>
              <dd>{formatMoney(career.finances.balance)}</dd>
            </div>
            <div>
              <dt>Dünya tohumu</dt>
              <dd className="fb-mono">{career.seed}</dd>
            </div>
          </dl>
          <p className="fb-note">
            Kulübün kuruldu. Oyuncu havuzu, rakip kulüpler ve lig fikstürü bir sonraki güncellemede bu tohumdan
            üretilecek.
          </p>
        </section>
      </div>
    </div>
  );
}
