export interface FixturePair {
  round: number;
  homeClubId: string;
  awayClubId: string;
}

/**
 * Double round robin. The circle method decides who plays whom each week;
 * home and away are then dealt so nobody spends a whole half-season on the road.
 * Every club meets every other club once at home and once away, and plays
 * exactly once each round. Club counts in this pyramid are even, so nobody has a bye.
 */
export function doubleRoundRobin(clubIds: readonly string[]): FixturePair[] {
  const count = clubIds.length;
  if (count < 2 || count % 2 !== 0) {
    throw new Error(`A division needs an even number of clubs to schedule, got ${count}.`);
  }

  const teams = clubIds.slice();
  const half = count / 2;
  const rounds: [string, string][][] = [];

  for (let round = 0; round < count - 1; round++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < half; i++) pairs.push([teams[i], teams[count - 1 - i]]);
    rounds.push(pairs);
    const anchored = teams[0];
    const rotating = teams.slice(1);
    rotating.unshift(rotating.pop()!);
    teams.splice(0, teams.length, anchored, ...rotating);
  }

  const homes = new Map(clubIds.map((id) => [id, 0]));
  const wasHome = new Map(clubIds.map((id) => [id, false]));
  const firstLeg: FixturePair[] = [];

  rounds.forEach((pairs, index) => {
    for (const [a, b] of pairs) {
      const aHomes = homes.get(a) ?? 0;
      const bHomes = homes.get(b) ?? 0;
      const aIsHome =
        aHomes !== bHomes ? aHomes < bHomes : wasHome.get(a) !== wasHome.get(b) ? wasHome.get(a) === false : a < b;
      const homeClubId = aIsHome ? a : b;
      const awayClubId = aIsHome ? b : a;
      homes.set(homeClubId, (homes.get(homeClubId) ?? 0) + 1);
      wasHome.set(homeClubId, true);
      wasHome.set(awayClubId, false);
      firstLeg.push({ round: index + 1, homeClubId, awayClubId });
    }
  });

  const secondLeg = firstLeg.map((pair) => ({
    round: pair.round + rounds.length,
    homeClubId: pair.awayClubId,
    awayClubId: pair.homeClubId,
  }));
  return [...firstLeg, ...secondLeg];
}
