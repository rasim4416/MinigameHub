import { useEffect } from "react";
import { clubSeasonLines } from "../engine/calendar";
import { seasonLabel } from "../engine/newCareer";
import type { CareerSave } from "../engine/types";
import { useFootball } from "../store/useFootball";
import Overlay from "./Overlay";

export default function SeasonRecap({ career }: { career: CareerSave }) {
  const open = useFootball((state) => state.recapOpen);
  const report = useFootball((state) => state.lastReport);
  const dismiss = useFootball((state) => state.dismissRecap);
  const recap = report?.season;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && dismiss();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dismiss]);

  if (!open || !recap) return null;

  const club = career.world.clubs[career.userClubId];
  const champion = career.world.clubs[recap.championClubId];
  const move = recap.moves.find((item) => item.clubId === career.userClubId);
  const destination = move ? career.world.divisions.find((division) => division.id === move.toDivisionId)?.name : null;

  let ending = "Liginde kaldı.";
  if (move?.direction === "promoted" && destination) ending = `${destination} grubuna yükseldi.`;
  if (move?.direction === "relegated" && destination) ending = `${destination} grubuna düştü.`;

  const lines = clubSeasonLines(recap, club.identity.name, champion?.identity.name ?? null, champion?.id === career.userClubId, ending);

  return (
    <Overlay labelledBy="fb-recap-title" onBackdropClick={dismiss}>
      <div className="fb-modal fb-recap" onClick={(event) => event.stopPropagation()}>
        <h3 id="fb-recap-title">{seasonLabel(recap.endedSeason)} sezonu kapandı</h3>
        {lines.map((line, index) => (
          <p key={`${index}-${line}`}>{line}</p>
        ))}
        <div className="fb-modal__actions">
          <button type="button" className="fb-btn fb-btn--primary" onClick={dismiss}>
            Yeni sezona geç
          </button>
        </div>
      </div>
    </Overlay>
  );
}
