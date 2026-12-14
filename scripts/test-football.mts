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

for (const country of COUNTRIES) {
  assert.equal(country.leagueNames.length, 5, `${country.name} has a 5-tier pyramid`);
  const ids = country.cities.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, `${country.name} city ids are unique`);
}
assert.equal(ANADOLU.leagueNames.at(-1), "Bölgesel Amatör Lig");
assert.equal(new Set(CLUB_COLORS.map((c) => c.hex)).size, CLUB_COLORS.length);

// ─── New career ──────────────────────────────────────────────────────────────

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

{
  const career = createCareer(
    { ...baseInput(), managerName: "  Fatih   Terim ", clubName: " Bartın  İdmanyurdu " },
    { id: "c1", now: 1000 },
  );
  assert.equal(career.version, SAVE_VERSION);
  assert.equal(career.manager.name, "Fatih Terim");
  assert.equal(career.club.name, "Bartın İdmanyurdu");
  assert.equal(career.seed, "derby");
  assert.equal(career.date.season, 2026);
  assert.equal(career.finances.balance, DIFFICULTIES.normal.startingBalance);
  assert.ok(career.club.founded >= 1920 && career.club.founded <= 2016);

  const again = createCareer(baseInput(), { id: "c2", now: 2000 });
  assert.equal(again.club.founded, career.club.founded, "same seed, same generated facts");
  assert.equal(again.rngState, career.rngState, "same seed, same rng state");

  const other = createCareer({ ...baseInput(), seed: "" }, { id: "c3", now: 3000 });
  assert.equal(other.seed.length, 8, "blank seed gets a random one");

  assert.throws(() => createCareer({ ...baseInput(), clubName: "" }, { id: "c4", now: 0 }), InvalidCareerError);
}

{
  const balances = Object.values(DIFFICULTIES).map((d) => d.startingBalance);
  assert.deepEqual([...balances].sort((a, b) => b - a), balances, "harder means less money");
}

// ─── Save format ─────────────────────────────────────────────────────────────

{
  const career = createCareer(baseInput(), { id: "save-1", now: 5000 });
  const roundTrip = migrateSave(JSON.parse(JSON.stringify(career)));
  assert.deepEqual(roundTrip, career, "a current save survives serialisation unchanged");

  const meta = toMeta(career);
  assert.equal(meta.id, "save-1");
  assert.equal(meta.club.name, career.club.name);
  assert.equal(meta.managerName, "Fatih Terim");
  assert.equal(meta.season, 2026);
  meta.club.colors.primary = "#000000";
  assert.equal(career.club.colors.primary, "#dc2626", "meta does not share objects with the save");

  assert.throws(() => migrateSave(null), SaveFormatError);
  assert.throws(() => migrateSave({ version: 0 }), SaveFormatError);
  assert.throws(() => migrateSave({ version: "1" }), SaveFormatError);
  assert.throws(() => migrateSave({ ...career, version: SAVE_VERSION + 1 }), /daha yeni/);
  const { club: _club, ...broken } = career;
  assert.throws(() => migrateSave(broken), /bozuk/);
}

console.log("football: all tests passed");
