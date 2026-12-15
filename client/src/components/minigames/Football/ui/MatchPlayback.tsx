import { useEffect, useRef, useState } from "react";
import type { PlayedMatch } from "../engine/calendar";
import type { CareerSave, CommentaryLine } from "../engine/types";
import Crest from "./Crest";
import { MatchSpeedControl, type MatchSpeed } from "./LiveMatch";
import Overlay from "./Overlay";

function lineClass(line: CommentaryLine): string {
  if (line.tone === "red") return "is-major is-red";
  if (line.tone === "goal") return "is-major is-goal";
  if (line.tone === "penalty") return "is-major is-penalty";
  if (line.tone === "injury" && line.importance === "major") return "is-major is-injury";
  if (line.importance === "notable") return "is-notable";
  return "";
}

function body(text: string): string {
  return text.replace(/^\d+'\s*/, "");
}

export default function MatchPlayback({
  career,
  match,
  onClose,
}: {
  career: CareerSave;
  match: PlayedMatch;
  onClose: () => void;
}) {
  const lines = match.commentary ?? [];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [shown, setShown] = useState(reduceMotion ? lines.length : 0);
  const [playing, setPlaying] = useState(!reduceMotion && lines.length > 0);
  const [speed, setSpeed] = useState<MatchSpeed>(1);
  const listRef = useRef<HTMLUListElement>(null);
  const finished = shown >= lines.length;

  useEffect(() => {
    if (!playing || finished) return;
    const wait = Math.round((lines[shown]?.importance === "major" ? 1200 : 680) / speed);
    const timer = window.setTimeout(() => setShown((value) => value + 1), wait);
    return () => window.clearTimeout(timer);
  }, [playing, shown, finished, lines, speed]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [shown]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const visible = lines.slice(0, shown);
  const last = visible[visible.length - 1];
  const home = career.world.clubs[match.homeClubId];
  const away = career.world.clubs[match.awayClubId];
  const minute = last ? last.minute : 0;

  return (
    <Overlay labelledBy="fb-match-title" onBackdropClick={finished ? onClose : undefined}>
      <div className="fb-modal fb-match" onClick={(event) => event.stopPropagation()}>
        <div className="fb-scoreboard">
          <div className="fb-scoreboard__side">
            <Crest colors={home.identity.colors} pattern={home.identity.pattern} shortName={home.identity.shortName} size={36} />
            <span>{home.identity.name}</span>
          </div>
          <div className="fb-scoreboard__score">
            <strong id="fb-match-title">
              {last?.homeGoals ?? 0}–{last?.awayGoals ?? 0}
            </strong>
            <span>{minute}'</span>
          </div>
          <div className="fb-scoreboard__side is-away">
            <span>{away.identity.name}</span>
            <Crest colors={away.identity.colors} pattern={away.identity.pattern} shortName={away.identity.shortName} size={36} />
          </div>
        </div>
        <ul className="fb-commentary" ref={listRef} aria-live="polite">
          {visible.map((line, index) => (
            <li key={`${line.minute}-${index}`} className={lineClass(line)}>
              <time>{line.minute}'</time>
              <span>{body(line.text)}</span>
            </li>
          ))}
        </ul>
        <div className="fb-modal__actions">
          {!finished && <MatchSpeedControl speed={speed} onChange={setSpeed} />}
          {finished ? (
            <button type="button" className="fb-btn fb-btn--primary" onClick={onClose}>
              Kapat
            </button>
          ) : (
            <>
              <button type="button" className="fb-btn" onClick={() => setPlaying((value) => !value)}>
                {playing ? "Durdur" : "Devam"}
              </button>
              <button
                type="button"
                className="fb-btn fb-btn--primary"
                onClick={() => {
                  setShown(lines.length);
                  setPlaying(false);
                }}
              >
                Sonuca git
              </button>
            </>
          )}
        </div>
      </div>
    </Overlay>
  );
}
