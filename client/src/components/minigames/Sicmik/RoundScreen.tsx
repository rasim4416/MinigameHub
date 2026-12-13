import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Lock, Send } from "lucide-react";
import {
  SICMIK_FAKE_MAX_LENGTH,
  SICMIK_POINTS,
  type SicmikErrorCode,
  type SicmikRoomState,
} from "@shared/sicmik";
import Leaderboard from "./Leaderboard";
import { People, TimerBar, optionLetter, useCountdown, type Countdown } from "./ui";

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
  const round = room.round;
  if (!round) return null;
  const category = room.categories.find((c) => c.id === round.categoryId);

  return (
    <div className="sc-screen sc-round">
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

        <div className="sc-question">
          <span className="sc-question__eyebrow">{PHASE_TITLES[room.phase]}</span>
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
        {room.phase === "reveal" && <RevealPanel room={room} countdown={countdown} onNext={onNext} />}
      </section>

      <Leaderboard room={room} />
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

function RevealPanel({
  room,
  countdown,
  onNext,
}: {
  room: SicmikRoomState;
  countdown: Countdown | null;
  onNext: () => void;
}) {
  const round = room.round!;
  const options = round.options ?? [];
  const isHost = room.hostId === room.youId;
  const isLast = round.number >= round.total;
  const myDelta = round.deltas?.[room.youId] ?? 0;
  const picked = options.find((o) => o.id === round.yourVote);
  const victims = options.find((o) => o.mine)?.voters ?? [];

  const nobodyWrote = options.length <= 1;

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
    <div className="sc-panel sc-reveal">
      <div className={`sc-verdict is-${tone}`}>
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

      <div className="sc-options sc-options--reveal">
        {options.map((o, i) => {
          const voters = o.voters ?? [];
          const kind = o.correct ? "is-correct" : "is-fake";
          const points =
            voters.length === 0
              ? 0
              : o.correct
                ? SICMIK_POINTS.correct
                : voters.length * SICMIK_POINTS.perFooled;
          return (
            <div
              key={o.id}
              className={`sc-option is-revealed ${kind}${o.id === round.yourVote ? " is-picked" : ""}${o.mine ? " is-mine" : ""}`}
              style={{ "--i": i } as CSSProperties}
            >
              <span className="sc-option__letter">{optionLetter(i)}</span>
              <span className="sc-option__body">
                <span className="sc-option__text">{o.text}</span>
                <span className="sc-option__meta">
                  {o.correct ? (
                    <span className="sc-badge sc-badge--truth">Gerçek cevap</span>
                  ) : (
                    <>
                      Yazan: <People people={o.authors ?? []} />
                    </>
                  )}
                  {o.id === round.yourVote && (
                    <span className="sc-option__tag sc-option__tag--pick">Seçimin</span>
                  )}
                </span>
                {voters.length > 0 && (
                  <span className="sc-option__voters">
                    {o.correct ? "Bilenler" : "Sıçanlar"}: <People people={voters} />
                  </span>
                )}
              </span>
              {points > 0 && <span className="sc-option__points">+{points}</span>}
            </div>
          );
        })}
      </div>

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
    </div>
  );
}
