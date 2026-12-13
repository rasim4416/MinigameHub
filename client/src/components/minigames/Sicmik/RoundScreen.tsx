import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  type Ref,
} from "react";
import { ArrowRight, FastForward, Lock, Send } from "lucide-react";
import {
  SICMIK_FAKE_MAX_LENGTH,
  SICMIK_POINTS,
  type SicmikErrorCode,
  type SicmikOptionView,
  type SicmikRoomState,
} from "@shared/sicmik";
import Leaderboard from "./Leaderboard";
import { ConfettiBurst, PoopRain } from "./effects";
import {
  BEAT_CUES,
  creditedPoints,
  revealStageAt,
  revealTimeline,
  type RevealStage,
  type RevealTimeline,
} from "./reveal";
import {
  People,
  Person,
  TimerBar,
  optionLetter,
  useCountdown,
  usePrefersReducedMotion,
  type Countdown,
} from "./ui";

export interface FakeRejection {
  code: SicmikErrorCode;
  message: string;
}

interface RoundScreenProps {
  room: SicmikRoomState;
  fakeError: FakeRejection | null;
  onFakeErrorClear: () => void;
  onSubmitFake: (text: string) => boolean;
  onVote: (optionId: string) => boolean;
  onNext: () => void;
}

/** A draft still in the box this close to the deadline is sent automatically. */
const AUTO_SUBMIT_MS = 700;

const PHASE_TITLES: Partial<Record<SicmikRoomState["phase"], string>> = {
  writing: "Sahte cevap zamanı",
  voting: "Gerçeği bul",
  reveal: "Sonuçlar",
};

interface RevealShow {
  timeline: RevealTimeline;
  elapsed: number;
  stage: RevealStage;
  /** Points shown so far this round, by player id. */
  credited: Record<string, number>;
  skip: () => void;
}

/** Plays the reveal phase as a show, driven by the server's phase clock so everyone sees the same moment. */
function useRevealShow(room: SicmikRoomState, countdown: Countdown | null): RevealShow | null {
  const round = room.phase === "reveal" ? room.round : null;
  const options = round?.options;
  const timeline = useMemo(() => (options ? revealTimeline(options) : null), [options]);
  const [skippedRound, setSkippedRound] = useState<number | null>(null);
  const furthest = useRef({ round: 0, elapsed: 0 });
  if (!round || !timeline) return null;

  let elapsed = countdown ? countdown.elapsedMs : timeline.summaryAt;
  if (skippedRound === round.number) elapsed = Math.max(elapsed, timeline.summaryAt);
  // A re-synced countdown can step back a tick; nothing already shown should disappear.
  if (furthest.current.round === round.number) elapsed = Math.max(elapsed, furthest.current.elapsed);
  furthest.current = { round: round.number, elapsed };

  return {
    timeline,
    elapsed,
    stage: revealStageAt(timeline, elapsed),
    credited: creditedPoints(timeline, elapsed),
    skip: () => setSkippedRound(round.number),
  };
}

function Progress({ done, total, verb }: { done: number; total: number; verb: string }) {
  return (
    <p className="sc-progress">
      <span className="sc-progress__dots" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i < done ? "is-on" : ""} />
        ))}
      </span>
      {done}/{total} oyuncu {verb}
    </p>
  );
}

export default function RoundScreen({
  room,
  fakeError,
  onFakeErrorClear,
  onSubmitFake,
  onVote,
  onNext,
}: RoundScreenProps) {
  const countdown = useCountdown(room.timer);
  const show = useRevealShow(room, countdown);
  const round = room.round;
  if (!round) return null;
  const category = room.categories.find((c) => c.id === round.categoryId);
  const mustAct =
    (room.phase === "writing" && round.yourFake === null) ||
    (room.phase === "voting" && round.yourVote === null && (round.options ?? []).some((o) => !o.mine));
  const urgent = mustAct && countdown !== null && countdown.seconds <= 5;

  return (
    <div className={`sc-screen sc-round${urgent ? " is-urgent" : ""}`}>
      <section className="sc-round__main">
        <div className="sc-round__bar">
          <span className="sc-round__num">
            Tur <b>{round.number}</b>/{round.total}
          </span>
          {category && (
            <span className="sc-chip">
              {category.emoji} {category.label}
            </span>
          )}
          <TimerBar countdown={countdown} />
        </div>

        <div key={round.number} className="sc-question" data-round={round.number}>
          <span key={room.phase} className="sc-question__eyebrow">
            {PHASE_TITLES[room.phase]}
          </span>
          <p className="sc-question__text">{round.prompt}</p>
        </div>

        {room.phase === "writing" && (
          <WritingPanel
            key={`write-${round.number}`}
            room={room}
            countdown={countdown}
            error={fakeError}
            onErrorClear={onFakeErrorClear}
            onSubmit={onSubmitFake}
          />
        )}
        {room.phase === "voting" && (
          <VotingPanel key={`vote-${round.number}`} room={room} onVote={onVote} />
        )}
        {room.phase === "reveal" && show && (
          <RevealPanel key={`reveal-${round.number}`} room={room} show={show} countdown={countdown} onNext={onNext} />
        )}
      </section>

      <Leaderboard room={room} credited={show?.credited ?? null} />
    </div>
  );
}

function WritingPanel({
  room,
  countdown,
  error,
  onErrorClear,
  onSubmit,
}: {
  room: SicmikRoomState;
  countdown: Countdown | null;
  error: FakeRejection | null;
  onErrorClear: () => void;
  onSubmit: (text: string) => boolean;
}) {
  const round = room.round!;
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const autoSent = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const submitted = round.yourFake !== null;
  const done = room.players.filter((p) => p.submitted).length;
  const foundTruth = error?.code === "ANSWER_TOO_CLOSE";

  useEffect(() => {
    if (error) setSending(false);
  }, [error]);

  useEffect(() => {
    if (!error || sending) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [error, sending]);

  useEffect(() => {
    if (submitted || sending || autoSent.current || !draft.trim()) return;
    if (!countdown || countdown.remainingMs > AUTO_SUBMIT_MS) return;
    autoSent.current = true;
    onErrorClear();
    if (onSubmit(draft)) setSending(true);
  }, [countdown, draft, submitted, sending, onErrorClear, onSubmit]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || submitted || sending) return;
    onErrorClear();
    if (onSubmit(draft)) setSending(true);
  };

  if (submitted) {
    return (
      <div className="sc-panel sc-locked">
        <span className="sc-locked__icon" aria-hidden>
          <Lock size={16} />
        </span>
        <div className="sc-locked__body">
          <span className="sc-label">Sıçırtma cevabın hazır</span>
          <p className="sc-locked__text">“{round.yourFake}”</p>
        </div>
        <Progress done={done} total={room.players.length} verb="yazdı" />
      </div>
    );
  }

  return (
    <form className="sc-panel sc-write" onSubmit={submit}>
      <label htmlFor="sc-fake" className="sc-label">
        Sıçırtma cevabını yaz
      </label>
      <p className="sc-hint">
        Diğerlerini kandıracak, inandırıcı bir yanlış cevap yaz. Bunu sadece sen görüyorsun.
      </p>
      <div className="sc-write__row">
        <input
          ref={inputRef}
          id="sc-fake"
          className={`sc-input sc-input--big sc-input--lower${error ? (foundTruth ? " is-found" : " is-invalid") : ""}`}
          value={draft}
          maxLength={SICMIK_FAKE_MAX_LENGTH}
          placeholder="Sahte cevabın…"
          autoComplete="off"
          autoCapitalize="none"
          autoFocus
          disabled={sending}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) onErrorClear();
          }}
        />
        <button type="submit" className="sc-btn sc-btn--primary" disabled={!draft.trim() || sending}>
          <Send size={16} /> Gönder
        </button>
      </div>
      {error && (
        <p className={foundTruth ? "sc-note" : "sc-error"} role="alert">
          {error.message}
        </p>
      )}
      <Progress done={done} total={room.players.length} verb="yazdı" />
    </form>
  );
}

function VotingPanel({ room, onVote }: { room: SicmikRoomState; onVote: (optionId: string) => boolean }) {
  const round = room.round!;
  const [pending, setPending] = useState<string | null>(null);
  const chosen = round.yourVote ?? pending;
  const done = room.players.filter((p) => p.voted).length;

  return (
    <div className="sc-panel">
      <div className="sc-panel__head">
        <span className="sc-label">Hangisi gerçek?</span>
        <span className="sc-hint">
          {chosen ? "Seçimin kilitlendi, diğerleri bekleniyor." : "Arkadaşlarının sahte cevaplarına kanma!"}
        </span>
      </div>
      <div className="sc-options">
        {(round.options ?? []).map((o, i) => (
          <button
            key={o.id}
            type="button"
            className={`sc-option${o.mine ? " is-mine" : ""}${chosen === o.id ? " is-picked" : ""}`}
            style={{ "--i": i } as CSSProperties}
            disabled={o.mine || chosen !== null}
            onClick={() => {
              if (onVote(o.id)) setPending(o.id);
            }}
          >
            <span className="sc-option__letter">{optionLetter(i)}</span>
            <span className="sc-option__text">{o.text}</span>
            {o.mine && <span className="sc-option__tag">Senin cevabın</span>}
            {chosen === o.id && <span className="sc-option__tag sc-option__tag--pick">Seçimin</span>}
          </button>
        ))}
      </div>
      <Progress done={done} total={room.players.length} verb="seçti" />
    </div>
  );
}

type Effect = { id: string; kind: "poop" | "confetti" | "burst"; from: DOMRect | null };

/** How far an option is into its own reveal: not yet, mid-beat (ms into it), or fully shown. */
type CardMoment = { kind: "hidden" } | { kind: "spot"; t: number } | { kind: "shown" };

function cardMoment(option: SicmikOptionView, timeline: RevealTimeline, stage: RevealStage): CardMoment {
  if (stage.kind === "summary" || stage.kind === "rest") return { kind: "shown" };
  const index = timeline.beats.findIndex((b) => b.option.id === option.id);
  if (stage.kind === "intro" || index === -1 || index > stage.index) return { kind: "hidden" };
  return index === stage.index ? { kind: "spot", t: stage.elapsed } : { kind: "shown" };
}

function names(people: { name: string }[]) {
  return people.map((p) => p.name).join(", ");
}

function stageCaption(
  room: SicmikRoomState,
  timeline: RevealTimeline,
  stage: RevealStage,
  nobodyWrote: boolean,
): { text: string; tone: "info" | "good" | "bad" } {
  const round = room.round!;
  if (stage.kind === "intro") {
    return { text: nobodyWrote ? "Bu tur kimse sahte cevap yazmadı…" : "🥁 Bakalım kim kime sıçırttı…", tone: "info" };
  }
  if (stage.kind !== "beat") {
    const untouched = (round.options ?? []).some((o) => !o.correct && (o.voters?.length ?? 0) === 0);
    return { text: untouched ? "Kimsenin kanmadığı cevaplar…" : "Puanlar yazılıyor…", tone: "info" };
  }

  const { option } = timeline.beats[stage.index];
  const t = stage.elapsed;
  const pickers = option.voters ?? [];
  const iPicked = option.id === round.yourVote;
  if (option.correct) {
    if (t < BEAT_CUES.stamp) return { text: "Peki gerçek cevap neydi?", tone: "info" };
    if (nobodyWrote) return { text: "İşte gerçek cevap!", tone: "info" };
    if (iPicked) return { text: `Gerçeği buldun! +${SICMIK_POINTS.correct} 🎯`, tone: "good" };
    if (pickers.length === 0) return { text: "Gerçeği kimse bulamadı! 🤷", tone: "info" };
    return { text: `${pickers.length} kişi gerçeği buldu.`, tone: "info" };
  }
  if (t < BEAT_CUES.stamp) return { text: "Bu cevabı seçenler…", tone: "info" };
  if (iPicked) {
    return { text: pickers.length > 1 ? `Sen dahil ${pickers.length} kişi sıçtı! 💩` : "Sıçtın! 💩", tone: "bad" };
  }
  if (option.mine) {
    if (t < BEAT_CUES.credit) return { text: "Bu cevap tanıdık geldi mi? 😏", tone: "info" };
    const points = pickers.length * SICMIK_POINTS.perFooled;
    return { text: `Senin cevabın! ${pickers.length} kişiyi sıçırttın, +${points} 🎉`, tone: "good" };
  }
  if (t < BEAT_CUES.credit) {
    return { text: pickers.length > 1 ? `${pickers.length} kişi sıçtı!` : `${pickers[0]?.name} sıçtı!`, tone: "info" };
  }
  return { text: `Sıçırtan: ${names(option.authors ?? [])}`, tone: "info" };
}

function RevealPanel({
  room,
  show,
  countdown,
  onNext,
}: {
  room: SicmikRoomState;
  show: RevealShow;
  countdown: Countdown | null;
  onNext: () => void;
}) {
  const round = room.round!;
  const options = round.options ?? [];
  const { timeline, elapsed, stage } = show;
  const isHost = room.hostId === room.youId;
  const isLast = round.number >= round.total;
  const nobodyWrote = options.length <= 1;
  const atSummary = stage.kind === "summary";
  const spotId = stage.kind === "beat" ? timeline.beats[stage.index].option.id : null;
  const reduced = usePrefersReducedMotion();
  const cards = useRef(new Map<string, HTMLElement>());
  const verdictRef = useRef<HTMLDivElement>(null);
  const skippedHere = useRef(false);
  const [effects, setEffects] = useState<Effect[]>([]);
  const fired = useRef<Set<string> | null>(null);

  // Your own big moments: the fake you picked gets stamped, the truth you found
  // gets stamped, or your fake's points land.
  const cues = useMemo(() => {
    const list: Array<{ id: string; at: number; kind: Effect["kind"]; optionId: string }> = [];
    for (const { option, start } of timeline.beats) {
      if (option.id === round.yourVote) {
        list.push({
          id: `vote-${option.id}`,
          at: start + BEAT_CUES.stamp,
          kind: option.correct ? "confetti" : "poop",
          optionId: option.id,
        });
      }
      if (option.mine) {
        list.push({ id: `fake-${option.id}`, at: start + BEAT_CUES.credit, kind: "burst", optionId: option.id });
      }
    }
    return list.sort((a, b) => a.at - b.at);
  }, [timeline, round.yourVote]);

  useEffect(() => {
    const due = cues.filter((c) => elapsed >= c.at && !fired.current?.has(c.id));
    if (fired.current === null) {
      // Opened mid-show (refresh, reconnect): moments that already passed stay quiet.
      fired.current = new Set(due.map((c) => c.id));
      return;
    }
    if (due.length === 0) return;
    for (const c of due) fired.current.add(c.id);
    if (reduced) return;
    // After "Atla" several cues come due at once; only the latest one plays.
    const cue = due[due.length - 1];
    const from = cards.current.get(cue.optionId)?.getBoundingClientRect() ?? null;
    setEffects((list) => [...list, { id: cue.id, kind: cue.kind, from }]);
  }, [cues, elapsed, reduced]);

  useEffect(() => {
    if (!spotId) return;
    cards.current.get(spotId)?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [spotId, reduced]);

  useEffect(() => {
    if (!atSummary) return;
    const verdict = verdictRef.current;
    // "Atla" unmounts itself; hand its focus to the verdict that replaces it.
    if (skippedHere.current) verdict?.focus({ preventScroll: true });
    verdict?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [atSummary, reduced]);

  const clearEffect = (id: string) => setEffects((list) => list.filter((e) => e.id !== id));

  return (
    <div className="sc-panel sc-reveal">
      {atSummary ? (
        <Verdict boxRef={verdictRef} room={room} nobodyWrote={nobodyWrote} />
      ) : (
        <StageBar
          caption={stageCaption(room, timeline, stage, nobodyWrote)}
          onSkip={() => {
            skippedHere.current = true;
            show.skip();
          }}
        />
      )}

      <div className={`sc-options sc-options--reveal${spotId ? " has-spot" : ""}`}>
        {options.map((o, i) => (
          <RevealCard
            key={o.id}
            option={o}
            index={i}
            moment={cardMoment(o, timeline, stage)}
            pickedByMe={o.id === round.yourVote}
            nobodyWrote={nobodyWrote}
            cardRef={(el) => {
              if (el) cards.current.set(o.id, el);
              else cards.current.delete(o.id);
            }}
          />
        ))}
      </div>

      {atSummary && (
        <div className="sc-reveal__foot">
          <span className="sc-hint">
            {isLast ? "Final skorları" : "Sonraki tur"}{" "}
            {countdown ? `${countdown.seconds} sn içinde` : "birazdan"}
          </span>
          {isHost && (
            <button type="button" className="sc-btn sc-btn--primary" onClick={onNext}>
              {isLast ? "Sonuçları gör" : "Sonraki tur"} <ArrowRight size={16} />
            </button>
          )}
        </div>
      )}

      {effects.map((e) =>
        e.kind === "poop" ? (
          <PoopRain key={e.id} onDone={() => clearEffect(e.id)} />
        ) : (
          <ConfettiBurst
            key={e.id}
            from={e.from}
            pieces={e.kind === "confetti" ? 170 : 90}
            onDone={() => clearEffect(e.id)}
          />
        ),
      )}
    </div>
  );
}

function StageBar({
  caption,
  onSkip,
}: {
  caption: { text: string; tone: "info" | "good" | "bad" };
  onSkip: () => void;
}) {
  return (
    <div className="sc-stage">
      <p className="sc-stage__caption" aria-live="polite">
        <span key={caption.text} className={`sc-stage__text is-${caption.tone}`}>
          {caption.text}
        </span>
      </p>
      <button type="button" className="sc-btn sc-btn--small sc-stage__skip" onClick={onSkip}>
        Atla <FastForward size={13} />
      </button>
    </div>
  );
}

function RevealCard({
  option: o,
  index,
  moment,
  pickedByMe,
  nobodyWrote,
  cardRef,
}: {
  option: SicmikOptionView;
  index: number;
  moment: CardMoment;
  pickedByMe: boolean;
  nobodyWrote: boolean;
  cardRef: (el: HTMLDivElement | null) => void;
}) {
  const pickers = o.voters ?? [];
  const t = moment.kind === "spot" ? moment.t : moment.kind === "shown" ? Infinity : -Infinity;
  const pickersIn = pickers.filter((_, i) => t >= BEAT_CUES.pickers + i * BEAT_CUES.pickerGap);
  const stamped = t >= BEAT_CUES.stamp;
  const credited = t >= BEAT_CUES.credit;
  const fooled = !o.correct && pickers.length > 0;
  const points = o.correct ? SICMIK_POINTS.correct : pickers.length * SICMIK_POINTS.perFooled;

  const classes = ["sc-option", "is-revealed"];
  if (o.mine) classes.push("is-mine");
  if (pickedByMe) classes.push("is-picked");
  if (moment.kind === "spot") classes.push("is-spot");
  if (stamped) classes.push(o.correct ? "is-correct" : fooled ? "is-fooled" : "is-fake");
  if (moment.kind === "spot" && stamped) classes.push("is-thud");

  let stamp: ReactNode = null;
  if (stamped && (o.correct || fooled)) {
    stamp = (
      <span className={`sc-stamp ${o.correct ? "is-truth" : "is-fake"}`} aria-hidden>
        {o.correct ? "GERÇEK!" : pickers.length > 1 ? "SIÇTILAR!" : "SIÇTI!"}
      </span>
    );
  }

  return (
    <div ref={cardRef} className={classes.join(" ")} style={{ "--i": index } as CSSProperties}>
      <span className="sc-option__letter">{optionLetter(index)}</span>
      <span className="sc-option__body">
        <span className="sc-option__text">{o.text}</span>
        <span className="sc-option__meta">
          {stamped && o.correct && <span className="sc-badge sc-badge--truth">Gerçek cevap</span>}
          {stamped && !o.correct && (credited || !fooled) && (
            <span className="sc-option__author">
              {fooled ? "Sıçırtan" : "Yazan"}: <People people={o.authors ?? []} />
            </span>
          )}
          {o.mine && !stamped && <span className="sc-option__tag">Senin cevabın</span>}
          {pickedByMe && <span className="sc-option__tag sc-option__tag--pick">Seçimin</span>}
        </span>
        {pickersIn.length > 0 && (
          <span className="sc-option__voters">
            {stamped ? (o.correct ? "Bilenler" : "Sıçanlar") : "Seçenler"}:{" "}
            <span className="sc-people">
              {pickersIn.map((p) => (
                <Person key={p.id} person={p} />
              ))}
            </span>
          </span>
        )}
        {o.correct && credited && pickers.length === 0 && !nobodyWrote && (
          <span className="sc-option__voters">Kimse bulamadı</span>
        )}
      </span>
      {credited && pickers.length > 0 && <span className="sc-option__points">+{points}</span>}
      {stamp}
    </div>
  );
}

function Verdict({
  boxRef,
  room,
  nobodyWrote,
}: {
  boxRef: Ref<HTMLDivElement>;
  room: SicmikRoomState;
  nobodyWrote: boolean;
}) {
  const round = room.round!;
  const options = round.options ?? [];
  const myDelta = round.deltas?.[room.youId] ?? 0;
  const picked = options.find((o) => o.id === round.yourVote);
  const victims = options.find((o) => o.mine)?.voters ?? [];

  let tone: "good" | "bad" | "meh";
  let headline: string;
  let detail: ReactNode;
  if (nobodyWrote) {
    tone = "meh";
    headline = "Kimse sahte cevap yazmadı";
    detail = "Bu tur seçim yapılmadı.";
  } else if (!picked) {
    tone = "meh";
    headline = "Seçim yapmadın";
    detail = "Bu tur gerçeği aramadın.";
  } else if (picked.correct) {
    tone = "good";
    headline = "Doğru bildin!";
    detail = `Gerçek cevabı buldun, +${SICMIK_POINTS.correct}.`;
  } else {
    tone = "bad";
    headline = "Sıçtın!";
    detail = (
      <>
        Bu cevabı <People people={picked.authors ?? []} /> yazmıştı.
      </>
    );
  }

  const foolLine: ReactNode = nobodyWrote ? null : round.yourFake === null ? (
    "Bu tur sahte cevap yazmadın."
  ) : victims.length > 0 ? (
    <>
      <b>{victims.length} kişiyi sıçırttın:</b> <People people={victims} />
    </>
  ) : (
    "Sahte cevabın kimseyi kandıramadı."
  );

  return (
    <div ref={boxRef} className={`sc-verdict is-${tone}`} tabIndex={-1}>
      <span className="sc-verdict__emoji" aria-hidden>
        {tone === "good" ? "🎯" : tone === "bad" ? "💩" : "🤷"}
      </span>
      <span className="sc-verdict__text">
        <strong>{headline}</strong>
        <span>{detail}</span>
        {foolLine && <span>{foolLine}</span>}
      </span>
      <span className={`sc-verdict__delta${myDelta > 0 ? " is-plus" : ""}`}>+{myDelta}</span>
    </div>
  );
}
