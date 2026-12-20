import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_TEAMS,
  MIN_PER_TEAM,
  MIN_TEAMS,
  dealTeams,
  maxTeamsFor,
  smallestTeam,
  teamScore,
  teamSizes,
  teamStandings,
  teamsReady,
  validTeamCount,
} from "../teams.ts";

/** A small deterministic generator (mulberry32), so a shuffle is reproducible. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe("validTeamCount / maxTeamsFor", () => {
  it("accepts integers 2 to 6 and nothing else", () => {
    for (const ok of [2, 3, 4, 5, 6]) assert.ok(validTeamCount(ok), String(ok));
    for (const no of [1, 0, 7, 2.5, "3", null, undefined, NaN]) assert.ok(!validTeamCount(no), String(no));
    assert.equal(MIN_TEAMS, 2);
    assert.equal(MAX_TEAMS, 6);
  });

  it("makes as many teams as two-per-team allows, capped, and none under four players", () => {
    assert.equal(maxTeamsFor(0), 0);
    assert.equal(maxTeamsFor(3), 0);
    assert.equal(maxTeamsFor(4), 2);
    assert.equal(maxTeamsFor(5), 2);
    assert.equal(maxTeamsFor(6), 3);
    assert.equal(maxTeamsFor(11), 5);
    assert.equal(maxTeamsFor(12), 6);
    assert.equal(maxTeamsFor(100), 6);
  });
});

describe("dealTeams", () => {
  it("is a permutation of the input, balanced to within one, for every count and size", () => {
    for (let count = MIN_TEAMS; count <= MAX_TEAMS; count++) {
      for (let n = count * MIN_PER_TEAM; n <= 100; n++) {
        const dealt = dealTeams(ids(n), count, seeded(n * 31 + count));
        assert.equal(dealt.length, n);
        assert.deepEqual(dealt.map(d => d.id).sort(), ids(n).sort(), `${count}/${n}: every player once`);
        const sizes = teamSizes(dealt.map(d => d.teamIndex), count);
        assert.equal(sizes.reduce((a, b) => a + b, 0), n);
        assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${count}/${n}: ${sizes.join(",")}`);
        assert.ok(teamsReady(sizes), `${count}/${n} is ready`);
      }
    }
  });

  it("actually shuffles: different seeds give different deals, the same seed the same one", () => {
    const a = dealTeams(ids(12), 3, seeded(1));
    const b = dealTeams(ids(12), 3, seeded(1));
    const c = dealTeams(ids(12), 3, seeded(2));
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });

  it("does not change its input", () => {
    const input = ids(8);
    const copy = [...input];
    dealTeams(input, 2, seeded(5));
    assert.deepEqual(input, copy);
  });
});

describe("teamScore", () => {
  it("is the average, rounded half up, in integers", () => {
    assert.equal(teamScore(100, 3), 33); // 33.33
    assert.equal(teamScore(101, 3), 34); // 33.67
    assert.equal(teamScore(3, 2), 2); // 1.5 rounds up
    assert.equal(teamScore(5, 2), 3); // 2.5 rounds up
    assert.equal(teamScore(4, 2), 2);
    assert.equal(teamScore(0, 4), 0);
    assert.equal(teamScore(1800, 2), 900);
  });

  it("is 0 for an empty team instead of dividing by zero", () => {
    assert.equal(teamScore(0, 0), 0);
  });
});

describe("teamStandings", () => {
  const p = (score: number, teamIndex: number | null) => ({ score, teamIndex });

  it("averages per team, lists best first, and counts a silent member as zero", () => {
    const s = teamStandings([p(900, 0), p(700, 0), p(600, 1), p(0, 1), p(500, 2), p(500, 2)]);
    assert.deepEqual(s, [
      { index: 0, score: 800, rank: 1, size: 2 },
      { index: 1, score: 300, rank: 3, size: 2 },
      { index: 2, score: 500, rank: 2, size: 2 },
    ].sort((a, b) => b.score - a.score || a.index - b.index));
  });

  it("gives equal scores one rank and breaks the list by team index", () => {
    const s = teamStandings([p(400, 1), p(400, 1), p(400, 0), p(400, 0), p(100, 2), p(100, 2)]);
    assert.deepEqual(s.map(t => [t.index, t.rank]), [[0, 1], [1, 1], [2, 3]]);
  });

  it("leaves out players with no team, and a team with no member is simply absent", () => {
    const s = teamStandings([p(900, null), p(500, 3), p(500, 3)]);
    assert.deepEqual(s, [{ index: 3, score: 500, rank: 1, size: 2 }]);
    assert.deepEqual(teamStandings([]), []);
  });
});

describe("teamSizes / smallestTeam / teamsReady", () => {
  it("counts each team, ignoring players with no team", () => {
    assert.deepEqual(teamSizes([0, 1, 1, null, 2, 2, 2], 3), [1, 2, 3]);
    assert.deepEqual(teamSizes([], 2), [0, 0]);
  });

  it("takes the smallest team, the lowest index on a tie", () => {
    assert.equal(smallestTeam([3, 2, 2]), 1);
    assert.equal(smallestTeam([2, 2, 2]), 0);
    assert.equal(smallestTeam([4, 4, 1, 1]), 2);
  });

  it("is ready only when every team has at least two members", () => {
    assert.ok(teamsReady([2, 2]));
    assert.ok(teamsReady([3, 2, 2]));
    assert.ok(!teamsReady([2, 1]));
    assert.ok(!teamsReady([2, 0, 2]));
    assert.ok(!teamsReady([]));
  });
});
