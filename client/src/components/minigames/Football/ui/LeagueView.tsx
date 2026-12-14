import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { findCity, findCountry } from "../engine/data/countries";
import type { World } from "../engine/types";
import { averageAge, divisionOf, squadOf, teamStrength } from "../engine/world";
import { Rating } from "./badges";
import Crest from "./Crest";
import SquadView from "./SquadView";

interface LeagueViewProps {
  world: World;
  userClubId: string;
  season: number;
}

export default function LeagueView({ world, userClubId, season }: LeagueViewProps) {
  const country = findCountry(world.countryId)!;
  const [divisionId, setDivisionId] = useState(() => divisionOf(world, userClubId)?.id ?? world.divisions[0].id);
  const [viewedClubId, setViewedClubId] = useState<string | null>(null);
  const division = world.divisions.find((d) => d.id === divisionId)!;

  const clubs = useMemo(
    () =>
      division.clubIds
        .map((id) => {
          const squad = squadOf(world, id);
          return { club: world.clubs[id], strength: teamStrength(squad), age: averageAge(squad, season) };
        })
        .sort((a, b) => b.strength - a.strength),
    [world, division, season],
  );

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
        <p className="fb-muted">Kulüpler takım gücüne göre sıralı. Puan durumu fikstürle birlikte gelecek.</p>
        <div className="fb-table-wrap">
          <table className="fb-table fb-table--clubs">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Kulüp</th>
                <th scope="col">Şehir</th>
                <th scope="col">Yaş ort.</th>
                <th scope="col">Güç</th>
              </tr>
            </thead>
            <tbody>
              {clubs.map(({ club, strength, age }, i) => (
                <tr
                  key={club.id}
                  className={club.id === userClubId ? "is-user" : undefined}
                  onClick={() => setViewedClubId(club.id)}
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && setViewedClubId(club.id)}
                >
                  <td className="fb-dim">{i + 1}</td>
                  <td>
                    <span className="fb-table__name">
                      <Crest colors={club.identity.colors} pattern={club.identity.pattern} shortName={club.identity.shortName} size={22} />
                      {club.identity.name}
                    </span>
                  </td>
                  <td>{findCity(club.identity.countryId, club.identity.cityId)?.name ?? "?"}</td>
                  <td className="fb-table__num">{age.toFixed(1)}</td>
                  <td>
                    <Rating value={strength} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
