import { create } from "zustand";
import { advanceDay as stepDay, advanceToNextMatch as stepToMatch, commitUserMatch, type DayReport, type PlayedMatch } from "../engine/calendar";
import { applyPlan, arrangeXI, completeSession, createSession, playOut, projectSession, stepSession, type MatchSession, type SessionView } from "../engine/match/play";
import { axisValue, withPlan } from "../engine/match/plan";
import { createCareer, type NewCareerInput } from "../engine/newCareer";
import { Rng, randomSeedText } from "../engine/rng";
import { fillTrainingWeek as applyTrainingWeek, rememberTrainingWeek, writeTrainingDay } from "../engine/training";
import type { CareerMeta, CareerSave, Club, MatchPlan, TrainingSession } from "../engine/types";
import { squadOf } from "../engine/world";
import * as db from "./db";

let liveSession: MatchSession | null = null;
let saveQueue: Promise<void> = Promise.resolve();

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
  /** pre: lineup desk. live: the match is on the pitch. */
  phase: "pre" | "live" | null;
  live: SessionView | null;
  replay: PlayedMatch | null;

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
  openPre: () => void;
  closePre: () => void;
  kickoff: (plan: MatchPlan) => void;
  stepLive: () => void;
  skipLive: () => void;
  closeLive: () => void;
  setLivePlan: (plan: MatchPlan, touched: keyof MatchPlan) => void;
  applyXI: (ids: readonly (string | null)[]) => boolean;
  setTrainingDay: (day: number, sessions: readonly TrainingSession[]) => void;
  saveTrainingPrefs: (monday: number) => void;
  fillTrainingWeek: (monday: number) => void;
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
  phase: null,
  live: null,
  replay: null,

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
    liveSession = null;
    set({ screen: "title", career: null, saveState: "saved", error: null, lastReport: null, recapOpen: false, liveMatch: null, matchOpen: false, phase: null, live: null, replay: null });
    void get().refreshSaves();
  },

  startCareer: async (input) => {
    const career = createCareer(input, { id: newCareerId(), now: Date.now() });
    liveSession = null;
    set({ career, screen: "career", saveState: "unsaved", error: null, lastReport: null, recapOpen: false, liveMatch: null, matchOpen: false, phase: null, live: null, replay: null });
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
      liveSession = null;
      set({ career, screen: "career", saveState: "saved", error: null, lastReport: null, recapOpen: false, liveMatch: null, matchOpen: false, phase: career.heldMatch ? "pre" : null, live: null, replay: null });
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

  saveCareer: () => {
    const job = saveQueue.then(() => writeSave(get, set));
    saveQueue = job.then(
      () => undefined,
      () => undefined,
    );
    return job;
  },

  clearError: () => set({ error: null }),

  advanceDay: async () => {
    await runClock(get, set, (career) => stepDay(career, { holdUserMatch: true }));
  },

  advanceToNextMatch: async () => {
    await runClock(get, set, (career) => stepToMatch(career, { holdUserMatch: true }));
  },

  dismissRecap: () => set({ recapOpen: false }),

  openMatch: (match) => {
    if (match.frames && match.frames.length > 0) set({ replay: match, matchOpen: false });
    else set({ liveMatch: match, matchOpen: true, replay: null });
  },

  closeMatch: () => set({ matchOpen: false, replay: null }),

  openPre: () => {
    if (get().career?.heldMatch) set({ phase: "pre" });
  },

  closePre: () => set({ phase: null }),

  kickoff: (plan) => {
    const career = get().career;
    const held = career?.heldMatch;
    if (!career || !held || get().phase === "live") return;
    const fixture = career.calendar.events.find((event) => event.id === held.eventId);
    if (!fixture || fixture.kind !== "match") return;
    const club = snapPlan(career.world.clubs[career.userClubId], plan);
    const world = { ...career.world, clubs: { ...career.world.clubs, [club.id]: club } };
    const session = createSession(new Rng(held.rngState), {
      homeClub: world.clubs[fixture.homeClubId],
      awayClub: world.clubs[fixture.awayClubId],
      homeSquad: squadOf(world, fixture.homeClubId),
      awaySquad: squadOf(world, fixture.awayClubId),
      day: career.date.day,
      record: true,
    });
    liveSession = session;
    const next = { ...career, world };
    set({ career: next, phase: "live", live: projectSession(session), saveState: "unsaved" });
    void get().saveCareer();
  },

  stepLive: () => {
    const session = liveSession;
    if (!session || session.finished) return;
    stepSession(session);
    if (session.finished) {
      finishLive(get, set);
      return;
    }
    set({ live: projectSession(session) });
  },

  skipLive: () => {
    const session = liveSession;
    if (!session || session.finished) return;
    playOut(session);
    finishLive(get, set);
  },

  closeLive: () => {
    liveSession = null;
    set({ phase: null, live: null });
  },

  setLivePlan: (plan, touched) => {
    const session = liveSession;
    const career = get().career;
    if (!session || !career || session.finished) return;
    const side = session.state.home.club.id === career.userClubId ? "home" : "away";
    const club = withPlan(session.state[side].club, plan, touched);
    applyPlan(session, side, club);
    const world = { ...career.world, clubs: { ...career.world.clubs, [club.id]: club } };
    set({ career: { ...career, world }, live: projectSession(session), saveState: "unsaved" });
  },

  setTrainingDay: (day, sessions) => {
    const career = get().career;
    if (!career) return;
    const next = writeTrainingDay(career, day, sessions);
    if (next === career) return;
    set({ career: next, saveState: "unsaved" });
    void get().saveCareer();
  },

  saveTrainingPrefs: (monday) => {
    const career = get().career;
    if (!career) return;
    set({ career: rememberTrainingWeek(career, monday), saveState: "unsaved" });
    void get().saveCareer();
  },

  fillTrainingWeek: (monday) => {
    const career = get().career;
    if (!career) return;
    const next = applyTrainingWeek(career, monday);
    if (next === career) return;
    set({ career: next, saveState: "unsaved" });
    void get().saveCareer();
  },

  applyXI: (ids) => {
    const session = liveSession;
    const career = get().career;
    if (!session || !career || session.finished) return false;
    const side = session.state.home.club.id === career.userClubId ? "home" : "away";
    const error = arrangeXI(session, side, ids);
    if (error) {
      set({ error });
      return false;
    }
    set({ live: projectSession(session) });
    return true;
  },
}));

async function writeSave(get: () => FootballState, set: (partial: Partial<FootballState>) => void) {
  const { career } = get();
  if (!career) return;
  if (!db.isStorageAvailable()) {
    set({ saveState: "error" });
    return;
  }
  const stamped = { ...get().career!, updatedAt: Date.now() };
  set({ career: stamped, saveState: "saving" });
  try {
    await db.writeCareer(stamped);
    if (get().career === stamped) set({ saveState: "saved" });
  } catch {
    if (get().career === stamped) set({ saveState: "error" });
  }
}

function snapPlan(club: Club, plan: MatchPlan): Club {
  return {
    ...club,
    plan,
    tactic: {
      pressing: axisValue(plan.pressing),
      tempo: axisValue(plan.tempo),
      line: axisValue(plan.line),
      width: axisValue(plan.width),
    },
  };
}

function finishLive(get: () => FootballState, set: (partial: Partial<FootballState>) => void) {
  const session = liveSession;
  const career = get().career;
  const held = career?.heldMatch;
  if (!session || !career || !held) return;
  const played = completeSession(session);
  const fixture = career.calendar.events.find((event) => event.id === held.eventId);
  const next = commitUserMatch(career, played);
  const match: PlayedMatch = {
    eventId: held.eventId,
    divisionId: fixture && fixture.kind === "match" ? fixture.divisionId : "",
    round: fixture && fixture.kind === "match" ? fixture.round : 0,
    homeClubId: session.state.home.club.id,
    awayClubId: session.state.away.club.id,
    result: played.result,
    commentary: played.commentary,
    weather: played.weather,
    frames: played.frames,
  };
  set({
    career: next,
    live: projectSession(session),
    lastReport: { date: next.date, matches: [match], season: null },
    saveState: "unsaved",
  });
  void get().saveCareer();
}

async function runClock(
  get: () => FootballState,
  set: (partial: Partial<FootballState>) => void,
  step: (career: CareerSave) => { save: CareerSave; report: DayReport },
) {
  const { career, busy, phase } = get();
  if (!career || busy || phase === "live") return;
  if (career.heldMatch) {
    set({ phase: "pre" });
    return;
  }
  set({ busy: true });
  try {
    const next = step(career);
    set({
      career: next.save,
      lastReport: next.report,
      recapOpen: next.report.season !== null,
      liveMatch: null,
      matchOpen: false,
      phase: next.save.heldMatch ? "pre" : null,
      live: null,
      saveState: "unsaved",
    });
    await get().saveCareer();
  } catch (error) {
    set({ error: errorText(error, "Gün ilerletilemedi.") });
  } finally {
    set({ busy: false });
  }
}
