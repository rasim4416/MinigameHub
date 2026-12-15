import { useEffect, useRef, useState, type RefObject } from "react";
import type { PlayedMatch } from "../engine/calendar";
import { formationSlots } from "../engine/match/formations";
import { placeTeam, spread } from "../engine/match/layout";
import { BALANCED_PLAN } from "../engine/match/plan";
import type { CommentaryLine, FormationId, MatchPlan, PitchFrame, Player } from "../engine/types";
import { useFootball } from "../store/useFootball";
import Overlay from "./Overlay";
import Crest from "./Crest";
import LineupBoard, { type Dest, type Origin } from "./match/LineupBoard";
import Pitch, { ink, pitchTop } from "./match/Pitch";
import TacticControls from "./match/TacticControls";

const WEATHER: Record<string, string> = { clear: "Açık", rain: "Yağmur", wind: "Rüzgar", snow: "Kar" };

export default function LiveMatch() {
  const career = useFootball((state) => state.career);
  const view = useFootball((state) => state.live);
  const stepLive = useFootball((state) => state.stepLive);
  const skipLive = useFootball((state) => state.skipLive);
  const closeLive = useFootball((state) => state.closeLive);
  const setLivePlan = useFootball((state) => state.setLivePlan);
  const applyXI = useFootball((state) => state.applyXI);
  const [playing, setPlaying] = useState(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [subsOpen, setSubsOpen] = useState(false);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!playing || !view || view.finished || subsOpen || view.whistle === "half") return;
    const wait = reduce ? 40 : view.flash === "goal" || view.flash === "red" || view.flash === "penalty" || view.flash === "injury" ? 1100 : 460;
    const timer = window.setTimeout(() => stepLive(), wait);
    return () => window.clearTimeout(timer);
  }, [playing, view, subsOpen, reduce, stepLive]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [view?.commentary.length]);

  if (!career || !view) return null;
  const home = career.world.clubs[view.home.clubId];
  const away = career.world.clubs[view.away.clubId];
  const userSide = view.home.clubId === career.userClubId ? view.home : view.away;
  const names = career.world.players;

  return (
    <Overlay labelledBy="fb-live-title">
    <div className="fb-stage" data-testid="live-match">
      <header className="fb-scoreboard">
        <ClubSide name={home.identity.name} shortName={home.identity.shortName} colors={home.identity.colors} pattern={home.identity.pattern} />
        <div className="fb-scoreboard__score">
          <strong id="fb-live-title">
            {view.score.homeGoals}–{view.score.awayGoals}
          </strong>
          <span>
            {view.minuteLabel}' · {WEATHER[view.weather] ?? ""}
          </span>
        </div>
        <ClubSide name={away.identity.name} shortName={away.identity.shortName} colors={away.identity.colors} pattern={away.identity.pattern} away />
      </header>
      <div className="fb-stage__body">
        {subsOpen ? (
          <SubBoard
            key={userSide.formation}
            onCancel={() => setSubsOpen(false)}
            onConfirm={(ids) => {
              if (applyXI(ids)) setSubsOpen(false);
            }}
          />
        ) : (
          <Pitch ball={view.ball} arrow={view.arrow} flash={view.flash}>
            {view.home.tokens.map((token) => (
              <PlayerToken key={token.id} token={token} name={names[token.id]?.lastName ?? ""} color={home.identity.colors.primary} />
            ))}
            {view.away.tokens.map((token) => (
              <PlayerToken key={token.id} token={token} name={names[token.id]?.lastName ?? ""} color={away.identity.colors.primary} />
            ))}
          </Pitch>
        )}
        <aside className="fb-side">
          <h3>Müdahale</h3>
          <TacticControls plan={userSide.plan} onChange={setLivePlan} />
          <p className="fb-dim">Kalan değişiklik: {userSide.subsLeft}</p>
          <Stats view={view} />
        </aside>
      </div>
      {view.whistle === "half" && !view.finished && <p className="fb-banner">İlk yarı bitti.</p>}
      <Commentary lines={view.commentary} listRef={listRef} />
      <footer className="fb-stage__bar">
        {view.finished ? (
          <button type="button" className="fb-btn fb-btn--primary" onClick={closeLive}>
            Kapat
          </button>
        ) : (
          <>
            <button
              type="button"
              className="fb-btn"
              disabled={userSide.subsLeft <= 0}
              onClick={() => {
                setPlaying(false);
                setSubsOpen(true);
              }}
            >
              Oyuncu değişikliği
            </button>
            {view.whistle === "half" ? (
              <button type="button" className="fb-btn fb-btn--primary" onClick={() => { setPlaying(true); stepLive(); }}>
                İkinci yarı
              </button>
            ) : (
              <button type="button" className="fb-btn" onClick={() => setPlaying((value) => !value)}>
                {playing ? "Durdur" : "Devam"}
              </button>
            )}
            <button type="button" className="fb-btn fb-btn--primary" onClick={skipLive}>
              Sonuca git
            </button>
          </>
        )}
      </footer>
    </div>
    </Overlay>
  );
}

function SubBoard({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: (ids: (string | null)[]) => void }) {
  const career = useFootball((state) => state.career);
  const view = useFootball((state) => state.live);
  const userId = career?.userClubId ?? "";
  const side = view ? (view.home.clubId === userId ? view.home : view.away) : null;
  const club = career && side ? career.world.clubs[side.clubId] : null;
  const players = career?.world.players ?? {};
  const [slots, setSlots] = useState<(Player | null)[]>(() =>
    side ? side.slots.map((slot) => (slot.id && players[slot.id] ? stamp(players[slot.id], slot.fatigue) : null)) : [],
  );
  const [tray, setTray] = useState<Player[]>(() =>
    side ? side.bench.flatMap((item) => (players[item.id] ? [stamp(players[item.id], item.fatigue)] : [])) : [],
  );
  if (!career || !view || !side || !club) return null;
  const plan = side.plan;
  const editing = view.home.clubId === userId ? "home" : "away";
  const original = side.slots.map((slot) => slot.id);

  const move = (from: Origin, to: Dest) => {
    const nextSlots = slots.slice();
    let nextTray = tray.slice();
    if (from.kind === "slot" && to.kind === "slot") {
      const swap = nextSlots[from.index];
      nextSlots[from.index] = nextSlots[to.index];
      nextSlots[to.index] = swap;
    } else if (from.kind === "tray" && to.kind === "slot") {
      const player = nextTray.find((item) => item.id === from.id);
      if (!player) return;
      const previous = nextSlots[to.index];
      nextSlots[to.index] = player;
      nextTray = nextTray.filter((item) => item.id !== player.id);
      if (previous) nextTray = [...nextTray, previous];
    } else {
      return;
    }
    setSlots(nextSlots);
    setTray(nextTray);
  };

  const drafted = slots.map((player) => player?.id ?? null);
  const changed = drafted.some((id, index) => id !== original[index]);

  return (
    <div className="fb-subs">
      <LineupBoard
        plan={plan}
        slots={slots}
        tray={tray}
        editing={editing}
        color={club.identity.colors.primary}
        onMove={move}
      />
      <div className="fb-subs__bar">
        <button type="button" className="fb-btn" onClick={onCancel}>
          Vazgeç
        </button>
        <button
          type="button"
          className="fb-btn fb-btn--primary"
          disabled={!changed}
          onClick={() => onConfirm(drafted)}
        >
          Değişikliği onayla
        </button>
      </div>
    </div>
  );
}

function stamp(player: Player, fatigue: number): Player {
  return { ...player, form: { ...player.form, fatigue: Math.round(fatigue) } };
}

function PlayerToken({
  token,
  name,
  color,
}: {
  token: { id: string; x: number; y: number; fatigue: number; injured: boolean };
  name: string;
  color: string;
}) {
  return (
    <span
      className={`fb-token is-live${token.injured ? " is-hurt" : ""}${token.fatigue > 75 ? " is-tired" : ""}`}
      style={{ left: `${token.x}%`, top: pitchTop(token.y), background: color, color: ink(color) }}
    >
      <em>{name}</em>
    </span>
  );
}

function ClubSide({
  name,
  shortName,
  colors,
  pattern,
  away,
}: {
  name: string;
  shortName: string;
  colors: { primary: string; secondary: string };
  pattern: "solid" | "stripes" | "halves" | "sash" | "hoops" | "chevron";
  away?: boolean;
}) {
  return (
    <div className={`fb-scoreboard__side${away ? " is-away" : ""}`}>
      {!away && <Crest colors={colors} pattern={pattern} shortName={shortName} size={36} />}
      <span>{name}</span>
      {away && <Crest colors={colors} pattern={pattern} shortName={shortName} size={36} />}
    </div>
  );
}

function Stats({ view }: { view: NonNullable<ReturnType<typeof useFootball.getState>["live"]> }) {
  const home = view.stats.home;
  const away = view.stats.away;
  return (
    <section className="fb-stats" aria-label="Maç istatistikleri">
      <h3>İstatistik</h3>
      <Bar label="Topa sahip olma" home={home.possession} away={away.possession} suffix="%" />
      <Row label="Şut" home={home.shots} away={away.shots} />
      <Row label="İsabetli şut" home={home.onTarget} away={away.onTarget} />
      <Row label="İsabetli pas" home={home.passes === 0 ? 0 : Math.round((home.completed / home.passes) * 100)} away={away.passes === 0 ? 0 : Math.round((away.completed / away.passes) * 100)} />
      <Row label="Faul" home={home.fouls} away={away.fouls} />
      <Row label="Korner" home={home.corners} away={away.corners} />
      <Row label="Sarı" home={home.yellows} away={away.yellows} />
      <Row label="Kırmızı" home={home.reds} away={away.reds} />
    </section>
  );
}

function Bar({ label, home, away, suffix }: { label: string; home: number; away: number; suffix: string }) {
  return (
    <div className="fb-bar">
      <div>
        <span>
          {home}
          {suffix}
        </span>
        <span>{label}</span>
        <span>
          {away}
          {suffix}
        </span>
      </div>
      <i>
        <b style={{ width: `${home}%` }} />
      </i>
    </div>
  );
}

function Row({ label, home, away }: { label: string; home: number; away: number }) {
  return (
    <p className="fb-stat">
      <span>{home}</span>
      <span>{label}</span>
      <span>{away}</span>
    </p>
  );
}

export function Commentary({ lines, listRef }: { lines: readonly CommentaryLine[]; listRef: RefObject<HTMLUListElement> }) {
  return (
    <ul className="fb-commentary fb-commentary--dock" ref={listRef} aria-live="polite">
      {lines.map((line, index) => (
        <li key={`${line.minute}-${index}`} className={lineClass(line)}>
          <time>{line.minute}'</time>
          <span>{line.text.replace(/^\d+'\s*/, "")}</span>
        </li>
      ))}
    </ul>
  );
}

function lineClass(line: CommentaryLine): string {
  if (line.tone === "red") return "is-major is-red";
  if (line.tone === "goal") return "is-major is-goal";
  if (line.tone === "penalty") return "is-major is-penalty";
  if (line.tone === "injury" && line.importance === "major") return "is-major is-injury";
  if (line.importance === "notable") return "is-notable";
  return "";
}

export function ReplayMatch({ careerClubId, match, onClose }: { careerClubId: string; match: PlayedMatch; onClose: () => void }) {
  const career = useFootball((state) => state.career);
  const frames = match.frames ?? [];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(frames.length > 0);
  const listRef = useRef<HTMLUListElement>(null);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!playing || index >= frames.length - 1) return;
    const frame = frames[index];
    const wait = reduce ? 30 : frame?.goal || frame?.card === "red" ? 900 : 420;
    const timer = window.setTimeout(() => setIndex((value) => Math.min(frames.length - 1, value + 1)), wait);
    return () => window.clearTimeout(timer);
  }, [playing, index, frames, reduce]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [index]);

  if (!career || frames.length === 0) return null;
  const frame = frames[Math.min(index, frames.length - 1)];
  const homeClub = career.world.clubs[match.homeClubId];
  const awayClub = career.world.clubs[match.awayClubId];
  const placed = replayTokens(frames, index, "4-4-2", "4-4-2");
  const lines = (match.commentary ?? []).filter((line) => {
    if (line.text.includes("Maç bitti")) return index >= frames.length - 1;
    if (line.text.includes("İlk yarı sona erdi")) return frame.half === 2;
    return line.minute <= frame.minute;
  });
  const homeGoals = frames.slice(0, index + 1).filter((item) => item.goal && item.home).length;
  const awayGoals = frames.slice(0, index + 1).filter((item) => item.goal && !item.home).length;
  const flash = frame.goal ? "goal" : frame.card === "red" || frame.card === "second-yellow" ? "red" : frame.penalty ? "penalty" : frame.injury ? "injury" : frame.corner ? "corner" : frame.card === "yellow" ? "yellow" : null;

  return (
    <Overlay labelledBy="fb-replay-title">
    <div className="fb-stage" data-testid="replay-match">
      <header className="fb-scoreboard">
        <ClubSide name={homeClub.identity.name} shortName={homeClub.identity.shortName} colors={homeClub.identity.colors} pattern={homeClub.identity.pattern} />
        <div className="fb-scoreboard__score">
          <strong id="fb-replay-title">
            {homeGoals}–{awayGoals}
          </strong>
          <span>{frame.minute}'</span>
        </div>
        <ClubSide name={awayClub.identity.name} shortName={awayClub.identity.shortName} colors={awayClub.identity.colors} pattern={awayClub.identity.pattern} away />
      </header>
      <div className="fb-stage__body">
        <Pitch ball={{ x: frame.bx, y: frame.by }} arrow={{ x1: frame.fx, y1: frame.fy, x2: frame.tx, y2: frame.ty, shot: frame.kind === "shot" || frame.kind === "header" }} flash={flash}>
          {placed.home.map((token) => (
            <PlayerToken key={token.id} token={token} name={career.world.players[token.id]?.lastName ?? ""} color={homeClub.identity.colors.primary} />
          ))}
          {placed.away.map((token) => (
            <PlayerToken key={token.id} token={token} name={career.world.players[token.id]?.lastName ?? ""} color={awayClub.identity.colors.primary} />
          ))}
        </Pitch>
        <aside className="fb-side">
          <h3>Kayıt</h3>
          <p className="fb-dim">{careerClubId === match.homeClubId ? "İç saha" : "Deplasman"} maçının kaydı.</p>
        </aside>
      </div>
      <Commentary lines={lines} listRef={listRef} />
      <footer className="fb-stage__bar">
        <button type="button" className="fb-btn" onClick={() => setPlaying((value) => !value)}>
          {playing && index < frames.length - 1 ? "Durdur" : "Devam"}
        </button>
        <button type="button" className="fb-btn fb-btn--primary" onClick={onClose}>
          Kapat
        </button>
      </footer>
    </div>
    </Overlay>
  );
}

function replayTokens(frames: readonly PitchFrame[], index: number, homeFallback: FormationId, awayFallback: FormationId) {
  let homeXI: string[] | undefined;
  let awayXI: string[] | undefined;
  let homeFormation = homeFallback;
  let awayFormation = awayFallback;
  for (let cursor = 0; cursor <= index && cursor < frames.length; cursor++) {
    if (frames[cursor].homeXI) homeXI = frames[cursor].homeXI;
    if (frames[cursor].awayXI) awayXI = frames[cursor].awayXI;
    const homeShape = frames[cursor].homeFormation;
    const awayShape = frames[cursor].awayFormation;
    if (homeShape) homeFormation = homeShape;
    if (awayShape) awayFormation = awayShape;
  }
  const frame = frames[Math.min(index, frames.length - 1)];
  const ball = { x: frame.bx, y: frame.by };
  const homePlan = { ...BALANCED_PLAN, formation: homeFormation };
  const awayPlan = { ...BALANCED_PLAN, formation: awayFormation };
  const home = placeSquad(homeXI ?? [], homeFormation, "home", homePlan, ball, frame.actorId);
  const away = placeSquad(awayXI ?? [], awayFormation, "away", awayPlan, ball, frame.actorId);
  spread([...home, ...away], new Set(frame.actorId ? [frame.actorId] : []));
  return { home, away };
}

function placeSquad(
  ids: readonly string[],
  formation: FormationId,
  side: "home" | "away",
  plan: MatchPlan,
  ball: { x: number; y: number },
  holderId: string,
) {
  const slots = formationSlots(formation);
  const members = ids
    .map((id, slotIndex) => ({ id, slotIndex, out: id === "", role: slots[slotIndex]?.role ?? "CM" }))
    .filter((member) => member.id);
  return placeTeam(members, formation, side, plan, ball, holderId).map((token) => ({ ...token, fatigue: 0, injured: false }));
}
