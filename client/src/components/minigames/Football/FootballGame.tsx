import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ChevronLeft, Save } from "lucide-react";
import { InvalidCareerError, type NewCareerInput } from "./engine/newCareer";
import { userClubOf } from "./engine/world";
import { useFootball, type SaveState } from "./store/useFootball";
import TitleScreen from "./ui/TitleScreen";
import NewCareerWizard from "./ui/NewCareerWizard";
import CareerDashboard from "./ui/CareerDashboard";
import { OverlayRootContext } from "./ui/Overlay";
import "./football.css";

const SAVE_LABELS: Record<SaveState, string> = {
  saved: "Kaydedildi",
  saving: "Kaydediliyor…",
  unsaved: "Kaydedilmedi",
  error: "Kaydedilemedi",
};

export default function FootballGame() {
  const navigate = useNavigate();
  const {
    screen,
    saves,
    savesStatus,
    career,
    saveState,
    error,
    refreshSaves,
    openNewCareer,
    backToTitle,
    startCareer,
    continueCareer,
    deleteCareer,
    saveCareer,
    clearError,
  } = useFootball();
  const mainRef = useRef<HTMLElement>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    void refreshSaves();
    return () => useFootball.getState().backToTitle();
  }, [refreshSaves]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [screen]);

  useEffect(() => {
    if (!error) return;
    toast.error(error);
    clearError();
  }, [error, clearError]);

  const start = async (input: NewCareerInput) => {
    try {
      await startCareer(input);
    } catch (e) {
      toast.error(e instanceof InvalidCareerError ? e.message : "Kariyer oluşturulamadı.");
    }
  };

  const leaveCareer = async () => {
    if (saveState !== "saved") await saveCareer();
    backToTitle();
  };

  const goBack = () => {
    if (screen === "career") void leaveCareer();
    else if (screen === "new") backToTitle();
    else navigate("/minigames");
  };

  const subtitle =
    screen === "career" && career ? userClubOf(career).identity.name : screen === "new" ? "Yeni kariyer" : "Kulüp menajerliği";

  return (
    <OverlayRootContext.Provider value={root}>
      <div className="fb" lang="tr" ref={setRoot}>
        <header className="fb-hud">
          <div className="fb-hud__left">
            <button
              type="button"
              className="fb-icon-btn"
              onClick={goBack}
              title={screen === "title" ? "Oyunlara dön" : "Ana menü"}
              aria-label={screen === "title" ? "Oyunlara dön" : "Ana menü"}
            >
              <ChevronLeft size={16} />
            </button>
            <div className="fb-hud__title">
              <span className="fb-hud__logo" aria-hidden>
                ⚽
              </span>
              <span className="fb-hud__text">
                <span className="fb-hud__eyebrow">Football</span>
                <span className="fb-hud__sub">{subtitle}</span>
              </span>
            </div>
          </div>
          {screen === "career" && (
            <div className="fb-hud__right">
              <span className={`fb-save-state is-${saveState}`} role="status">
                {SAVE_LABELS[saveState]}
              </span>
              <button
                type="button"
                className="fb-btn fb-btn--small"
                onClick={() => void saveCareer()}
                disabled={saveState === "saving"}
              >
                <Save size={14} /> Kaydet
              </button>
            </div>
          )}
        </header>
  
        <main className="fb-main" ref={mainRef}>
          {screen === "title" && (
            <TitleScreen
              saves={saves}
              savesStatus={savesStatus}
              onNew={openNewCareer}
              onContinue={(id) => void continueCareer(id)}
              onDelete={(id) => void deleteCareer(id)}
            />
          )}
          {screen === "new" && <NewCareerWizard onCancel={backToTitle} onStart={(input) => void start(input)} />}
          {screen === "career" && career && <CareerDashboard career={career} />}
        </main>
      </div>
    </OverlayRootContext.Provider>
  );
}
