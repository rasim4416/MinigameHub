import { useRef, useState, type FormEvent } from "react";
import { DoorOpen, Drama, Globe2, LogIn, PenLine, Search, Trophy, Users } from "lucide-react";
import {
  SICMIK_CODE_LENGTH,
  SICMIK_MAX_PLAYERS,
  SICMIK_MIN_PLAYERS,
  SICMIK_NAME_MAX_LENGTH,
  SICMIK_POINTS,
  cleanRoomCode,
} from "@shared/sicmik";
import type { SocketStatus } from "./useSicmikSocket";

interface EntryScreenProps {
  name: string;
  onNameChange: (name: string) => void;
  initialCode: string;
  status: SocketStatus;
  busy: "create" | "join" | null;
  error: string | null;
  onCreate: () => void;
  onJoin: (code: string) => void;
}

export default function EntryScreen({
  name,
  onNameChange,
  initialCode,
  status,
  busy,
  error,
  onCreate,
  onJoin,
}: EntryScreenProps) {
  const [code, setCode] = useState(initialCode);
  const [nameMissing, setNameMissing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const connected = status === "open";
  const showNameError = nameMissing && !name.trim();

  const requireName = () => {
    if (name.trim()) return true;
    setNameMissing(true);
    nameRef.current?.focus();
    return false;
  };

  const create = () => {
    if (requireName()) onCreate();
  };

  const join = (event: FormEvent) => {
    event.preventDefault();
    if (requireName() && code.length === SICMIK_CODE_LENGTH) onJoin(code);
  };

  return (
    <div className="sc-screen sc-entry">
      <section className="sc-entry__hero">
        <span className="sc-logo" aria-hidden>
          💩
        </span>
        <h2 className="sc-title">Sıçmık</h2>
        <p className="sc-tagline">Arkadaşlarını sıçırt, sakın sen sıçma!</p>
        <div className="sc-chips">
          <span>
            <Users size={12} /> {SICMIK_MIN_PLAYERS}–{SICMIK_MAX_PLAYERS} oyuncu
          </span>
          <span>
            <Globe2 size={12} /> Online lobi
          </span>
          <span>
            <Drama size={12} /> Blöf & bilgi
          </span>
        </div>
        <ol className="sc-howto">
          <li>
            <PenLine size={16} aria-hidden />
            <span>
              <b>Soru gelir.</b> Herkes gizlice, diğerlerini kandıracak bir sahte cevap yazar.
            </span>
          </li>
          <li>
            <Search size={16} aria-hidden />
            <span>
              <b>Şıklar karışır.</b> Sahte cevaplar gerçeğiyle birlikte sunulur, herkes gerçeği arar.
            </span>
          </li>
          <li>
            <Trophy size={16} aria-hidden />
            <span>
              <b>Puanlar.</b> Gerçeği bulan +{SICMIK_POINTS.correct}, sahte cevabıyla birini
              sıçırtan her kurban için +{SICMIK_POINTS.perFooled} alır.
            </span>
          </li>
        </ol>
      </section>

      <section className="sc-entry__form">
        <div className="sc-card">
          <label htmlFor="sc-name" className="sc-label">
            Kullanıcı adın
          </label>
          <input
            id="sc-name"
            ref={nameRef}
            className={`sc-input${showNameError ? " is-invalid" : ""}`}
            value={name}
            maxLength={SICMIK_NAME_MAX_LENGTH}
            placeholder="Takma adını yaz"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={showNameError}
            onChange={(e) => {
              onNameChange(e.target.value);
              setNameMissing(false);
            }}
          />
          <p className={`sc-hint${showNameError ? " sc-hint--error" : ""}`}>
            {showNameError
              ? "Lobiye girmeden önce bir kullanıcı adı seçmelisin."
              : "Sadece bu oyun için geçici bir isim."}
          </p>
        </div>

        <div className="sc-entry__actions">
          <div className="sc-card sc-action">
            <span className="sc-action__icon" aria-hidden>
              <DoorOpen size={20} />
            </span>
            <h3>Lobi Kur</h3>
            <p>Yeni bir oda aç, oda kodunu arkadaşlarınla paylaş.</p>
            <button
              type="button"
              className="sc-btn sc-btn--primary"
              disabled={!connected || busy !== null}
              onClick={create}
            >
              {busy === "create" ? "Oda açılıyor…" : "Oda oluştur"}
            </button>
          </div>

          <form className="sc-card sc-action" onSubmit={join}>
            <span className="sc-action__icon" aria-hidden>
              <LogIn size={20} />
            </span>
            <h3>Lobi Bul</h3>
            <p>Arkadaşının paylaştığı oda kodunu gir.</p>
            <div className="sc-join">
              <input
                className="sc-input sc-input--code"
                value={code}
                onChange={(e) => setCode(cleanRoomCode(e.target.value))}
                placeholder="KOD"
                maxLength={SICMIK_CODE_LENGTH}
                aria-label="Oda kodu"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="submit"
                className="sc-btn"
                disabled={!connected || busy !== null || code.length !== SICMIK_CODE_LENGTH}
              >
                {busy === "join" ? "Giriliyor…" : "Katıl"}
              </button>
            </div>
          </form>
        </div>

        {error && (
          <p className="sc-error" role="alert">
            {error}
          </p>
        )}
        {!connected && (
          <p className="sc-status">
            <span className="sc-dot" /> Sunucuya bağlanılıyor…
          </p>
        )}
      </section>
    </div>
  );
}
