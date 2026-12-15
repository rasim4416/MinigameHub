import { findCountry } from "./data/countries";
import { matchDayForRound, ROUND_GAP_DAYS } from "./dates";
import { applyEffects, recoverOneDay } from "./form";
import { doubleRoundRobin } from "./fixtures";
import { processSeasonEnd } from "./lifecycle";
import { playMatch, type MatchPlayed } from "./match/play";
import { Rng } from "./rng";
import { applyMovements, standingsFromEvents, type ClubMove } from "./standings";
import type { Calendar, CalendarEvent, CareerSave, ClubMail, CommentaryLine, GameDate, HeldMatch, MatchEvent, MatchResult, PitchFrame, Standings, Weather, World } from "./types";
import { matchMail, pushMail, spendClubDay } from "./training";
import { divisionOf, squadOf } from "./world";

export interface PlayedMatch {
  eventId: string;
  divisionId: string;
  round: number;
  homeClubId: string;
  awayClubId: string;
  result: MatchResult;
  /** Set for the user's match. Other scores stay on the table and are not narrated. */
  commentary: CommentaryLine[] | null;
  weather: Weather | null;
  frames?: PitchFrame[] | null;
}

export interface SeasonRecap {
  endedSeason: number;
  userPosition: number;
  userPoints: number;
  userDivisionId: string;
  userDivisionName: string;
  championClubId: string;
  moves: ClubMove[];
  /** Every retirement in the country. Kept for the season check; the desk only names the user's own. */
  retirements: number;
  userRetirements: string[];
}

/** The season note the desk shows. Only the user's finish, their champion and their own retirements. */
export function clubSeasonLines(
  recap: SeasonRecap,
  clubName: string,
  championName: string | null,
  userIsChampion: boolean,
  ending: string,
): string[] {
  const lines = [
    `${clubName}, ${recap.userDivisionName} sezonunu ${recap.userPosition}. sırada ve ${recap.userPoints} puanla bitirdi. ${ending}`,
  ];
  if (championName) {
    lines.push(
      userIsChampion
        ? `${recap.userDivisionName} şampiyonu: ${championName} — şampiyon sensin.`
        : `${recap.userDivisionName} şampiyonu: ${championName}.`,
    );
  }
  for (const name of recap.userRetirements) lines.push(`${name} futbolu bıraktı.`);
  return lines;
}

export interface DayReport {
  /** The career date after this step. A season roll lands on the next opening day. */
  date: GameDate;
  matches: PlayedMatch[];
  season: SeasonRecap | null;
}

const DAY_LIMIT = 400;

/** Every league fixture for the season, plus the day the season rolls over. */
export function buildSeasonCalendar(world: World, season: number): Calendar {
  const events: CalendarEvent[] = [];
  let lastMatchDay = 0;

  for (const division of world.divisions) {
    for (const fixture of doubleRoundRobin(division.clubIds)) {
      const day = matchDayForRound(season, fixture.round);
      if (day > lastMatchDay) lastMatchDay = day;
      events.push({
        id: `m-${division.id}-r${fixture.round}-${fixture.homeClubId}-${fixture.awayClubId}`,
        season,
        day,
        status: "pending",
        kind: "match",
        divisionId: division.id,
        round: fixture.round,
        homeClubId: fixture.homeClubId,
        awayClubId: fixture.awayClubId,
        result: null,
      });
    }
  }

  events.push({
    id: `season-end-${season}`,
    season,
    day: lastMatchDay + ROUND_GAP_DAYS,
    status: "pending",
    kind: "season_end",
  });
  events.sort((a, b) => a.day - b.day || Number(a.kind === "season_end") - Number(b.kind === "season_end") || a.id.localeCompare(b.id));
  return { events };
}

export function nextUserFixture(save: Pick<CareerSave, "calendar" | "userClubId">): MatchEvent | null {
  for (const event of save.calendar.events) {
    if (
      event.kind === "match" &&
      event.status === "pending" &&
      (event.homeClubId === save.userClubId || event.awayClubId === save.userClubId)
    ) {
      return event;
    }
  }
  return null;
}

export function userFixtures(save: Pick<CareerSave, "calendar" | "userClubId">): MatchEvent[] {
  return save.calendar.events.filter(
    (event): event is MatchEvent =>
      event.kind === "match" && (event.homeClubId === save.userClubId || event.awayClubId === save.userClubId),
  );
}

/**
 * The clock. One call does the whole day, in this order:
 * 1. Move the date forward by one day.
 * 2. Collect the events scheduled for that day.
 * 3. Resolve match events, when it is a match day.
 * 4. Store the scores on those events.
 * 5. Rebuild the standings from the stored scores.
 * 6. Mark the day's events done.
 *
 * A season-end event then promotes and relegates, retires players, and opens
 * the next season's calendar. New systems add a `kind` and a branch here.
 */
/** The user's fixture when the day is waiting for a lineup. */
export function pendingUserMatch(save: Pick<CareerSave, "calendar" | "heldMatch">): MatchEvent | null {
  if (!save.heldMatch) return null;
  const event = save.calendar.events.find((item) => item.id === save.heldMatch?.eventId);
  return event?.kind === "match" ? event : null;
}

export interface ClockOptions {
  /** Leave the user's match unplayed so the desk can name the eleven first. */
  holdUserMatch?: boolean;
}

export function advanceDay(save: CareerSave, options?: ClockOptions): { save: CareerSave; report: DayReport } {
  if (save.heldMatch) return { save, report: { date: save.date, matches: [], season: null } };

  const spent = spendClubDay(save);
  save = { ...save, world: spent.world, inbox: spent.inbox, rngState: spent.rngState, weekGains: spent.weekGains };

  // 1. Advance the date.
  const date: GameDate = { season: save.date.season, day: save.date.day + 1 };

  // 2. Find what is due.
  const due = save.calendar.events.filter((event) => event.status === "pending" && event.season === date.season && event.day === date.day);
  const matches = due.filter((event): event is MatchEvent => event.kind === "match").sort((a, b) => a.id.localeCompare(b.id));
  const seasonEnd = due.some((event) => event.kind === "season_end");

  const country = findCountry(save.world.countryId);
  if (!country) throw new Error(`Unknown country ${save.world.countryId}.`);

  // 3 and 4. Play the fixtures and keep the scores. Fitness has already moved on a day.
  const rng = new Rng(save.rngState);
  let world: World = recoverOneDay(save.world);
  const scores = new Map<string, MatchResult>();
  const extras = new Map<string, { commentary: CommentaryLine[] | null; weather: Weather | null; frames: PitchFrame[] | null }>();
  const played: PlayedMatch[] = [];
  let held: HeldMatch | null = null;
  for (const match of matches) {
    const userMatch = match.homeClubId === save.userClubId || match.awayClubId === save.userClubId;
    const child = rng.fork(match.id);
    if (userMatch && options?.holdUserMatch) {
      held = { eventId: match.id, rngState: child.state };
      continue;
    }
    const outcome = playMatch(child, {
      homeClub: world.clubs[match.homeClubId],
      awayClub: world.clubs[match.awayClubId],
      homeSquad: squadOf(world, match.homeClubId),
      awaySquad: squadOf(world, match.awayClubId),
      day: date.day,
      record: userMatch,
    });
    world = applyEffects(world, outcome.effects);
    scores.set(match.id, outcome.result);
    const commentary = userMatch ? outcome.commentary : null;
    const weather = userMatch ? outcome.weather : null;
    const frames = userMatch ? outcome.frames : null;
    extras.set(match.id, { commentary, weather, frames });
    played.push({
      eventId: match.id,
      divisionId: match.divisionId,
      round: match.round,
      homeClubId: match.homeClubId,
      awayClubId: match.awayClubId,
      result: outcome.result,
      commentary,
      weather,
      frames,
    });
  }

  let inbox = save.inbox;
  const mine = played.find((match) => match.homeClubId === save.userClubId || match.awayClubId === save.userClubId);
  if (mine) inbox = pushMatchMail(save, mine, date, inbox);

  let events: CalendarEvent[] = save.calendar.events.map((event) => {
    const result = scores.get(event.id);
    if (!result || event.kind !== "match") return event;
    const extra = extras.get(event.id);
    return { ...event, result, commentary: extra?.commentary ?? null, weather: extra?.weather ?? null, frames: extra?.frames ?? null };
  });

  // 5. Tables follow the stored scores, including today's.
  let standings: Standings = standingsFromEvents(world, events, country);
  let finalDate = date;
  let recap: SeasonRecap | null = null;

  if (seasonEnd) {
    const userDivision = divisionOf(world, save.userClubId);
    const table = userDivision ? standings.tables[userDivision.id] : undefined;
    const userRow = table?.find((row) => row.clubId === save.userClubId);
    const moved = applyMovements(world, standings, country);
    const retired = processSeasonEnd(
      { ...world, divisions: moved.divisions },
      country,
      date.season,
      rng.fork(`season-end-${date.season}`),
    );
    world = retired.world;
    const nextSeason = date.season + 1;
    events = buildSeasonCalendar(world, nextSeason).events;
    standings = standingsFromEvents(world, events, country);
    finalDate = { season: nextSeason, day: 0 };
    // 6. Closing the season replaces its calendar, so the season-end event is not carried forward.
    recap = {
      endedSeason: date.season,
      userPosition: userRow?.position ?? 0,
      userPoints: userRow?.points ?? 0,
      userDivisionId: userDivision?.id ?? "",
      userDivisionName: userDivision?.name ?? "",
      championClubId: table?.[0]?.clubId ?? "",
      moves: moved.moves,
      retirements: retired.retirements.length,
      userRetirements: retired.retirements.filter((item) => item.clubId === save.userClubId).map((item) => item.name),
    };
  } else {
    // 6. Mark today's events done. A held user match stays pending until the desk plays it.
    const dueIds = new Set(due.map((event) => event.id));
    if (held) dueIds.delete(held.eventId);
    events = events.map((event) => (dueIds.has(event.id) ? { ...event, status: "done" as const } : event));
  }

  return {
    save: { ...save, date: finalDate, world, calendar: { events }, standings, rngState: rng.state, heldMatch: held, inbox },
    report: { date: finalDate, matches: played, season: recap },
  };
}

function pushMatchMail(save: CareerSave, match: PlayedMatch, date: GameDate, inbox: ClubMail[]): ClubMail[] {
  return pushMail(inbox, matchMail(save, match.homeClubId, match.awayClubId, match.result.homeGoals, match.result.awayGoals, date.season, date.day));
}

/** Writes the user's match onto the day that was left open for the lineup. */
export function commitUserMatch(save: CareerSave, played: MatchPlayed): CareerSave {
  const held = save.heldMatch;
  if (!held) throw new Error("Bekleyen maç yok.");
  const world = applyEffects(save.world, played.effects);
  const events = save.calendar.events.map((event) => {
    if (event.id !== held.eventId || event.kind !== "match") return event;
    return {
      ...event,
      status: "done" as const,
      result: played.result,
      commentary: played.commentary,
      weather: played.weather,
      frames: played.frames,
    };
  });
  const country = findCountry(world.countryId);
  if (!country) throw new Error(`Unknown country ${world.countryId}.`);
  const fixture = events.find((event) => event.id === held.eventId);
  const inbox =
    fixture && fixture.kind === "match" && fixture.result
      ? pushMail(
          save.inbox,
          matchMail(save, fixture.homeClubId, fixture.awayClubId, fixture.result.homeGoals, fixture.result.awayGoals, fixture.season, fixture.day),
        )
      : save.inbox;
  return {
    ...save,
    world,
    calendar: { events },
    standings: standingsFromEvents(world, events, country),
    heldMatch: null,
    inbox,
  };
}

/**
 * Keep stepping until the user's match is played, or the season rolls.
 * Empty days still run, so later systems booked on those days are not skipped.
 * With no user fixture left, this walks forward to the season roll.
 */
export function advanceToNextMatch(save: CareerSave, options?: ClockOptions): { save: CareerSave; report: DayReport } {
  if (save.heldMatch) return { save, report: { date: save.date, matches: [], season: null } };
  let current = save;
  let report: DayReport = { date: save.date, matches: [], season: null };
  for (let step = 0; step < DAY_LIMIT; step++) {
    const advanced = advanceDay(current, options);
    current = advanced.save;
    report = advanced.report;
    if (current.heldMatch) break;
    const userPlayed = report.matches.some((match) => match.homeClubId === save.userClubId || match.awayClubId === save.userClubId);
    if (userPlayed || report.season) break;
    const more = current.calendar.events.some(
      (event) =>
        event.status === "pending" &&
        (event.kind === "season_end" ||
          (event.kind === "match" && (event.homeClubId === save.userClubId || event.awayClubId === save.userClubId))),
    );
    if (!more) break;
  }
  return { save: current, report };
}
