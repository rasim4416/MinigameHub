/** Football engine rules. Run: npx tsx scripts/test-football.mts */
import assert from "node:assert/strict";
import { Rng, hashSeed, randomSeedText } from "../client/src/components/minigames/Football/engine/rng.ts";
import { ANADOLU, COUNTRIES, findCity } from "../client/src/components/minigames/Football/engine/data/countries.ts";
import { CLUB_COLORS, CREST_PATTERNS } from "../client/src/components/minigames/Football/engine/data/clubStyle.ts";
import {
  DIFFICULTIES,
  InvalidCareerError,
  cleanShortName,
  createCareer,
  randomIdentity,
  seasonLabel,
  suggestShortName,
  validateNewCareer,
  type NewCareerInput,
} from "../client/src/components/minigames/Football/engine/newCareer.ts";
import {
  SAVE_VERSION,
  SaveFormatError,
  migrateSave,
  toMeta,
} from "../client/src/components/minigames/Football/engine/saveFormat.ts";
import { NAME_POOLS, NATIONALITIES } from "../client/src/components/minigames/Football/engine/data/names.ts";
import { POSITION_ORDER, SQUAD_TEMPLATE } from "../client/src/components/minigames/Football/engine/data/positions.ts";
import {
  ALL_STATS,
  STAT_CATEGORIES,
  categoryAverage,
  overall,
  overallStats,
} from "../client/src/components/minigames/Football/engine/stats.ts";
import {
  RETIREMENT_START_AGE,
  YOUTH_AGE,
  ageIn,
  fullName,
  generatePlayer,
  retirementChance,
} from "../client/src/components/minigames/Football/engine/players.ts";
import {
  divisionOf,
  generateWorld,
  squadOf,
  teamStrength,
  userClubOf,
} from "../client/src/components/minigames/Football/engine/world.ts";
import { processSeasonEnd } from "../client/src/components/minigames/Football/engine/lifecycle.ts";
import { advanceDay, advanceToNextMatch, buildSeasonCalendar, clubSeasonLines, commitUserMatch, nextUserFixture, pendingUserMatch } from "../client/src/components/minigames/Football/engine/calendar.ts";
import { applyTrainingDay, fillTrainingWeek, planKey, rememberTrainingWeek, userMatchOn, writeTrainingDay } from "../client/src/components/minigames/Football/engine/training.ts";
import { calendarDay, firstMatchDay, weekdayOf } from "../client/src/components/minigames/Football/engine/dates.ts";
import { doubleRoundRobin } from "../client/src/components/minigames/Football/engine/fixtures.ts";
import { narrate } from "../client/src/components/minigames/Football/engine/match/commentary.ts";
import { FORMATION_IDS, formationSlots } from "../client/src/components/minigames/Football/engine/match/formations.ts";
import { placeTeam } from "../client/src/components/minigames/Football/engine/match/layout.ts";
import { BALANCED_PLAN, mentalityLean, withPlan } from "../client/src/components/minigames/Football/engine/match/plan.ts";
import { HOME_BOOST, completeSession, createSession, duelChance, freshnessOf, pickXI, playMatch, playOut, substitute, weatherFactor } from "../client/src/components/minigames/Football/engine/match/play.ts";
import type { MatchAction } from "../client/src/components/minigames/Football/engine/match/types.ts";
import { applyMovements, buildDivisionTable, divisionLegend } from "../client/src/components/minigames/Football/engine/standings.ts";
import type { Attributes, Club, Country, MatchEvent, Nationality, Player, StandingRow, World } from "../client/src/components/minigames/Football/engine/types.ts";

// ─── RNG ─────────────────────────────────────────────────────────────────────

assert.equal(hashSeed("anadolu"), hashSeed("anadolu"));
assert.notEqual(hashSeed("anadolu"), hashSeed("anadolv"));
assert.ok(Number.isInteger(hashSeed("")) && hashSeed("") >= 0 && hashSeed("") < 2 ** 32);

const draws = (rng: Rng, n: number) => Array.from({ length: n }, () => rng.next());
assert.deepEqual(draws(Rng.fromSeed("x"), 20), draws(Rng.fromSeed("x"), 20), "same seed, same sequence");
assert.notDeepEqual(draws(Rng.fromSeed("x"), 20), draws(Rng.fromSeed("y"), 20));

{
  const a = Rng.fromSeed("resume");
  draws(a, 37);
  const b = new Rng(a.state);
  assert.deepEqual(draws(a, 10), draws(b, 10), "a stored state resumes the exact sequence");
}

{
  const rng = Rng.fromSeed("ranges");
  let sum = 0;
  const N = 20_000;
  const ints = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    const f = rng.next();
    assert.ok(f >= 0 && f < 1);
    sum += f;
    const n = rng.int(1, 6);
    assert.ok(Number.isInteger(n) && n >= 1 && n <= 6);
    ints.set(n, (ints.get(n) ?? 0) + 1);
  }
  assert.ok(Math.abs(sum / N - 0.5) < 0.01, "uniform mean");
  assert.equal(ints.size, 6);
  for (const count of ints.values()) assert.ok(Math.abs(count / N - 1 / 6) < 0.015, "fair die");
  assert.equal(rng.int(4, 4), 4);
  assert.throws(() => rng.int(5, 4), RangeError);
  assert.throws(() => rng.pick([]), RangeError);
}

{
  const rng = Rng.fromSeed("normal");
  const N = 20_000;
  const xs = Array.from({ length: N }, () => rng.normal(70, 10));
  const mean = xs.reduce((s, x) => s + x, 0) / N;
  const sd = Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / N);
  assert.ok(Math.abs(mean - 70) < 0.3, `normal mean ${mean}`);
  assert.ok(Math.abs(sd - 10) < 0.3, `normal sd ${sd}`);
}

{
  const rng = Rng.fromSeed("weighted");
  const counts = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 30_000; i++) {
    counts[rng.weighted([{ value: "a", weight: 1 }, { value: "b", weight: 3 }, { value: "c", weight: 0 }] as const)]++;
  }
  assert.equal(counts.c, 0, "zero weight never picked");
  assert.ok(Math.abs(counts.b / counts.a - 3) < 0.2, "weights respected");
  assert.throws(() => rng.weighted([{ value: 1, weight: 0 }]), RangeError);
}

{
  const input = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);
  const shuffled = Rng.fromSeed("shuffle").shuffle(input);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), [...input], "shuffle keeps every item");
  assert.deepEqual(Rng.fromSeed("shuffle").shuffle(input), shuffled);
}

{
  const parentA = Rng.fromSeed("fork");
  const parentB = Rng.fromSeed("fork");
  assert.deepEqual(draws(parentA.fork("players"), 5), draws(parentB.fork("players"), 5));
  assert.notDeepEqual(draws(Rng.fromSeed("fork").fork("players"), 5), draws(Rng.fromSeed("fork").fork("clubs"), 5));
}

{
  const seed = randomSeedText();
  assert.equal(seed.length, 8);
  assert.match(seed, /^[a-z0-9]+$/);
}

// ─── World data ──────────────────────────────────────────────────────────────

const NATION_CODES = Object.keys(NATIONALITIES) as Nationality[];
assert.deepEqual(NATION_CODES.sort(), ["EN", "ES", "FR", "IT", "TR"]);

for (const country of COUNTRIES) {
  assert.equal(country.pyramid.length, 5, `${country.name} has a 5-tier pyramid`);
  const levels = country.pyramid.map((t) => t.level);
  assert.deepEqual([...levels].sort((a, b) => b - a), levels, "tiers get weaker going down");
  const ids = country.cities.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, `${country.name} city ids are unique`);
  for (const code of NATION_CODES) assert.ok(country.nationalityWeights[code] > 0, `${code} can spawn`);
}
assert.equal(ANADOLU.pyramid[0].name, "Süper Lig");
assert.equal(ANADOLU.pyramid.at(-1)!.name, "Bölgesel Amatör Lig");
assert.equal(new Set(CLUB_COLORS.map((c) => c.hex)).size, CLUB_COLORS.length);

for (const code of NATION_CODES) {
  const { first, last } = NAME_POOLS[code];
  assert.ok(first.length >= 40 && last.length >= 40, `${code} has big enough name pools`);
  assert.equal(new Set(first).size, first.length, `${code} first names are unique`);
  assert.equal(new Set(last).size, last.length, `${code} last names are unique`);
}

// ─── Stats ───────────────────────────────────────────────────────────────────

assert.equal(new Set(ALL_STATS).size, ALL_STATS.length);
assert.deepEqual(
  STAT_CATEGORIES.map((c) => c.id),
  ["technical", "defending", "physical", "mental", "goalkeeping"],
);
for (const c of STAT_CATEGORIES) assert.ok(c.stats.length >= 4, `${c.label} has sub-stats`);

const flat = (value: number, overrides: Partial<Attributes> = {}): Attributes =>
  ({ ...Object.fromEntries(ALL_STATS.map((id) => [id, value])), ...overrides }) as Attributes;
const goalkeepingOnes = Object.fromEntries(STAT_CATEGORIES.find((c) => c.id === "goalkeeping")!.stats.map((s) => [s.id, 1]));
const techniqueOnes = Object.fromEntries(
  STAT_CATEGORIES.filter((c) => c.id === "technical" || c.id === "defending").flatMap((c) => c.stats.map((s) => [s.id, 1])),
);
assert.equal(overall({ position: "ST", attributes: flat(50, goalkeepingOnes) }), 50, "goalkeeping ignored for outfielders");
assert.equal(overall({ position: "GK", attributes: flat(50, techniqueOnes) }), 50, "technique/defending ignored for keepers");
assert.equal(overall({ position: "CM", attributes: flat(60, { pace: 100, stamina: 20 }) }), 60, "plain average");
assert.ok(!overallStats("ST").includes("reflexes") && overallStats("ST").includes("finishing"));
assert.ok(overallStats("GK").includes("reflexes") && !overallStats("GK").includes("finishing"));
assert.equal(categoryAverage(flat(40, { pace: 90 }), "physical"), 50);

// ─── Players ─────────────────────────────────────────────────────────────────

const weights = ANADOLU.nationalityWeights;
const spawn = (rng: Rng, over: Partial<Parameters<typeof generatePlayer>[1]> = {}): Player =>
  generatePlayer(rng, { id: "p", clubId: "c", position: "CM", age: 26, season: 2026, level: 60, nationalityWeights: weights, ...over });

assert.deepEqual(spawn(Rng.fromSeed("same")), spawn(Rng.fromSeed("same")), "player generation is deterministic");

{
  const rng = Rng.fromSeed("profiles");
  const avg = (players: Player[], f: (p: Player) => number) => players.reduce((s, p) => s + f(p), 0) / players.length;
  const many = (position: Player["position"]) => Array.from({ length: 300 }, () => spawn(rng, { position }));
  const strikers = many("ST");
  const centreBacks = many("CB");
  const keepers = many("GK");

  for (const p of [...strikers, ...centreBacks, ...keepers]) {
    for (const id of ALL_STATS) {
      const v = p.attributes[id];
      assert.ok(Number.isInteger(v) && v >= 1 && v <= 100, `${id}=${v} is an integer in 1..100`);
    }
    assert.ok(p.potential >= overall(p), "potential never below current");
    assert.equal(p.birthYear, 2000);
    assert.ok(NAME_POOLS[p.nationality].first.includes(p.firstName));
    assert.ok(NAME_POOLS[p.nationality].last.includes(p.lastName));
  }
  assert.ok(avg(strikers, (p) => p.attributes.finishing) > avg(centreBacks, (p) => p.attributes.finishing) + 15);
  assert.ok(avg(centreBacks, (p) => categoryAverage(p.attributes, "defending")) > avg(strikers, (p) => categoryAverage(p.attributes, "defending")) + 15);
  assert.ok(avg(strikers, (p) => categoryAverage(p.attributes, "goalkeeping")) < 20, "outfielders cannot keep goal");
  assert.ok(avg(keepers, (p) => categoryAverage(p.attributes, "goalkeeping")) > avg(keepers, (p) => categoryAverage(p.attributes, "technical")) + 20);
  for (const group of [strikers, centreBacks, keepers]) {
    assert.ok(Math.abs(avg(group, overall) - 60) < 2, "overall lands around the club level at peak age");
  }

  const youth = Array.from({ length: 300 }, () => spawn(rng, { age: YOUTH_AGE }));
  assert.ok(avg(youth, overall) < 50, "16-year-olds start well below the club level");
  assert.ok(avg(youth, (p) => p.potential - overall(p)) > 10, "16-year-olds have room to grow");
  assert.ok(youth.every((p) => ageIn(p, 2026) === 16));

  const italians = Array.from({ length: 50 }, () => spawn(rng, { nationalityWeights: { TR: 0, IT: 1, ES: 0, FR: 0, EN: 0 } }));
  assert.ok(italians.every((p) => p.nationality === "IT"), "nationality weights are respected");
}

{
  for (let age = 16; age < RETIREMENT_START_AGE; age++) assert.equal(retirementChance(age), 0);
  const chances = [33, 34, 35, 36, 37, 38, 39].map(retirementChance);
  for (let i = 1; i < chances.length; i++) assert.ok(chances[i] > chances[i - 1], "retirement odds rise every year");
  assert.ok(chances[0] > 0 && chances[0] < 0.25);
  assert.equal(retirementChance(39), 1);
  assert.equal(retirementChance(45), 1);
}

// ─── New career & world ──────────────────────────────────────────────────────

assert.equal(suggestShortName("Bartın İdmanyurdu"), "BAR");
assert.equal(suggestShortName("  ısparta  gücü"), "ISP");
assert.equal(suggestShortName("İzmirspor"), "İZM");
assert.equal(cleanShortName("i.z-m!r"), "İZMR");
assert.equal(seasonLabel(2026), "2026/27");
assert.equal(seasonLabel(2099), "2099/00");

for (let i = 0; i < 200; i++) {
  const identity = randomIdentity(new Rng(i));
  assert.ok(findCity(ANADOLU.id, identity.cityId), "random city exists");
  assert.notEqual(identity.colors.primary, identity.colors.secondary, "two distinct colours");
  assert.ok(CREST_PATTERNS.some((p) => p.id === identity.pattern));
  const errors = validateNewCareer({ ...baseInput(), ...identity });
  assert.deepEqual(errors, {}, `random identity ${identity.clubName} is valid`);
}

function baseInput(): NewCareerInput {
  return {
    managerName: "Fatih Terim",
    clubName: "Bartın İdmanyurdu",
    shortName: "BİY",
    countryId: ANADOLU.id,
    cityId: "bartin",
    colors: { primary: "#dc2626", secondary: "#f8fafc" },
    pattern: "stripes",
    difficulty: "normal",
    seed: "derby",
    startYear: 2026,
  };
}

assert.deepEqual(validateNewCareer(baseInput()), {});
{
  const errors = validateNewCareer({
    ...baseInput(),
    managerName: " a ",
    clubName: "x",
    shortName: "!",
    cityId: "atlantis",
    colors: { primary: "#DC2626", secondary: "#dc2626" },
    seed: "x".repeat(40),
  });
  assert.deepEqual(Object.keys(errors).sort(), ["cityId", "clubName", "colors", "managerName", "seed", "shortName"]);
}
assert.ok(validateNewCareer({ ...baseInput(), countryId: "nowhere" }).countryId);

const REAL_CLUBS = [
  "galatasaray", "fenerbahçe", "beşiktaş", "trabzonspor", "başakşehir", "bursaspor", "göztepe", "altay",
  "ankaragücü", "ankara gücü", "gençlerbirliği", "sivasspor", "konyaspor", "kayserispor", "antalyaspor",
  "alanyaspor", "samsunspor", "rizespor", "kasımpaşa", "hatayspor", "gaziantep fk", "adana demirspor",
  "kocaelispor", "sakaryaspor", "eskişehirspor", "denizlispor", "manisaspor", "malatyaspor", "erzurumspor",
  "boluspor", "giresunspor", "orduspor", "istanbulspor", "balıkesirspor", "bandırmaspor", "karşıyaka",
];

{
  const career = createCareer(
    { ...baseInput(), managerName: "  Fatih   Terim ", clubName: " Bartın  İdmanyurdu " },
    { id: "c1", now: 1000 },
  );
  const club = userClubOf(career);
  assert.equal(career.version, SAVE_VERSION);
  assert.equal(career.manager.name, "Fatih Terim");
  assert.equal(club.identity.name, "Bartın İdmanyurdu");
  assert.equal(club.identity.shortName, "BİY");
  assert.equal(career.seed, "derby");
  assert.equal(career.date.season, 2026);
  assert.equal(career.finances.balance, DIFFICULTIES.normal.startingBalance);
  assert.ok(club.identity.founded >= 1920 && club.identity.founded <= 2016);

  const again = createCareer(baseInput(), { id: "c2", now: 2000 });
  assert.deepEqual(again.world, career.world, "same seed, same world");
  assert.equal(again.rngState, career.rngState, "same seed, same rng state");
  assert.notDeepEqual(createCareer({ ...baseInput(), seed: "other" }, { id: "c5", now: 0 }).world.players, career.world.players);

  const other = createCareer({ ...baseInput(), seed: "" }, { id: "c3", now: 3000 });
  assert.equal(other.seed.length, 8, "blank seed gets a random one");

  assert.throws(() => createCareer({ ...baseInput(), clubName: "" }, { id: "c4", now: 0 }), InvalidCareerError);

  // Pyramid
  const { world } = career;
  const clubs = Object.values(world.clubs);
  const expectedClubs = ANADOLU.pyramid.reduce((s, t) => s + t.groups.length * t.clubsPerGroup, 0);
  assert.equal(clubs.length, expectedClubs);
  assert.equal(world.divisions.length, ANADOLU.pyramid.reduce((s, t) => s + t.groups.length, 0));
  const placed = world.divisions.flatMap((d) => d.clubIds);
  assert.equal(new Set(placed).size, clubs.length, "every club sits in exactly one division");
  for (const d of world.divisions) {
    const tier = ANADOLU.pyramid[d.tier - 1];
    assert.equal(d.clubIds.length, tier.clubsPerGroup, `${d.name} is full`);
    assert.ok(tier.groups.includes(d.name));
  }
  assert.equal(divisionOf(world, career.userClubId)!.tier, ANADOLU.pyramid.length, "user starts in the bottom tier");

  const names = clubs.map((c) => c.identity.name.toLocaleLowerCase("tr-TR"));
  assert.equal(new Set(names).size, names.length, "club names are unique");
  for (const name of names) {
    assert.ok(!REAL_CLUBS.includes(name), `${name} is a real club`);
    if (name !== "bartın idmanyurdu") assert.doesNotMatch(name, /^\S+spor$/, `${name} looks like a real "<City>spor"`);
  }

  // Squads
  const players = Object.values(world.players);
  assert.equal(players.length, clubs.length * SQUAD_TEMPLATE.length);
  assert.equal(new Set(players.map((p) => p.id)).size, players.length, "player ids are unique");
  assert.ok(players.every((p) => Number(p.id.slice(1)) < world.nextId), "nextId is past every id");
  const templateCounts = (positions: readonly string[]) =>
    POSITION_ORDER.map((pos) => positions.filter((p) => p === pos).length).join(",");
  for (const c of clubs) {
    const squad = squadOf(world, c.id);
    assert.equal(templateCounts(squad.map((p) => p.position)), templateCounts(SQUAD_TEMPLATE), `${c.identity.name} squad shape`);
  }
  for (const p of players) {
    const age = ageIn(p, 2026);
    assert.ok(age >= 17 && age <= 36, `initial age ${age}`);
  }
  const turkish = players.filter((p) => p.nationality === "TR").length / players.length;
  assert.ok(Math.abs(turkish - 0.6) < 0.05, `Turkish share ${turkish}`);
  for (const code of NATION_CODES) assert.ok(players.some((p) => p.nationality === code), `${code} players exist`);

  const tierStrength = ANADOLU.pyramid.map((_, i) => {
    const ids = world.divisions.filter((d) => d.tier === i + 1).flatMap((d) => d.clubIds);
    return ids.reduce((s, id) => s + teamStrength(squadOf(world, id)), 0) / ids.length;
  });
  for (let i = 1; i < tierStrength.length; i++) {
    assert.ok(tierStrength[i] < tierStrength[i - 1] - 4, `tier ${i + 1} is clearly weaker than tier ${i}`);
  }
}

{
  const levels = (["easy", "normal", "hard"] as const).map((difficulty) => userClubOf(createCareer({ ...baseInput(), difficulty }, { id: "d", now: 0 })).level);
  assert.ok(levels[0] > levels[1] && levels[1] > levels[2], "harder starts with a weaker club");
  const balances = Object.values(DIFFICULTIES).map((d) => d.startingBalance);
  assert.deepEqual([...balances].sort((a, b) => b - a), balances, "harder means less money");
}

// ─── Season end: retirement and youth ────────────────────────────────────────

{
  const career = createCareer(baseInput(), { id: "life", now: 0 });
  const before = career.world;
  const snapshot = JSON.stringify(before);
  const rng = Rng.fromSeed("life");
  const { world, retirements } = processSeasonEnd(before, ANADOLU, 2026, rng);

  assert.equal(JSON.stringify(before), snapshot, "the input world is not mutated");
  assert.equal(Object.keys(world.players).length, Object.keys(before.players).length, "pool size stays constant");
  assert.ok(retirements.length > 0);
  for (const r of retirements) {
    const old = before.players[r.playerId];
    assert.ok(ageIn(old, 2026) >= RETIREMENT_START_AGE, "nobody under 33 retires");
    assert.equal(world.players[r.playerId], undefined, "retired players leave the pool");
    const kid = world.players[r.replacementId];
    assert.equal(ageIn(kid, 2027), YOUTH_AGE, "the replacement is 16 next season");
    assert.equal(kid.clubId, old.clubId);
    assert.equal(kid.position, old.position);
  }
  const veterans = Object.values(before.players).filter((p) => ageIn(p, 2026) >= 39);
  for (const v of veterans) assert.equal(world.players[v.id], undefined, "39+ always retire");
  assert.ok(world.nextId > before.nextId);

  let w = world;
  let retired = retirements.length;
  for (let season = 2027; season < 2057; season++) {
    const result = processSeasonEnd(w, ANADOLU, season, rng);
    w = result.world;
    retired += result.retirements.length;
  }
  const finalPlayers = Object.values(w.players);
  assert.equal(finalPlayers.length, Object.keys(before.players).length, "pool stays constant over 30 seasons");
  assert.ok(finalPlayers.every((p) => ageIn(p, 2057) <= 39), "nobody plays past 39");
  const avgAge = finalPlayers.reduce((s, p) => s + ageIn(p, 2057), 0) / finalPlayers.length;
  assert.ok(avgAge > 22 && avgAge < 30, `average age stays sensible (${avgAge.toFixed(1)})`);
  assert.ok(retired / 31 > 80 && retired / 31 < 250, `retirements per season (${(retired / 31).toFixed(0)})`);
  for (const c of Object.values(w.clubs)) {
    assert.equal(squadOf(w, c.id).length, SQUAD_TEMPLATE.length, "squads keep their size");
  }
}

{
  const rng = Rng.fromSeed("odds");
  const thirtyThree = Array.from({ length: 4000 }, (_, i) =>
    spawn(rng, { id: `v${i}`, age: 33, season: 2026 }),
  );
  const world = {
    countryId: ANADOLU.id,
    clubs: { c: { id: "c", identity: baseClubIdentity(), level: 60 } },
    players: Object.fromEntries(thirtyThree.map((p) => [p.id, p])),
    divisions: [],
    nextId: 1,
  };
  const share = processSeasonEnd(world, ANADOLU, 2026, rng).retirements.length / thirtyThree.length;
  assert.ok(Math.abs(share - retirementChance(33)) < 0.02, `33-year-olds retire at the table rate (${share})`);
}

function baseClubIdentity() {
  const input = baseInput();
  return {
    name: input.clubName,
    shortName: input.shortName,
    countryId: input.countryId,
    cityId: input.cityId,
    colors: input.colors,
    pattern: input.pattern,
    founded: 1950,
  };
}

// ─── Save format ─────────────────────────────────────────────────────────────

{
  const career = createCareer(baseInput(), { id: "save-1", now: 5000 });
  const roundTrip = migrateSave(JSON.parse(JSON.stringify(career)));
  assert.deepEqual(roundTrip, career, "a current save survives serialisation unchanged");

  const meta = toMeta(career);
  assert.equal(meta.id, "save-1");
  assert.equal(meta.club.name, "Bartın İdmanyurdu");
  assert.equal(meta.managerName, "Fatih Terim");
  assert.equal(meta.season, 2026);
  meta.club.colors.primary = "#000000";
  assert.equal(userClubOf(career).identity.colors.primary, "#dc2626", "meta does not share objects with the save");

  assert.throws(() => migrateSave(null), SaveFormatError);
  assert.throws(() => migrateSave({ version: 0 }), SaveFormatError);
  assert.throws(() => migrateSave({ version: "1" }), SaveFormatError);
  assert.throws(() => migrateSave({ ...career, version: SAVE_VERSION + 1 }), /daha yeni/);
  const { world: _world, ...broken } = career;
  assert.throws(() => migrateSave(broken), /bozuk/);
}

{
  const v1 = {
    version: 1,
    id: "old",
    createdAt: 1,
    updatedAt: 2,
    seed: "phase0",
    rngState: 12345,
    difficulty: "hard",
    manager: { name: "Eski Menajer" },
    club: { ...baseClubIdentity(), name: "Kars Atletik", shortName: "KAR", cityId: "kars", founded: 1966 },
    date: { season: 2026, week: 0 },
    finances: { balance: 120_000 },
  };
  const migrated = migrateSave(structuredClone(v1));
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal("club" in migrated, false, "the v1 club field is folded into the world");
  assert.deepEqual(userClubOf(migrated).identity, v1.club, "the v1 club keeps its identity");
  assert.equal(divisionOf(migrated.world, migrated.userClubId)!.tier, ANADOLU.pyramid.length);
  assert.equal(migrated.finances.balance, 120_000);
  assert.notEqual(migrated.rngState, v1.rngState);
  assert.deepEqual(migrateSave(structuredClone(v1)), migrated, "migration is deterministic");
  assert.equal(toMeta(migrated).club.name, "Kars Atletik");

  assert.throws(() => migrateSave({ ...v1, club: undefined }), SaveFormatError, "unmigratable v1 saves fail cleanly");
  assert.equal(migrated.date.day, 0);
  assert.equal("week" in migrated.date, false);
  assert.ok(migrated.calendar.events.some((event) => event.kind === "season_end"));
  assert.equal(migrated.standings.tables[divisionOf(migrated.world, migrated.userClubId)!.id].length, 14);
}

// ─── Calendar, fixtures, standings ───────────────────────────────────────────

assert.equal(weekdayOf(2026, 1, 1), 4, "1 Jan 2026 is a Thursday");
assert.equal(weekdayOf(2026, 8, 1), 6, "1 Aug 2026 is a Saturday");
{
  const opening = calendarDay({ season: 2026, day: 0 });
  assert.deepEqual({ year: opening.year, month: opening.month, day: opening.day, weekday: opening.weekday }, { year: 2026, month: 8, day: 1, weekday: 6 });
  const september = calendarDay({ season: 2026, day: 31 });
  assert.equal(september.month, 9);
  assert.equal(september.day, 1);
  assert.equal(firstMatchDay(2026), 7, "first match is a week after opening Saturday");
}

function assertRoundRobin(ids: string[]) {
  const fixtures = doubleRoundRobin(ids);
  const rounds = ids.length * 2 - 2;
  assert.equal(fixtures.length, rounds * (ids.length / 2), `${ids.length} clubs`);
  const seen = new Set<string>();
  const homes = new Map(ids.map((id) => [id, 0]));
  const aways = new Map(ids.map((id) => [id, 0]));
  for (let round = 1; round <= rounds; round++) {
    const playing = new Set<string>();
    for (const fixture of fixtures.filter((item) => item.round === round)) {
      assert.equal(playing.has(fixture.homeClubId) || playing.has(fixture.awayClubId), false);
      playing.add(fixture.homeClubId);
      playing.add(fixture.awayClubId);
      const key = [fixture.homeClubId, fixture.awayClubId].sort().join("-") + (fixture.homeClubId < fixture.awayClubId ? "" : "");
      const directed = `${fixture.homeClubId}>${fixture.awayClubId}`;
      assert.equal(seen.has(directed), false, directed);
      seen.add(directed);
      homes.set(fixture.homeClubId, (homes.get(fixture.homeClubId) ?? 0) + 1);
      aways.set(fixture.awayClubId, (aways.get(fixture.awayClubId) ?? 0) + 1);
      void key;
    }
    assert.equal(playing.size, ids.length, `round ${round} includes everyone`);
  }
  for (const id of ids) {
    assert.equal(homes.get(id), ids.length - 1, `${id} home games`);
    assert.equal(aways.get(id), ids.length - 1, `${id} away games`);
  }
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      assert.ok(seen.has(`${ids[i]}>${ids[j]}`) && seen.has(`${ids[j]}>${ids[i]}`));
    }
  }
}
assertRoundRobin(["a", "b", "c", "d"]);
assertRoundRobin(Array.from({ length: 14 }, (_, i) => `c${i}`));
assertRoundRobin(Array.from({ length: 18 }, (_, i) => `c${i}`));
assert.throws(() => doubleRoundRobin(["a", "b", "c"]), /even/);

{
  const career = createCareer(baseInput(), { id: "cal", now: 1 });
  const again = createCareer(baseInput(), { id: "cal-2", now: 2 });
  assert.deepEqual(again.calendar, career.calendar, "same seed, same calendar");
  assert.deepEqual(again.standings, career.standings);
  assert.equal(career.date.day, 0);
  assert.ok(career.calendar.events.every((event) => event.status === "pending" && event.day > 0));
  const userGames = career.calendar.events.filter(
    (event) => event.kind === "match" && (event.homeClubId === career.userClubId || event.awayClubId === career.userClubId),
  );
  assert.equal(userGames.length, 26, "14-club division plays 26 rounds");
  assert.ok(nextUserFixture(career)?.day === firstMatchDay(2026));

  const frozen = structuredClone(career);
  const quiet = advanceDay(career);
  assert.deepEqual(career, frozen, "advanceDay does not mutate its input");
  assert.equal(quiet.save.date.day, 1);
  assert.equal(quiet.report.matches.length, 0);
  assert.equal(quiet.save.rngState, career.rngState, "a rest day does not draw from the rng");
  assert.ok(quiet.save.calendar.events.every((event) => event.status === "pending"));

  const matchday = advanceToNextMatch(career);
  assert.equal(matchday.save.date.day, firstMatchDay(2026));
  assert.equal(matchday.report.matches.length, 75, "every division plays on the shared match day");
  const mine = matchday.report.matches.filter((match) => match.homeClubId === career.userClubId || match.awayClubId === career.userClubId);
  assert.equal(mine.length, 1);
  assert.ok(mine[0].commentary && mine[0].commentary.length > 2, "the user's match keeps its commentary");
  const toldGoals = mine[0].commentary!.filter((line) => line.text.includes("GOOOL")).length;
  assert.equal(toldGoals, mine[0].result.homeGoals + mine[0].result.awayGoals, "a goal line exists only for a goal");
  const closing = mine[0].commentary![mine[0].commentary!.length - 1];
  assert.equal(closing.homeGoals, mine[0].result.homeGoals);
  assert.equal(closing.awayGoals, mine[0].result.awayGoals);
  const otherMatch = matchday.report.matches.find((match) => match.eventId !== mine[0].eventId);
  assert.equal(otherMatch?.commentary, null, "other fixtures are not narrated");
  const stored = matchday.save.calendar.events.find((event) => event.kind === "match" && event.id === mine[0].eventId);
  assert.ok(stored && stored.kind === "match" && stored.commentary && stored.commentary.length === mine[0].commentary!.length);
  const playedToday = matchday.save.calendar.events.filter((event) => event.day === firstMatchDay(2026));
  assert.ok(playedToday.length > 0 && playedToday.every((event) => event.status === "done" && event.kind === "match" && event.result));
  assert.ok(matchday.save.calendar.events.filter((event) => event.day !== firstMatchDay(2026)).every((event) => event.status === "pending"));
  assert.ok(mine[0].result.homeGoals >= 0 && mine[0].result.awayGoals >= 0);
  const replay = advanceToNextMatch(createCareer(baseInput(), { id: "cal-3", now: 3 }));
  assert.deepEqual(
    replay.report.matches.map((match) => match.result),
    matchday.report.matches.map((match) => match.result),
    "match day scores follow the save's rng",
  );
  const table = matchday.save.standings.tables[divisionOf(matchday.save.world, matchday.save.userClubId)!.id];
  assert.ok(table.every((row) => row.played === 1));
  const divisionId = divisionOf(career.world, career.userClubId)!.id;
  const divisionMatches = matchday.report.matches.filter((match) => match.divisionId === divisionId);
  const awarded = divisionMatches.reduce((sum, match) => sum + (match.result.homeGoals === match.result.awayGoals ? 2 : 3), 0);
  assert.equal(table.reduce((sum, row) => sum + row.points, 0), awarded);
  for (const row of table) {
    assert.equal(row.home.played + row.away.played, row.played);
    assert.equal(row.home.points + row.away.points, row.points);
    assert.equal(row.form.length, 1);
    assert.ok(row.zone === "safe" || row.played > 0);
  }
  assert.equal(table.filter((row) => row.zone === "title").length, 1);
  assert.equal(table.filter((row) => row.zone === "promotion").length, 3, "BAL sends four clubs up; the leader is the title row");
  assert.equal(table.filter((row) => row.zone === "relegation").length, 0);
  assert.ok(table.some((row) => row.title === "leader"));
  assert.equal(divisionLegend(ANADOLU.pyramid[4]), "İlk 4 yükselir.");
  assert.equal(divisionLegend(ANADOLU.pyramid[0]), "Şampiyon ligde kalır. Son 3 düşer.");
}

{
  assert.ok(duelChance(80, 40) > duelChance(40, 80), "the stronger rating is the likelier one");
  assert.ok(duelChance(80, 40) > 0.6 && duelChance(40, 80) < 0.4);
  assert.ok(duelChance(50 * HOME_BOOST, 50) > duelChance(50, 50));
  assert.ok(freshnessOf(90, 0, 70, 20) > freshnessOf(50, 70, 40, 80) * 1.15, "fatigue and condition change a rating");
  assert.ok(weatherFactor("rain", "pass") < weatherFactor("clear", "pass"));
  assert.equal(weatherFactor("clear", "shot"), 1);
}

function played(id: string, day: number, home: string, away: string, homeGoals: number, awayGoals: number): MatchEvent {
  return {
    id,
    season: 2026,
    day,
    status: "done",
    kind: "match",
    divisionId: "d",
    round: day,
    homeClubId: home,
    awayClubId: away,
    result: { homeGoals, awayGoals },
  };
}

{
  const names = (id: string) => id;
  const spec = { promotePerGroup: 1, promoteBestRunnersUp: 0, relegatePerGroup: 1 };
  const matches = [
    played("1", 1, "a", "b", 2, 0),
    played("2", 2, "a", "c", 2, 0),
    played("3", 3, "a", "d", 2, 0),
    played("4", 4, "b", "a", 0, 1),
    played("5", 5, "c", "a", 0, 1),
    played("6", 6, "b", "d", 1, 1),
    played("7", 7, "c", "d", 1, 1),
  ];
  const table = buildDivisionTable(["a", "b", "c", "d"], names, matches, spec, new Set());
  const byId = new Map(table.map((row) => [row.clubId, row]));
  assert.equal(byId.get("a")!.title, "champion", "a lead nobody can catch");
  assert.equal(byId.get("a")!.points, 15);
  assert.equal(byId.get("a")!.home.won, 3);
  assert.equal(byId.get("a")!.away.won, 2);
  assert.deepEqual(byId.get("a")!.form, ["W", "W", "W", "W", "W"]);
  assert.equal(byId.get("a")!.home.points + byId.get("a")!.away.points, 15);
  for (const id of ["b", "c", "d"]) assert.equal(byId.get(id)!.title, "eliminated", id);
  assert.equal(table[0].zone, "title");
  assert.equal(table.filter((row) => row.zone === "relegation").length, 1);

  const early = buildDivisionTable(["a", "b", "c", "d"], names, [played("1", 1, "a", "b", 1, 0)], spec, new Set());
  assert.equal(early[0].clubId, "a");
  assert.equal(early[0].title, "leader");
  assert.ok(early.slice(1).every((row) => row.title === "contending"));
  const blank = buildDivisionTable(["b", "a"], names, [], spec, new Set());
  assert.deepEqual(blank.map((row) => row.clubId), ["a", "b"], "an unplayed table sorts by name");
  assert.ok(blank.every((row) => row.zone === "safe" && row.title === "contending"));
}

{
  const specTop = { name: "Üst", groups: ["Üst"], clubsPerGroup: 4, level: 50, promotePerGroup: 0, promoteBestRunnersUp: 0, relegatePerGroup: 3 };
  const specBottom = { name: "Alt", groups: ["A", "B"], clubsPerGroup: 4, level: 40, promotePerGroup: 1, promoteBestRunnersUp: 1, relegatePerGroup: 0 };
  const country: Country = {
    id: "test",
    name: "Test",
    cities: [],
    nationalityWeights: { TR: 1, IT: 1, ES: 1, FR: 1, EN: 1 },
    pyramid: [specTop, specBottom],
  };
  const stub = (id: string): Club => ({
    id,
    level: 40,
    identity: { name: id, shortName: id.toUpperCase(), countryId: "test", cityId: "x", colors: { primary: "#111", secondary: "#eee" }, pattern: "solid", founded: 1950 },
    tactic: { pressing: 50, tempo: 50, width: 50, line: 50 },
    plan: { formation: "4-4-2", mentality: "balanced", tempo: "normal", pressing: "medium", line: "normal", width: "normal", lineup: [] },
    cohesion: 60,
    pitch: 50,
  });
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];
  const clubs = Object.fromEntries(ids.map((id) => [id, stub(id)])) as Record<string, Club>;
  const divisions = [
    { id: "d1", tier: 1, name: "Üst", clubIds: ["a", "b", "c", "d"] },
    { id: "d2", tier: 2, name: "A", clubIds: ["e", "f", "g", "h"] },
    { id: "d3", tier: 2, name: "B", clubIds: ["i", "j", "k", "l"] },
  ];
  const world: World = { countryId: "test", clubs, players: {}, divisions, nextId: 1 };
  const line = (clubId: string, position: number, points: number): StandingRow => ({
    clubId,
    position,
    played: 6,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: points,
    goalsAgainst: 0,
    points,
    form: [],
    home: { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    away: { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    zone: "safe",
    title: "contending",
  });
  const standings = {
    tables: {
      d1: [line("a", 1, 40), line("b", 2, 30), line("c", 3, 20), line("d", 4, 10)],
      d2: [line("e", 1, 50), line("f", 2, 40), line("g", 3, 10), line("h", 4, 0)],
      d3: [line("i", 1, 48), line("j", 2, 20), line("k", 3, 5), line("l", 4, 0)],
    },
  };
  const moved = applyMovements(world, standings, country);
  assert.deepEqual(world.divisions.map((division) => division.clubIds), divisions.map((division) => division.clubIds), "movement does not mutate");
  const byId = new Map(moved.divisions.map((division) => [division.id, division.clubIds]));
  assert.deepEqual(byId.get("d1"), ["a", "e", "f", "i"], "group winners and the best runner-up go up");
  assert.deepEqual(byId.get("d2"), ["g", "h", "b", "c"]);
  assert.deepEqual(byId.get("d3"), ["j", "k", "l", "d"]);
  assert.equal(moved.moves.filter((move) => move.direction === "promoted").map((move) => move.clubId).sort().join(), "e,f,i");
  assert.ok(moved.moves.find((move) => move.clubId === "j") === undefined, "the weaker runner-up stays");
  assert.equal(moved.moves.filter((move) => move.direction === "relegated").length, 3);
}

{
  const current = createCareer(baseInput(), { id: "v2", now: 9 });
  const { calendar: _calendar, standings: _standings, ...rest } = current;
  const v2 = { ...rest, version: 2, date: { season: 2026, week: 4 } };
  const migrated = migrateSave(structuredClone(v2));
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal(migrated.date.day, 0);
  assert.equal("week" in migrated.date, false);
  assert.deepEqual(migrated.calendar, current.calendar, "a phase 1 save grows the calendar of its existing world");
  assert.equal(migrated.rngState, current.rngState);
  assert.deepEqual(migrateSave(structuredClone(v2)), migrated);
}

{
  let save = createCareer(baseInput(), { id: "year", now: 4 });
  const pool = Object.keys(save.world.players).length;
  let guard = 0;
  let recapMoves = 0;
  while (guard++ < 400) {
    const step = advanceDay(save);
    if (step.report.season) {
      for (const division of save.world.divisions) {
        const rows = save.standings.tables[division.id];
        const games = (division.clubIds.length - 1) * 2;
        let goalsFor = 0;
        let goalsAgainst = 0;
        for (const row of rows) {
          assert.equal(row.played, games, division.name);
          assert.equal(row.points, row.won * 3 + row.drawn);
          assert.equal(row.home.played + row.away.played, row.played);
          assert.equal(row.home.points + row.away.points, row.points);
          assert.equal(row.form.length, row.played);
          assert.equal(row.form.filter((outcome) => outcome === "W").length, row.won);
          goalsFor += row.goalsFor;
          goalsAgainst += row.goalsAgainst;
        }
        assert.equal(goalsFor, goalsAgainst);
        assert.equal(rows[0].title, "champion");
        assert.equal(rows.filter((row) => row.title === "champion").length, 1);
        assert.ok(rows.slice(1).every((row) => row.title === "eliminated"));
      }
      recapMoves = step.report.season.moves.length;
      assert.ok(step.report.season.userPosition >= 1);
      assert.ok(step.report.season.retirements > 0);
      save = step.save;
      break;
    }
    save = step.save;
  }
  assert.ok(guard < 400, "the season rolls");
  assert.equal(save.date.season, 2027);
  assert.equal(save.date.day, 0);
  assert.ok(recapMoves > 0);
  const placed = new Set<string>();
  for (const division of save.world.divisions) {
    assert.equal(division.clubIds.length, ANADOLU.pyramid[division.tier - 1].clubsPerGroup);
    for (const id of division.clubIds) {
      assert.equal(placed.has(id), false);
      placed.add(id);
    }
  }
  assert.equal(placed.size, Object.keys(save.world.clubs).length);
  assert.equal(Object.keys(save.world.players).length, pool, "retirements are replaced");
  assert.ok(save.calendar.events.every((event) => event.status === "pending" && event.season === 2027));
  const home = divisionOf(save.world, save.userClubId)!;
  assert.ok(save.standings.tables[home.id].every((row) => row.played === 0 && row.zone === "safe"));
  assert.equal(buildSeasonCalendar(save.world, 2027).events.length, save.calendar.events.length);
}

{
  const lines = clubSeasonLines(
    {
      endedSeason: 2026,
      userPosition: 4,
      userPoints: 40,
      userDivisionId: "d",
      userDivisionName: "Bölgesel Amatör Lig",
      championClubId: "c9",
      moves: [],
      retirements: 39,
      userRetirements: ["Emre Alkaya"],
    },
    "Bartın İdmanyurdu",
    "Aydın Akınspor",
    false,
    "Liginde kaldı.",
  );
  const text = lines.join(" ");
  assert.ok(text.includes("Bartın İdmanyurdu"));
  assert.ok(text.includes("Emre Alkaya futbolu bıraktı."));
  assert.equal(text.includes("16 yaş"), false);
  assert.equal(text.includes("oyuncular geldi"), false);
  assert.equal(text.includes("kulüp yükseldi"), false);
  assert.equal(text.includes("39"), false);
}

function sampleAction(overrides: Partial<MatchAction>): MatchAction {
  return {
    minute: 18,
    half: 1,
    moveId: 3,
    teamId: "home",
    playerId: "scorer",
    opponentId: "keeper",
    zone: "box",
    kind: "shot",
    result: "goal",
    contest: { attackStat: "finishing", attackRating: 72, defendStat: "reflexes", defendRating: 61, chance: 0.54 },
    setupPlayerId: "passer",
    penalty: false,
    card: "none",
    injury: null,
    ...overrides,
  };
}

{
  const names: Record<string, string> = { scorer: "Ali Gol", passer: "Veli Pas", keeper: "Can Kale", fouler: "Emre Sert" };
  const ctx = {
    homeClubId: "home",
    awayClubId: "away",
    homeShort: "BAR",
    awayShort: "AYD",
    weather: "clear" as const,
    nameOf: (id: string) => names[id] ?? "",
  };
  const pass = sampleAction({ playerId: "passer", opponentId: "fouler", kind: "pass", result: "kept", zone: "attack" });
  const goal = sampleAction({});
  const lines = narrate([pass, goal], new Rng(1), ctx);
  const goalLine = lines.find((line) => line.tone === "goal");
  assert.ok(goalLine);
  assert.ok(goalLine.text.includes("Ali Gol"));
  assert.ok(goalLine.text.includes("Veli Pas"), "the assist is the pass that happened");
  assert.equal(lines.some((line) => line.text.includes("Hayalet")), false);
  assert.equal(narrate([pass], new Rng(1), ctx).some((line) => line.text.includes("GOOOL")), false);

  const wordings = new Set<string>();
  for (let seed = 1; seed <= 24; seed++) {
    const told = narrate([pass, goal], new Rng(seed), ctx).find((line) => line.tone === "goal");
    if (told) wordings.add(told.text);
  }
  assert.ok(wordings.size >= 2, "one goal has more than one sentence");

  const foul = sampleAction({
    playerId: "fouler",
    opponentId: "scorer",
    kind: "foul",
    result: "foul",
    card: "yellow",
    zone: "middle",
    contest: { attackStat: "dribbling", attackRating: 60, defendStat: "composure", defendRating: 40, chance: 0.6 },
  });
  const yellow = narrate([foul], new Rng(2), ctx).find((line) => line.text.includes("Sarı kart"));
  assert.ok(yellow && yellow.text.includes("Emre Sert"));
  assert.equal(yellow.importance, "notable");

  const red = narrate([sampleAction({ ...foul, card: "red", result: "foul" })], new Rng(3), ctx).find((line) => line.tone === "red");
  assert.ok(red && red.importance === "major" && red.text.includes("KIRMIZI"));

  const corner = sampleAction({ playerId: "passer", opponentId: null, kind: "cross", result: "kept", zone: "wing", corner: true });
  const tackle = sampleAction({ playerId: "scorer", opponentId: "fouler", kind: "dribble", result: "lost", zone: "attack" });
  const rich = narrate([corner, tackle, pass, goal], new Rng(4), ctx);
  assert.ok(rich.some((line) => /korner|köşe/i.test(line.text)));
  assert.ok(rich.some((line) => line.text.includes("Emre Sert") || line.text.includes("Ali Gol")));
  assert.ok(rich.filter((line) => line.tone === "goal").length === 1);
  assert.ok(rich.length >= 6, "a move is told in more than the goal and the whistle");
}

{
  const career = createCareer(baseInput(), { id: "engine", now: 8 });
  const division = divisionOf(career.world, career.userClubId)!;
  const opponentId = division.clubIds.find((id) => id !== career.userClubId)!;
  const homeClub = career.world.clubs[career.userClubId];
  const awayClub = career.world.clubs[opponentId];
  const homeSquad = squadOf(career.world, career.userClubId);
  const awaySquad = squadOf(career.world, opponentId);
  const input = { homeClub, awayClub, homeSquad, awaySquad, day: 7, record: true };
  const once = playMatch(new Rng(hashSeed("same")), input);
  const twice = playMatch(new Rng(hashSeed("same")), input);
  assert.deepEqual(once.result, twice.result);
  assert.deepEqual(once.commentary, twice.commentary);
  assert.deepEqual(once.weather, twice.weather);

  const banned = homeSquad.find((player) => player.position !== "GK")!;
  const bannedSquad = homeSquad.map((player) =>
    player.id === banned.id ? { ...player, form: { ...player.form, banMatches: 1 } } : player,
  );
  const sat = playMatch(new Rng(4), { ...input, homeSquad: bannedSquad });
  assert.equal(sat.homeXI.includes(banned.id), false, "a banned player misses the match");
  assert.equal(sat.effects.find((effect) => effect.playerId === banned.id)?.form.banMatches, 0, "the ban is served");
  const hurt = homeSquad.find((player) => player.position === "ST")!;
  const hurtSquad = homeSquad.map((player) =>
    player.id === hurt.id ? { ...player, form: { ...player.form, injuryDays: 12 } } : player,
  );
  assert.equal(pickXI(hurtSquad).some((player) => player.id === hurt.id), false);

  let goals = 0;
  let highest = 0;
  let foundGoal = false;
  let talk = 0;
  let redMatch: ReturnType<typeof playMatch> | null = null;
  const hops: number[] = [];
  for (let i = 0; i < 24; i++) {
    const played = playMatch(new Rng(hashSeed(`batch-${i}`)), { ...input, day: 40 + i });
    const total = played.result.homeGoals + played.result.awayGoals;
    goals += total;
    talk += played.commentary.length;
    highest = Math.max(highest, played.result.homeGoals, played.result.awayGoals);
    assert.equal(played.commentary.filter((line) => line.text.includes("GOOOL")).length, total);
    const squadNames = new Set([...homeSquad, ...awaySquad].map(fullName));
    for (const line of played.commentary) {
      if (!line.text.includes("GOOOL") && line.tone !== "goal") continue;
      const named = [...squadNames].filter((name) => line.text.includes(name));
      assert.ok(named.length > 0, line.text);
    }
    const goalLines = played.commentary.filter((line) => line.tone === "goal");
    const scored = played.actions.filter((action) => action.result === "goal");
    scored.forEach((goal, goalIndex) => {
      foundGoal = true;
      assert.ok(goal.contest);
      assert.equal(goal.contest!.chance, duelChance(goal.contest!.attackRating, goal.contest!.defendRating));
      assert.ok(
        goal.contest!.defendStat === "reflexes" || goal.contest!.defendStat === "oneOnOnes" || goal.contest!.defendStat === "gkPositioning",
        "the finish is a contest with the keeper",
      );
      const move = played.actions.filter((action) => action.moveId === goal.moveId && action.half === goal.half && played.actions.indexOf(action) <= played.actions.indexOf(goal));
      assert.equal(move[move.length - 1], goal);
      const scorerName = fullName([...homeSquad, ...awaySquad].find((player) => player.id === goal.playerId)!);
      const told = goalLines[goalIndex];
      assert.ok(told && told.text.includes(scorerName), told?.text ?? "missing goal line");
      if (!goal.penalty) {
        const assist = move.filter((action) => action !== goal && action.teamId === goal.teamId && action.result === "kept" && action.playerId !== goal.playerId && (action.kind === "pass" || action.kind === "long" || action.kind === "cross")).at(-1);
        if (assist) {
          const assistName = fullName([...homeSquad, ...awaySquad].find((player) => player.id === assist.playerId)!);
          assert.ok(told.text.includes(assistName), `${told.text} should name ${assistName}`);
        }
      }
    });
    for (const frame of played.frames) {
      if (!frame.goal) continue;
      const inNet = frame.home ? frame.bx >= 98 : frame.bx <= 2;
      assert.ok(inNet && Math.abs(frame.by - 32) < 1, `the ball is in the net (${frame.bx.toFixed(1)}, ${frame.by.toFixed(1)})`);
    }
    for (let index = 1; index < played.frames.length; index++) {
      const frame = played.frames[index];
      const previous = played.frames[index - 1];
      if (frame.kind !== "pass" || frame.result !== "kept" || previous.goal) continue;
      hops.push(Math.hypot(frame.bx - previous.bx, frame.by - previous.by));
    }
    if (!redMatch && played.actions.some((action) => action.card === "red" || action.card === "second-yellow")) redMatch = played;
  }
  const ordered = hops.slice().sort((a, b) => a - b);
  const medianHop = ordered[Math.floor(ordered.length / 2)] ?? 0;
  assert.ok(hops.length > 20, "short passes happened");
  assert.ok(medianHop < 42, `short passes stay with a neighbour (median ${medianHop.toFixed(1)})`);
  const markers = formationSlots("4-4-2").map((slot, slotIndex) => ({ id: String(slotIndex), slotIndex, out: false, role: slot.role }));
  const standing = placeTeam(markers, "4-4-2", "home", BALANCED_PLAN, { x: 50, y: 32 }, null, true);
  const walking = placeTeam(markers, "4-4-2", "home", BALANCED_PLAN, { x: 72, y: 30 }, "6", false, { zone: "attack", step: 4, hasBall: true });
  const later = placeTeam(markers, "4-4-2", "home", BALANCED_PLAN, { x: 72, y: 30 }, "6", false, { zone: "attack", step: 9, hasBall: true });
  const shifted = walking.reduce((sum, point, index) => sum + Math.abs(point.x - standing[index].x) + Math.abs(point.y - standing[index].y), 0);
  const wandered = later.reduce((sum, point, index) => sum + Math.abs(point.x - walking[index].x) + Math.abs(point.y - walking[index].y), 0);
  assert.ok(shifted > 30, `the side steps up with the ball (${shifted.toFixed(1)})`);
  assert.ok(wandered > 8, `players keep moving between phases (${wandered.toFixed(1)})`);

  assert.ok(foundGoal, "a goal turned up");
  assert.ok(highest <= 9, `scoreline stayed plausible (${highest})`);
  assert.ok(goals / 24 > 0.6 && goals / 24 < 6, `goals per match ${ (goals / 24).toFixed(2) }`);
  assert.ok(talk / 24 >= 12, `commentary stays full (${(talk / 24).toFixed(1)})`);

  const paint = (squad: Player[], value: number, tag: string): Player[] =>
    squad.map((player) => ({
      ...player,
      id: `${tag}-${player.id}`,
      attributes: Object.fromEntries(ALL_STATS.map((id) => [id, value])) as Attributes,
      form: { condition: 90, fatigue: 0, morale: 60, injuryDays: 0, banMatches: 0 },
    }));
  let strongGoals = 0;
  let weakGoals = 0;
  for (let i = 0; i < 12; i++) {
    const played = playMatch(new Rng(hashSeed(`gap-${i}`)), {
      ...input,
      homeSquad: paint(homeSquad, 86, "s"),
      awaySquad: paint(awaySquad, 32, "w"),
      record: false,
    });
    strongGoals += played.result.homeGoals;
    weakGoals += played.result.awayGoals;
  }
  assert.ok(strongGoals > weakGoals * 1.8, `attributes decide matches (${strongGoals} to ${weakGoals})`);

  if (!redMatch) {
    for (let i = 0; i < 80 && !redMatch; i++) {
      const played = playMatch(new Rng(hashSeed(`card-${i}`)), { ...input, record: true, day: 20 });
      if (played.actions.some((action) => action.card === "red" || action.card === "second-yellow")) redMatch = played;
    }
  }
  assert.ok(redMatch, "a red card showed up");
  const index = redMatch.actions.findIndex((action) => action.card === "red" || action.card === "second-yellow");
  const card = redMatch.actions[index];
  assert.equal(redMatch.actions.slice(index + 1).some((action) => action.playerId === card.playerId), false, "a red card takes the player off");
  assert.ok((redMatch.effects.find((effect) => effect.playerId === card.playerId)?.form.banMatches ?? 0) >= 1);
  const left = new Set(redMatch.actions.slice(index + 1).filter((action) => action.teamId === card.teamId).map((action) => action.playerId));
  assert.ok(left.size <= 10, "the side plays on with ten");
}

{
  const current = createCareer(baseInput(), { id: "v3", now: 11 });
  const stripped = structuredClone(current);
  stripped.version = 3;
  for (const player of Object.values(stripped.world.players)) delete (player as { form?: unknown }).form;
  for (const club of Object.values(stripped.world.clubs)) {
    delete (club as { tactic?: unknown }).tactic;
    delete (club as { cohesion?: unknown }).cohesion;
    delete (club as { pitch?: unknown }).pitch;
  }
  const migrated = migrateSave(structuredClone(stripped));
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal(migrated.rngState, current.rngState, "filling fitness does not draw the career rng");
  const sampleId = Object.keys(current.world.players)[0];
  assert.deepEqual(migrated.world.players[sampleId].attributes, current.world.players[sampleId].attributes);
  assert.ok(migrated.world.players[sampleId].form);
  assert.ok(migrated.world.clubs[current.userClubId].tactic);
  assert.ok(migrated.world.clubs[current.userClubId].plan.formation);
  assert.equal(migrated.heldMatch, null);
  assert.deepEqual(migrated.trainingPlans, {});
  assert.equal(migrated.trainingPrefs, null);
  assert.deepEqual(migrated.weekGains, []);
  assert.equal(migrated.inbox[0]?.id, "welcome");
  assert.deepEqual(migrateSave(structuredClone(stripped)), migrated, "v3 migration is deterministic");
}

{
  for (const id of FORMATION_IDS) {
    const slots = formationSlots(id);
    assert.equal(slots.length, 11, id);
    assert.equal(slots.filter((slot) => slot.role === "GK").length, 1, id);
  }
  assert.ok(mentalityLean("very-defensive", 80, "defend") > 1);
  assert.ok(mentalityLean("very-defensive", 80, "attack") < 1);
  assert.ok(mentalityLean("very-attacking", 85, "attack") > mentalityLean("very-attacking", 40, "attack"));
  const balanced = duelChance(60, 55);
  const packed = duelChance(60 * mentalityLean("very-attacking", 60, "attack"), 55 * mentalityLean("very-defensive", 70, "defend"));
  assert.ok(packed < balanced, "a deep block makes the same shot less likely");

  const career = createCareer(baseInput(), { id: "desk", now: 21 });
  const division = divisionOf(career.world, career.userClubId)!;
  const opponentId = division.clubIds.find((id) => id !== career.userClubId)!;
  const homeClub = career.world.clubs[career.userClubId];
  const awayClub = career.world.clubs[opponentId];
  const homeSquad = squadOf(career.world, career.userClubId);
  const awaySquad = squadOf(career.world, opponentId);
  const input = { homeClub, awayClub, homeSquad, awaySquad, day: 12, record: true };
  const auto = pickXI(homeSquad, "4-4-2");
  const flipped = auto.slice();
  const swap = flipped[10];
  flipped[10] = flipped[5];
  flipped[5] = swap;
  const again = pickXI(homeSquad, "4-4-2", flipped.map((player) => player.id));
  assert.equal(again[10].id, flipped[10].id, "a chosen player keeps that slot");
  assert.equal(again[5].id, flipped[5].id);

  let defensive = 0;
  let attacking = 0;
  for (let i = 0; i < 14; i++) {
    const seed = hashSeed(`mind-${i}`);
    const low = withPlan(homeClub, { ...BALANCED_PLAN, mentality: "very-defensive" }, "mentality");
    const high = withPlan(homeClub, { ...BALANCED_PLAN, mentality: "very-attacking" }, "mentality");
    defensive += playMatch(new Rng(seed), { ...input, homeClub: low, record: false }).result.homeGoals;
    attacking += playMatch(new Rng(seed), { ...input, homeClub: high, record: false }).result.homeGoals;
  }
  assert.ok(attacking > defensive, `attacking mentality scores more (${attacking} to ${defensive})`);

  const session = createSession(new Rng(9), input);
  const off = session.state.home.bodies[10].player.id;
  const on = session.state.home.bench[0].id;
  assert.equal(substitute(session, "home", off, on), null);
  playOut(session);
  const swapped = completeSession(session);
  assert.equal(swapped.actions.some((action) => action.playerId === off), false, "a substituted player does not touch the ball");
  assert.ok(swapped.effects.some((effect) => effect.playerId === on), "the replacement is on the teamsheet");

  const held = advanceToNextMatch(career, { holdUserMatch: true });
  assert.ok(held.save.heldMatch, "the user's match waits for a lineup");
  const waiting = pendingUserMatch(held.save);
  assert.ok(waiting && waiting.status === "pending");
  const others = held.save.calendar.events.filter(
    (event) => event.kind === "match" && event.day === held.save.date.day && event.id !== held.save.heldMatch?.eventId,
  );
  assert.ok(others.length > 0 && others.every((event) => event.kind === "match" && event.status === "done" && event.result));
  const resumed = playMatch(new Rng(held.save.heldMatch!.rngState), {
    homeClub: held.save.world.clubs[waiting!.homeClubId],
    awayClub: held.save.world.clubs[waiting!.awayClubId],
    homeSquad: squadOf(held.save.world, waiting!.homeClubId),
    awaySquad: squadOf(held.save.world, waiting!.awayClubId),
    day: held.save.date.day,
    record: true,
  });
  const committed = commitUserMatch(held.save, resumed);
  assert.equal(committed.heldMatch, null);
  const stored = committed.calendar.events.find((event) => event.id === waiting!.id);
  assert.ok(stored && stored.kind === "match" && stored.result && stored.frames && stored.frames.length > 10);
}

{
  const career = createCareer(baseInput(), { id: "train", now: 30 });
  const squad = squadOf(career.world, career.userClubId);
  const playerId = squad[0].id;
  const prime = (save: typeof career) => {
    const players = { ...save.world.players };
    const player = players[playerId];
    players[playerId] = { ...player, form: { ...player.form, condition: 40, fatigue: 40, injuryDays: 0 } };
    return { ...save, world: { ...save.world, players } };
  };
  const rested = advanceDay(prime(career));
  assert.equal(rested.save.rngState, career.rngState, "a rest day still does not draw the career rng");
  assert.equal(rested.save.world.players[playerId].form.condition, 51);
  assert.equal(rested.save.world.players[playerId].form.fatigue, 32);
  assert.equal(rested.save.inbox.length, career.inbox.length, "a rest day does not write a mail");
  assert.deepEqual(rested.save.weekGains, []);

  const planned = writeTrainingDay(prime(career), 0, [
    { category: "physical", tempo: "light", playerIds: [playerId, playerId] },
    { category: "physical", tempo: "heavy", playerIds: [squad[1].id] },
  ]);
  assert.equal(planned.trainingPlans[planKey(2026, 0)].length, 1, "a day keeps one of each category");
  assert.deepEqual(planned.trainingPlans[planKey(2026, 0)][0].playerIds, [playerId]);
  const trained = advanceDay(planned);
  const trainedForm = trained.save.world.players[playerId].form;
  if (trainedForm.injuryDays > 0) assert.ok(trainedForm.injuryDays >= 1);
  else {
    assert.equal(trainedForm.condition, 41);
    assert.equal(trainedForm.fatigue, 41);
  }
  assert.ok(trainedForm.condition < rested.save.world.players[playerId].form.condition);
  assert.notEqual(trained.save.rngState, career.rngState);
  if (trainedForm.injuryDays > 0) assert.equal(trained.save.inbox[0]?.title, "Sakatlık");
  else assert.equal(trained.save.inbox.some((mail) => mail.title === "Sakatlık" || mail.title.includes("antrenman")), false);
  assert.equal(writeTrainingDay(career, firstMatchDay(2026), [{ category: "technical", tempo: "medium", playerIds: [playerId] }]), career);
  assert.ok(userMatchOn(career, 2026, firstMatchDay(2026)));

  let world = career.world;
  const rng = new Rng(7);
  let gains = 0;
  let injuries = 0;
  const everyone = squad.map((player) => player.id);
  for (let step = 0; step < 24; step++) {
    const report = applyTrainingDay(
      world,
      career.userClubId,
      [{ category: "mixed", tempo: "heavy", playerIds: everyone }],
      rng.fork(`drill-${step}`),
      career.date.season,
    );
    world = report.world;
    gains += report.gains.length;
    injuries += report.injuries.length;
  }
  assert.ok(gains > 0, "heavy sessions raise stats");
  assert.ok(injuries > 0, "heavy sessions can injure");
  for (const player of squadOf(world, career.userClubId)) {
    assert.ok(overall(player) <= player.potential + 8, `${player.lastName} stayed near potential`);
  }

  const sunday = {
    ...prime(career),
    date: { season: 2026, day: 1 },
    weekGains: [{ playerId, stat: "pace" as const }],
  };
  const reported = advanceDay(sunday);
  assert.equal(reported.save.weekGains.length, 0);
  assert.equal(reported.save.inbox[0]?.title, "Haftalık rapor");
  assert.ok(reported.save.inbox[0]?.body.includes(fullName(squad.find((player) => player.id === playerId)!)));
  assert.ok(reported.save.inbox[0]?.body.includes("Hız"));
  assert.equal(reported.save.inbox.filter((mail) => mail.title.includes("dinlenme") || mail.title.includes("antrenman")).length, 0);

  const monday = 2;
  const shaped = writeTrainingDay(career, monday, [{ category: "technical", tempo: "heavy", playerIds: [playerId] }]);
  const remembered = rememberTrainingWeek(shaped, monday);
  assert.equal(remembered.trainingPrefs?.days[0][0].category, "technical");
  assert.equal(remembered.trainingPrefs?.days[0][0].tempo, "heavy");
  const cleared = writeTrainingDay(remembered, monday, []);
  const filled = fillTrainingWeek(cleared, monday);
  assert.equal(filled.trainingPlans[planKey(2026, monday)][0].category, "technical");
  assert.deepEqual(filled.trainingPlans[planKey(2026, monday)][0].playerIds, [playerId]);
  assert.equal(filled.trainingPlans[planKey(2026, firstMatchDay(2026))], undefined, "a match day stays empty");

  const generated = fillTrainingWeek(career, monday);
  assert.ok((generated.trainingPlans[planKey(2026, monday)] ?? []).length >= 2, "an automatic Monday has groups");
  assert.deepEqual(generated.trainingPlans[planKey(2026, 4)], [], "Wednesday stays a rest day");
  const used = new Set((generated.trainingPlans[planKey(2026, monday)] ?? []).flatMap((session) => session.playerIds));
  assert.equal(used.size, (generated.trainingPlans[planKey(2026, monday)] ?? []).flatMap((session) => session.playerIds).length);
}

console.log("football: all tests passed");
