import { useState, type CSSProperties } from "react";
import { CalendarDays, Landmark, MapPin, Trophy, Wallet } from "lucide-react";
import { nextUserFixture, type PlayedMatch } from "../engine/calendar";
import { findCity, findCountry } from "../engine/data/countries";
import { formatGameDate, formatShortDate } from "../engine/dates";
import { DIFFICULTIES, seasonLabel } from "../engine/newCareer";
import type { CareerSave } from "../engine/types";
import { divisionOf, squadOf, teamStrength, userClubOf } from "../engine/world";
import { useFootball } from "../store/useFootball";
import { Rating } from "./badges";
import CalendarView from "./CalendarView";
import Crest from "./Crest";
import { formatMoney } from "./format";
import LeagueView from "./LeagueView";
import LiveMatch, { ReplayMatch } from "./LiveMatch";
import MatchPlayback from "./MatchPlayback";
import PreMatch from "./PreMatch";
import SeasonRecap from "./SeasonRecap";
import SquadView from "./SquadView";
import { FormPips } from "./StandingsTable";

type Section = "overview" | "squad" | "league" | "calendar";

const SECTIONS: readonly { id: Section | null; label: string }[] = [
  { id: "overview", label: "Genel Bakış" },
  { id: "squad", label: "Kadro" },
  { id: "league", label: "Lig" },
  { id: "calendar", label: "Takvim" },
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
  const row = division ? career.standings.tables[division.id]?.find((item) => item.clubId === career.userClubId) : undefined;
  const matchOpen = useFootball((state) => state.matchOpen);
  const liveMatch = useFootball((state) => state.liveMatch);
  const closeMatch = useFootball((state) => state.closeMatch);
  const phase = useFootball((state) => state.phase);
  const replay = useFootball((state) => state.replay);

  return (
    <div className="fb-screen fb-dashboard">
      <SeasonRecap career={career} />
      {phase === "pre" && <PreMatch />}
      {phase === "live" && <LiveMatch />}
      {replay && <ReplayMatch careerClubId={career.userClubId} match={replay} onClose={closeMatch} />}
      {matchOpen && liveMatch && <MatchPlayback key={liveMatch.eventId} career={career} match={liveMatch} onClose={closeMatch} />}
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
              <Trophy size={13} /> Sıra
            </dt>
            <dd>{row && row.played > 0 ? `${row.position}.` : "—"}</dd>
          </div>
          <div>
            <dt>
              <Wallet size={13} /> Kasa
            </dt>
            <dd>{formatMoney(career.finances.balance)}</dd>
          </div>
        </dl>
      </section>

      <TimeBar career={career} />
      <DayStrip career={career} />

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
      {section === "league" && <LeagueView career={career} />}
      {section === "calendar" && <CalendarView career={career} />}
    </div>
  );
}

function TimeBar({ career }: { career: CareerSave }) {
  const advanceDay = useFootball((state) => state.advanceDay);
  const advanceToNextMatch = useFootball((state) => state.advanceToNextMatch);
  const openPre = useFootball((state) => state.openPre);
  const busy = useFootball((state) => state.busy);
  const held = Boolean(career.heldMatch);
  const next = nextUserFixture(career);
  const seasonOpen = career.calendar.events.some((event) => event.kind === "season_end" && event.status === "pending");
  const opponent = next ? career.world.clubs[next.homeClubId === career.userClubId ? next.awayClubId : next.homeClubId] : undefined;
  const detail = held
    ? `Maç günü · ${opponent?.identity.name ?? ""} karşısında kadroyu kur.`
    : next
    ? `Sonraki maç ${formatShortDate({ season: next.season, day: next.day })} · ${next.homeClubId === career.userClubId ? "iç saha" : "deplasman"} · ${opponent?.identity.name ?? ""}`
    : seasonOpen
      ? "Ligdeki maçların bitti. Sezonu kapat, yükselme ve düşme belli olsun."
      : "Bu sezonun takvimi kapandı.";

  return (
    <div className="fb-timebar">
      <div className="fb-timebar__when">
        <strong>{formatGameDate(career.date)}</strong>
        <p className="fb-muted">{detail}</p>
      </div>
      <div className="fb-timebar__actions">
        <button type="button" className="fb-btn fb-btn--small" disabled={busy} onClick={() => void advanceDay()}>
          {held ? "Maça çık" : "Günü ilerlet"}
        </button>
        <button
          type="button"
          className="fb-btn fb-btn--small fb-btn--primary"
          disabled={busy || (!next && !seasonOpen && !held)}
          onClick={() => (held ? openPre() : void advanceToNextMatch())}
        >
          {held ? "Kadroyu kur" : next ? "Sonraki maça" : "Sezonu bitir"}
        </button>
      </div>
    </div>
  );
}

function DayStrip({ career }: { career: CareerSave }) {
  const report = useFootball((state) => state.lastReport);
  const openMatch = useFootball((state) => state.openMatch);
  if (!report || report.season || report.date.season !== career.date.season || report.date.day !== career.date.day) return null;

  const mine = report.matches.find((match) => involves(match, career.userClubId));
  if (!mine) {
    if (report.matches.length === 0) return <p className="fb-note">Bugün maçın yok.</p>;
    return null;
  }

  return (
    <section className="fb-card fb-results" aria-label="Maç sonucu">
      <h3>Maç sonucu</h3>
      <ul>
        <li className="is-user">
          <Score match={mine} career={career} />
        </li>
      </ul>
      {mine.commentary && mine.commentary.length > 0 && (
        <button type="button" className="fb-btn" onClick={() => openMatch(mine)}>
          Anlatımı aç
        </button>
      )}
    </section>
  );
}

function involves(match: PlayedMatch, clubId: string): boolean {
  return match.homeClubId === clubId || match.awayClubId === clubId;
}

function Score({ match, career }: { match: PlayedMatch; career: CareerSave }) {
  const home = career.world.clubs[match.homeClubId].identity.shortName;
  const away = career.world.clubs[match.awayClubId].identity.shortName;
  return (
    <>
      <span>{home}</span>
      <strong>
        {match.result.homeGoals}–{match.result.awayGoals}
      </strong>
      <span>{away}</span>
    </>
  );
}

function Overview({ career }: { career: CareerSave }) {
  const { world } = career;
  const country = findCountry(world.countryId);
  const ladder = [...(country?.pyramid.map((t) => t.name) ?? [])].reverse().concat("Şampiyonlar Ligi");
  const division = divisionOf(world, career.userClubId);
  const tier = division?.tier ?? country?.pyramid.length ?? 1;
  const currentRung = (country?.pyramid.length ?? 1) - tier;
  const strength = teamStrength(squadOf(world, career.userClubId));
  const row = division ? career.standings.tables[division.id]?.find((item) => item.clubId === career.userClubId) : undefined;
  const next = nextUserFixture(career);
  const opponent = next ? world.clubs[next.homeClubId === career.userClubId ? next.awayClubId : next.homeClubId] : undefined;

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
            <dt>Lig sırası</dt>
            <dd>
              {row && row.played > 0
                ? `${row.position}. / ${career.standings.tables[division!.id].length} · ${row.points} puan`
                : "Sezon başlamadı"}
            </dd>
          </div>
          <div>
            <dt>Son 5 maç</dt>
            <dd>{row ? <FormPips form={row.form} /> : "—"}</dd>
          </div>
          <div>
            <dt>Sonraki maç</dt>
            <dd>
              {next && opponent
                ? `${formatShortDate({ season: next.season, day: next.day })} · ${next.homeClubId === career.userClubId ? "İç saha" : "Deplasman"} · ${opponent.identity.name}`
                : "Ligdeki maçların bitti"}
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
      </section>
    </div>
  );
}
