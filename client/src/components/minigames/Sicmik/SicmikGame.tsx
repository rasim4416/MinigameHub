import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ChevronLeft, LogOut, Wifi, WifiOff } from "lucide-react";
import {
  SICMIK_AVATARS,
  cleanRoomCode,
  isSicmikAvatar,
  type SicmikClientMessage,
  type SicmikErrorCode,
  type SicmikPhase,
  type SicmikRoomState,
  type SicmikServerMessage,
  type SicmikSettings,
} from "@shared/sicmik";
import { useSicmikSocket } from "./useSicmikSocket";
import EntryScreen from "./EntryScreen";
import LobbyScreen from "./LobbyScreen";
import RoundScreen, { type FakeRejection } from "./RoundScreen";
import FinalScreen from "./FinalScreen";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/jetbrains-mono/800.css";
import "./sicmik.css";

const NAME_KEY = "sicmik.name";
const AVATAR_KEY = "sicmik.avatar";
/** Per tab, so several tabs can play as different people and a refresh rejoins the room. */
const SESSION_KEY = "sicmik.session";

interface StoredSession {
  code: string;
  playerId: string;
  token: string;
}

function readSession(): StoredSession | null {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
    return parsed?.code && parsed?.playerId && parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

function readAvatar(): string {
  const saved = localStorage.getItem(AVATAR_KEY);
  if (isSicmikAvatar(saved)) return saved;
  const picked = SICMIK_AVATARS[Math.floor(Math.random() * SICMIK_AVATARS.length)];
  localStorage.setItem(AVATAR_KEY, picked);
  return picked;
}

function writeSession(session: StoredSession | null) {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // storage can be unavailable (private mode); the session just won't survive a refresh
  }
}

const PHASE_LABELS: Record<SicmikPhase, string> = {
  lobby: "Lobi",
  writing: "Sahte cevaplar yazılıyor",
  voting: "Gerçek cevap aranıyor",
  reveal: "Tur sonuçları",
  finished: "Oyun bitti",
};

const MID_ROUND: SicmikPhase[] = ["writing", "voting", "reveal"];

/** Shown under the answer box instead of as a toast. */
const FAKE_REJECTIONS: SicmikErrorCode[] = ["ANSWER_TOO_CLOSE", "ANSWER_TAKEN", "EMPTY_ANSWER"];

export default function SicmikGame() {
  const navigate = useNavigate();
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [avatar, setAvatar] = useState(readAvatar);
  const [session, setSession] = useState<StoredSession | null>(readSession);
  const [room, setRoom] = useState<SicmikRoomState | null>(null);
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [fakeError, setFakeError] = useState<FakeRejection | null>(null);
  const [replaced, setReplaced] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const initialCode = useMemo(
    () => cleanRoomCode(new URLSearchParams(window.location.search).get("kod") ?? ""),
    [],
  );

  // Socket callbacks read these synchronously, ahead of the next render.
  const sessionRef = useRef(session);
  const roomRef = useRef(room);
  const replacedRef = useRef(replaced);
  roomRef.current = room;
  replacedRef.current = replaced;

  const applySession = useCallback((next: StoredSession | null) => {
    sessionRef.current = next;
    writeSession(next);
    setSession(next);
  }, []);

  const forgetRoom = useCallback(() => {
    applySession(null);
    setRoom(null);
    setReplaced(false);
    setConfirmLeave(false);
  }, [applySession]);

  const handleMessage = (msg: SicmikServerMessage) => {
    switch (msg.type) {
      case "session":
        applySession({ code: msg.code, playerId: msg.playerId, token: msg.token });
        return;
      case "state":
        if (msg.state.youId !== sessionRef.current?.playerId) return;
        setRoom(msg.state);
        setBusy(null);
        setEntryError(null);
        setReplaced(false);
        return;
      case "error":
        setBusy(null);
        if (msg.code === "SESSION_EXPIRED") {
          forgetRoom();
          setEntryError(msg.message);
        } else if (msg.code === "SESSION_REPLACED") {
          setReplaced(true);
        } else if (FAKE_REJECTIONS.includes(msg.code)) {
          setFakeError({ code: msg.code, message: msg.message });
        } else if (!roomRef.current) {
          setEntryError(msg.message);
        } else {
          toast.error(msg.message);
        }
        return;
    }
  };

  const { status, send } = useSicmikSocket({
    onOpen: (sendNow) => {
      const saved = sessionRef.current;
      if (saved && !replacedRef.current) sendNow({ type: "resume", ...saved });
    },
    onMessage: handleMessage,
  });

  const act = useCallback(
    (msg: SicmikClientMessage) => {
      const sent = send(msg);
      if (!sent) toast.error("Sunucuya bağlı değilsin, yeniden bağlanılıyor…");
      return sent;
    },
    [send],
  );

  const mainRef = useRef<HTMLElement>(null);
  const screenKey = room ? `${room.phase}-${room.round?.number ?? 0}` : session ? "resume" : "entry";
  useEffect(() => {
    setFakeError(null);
    mainRef.current?.scrollTo({ top: 0 });
  }, [screenKey]);

  const changeName = (value: string) => {
    setName(value);
    localStorage.setItem(NAME_KEY, value);
  };

  const changeAvatar = (value: string) => {
    setAvatar(value);
    localStorage.setItem(AVATAR_KEY, value);
  };

  const create = () => {
    setEntryError(null);
    if (act({ type: "create", name, avatar })) setBusy("create");
  };

  const join = (code: string) => {
    setEntryError(null);
    if (act({ type: "join", code, name, avatar })) setBusy("join");
  };

  const leave = () => {
    send({ type: "leave" });
    forgetRoom();
  };

  const requestLeave = () => {
    if (room && MID_ROUND.includes(room.phase)) setConfirmLeave(true);
    else leave();
  };

  const reclaim = () => {
    if (!session) return;
    setReplaced(false);
    act({ type: "resume", ...session });
  };

  const clearFakeError = useCallback(() => setFakeError(null), []);
  const submitFake = useCallback((text: string) => act({ type: "submit_fake", text }), [act]);
  const vote = useCallback((optionId: string) => act({ type: "vote", optionId }), [act]);

  let content;
  if (replaced) {
    content = (
      <Notice
        emoji="🪟"
        title="Bu oyun başka bir sekmede açıldı"
        text="Aynı oyuncuyla iki sekmede birden oynanamaz. Bu sekmeye geçmek istersen diğer sekme oyundan düşer."
      >
        <button type="button" className="sc-btn sc-btn--primary" onClick={reclaim}>
          Bu sekmede devam et
        </button>
        <button type="button" className="sc-btn" onClick={leave}>
          Odadan ayrıl
        </button>
      </Notice>
    );
  } else if (room?.phase === "lobby") {
    content = (
      <LobbyScreen
        room={room}
        onSettings={(settings: Partial<SicmikSettings>) => act({ type: "update_settings", settings })}
        onReady={(ready) => act({ type: "set_ready", ready })}
        onStart={() => act({ type: "start" })}
      />
    );
  } else if (room?.phase === "finished") {
    content = <FinalScreen room={room} onBackToLobby={() => act({ type: "back_to_lobby" })} />;
  } else if (room) {
    content = (
      <RoundScreen
        room={room}
        fakeError={fakeError}
        onFakeErrorClear={clearFakeError}
        onSubmitFake={submitFake}
        onVote={vote}
        onNext={() => act({ type: "next" })}
      />
    );
  } else if (session) {
    content = (
      <Notice emoji="🔌" title="Odana yeniden bağlanılıyor…" text="Bağlantı kurulunca kaldığın yerden devam edeceksin." spinner>
        <button type="button" className="sc-btn" onClick={forgetRoom}>
          Vazgeç
        </button>
      </Notice>
    );
  } else {
    content = (
      <EntryScreen
        name={name}
        onNameChange={changeName}
        avatar={avatar}
        onAvatarChange={changeAvatar}
        initialCode={initialCode}
        status={status}
        busy={busy}
        error={entryError}
        onCreate={create}
        onJoin={join}
      />
    );
  }

  return (
    <div className="sc" lang="tr">
      <header className="sc-hud">
        <div className="sc-hud__left">
          <button
            type="button"
            className="sc-icon-btn"
            onClick={room ? requestLeave : () => navigate("/minigames")}
            title={room ? "Odadan ayrıl" : "Oyunlara dön"}
            aria-label={room ? "Odadan ayrıl" : "Oyunlara dön"}
          >
            {room ? <LogOut size={15} /> : <ChevronLeft size={16} />}
          </button>
          <div className="sc-hud__title">
            <span className="sc-hud__logo" aria-hidden>
              💩
            </span>
            <span className="sc-hud__text">
              <span className="sc-hud__eyebrow">Sıçmık</span>
              <span className="sc-hud__phase">{room ? PHASE_LABELS[room.phase] : "Online blöf oyunu"}</span>
            </span>
          </div>
        </div>
        <div className="sc-hud__right">
          {room && (
            <span className="sc-hud__code" title="Oda kodu">
              #{room.code}
            </span>
          )}
          <span
            className={`sc-conn is-${status}`}
            title={status === "open" ? "Sunucuya bağlı" : "Bağlantı bekleniyor"}
          >
            {status === "open" ? <Wifi size={14} /> : <WifiOff size={14} />}
          </span>
        </div>
      </header>

      {room && status !== "open" && (
        <div className="sc-offline" role="status">
          Bağlantı koptu, yeniden bağlanılıyor…
        </div>
      )}

      <main className="sc-main" ref={mainRef}>
        {content}
      </main>

      {confirmLeave && (
        <div className="sc-overlay" role="dialog" aria-modal="true" aria-labelledby="sc-leave-title">
          <div className="sc-modal">
            <h3 id="sc-leave-title">Odadan ayrılıyor musun?</h3>
            <p>Oyun devam ediyor. Ayrılırsan puanın silinir ve bu oyuna geri dönemezsin.</p>
            <div className="sc-modal__actions">
              <button type="button" className="sc-btn" onClick={() => setConfirmLeave(false)} autoFocus>
                Vazgeç
              </button>
              <button type="button" className="sc-btn sc-btn--danger" onClick={leave}>
                Ayrıl
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Notice({
  emoji,
  title,
  text,
  spinner = false,
  children,
}: {
  emoji: string;
  title: string;
  text: string;
  spinner?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="sc-screen sc-notice">
      <div className="sc-card sc-notice__card">
        <span className={`sc-notice__emoji${spinner ? " is-spinning" : ""}`} aria-hidden>
          {emoji}
        </span>
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="sc-modal__actions">{children}</div>
      </div>
    </div>
  );
}
