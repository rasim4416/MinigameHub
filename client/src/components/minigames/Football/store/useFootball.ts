import { create } from "zustand";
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

  refreshSaves: () => Promise<void>;
  openNewCareer: () => void;
  backToTitle: () => void;
  startCareer: (input: NewCareerInput) => Promise<void>;
  continueCareer: (id: string) => Promise<void>;
  deleteCareer: (id: string) => Promise<void>;
  saveCareer: () => Promise<void>;
  clearError: () => void;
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
    set({ screen: "title", career: null, saveState: "saved", error: null });
    void get().refreshSaves();
  },

  startCareer: async (input) => {
    const career = createCareer(input, { id: newCareerId(), now: Date.now() });
    set({ career, screen: "career", saveState: "unsaved", error: null });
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
      set({ career, screen: "career", saveState: "saved", error: null });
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
}));
