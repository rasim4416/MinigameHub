import { useEffect, useRef, useState, type RefObject } from "react";
import type { PlayedMatch } from "../engine/calendar";
import { formationSlots } from "../engine/match/formations";
import { placeTeam, spread, type PitchPhase } from "../engine/match/layout";
import type { Zone } from "../engine/match/types";
import { BALANCED_PLAN } from "../engine/match/plan";
import { POSITIONS } from "../engine/data/positions";
import type { CommentaryLine, FormationId, MatchPlan, PitchFrame, Player } from "../engine/types";
import { useFootball } from "../store/useFootball";
import { ratingTier } from "./badges";
import Overlay from "./Overlay";
import Crest from "./Crest";
import LineupBoard, { type Dest, type Origin } from "./match/LineupBoard";
import Pitch, { pitchTop } from "./match/Pitch";
import PlayerModal from "./PlayerModal";
import TacticControls from "./match/TacticControls";

const WEATHER: Record<string, string> = { clear: "Açık", rain: "Yağmur", wind: "Rüzgar", snow: "Kar" };
const SPEEDS = [1, 2, 3] as const;
export type MatchSpeed = (typeof SPEEDS)[number];

export function MatchSpeedControl({ speed, onChange }: { speed: MatchSpeed; onChange: (speed: MatchSpeed) => void }) {
  return (
    <div className="fb-speed" role="group" aria-label="Maç hızı">
      <span>Hız</span>
      {SPEEDS.map((item) => (
        <button
          key={item}
          type="button"
          className={`fb-btn fb-btn--small${speed === item ? " fb-btn--primary" : ""}`}
          aria-pressed={speed === item}
          onClick={() => onChange(item)}
        >
          {item}×
        </button>
      ))}
    </div>
  );
}

export default function LiveMatch() {
  const career = useFootball((state) => state.career);
  const view = useFootball((state) => state.live);
  const stepLive = useFootball((state) => state.stepLive);
  const skipLive = useFootball((state) => state.skipLive);
  const closeLive = useFootball((state) => state.closeLive);
  const setLivePlan = useFootball((state) => state.setLivePlan);
  const applyXI = useFootball((state) => state.applyXI);
  const [playing, setPlaying] = useState(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [speed, setSpeed] = useState<MatchSpeed>(1);
  const [subsOpen, setSubsOpen] = useState(false);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!playing || !view || view.finished || subsOpen || view.whistle === "half") return;
    const flash = view.flash === "goal" || view.flash === "red" || view.flash === "penalty" || view.flash === "injury";
    const wait = Math.round((reduce ? 40 : flash ? 2400 : 1500) / speed);
    const timer = window.setTimeout(() => stepLive(), wait);
    return () => window.clearTimeout(timer);
  }, [playing, view, subsOpen, reduce, stepLive, speed]);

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
          <div className="fb-watch">
            <Pitch ball={view.ball} flash={view.flash}>
              {view.home.tokens.map((token) => (
                <Dot key={token.id} token={token} color={home.identity.colors.primary} name={names[token.id]?.lastName ?? ""} onBall={token.id === view.holderId} />
              ))}
              {view.away.tokens.map((token) => (
                <Dot key={token.id} token={token} color={away.identity.colors.primary} name={names[token.id]?.lastName ?? ""} onBall={token.id === view.holderId} />
              ))}
            </Pitch>
            <FitnessStrip slots={userSide.slots} formation={userSide.formation} names={names} />
          </div>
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
        {!view.finished && <MatchSpeedControl speed={speed} onChange={setSpeed} />}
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
    side ? side.slots.map((slot) => (slot.id && players[slot.id] ? stamp(players[slot.id], slot.fatigue, slot.condition) : null)) : [],
  );
  const [tray, setTray] = useState<Player[]>(() =>
    side ? side.bench.flatMap((item) => (players[item.id] ? [stamp(players[item.id], item.fatigue, item.condition)] : [])) : [],
  );
  const [inspect, setInspect] = useState<Player | null>(null);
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

  const inspectClub = inspect ? career.world.clubs[inspect.clubId ?? ""] : null;

  return (
    <div className="fb-subs">
      <LineupBoard
        plan={plan}
        slots={slots}
        tray={tray}
        editing={editing}
        color={club.identity.colors.primary}
        onMove={move}
        onInspect={setInspect}
        powers
        conditions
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
      {inspect && (
        <PlayerModal player={inspect} season={career.date.season} clubName={inspectClub?.identity.name ?? ""} onClose={() => setInspect(null)} />
      )}
    </div>
  );
}

function stamp(player: Player, fatigue: number, condition: number): Player {
  return { ...player, form: { ...player.form, fatigue: Math.round(fatigue), condition: Math.round(condition) } };
}

function Dot({
  token,
  name,
  color,
  onBall,
}: {
  token: { id: string; x: number; y: number; injured: boolean };
  name: string;
  color: string;
  onBall: boolean;
}) {
  return (
    <span
      className={`fb-dot${onBall ? " is-on-ball" : ""}${token.injured ? " is-hurt" : ""}`}
      style={{ left: `${token.x}%`, top: pitchTop(token.y), background: color }}
      title={name}
    />
  );
}

function FitnessStrip({
  slots,
  formation,
  names,
}: {
  slots: readonly { id: string | null; condition: number; out: boolean; injured: boolean }[];
  formation: FormationId;
  names: Record<string, Player>;
}) {
  const roles = formationSlots(formation);
  return (
    <ol className="fb-xi" aria-label="İlk 11 kondisyon">
      {slots.map((slot, index) => {
        const player = slot.id ? names[slot.id] : null;
        const role = roles[index]?.role;
        return (
          <li key={slot.id ?? `empty-${index}`} className={slot.out || slot.injured ? "is-out" : ""}>
            <em>{role ? POSITIONS[role].short : ""}</em>
            <strong>{player?.lastName ?? "—"}</strong>
            <b className={`fb-fit is-${ratingTier(slot.condition)}`}>{slot.out ? "—" : slot.condition}</b>
          </li>
        );
      })}
    </ol>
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
  const [speed, setSpeed] = useState<MatchSpeed>(1);
  const listRef = useRef<HTMLUListElement>(null);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!playing || index >= frames.length - 1) return;
    const frame = frames[index];
    const wait = Math.round((reduce ? 30 : frame?.goal || frame?.card === "red" ? 2200 : 1400) / speed);
    const timer = window.setTimeout(() => setIndex((value) => Math.min(frames.length - 1, value + 1)), wait);
    return () => window.clearTimeout(timer);
  }, [playing, index, frames, reduce, speed]);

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
        <Pitch ball={{ x: frame.bx, y: frame.by }} flash={flash}>
          {placed.home.map((token) => (
            <Dot key={token.id} token={token} name={career.world.players[token.id]?.lastName ?? ""} color={homeClub.identity.colors.primary} onBall={false} />
          ))}
          {placed.away.map((token) => (
            <Dot key={token.id} token={token} name={career.world.players[token.id]?.lastName ?? ""} color={awayClub.identity.colors.primary} onBall={false} />
          ))}
        </Pitch>
        <aside className="fb-side">
          <h3>Kayıt</h3>
          <p className="fb-dim">{careerClubId === match.homeClubId ? "İç saha" : "Deplasman"} maçının kaydı.</p>
        </aside>
      </div>
      <Commentary lines={lines} listRef={listRef} />
      <footer className="fb-stage__bar">
        <MatchSpeedControl speed={speed} onChange={setSpeed} />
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
  const scoring = frame.goal;
  const shape = scoring ? { x: frame.home ? 82 : 18, y: 32 } : { x: frame.bx, y: frame.by };
  const homePlan = { ...BALANCED_PLAN, formation: homeFormation };
  const awayPlan = { ...BALANCED_PLAN, formation: awayFormation };
  const homePhase: PitchPhase = { zone: scoring ? "box" : zoneNear(shape, "home"), step: index + 1, hasBall: scoring ? frame.home : frame.bx >= 48, loose: scoring };
  const awayPhase: PitchPhase = { zone: scoring ? "box" : zoneNear(shape, "away"), step: index + 1, hasBall: scoring ? !frame.home : frame.bx < 48, loose: scoring };
  const pin = scoring ? null : frame.actorId;
  const home = placeSquad(homeXI ?? [], homeFormation, "home", homePlan, shape, pin, homePhase);
  const away = placeSquad(awayXI ?? [], awayFormation, "away", awayPlan, shape, pin, awayPhase);
  spread([...home, ...away], new Set(pin ? [pin] : []));
  return { home, away };
}

function zoneNear(ball: { x: number; y: number }, side: "home" | "away"): Zone {
  const depth = side === "home" ? ball.x : 100 - ball.x;
  if (depth > 78) return "box";
  if (depth > 64) return "attack";
  if (depth > 50) return "wing";
  if (depth > 34) return "middle";
  return "own";
}

function placeSquad(
  ids: readonly string[],
  formation: FormationId,
  side: "home" | "away",
  plan: MatchPlan,
  ball: { x: number; y: number },
  holderId: string | null,
  phase: PitchPhase,
) {
  const slots = formationSlots(formation);
  const members = ids
    .map((id, slotIndex) => ({ id, slotIndex, out: id === "", role: slots[slotIndex]?.role ?? "CM" }))
    .filter((member) => member.id);
  return placeTeam(members, formation, side, plan, ball, holderId, false, phase).map((token) => ({ ...token, fatigue: 0, injured: false }));
}
