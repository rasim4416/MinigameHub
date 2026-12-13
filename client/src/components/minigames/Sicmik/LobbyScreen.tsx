import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Copy, Crown, Link2, Lock, Play, Settings2, WifiOff } from "lucide-react";
import {
  SICMIK_MAX_PLAYERS,
  SICMIK_MAX_ROUNDS,
  SICMIK_MIN_PLAYERS,
  SICMIK_MIN_ROUNDS,
  SICMIK_VOTE_SECONDS_OPTIONS,
  SICMIK_WRITE_SECONDS_OPTIONS,
  type SicmikRoomState,
  type SicmikSettings,
} from "@shared/sicmik";
import { Avatar, copyText } from "./ui";

interface LobbyScreenProps {
  room: SicmikRoomState;
  onSettings: (patch: Partial<SicmikSettings>) => boolean;
  onReady: (ready: boolean) => void;
  onStart: () => void;
}

function RoundsSlider({
  value,
  locked,
  onChange,
}: {
  value: number;
  locked: boolean;
  onChange: (rounds: number) => boolean;
}) {
  const [draft, setDraft] = useState(value);
  // While dragging, the server echoes values we have already moved past.
  const pending = useRef<number | null>(null);

  useEffect(() => {
    if (pending.current !== null && pending.current !== value && !locked) return;
    pending.current = null;
    setDraft(value);
  }, [value, locked]);

  const pick = (next: number) => {
    if (next === draft) return;
    if (!onChange(next)) return;
    pending.current = next;
    setDraft(next);
  };

  const fill = (draft - SICMIK_MIN_ROUNDS) / (SICMIK_MAX_ROUNDS - SICMIK_MIN_ROUNDS);
  return (
    <div className="sc-setting">
      <div className="sc-setting__head">
        <label htmlFor="sc-rounds" className="sc-label">
          Tur sayısı
        </label>
        <span className="sc-setting__value">{draft} tur</span>
      </div>
      <input
        id="sc-rounds"
        type="range"
        className="sc-range"
        min={SICMIK_MIN_ROUNDS}
        max={SICMIK_MAX_ROUNDS}
        step={1}
        value={draft}
        disabled={locked}
        aria-valuetext={`${draft} tur`}
        style={{ "--p": fill } as CSSProperties}
        onChange={(e) => pick(Number(e.target.value))}
      />
      <div className="sc-range__scale" aria-hidden>
        <span>{SICMIK_MIN_ROUNDS}</span>
        <span>{SICMIK_MAX_ROUNDS}</span>
      </div>
    </div>
  );
}

function SettingRow({
  label,
  options,
  value,
  unit,
  locked,
  onPick,
}: {
  label: string;
  options: readonly number[];
  value: number;
  unit?: string;
  locked: boolean;
  onPick: (value: number) => void;
}) {
  return (
    <div className="sc-setting">
      <span className="sc-label">{label}</span>
      <div className="sc-seg" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={option === value}
            className={option === value ? "is-on" : ""}
            disabled={locked}
            onClick={() => onPick(option)}
          >
            {option}
            {unit && <small>{unit}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function LobbyScreen({ room, onSettings, onReady, onStart }: LobbyScreenProps) {
  const me = room.players.find((p) => p.id === room.youId);
  const isHost = room.hostId === room.youId;
  const notReady = room.players.filter((p) => !p.ready).length;
  const enoughPlayers = room.players.length >= SICMIK_MIN_PLAYERS;
  const canStart = isHost && enoughPlayers && notReady === 0;
  const category = room.categories.find((c) => c.id === room.settings.categoryId);
  const inviteLink = `${window.location.origin}${window.location.pathname}?kod=${room.code}`;

  return (
    <div className="sc-screen sc-lobby">
      <section className="sc-lobby__main">
        <div className="sc-card sc-code">
          <div className="sc-code__info">
            <span className="sc-label">Oda kodu</span>
            <strong className="sc-code__value" aria-label={`Oda kodu ${room.code.split("").join(" ")}`}>
              {room.code}
            </strong>
            <span className="sc-hint">Arkadaşların “Lobi Bul” ekranında bu kodu girerek katılabilir.</span>
          </div>
          <div className="sc-code__actions">
            <button type="button" className="sc-btn sc-btn--small" onClick={() => copyText(room.code, "Oda kodu kopyalandı")}>
              <Copy size={14} /> Kodu kopyala
            </button>
            <button type="button" className="sc-btn sc-btn--small" onClick={() => copyText(inviteLink, "Davet linki kopyalandı")}>
              <Link2 size={14} /> Davet linki
            </button>
          </div>
        </div>

        <div className="sc-card">
          <div className="sc-card__head">
            <h3>Oyuncular</h3>
            <span className="sc-count">
              {room.players.length}/{SICMIK_MAX_PLAYERS}
            </span>
          </div>
          <ul className="sc-seats">
            {Array.from({ length: SICMIK_MAX_PLAYERS }, (_, i) => {
              const p = room.players[i];
              if (!p) {
                return (
                  <li key={`empty-${i}`} className="sc-seat is-empty">
                    <span className="sc-seat__ghost" aria-hidden />
                    <span className="sc-seat__name">Oyuncu bekleniyor…</span>
                  </li>
                );
              }
              const isMe = p.id === room.youId;
              return (
                <li
                  key={p.id}
                  className={`sc-seat${isMe ? " is-me" : ""}${p.connected ? "" : " is-offline"}`}
                >
                  <Avatar name={p.name} color={p.color} avatar={p.avatar} size={40} dim={!p.connected} />
                  <span className="sc-seat__body">
                    <span className="sc-seat__name">
                      {p.name}
                      {isMe && <em> (sen)</em>}
                    </span>
                    <span className="sc-seat__tags">
                      {p.isHost && (
                        <span className="sc-tag sc-tag--host">
                          <Crown size={11} /> Oda sahibi
                        </span>
                      )}
                      {!p.connected && (
                        <span className="sc-tag sc-tag--off">
                          <WifiOff size={11} /> Bağlantı koptu
                        </span>
                      )}
                    </span>
                  </span>
                  <span key={String(p.ready)} className={`sc-ready${p.ready ? " is-on" : ""}`}>
                    {p.ready ? (
                      <>
                        <Check size={13} /> Hazır
                      </>
                    ) : (
                      "Bekliyor"
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <aside className="sc-lobby__side">
        <div className="sc-card">
          <div className="sc-card__head">
            <h3>
              <Settings2 size={15} /> Oda ayarları
            </h3>
            {!isHost && (
              <span className="sc-lock">
                <Lock size={11} /> Sadece oda sahibi
              </span>
            )}
          </div>
          <div className="sc-settings">
            <RoundsSlider
              value={room.settings.rounds}
              locked={!isHost}
              onChange={(rounds) => onSettings({ rounds })}
            />
            <SettingRow
              label="Sahte cevap yazma süresi"
              options={SICMIK_WRITE_SECONDS_OPTIONS}
              value={room.settings.writeSeconds}
              unit="sn"
              locked={!isHost}
              onPick={(writeSeconds) => onSettings({ writeSeconds })}
            />
            <SettingRow
              label="Cevap seçme süresi"
              options={SICMIK_VOTE_SECONDS_OPTIONS}
              value={room.settings.voteSeconds}
              unit="sn"
              locked={!isHost}
              onPick={(voteSeconds) => onSettings({ voteSeconds })}
            />
            <div className="sc-setting">
              <span className="sc-label">Soru kategorisi</span>
              <div className="sc-cats" role="radiogroup" aria-label="Soru kategorisi">
                {room.categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={c.id === room.settings.categoryId}
                    className={`sc-cat${c.id === room.settings.categoryId ? " is-on" : ""}`}
                    disabled={!isHost}
                    onClick={() => onSettings({ categoryId: c.id })}
                  >
                    <span className="sc-cat__emoji" aria-hidden>
                      {c.emoji}
                    </span>
                    <span className="sc-cat__label">{c.label}</span>
                    <span className="sc-cat__count">{c.questionCount} soru</span>
                  </button>
                ))}
              </div>
              {category && category.questionCount < room.settings.rounds && (
                <p className="sc-hint sc-hint--warn">
                  {category.questionCount === 0
                    ? "Bu kategoride henüz soru yok."
                    : `Bu kategoride ${category.questionCount} soru var; oyun ${category.questionCount} tur sürecek.`}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="sc-card sc-go">
          {isHost ? (
            <>
              <button
                type="button"
                className={`sc-btn sc-btn--primary sc-btn--big${canStart ? " is-go" : ""}`}
                disabled={!canStart}
                onClick={onStart}
              >
                <Play size={18} fill="currentColor" /> Oyunu başlat
              </button>
              <p className={`sc-hint${canStart ? " sc-hint--good" : ""}`}>
                {!enoughPlayers
                  ? `Başlamak için en az ${SICMIK_MIN_PLAYERS} oyuncu gerekli.`
                  : notReady > 0
                    ? `${notReady} oyuncu henüz hazır değil.`
                    : "Herkes hazır, başlatabilirsin!"}
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`sc-btn sc-btn--big ${me?.ready ? "sc-btn--ready" : "sc-btn--primary"}`}
                aria-pressed={me?.ready ?? false}
                onClick={() => onReady(!me?.ready)}
              >
                {me?.ready ? (
                  <>
                    <Check size={18} /> Hazırsın
                  </>
                ) : (
                  "Hazırım"
                )}
              </button>
              <p className="sc-hint">
                {me?.ready
                  ? "Oda sahibinin oyunu başlatması bekleniyor. Vazgeçmek için tekrar tıkla."
                  : "Hazır olunca tıkla; herkes hazır olunca oda sahibi oyunu başlatır."}
              </p>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
