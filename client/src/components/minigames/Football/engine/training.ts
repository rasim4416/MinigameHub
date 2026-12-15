import { POSITION_ORDER, POSITIONS } from "./data/positions";
import { calendarDay, MONTH_NAMES, WEEKDAY_NAMES } from "./dates";
import { ageIn, fullName } from "./players";
import { Rng } from "./rng";
import { ALL_STATS, overall, overallStats, STAT_LABELS } from "./stats";
import type { CareerSave, ClubMail, GameDate, Player, StatId, TrainingCategory, TrainingGainRecord, TrainingSession, TrainingTempo, World } from "./types";
import { squadOf } from "./world";

export const TRAINING_CATEGORIES: readonly { id: TrainingCategory; label: string; hint: string }[] = [
  { id: "technical", label: "Teknik", hint: "Pas, top sürme, ilk dokunuş ve orta." },
  { id: "mental", label: "Zihinsel", hint: "Karar, soğukkanlılık, vizyon ve konsantrasyon." },
  { id: "physical", label: "Fiziksel", hint: "Hız, dayanıklılık, güç ve çeviklik." },
  { id: "defending", label: "Savunma", hint: "Top kapma, markaj ve pozisyon alma." },
  { id: "attacking", label: "Hücum", hint: "Bitiricilik, şut ve hücumdaki top tekniği." },
  { id: "mixed", label: "Karışık", hint: "Oyuncunun kendi mevkiine yarayan karışık çalışma." },
  { id: "goalkeeping", label: "Kaleci", hint: "Refleks, top tutma ve oyun kurma. En çok kalecileri geliştirir." },
];

export const TRAINING_TEMPOS: readonly { id: TrainingTempo; label: string; hint: string }[] = [
  { id: "light", label: "Hafif", hint: "Az gelişim, az kondisyon kaybı, düşük sakatlık riski." },
  { id: "medium", label: "Orta", hint: "Dengeli gelişim. Kondisyon kaybı ve sakatlık riski orta." },
  { id: "heavy", label: "Yoğun", hint: "Hızlı gelişim. Kondisyon belirgin düşer, sakatlık riski yükselir." },
];

const FOCUS: Record<Exclude<TrainingCategory, "mixed">, readonly StatId[]> = {
  technical: ["passing", "dribbling", "firstTouch", "crossing"],
  mental: ["vision", "decisions", "composure", "workRate", "concentration"],
  physical: ["pace", "acceleration", "stamina", "strength", "agility"],
  defending: ["tackling", "marking", "positioning", "interceptions", "heading"],
  attacking: ["finishing", "longShots", "crossing", "dribbling", "firstTouch"],
  goalkeeping: ["reflexes", "handling", "oneOnOnes", "gkPositioning", "distribution"],
};

/** Gain, condition drop and injury chance rise together. */
const TEMPO_LOAD: Record<TrainingTempo, { gain: number; condition: number; fatigue: number; injury: number; days: [number, number] }> = {
  light: { gain: 0.7, condition: -2, fatigue: 4, injury: 0.012, days: [2, 5] },
  medium: { gain: 1, condition: -5, fatigue: 8, injury: 0.04, days: [5, 12] },
  heavy: { gain: 1.45, condition: -9, fatigue: 14, injury: 0.09, days: [10, 24] },
};

const MAIL_CAP = 24;
/** Extra freshness on a day with no session, on top of the ordinary night's rest. */
const REST_CONDITION = 8;
const REST_FATIGUE = 5;

export function planKey(season: number, day: number): string {
  return `${season}:${day}`;
}

export function categoryLabel(id: TrainingCategory): string {
  return TRAINING_CATEGORIES.find((item) => item.id === id)?.label ?? id;
}

export function tempoLabel(id: TrainingTempo): string {
  return TRAINING_TEMPOS.find((item) => item.id === id)?.label ?? id;
}

export function welcomeMail(season: number, day: number): ClubMail {
  return {
    id: "welcome",
    season,
    day,
    title: "Antrenman sahası hazır",
    body: "Haftalık program Antrenman menüsünde. Her gün en fazla üç kategori seçip oyuncuları dağıtabilirsin. Maç günleri dolu gelir. Boş bıraktığın günlerde kadro daha çok dinlenir.",
  };
}

export function userMatchOn(save: Pick<CareerSave, "calendar" | "userClubId">, season: number, day: number): boolean {
  return save.calendar.events.some(
    (event) =>
      event.kind === "match" &&
      event.season === season &&
      event.day === day &&
      (event.homeClubId === save.userClubId || event.awayClubId === save.userClubId),
  );
}

/** Monday of the week that contains this season day. The index can be negative before opening day. */
export function mondayOf(date: GameDate): number {
  const weekday = calendarDay(date).weekday;
  const offset = weekday === 0 ? 6 : weekday - 1;
  return date.day - offset;
}

export function pushMail(inbox: readonly ClubMail[], mail: ClubMail): ClubMail[] {
  if (inbox.some((item) => item.id === mail.id)) return inbox.slice();
  return [mail, ...inbox].slice(0, MAIL_CAP);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function dayName(season: number, day: number): string {
  const civil = calendarDay({ season, day });
  return `${WEEKDAY_NAMES[civil.weekday]} ${civil.day} ${MONTH_NAMES[civil.month - 1]}`;
}

function focusOf(category: TrainingCategory, player: Player): readonly StatId[] {
  if (category === "mixed") return overallStats(player.position);
  return FOCUS[category];
}

function roleFit(category: TrainingCategory, player: Player): number {
  if (category === "mixed" || category === "physical" || category === "mental") return 1;
  if (category === "goalkeeping") return player.position === "GK" ? 1 : 0.2;
  if (player.position === "GK") return 0.25;
  return 1;
}

function ageMul(age: number): number {
  if (age < 21) return 1.25;
  if (age < 24) return 1.1;
  if (age < 29) return 0.85;
  if (age < 33) return 0.45;
  return 0.2;
}

export interface TrainingGain {
  playerId: string;
  stat: StatId;
}

export interface TrainingInjury {
  playerId: string;
  days: number;
}

export interface TrainingReport {
  world: World;
  gains: TrainingGain[];
  injuries: TrainingInjury[];
}

/** Runs the sessions. Callers pass a child rng so a rest day never touches the career generator. */
export function applyTrainingDay(world: World, clubId: string, sessions: readonly TrainingSession[], rng: Rng, season: number): TrainingReport {
  const squad = new Set(squadOf(world, clubId).map((player) => player.id));
  const players = { ...world.players };
  const gains: TrainingGain[] = [];
  const injuries: TrainingInjury[] = [];
  const used = new Set<string>();

  for (const session of sessions) {
    const load = TEMPO_LOAD[session.tempo];
    if (!load) continue;
    for (const id of session.playerIds) {
      if (used.has(id) || !squad.has(id)) continue;
      const player = players[id];
      if (!player?.form || player.form.injuryDays > 0) continue;
      used.add(id);
      const fit = roleFit(session.category, player);
      const room = clamp((player.potential - overall(player) + 8) / 20, 0.15, 1.25);
      const youth = ageMul(ageIn(player, season));
      let attributes = player.attributes;
      for (const stat of focusOf(session.category, player)) {
        if (!ALL_STATS.includes(stat)) continue;
        const ceiling = Math.min(100, player.potential + 6);
        if (attributes[stat] >= ceiling) continue;
        let chance = 0.1 * load.gain * room * youth * fit;
        if (attributes[stat] >= player.potential) chance *= 0.35;
        if (!rng.chance(chance)) continue;
        attributes = { ...attributes, [stat]: attributes[stat] + 1 };
        gains.push({ playerId: id, stat });
      }
      let form = {
        ...player.form,
        condition: clamp(player.form.condition + load.condition, 1, 100),
        fatigue: clamp(player.form.fatigue + load.fatigue, 0, 100),
      };
      const injuryChance = load.injury * (1 + form.fatigue / 120) * (ageIn(player, season) >= 32 ? 1.25 : 1);
      if (rng.chance(injuryChance)) {
        const days = rng.int(load.days[0], load.days[1]);
        form = { ...form, injuryDays: Math.max(form.injuryDays, days), condition: clamp(form.condition - 6, 1, 100) };
        injuries.push({ playerId: id, days });
      }
      players[id] = { ...player, attributes, form };
    }
  }

  return { world: { ...world, players }, gains, injuries };
}

function restSquad(world: World, clubId: string): World {
  const players = { ...world.players };
  let changed = false;
  for (const player of Object.values(world.players)) {
    if (player.clubId !== clubId || !player.form || player.form.injuryDays > 0) continue;
    changed = true;
    players[player.id] = {
      ...player,
      form: {
        ...player.form,
        condition: clamp(player.form.condition + REST_CONDITION, 1, 100),
        fatigue: Math.max(0, player.form.fatigue - REST_FATIGUE),
      },
    };
  }
  return changed ? { ...world, players } : world;
}

function injuryMail(world: World, injuries: readonly TrainingInjury[], season: number, day: number): ClubMail {
  const lines = injuries.map((injury) => {
    const player = world.players[injury.playerId];
    const name = player ? fullName(player) : "Oyuncu";
    return `${name} sakatlandı. ${injury.days} gün sahalardan uzak.`;
  });
  return { id: `injury-${season}-${day}`, season, day, title: "Sakatlık", body: lines.join("\n") };
}

function weeklyReportMail(world: World, gains: readonly TrainingGainRecord[], season: number, day: number): ClubMail {
  const monday = Math.max(0, mondayOf({ season, day }));
  const from = calendarDay({ season, day: monday });
  const to = calendarDay({ season, day });
  const span = `${from.day} ${MONTH_NAMES[from.month - 1]} – ${to.day} ${MONTH_NAMES[to.month - 1]}`;
  const byPlayer = new Map<string, string[]>();
  for (const gain of gains) {
    const label = STAT_LABELS[gain.stat];
    const list = byPlayer.get(gain.playerId) ?? [];
    if (!list.includes(label)) list.push(label);
    byPlayer.set(gain.playerId, list);
  }
  const lines = [...byPlayer].map(([id, stats]) => {
    const player = world.players[id];
    return `${player ? fullName(player) : "Oyuncu"}: ${stats.join(", ")}`;
  });
  const body = lines.length > 0 ? `${span}\n\nGelişen oyuncular:\n${lines.join("\n")}` : `${span}\n\nBu hafta gelişen oyuncu olmadı.`;
  return { id: `week-${season}-${day}`, season, day, title: "Haftalık rapor", body };
}

function weekCloses(save: CareerSave, season: number, day: number): boolean {
  if (calendarDay({ season, day }).weekday === 0) return true;
  return save.calendar.events.some((event) => event.kind === "season_end" && event.season === season && event.day === day + 1);
}

/**
 * Lives the day the clock is about to leave. A rest day adds freshness and does
 * not draw the career rng. A planned session forks once, then trains.
 * Gains wait for the Sunday report. An injury is mailed the same day.
 */
export function spendClubDay(save: CareerSave): { world: World; inbox: ClubMail[]; rngState: number; weekGains: TrainingGainRecord[] } {
  const { season, day } = save.date;
  let world = save.world;
  let inbox = save.inbox;
  let rngState = save.rngState;
  let weekGains = save.weekGains.slice();

  if (!userMatchOn(save, season, day)) {
    const sessions = (save.trainingPlans[planKey(season, day)] ?? []).filter((session) => session.playerIds.length > 0);
    if (sessions.length === 0) {
      world = restSquad(world, save.userClubId);
    } else {
      const rng = new Rng(rngState);
      const child = rng.fork(`antrenman:${season}:${day}`);
      const report = applyTrainingDay(world, save.userClubId, sessions, child, season);
      world = report.world;
      rngState = rng.state;
      if (report.gains.length > 0) {
        weekGains = [...weekGains, ...report.gains.map((gain) => ({ playerId: gain.playerId, stat: gain.stat }))].slice(-80);
      }
      if (report.injuries.length > 0) inbox = pushMail(inbox, injuryMail(world, report.injuries, season, day));
    }
  }

  if (weekCloses(save, season, day)) {
    inbox = pushMail(inbox, weeklyReportMail(world, weekGains, season, day));
    weekGains = [];
  }
  return { world, inbox, rngState, weekGains };
}

export function matchMail(save: CareerSave, homeClubId: string, awayClubId: string, homeGoals: number, awayGoals: number, season: number, day: number): ClubMail {
  const home = save.world.clubs[homeClubId]?.identity.shortName ?? "Ev";
  const away = save.world.clubs[awayClubId]?.identity.shortName ?? "Dep";
  return {
    id: `match-${season}-${day}`,
    season,
    day,
    title: `${dayName(season, day)} maç günü`,
    body: `${home} ${homeGoals}–${awayGoals} ${away}. Bu gün antrenmana kapalıydı.`,
  };
}

const CATEGORY_IDS = new Set(TRAINING_CATEGORIES.map((item) => item.id));
const TEMPO_IDS = new Set(TRAINING_TEMPOS.map((item) => item.id));

/** Stores one day's groups. Match days and days already lived are left untouched. */
export function writeTrainingDay(save: CareerSave, day: number, sessions: readonly TrainingSession[]): CareerSave {
  const season = save.date.season;
  if (day < save.date.day || userMatchOn(save, season, day)) return save;
  const squad = new Set(squadOf(save.world, save.userClubId).map((player) => player.id));
  const used = new Set<string>();
  const seen = new Set<TrainingCategory>();
  const clean: TrainingSession[] = [];
  for (const session of sessions) {
    if (!session || clean.length >= 3 || !CATEGORY_IDS.has(session.category) || seen.has(session.category)) continue;
    seen.add(session.category);
    const playerIds: string[] = [];
    for (const id of session.playerIds) {
      if (used.has(id) || !squad.has(id)) continue;
      used.add(id);
      playerIds.push(id);
    }
    clean.push({ category: session.category, tempo: TEMPO_IDS.has(session.tempo) ? session.tempo : "medium", playerIds });
  }
  return { ...save, trainingPlans: { ...save.trainingPlans, [planKey(season, day)]: clean } };
}

const AUTO_WEEK: readonly (readonly TrainingCategory[] | null)[] = [
  ["physical", "technical", "mental"],
  ["defending", "attacking", "mixed"],
  null,
  ["physical", "technical", "goalkeeping"],
  null,
  ["mixed", "mental", "attacking"],
  null,
];

function chooseCategory(player: Player, categories: readonly TrainingCategory[]): TrainingCategory {
  const line = POSITIONS[player.position].line;
  const order: TrainingCategory[] =
    player.position === "GK"
      ? ["goalkeeping", "physical", "mental", "mixed", "technical"]
      : line === "Defans"
        ? ["defending", "physical", "mental", "mixed", "technical"]
        : line === "Forvet"
          ? ["attacking", "technical", "physical", "mental", "mixed"]
          : ["mixed", "technical", "mental", "physical", "attacking", "defending"];
  return order.find((category) => categories.includes(category)) ?? categories[0];
}

function sessionsForCategories(players: readonly Player[], categories: readonly TrainingCategory[]): TrainingSession[] {
  const buckets = new Map<TrainingCategory, string[]>(categories.map((category) => [category, []]));
  const healthy = players.filter((player) => player.form.injuryDays <= 0).slice().sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position));
  for (const player of healthy) buckets.get(chooseCategory(player, categories))!.push(player.id);
  for (const category of categories) {
    if (buckets.get(category)!.length > 0) continue;
    const donor = categories
      .filter((item) => item !== category && (buckets.get(item)?.length ?? 0) > 2)
      .sort((a, b) => (buckets.get(b)?.length ?? 0) - (buckets.get(a)?.length ?? 0))[0];
    if (!donor) continue;
    const moved = buckets.get(donor)!.splice(-1, 1);
    buckets.get(category)!.push(...moved);
  }
  return categories
    .map((category) => ({ category, tempo: "medium" as const, playerIds: buckets.get(category) ?? [] }))
    .filter((session) => session.playerIds.length > 0);
}

function autoWeek(save: CareerSave): TrainingSession[][] {
  const squad = squadOf(save.world, save.userClubId);
  return AUTO_WEEK.map((categories) => (categories ? sessionsForCategories(squad, categories) : []));
}

function copySessions(sessions: readonly TrainingSession[]): TrainingSession[] {
  return sessions.map((session) => ({ ...session, playerIds: [...session.playerIds] }));
}

/** Stores the visible week as the repeating template. Days before the season keep the previous template. */
export function rememberTrainingWeek(save: CareerSave, monday: number): CareerSave {
  const previous = save.trainingPrefs?.days ?? Array.from({ length: 7 }, () => []);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = monday + index;
    if (day < 0) return copySessions(previous[index] ?? []);
    return copySessions(save.trainingPlans[planKey(save.date.season, day)] ?? []);
  });
  return { ...save, trainingPrefs: { days } };
}

/** Fills the open days of a week from the saved template, or from a balanced week when none is saved. */
export function fillTrainingWeek(save: CareerSave, monday: number): CareerSave {
  const days = save.trainingPrefs?.days?.length === 7 ? save.trainingPrefs.days : autoWeek(save);
  let next = save;
  for (let index = 0; index < 7; index++) {
    const day = monday + index;
    if (day < next.date.day) continue;
    next = writeTrainingDay(next, day, days[index] ?? []);
  }
  return next;
}
