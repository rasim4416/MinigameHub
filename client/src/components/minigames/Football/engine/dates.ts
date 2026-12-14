import type { GameDate } from "./types";

export const WEEKDAY_NAMES = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"] as const;
export const MONTH_NAMES = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const;

/** The season opens on 1 August and runs into the next calendar year. */
export const SEASON_START_MONTH = 8;
export const SEASON_START_DATE = 1;

/** Gap between rounds, and between the last round and the season roll. */
export const ROUND_GAP_DAYS = 7;

export interface CalendarDay {
  year: number;
  month: number;
  day: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
}

/** Sakamoto's weekday. `month` is 1–12. */
export function weekdayOf(year: number, month: number, day: number): number {
  const offsets = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const y = month < 3 ? year - 1 : year;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + offsets[month - 1] + day) % 7;
}

/** The civil date of a season day. Arithmetic is UTC so timezones cannot shift it. */
export function calendarDay(date: GameDate): CalendarDay {
  const utc = new Date(Date.UTC(date.season, SEASON_START_MONTH - 1, SEASON_START_DATE + date.day));
  const year = utc.getUTCFullYear();
  const month = utc.getUTCMonth() + 1;
  const day = utc.getUTCDate();
  return { year, month, day, weekday: weekdayOf(year, month, day) };
}

/**
 * First match round: the Saturday that falls at least a week after opening day,
 * so 1 August is always a free day the other systems can hang events on.
 */
export function firstMatchDay(season: number): number {
  const opening = weekdayOf(season, SEASON_START_MONTH, SEASON_START_DATE);
  const daysUntilSaturday = (6 - opening + 7) % 7;
  return daysUntilSaturday + ROUND_GAP_DAYS;
}

export function matchDayForRound(season: number, round: number): number {
  return firstMatchDay(season) + (round - 1) * ROUND_GAP_DAYS;
}

export function formatGameDate(date: GameDate): string {
  const day = calendarDay(date);
  return `${WEEKDAY_NAMES[day.weekday]}, ${day.day} ${MONTH_NAMES[day.month - 1]} ${day.year}`;
}

/** "8 Ağustos" without the weekday, for fixture rows. */
export function formatShortDate(date: GameDate): string {
  const day = calendarDay(date);
  return `${day.day} ${MONTH_NAMES[day.month - 1]}`;
}
