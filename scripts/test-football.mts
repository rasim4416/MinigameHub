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
import type { Attributes, Nationality, Player } from "../client/src/components/minigames/Football/engine/types.ts";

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
}

console.log("football: all tests passed");
