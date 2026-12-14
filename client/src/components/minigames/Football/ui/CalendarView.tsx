import { formatGameDate, formatShortDate } from "../engine/dates";
import { userFixtures } from "../engine/calendar";
import type { CareerSave, MatchEvent, MatchOutcome } from "../engine/types";
import { divisionOf } from "../engine/world";
import Crest from "./Crest";

function outcomeOf(match: MatchEvent, clubId: string): MatchOutcome | null {
  if (!match.result) return null;
  const goalsFor = match.homeClubId === clubId ? match.result.homeGoals : match.result.awayGoals;
  const goalsAgainst = match.homeClubId === clubId ? match.result.awayGoals : match.result.homeGoals;
  if (goalsFor > goalsAgainst) return "W";
  if (goalsFor === goalsAgainst) return "D";
  return "L";
}

const LETTER: Record<MatchOutcome, string> = { W: "G", D: "B", L: "M" };

export default function CalendarView({ career }: { career: CareerSave }) {
  const fixtures = userFixtures(career);
  const division = divisionOf(career.world, career.userClubId);
  const nextId = fixtures.find((fixture) => fixture.status === "pending")?.id;

  return (
    <section className="fb-card" aria-labelledby="fb-calendar-title">
      <h3 id="fb-calendar-title">Takvim</h3>
      <p className="fb-muted">
        {division?.name ?? "Lig"} fikstürü. Gün ilerleyince o güne yazılmış her olay çalışır; maç gününde liglerin
        tamamı oynanır. Antrenman, transfer ve finans da bu takvime bağlanacak.
      </p>
      <ol className="fb-fixtures">
        {fixtures.map((fixture) => {
          const opponentId = fixture.homeClubId === career.userClubId ? fixture.awayClubId : fixture.homeClubId;
          const opponent = career.world.clubs[opponentId];
          const home = fixture.homeClubId === career.userClubId;
          const outcome = outcomeOf(fixture, career.userClubId);
          const score = fixture.result ? `${fixture.result.homeGoals}-${fixture.result.awayGoals}` : "—";
          return (
            <li key={fixture.id} className={`fb-fixture${fixture.id === nextId ? " is-next" : ""}${fixture.result ? " is-played" : ""}`}>
              <span className="fb-fixture__when">
                <span className="fb-dim">Hafta {fixture.round}</span>
                {formatShortDate({ season: fixture.season, day: fixture.day })}
              </span>
              <span className="fb-fixture__match">
                <span className={`fb-fixture__venue${home ? " is-home" : ""}`}>{home ? "İç saha" : "Deplasman"}</span>
                <Crest
                  colors={opponent.identity.colors}
                  pattern={opponent.identity.pattern}
                  shortName={opponent.identity.shortName}
                  size={22}
                />
                <span>{opponent.identity.name}</span>
              </span>
              <span className={`fb-fixture__score${outcome ? ` is-${outcome.toLowerCase()}` : ""}`}>
                {outcome ? <span className="fb-fixture__letter">{LETTER[outcome]}</span> : null}
                {score}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="fb-dim">Bugün: {formatGameDate(career.date)}</p>
    </section>
  );
}
