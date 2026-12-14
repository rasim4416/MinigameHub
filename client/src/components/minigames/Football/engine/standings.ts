import type {
  CalendarEvent,
  Country,
  Division,
  MatchEvent,
  MatchOutcome,
  StandingRow,
  Standings,
  TableZone,
  TierSpec,
  TitleStatus,
  VenueRecord,
  World,
} from "./types";

export interface ClubMove {
  clubId: string;
  fromDivisionId: string;
  toDivisionId: string;
  direction: "promoted" | "relegated";
}

interface Tally {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  form: MatchOutcome[];
  home: VenueRecord;
  away: VenueRecord;
}

function blankVenue(): VenueRecord {
  return { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 };
}

function blankTally(clubId: string): Tally {
  return {
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    form: [],
    home: blankVenue(),
    away: blankVenue(),
  };
}

function record(tally: Tally, goalsFor: number, goalsAgainst: number, venue: VenueRecord) {
  let outcome: MatchOutcome;
  let pts: number;
  if (goalsFor > goalsAgainst) {
    outcome = "W";
    pts = 3;
    tally.won += 1;
    venue.won += 1;
  } else if (goalsFor === goalsAgainst) {
    outcome = "D";
    pts = 1;
    tally.drawn += 1;
    venue.drawn += 1;
  } else {
    outcome = "L";
    pts = 0;
    tally.lost += 1;
    venue.lost += 1;
  }
  tally.played += 1;
  venue.played += 1;
  tally.goalsFor += goalsFor;
  tally.goalsAgainst += goalsAgainst;
  venue.goalsFor += goalsFor;
  venue.goalsAgainst += goalsAgainst;
  tally.points += pts;
  venue.points += pts;
  tally.form.push(outcome);
}

/** Points, then goal difference, then goals scored, then the club name. */
export function compareRows(a: StandingRow, b: StandingRow, nameOf: (clubId: string) => string): number {
  if (b.points !== a.points) return b.points - a.points;
  const difference = b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst);
  if (difference !== 0) return difference;
  if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
  const byName = nameOf(a.clubId).localeCompare(nameOf(b.clubId), "tr");
  if (byName !== 0) return byName;
  return a.clubId < b.clubId ? -1 : a.clubId > b.clubId ? 1 : 0;
}

function titles(rows: StandingRow[]): TitleStatus[] {
  const count = rows.length;
  const totalGames = (count - 1) * 2;
  const started = rows.some((row) => row.played > 0);
  const seasonDone = rows.every((row) => row.played >= totalGames);
  return rows.map((row) => {
    const others = rows.filter((other) => other.clubId !== row.clubId);
    const bestOtherPoints = Math.max(...others.map((other) => other.points));
    const bestOtherMax = Math.max(...others.map((other) => other.points + (totalGames - other.played) * 3));
    const ownMax = row.points + (totalGames - row.played) * 3;
    // "Already champion" assumes every rival still wins out, including against us.
    // "Eliminated" means the club cannot reach a rival's points even by winning out.
    // A few fixtures between other clubs can remove a side earlier than this; that
    // tighter sum waits for a later pass.
    if (row.points > bestOtherMax || (seasonDone && row.position === 1)) return "champion";
    if (seasonDone) return "eliminated";
    if (!started) return "contending";
    if (ownMax < bestOtherPoints) return "eliminated";
    if (row.position === 1) return "leader";
    return "contending";
  });
}

function zoneFor(row: StandingRow, size: number, spec: TierSpec, extras: ReadonlySet<string>, started: boolean): TableZone {
  if (!started) return "safe";
  if (row.position === 1) return "title";
  if (row.position <= spec.promotePerGroup || extras.has(row.clubId)) return "promotion";
  if (spec.relegatePerGroup > 0 && row.position > size - spec.relegatePerGroup) return "relegation";
  return "safe";
}

/**
 * One division's table. `extraPromotion` holds runner-up club ids who take a
 * cross-group promotion place; the caller computes that set from every group.
 */
export function buildDivisionTable(
  clubIds: readonly string[],
  nameOf: (clubId: string) => string,
  matches: readonly MatchEvent[],
  spec: Pick<TierSpec, "promotePerGroup" | "promoteBestRunnersUp" | "relegatePerGroup">,
  extraPromotion: ReadonlySet<string>,
): StandingRow[] {
  const tallies = new Map<string, Tally>(clubIds.map((id) => [id, blankTally(id)]));
  const ordered = matches
    .filter((match) => match.result && tallies.has(match.homeClubId) && tallies.has(match.awayClubId))
    .slice()
    .sort((a, b) => a.day - b.day || a.round - b.round || a.id.localeCompare(b.id));

  for (const match of ordered) {
    const result = match.result!;
    const home = tallies.get(match.homeClubId)!;
    const away = tallies.get(match.awayClubId)!;
    record(home, result.homeGoals, result.awayGoals, home.home);
    record(away, result.awayGoals, result.homeGoals, away.away);
  }

  const draft: StandingRow[] = [...tallies.values()].map((tally) => ({
    ...tally,
    position: 0,
    zone: "safe" as const,
    title: "contending" as const,
  }));
  draft.sort((a, b) => compareRows(a, b, nameOf));
  draft.forEach((row, index) => {
    row.position = index + 1;
  });

  const status = titles(draft);
  const started = draft.some((row) => row.played > 0);
  return draft.map((row, index) => ({
    ...row,
    title: status[index],
    zone: zoneFor(row, draft.length, spec as TierSpec, extraPromotion, started),
  }));
}

/** The runners-up who earn the tier's extra promotion places, best record first. */
export function bestRunnerUpIds(
  divisions: readonly Division[],
  tables: ReadonlyMap<string, readonly StandingRow[]>,
  spec: Pick<TierSpec, "promotePerGroup" | "promoteBestRunnersUp">,
  nameOf: (clubId: string) => string,
): Set<string> {
  if (spec.promoteBestRunnersUp <= 0 || spec.promotePerGroup <= 0) return new Set();
  const candidates: StandingRow[] = [];
  for (const division of divisions) {
    const row = tables.get(division.id)?.[spec.promotePerGroup];
    if (row) candidates.push(row);
  }
  candidates.sort((a, b) => compareRows(a, b, nameOf));
  return new Set(candidates.slice(0, spec.promoteBestRunnersUp).map((row) => row.clubId));
}

export function standingsFromEvents(world: World, events: readonly CalendarEvent[], country: Country): Standings {
  const matches = events.filter((event): event is MatchEvent => event.kind === "match" && event.result != null);
  const byDivision = new Map<string, MatchEvent[]>();
  for (const match of matches) {
    const list = byDivision.get(match.divisionId) ?? [];
    list.push(match);
    byDivision.set(match.divisionId, list);
  }

  const nameOf = (clubId: string) => world.clubs[clubId]?.identity.name ?? clubId;
  const byTier = new Map<number, Division[]>();
  for (const division of world.divisions) {
    const list = byTier.get(division.tier) ?? [];
    list.push(division);
    byTier.set(division.tier, list);
  }

  const preliminary = new Map<string, StandingRow[]>();
  for (const division of world.divisions) {
    const spec = country.pyramid[division.tier - 1];
    preliminary.set(
      division.id,
      buildDivisionTable(division.clubIds, nameOf, byDivision.get(division.id) ?? [], spec, new Set()),
    );
  }

  const extrasByTier = new Map<number, Set<string>>();
  for (const [tier, divisions] of byTier) {
    extrasByTier.set(tier, bestRunnerUpIds(divisions, preliminary, country.pyramid[tier - 1], nameOf));
  }

  const tables: Record<string, StandingRow[]> = {};
  for (const division of world.divisions) {
    const spec = country.pyramid[division.tier - 1];
    tables[division.id] = buildDivisionTable(
      division.clubIds,
      nameOf,
      byDivision.get(division.id) ?? [],
      spec,
      extrasByTier.get(division.tier) ?? new Set(),
    );
  }
  return { tables };
}

export function divisionLegend(spec: Pick<TierSpec, "promotePerGroup" | "promoteBestRunnersUp" | "relegatePerGroup">): string {
  const parts: string[] = [];
  if (spec.promotePerGroup <= 0) parts.push("Şampiyon ligde kalır.");
  else if (spec.promotePerGroup === 1) parts.push("Birinci yükselir.");
  else parts.push(`İlk ${spec.promotePerGroup} yükselir.`);

  if (spec.promoteBestRunnersUp === 1) parts.push("Grup ikincilerinin en iyisi de yükselir.");
  else if (spec.promoteBestRunnersUp > 1) parts.push(`Grup ikincilerinin en iyi ${spec.promoteBestRunnersUp} tanesi de yükselir.`);

  if (spec.relegatePerGroup === 1) parts.push("Sonuncu düşer.");
  else if (spec.relegatePerGroup > 1) parts.push(`Son ${spec.relegatePerGroup} düşer.`);
  return parts.join(" ");
}

function clubsLeaving(table: readonly StandingRow[], spec: TierSpec, extras: ReadonlySet<string>): { up: string[]; down: string[] } {
  const up = table.filter((row) => row.position <= spec.promotePerGroup || extras.has(row.clubId)).map((row) => row.clubId);
  const down =
    spec.relegatePerGroup > 0 ? table.filter((row) => row.position > table.length - spec.relegatePerGroup).map((row) => row.clubId) : [];
  const downSet = new Set(down);
  const overlap = up.filter((id) => downSet.has(id));
  if (overlap.length > 0) throw new Error(`A club cannot both rise and fall: ${overlap.join(", ")}`);
  return { up, down };
}

/**
 * Moves clubs between divisions and returns the new division list. Group sizes
 * stay constant: a tier's vacancies equal the clubs arriving from its neighbours.
 * Stayers keep their old order; arrivals are dealt to the groups with the most
 * room, in club-name order, so the shuffle is deterministic.
 */
export function applyMovements(world: World, standings: Standings, country: Country): { divisions: Division[]; moves: ClubMove[] } {
  const nameOf = (clubId: string) => world.clubs[clubId]?.identity.name ?? clubId;
  const byTier = new Map<number, Division[]>();
  for (const division of world.divisions) {
    const list = byTier.get(division.tier) ?? [];
    list.push(division);
    byTier.set(division.tier, list);
  }

  const leavingUp = new Map<string, string[]>();
  const leavingDown = new Map<string, string[]>();
  for (const [tier, divisions] of byTier) {
    const spec = country.pyramid[tier - 1];
    if (!spec) throw new Error(`No pyramid tier ${tier}.`);
    const tables = new Map(divisions.map((division) => [division.id, standings.tables[division.id] ?? []]));
    const extras = bestRunnerUpIds(divisions, tables, spec, nameOf);
    for (const division of divisions) {
      const table = tables.get(division.id) ?? [];
      if (table.length !== division.clubIds.length) {
        throw new Error(`Standings for ${division.id} do not cover its clubs.`);
      }
      const { up, down } = clubsLeaving(table, spec, extras);
      leavingUp.set(division.id, up);
      leavingDown.set(division.id, down);
    }
  }

  interface Arrival {
    clubId: string;
    fromDivisionId: string;
    direction: "promoted" | "relegated";
  }

  const incoming = new Map<number, Arrival[]>();
  for (const tier of byTier.keys()) {
    const relegated: Arrival[] = (byTier.get(tier - 1) ?? []).flatMap((division) =>
      (leavingDown.get(division.id) ?? []).map((clubId) => ({ clubId, fromDivisionId: division.id, direction: "relegated" as const })),
    );
    const promoted: Arrival[] = (byTier.get(tier + 1) ?? []).flatMap((division) =>
      (leavingUp.get(division.id) ?? []).map((clubId) => ({ clubId, fromDivisionId: division.id, direction: "promoted" as const })),
    );
    incoming.set(
      tier,
      [...relegated, ...promoted].sort((a, b) => nameOf(a.clubId).localeCompare(nameOf(b.clubId), "tr") || a.clubId.localeCompare(b.clubId)),
    );
  }

  const built = new Map<string, Division>();
  const moves: ClubMove[] = [];
  for (const [tier, divisions] of byTier) {
    const pool = incoming.get(tier) ?? [];
    const slots = divisions.map((division) => {
      const gone = new Set([...(leavingUp.get(division.id) ?? []), ...(leavingDown.get(division.id) ?? [])]);
      const stay = division.clubIds.filter((id) => !gone.has(id));
      return { division, stay, vacancies: division.clubIds.length - stay.length, arrived: [] as Arrival[] };
    });
    const openings = slots.reduce((sum, slot) => sum + slot.vacancies, 0);
    if (openings !== pool.length) {
      throw new Error(`Tier ${tier} has ${openings} open places but ${pool.length} clubs arriving.`);
    }
    for (const arrival of pool) {
      slots.sort((a, b) => b.vacancies - a.vacancies || a.division.id.localeCompare(b.division.id));
      slots[0].arrived.push(arrival);
      slots[0].vacancies -= 1;
    }
    for (const slot of slots) {
      built.set(slot.division.id, { ...slot.division, clubIds: [...slot.stay, ...slot.arrived.map((arrival) => arrival.clubId)] });
      for (const arrival of slot.arrived) {
        moves.push({
          clubId: arrival.clubId,
          fromDivisionId: arrival.fromDivisionId,
          toDivisionId: slot.division.id,
          direction: arrival.direction,
        });
      }
    }
  }

  return { divisions: world.divisions.map((division) => built.get(division.id) ?? division), moves };
}
