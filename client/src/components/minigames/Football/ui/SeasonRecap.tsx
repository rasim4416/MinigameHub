import { useEffect } from "react";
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
  const promoted = recap.moves.filter((item) => item.direction === "promoted").length;
  const relegated = recap.moves.filter((item) => item.direction === "relegated").length;

  let ending = "Liginde kaldı.";
  if (move?.direction === "promoted" && destination) ending = `${destination} grubuna yükseldi.`;
  if (move?.direction === "relegated" && destination) ending = `${destination} grubuna düştü.`;

  return (
    <Overlay labelledBy="fb-recap-title" onBackdropClick={dismiss}>
      <div className="fb-modal fb-recap" onClick={(event) => event.stopPropagation()}>
        <h3 id="fb-recap-title">{seasonLabel(recap.endedSeason)} sezonu kapandı</h3>
        <p>
          {club.identity.name}, {recap.userDivisionName} sezonunu {recap.userPosition}. sırada ve {recap.userPoints} puanla
          bitirdi. {ending}
        </p>
        {champion && (
          <p>
            {recap.userDivisionName} şampiyonu: <strong>{champion.identity.name}</strong>
            {champion.id === career.userClubId ? " — şampiyon sensin." : "."}
          </p>
        )}
        <p>
          {promoted} kulüp yükseldi, {relegated} kulüp düştü. {recap.retirements} oyuncu futbolu bıraktı; yerlerine 16
          yaşında oyuncular geldi.
        </p>
        <div className="fb-modal__actions">
          <button type="button" className="fb-btn fb-btn--primary" onClick={dismiss}>
            Yeni sezona geç
          </button>
        </div>
      </div>
    </Overlay>
  );
}
