import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { findCountry } from "../engine/data/countries";
import { divisionLegend } from "../engine/standings";
import type { CareerSave } from "../engine/types";
import { divisionOf } from "../engine/world";
import Crest from "./Crest";
import SquadView from "./SquadView";
import StandingsTable from "./StandingsTable";

export default function LeagueView({ career }: { career: CareerSave }) {
  const { world, userClubId } = career;
  const season = career.date.season;
  const country = findCountry(world.countryId)!;
  const userDivisionId = divisionOf(world, userClubId)?.id ?? world.divisions[0].id;
  const [divisionId, setDivisionId] = useState(userDivisionId);
  const [viewedClubId, setViewedClubId] = useState<string | null>(null);
  const division = world.divisions.find((d) => d.id === divisionId) ?? world.divisions[0];
  const rows = career.standings.tables[division.id] ?? [];
  const started = rows.some((row) => row.played > 0);
  const spec = country.pyramid[division.tier - 1];

  useEffect(() => {
    setDivisionId(userDivisionId);
    setViewedClubId(null);
  }, [userDivisionId, season]);

  if (viewedClubId) {
    const club = world.clubs[viewedClubId];
    return (
      <div className="fb-league">
        <div className="fb-league__back">
          <button type="button" className="fb-btn fb-btn--small" onClick={() => setViewedClubId(null)}>
            <ArrowLeft size={14} /> {division.name}
          </button>
          <Crest colors={club.identity.colors} pattern={club.identity.pattern} shortName={club.identity.shortName} size={30} />
          <strong>{club.identity.name}</strong>
        </div>
        <SquadView world={world} clubId={viewedClubId} season={season} />
      </div>
    );
  }

  return (
    <div className="fb-league">
      <section className="fb-card fb-pyramid" aria-label="Lig piramidi">
        <h3>{country.name} lig piramidi</h3>
        <ol className="fb-pyramid__tiers">
          {country.pyramid.map((tier, i) => {
            const groups = world.divisions.filter((d) => d.tier === i + 1);
            return (
              <li key={tier.name} style={{ width: `${56 + (i / Math.max(1, country.pyramid.length - 1)) * 44}%` }}>
                <span className="fb-pyramid__tier">{i + 1}</span>
                <strong>{tier.name}</strong>
                <span className="fb-dim">
                  {groups.length > 1 ? `${groups.length} grup · ` : ""}
                  {groups.reduce((s, g) => s + g.clubIds.length, 0)} kulüp
                </span>
                <div className="fb-pyramid__groups">
                  {groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className={`fb-chip${g.id === divisionId ? " is-on" : ""}${g.clubIds.includes(userClubId) ? " is-home" : ""}`}
                      onClick={() => setDivisionId(g.id)}
                    >
                      {groups.length > 1 ? g.name.replace(`${tier.name} `, "") : "Kulüpler"}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="fb-card" aria-labelledby="fb-division-title">
        <h3 id="fb-division-title">{division.name}</h3>
        <p className="fb-muted">{divisionLegend(spec)}</p>
        {!started && <p className="fb-dim">Bölgeler ilk maç haftasından sonra puan sırasına göre boyanır. Sıralama eşitken kulüp adına göredir.</p>}
        <StandingsTable world={world} rows={rows} userClubId={userClubId} onClub={setViewedClubId} />
        <ul className="fb-legend">
          <li><i className="is-title" /> Şampiyonluk</li>
          <li><i className="is-promotion" /> Yükselme</li>
          <li><i className="is-relegation" /> Düşme</li>
        </ul>
      </section>
    </div>
  );
}
