import type { MatchOutcome, StandingRow, TableZone, TitleStatus, World } from "../engine/types";
import Crest from "./Crest";

const OUTCOME_LETTER: Record<MatchOutcome, string> = { W: "G", D: "B", L: "M" };
const OUTCOME_NAME: Record<MatchOutcome, string> = { W: "Galibiyet", D: "Beraberlik", L: "Mağlubiyet" };
const TITLE_LABEL: Record<TitleStatus, string> = {
  champion: "Şampiyon",
  leader: "Lider",
  contending: "Yarışta",
  eliminated: "Elendi",
};
const ZONE_LABEL: Record<TableZone, string> = {
  title: "Şampiyonluk",
  promotion: "Yükselme",
  relegation: "Düşme",
  safe: "—",
};

export function FormPips({ form }: { form: readonly MatchOutcome[] }) {
  const last = form.slice(-5);
  const pads = Array.from({ length: 5 - last.length }, (_, index) => index);
  const label = last.length ? last.map((outcome) => OUTCOME_NAME[outcome]).join(", ") : "Henüz maç yok";
  return (
    <span className="fb-form" aria-label={`Son 5 maç: ${label}`}>
      {pads.map((index) => (
        <span key={`pad-${index}`} className="fb-form__pip" />
      ))}
      {last.map((outcome, index) => (
        <span key={`${outcome}-${index}`} className={`fb-form__pip is-${outcome.toLowerCase()}`} title={OUTCOME_NAME[outcome]}>
          {OUTCOME_LETTER[outcome]}
        </span>
      ))}
    </span>
  );
}

function venue(record: StandingRow["home"]): string {
  return `${record.won}-${record.drawn}-${record.lost}`;
}

interface StandingsTableProps {
  world: World;
  rows: readonly StandingRow[];
  userClubId: string;
  onClub: (clubId: string) => void;
}

export default function StandingsTable({ world, rows, userClubId, onClub }: StandingsTableProps) {
  return (
    <div className="fb-table-wrap">
      <table className="fb-table fb-table--standings">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Kulüp</th>
            <th scope="col" title="Oynadığı">O</th>
            <th scope="col" title="Galibiyet">G</th>
            <th scope="col" title="Beraberlik">B</th>
            <th scope="col" title="Mağlubiyet">M</th>
            <th scope="col" title="Attığı gol">A</th>
            <th scope="col" title="Yediği gol">Y</th>
            <th scope="col" title="Averaj">Av</th>
            <th scope="col" title="Puan">P</th>
            <th scope="col" title="Son 5 maç">Form</th>
            <th scope="col" title="İç saha: galibiyet-beraberlik-mağlubiyet">İç saha</th>
            <th scope="col" title="Deplasman: galibiyet-beraberlik-mağlubiyet">Deplasman</th>
            <th scope="col">Durum</th>
            <th scope="col">Bölge</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const club = world.clubs[row.clubId];
            const difference = row.goalsFor - row.goalsAgainst;
            const zoneClass = row.zone === "safe" ? "" : ` is-${row.zone}`;
            return (
              <tr
                key={row.clubId}
                className={`${row.clubId === userClubId ? "is-user" : ""}${zoneClass}`}
                onClick={() => onClub(row.clubId)}
                tabIndex={0}
                onKeyDown={(event) => event.key === "Enter" && onClub(row.clubId)}
              >
                <td className="fb-dim">{row.position}</td>
                <td>
                  <span className="fb-table__name">
                    <Crest colors={club.identity.colors} pattern={club.identity.pattern} shortName={club.identity.shortName} size={22} />
                    {club.identity.name}
                  </span>
                </td>
                <td className="fb-table__num">{row.played}</td>
                <td className="fb-table__num">{row.won}</td>
                <td className="fb-table__num">{row.drawn}</td>
                <td className="fb-table__num">{row.lost}</td>
                <td className="fb-table__num">{row.goalsFor}</td>
                <td className="fb-table__num">{row.goalsAgainst}</td>
                <td className="fb-table__num">{difference > 0 ? `+${difference}` : difference}</td>
                <td className="fb-table__num fb-table__pts">{row.points}</td>
                <td>
                  <FormPips form={row.form} />
                </td>
                <td className="fb-table__num" title={`${row.home.points} puan`}>
                  {venue(row.home)}
                  <span className="fb-dim"> {row.home.points}p</span>
                </td>
                <td className="fb-table__num" title={`${row.away.points} puan`}>
                  {venue(row.away)}
                  <span className="fb-dim"> {row.away.points}p</span>
                </td>
                <td>{TITLE_LABEL[row.title]}</td>
                <td>{ZONE_LABEL[row.zone]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
