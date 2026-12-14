import { create } from "zustand";
import { advanceDay as stepDay, advanceToNextMatch as stepToMatch, type DayReport, type PlayedMatch } from "../engine/calendar";
import { createCareer, type NewCareerInput } from "../engine/newCareer";
import { randomSeedText } from "../engine/rng";
import type { CareerMeta, CareerSave } from "../engine/types";
import * as db from "./db";

export type FootballScreen = "title" | "new" | "career";
export type SavesStatus = "loading" | "ready" | "unavailable";
export type SaveState = "saved" | "saving" | "unsaved" | "error";

interface FootballState {
  screen: FootballScreen;
  saves: CareerMeta[];
  savesStatus: SavesStatus;
  career: CareerSave | null;
  saveState: SaveState;
  error: string | null;
  /** True while a day step is being applied and written. */
  busy: boolean;
  lastReport: DayReport | null;
  recapOpen: boolean;
  liveMatch: PlayedMatch | null;
  matchOpen: boolean;

  refreshSaves: () => Promise<void>;
  openNewCareer: () => void;
  backToTitle: () => void;
  startCareer: (input: NewCareerInput) => Promise<void>;
  continueCareer: (id: string) => Promise<void>;
  deleteCareer: (id: string) => Promise<void>;
  saveCareer: () => Promise<void>;
  clearError: () => void;
  advanceDay: () => Promise<void>;
  advanceToNextMatch: () => Promise<void>;
  dismissRecap: () => void;
  openMatch: (match: PlayedMatch) => void;
  closeMatch: () => void;
}

function newCareerId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `career-${Date.now()}-${randomSeedText(6)}`;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export const useFootball = create<FootballState>()((set, get) => ({
  screen: "title",
  saves: [],
  savesStatus: "loading",
  career: null,
  saveState: "saved",
  error: null,
  busy: false,
  lastReport: null,
  recapOpen: false,
  liveMatch: null,
  matchOpen: false,

  refreshSaves: async () => {
    if (!db.isStorageAvailable()) {
      set({ savesStatus: "unavailable", saves: [] });
      return;
    }
    try {
      set({ saves: await db.listCareers(), savesStatus: "ready" });
    } catch {
      set({ savesStatus: "unavailable", saves: [] });
    }
  },

  openNewCareer: () => set({ screen: "new", error: null }),

  backToTitle: () => {
    set({ screen: "title", career: null, saveState: "saved", error: null, lastReport: null, recapOpen: false, liveMatch: null, matchOpen: false });
    void get().refreshSaves();
  },

  startCareer: async (input) => {
    const career = createCareer(input, { id: newCareerId(), now: Date.now() });
    set({ career, screen: "career", saveState: "unsaved", error: null, lastReport: null, recapOpen: false, liveMatch: null, matchOpen: false });
    await get().saveCareer();
  },

  continueCareer: async (id) => {
    try {
      const career = await db.readCareer(id);
      if (!career) {
        set({ error: "Bu kayıt artık bulunamıyor." });
        void get().refreshSaves();
        return;
      }
      set({ career, screen: "career", saveState: "saved", error: null, lastReport: null, recapOpen: false, liveMatch: null, matchOpen: false });
    } catch (error) {
      set({ error: errorText(error, "Kayıt açılamadı.") });
    }
  },

  deleteCareer: async (id) => {
    try {
      await db.deleteCareer(id);
    } catch (error) {
      set({ error: errorText(error, "Kayıt silinemedi.") });
    }
    await get().refreshSaves();
  },

  saveCareer: async () => {
    const { career } = get();
    if (!career) return;
    if (!db.isStorageAvailable()) {
      set({ saveState: "error" });
      return;
    }
    const stamped = { ...career, updatedAt: Date.now() };
    set({ career: stamped, saveState: "saving" });
    try {
      await db.writeCareer(stamped);
      if (get().career === stamped) set({ saveState: "saved" });
    } catch {
      if (get().career === stamped) set({ saveState: "error" });
    }
  },

  clearError: () => set({ error: null }),

  advanceDay: async () => {
    await runClock(get, set, stepDay);
  },

  advanceToNextMatch: async () => {
    await runClock(get, set, stepToMatch);
  },

  dismissRecap: () => set({ recapOpen: false }),

  openMatch: (match) => set({ liveMatch: match, matchOpen: true }),

  closeMatch: () => set({ matchOpen: false }),
}));

async function runClock(
  get: () => FootballState,
  set: (partial: Partial<FootballState>) => void,
  step: (career: CareerSave) => { save: CareerSave; report: DayReport },
) {
  const { career, busy } = get();
  if (!career || busy) return;
  set({ busy: true });
  try {
    const next = step(career);
    const userMatch = next.report.matches.find(
      (match) =>
        (match.homeClubId === next.save.userClubId || match.awayClubId === next.save.userClubId) &&
        match.commentary !== null &&
        match.commentary.length > 0,
    );
    set({
      career: next.save,
      lastReport: next.report,
      recapOpen: next.report.season !== null,
      liveMatch: userMatch ?? null,
      matchOpen: userMatch !== undefined && next.report.season === null,
      saveState: "unsaved",
    });
    await get().saveCareer();
  } catch (error) {
    set({ error: errorText(error, "Gün ilerletilemedi.") });
  } finally {
    set({ busy: false });
  }
}
