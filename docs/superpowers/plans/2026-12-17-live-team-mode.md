# Live game team mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher can deal a live game's players into 2 to 6 balanced teams; a team's score is the average of its members' points, and only teams are ranked and shown.

**Architecture:** Two nullable columns (`live_games.team_count`, `live_players.team_index`). A new pure module `modules/live/teams.ts` owns dealing, the team score and the standings. `hostView` / `playerView` get a team branch that leaves individual scores and ranks out on the server. One new host route deals the teams in the lobby; the join route places a late joiner; `start` is gated on every team having two members. The mobile app gets a pure `services/liveTeams.ts` and team UI on the host and player screens.

**Tech Stack:** Express + Drizzle + Postgres (api-server, `node --test`), Expo / React Native Web (mobile, `node --test` on the pure half).

**Spec:** `docs/superpowers/specs/2026-12-17-live-team-mode-design.md`

## Global Constraints

- **Never `sed -i` / `perl -pi` on source.** Use the Edit tool.
- **Named-path `git add` only;** run `git diff --cached --stat` before every commit and check for files you did not touch.
- Commit messages end with the two lines: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv`.
- Team count is **2 to 6**; **at least 2 non-kicked members per team** to start; a team's score is `floor((2 × sum + size) / (2 × size))` (round half up, integers only); rank is `1 + the number of teams with a strictly higher score`, ties share a rank, list order is score descending then team index.
- **The server leaves fields out, never the screen.** In team mode `playerView` has no `me.score`, no `me.rank` and `top: []`; `hostView`'s `players` carry no `score` and are **not ordered by score** (order by name). A game with `team_count` null returns exactly what it returns today (no `team`, `teams`, `teamCount` keys).
- A game's players, answers and team indexes go after 7 days with the game (existing sweep); nothing new is retained. Games never touch marks or mastery.
- The product's Latin name is **Iqrra**; the Arabic brand is «إقرأ». Do not write «الشعار» or the old spellings in copy.
- Arabic digits only at display time (`liveNum`); never put a digit next to an operator.
- A new migration must not contain `DROP TABLE|COLUMN`, `RENAME`, `SET NOT NULL` or `SET DATA TYPE` (CI's destructive gate).
- The mobile suite runs only `services/__tests__/**/*.test.ts` with bare `node --test`: anything under test imports no `react-native` / `expo-*` and uses explicit `.ts` extensions. The api-server suite runs `src/**/__tests__/**/*.test.ts`; its DB tests need `TEST_DATABASE_URL` (a throwaway Postgres) and run twice, the second time with `LIVE_TEST_RLS=on`.
- The repo is on branch `claude/live-team-mode-design-1797533900`. Do not create another branch.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `lib/db/src/schema/liveGames.ts` | the two columns and the check |
| `lib/db/migrations/00NN_*.sql` (+ meta) | the generated additive migration |
| `artifacts/api-server/src/modules/live/teams.ts` (new) | pure: `dealTeams`, `teamScore`, `teamStandings`, `smallestTeam`, `teamSizes`, `teamsReady`, `validTeamCount`, `maxTeamsFor` |
| `artifacts/api-server/src/modules/live/rules.ts` | `Scored.teamIndex`, `GameRow.teamCount`, the team branches of both views |
| `artifacts/api-server/src/modules/live/store.ts` | `loadScoreboard` selects the team index; `loadTeamIndexes` |
| `artifacts/api-server/src/routes/liveHost.ts` | `POST /live-host/games/:id/teams`, the start gate |
| `artifacts/api-server/src/routes/live.ts` | a join after dealing takes the smallest team |
| `artifacts/mobile/services/liveGame.ts` | contract types gain the team fields |
| `artifacts/mobile/services/liveTeams.ts` (new) | pure: the six team looks, `maxTeamsFor`, `teamsReadyFor`, `playerTeam` |
| `artifacts/mobile/services/liveGameApi.ts` | `dealTeams` |
| `artifacts/mobile/components/live/LiveBits.tsx` | `TeamRow` |
| `artifacts/mobile/components/live/TeamsLobbyCard.tsx` (new) | the host's lobby control |
| `artifacts/mobile/app/ai-tools/classroom/live-host.tsx`, `app/live/[code].tsx` | the screens |
| `artifacts/mobile/services/locales/{ar,en}.ts`, `whatsNew.ts` | copy and the «ما الجديد» entry |
| `docs/status-log.md` | the write-up |

---

### Task 1: Schema and migration

**Files:**
- Modify: `lib/db/src/schema/liveGames.ts`
- Create (generated): `lib/db/migrations/00NN_<name>.sql` and its `meta/` snapshot and journal entry

**Interfaces:**
- Produces: `liveGames.teamCount: number | null`, `livePlayers.teamIndex: number | null` (Drizzle columns), so `LiveGame` / `LivePlayer` carry `teamCount` / `teamIndex`.

- [ ] **Step 1: Edit the schema**

In `lib/db/src/schema/liveGames.ts` change the import line to

```ts
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
```

In `liveGames`, after `endedAt`, add the column:

```ts
    /** Null: a game without teams. 2 to 6 once the host has dealt teams (routes/liveHost.ts). */
    teamCount: integer("team_count"),
```

and add to its index array (the callback's returned array) a third entry:

```ts
    check("live_games_team_count_range", sql`${t.teamCount} IS NULL OR ${t.teamCount} BETWEEN 2 AND 6`),
```

In `livePlayers`, after `kickedAt`, add:

```ts
    /** Null until the host deals teams, or in a game without teams. `0 .. team_count - 1` otherwise. */
    teamIndex: integer("team_index"),
```

Also extend the file's header comment: add one sentence at the end of the first paragraph: `Team mode (modules/live/teams.ts) adds team_count and team_index, both nullable: a game without teams never sets them.`

- [ ] **Step 2: Generate the migration**

Run: `pnpm --filter @workspace/db run generate`
Expected: a new `lib/db/migrations/00NN_*.sql` (NN is the next number after `0037`) and updated `meta/`.

- [ ] **Step 3: Read the SQL**

Run: `cat lib/db/migrations/00*_*.sql | tail -n 12` on the new file only (find it with `git status --short lib/db/migrations`).
Expected: exactly three statements — `ALTER TABLE "live_players" ADD COLUMN "team_index" integer;`, `ALTER TABLE "live_games" ADD COLUMN "team_count" integer;` and `ALTER TABLE "live_games" ADD CONSTRAINT "live_games_team_count_range" CHECK (...)` — in some order. No `DROP`, `RENAME`, `SET NOT NULL`, `SET DATA TYPE`.
Run: `grep -n -i -E 'DROP (TABLE|COLUMN)|RENAME|SET NOT NULL|SET DATA TYPE' <the new file>`
Expected: no output.

- [ ] **Step 4: Run the db package's tests and typecheck**

Run: `pnpm --filter @workspace/db run test 2>&1 | tail -n 15` (if the package has no `test` script, run `cd lib/db && node --experimental-strip-types --test src/__tests__/rlsCoverage.test.ts`) and `pnpm run typecheck 2>&1 | tail -n 15`
Expected: pass. The api-server typecheck may now fail where a `GameRow` is built without `teamCount` (the test fixture in `modules/live/__tests__/rules.test.ts`): that is fixed in Task 3, so for this step only confirm `lib/db` itself typechecks (`pnpm --filter @workspace/db exec tsc --noEmit`) and that any api-server error is that fixture.

- [ ] **Step 5: Commit**

```bash
git add lib/db/src/schema/liveGames.ts lib/db/migrations
git diff --cached --stat
git commit -m "feat(db): team_count and team_index for live-game team mode

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 2: The pure team rules

**Files:**
- Create: `artifacts/api-server/src/modules/live/teams.ts`
- Test: `artifacts/api-server/src/modules/live/__tests__/teams.test.ts` (create)

**Interfaces:**
- Produces (all exported from `teams.ts`, used by Tasks 3, 4, 5):
  - `MIN_TEAMS = 2`, `MAX_TEAMS = 6`, `MIN_PER_TEAM = 2`
  - `validTeamCount(v: unknown): v is number`
  - `maxTeamsFor(players: number): number` — most teams `players` can make, 0 under four players
  - `dealTeams(playerIds: readonly string[], count: number, random: () => number): { id: string; teamIndex: number }[]`
  - `teamScore(sum: number, size: number): number`
  - `interface TeamStanding { index: number; score: number; rank: number; size: number }`
  - `teamStandings(players: readonly { score: number; teamIndex: number | null }[]): TeamStanding[]`
  - `teamSizes(teamIndexes: readonly (number | null)[], count: number): number[]`
  - `smallestTeam(sizes: readonly number[]): number`
  - `teamsReady(sizes: readonly number[]): boolean`

- [ ] **Step 1: Write the failing test**

Create `artifacts/api-server/src/modules/live/__tests__/teams.test.ts`:

```ts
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
```

- [ ] **Step 2: Run it to see it fail**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/live/__tests__/teams.test.ts`
Expected: FAIL — `Cannot find module '../teams.ts'`.

- [ ] **Step 3: Write the module**

Create `artifacts/api-server/src/modules/live/teams.ts`:

```ts
/**
 * Team mode for a live game, as pure functions: dealing players into teams,
 * a team's score, the standings. No database and no clock; randomness is an
 * argument so a deal can be pinned by a test.
 *
 * A team is only its index (0 .. count - 1). Its name, colour and shape live
 * in the app (services/liveTeams.ts); the server never sends them.
 *
 * Integer arithmetic throughout: a team's score is the average of its
 * members' points rounded half up, so 3 points over 2 players is 2, never a
 * float that a rounding mode could move.
 */
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 6;
/** A team of one child is not a team; the host cannot start with one. */
export const MIN_PER_TEAM = 2;

export function validTeamCount(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= MIN_TEAMS && v <= MAX_TEAMS;
}

/** The most teams `players` can make at two a team, or 0 when not even two fit. */
export function maxTeamsFor(players: number): number {
  const n = Math.min(MAX_TEAMS, Math.floor(players / MIN_PER_TEAM));
  return n >= MIN_TEAMS ? n : 0;
}

/**
 * Shuffle the players (Fisher-Yates) and give the i-th one team `i mod count`,
 * so team sizes differ by at most one. Does not touch its input.
 */
export function dealTeams(
  playerIds: readonly string[],
  count: number,
  random: () => number,
): { id: string; teamIndex: number }[] {
  const order = [...playerIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order.map((id, i) => ({ id, teamIndex: i % count }));
}

/** The average of a team's points, rounded half up. An empty team scores 0. */
export function teamScore(sum: number, size: number): number {
  if (size <= 0) return 0;
  return Math.floor((2 * sum + size) / (2 * size));
}

export interface TeamStanding {
  index: number;
  score: number;
  rank: number;
  size: number;
}

/**
 * The race: one entry per team that has a member, best first (score descending,
 * then team index). Equal scores share a rank and the next one skips, as the
 * individual rank always has. Players with no team are left out.
 */
export function teamStandings(players: readonly { score: number; teamIndex: number | null }[]): TeamStanding[] {
  const acc = new Map<number, { sum: number; size: number }>();
  for (const p of players) {
    if (p.teamIndex === null) continue;
    const t = acc.get(p.teamIndex) ?? { sum: 0, size: 0 };
    t.sum += p.score;
    t.size += 1;
    acc.set(p.teamIndex, t);
  }
  const rows = [...acc.entries()]
    .map(([index, t]) => ({ index, score: teamScore(t.sum, t.size), size: t.size }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return rows.map(r => ({ ...r, rank: 1 + rows.filter(o => o.score > r.score).length }));
}

/** Members per team 0 .. count - 1. A player with no team is not counted. */
export function teamSizes(teamIndexes: readonly (number | null)[], count: number): number[] {
  const sizes = Array.from({ length: count }, () => 0);
  for (const i of teamIndexes) if (i !== null && i >= 0 && i < count) sizes[i] = (sizes[i] ?? 0) + 1;
  return sizes;
}

/** The team a late joiner goes to: the fewest members, the lowest index on a tie. */
export function smallestTeam(sizes: readonly number[]): number {
  let best = 0;
  sizes.forEach((n, i) => {
    if (n < sizes[best]!) best = i;
  });
  return best;
}

/** Whether the game may start: at least one team, and every team has two members. */
export function teamsReady(sizes: readonly number[]): boolean {
  return sizes.length > 0 && sizes.every(n => n >= MIN_PER_TEAM);
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/live/__tests__/teams.test.ts`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/modules/live/teams.ts artifacts/api-server/src/modules/live/__tests__/teams.test.ts
git diff --cached --stat
git commit -m "feat(live): the pure rules of team mode

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 3: The two views, the scoreboard query, and a spec line

**Files:**
- Modify: `artifacts/api-server/src/modules/live/rules.ts`
- Modify: `artifacts/api-server/src/modules/live/store.ts`
- Modify: `artifacts/api-server/src/modules/live/__tests__/rules.test.ts`
- Modify: `docs/superpowers/specs/2026-12-17-live-team-mode-design.md`

**Interfaces:**
- Consumes: `teamStandings`, `TeamStanding` from `teams.ts` (Task 2); `LiveGame.teamCount` (Task 1).
- Produces:
  - `Scored` gains `teamIndex: number | null`; `GameRow` gains `teamCount: number | null`.
  - `hostView(...)` in team mode returns extra `teamCount: number` and `teams: TeamStanding[]`, and each `players` entry is `{ id, name, teamIndex, answeredCurrent, signedIn }` (no `score`), ordered by name.
  - `playerView(...)` in team mode returns `me: { name }`, `top: []`, `team: { index: number | null }` and `teams: TeamStanding[]`.
  - `loadTeamIndexes(gameId): Promise<(number | null)[]>` in `store.ts` — the team index of every non-kicked player.

- [ ] **Step 1: Write the failing tests**

In `rules.test.ts`, add `teamCount: null` to the `game()` fixture inside `describe("projection")` (after `endedAt: ...`, before `...over`), add `teamIndex: null` to the three `players` fixtures (`{ id: "a", name: "Zed", score: 900, signedIn: false, teamIndex: null }` and likewise for `b`, `c`), and add this block at the end of the `projection` describe (inside it, after the last `it`):

```ts
  describe("team mode", () => {
    // Four players on two teams; the team race is Red 800 (900+700) vs Blue 300 (600+0).
    const teamPlayers: Scored[] = [
      { id: "a", name: "Zed", score: 900, signedIn: false, teamIndex: 0 },
      { id: "b", name: "Amy", score: 700, signedIn: true, teamIndex: 0 },
      { id: "c", name: "Bob", score: 600, signedIn: false, teamIndex: 1 },
      { id: "d", name: "Cat", score: 0, signedIn: false, teamIndex: 1 },
    ];
    const teamGame = (state: GameRow["state"]) => game(state, { teamCount: 2 });
    const STATES = ["lobby", "question", "reveal", "ended"] as const;
    const meBob = { id: "c", name: "Bob" };

    it("sends a player their team and the standings, and no personal score, rank or list", () => {
      for (const state of STATES) {
        const v = playerView(teamGame(state), meBob, teamPlayers, null, NOW);
        assert.deepEqual(v.me, { name: "Bob" }, state);
        assert.deepEqual(v.top, [], state);
        assert.deepEqual(v.team, { index: 1 }, state);
        assert.deepEqual(v.teams, [
          { index: 0, score: 800, rank: 1, size: 2 },
          { index: 1, score: 300, rank: 2, size: 2 },
        ], state);
        const json = JSON.stringify(v);
        // Nobody's individual points or the names of others appear anywhere in the view.
        for (const leaked of ['"score":900', '"score":700', '"score":600', "Zed", "Amy", "Cat"]) {
          assert.ok(!json.includes(leaked), `${state} leaked ${leaked}`);
        }
        assert.ok(!("rank" in v.me), `${state}: me has a rank`);
      }
    });

    it("still tells a player their own points for the question, and keeps the key out until the reveal", () => {
      const reveal = playerView(teamGame("reveal"), meBob, teamPlayers, { choice: 1, correct: true, points: 800 }, NOW);
      assert.equal(reveal.reveal?.myPoints, 800);
      assert.equal(reveal.reveal?.correctIndex, 1);
      const open = JSON.stringify(playerView(teamGame("question"), meBob, teamPlayers, null, NOW));
      assert.ok(!open.includes("correctIndex"));
    });

    it("sends the host the standings and the players without their scores, in name order", () => {
      for (const state of STATES) {
        const v = hostView(teamGame(state), teamPlayers, [], NOW);
        assert.equal(v.teamCount, 2, state);
        assert.deepEqual(v.teams, [
          { index: 0, score: 800, rank: 1, size: 2 },
          { index: 1, score: 300, rank: 2, size: 2 },
        ], state);
        assert.ok(v.players.every(p => !("score" in p)), `${state}: a player carries a score`);
        // Name order, not score order: Amy (700), Bob (600), Cat (0), Zed (900). Score order would put Zed first.
        assert.deepEqual(v.players.map(p => p.name), ["Amy", "Bob", "Cat", "Zed"], state);
        assert.deepEqual(v.players.map(p => p.teamIndex), [0, 1, 1, 0], state);
        assert.ok(!JSON.stringify(v).includes('"score":900'), `${state}: an individual score is in the host view`);
      }
    });

    it("keeps the debrief, which holds no player data, in a team game", () => {
      const all = [1, 1, 0, 0, 0].map(choice => ({ questionIndex: 0, choice }));
      assert.ok(hostView(teamGame("ended"), teamPlayers, [], NOW, all).debrief);
    });

    it("leaves a game without teams exactly as it was: no team keys, the same shape", () => {
      const p = playerView(game("reveal"), me, players, null, NOW);
      const h = hostView(game("reveal"), players, [], NOW);
      for (const key of ["team", "teams"]) assert.ok(!(key in p), `player view has ${key}`);
      for (const key of ["teamCount", "teams"]) assert.ok(!(key in h), `host view has ${key}`);
      assert.equal(typeof p.me.score, "number");
      assert.equal(typeof p.me.rank, "number");
      assert.ok(h.players.every(x => typeof x.score === "number"));
      assert.ok(!JSON.stringify(h.players).includes("teamIndex"));
    });
  });
```

- [ ] **Step 2: Run to see it fail**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/live/__tests__/rules.test.ts`
Expected: the new `team mode` tests FAIL (`v.team` is undefined, `v.me` has a score, etc.); the older ones still pass.

- [ ] **Step 3: Change `rules.ts`**

At the top of `rules.ts`, after the `import type { LiveGameState, LiveQuestion } from "@workspace/db";` line, add:

```ts
import { teamStandings } from "./teams.ts";
```

In the `GameRow` interface add `teamCount: number | null;` after `endedAt: Date | null;`. In the `Scored` interface add `teamIndex: number | null;` after `signedIn: boolean;`.

Replace the `players:` property of `hostView`'s returned object and add the team keys. The current block is

```ts
    debrief: state === "ended" && allAnswers ? buildDebrief(game.questions, allAnswers) : null,
    players: rankPlayers(players).map(p => ({
      id: p.id,
      name: p.name,
      score: p.score,
      answeredCurrent: answered.has(p.id),
      signedIn: p.signedIn,
    })),
  };
}
```

Replace it with:

```ts
    debrief: state === "ended" && allAnswers ? buildDebrief(game.questions, allAnswers) : null,
    // Team mode: no individual score is sent, and the list is in name order, because a list in score order
    // would rank the children anyway. The host needs the names to remove a child and the team to show them.
    players: teamMode
      ? [...players]
          .sort(byName)
          .map((p): HostPlayerView => ({
            id: p.id,
            name: p.name,
            teamIndex: p.teamIndex,
            answeredCurrent: answered.has(p.id),
            signedIn: p.signedIn,
          }))
      : rankPlayers(players).map((p): HostPlayerView => ({
          id: p.id,
          name: p.name,
          score: p.score,
          answeredCurrent: answered.has(p.id),
          signedIn: p.signedIn,
        })),
    ...(teamMode ? { teamCount: game.teamCount, teams: teamStandings(players) } : {}),
  };
}
```

Immediately above `export function hostView(`, add:

```ts
/** One player as the host's screen gets them. `score` is absent in team mode, `teamIndex` absent without teams. */
export interface HostPlayerView {
  id: string;
  name: string;
  score?: number;
  teamIndex?: number | null;
  answeredCurrent: boolean;
  signedIn: boolean;
}

const byName = (a: { name: string }, b: { name: string }): number =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
```

Inside `hostView`, directly after `const state = effectiveState(game, now);`, add `const teamMode = game.teamCount !== null;`.

Replace `playerView`'s tail. The current ending is

```ts
  return {
    state,
    title: game.title,
```

through the final `me:` / `playerCount` / `top` lines. Change the start of `playerView`'s `return {` into `const base = {` and the end so the function reads (keeping every existing property of the object exactly as today except `me` and `top`, which move out):

```ts
  const base = {
    state,
    title: game.title,
    lang: game.lang,
    currentIndex: game.currentIndex,
    questionCount: game.questions.length,
    seconds: game.seconds,
    questionStartedAt: iso(game.questionStartedAt),
    serverNow: now.toISOString(),
    // The key is not in this object: `options` only. See the file header.
    question: q ? { content: q.content, options: q.options } : null,
    answered: open && myAnswer !== null,
    reveal:
      state === "reveal" && q
        ? {
            correctIndex: q.correctIndex,
            myChoice: myAnswer ? myAnswer.choice : null,
            myCorrect: myAnswer ? myAnswer.correct : false,
            myPoints: myAnswer ? myAnswer.points : 0,
          }
        : null,
    // `players` is the scoreboard, which already leaves out kicked players.
    playerCount: players.length,
  };

  if (game.teamCount !== null) {
    // Team mode: the standings and the player's team, never a personal score, rank or list of names.
    return {
      ...base,
      me: { name: me.name } as PlayerViewMe,
      top: [] as PlayerViewTop[],
      team: { index: mine?.teamIndex ?? null },
      teams: teamStandings(players),
    };
  }
  return {
    ...base,
    me: { name: me.name, score, rank } as PlayerViewMe,
    top: (state === "reveal" || state === "ended"
      ? ranked.slice(0, 5).map(p => ({ name: p.name, score: p.score }))
      : []) as PlayerViewTop[],
  };
}
```

and above `export function playerView(` add:

```ts
/** `score` and `rank` are absent in team mode: a child sees their team's rank, never their own. */
export interface PlayerViewMe {
  name: string;
  score?: number;
  rank?: number;
}
export interface PlayerViewTop {
  name: string;
  score: number;
}
```

Note the two returned shapes differ (`team`/`teams` only in team mode), so the function's inferred return type is a union; the tests above read `v.team` and `v.teams` on a team game and `"team" in p` on a plain one. If the typechecker rejects `v.team` on the union, give `playerView` an explicit return type `PlayerViewBase & { me: PlayerViewMe; top: PlayerViewTop[]; team?: { index: number | null }; teams?: TeamStanding[] }` (import `TeamStanding` from `./teams.ts`) instead of casting.

- [ ] **Step 4: Change `store.ts`**

In `loadScoreboard`, add `teamIndex: livePlayers.teamIndex,` to the `select({...})` (after `userId`), and change the final `map` to

```ts
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    score: Number(r.score),
    signedIn: r.userId !== null,
    teamIndex: r.teamIndex,
  }));
```

Append to `store.ts`:

```ts
/**
 * The team index of every player still in the game (null: not dealt). Used by the
 * start gate; names and scores never leave this function.
 */
export async function loadTeamIndexes(gameId: string): Promise<(number | null)[]> {
  const rows = await db
    .select({ teamIndex: livePlayers.teamIndex })
    .from(livePlayers)
    .where(and(eq(livePlayers.gameId, gameId), isNull(livePlayers.kickedAt)));
  return rows.map(r => r.teamIndex);
}
```

- [ ] **Step 5: Run the unit tests and typecheck**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/live/__tests__/rules.test.ts src/modules/live/__tests__/teams.test.ts && cd ../.. && pnpm run typecheck 2>&1 | tail -n 20`
Expected: all pass; typecheck exit 0. (Fix any other place that builds a `Scored` or `GameRow` by hand — `grep -rn "signedIn:" artifacts/api-server/src --include=*.ts` — by adding `teamIndex: null` / `teamCount: null`.)

- [ ] **Step 6: Record the ordering rule in the spec**

In `docs/superpowers/specs/2026-12-17-live-team-mode-design.md`, in the **Host (`hostView`), in team mode** bullet list, change the line beginning `- \`players\` entries carry` to:

```
- `players` entries carry `teamIndex` and drop `score`, and the list is in **name order**, not score order (a list
  sorted by score would rank the children anyway). `answeredCurrent`, `signedIn`, `id` and `name` stay: the host
  needs the names to remove a child, and "answered" is not a ranking.
```

(Replace the whole existing two-line bullet.)

- [ ] **Step 7: Commit**

```bash
git add artifacts/api-server/src/modules/live/rules.ts artifacts/api-server/src/modules/live/store.ts artifacts/api-server/src/modules/live/__tests__/rules.test.ts docs/superpowers/specs/2026-12-17-live-team-mode-design.md
git diff --cached --stat
git commit -m "feat(live): the team branch of the host and player views

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 4: Dealing the teams, and the start gate

**Files:**
- Modify: `artifacts/api-server/src/routes/liveHost.ts`
- Modify: `artifacts/api-server/src/routes/__tests__/live.db.test.ts`
- Modify: `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts`

**Interfaces:**
- Consumes: `dealTeams`, `maxTeamsFor`, `teamSizes`, `teamsReady`, `validTeamCount` (Task 2); `loadTeamIndexes` (Task 3); the existing `hostedGame`, `sendView`, `notFound`.
- Produces: `POST /live-host/games/:id/teams`, body `{ count: 2..6 | null }`, answering the host view (200). Errors: 400 `invalid`, 404 `game_not_found`, 409 `bad_transition` (not a lobby), 409 `too_few_players`. And `advance` with `start` answers 409 `teams_not_ready` when the game is in team mode and a team has fewer than two members.

- [ ] **Step 1: Write the failing mountOrder test**

In `mountOrder.test.ts`, in the test `"keeps the players' side of a live game public, and the host's side guarded"`, after the `read` assertion (the line ending `"GET /live-host/games/:id must require a token");`), add:

```ts
    const deal = await fetch(`${base}/live-host/games/00000000-0000-4000-8000-000000000000/teams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count: 2 }),
    });
    assert.equal(deal.status, 401, "POST /live-host/games/:id/teams must require a token");
```

- [ ] **Step 2: Write the failing DB tests**

In `live.db.test.ts`, add this block inside the top-level `describeDb(...)`, after the `describe("after the game: the debrief and the replay", ...)` block and before `it("treats a game older than six hours...`. The file's own helpers (`call`, `user`, `newGame`, `sql`, `otherTeacher`, `GAME`) are in scope. The create limiter is per teacher (30 an hour), so the block makes its own teacher and leaves the shared budget alone. `seedNamed` takes a name prefix because the file's `seedPlayers` always inserts `p1..pn`, which collides on a second call in one game.

```ts
  describe("team mode", () => {
    let tala: string;
    const asTala = (method: string, path: string, body?: unknown) => call(method, path, { userId: tala, body });
    const deal = (gid: string, count: unknown, userId: string | undefined = tala) =>
      call("POST", `/live-host/games/${gid}/teams`, { userId, body: { count } });
    const hostGame = (gid: string) => asTala("GET", `/live-host/games/${gid}`);
    const newTeamGame = () => newGame(tala);
    const joinTeam = async (gameCode: string, name: string) => {
      const r = await call("POST", `/live/${gameCode}/join`, { body: { name } });
      assert.equal(r.status, 201, `${name} joins`);
      return { token: r.json.playerToken as string, id: r.json.playerId as string };
    };
    const seedNamed = (gid: string, prefix: string, n: number) =>
      sql(
        `INSERT INTO live_players (game_id, name, name_key, token_hash)
         SELECT $1::uuid, $2::text || i, lower($2::text) || i, 'seed-' || $1::text || '-' || $2::text || '-' || i
         FROM generate_series(1, $3::int) AS i`,
        [gid, prefix, n],
      );
    const teamsOf = async (gid: string) =>
      (await sql(`SELECT name, team_index FROM live_players WHERE game_id = $1 AND kicked_at IS NULL ORDER BY name`, [gid]))
        .rows as { name: string; team_index: number | null }[];
    const sizesOf = (rows: { team_index: number | null }[], count: number) =>
      Array.from({ length: count }, (_, i) => rows.filter(r => r.team_index === i).length);

    before(async () => {
      tala = await user("teacher", "Tala");
    });

    it("deals only for the hosting teacher, and only with two players per team", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 3);
      assert.equal((await deal(g.id, 2, undefined)).status, 401);
      assert.equal((await deal(g.id, 2, otherTeacher)).status, 404, "another teacher sees no such game");
      assert.equal((await deal("00000000-0000-4000-8000-000000000000", 2)).status, 404);
      const few = await deal(g.id, 2);
      assert.equal(few.status, 409);
      assert.equal(few.json.code, "too_few_players");
    });

    it("refuses a count that is not 2 to 6", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 12);
      for (const bad of [1, 7, 0, 2.5, "3", undefined, true]) {
        const r = await deal(g.id, bad);
        assert.equal(r.status, 400, String(bad));
        assert.equal(r.json.code, "invalid");
      }
    });

    it("deals balanced teams, reshuffles on a second press, and turns teams off with null", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 7);
      const first = await deal(g.id, 3);
      assert.equal(first.status, 200);
      assert.equal(first.json.teamCount, 3);
      assert.deepEqual(first.json.teams.map((t: { index: number }) => t.index).sort(), [0, 1, 2]);
      assert.deepEqual(sizesOf(await teamsOf(g.id), 3).sort(), [2, 2, 3]);
      assert.ok(first.json.players.every((p: { score?: number }) => !("score" in p)), "the host view carries no individual score");

      const again = await deal(g.id, 2);
      assert.equal(again.json.teamCount, 2, "a second press can change the count");
      assert.deepEqual(sizesOf(await teamsOf(g.id), 2).sort(), [3, 4]);
      assert.ok((await teamsOf(g.id)).every(r => r.team_index === 0 || r.team_index === 1));

      const off = await deal(g.id, null);
      assert.equal(off.status, 200);
      assert.ok(!("teamCount" in off.json), "no teamCount once teams are off");
      assert.ok((await teamsOf(g.id)).every(r => r.team_index === null));
      assert.ok(off.json.players.every((p: { score?: number }) => typeof p.score === "number"), "scores are back");
    });

    it("leaves kicked players out of the deal", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 6);
      await sql(`UPDATE live_players SET kicked_at = now() WHERE game_id = $1 AND name IN ('a5', 'a6')`, [g.id]);
      const r = await deal(g.id, 2);
      assert.equal(r.status, 200);
      assert.deepEqual(sizesOf(await teamsOf(g.id), 2), [2, 2]);
      const kicked = (await sql(`SELECT team_index FROM live_players WHERE game_id = $1 AND kicked_at IS NOT NULL`, [g.id])).rows;
      assert.ok(kicked.every(k => k.team_index === null), "a kicked child is not dealt");
    });

    it("will not start until every team has two, starts after a re-deal, and then will not deal again", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 4);
      assert.equal((await deal(g.id, 2)).status, 200);
      // A kick in the lobby leaves one team with a single child.
      const victim = (await teamsOf(g.id))[0]!;
      await sql(`UPDATE live_players SET kicked_at = now() WHERE game_id = $1 AND name = $2`, [g.id, victim.name]);
      const blocked = await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "start" });
      assert.equal(blocked.status, 409);
      assert.equal(blocked.json.code, "teams_not_ready");
      assert.equal((await hostGame(g.id)).json.state, "lobby", "still in the lobby");

      // Three players cannot make two teams of two.
      assert.equal((await deal(g.id, 2)).json.code, "too_few_players");
      await seedNamed(g.id, "b", 3); // 3 + 3 live players
      assert.equal((await deal(g.id, 3)).status, 200);
      const started = await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "start" });
      assert.equal(started.status, 200);
      assert.equal(started.json.state, "question");
      const late = await deal(g.id, 2);
      assert.equal(late.status, 409);
      assert.equal(late.json.code, "bad_transition");
    });

    it("starts a game without teams exactly as before", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 1);
      const started = await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "start" });
      assert.equal(started.status, 200);
      assert.ok(!("teamCount" in started.json) && !("teams" in started.json));
    });
  });
```

- [ ] **Step 3: Run to see them fail**

Run (needs a throwaway Postgres; see the project's `docs`/CI for starting one, and set `TEST_DATABASE_URL`):
`cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/live.db.test.ts src/routes/__tests__/mountOrder.test.ts`
Expected: the new tests FAIL (the route 404s); the older ones pass.

- [ ] **Step 4: Implement the route and the gate**

In `liveHost.ts` add to the imports:

```ts
import { dealTeams, maxTeamsFor, teamSizes, teamsReady, validTeamCount } from "../modules/live/teams.ts";
import { loadAllAnswers, loadAnswersFor, loadScoreboard, loadTeamIndexes } from "../modules/live/store.ts";
```

(replacing the existing `store.ts` import line) and add `liveGames` is already imported. Under `createLimiter` add:

```ts
// Dealing is a button a teacher may press a few times; 30 a minute per teacher is far above that.
const teamsLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  name: "live-teams",
  key: (req: Request) => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});
```

Add the route after the `replay` route and before `GET /live-host/games/:id`:

```ts
/**
 * Deal the joined players into teams (`count` 2 to 6), or turn teams off (`count`
 * null). Lobby only. It takes the same row lock the join route takes, so a child
 * joining at that moment is either in the deal or placed after it, never missed.
 * Pressing it again reshuffles: every call deals from scratch.
 */
router.post("/live-host/games/:id/teams", teamsLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const game = await hostedGame(req, req.params["id"]);
    if (!game) return void notFound(res);

    const count: unknown = req.body?.count;
    if (count !== null && !validTeamCount(count)) {
      res.status(400).json({ error: "count must be an integer from 2 to 6, or null", code: "invalid" });
      return;
    }

    const outcome = await db.transaction(async tx => {
      await tx.execute(sql`SELECT 1 FROM live_games WHERE id = ${game.id} FOR UPDATE`);
      // Read under the lock: the state may have moved since `hostedGame`.
      const [fresh] = await tx.select().from(liveGames).where(eq(liveGames.id, game.id)).limit(1);
      if (!fresh || fresh.state !== "lobby" || isEnded(fresh, new Date())) return "bad_transition" as const;

      const live = await tx
        .select({ id: livePlayers.id })
        .from(livePlayers)
        .where(and(eq(livePlayers.gameId, game.id), isNull(livePlayers.kickedAt)));

      if (count === null) {
        await tx.update(livePlayers).set({ teamIndex: null }).where(eq(livePlayers.gameId, game.id));
        await tx.update(liveGames).set({ teamCount: null }).where(eq(liveGames.id, game.id));
        return "ok" as const;
      }
      if (live.length < count * 2 || maxTeamsFor(live.length) < count) return "too_few_players" as const;

      const dealt = dealTeams(live.map(p => p.id), count, Math.random);
      // A kicked child keeps no team; everyone else gets this deal's.
      await tx.update(livePlayers).set({ teamIndex: null }).where(eq(livePlayers.gameId, game.id));
      for (const d of dealt) {
        await tx.update(livePlayers).set({ teamIndex: d.teamIndex }).where(eq(livePlayers.id, d.id));
      }
      await tx.update(liveGames).set({ teamCount: count }).where(eq(liveGames.id, game.id));
      return "ok" as const;
    });

    if (outcome === "bad_transition") {
      res.status(409).json({ error: "Teams can only be dealt in the lobby", code: "bad_transition" });
      return;
    }
    if (outcome === "too_few_players") {
      res.status(409).json({ error: "Each team needs at least two players", code: "too_few_players" });
      return;
    }
    const [updated] = await db.select().from(liveGames).where(eq(liveGames.id, game.id)).limit(1);
    await sendView(res, updated ?? game);
  } catch (err) {
    logger.error({ err }, "deal live teams failed");
    res.status(500).json({ error: "Failed to deal the teams" });
  }
});
```

In the `advance` route, directly after the `const next = nextState(...)` block (after its `if (!next) {...}`), add:

```ts
    // In team mode the game may start only when every team has two children; a kick in the lobby can break it.
    if (action === "start" && game.teamCount !== null) {
      const sizes = teamSizes(await loadTeamIndexes(game.id), game.teamCount);
      if (!teamsReady(sizes)) {
        res.status(409).json({ error: "Every team needs at least two players", code: "teams_not_ready" });
        return;
      }
    }
```

Update the file header comment's first paragraph: after "remove a player." add " In team mode it also deals the teams (`/teams`, lobby only)."

- [ ] **Step 5: Run to see them pass**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/live.db.test.ts src/routes/__tests__/mountOrder.test.ts && LIVE_TEST_RLS=on TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/live.db.test.ts`
Expected: all pass, in both runs. (If `.for`/raw-lock behaviour differs, the lock line is copied from `live.ts`, so it works the same.)

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/routes/liveHost.ts artifacts/api-server/src/routes/__tests__/live.db.test.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts
git diff --cached --stat
git commit -m "feat(live): deal teams in the lobby, and gate the start on two per team

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 5: A late joiner takes the smallest team; team games over HTTP

**Files:**
- Modify: `artifacts/api-server/src/routes/live.ts`
- Modify: `artifacts/api-server/src/routes/__tests__/live.db.test.ts`

**Interfaces:**
- Consumes: `smallestTeam`, `teamSizes` (Task 2); the `describe("team mode")` helpers from Task 4 (`asTala`, `deal`, `joinTeam`, `seedNamed`, `teamsOf`, `hostGame`, `newTeamGame`).
- Produces: a join into a game with `team_count` set stores `team_index = smallestTeam(sizes)`; `GET /live/:code/state` is the team view from Task 3.

- [ ] **Step 1: Write the failing tests**

Append these inside `describe("team mode", ...)` (after the "starts a game without teams" test):

```ts
    it("puts a child who joins after the deal in the smallest team, lowest index on a tie", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 6);
      assert.equal((await deal(g.id, 3)).status, 200); // 2, 2, 2
      await joinTeam(g.code, "Late1");
      let rows = await teamsOf(g.id);
      assert.deepEqual(sizesOf(rows, 3), [3, 2, 2]);
      assert.equal(rows.find(r => r.name === "Late1")!.team_index, 0, "a three-way tie goes to team 0");
      await joinTeam(g.code, "Late2");
      rows = await teamsOf(g.id);
      assert.equal(rows.find(r => r.name === "Late2")!.team_index, 1, "now team 1 is the first smallest");
      assert.deepEqual(sizesOf(rows, 3), [3, 3, 2]);
    });

    it("leaves a join into a game without teams with no team", async () => {
      const g = await newTeamGame();
      await joinTeam(g.code, "Solo");
      assert.equal((await teamsOf(g.id))[0]!.team_index, null);
    });

    it("keeps balance when joins and a deal happen together", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 8);
      const results = await Promise.all([
        deal(g.id, 2),
        ...Array.from({ length: 6 }, (_, i) => call("POST", `/live/${g.code}/join`, { body: { name: `Racer${i}` } })),
      ]);
      assert.equal(results[0]!.status, 200);
      const rows = await teamsOf(g.id);
      const sizes = sizesOf(rows, 2);
      assert.equal(sizes[0]! + sizes[1]!, rows.length, "no child is left without a team");
      assert.ok(Math.abs(sizes[0]! - sizes[1]!) <= 1, `balanced: ${sizes.join(",")}`);
    });

    it("plays a team game: standings over HTTP carry team averages and no personal rank", async () => {
      const g = await newTeamGame();
      const players = await Promise.all(["Ann", "Ben", "Cy", "Di"].map(n => joinTeam(g.code, n)));
      assert.equal((await deal(g.id, 2)).status, 200);
      const rows = await teamsOf(g.id);
      const teamOf = (name: string) => rows.find(r => r.name === name)!.team_index as number;
      const byTeam = (t: number) => ["Ann", "Ben", "Cy", "Di"].filter(n => teamOf(n) === t);
      assert.equal(byTeam(0).length, 2);
      assert.equal(byTeam(1).length, 2);

      const lobbyState = await call("GET", `/live/${g.code}/state`, { live: players[0]!.token });
      assert.equal(lobbyState.json.team.index, teamOf("Ann"), "a player is told their team in the lobby");

      assert.equal((await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "start" })).status, 200);
      assert.equal((await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "reveal" })).status, 200);
      // Team 0: 900 + 700 = 800 each; team 1: 600 + 0 = 300. Seed the points straight in.
      const pid = Object.fromEntries(["Ann", "Ben", "Cy", "Di"].map((n, i) => [n, players[i]!.id]));
      const [a0, a1] = byTeam(0) as [string, string];
      const [b0] = byTeam(1) as [string, string];
      for (const [name, points] of [[a0, 900], [a1, 700], [b0, 600]] as const) {
        await sql(
          `INSERT INTO live_answers (game_id, player_id, question_index, choice, correct, points) VALUES ($1, $2, 0, 1, true, $3)`,
          [g.id, pid[name], points],
        );
      }

      const state = (name: string) => call("GET", `/live/${g.code}/state`, { live: players[["Ann", "Ben", "Cy", "Di"].indexOf(name)]!.token });
      for (const name of ["Ann", "Cy"]) {
        const v = (await state(name)).json;
        assert.deepEqual(v.teams, [
          { index: 0, score: 800, rank: 1, size: 2 },
          { index: 1, score: 300, rank: 2, size: 2 },
        ]);
        assert.deepEqual(v.me, { name }, "no personal score or rank");
        assert.deepEqual(v.top, []);
        assert.equal(v.team.index, teamOf(name));
        assert.ok(!JSON.stringify(v).includes('"score":900'), "another child's points are not in the view");
      }
      const host = (await hostGame(g.id)).json;
      assert.deepEqual(host.teams, [
        { index: 0, score: 800, rank: 1, size: 2 },
        { index: 1, score: 300, rank: 2, size: 2 },
      ]);
      assert.ok(host.players.every((p: { score?: number }) => !("score" in p)));
      assert.deepEqual(
        host.players.map((p: { name: string }) => p.name),
        [...host.players.map((p: { name: string }) => p.name)].sort(),
        "host list is in name order",
      );

      // A kick takes the child out of the average at once.
      await call("POST", `/live-host/games/${g.id}/kick`, { userId: tala, body: { playerId: pid[a1] } });
      const afterKick = (await hostGame(g.id)).json;
      assert.deepEqual(afterKick.teams.find((t: { index: number }) => t.index === 0), { index: 0, score: 900, rank: 1, size: 1 });
    });
```

- [ ] **Step 2: Run to see them fail**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/live.db.test.ts`
Expected: the join-placement tests FAIL (every late join has `team_index` null); "plays a team game" passes or fails only where placement matters.

- [ ] **Step 3: Implement the placement**

In `live.ts` add the import `import { smallestTeam, teamSizes } from "../modules/live/teams.ts";` (next to the other `../modules/live/` imports). Replace the body of the `db.transaction` in the join route. The current block is

```ts
      const player = await db.transaction(async tx => {
        await tx.execute(sql`SELECT 1 FROM live_games WHERE id = ${game.id} FOR UPDATE`);
        const [{ n } = { n: 0 }] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(livePlayers)
          .where(and(eq(livePlayers.gameId, game.id), isNull(livePlayers.kickedAt)));
        if (!hasRoom(Number(n))) return null;
        const [created] = await tx
          .insert(livePlayers)
          .values({ gameId: game.id, name: name.name, nameKey: name.key, userId, tokenHash: hash })
          .returning({ id: livePlayers.id });
        return created ?? null;
      });
```

Replace it with:

```ts
      const player = await db.transaction(async tx => {
        await tx.execute(sql`SELECT 1 FROM live_games WHERE id = ${game.id} FOR UPDATE`);
        // Read under the lock: the host may have dealt teams since `gameByCode`.
        const [locked] = await tx
          .select({ teamCount: liveGames.teamCount })
          .from(liveGames)
          .where(eq(liveGames.id, game.id))
          .limit(1);
        const members = await tx
          .select({ teamIndex: livePlayers.teamIndex })
          .from(livePlayers)
          .where(and(eq(livePlayers.gameId, game.id), isNull(livePlayers.kickedAt)));
        if (!hasRoom(members.length)) return null;
        // A game in team mode puts a late joiner in the smallest team; a game without teams leaves it null.
        const teamCount = locked?.teamCount ?? null;
        const teamIndex =
          teamCount === null ? null : smallestTeam(teamSizes(members.map(m => m.teamIndex), teamCount));
        const [created] = await tx
          .insert(livePlayers)
          .values({ gameId: game.id, name: name.name, nameKey: name.key, userId, tokenHash: hash, teamIndex })
          .returning({ id: livePlayers.id });
        return created ?? null;
      });
```

Update the long comment above it ("The cap is counted under a lock…") by appending: ` The team count is read under the same lock, so a join and a deal cannot interleave.`

- [ ] **Step 4: Run to see them pass**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/live.db.test.ts src/routes/__tests__/mountOrder.test.ts src/modules/live/__tests__/rules.test.ts && LIVE_TEST_RLS=on TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/live.db.test.ts`
Expected: all pass in both runs, including the existing 100-player cap tests ("caps a game at 100 players", "cannot be raced past the cap").

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/routes/live.ts artifacts/api-server/src/routes/__tests__/live.db.test.ts
git diff --cached --stat
git commit -m "feat(live): a late joiner takes the smallest team

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 6: The app's pure half — types, team looks, API call

**Files:**
- Modify: `artifacts/mobile/services/liveGame.ts`
- Create: `artifacts/mobile/services/liveTeams.ts`
- Modify: `artifacts/mobile/services/liveGameApi.ts`
- Test: `artifacts/mobile/services/__tests__/liveTeams.test.ts` (create)

**Interfaces:**
- Produces:
  - In `liveGame.ts`: `interface TeamStanding { index: number; score: number; rank: number; size: number }`; `HostPlayer.score?: number` and `HostPlayer.teamIndex?: number | null`; `HostGame.teamCount?: number` and `HostGame.teams?: TeamStanding[]`; `PlayerState.me: { name: string; score?: number; rank?: number }`, `PlayerState.team?: { index: number | null }`, `PlayerState.teams?: TeamStanding[]`.
  - In `liveTeams.ts`: `MIN_TEAMS`, `MAX_TEAMS`, `MIN_PER_TEAM`; `LiveTeamLook { index; name; shape; fill; fg }`; `liveTeamLook(index, lang)`; `LIVE_TEAM_FILLS`, `LIVE_TEAM_SHAPES`; `liveTeamMinContrast()`; `maxTeamsFor(players: number): number`; `teamSizesOf(players: { teamIndex?: number | null }[], count: number): number[]`; `teamsReadyFor(game: Pick<HostGame, 'teamCount' | 'players'>): boolean`; `playerTeam(game: Pick<PlayerState, 'team' | 'teams'>): { teams: TeamStanding[]; standing: TeamStanding | null } | null`.
  - In `liveGameApi.ts`: `dealTeams(id: string, count: number | null): Promise<HostGame>`.

- [ ] **Step 1: Write the failing test**

Create `artifacts/mobile/services/__tests__/liveTeams.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LIVE_OPTION_SHAPES } from '../liveGame.ts';
import {
  LIVE_TEAM_FILLS,
  LIVE_TEAM_SHAPES,
  MAX_TEAMS,
  MIN_TEAMS,
  liveTeamLook,
  liveTeamMinContrast,
  maxTeamsFor,
  playerTeam,
  teamSizesOf,
  teamsReadyFor,
} from '../liveTeams.ts';

describe('the six team looks', () => {
  it('are six, with distinct fills, shapes and names in both languages', () => {
    assert.equal(LIVE_TEAM_FILLS.length, MAX_TEAMS);
    assert.equal(new Set(LIVE_TEAM_FILLS).size, MAX_TEAMS);
    assert.equal(new Set(LIVE_TEAM_SHAPES).size, MAX_TEAMS);
    for (const lang of ['ar', 'en'] as const) {
      const names = Array.from({ length: MAX_TEAMS }, (_, i) => liveTeamLook(i, lang).name);
      assert.equal(new Set(names).size, MAX_TEAMS, lang);
    }
  });

  it('never reuse an answer option shape, so a team is not mistaken for an option', () => {
    for (const s of LIVE_TEAM_SHAPES) assert.ok(!LIVE_OPTION_SHAPES.includes(s), s);
  });

  it('carry a readable label on every fill (4.5:1), colour is also in the name', () => {
    assert.ok(liveTeamMinContrast() >= 4.5, String(liveTeamMinContrast()));
    assert.match(liveTeamLook(0, 'en').name, /Red/);
    assert.match(liveTeamLook(0, 'ar').name, /الأحمر/);
  });

  it('wrap an out-of-range index instead of failing', () => {
    assert.equal(liveTeamLook(6, 'en').name, liveTeamLook(0, 'en').name);
    assert.equal(liveTeamLook(-1, 'en').name, liveTeamLook(5, 'en').name);
  });
});

describe('maxTeamsFor', () => {
  it('is floor(players / 2), at most six, and zero when two teams do not fit', () => {
    assert.equal(MIN_TEAMS, 2);
    for (const [n, want] of [[0, 0], [3, 0], [4, 2], [5, 2], [6, 3], [11, 5], [12, 6], [100, 6]] as const) {
      assert.equal(maxTeamsFor(n), want, String(n));
    }
  });
});

describe('teamsReadyFor', () => {
  const p = (teamIndex: number | null) => ({ teamIndex });
  it('is true only in a team game where every team has two', () => {
    assert.ok(teamsReadyFor({ teamCount: 2, players: [p(0), p(0), p(1), p(1)] } as never));
    assert.ok(!teamsReadyFor({ teamCount: 2, players: [p(0), p(0), p(1)] } as never));
    assert.ok(!teamsReadyFor({ teamCount: 3, players: [p(0), p(0), p(1), p(1)] } as never));
    assert.ok(teamsReadyFor({ players: [p(null)] } as never), 'a game without teams is always ready');
  });
  it('counts per team', () => {
    assert.deepEqual(teamSizesOf([p(0), p(1), p(1), p(null)], 3), [1, 2, 0]);
  });
});

describe('playerTeam', () => {
  it('is null for a game without teams, and finds the player\'s own standing', () => {
    assert.equal(playerTeam({} as never), null);
    const teams = [
      { index: 0, score: 800, rank: 1, size: 2 },
      { index: 1, score: 300, rank: 2, size: 2 },
    ];
    assert.deepEqual(playerTeam({ team: { index: 1 }, teams }), { teams, standing: teams[1] });
  });
  it('tolerates a missing team index and a stale tab (no team field at all)', () => {
    const teams = [{ index: 0, score: 0, rank: 1, size: 2 }];
    assert.deepEqual(playerTeam({ team: { index: null }, teams }), { teams, standing: null });
    assert.deepEqual(playerTeam({ teams }), { teams, standing: null });
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `cd artifacts/mobile && node --test services/__tests__/liveTeams.test.ts`
Expected: FAIL — cannot find `../liveTeams.ts`.

- [ ] **Step 3: Extend the contract types**

In `liveGame.ts`, change `HostPlayer`:

```ts
export interface HostPlayer {
  id: string;
  name: string;
  /** Absent in a team game: the server sends no individual score there. */
  score?: number;
  /** Set in a team game: the child's team (0-based). */
  teamIndex?: number | null;
  answeredCurrent: boolean;
  signedIn: boolean;
}

/** One team in the race. Teams are only an index; their look is in services/liveTeams.ts. */
export interface TeamStanding {
  index: number;
  score: number;
  rank: number;
  size: number;
}
```

In `HostGame`, after `players: HostPlayer[];` add:

```ts
  /** Present only in a game with teams (2 to 6); absent from an older API. */
  teamCount?: number;
  /** The race, best first. Present only in a game with teams. */
  teams?: TeamStanding[];
```

In `PlayerState` replace `me: { name: string; score: number; rank: number };` with

```ts
  /** `score` and `rank` are absent in a team game: a child sees their team's rank, never their own. */
  me: { name: string; score?: number; rank?: number };
```

and after `playerCount?: number;` add

```ts
  /** Present only in a game with teams. `index` is null only if the server could not place the child. */
  team?: { index: number | null };
  teams?: TeamStanding[];
```

- [ ] **Step 4: Write `liveTeams.ts`**

Create `artifacts/mobile/services/liveTeams.ts`:

```ts
/**
 * Live game, team mode — the pure half. The server knows a team only as an
 * index; its name, colour and shape are here, like `liveOptionLook` for the
 * answer options. Colour is never the only cue: the names are colour names
 * and every team has its own shape, none of them an option's.
 *
 * No `react-native`, no `expo-*`: `node --test` loads this file.
 */
import { contrast, textOn } from './readableColor.ts';
import type { HostGame, LiveLang, PlayerState, TeamStanding } from './liveGame.ts';

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 6;
/** A team of one child is not a team; the server refuses to start with one. */
export const MIN_PER_TEAM = 2;

const FILLS = ['#C62828', '#1E4FB5', '#2E7D32', '#6A1B9A', '#F9C900', '#E65100'] as const;
// Not ▲ ◆ ● ■ ★ ✚: those are the answer options'.
const SHAPES = ['♥', '♣', '♠', '☾', '☀', '☂'] as const;
const NAMES_AR = ['الفريق الأحمر', 'الفريق الأزرق', 'الفريق الأخضر', 'الفريق البنفسجي', 'الفريق الأصفر', 'الفريق البرتقالي'] as const;
const NAMES_EN = ['Red team', 'Blue team', 'Green team', 'Purple team', 'Yellow team', 'Orange team'] as const;

export const LIVE_TEAM_FILLS: readonly string[] = FILLS;
export const LIVE_TEAM_SHAPES: readonly string[] = SHAPES;

export interface LiveTeamLook {
  index: number;
  name: string;
  shape: string;
  fill: string;
  /** The label colour on `fill`, chosen by `textOn`. */
  fg: string;
}

export function liveTeamLook(index: number, lang: LiveLang): LiveTeamLook {
  const i = ((index % FILLS.length) + FILLS.length) % FILLS.length;
  const fill = FILLS[i]!;
  return { index: i, name: (lang === 'ar' ? NAMES_AR : NAMES_EN)[i]!, shape: SHAPES[i]!, fill, fg: textOn(fill) };
}

/** Lowest label contrast over all team fills — a test hook, not a runtime one. */
export const liveTeamMinContrast = () => Math.min(...FILLS.map(f => contrast(textOn(f), f)));

/** The most teams `players` can make at two a team; 0 when not even two fit. */
export function maxTeamsFor(players: number): number {
  const n = Math.min(MAX_TEAMS, Math.floor(players / MIN_PER_TEAM));
  return n >= MIN_TEAMS ? n : 0;
}

/** Members per team 0 .. count - 1 (a child with no team is not counted). */
export function teamSizesOf(players: readonly { teamIndex?: number | null }[], count: number): number[] {
  const sizes = Array.from({ length: count }, () => 0);
  for (const p of players) {
    const i = p.teamIndex;
    if (typeof i === 'number' && i >= 0 && i < count) sizes[i] = (sizes[i] ?? 0) + 1;
  }
  return sizes;
}

/** Whether the host may start: a game without teams always, a team game when every team has two. */
export function teamsReadyFor(game: Pick<HostGame, 'teamCount' | 'players'>): boolean {
  if (!game.teamCount) return true;
  return teamSizesOf(game.players, game.teamCount).every(n => n >= MIN_PER_TEAM);
}

/**
 * A player's view of the race, or null in a game without teams. `standing` is
 * their own team's line, or null if the server did not say which team that is
 * (a missing field is shown as nothing, never as a wrong team).
 */
export function playerTeam(
  game: Pick<PlayerState, 'team' | 'teams'>,
): { teams: TeamStanding[]; standing: TeamStanding | null } | null {
  if (!game.teams) return null;
  const index = game.team?.index;
  const standing = typeof index === 'number' ? game.teams.find(t => t.index === index) ?? null : null;
  return { teams: game.teams, standing };
}
```

- [ ] **Step 5: Add the API call**

In `liveGameApi.ts`, after `kickPlayer`, add:

```ts
/**
 * Deal the joined players into `count` teams (2 to 6), or turn teams off with
 * `null`. Lobby only. Pressing it again reshuffles. Answers the host view.
 */
export const dealTeams = (id: string, count: number | null): Promise<HostGame> =>
  apiJson(`/live-host/games/${encodeURIComponent(id)}/teams`, {
    method: 'POST',
    body: JSON.stringify({ count }),
  });
```

- [ ] **Step 6: Run the tests and typecheck**

Run: `cd artifacts/mobile && node --test services/__tests__/liveTeams.test.ts services/__tests__/liveGame.test.ts && cd ../.. && pnpm run typecheck 2>&1 | tail -n 25`
Expected: tests pass. Typecheck now reports errors in `live-host.tsx` and `app/live/[code].tsx` where `p.score`, `game.me.rank` and `game.me.score` are possibly undefined: those are fixed in Tasks 7 and 8, so for this step confirm the only errors are in those two files.

If a shape in `SHAPES` fails the contrast or distinctness test, change that entry only. (Whether the glyphs *render* is checked in the browser in Task 9.)

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/services/liveGame.ts artifacts/mobile/services/liveTeams.ts artifacts/mobile/services/liveGameApi.ts artifacts/mobile/services/__tests__/liveTeams.test.ts
git diff --cached --stat
git commit -m "feat(live): the app's pure half of team mode

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 7: The host screen

**Files:**
- Modify: `artifacts/mobile/components/live/LiveBits.tsx`
- Create: `artifacts/mobile/components/live/TeamsLobbyCard.tsx`
- Modify: `artifacts/mobile/app/ai-tools/classroom/live-host.tsx`
- Modify: `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`

**Interfaces:**
- Consumes: `liveTeamLook`, `maxTeamsFor`, `teamsReadyFor`, `MAX_TEAMS`, `MIN_TEAMS` (Task 6); `dealTeams` (Task 6); `HostGame.teams`, `HostGame.teamCount`, `HostPlayer.teamIndex`.
- Produces: `TeamRow({ team: TeamStanding, lang, scale?, me? })` exported from `LiveBits.tsx` (also used by Task 8); locale keys below.

This task is UI: there is no `node --test` for a `.tsx` screen. The checks are the typecheck, the existing mobile suite, and Task 9's browser run.

- [ ] **Step 1: Add the locale keys**

In `ar.ts`, after the `liveStartNeedPlayer` line, add:

```ts
  liveTeamsTitle: 'اللعب بفرق',
  liveTeamsHint: 'يوزّع التطبيق اللاعبين على الفرق عشوائيًا، ويُحسب لكل فريق معدل نقاط أعضائه.',
  liveTeamsCount: 'عدد الفرق',
  liveTeamsDeal: 'وزّع الفرق',
  liveTeamsReshuffle: 'أعد التوزيع',
  liveTeamsOff: 'بلا فرق',
  liveTeamsNeedPlayers: 'يلزم أربعة لاعبين على الأقل لتكوين فريقين.',
  liveTeamsNotReady: 'في كل فريق لاعبان على الأقل. أعد التوزيع أولًا.',
  liveTeamsFailed: 'تعذّر توزيع الفرق. حاول مرة أخرى.',
  liveTeamSize: (n: number) => (n === 2 ? 'لاعبان' : n <= 10 ? `${liveAr(n)} لاعبين` : `${liveAr(n)} لاعبًا`),
  liveTeamStandings: 'ترتيب الفرق',
  liveTeamAvgNote: 'معدل نقاط أعضاء كل فريق',
  liveYouAreTeam: (team: string) => `أنت في ${team}`,
  liveTeamRank: (rank: number, total: number) => `فريقك في المركز ${liveAr(rank)} من ${liveAr(total)}`,
```

In `en.ts`, after the `liveStartNeedPlayer` line, add:

```ts
  liveTeamsTitle: 'Play in teams',
  liveTeamsHint: 'The app deals the players into teams at random, and each team scores the average of its members.',
  liveTeamsCount: 'Number of teams',
  liveTeamsDeal: 'Deal teams',
  liveTeamsReshuffle: 'Reshuffle',
  liveTeamsOff: 'No teams',
  liveTeamsNeedPlayers: 'Needs at least four players to make two teams.',
  liveTeamsNotReady: 'Every team needs at least two players. Reshuffle first.',
  liveTeamsFailed: 'Could not deal the teams. Try again.',
  liveTeamSize: (n: number) => `${n} players`,
  liveTeamStandings: 'Team standings',
  liveTeamAvgNote: "Average of each team's members",
  liveYouAreTeam: (team: string) => `You are in the ${team}`,
  liveTeamRank: (rank: number, total: number) => `Your team is ${rank} of ${total}`,
```

(Locale tables are typed against each other; both files must get every key.)

- [ ] **Step 2: Add `TeamRow` to `LiveBits.tsx`**

Add the import `import { liveTeamLook } from '@/services/liveTeams';` and `import type { TeamStanding } from '@/services/liveGame';` (extend the existing `liveGame` import to `liveOptionLook, liveNum, type LiveLang, type TeamStanding`). Add before `const styles`:

```tsx
/**
 * A team's line in the race: rank, its shape and name, and the average. The fill
 * is the team's own colour with a label colour chosen for contrast; `me` rings
 * the player's own team in the foreground colour, so it is not colour alone.
 */
export function TeamRow({
  team, lang, scale = 1, me,
}: {
  team: TeamStanding;
  lang: LiveLang;
  scale?: number;
  me?: boolean;
}) {
  const colors = useColors();
  const look = liveTeamLook(team.index, lang);
  const size = Math.round(TYPE.bodyLg * scale);
  return (
    <View
      accessible
      accessibilityLabel={`${liveNum(team.rank, lang)}. ${look.name}. ${liveNum(team.score, lang)}`}
      style={[
        styles.rankRow,
        {
          flexDirection: lang === 'ar' ? 'row-reverse' : 'row',
          backgroundColor: look.fill,
          borderColor: me ? colors.foreground : 'transparent',
          borderWidth: me ? 3 : 1,
          paddingVertical: Math.round(SPACE.sm * scale),
          paddingHorizontal: Math.round(SPACE.md * scale),
        },
      ]}
    >
      <Text style={{ width: Math.round(36 * scale), textAlign: 'center', color: look.fg, fontSize: size, fontFamily: 'ReadexPro_700Bold' }}>
        {liveNum(team.rank, lang)}
      </Text>
      <Text style={{ color: look.fg, fontSize: size }}>{look.shape}</Text>
      <Text
        numberOfLines={1}
        style={{ flex: 1, color: look.fg, fontSize: size, fontFamily: 'ReadexPro_600SemiBold', textAlign: lang === 'ar' ? 'right' : 'left' }}
      >
        {look.name}
      </Text>
      <Text style={{ color: look.fg, fontSize: size, fontFamily: 'ReadexPro_700Bold' }}>{liveNum(team.score, lang)}</Text>
    </View>
  );
}
```

- [ ] **Step 3: Write `TeamsLobbyCard.tsx`**

Create `artifacts/mobile/components/live/TeamsLobbyCard.tsx`:

```tsx
/**
 * The host's team controls in the lobby: how many teams, «وزّع الفرق», and once
 * dealt the players grouped by team with a reshuffle and «بلا فرق». The server
 * deals and refuses what cannot work; this card only asks, and shows what the
 * server sent. Everything is sized by the host screen's projector scale.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { liveNum, type HostGame } from '@/services/liveGame';
import { MAX_TEAMS, MIN_TEAMS, liveTeamLook, maxTeamsFor, teamSizesOf, teamsReadyFor } from '@/services/liveTeams';

export function TeamsLobbyCard({
  game, scale, busy, error, picked, onPick, onDeal,
}: {
  game: HostGame;
  scale: number;
  busy: boolean;
  error: string;
  /** The count the stepper shows (the host screen holds it). */
  picked: number;
  onPick: (n: number) => void;
  /** `n` teams, or `null` to turn teams off. */
  onDeal: (n: number | null) => void;
}) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const lang = game.lang;
  const S = (n: number) => Math.round(n * scale);
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const align = isRTL ? ('right' as const) : ('left' as const);
  const dealt = !!game.teamCount;
  const most = maxTeamsFor(game.players.length);
  const count = Math.min(Math.max(picked, MIN_TEAMS), Math.max(most, MIN_TEAMS));
  const ready = teamsReadyFor(game);

  return (
    <View style={[surface, styles.card, { padding: S(SPACE.xl) }]}>
      <Text style={[styles.title, { color: colors.foreground, fontSize: S(TYPE.title), textAlign: align }]}>{t('liveTeamsTitle')}</Text>
      {!dealt && (
        <Text style={[styles.hint, { color: colors.mutedForeground, fontSize: S(TYPE.caption), textAlign: align }]}>{t('liveTeamsHint')}</Text>
      )}

      {most === 0 ? (
        <Text style={[styles.hint, { color: colors.mutedForeground, fontSize: S(TYPE.label), textAlign: align }]}>{t('liveTeamsNeedPlayers')}</Text>
      ) : (
        <View style={[styles.stepRow, { flexDirection: rowDir }]}>
          <Text style={[styles.hint, { color: colors.foreground, fontSize: S(TYPE.bodyLg) }]}>{t('liveTeamsCount')}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="−"
            disabled={busy || count <= MIN_TEAMS}
            onPress={() => onPick(count - 1)}
            style={[styles.stepBtn, { backgroundColor: colors.secondary, opacity: count <= MIN_TEAMS ? 0.4 : 1, minWidth: S(48), minHeight: S(48) }]}
          >
            <Text style={{ color: colors.secondaryForeground, fontSize: S(TYPE.title), fontFamily: 'ReadexPro_700Bold' }}>−</Text>
          </Pressable>
          <Text style={{ color: colors.foreground, fontSize: S(TYPE.title), fontFamily: 'ReadexPro_700Bold', minWidth: S(32), textAlign: 'center' }}>
            {liveNum(count, lang)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="+"
            disabled={busy || count >= Math.min(most, MAX_TEAMS)}
            onPress={() => onPick(count + 1)}
            style={[styles.stepBtn, { backgroundColor: colors.secondary, opacity: count >= Math.min(most, MAX_TEAMS) ? 0.4 : 1, minWidth: S(48), minHeight: S(48) }]}
          >
            <Text style={{ color: colors.secondaryForeground, fontSize: S(TYPE.title), fontFamily: 'ReadexPro_700Bold' }}>+</Text>
          </Pressable>
        </View>
      )}

      {most > 0 && (
        <Button
          label={dealt ? t('liveTeamsReshuffle') : t('liveTeamsDeal')}
          onPress={() => onDeal(count)}
          disabled={busy}
          loading={busy}
        />
      )}
      {dealt && <Button label={t('liveTeamsOff')} variant="outline" onPress={() => onDeal(null)} disabled={busy} />}
      {!!error && <Text accessibilityRole="alert" style={[styles.hint, { color: colors.destructive, fontSize: S(TYPE.label), textAlign: align }]}>{error}</Text>}
      {dealt && !ready && (
        <Text style={[styles.hint, { color: colors.destructive, fontSize: S(TYPE.label), textAlign: align }]}>{t('liveTeamsNotReady')}</Text>
      )}

      {dealt && (
        <View style={styles.groups}>
          {teamSizesOf(game.players, game.teamCount!).map((size, i) => {
            const look = liveTeamLook(i, lang);
            const members = game.players.filter(p => p.teamIndex === i);
            return (
              <View key={i} style={[styles.group, { backgroundColor: look.fill, padding: S(SPACE.md) }]}>
                <Text style={{ color: look.fg, fontSize: S(TYPE.bodyLg), fontFamily: 'ReadexPro_700Bold', textAlign: align }}>
                  {look.shape} {look.name} · {t('liveTeamSize', size)}
                </Text>
                <Text style={{ color: look.fg, fontSize: S(TYPE.body), fontFamily: 'ReadexPro_500Medium', textAlign: align }}>
                  {members.map(m => m.name).join('، ')}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACE.md },
  title: { fontFamily: 'ReadexPro_700Bold' },
  hint: { fontFamily: 'ReadexPro_500Medium' },
  stepRow: { alignItems: 'center', gap: SPACE.md },
  stepBtn: { alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md },
  groups: { gap: SPACE.sm },
  group: { borderRadius: RADIUS.md, gap: SPACE.xxs },
});
```

If `Button` has no `variant="outline"`, use whatever the existing secondary variant is called (`grep -n "variant" artifacts/mobile/components/ui/Button.tsx`).

- [ ] **Step 4: Wire the host screen**

In `live-host.tsx`:

1. Imports: add `dealTeams` to the `liveGameApi` import; add `TeamRow` to the `LiveBits` import; add `import { TeamsLobbyCard } from '@/components/live/TeamsLobbyCard';` and `import { liveTeamLook, teamsReadyFor } from '@/services/liveTeams';`.

2. Fix the possibly-undefined score. Replace `const ranked = leaderboard(players);` with

```tsx
  const teamGame = !!game.teamCount && !!game.teams;
  // Individual ranking only without teams; in a team game the server sends no score and the screen ranks teams.
  const ranked = teamGame ? [] : leaderboard(players.map(p => ({ ...p, score: p.score ?? 0 })));
```

3. State for the stepper and the deal. Add near the other `useState`s (above the `act` callback, which is above the early returns, so this is a hook in a stable place):

```tsx
  const [teamPick, setTeamPick] = useState(2);
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamError, setTeamError] = useState('');
  const deal = async (n: number | null) => {
    if (!gameId || teamBusy) return;
    setTeamBusy(true);
    setTeamError('');
    try {
      mutate(await dealTeams(gameId, n));
    } catch {
      setTeamError(t('liveTeamsFailed'));
    } finally {
      setTeamBusy(false);
    }
  };
```

4. Analytics: in `start` change the `trackEvent('game_started', {...})` to include `teams: game.teamCount ?? 0`; in the `finishedTracked` effect add `teams: game.teamCount ?? 0` to `game_finished`.

5. Lobby footer: change the Start button to `disabled={players.length < 1 || busy || !teamsReadyFor(game)}`.

6. Lobby body: in the `lobby` branch, after the players card `</View>`, inside the same outer `lobby` View, add:

```tsx
        <TeamsLobbyCard
          game={game}
          scale={k}
          busy={teamBusy}
          error={teamError}
          picked={teamPick}
          onPick={setTeamPick}
          onDeal={n => void deal(n)}
        />
```

and in the lobby's `players.map(p => ...)` chips, tint a dealt child's chip with the team look: compute `const look = p.teamIndex != null ? liveTeamLook(p.teamIndex, lang) : null;` at the top of the map callback (make the callback a block), set `style={[styles.chip, { backgroundColor: look ? look.fill : colors.secondary, flexDirection: rowDir }]}` and the name `color: look ? look.fg : colors.secondaryForeground`, and prefix the name with `{look ? `${look.shape} ` : ''}`.

7. Reveal body: in the right-hand column replace the top-five block with

```tsx
        <View style={[styles.stack, wide && { flex: 2 }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontSize: S(TYPE.title), textAlign: isRTL ? 'right' : 'left' }]}>
            {teamGame ? t('liveTeamStandings') : t('liveTopFive')}
          </Text>
          {teamGame
            ? <>
                {game.teams!.map(team => <TeamRow key={team.index} team={team} lang={lang} scale={k} />)}
                <Text style={[styles.hint, { color: colors.mutedForeground, fontSize: S(TYPE.caption), textAlign: isRTL ? 'right' : 'left' }]}>{t('liveTeamAvgNote')}</Text>
              </>
            : top.map((p, i) => <RankRow key={p.id} rank={topRanks[i]!} name={p.name} score={p.score ?? 0} lang={lang} scale={k} />)}
        </View>
```

(`top`/`topRanks` keep their definitions from `ranked`, which is empty in a team game.)

8. Ended body: at the start of the `ended` branch, if `teamGame`, build a team podium and skip the individual podium and "all players" list. Replace the branch's JSX with a conditional:

```tsx
    const teams = game.teams ?? [];
    const teamOrder = [1, 0, 2].filter(i => teams[i]);
    body = teamGame ? (
      <View style={styles.stack}>
        <Text style={[styles.centerText, { color: colors.foreground, fontSize: S(TYPE.hero), fontFamily: 'ReadexPro_700Bold' }]}>{t('liveEndedTitle')}</Text>
        <View style={[styles.podium, { flexDirection: 'row' }]}>
          {teamOrder.map(i => {
            const team = teams[i]!;
            const look = liveTeamLook(team.index, lang);
            return (
              <View key={team.index} style={styles.podiumCol}>
                <Text style={{ fontSize: S(TYPE.hero * 1.5) }}>{MEDALS[i] ?? '🏁'}</Text>
                <Text numberOfLines={1} style={[styles.centerText, { color: colors.foreground, fontSize: S(TYPE.title), fontFamily: 'ReadexPro_700Bold' }]}>
                  {look.shape} {look.name}
                </Text>
                <Text style={[styles.centerText, { color: colors.foreground, fontSize: S(TYPE.bodyLg), fontFamily: 'ReadexPro_700Bold' }]}>{t('liveScorePts', team.score)}</Text>
                <View style={[styles.podiumBlock, { height: S(i === 0 ? 150 : i === 1 ? 110 : 80), backgroundColor: look.fill }]} />
              </View>
            );
          })}
        </View>
        <Text style={[styles.hint, { color: colors.mutedForeground, fontSize: S(TYPE.caption), textAlign: 'center' }]}>{t('liveTeamAvgNote')}</Text>
        {teams.slice(3).map(team => <TeamRow key={team.index} team={team} lang={lang} scale={k} />)}
        <DebriefCard
          debrief={game.debrief}
          lang={lang}
          scale={k}
          questionCount={game.questionCount}
          onReplay={() => void replay()}
          replayBusy={replayBusy}
          replayError={replayError}
        />
      </View>
    ) : ( /* the existing individual podium, unchanged */ );
```

Keep the existing individual JSX exactly as the `: (...)` arm. (`ranks` is computed from `ranked`, which is empty in a team game, so move `const ranks = ranksFor(ranked.map(p => p.score))` above the conditional unchanged.)

- [ ] **Step 5: Typecheck and run the mobile suite**

Run: `pnpm run typecheck 2>&1 | tail -n 25` then `cd artifacts/mobile && pnpm test 2>&1 | tail -n 15`
Expected: the only remaining typecheck errors are in `app/live/[code].tsx` (Task 8); the mobile suite passes, including `liveGame.test.ts`, the locale parity tests and `designScale` / `iconSystem` / `cornerTheme` guards (the new files take colours from `useColors()` or the team table, never from `palette`). If `designScale.test.ts` flags a hard-coded hex or a literal `shadowColor`, move it to the team table or `constants/theme`.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/components/live/LiveBits.tsx artifacts/mobile/components/live/TeamsLobbyCard.tsx artifacts/mobile/app/ai-tools/classroom/live-host.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts
git diff --cached --stat
git commit -m "feat(live): team mode on the host's screen

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 8: The player screen

**Files:**
- Modify: `artifacts/mobile/app/live/[code].tsx`

**Interfaces:**
- Consumes: `playerTeam`, `liveTeamLook` (Task 6); `TeamRow` (Task 7); locale keys `liveYouAreTeam`, `liveTeamRank`, `liveTeamStandings`, `liveTeamAvgNote` (Task 7); `PlayerState.me.rank?`, `.score?` (Task 6).

- [ ] **Step 1: Wire the screen**

Imports: extend the `LiveBits` import with `TeamRow`; add `import { liveTeamLook, playerTeam } from '@/services/liveTeams';`.

After `const q = game.question;` add:

```tsx
  // Null in a game without teams. `standing` is this child's own team line, or null when the server did not say.
  const team = playerTeam(game);
  const myLook = team?.standing ? liveTeamLook(team.standing.index, lang) : null;
```

Waiting screen (the `lobby` branch): replace its returned JSX with a version that turns into the team's colour once the child has one:

```tsx
    const onTeam = !!myLook;
    return (
      <View style={[pageStyle, onTeam && { backgroundColor: myLook!.fill }]}>
        {offlineBanner}
        <View style={[styles.center, { flex: 1, padding: SPACE.xl }]}>
          {onTeam
            ? <Text style={{ fontSize: TYPE.hero * 2, color: myLook!.fg }}>{myLook!.shape}</Text>
            : <ActivityIndicator color={colors.primary} size="large" />}
          <Text style={[styles.title, { color: onTeam ? myLook!.fg : colors.foreground }]}>{t('liveWaiting')}</Text>
          <Text style={[styles.name, { color: onTeam ? myLook!.fg : colors.primary }]}>
            {onTeam ? t('liveYouAreTeam', myLook!.name) : t('liveYouAre', game.me.name)}
          </Text>
          {onTeam && <Text style={[styles.sub, { color: myLook!.fg }]}>{t('liveYouAre', game.me.name)}</Text>}
          <Text style={[styles.sub, { color: onTeam ? myLook!.fg : colors.mutedForeground }]}>{t('liveWatchScreen')}</Text>
        </View>
      </View>
    );
```

Question screen: directly under the `topRow` `<View>`, add a thin strip in the team colour:

```tsx
          {myLook && (
            <View accessibilityLabel={myLook.name} style={{ backgroundColor: myLook.fill, borderRadius: RADIUS.pill, paddingVertical: SPACE.xxs, alignItems: 'center' }}>
              <Text style={{ color: myLook.fg, fontSize: TYPE.label, fontFamily: 'ReadexPro_700Bold' }}>{myLook.shape} {myLook.name}</Text>
            </View>
          )}
```

Reveal screen: in the result card replace the two lines

```tsx
            <Text style={[styles.rank, { color: colors.foreground }]}>{t('liveRank', game.me.rank, game.playerCount)}</Text>
            <Text style={[styles.sub, { color: colors.mutedForeground }]}>{t('liveTotalScore', game.me.score)}</Text>
```

with

```tsx
            {team ? (
              team.standing && (
                <Text style={[styles.rank, { color: colors.foreground }]}>{t('liveTeamRank', team.standing.rank, team.teams.length)}</Text>
              )
            ) : (
              <>
                <Text style={[styles.rank, { color: colors.foreground }]}>{t('liveRank', game.me.rank ?? 0, game.playerCount)}</Text>
                <Text style={[styles.sub, { color: colors.mutedForeground }]}>{t('liveTotalScore', game.me.score ?? 0)}</Text>
              </>
            )}
```

and, after the options list inside the `{q && (...)}` fragment (before the final `liveWatchScreen` text), add the standings when in a team game:

```tsx
          {team && (
            <>
              <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }]}>{t('liveTeamStandings')}</Text>
              {team.teams.map(tm => (
                <TeamRow key={tm.index} team={tm} lang={lang} me={tm.index === team.standing?.index} />
              ))}
              <Text style={[styles.sub, { color: colors.mutedForeground }]}>{t('liveTeamAvgNote')}</Text>
            </>
          )}
```

End screen: replace the result card and the "top five" block with a conditional. In a team game:

```tsx
  if (team) {
    const medal = team.standing ? (team.standing.rank === 1 ? '🥇' : team.standing.rank === 2 ? '🥈' : team.standing.rank === 3 ? '🥉' : '🏁') : '🏁';
    return (
      <View style={pageStyle}>
        {offlineBanner}
        <ScrollView contentContainerStyle={scroll} showsVerticalScrollIndicator={false}>
          <View style={[surface, styles.resultCard]}>
            <Text style={[styles.title, { color: colors.foreground }]}>{t('liveEndedTitle')}</Text>
            <Text style={{ fontSize: TYPE.hero * 1.5 }}>{medal}</Text>
            {team.standing && <Text style={[styles.rank, { color: colors.primary }]}>{t('liveTeamRank', team.standing.rank, team.teams.length)}</Text>}
          </View>
          <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }]}>{t('liveTeamStandings')}</Text>
          {team.teams.map(tm => (
            <TeamRow key={tm.index} team={tm} lang={lang} me={tm.index === team.standing?.index} />
          ))}
          <Text style={[styles.sub, { color: colors.mutedForeground }]}>{t('liveTeamAvgNote')}</Text>
          <Button label={t('livePlayAgain')} size="lg" onPress={() => void playAgain()} />
          <Text style={[styles.sub, { color: colors.mutedForeground, textAlign: 'center' }]}>{game.title}</Text>
        </ScrollView>
      </View>
    );
  }
```

placed immediately before the existing `// ── the end ──` comment's `const ranks = ...` line, and in the existing individual end screen change `game.me.rank` uses to `game.me.rank ?? 0` and `game.me.score` to `game.me.score ?? 0` (three places: the medal chain, `liveRank`, `liveTotalScore`).

- [ ] **Step 2: Typecheck and run the suite**

Run: `pnpm run typecheck 2>&1 | tail -n 15` then `cd artifacts/mobile && pnpm test 2>&1 | tail -n 15`
Expected: typecheck exit 0; suite passes.

- [ ] **Step 3: Commit**

```bash
git add "artifacts/mobile/app/live/[code].tsx"
git diff --cached --stat
git commit -m "feat(live): team mode on the player's screen

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

---

### Task 9: Copy, «ما الجديد», the log, and the checks

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`
- Modify: the `howLiveGameStart` and `howLiveGameResults` lines in `ar.ts` and `en.ts`
- Modify: `docs/status-log.md`

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: The «ما الجديد» entry**

In `whatsNew.ts`, add above the `class-goal` entry (newest first):

```ts
  {
    id: 'live-team-mode',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-17',
    roles: ['teacher'],
    titleKey: 'whatsNewLiveTeamsTitle',
    bodyKey: 'whatsNewLiveTeamsBody',
    // No `route`: a live game starts from a deck's presenter, there is no screen to jump to.
  },
```

In `ar.ts` add (next to the other `whatsNew…` keys):

```ts
  whatsNewLiveTeamsTitle: 'اللعب المباشر بفرق',
  whatsNewLiveTeamsBody: 'في اللعبة المباشرة اختر عدد الفرق واضغط «وزّع الفرق»: يوزّع التطبيق الطلبة عشوائيًا، ويفوز الفريق الذي يحصل أعضاؤه على أعلى معدل نقاط. لا يظهر ترتيب فردي للطلبة، فلا يُحرَج أحد.',
```

In `en.ts`:

```ts
  whatsNewLiveTeamsTitle: 'Live games in teams',
  whatsNewLiveTeamsBody: 'In a live game, pick the number of teams and tap "Deal teams": the app deals the students out at random, and the team whose members score the best average wins. There is no ranking of individual students, so nobody is singled out.',
```

- [ ] **Step 2: The chat help**

In `ar.ts`, append to `howLiveGameStart`'s string (before the closing quote): ` وقبل البدء يمكنك توزيع اللاعبين على فرق بزر «وزّع الفرق».`; append to `howLiveGameResults`'s string: ` وإن لعبتم بفرق ظهر «ترتيب الفرق» بدل ترتيب اللاعبين، ويرى كل طالب مركز فريقه.`
In `en.ts`, append to `howLiveGameStart`: ` Before you start you can deal the players into teams with "Deal teams".`; append to `howLiveGameResults`: ` In a team game the "Team standings" show instead of the players' ranking, and each student sees their team's rank.`

Use the Edit tool on each line (the strings contain «» and quotes; do not use sed).

- [ ] **Step 3: The log**

Add to the TOP of `docs/status-log.md`, above the first `##` entry, an entry titled `## Live game: team mode — the class plays as teams, only teams are ranked — 2026-12-17` with these parts, each filled from what actually happened (counts and results copied from the runs in Step 4, never from this plan): **What** (the three decisions, the lobby flow); **Server** (the two columns and the check, migration name, the route, the gate, the placement under the join lock, the view branches and the name-order rule); **App** (looks, screens); **Verified** (the exact suites and counts, the browser run); **Not verified** (a real classroom of 30 devices, a QR scanned by a camera, Android and iOS devices, and any glyph that did not render); **Known limits** (late joiner dilutes the average; the teacher sees no individual scores in team mode; a kick mid-game can leave a team of one; a random deal does not balance ability; a student tab opened before the deploy shows no rank in a team game, and the replay game has no teams).

- [ ] **Step 4: Run what CI runs**

```bash
pnpm run typecheck
cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> pnpm test
LIVE_TEST_RLS=on TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/live.db.test.ts
cd ../mobile && pnpm test
cd ../../lib/curriculum && pnpm test
```

Expected: all pass (the mobile suite prints nothing until it finishes; that is not a hang). `whatsNew.test.ts` and `appHelp` tests are inside the mobile run.

- [ ] **Step 5: A real browser run**

Against a throwaway database with the built API and `pnpm run dev:mobile:web` (see CLAUDE.md «Browser smoke test» and `LOCAL_SETUP.md`; start the API with `AI_LIVE_MODE=false`): register a throwaway teacher, make a deck game (or create one directly with `POST /live-host/games`), open `/ai-tools/classroom/live-host?id=…`, and with Playwright open six player pages at `/live?code=…`. Check, writing down what you saw:

1. Lobby: under four players the teams card says it needs four; with six, the stepper reaches 3; «وزّع الفرق» colours the chips and groups them; «أعد التوزيع» changes the groups; «بلا فرق» clears them; «ابدأ» is disabled with the message when a kick leaves a team of one.
2. Every team glyph (♥ ♣ ♠ ☾ ☀ ☂) renders as a symbol, not an empty box, in Chromium on the host and the player page. If one does not, replace it in `LIVE_TEAM_SHAPES` with another glyph that is not an option shape, and re-run `liveTeams.test.ts`.
3. A player's waiting screen turns the team's colour and says «أنت في الفريق …»; a late join lands in the smallest team.
4. A full game: reveal shows team standings on the host and on a player's phone-width page, with the player's own team ringed; no player screen or host screen shows any individual score or rank; the end shows a team podium and, on the host, the debrief card with its replay button.
5. A game with no teams behaves as before (individual podium, top five).
6. Arabic RTL and English at 390 px and 1280 px, light and dark; no digit scrambling.

Record in the log what was seen, and anything not seen.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md
git diff --cached --stat
git commit -m "docs+feat: «ما الجديد», chat help and the log for live team mode

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv"
```

Then push the branch and open a **draft** PR (the spec is already on it); do not mark it ready or merge it without being asked.
