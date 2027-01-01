/**
 * What this guards: a live game from both sides, over HTTP, against real rows.
 *
 * The ways it goes wrong are (1) a player seeing the answer key before the
 * reveal, (2) a score a device could influence, (3) a stranger or another
 * teacher reaching a game, (4) a removed player still playing, and (5) two
 * students sharing a name. Time-dependent cases move `question_started_at`
 * with SQL rather than sleeping, so the server clock still does the scoring.
 *
 * One database and one server for the file; the cases are a single game played
 * start to finish, in order, because each step is the state the next needs.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { accessToken } from "../../test-support/tokens.ts";

const Q = (n: number, correctIndex = 1) => ({
  content: `سؤال ${n}`,
  options: ["أ", "ب", "ج"],
  correctIndex,
});
const GAME = { title: "لعبة الاختبار", lang: "ar", seconds: 20, questions: [Q(1), Q(2), Q(3)] };

describeDb("live games over HTTP, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let teacher: string;
  let otherTeacher: string;
  let studentUser: string;
  let parentUser: string;
  let gameId: string;
  let code: string;
  const tok: Record<string, string> = {};
  const pid: Record<string, string> = {};

  async function call(
    method: string,
    path: string,
    opts: { userId?: string; bearer?: string; live?: string; body?: unknown } = {},
  ) {
    const headers: Record<string, string> = {};
    if (opts.userId) headers["Authorization"] = `Bearer ${accessToken(opts.userId)}`;
    if (opts.bearer) headers["Authorization"] = `Bearer ${opts.bearer}`;
    if (opts.live) headers["X-Live-Token"] = opts.live;
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(`${server.base}${path}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    const text = await res.text();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: res.status, text, json: (text ? JSON.parse(text) : null) as any };
  }

  const host = (userId = teacher) => call("GET", `/live-host/games/${gameId}`, { userId });
  const advance = (action: string, userId = teacher) =>
    call("POST", `/live-host/games/${gameId}/advance`, { userId, body: { action } });
  const state = (who: string) => call("GET", `/live/${code}/state`, { live: tok[who] });
  const answer = (who: string, questionIndex: number, choice: number) =>
    call("POST", `/live/${code}/answer`, { live: tok[who], body: { questionIndex, choice } });
  const join = (name: unknown, extra: { bearer?: string } = {}) =>
    call("POST", `/live/${code}/join`, { ...extra, body: { name } });
  const sql = (text: string, params: unknown[] = []) => db.pool.query(text, params);
  const user = async (role: string, first: string) =>
    (
      await sql(`INSERT INTO users (first_name, last_name, role, email) VALUES ($1, 'T', $2, $3) RETURNING id`, [
        first,
        role,
        `${first.toLowerCase()}@example.test`,
      ])
    ).rows[0].id as string;
  const newGame = async (userId = teacher) => {
    const g = await call("POST", "/live-host/games", { userId, body: GAME });
    assert.equal(g.status, 201);
    return { id: g.json.id as string, code: g.json.code as string };
  };
  const seedPlayers = (gameId: string, n: number) =>
    sql(
      `INSERT INTO live_players (game_id, name, name_key, token_hash)
       SELECT $1::uuid, 'p' || i, 'p' || i, 'seed-' || $1::text || '-' || i FROM generate_series(1, $2::int) AS i`,
      [gameId, n],
    );
  const badTokenCount = async () =>
    Number((await sql(`SELECT coalesce(sum(count), 0) AS n FROM rate_limit_buckets WHERE key LIKE 'live-bad-token:%'`)).rows[0].n);
  const backdate = (seconds: number) =>
    sql(`UPDATE live_games SET question_started_at = now() - ($2 || ' seconds')::interval WHERE id = $1`, [gameId, seconds]);

  before(async () => {
    db = await setupTestDb();
    teacher = await user("teacher", "Lina");
    otherTeacher = await user("teacher", "Omar");
    studentUser = await user("student", "Noor");
    parentUser = await user("parent", "Pat");
    // LIVE_TEST_RLS=on reruns the same game with row-level security enforced, to
    // prove the iqraa_app grants on the three live_* tables are enough.
    server = await startServer({ databaseUrl: db.url, env: { RLS_ENFORCE: process.env["LIVE_TEST_RLS"] } });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("creates only for a signed-in teacher, and validates the game", async () => {
    assert.equal((await call("POST", "/live-host/games", { body: GAME })).status, 401);
    assert.equal((await call("POST", "/live-host/games", { userId: studentUser, body: GAME })).status, 403);
    const bad = await call("POST", "/live-host/games", { userId: teacher, body: { ...GAME, questions: [Q(1)] } });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.code, "invalid");

    const ok = await call("POST", "/live-host/games", { userId: teacher, body: GAME });
    assert.equal(ok.status, 201);
    assert.match(ok.json.code, /^[A-HJ-NP-Z2-9]{6}$/);
    gameId = ok.json.id;
    code = ok.json.code;

    const lobby = await host();
    assert.equal(lobby.status, 200);
    assert.equal(lobby.json.state, "lobby");
    assert.equal(lobby.json.currentIndex, -1);
    assert.equal(lobby.json.questionCount, 3);
    assert.equal(lobby.json.current, null);
    assert.deepEqual(lobby.json.answerCounts, []);
    assert.ok(lobby.json.serverNow);
  });

  it("is invisible to another teacher: read, advance and kick all 404", async () => {
    for (const r of [
      await host(otherTeacher),
      await advance("start", otherTeacher),
      await call("POST", `/live-host/games/${gameId}/kick`, { userId: otherTeacher, body: { playerId: gameId } }),
      await call("GET", "/live-host/games/not-a-uuid", { userId: teacher }),
    ]) {
      assert.equal(r.status, 404);
      assert.equal(r.json.code, "game_not_found");
    }
    assert.equal((await host()).json.state, "lobby", "the other teacher moved nothing");
  });

  it("joins players: signed-in student recorded, junk session anonymous, duplicate name refused", async () => {
    const sara = await join("  Sara ");
    assert.equal(sara.status, 201);
    assert.equal(sara.json.name, "Sara");
    tok["sara"] = sara.json.playerToken;
    pid["sara"] = sara.json.playerId;

    const noor = await join("Noor", { bearer: accessToken(studentUser) });
    assert.equal(noor.status, 201);
    tok["noor"] = noor.json.playerToken;
    pid["noor"] = noor.json.playerId;

    // A parent's session, and a junk one, are just anonymous players.
    const pat = await join("Pat", { bearer: accessToken(parentUser) });
    assert.equal(pat.status, 201);
    const junk = await join("Junk", { bearer: "not.a.jwt" });
    assert.equal(junk.status, 201);
    tok["pat"] = pat.json.playerToken;
    pid["pat"] = pat.json.playerId;

    const dup = await join("sara");
    assert.equal(dup.status, 409);
    assert.equal(dup.json.code, "name_taken");
    assert.equal((await join("   ")).status, 400);
    assert.equal((await join("a\u0000b")).status, 400);
    assert.equal((await join("x".repeat(25))).status, 400);

    // The code is forgiving the way /take's is, and unknown codes are 404.
    const typed = await call("POST", `/live/${code.toLowerCase().slice(0, 3)}-${code.slice(3)}/join`, { body: { name: "Typed" } });
    assert.equal(typed.status, 201);
    assert.equal((await call("POST", "/live/ZZZZZZ/join", { body: { name: "Nobody" } })).status, 404);

    const view = await host();
    const bySigned = Object.fromEntries(view.json.players.map((p: { name: string; signedIn: boolean }) => [p.name, p.signedIn]));
    assert.equal(bySigned["Noor"], true);
    assert.equal(bySigned["Sara"], false);
    assert.equal(bySigned["Pat"], false);
    assert.equal(bySigned["Junk"], false);
    // The DB row of the signed-in player carries the user id, the others do not.
    const rows = (await sql(`SELECT name, user_id FROM live_players WHERE game_id = $1`, [gameId])).rows;
    assert.equal(rows.find(r => r.name === "Noor").user_id, studentUser);
    assert.equal(rows.find(r => r.name === "Pat").user_id, null);
  });

  it("a player's state needs their own token", async () => {
    const none = await call("GET", `/live/${code}/state`);
    assert.equal(none.status, 401);
    assert.equal(none.json.code, "token_invalid");
    const wrong = await call("GET", `/live/${code}/state`, { live: "f".repeat(64) });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.json.code, "token_invalid");
    // L1: an unknown code, a live code with a junk token, and a real token used
    // on another game's code are ONE answer, so codes cannot be probed.
    const other = await newGame();
    const unknownCode = await call("GET", `/live/ZZZZZZ/state`, { live: "f".repeat(64) });
    const foreignToken = await call("GET", `/live/${other.code}/state`, { live: tok["sara"] });
    for (const r of [unknownCode, foreignToken]) {
      assert.equal(r.status, 401);
      assert.deepEqual(r.json, wrong.json);
    }
    assert.equal((await call("GET", `/live/ZZZZZZ/state`, { live: tok["sara"] })).status, 401);
    const unknownAnswer = await call("POST", `/live/ZZZZZZ/answer`, { live: "f".repeat(64), body: { questionIndex: 0, choice: 0 } });
    const junkAnswer = await call("POST", `/live/${code}/answer`, { live: "f".repeat(64), body: { questionIndex: 0, choice: 0 } });
    assert.equal(unknownAnswer.status, 401);
    assert.deepEqual(unknownAnswer.json, junkAnswer.json);
    assert.equal(junkAnswer.json.code, "token_invalid");

    const s = await state("sara");
    assert.equal(s.status, 200);
    assert.equal(s.json.state, "lobby");
    assert.equal(s.json.question, null);
    assert.equal(s.json.reveal, null);
    assert.equal(s.json.me.name, "Sara");
    assert.equal(s.json.me.score, 0);
    assert.equal(s.json.questionCount, 3);
    assert.equal(s.json.playerCount, 5, "Sara, Noor, Pat, Junk, Typed");
  });

  it("refuses a transition that is not on the path, then starts", async () => {
    for (const action of ["reveal", "next", "bogus"]) {
      const r = await advance(action);
      assert.equal(r.status, 409, action);
      assert.equal(r.json.code, "bad_transition");
    }
    const started = await advance("start");
    assert.equal(started.status, 200);
    assert.equal(started.json.state, "question");
    assert.equal(started.json.currentIndex, 0);
    assert.ok(started.json.questionStartedAt);
    // The host may see the key while the question is open.
    assert.deepEqual(started.json.current, { content: "سؤال 1", options: ["أ", "ب", "ج"], correctIndex: 1 });
    assert.deepEqual(started.json.answerCounts, [0, 0, 0]);
    assert.equal((await advance("start")).status, 409, "start twice");
  });

  it("hides the key from players while the question is open", async () => {
    const s = await state("sara");
    assert.equal(s.json.state, "question");
    assert.deepEqual(s.json.question, { content: "سؤال 1", options: ["أ", "ب", "ج"] });
    assert.equal(s.json.answered, false);
    assert.equal(s.json.reveal, null);
    assert.ok(!s.text.includes("correctIndex"), "the key must not appear in a question-state response");
    assert.deepEqual(s.json.top, []);
  });

  it("scores by the server clock: fast correct > slow correct > wrong 0", async () => {
    // Stale index, impossible choice, junk body.
    const stale = await answer("sara", 1, 1);
    assert.equal(stale.status, 409);
    assert.equal(stale.json.code, "too_late");
    assert.equal((await answer("sara", 0, 9)).status, 400);
    assert.equal((await call("POST", `/live/${code}/answer`, { live: tok["sara"], body: { questionIndex: "0", choice: 1 } })).status, 400);

    const fast = await answer("sara", 0, 1);
    assert.equal(fast.status, 200);
    assert.deepEqual(fast.json, { accepted: true }, "no correctness before the reveal");

    const again = await answer("sara", 0, 2);
    assert.equal(again.status, 409);
    assert.equal(again.json.code, "already_answered");

    await backdate(10);
    assert.equal((await answer("noor", 0, 1)).status, 200);
    assert.equal((await answer("pat", 0, 0)).status, 200);

    const view = await host();
    assert.deepEqual(view.json.answerCounts, [1, 2, 0]);
    assert.equal(view.json.answeredCount, 3);
    const answered = view.json.players.filter((p: { answeredCurrent: boolean }) => p.answeredCurrent).map((p: { name: string }) => p.name).sort();
    assert.deepEqual(answered, ["Noor", "Pat", "Sara"]);

    const mine = await state("sara");
    assert.equal(mine.json.answered, true);
    assert.ok(!mine.text.includes("correctIndex"));
    assert.ok(!mine.text.includes("myPoints"));
  });

  it("reveals the key, each player's result and the top list", async () => {
    assert.equal((await advance("reveal")).json.state, "reveal");
    const sara = (await state("sara")).json;
    const noor = (await state("noor")).json;
    const pat = (await state("pat")).json;

    assert.equal(sara.state, "reveal");
    assert.equal(sara.reveal.correctIndex, 1);
    assert.equal(sara.reveal.myChoice, 1);
    assert.equal(sara.reveal.myCorrect, true);
    assert.ok(sara.reveal.myPoints > 900, `fast answer ${sara.reveal.myPoints}`);
    assert.ok(noor.reveal.myPoints > 700 && noor.reveal.myPoints < 800, `slow answer ${noor.reveal.myPoints}`);
    assert.ok(sara.reveal.myPoints > noor.reveal.myPoints);
    assert.equal(pat.reveal.myCorrect, false);
    assert.equal(pat.reveal.myPoints, 0);
    assert.equal(pat.reveal.myChoice, 0);
    assert.equal(sara.me.score, sara.reveal.myPoints);
    assert.equal(sara.me.rank, 1);
    assert.equal(noor.me.rank, 2);
    // Pat, Junk and Typed all have 0: they tie behind the two scorers.
    assert.equal(pat.me.rank, 3);
    assert.deepEqual(sara.top.slice(0, 2).map((t: { name: string }) => t.name), ["Sara", "Noor"]);
    assert.ok(sara.top.length <= 5);
    // Only names and scores in the leaderboard, never another player's choice.
    for (const t of sara.top) assert.deepEqual(Object.keys(t).sort(), ["name", "score"]);

    // A reveal does not accept late answers either.
    assert.equal((await answer("sara", 0, 1)).status, 409);
  });

  it("removes a kicked player at once", async () => {
    assert.equal((await call("POST", `/live-host/games/${gameId}/kick`, { userId: teacher, body: { playerId: pid["pat"] } })).status, 204);
    const gone = await state("pat");
    assert.equal(gone.status, 401);
    assert.equal(gone.json.code, "kicked");
    assert.equal((await answer("pat", 0, 1)).status, 401);
    assert.equal((await call("POST", `/live-host/games/${gameId}/kick`, { userId: teacher, body: { playerId: pid["pat"] } })).status, 404);
    const names = (await host()).json.players.map((p: { name: string }) => p.name);
    assert.ok(!names.includes("Pat"));
    assert.equal((await state("sara")).json.playerCount, 4, "a kicked player is not counted");
  });

  it("lets a late joiner in during a reveal, and plays them from the next question", async () => {
    const late = await join("Late");
    assert.equal(late.status, 201);
    tok["late"] = late.json.playerToken;
    const lateState = (await state("late")).json;
    assert.equal(lateState.state, "reveal");
    assert.equal(lateState.me.score, 0);

    const next = await advance("next");
    assert.equal(next.json.state, "question");
    assert.equal(next.json.currentIndex, 1);
    assert.deepEqual(next.json.answerCounts, [0, 0, 0], "counts restart for the new question");

    // The old index is closed even though the game is open.
    const old = await answer("sara", 0, 1);
    assert.equal(old.status, 409);
    assert.equal(old.json.code, "too_late");

    assert.equal((await answer("late", 1, 1)).status, 200);
    // Past duration + 2 s grace: too late by the clock, not by the index.
    await backdate(30);
    const slow = await answer("sara", 1, 1);
    assert.equal(slow.status, 409);
    assert.equal(slow.json.code, "too_late");
  });

  it("plays out to the end, with the final top and ranks, and then refuses everything", async () => {
    assert.equal((await advance("reveal")).json.state, "reveal");
    assert.equal((await advance("next")).json.currentIndex, 2);
    assert.equal((await answer("noor", 2, 1)).status, 200);
    assert.equal((await advance("reveal")).json.state, "reveal");
    const done = await advance("next");
    assert.equal(done.json.state, "ended", "next after the last question ends the game");
    assert.equal(done.json.current, null);

    const ended = await host();
    assert.equal(ended.json.state, "ended");
    const row = (await sql(`SELECT state, ended_at FROM live_games WHERE id = $1`, [gameId])).rows[0];
    assert.equal(row.state, "ended");
    assert.ok(row.ended_at);

    const sara = (await state("sara")).json;
    const noor = (await state("noor")).json;
    assert.equal(sara.state, "ended");
    assert.equal(sara.question, null);
    assert.equal(sara.reveal, null);
    assert.ok(sara.top.length >= 1 && sara.top.length <= 5);
    // Noor answered q0 slowly and q2 correctly; Sara q0 fast only; Late q1 only.
    assert.ok(noor.me.score > sara.me.score);
    assert.equal(noor.me.rank, 1);
    assert.equal(sara.top[0].name, "Noor");
    assert.equal(sara.top[0].score, noor.me.score);
    const lateScore = (await state("late")).json.me.score as number;
    assert.equal(sara.me.rank, 2 + (lateScore > sara.me.score ? 1 : 0));

    assert.equal((await join("TooLate")).status, 404, "no joining an ended game");
    assert.equal((await answer("sara", 2, 1)).status, 409);
    const again = await advance("start");
    assert.equal(again.status, 409);
    assert.equal(again.json.code, "bad_transition");
    assert.equal((await advance("end")).status, 200, "ending twice is harmless");
  });

  describe("after the game: the debrief and the replay", () => {
    // A five-question game seeded straight into the tables, so every number below is a fixed fact. Its own teacher
    // keeps the shared one's hourly create budget out of it. Questions all have key index 1.
    const FIVE = { title: "لعبة المراجعة", lang: "ar", seconds: 20, questions: [1, 2, 3, 4, 5].map(n => Q(n)) };
    let rana: string;
    let id: string;
    let code5: string;
    const NAMES = ["Ziyad", "Hana", "Sami", "Dalia"];
    const KICKED = ["Kareem", "Layla", "Majed"];
    const ids: string[] = [];

    const addPlayer = async (gid: string, name: string, kicked = false) =>
      (
        await sql(
          `INSERT INTO live_players (game_id, name, name_key, token_hash, kicked_at) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [gid, name, name.toLowerCase(), `seed-${gid}-${name}`, kicked ? new Date() : null],
        )
      ).rows[0].id as string;
    const addAnswer = (gid: string, playerId: string, q: number, choice: number) =>
      sql(
        `INSERT INTO live_answers (game_id, player_id, question_index, choice, correct, points) VALUES ($1, $2, $3, $4, $5, 0)`,
        [gid, playerId, q, choice, choice === 1],
      );
    const asRana = (method: string, path: string, body?: unknown) => call(method, path, { userId: rana, body });
    const replay = (gid: string, userId?: string) => call("POST", `/live-host/games/${gid}/replay`, { userId });

    before(async () => {
      rana = await user("teacher", "Rana");
      const g = await asRana("POST", "/live-host/games", FIVE);
      assert.equal(g.status, 201);
      id = g.json.id;
      code5 = g.json.code;
      for (const n of NAMES) ids.push(await addPlayer(id, n));
      const kicked = [];
      for (const n of KICKED) kicked.push(await addPlayer(id, n, true));
      // Per question, the four players' choices (key is 1).
      const plan: number[][] = [
        [1, 1, 1, 1], // q0 100%  — but the kicked three chose 0: counted, it would be 4/7 and a gap
        [1, 0, 0, 2], // q1  25%  gap, most-chosen wrong option 0
        [1, 1, 1, 1], // q2 100%
        [0, 0, 0, 0], // q3   0%  gap
        [1, 1, 1, 0], // q4  75%
      ];
      for (let q = 0; q < plan.length; q++) {
        for (let p = 0; p < 4; p++) await addAnswer(id, ids[p]!, q, plan[q]![p]!);
      }
      for (const k of kicked) await addAnswer(id, k, 0, 0);
    });

    it("has no debrief while the game is still going", async () => {
      const lobby = await asRana("GET", `/live-host/games/${id}`);
      assert.equal(lobby.status, 200);
      assert.equal(lobby.json.debrief, null);
    });

    it("refuses a replay until the game is over", async () => {
      const early = await replay(id, rana);
      assert.equal(early.status, 409);
      assert.equal(early.json.code, "game_not_over");
    });

    it("gives the host a debrief once it ends, from stored answers, without the kicked players", async () => {
      const ended = await asRana("POST", `/live-host/games/${id}/advance`, { action: "end" });
      assert.equal(ended.status, 200);
      for (const view of [ended, await asRana("GET", `/live-host/games/${id}`)]) {
        const d = view.json.debrief;
        assert.deepEqual(d.hardest.map((h: { index: number }) => h.index), [3, 1], "worst first; q0 is not a gap once kicked players are left out");
        assert.equal(d.judged, 5);
        assert.equal(d.canReplay, true);
        assert.equal(d.hardest[0].answered, 4);
        assert.equal(d.hardest[0].correct, 0);
        assert.deepEqual(d.hardest[1].counts, [2, 1, 1]);
        assert.equal(d.hardest[1].topWrong, 0);
        // Counts only: no player's name or id anywhere in it.
        const text = JSON.stringify(d);
        for (const who of [...NAMES, ...KICKED, ...ids]) assert.ok(!text.includes(who), `the debrief names ${who}`);
      }
    });

    it("replays the missed questions as a new game for the same teacher, in the game's order", async () => {
      const r = await replay(id, rana);
      assert.equal(r.status, 201);
      assert.match(r.json.code, /^[A-HJ-NP-Z2-9]{6}$/);
      assert.notEqual(r.json.id, id);
      assert.notEqual(r.json.code, code5);

      const row = (await sql(`SELECT title, lang, seconds, state, host_id, questions FROM live_games WHERE id = $1`, [r.json.id])).rows[0];
      assert.equal(row.title, "مراجعة: لعبة المراجعة");
      assert.equal(row.lang, "ar");
      assert.equal(row.seconds, 20);
      assert.equal(row.state, "lobby");
      assert.equal(row.host_id, rana);
      // Gaps q1 and q3, topped up with the next hardest judged question (q4, 75%) to reach three; original order.
      assert.deepEqual(row.questions.map((q: { content: string }) => q.content), ["سؤال 2", "سؤال 4", "سؤال 5"]);
      for (const q of row.questions) assert.deepEqual(Object.keys(q).sort(), ["content", "correctIndex", "options"]);
      // Nobody carries over: students join the new code afresh.
      assert.equal((await sql(`SELECT count(*)::int AS n FROM live_players WHERE game_id = $1`, [r.json.id])).rows[0].n, 0);

      const lobby = await asRana("GET", `/live-host/games/${r.json.id}`);
      assert.equal(lobby.status, 200);
      assert.equal(lobby.json.state, "lobby");
      assert.equal(lobby.json.questionCount, 3);
      // A second replay is a second game, not an error.
      const again = await replay(id, rana);
      assert.equal(again.status, 201);
      assert.notEqual(again.json.id, r.json.id);
    });

    it("makes a replay that plays in teams like any other game: deal, start, and a kick that would strand a child", async () => {
      const r = await replay(id, rana);
      assert.equal(r.status, 201);
      const rid = r.json.id as string;
      // It starts with teams off, whatever the finished game did.
      assert.equal((await sql(`SELECT team_count FROM live_games WHERE id = $1`, [rid])).rows[0].team_count, null);
      assert.equal((await asRana("GET", `/live-host/games/${rid}`)).json.teamCount, undefined);

      // The children rejoin the new code; the host deals them two teams of two and starts.
      const joined: string[] = [];
      for (const name of ["Ali", "Bana", "Cairo", "Dina"]) {
        const j = await call("POST", `/live/${r.json.code}/join`, { body: { name } });
        assert.equal(j.status, 201, `${name} joins the replay`);
        joined.push(j.json.playerId as string);
      }
      const dealt = await asRana("POST", `/live-host/games/${rid}/teams`, { count: 2 });
      assert.equal(dealt.status, 200);
      assert.equal(dealt.json.teamCount, 2);
      assert.equal((await asRana("POST", `/live-host/games/${rid}/advance`, { action: "start" })).status, 200, "the replay starts with every team at two");

      // A running replay obeys the same rule as any team game: a kick never leaves a child alone in a team.
      const kick = await asRana("POST", `/live-host/games/${rid}/kick`, { playerId: joined[0] });
      assert.equal(kick.status, 204);
      const view = (await asRana("GET", `/live-host/games/${rid}`)).json;
      assert.equal(view.state, "question");
      assert.equal(view.teams.length, 1, "the emptied team leaves the race");
      assert.equal(view.teams[0].size, 3, "the stranded child joined the other team");
    });

    it("is for the hosting teacher only", async () => {
      assert.equal((await replay(id)).status, 401);
      assert.equal((await replay(id, studentUser)).status, 403);
      assert.equal((await replay(id, parentUser)).status, 403);
      assert.equal((await replay(id, teacher)).status, 404, "another teacher cannot see the game, so cannot replay it");
      assert.equal((await replay("not-a-uuid", rana)).status, 404);
    });

    it("makes no replay when too few questions were judged, and says so", async () => {
      const g = await asRana("POST", "/live-host/games", FIVE);
      const gid = g.json.id as string;
      const ps = [];
      for (const n of NAMES) ps.push(await addPlayer(gid, n));
      // Only two questions got enough answers; both are gaps. A game needs three.
      for (const q of [0, 1]) for (const p of ps) await addAnswer(gid, p, q, 0);
      const ended = await asRana("POST", `/live-host/games/${gid}/advance`, { action: "end" });
      assert.equal(ended.json.debrief.canReplay, false);
      assert.equal(ended.json.debrief.judged, 2);
      const r = await replay(gid, rana);
      assert.equal(r.status, 409);
      assert.equal(r.json.code, "nothing_to_replay");
    });
  });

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
      // (`deal(g.id, 2, undefined)` would fall back to the default teacher, so the anonymous call is spelled out.)
      assert.equal((await call("POST", `/live-host/games/${g.id}/teams`, { body: { count: 2 } })).status, 401);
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

    it("leaves kicked players out of the deal, and clears the team a kicked child held", async () => {
      const g = await newTeamGame();
      await seedNamed(g.id, "a", 6);
      assert.equal((await deal(g.id, 2)).status, 200);
      assert.deepEqual(sizesOf(await teamsOf(g.id), 2), [3, 3]);
      // Two children are kicked AFTER they were dealt, so each still holds a team_index.
      await sql(`UPDATE live_players SET kicked_at = now() WHERE game_id = $1 AND name IN ('a5', 'a6')`, [g.id]);
      const held = (await sql(`SELECT team_index FROM live_players WHERE game_id = $1 AND kicked_at IS NOT NULL`, [g.id])).rows;
      assert.ok(held.every(k => k.team_index !== null), "precondition: the kicked rows still hold a team");
      const r = await deal(g.id, 2);
      assert.equal(r.status, 200);
      assert.deepEqual(sizesOf(await teamsOf(g.id), 2), [2, 2]);
      const kicked = (await sql(`SELECT team_index FROM live_players WHERE game_id = $1 AND kicked_at IS NOT NULL`, [g.id])).rows;
      assert.equal(kicked.length, 2);
      assert.ok(kicked.every(k => k.team_index === null), "a kicked child is not dealt, and keeps no stale team");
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

    describe("a kick that would leave a child alone in a team", () => {
      const membersOf = async (gid: string) =>
        (await sql(`SELECT id, name, team_index FROM live_players WHERE game_id = $1 AND kicked_at IS NULL ORDER BY name`, [gid]))
          .rows as { id: string; name: string; team_index: number | null }[];
      const kick = (gid: string, playerId: string) => asTala("POST", `/live-host/games/${gid}/kick`, { playerId });
      const start = async (gid: string) => {
        const r = await asTala("POST", `/live-host/games/${gid}/advance`, { action: "start" });
        assert.equal(r.status, 200, "the game starts");
      };

      it("moves the child into the smallest other team once the game is running", async () => {
        const g = await newTeamGame();
        await seedNamed(g.id, "a", 7);
        assert.equal((await deal(g.id, 3)).status, 200); // sizes [3, 2, 2]
        await start(g.id);
        const before = await membersOf(g.id);
        assert.deepEqual(sizesOf(before, 3), [3, 2, 2]);

        // Team 1 has two children; kicking one leaves the other alone.
        const kicked = before.find(r => r.team_index === 1)!;
        const stranded = before.find(r => r.team_index === 1 && r.id !== kicked.id)!;
        assert.equal((await kick(g.id, kicked.id)).status, 204);

        const after = await membersOf(g.id);
        assert.deepEqual(sizesOf(after, 3), [3, 0, 3], "the stranded child joined team 2, the smaller of the other two");
        assert.equal(after.find(r => r.id === stranded.id)!.team_index, 2);
        // Everyone else stays where they were.
        for (const r of after.filter(x => x.id !== stranded.id)) {
          assert.equal(r.team_index, before.find(b => b.id === r.id)!.team_index, `${r.name} did not move`);
        }
        const view = await hostGame(g.id);
        assert.deepEqual(view.json.teams.map((t: { index: number }) => t.index).sort(), [0, 2], "the emptied team leaves the race");
      });

      it("leaves a kick that keeps every team at two or more alone", async () => {
        const g = await newTeamGame();
        await seedNamed(g.id, "a", 7);
        assert.equal((await deal(g.id, 3)).status, 200);
        await start(g.id);
        const before = await membersOf(g.id);
        const kicked = before.find(r => r.team_index === 0)!; // team 0 has three
        assert.equal((await kick(g.id, kicked.id)).status, 204);
        const after = await membersOf(g.id);
        assert.deepEqual(sizesOf(after, 3), [2, 2, 2]);
        for (const r of after) assert.equal(r.team_index, before.find(b => b.id === r.id)!.team_index);
      });

      it("does nothing in the lobby: the start gate and a re-deal handle it", async () => {
        const g = await newTeamGame();
        await seedNamed(g.id, "a", 4);
        assert.equal((await deal(g.id, 2)).status, 200); // [2, 2]
        const before = await membersOf(g.id);
        const kicked = before[0]!;
        assert.equal((await kick(g.id, kicked.id)).status, 204);
        const after = await membersOf(g.id);
        assert.equal(sizesOf(after, 2).filter(n => n === 1).length, 1, "one team is left with a single child");
        for (const r of after) assert.equal(r.team_index, before.find(b => b.id === r.id)!.team_index, "nobody moved");
        const blocked = await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "start" });
        assert.equal(blocked.json.code, "teams_not_ready");
      });

      it("leaves a finished game's standings alone", async () => {
        const g = await newTeamGame();
        await seedNamed(g.id, "a", 6);
        assert.equal((await deal(g.id, 3)).status, 200); // [2, 2, 2]
        await start(g.id);
        assert.equal((await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "end" })).status, 200);
        const before = await membersOf(g.id);
        assert.equal((await kick(g.id, before.find(r => r.team_index === 1)!.id)).status, 204);
        const after = await membersOf(g.id);
        assert.deepEqual(sizesOf(after, 3), [2, 1, 2], "the final teams are as they were played");
      });

      it("does not touch a game without teams", async () => {
        const g = await newTeamGame();
        await seedNamed(g.id, "a", 3);
        await start(g.id);
        const [first] = await membersOf(g.id);
        assert.equal((await kick(g.id, first!.id)).status, 204);
        assert.ok((await membersOf(g.id)).every(r => r.team_index === null));
      });

      it("still answers 404 for a child already removed, and for one from another game", async () => {
        const g = await newTeamGame();
        await seedNamed(g.id, "a", 6);
        assert.equal((await deal(g.id, 2)).status, 200);
        await start(g.id);
        const [first] = await membersOf(g.id);
        assert.equal((await kick(g.id, first!.id)).status, 204);
        assert.equal((await kick(g.id, first!.id)).status, 404, "kicked twice");
        const other = await newTeamGame();
        await seedNamed(other.id, "z", 2);
        const [foreign] = await membersOf(other.id);
        assert.equal((await kick(g.id, foreign!.id)).status, 404, "a child of another game");
      });

      it("puts a child who joins afterwards in a live team, never alone in the emptied one", async () => {
        const g = await newTeamGame();
        await seedNamed(g.id, "a", 6);
        assert.equal((await deal(g.id, 3)).status, 200); // [2, 2, 2]
        await start(g.id);
        const before = await membersOf(g.id);
        assert.equal((await kick(g.id, before.find(r => r.team_index === 1)!.id)).status, 204);
        // The stranded child went to team 0 (a tie between 0 and 2 goes to the lowest): sizes [3, 0, 2].
        assert.deepEqual(sizesOf(await membersOf(g.id), 3), [3, 0, 2]);
        await joinTeam(g.code, "Latecomer");
        const rows = await membersOf(g.id);
        assert.equal(rows.find(r => r.name === "Latecomer")!.team_index, 2, "the smallest team that has members");
        assert.deepEqual(sizesOf(rows, 3), [3, 0, 3]);
      });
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
      const names = ["Ann", "Ben", "Cy", "Di"];
      const players = await Promise.all(names.map(n => joinTeam(g.code, n)));
      assert.equal((await deal(g.id, 2)).status, 200);
      const rows = await teamsOf(g.id);
      const teamOf = (name: string) => rows.find(r => r.name === name)!.team_index as number;
      const byTeam = (t: number) => names.filter(n => teamOf(n) === t);
      assert.equal(byTeam(0).length, 2);
      assert.equal(byTeam(1).length, 2);
      const idOf = (name: string) => players[names.indexOf(name)]!.id;
      const stateOf = (name: string) =>
        call("GET", `/live/${g.code}/state`, { live: players[names.indexOf(name)]!.token });

      const lobbyState = await stateOf("Ann");
      assert.equal(lobbyState.json.team.index, teamOf("Ann"), "a player is told their team in the lobby");

      assert.equal((await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "start" })).status, 200);
      assert.equal((await asTala("POST", `/live-host/games/${g.id}/advance`, { action: "reveal" })).status, 200);
      // Team 0: (900 + 700) / 2 = 800; team 1: (600 + 0) / 2 = 300. Seed the points straight in.
      const [a0, a1] = byTeam(0) as [string, string];
      const [b0] = byTeam(1) as [string, string];
      for (const [name, points] of [[a0, 900], [a1, 700], [b0, 600]] as const) {
        await sql(
          `INSERT INTO live_answers (game_id, player_id, question_index, choice, correct, points) VALUES ($1, $2, 0, 1, true, $3)`,
          [g.id, idOf(name), points],
        );
      }

      const expectedTeams = [
        { index: 0, score: 800, rank: 1, size: 2 },
        { index: 1, score: 300, rank: 2, size: 2 },
      ];
      for (const name of ["Ann", "Cy"]) {
        const v = (await stateOf(name)).json;
        assert.deepEqual(v.teams, expectedTeams);
        assert.deepEqual(v.me, { name }, "no personal score or rank");
        assert.deepEqual(v.top, []);
        assert.equal(v.team.index, teamOf(name));
        assert.ok(!JSON.stringify(v).includes('"score":900'), "another child's points are not in the view");
      }
      const hostView = (await hostGame(g.id)).json;
      assert.deepEqual(hostView.teams, expectedTeams);
      assert.ok(hostView.players.every((p: { score?: number }) => !("score" in p)));
      const hostNames = hostView.players.map((p: { name: string }) => p.name);
      assert.deepEqual(hostNames, [...hostNames].sort(), "host list is in name order");

      // A kick takes the child out of the average at once. It would leave the other child of team 0 alone,
      // and a team of one would show that child's own 900 as the team's score, so they join team 1 instead:
      // team 1 becomes (600 + 0 + 900) / 3 = 500 and team 0 leaves the race.
      const kick = await asTala("POST", `/live-host/games/${g.id}/kick`, { playerId: idOf(a1) });
      assert.equal(kick.status, 204);
      const afterKick = (await hostGame(g.id)).json;
      assert.deepEqual(afterKick.teams, [{ index: 1, score: 500, rank: 1, size: 3 }]);
    });
  });

  it("treats a game older than six hours as gone for players and ended for the host", async () => {
    const g = await call("POST", "/live-host/games", { userId: teacher, body: GAME });
    const oldCode = g.json.code as string;
    const j = await call("POST", `/live/${oldCode}/join`, { body: { name: "Early" } });
    assert.equal(j.status, 201);
    await sql(`UPDATE live_games SET created_at = now() - interval '7 hours' WHERE id = $1`, [g.json.id]);

    const s = await call("GET", `/live/${oldCode}/state`, { live: j.json.playerToken });
    assert.equal(s.status, 404);
    assert.equal(s.json.code, "game_not_found");
    assert.equal((await call("POST", `/live/${oldCode}/join`, { body: { name: "Later" } })).status, 404);
    const h = await call("GET", `/live-host/games/${g.json.id}`, { userId: teacher });
    assert.equal(h.status, 200);
    assert.equal(h.json.state, "ended");
  });

  it("caps a game at 100 players; a kicked player frees a seat", async () => {
    const g = await newGame();
    await seedPlayers(g.id, 100);
    const full = await call("POST", `/live/${g.code}/join`, { body: { name: "Extra" } });
    assert.equal(full.status, 409);
    assert.equal(full.json.code, "game_full");

    await sql(`UPDATE live_players SET kicked_at = now() WHERE game_id = $1 AND name = 'p1'`, [g.id]);
    assert.equal((await call("POST", `/live/${g.code}/join`, { body: { name: "Extra" } })).status, 201);
    assert.equal((await call("POST", `/live/${g.code}/join`, { body: { name: "Extra2" } })).json.code, "game_full");
  });

  it("cannot be raced past the cap by simultaneous joins", async () => {
    const g = await newGame();
    await seedPlayers(g.id, 98);
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => call("POST", `/live/${g.code}/join`, { body: { name: `Racer${i}` } })),
    );
    assert.equal(results.filter(r => r.status === 201).length, 2);
    assert.equal(results.filter(r => r.json?.code === "game_full").length, 6);
    const n = (await sql(`SELECT count(*)::int AS n FROM live_players WHERE game_id = $1 AND kicked_at IS NULL`, [g.id])).rows[0].n;
    assert.equal(n, 100);
  });

  it("puts no per-IP bucket on valid polls from one address", async () => {
    // Every request here comes from 127.0.0.1, like a classroom behind one NAT.
    const before = await badTokenCount();
    for (let i = 0; i < 30; i++) assert.equal((await state("sara")).status, 200);
    assert.equal((await answer("sara", 2, 1)).status, 409); // a rejected answer, but a valid token
    assert.equal(await badTokenCount(), before, "valid tokens never charge the bad-token bucket");
    const ipBuckets = (await sql(`SELECT key FROM rate_limit_buckets WHERE key LIKE 'live-ip:%'`)).rows;
    assert.deepEqual(ipBuckets, [], "no per-IP bucket exists for /state or /answer");
    const perToken = (await sql(`SELECT key FROM rate_limit_buckets WHERE key LIKE 'live-state:%'`)).rows;
    assert.ok(perToken.length >= 1, "valid polls are limited per token");
  });

  it("charges the per-IP bucket for a rejected token", async () => {
    const before = await badTokenCount();
    assert.equal((await call("GET", `/live/${code}/state`, { live: "e".repeat(64) })).status, 401);
    assert.equal(await badTokenCount(), before + 1);
  });

  it("deletes games older than seven days (and their players) when a game is created", async () => {
    const old = (
      await sql(
        `INSERT INTO live_games (code, host_id, title, lang, questions, created_at)
         VALUES ('OLDGAM', $1, 'old', 'ar', '[]'::jsonb, now() - interval '8 days') RETURNING id`,
        [teacher],
      )
    ).rows[0].id as string;
    const recent = (
      await sql(
        `INSERT INTO live_games (code, host_id, title, lang, questions, created_at)
         VALUES ('NEWGAM', $1, 'recent', 'ar', '[]'::jsonb, now() - interval '6 days') RETURNING id`,
        [teacher],
      )
    ).rows[0].id as string;
    await seedPlayers(old, 3);
    await seedPlayers(recent, 2);
    await newGame();
    const left = (await sql(`SELECT id FROM live_games WHERE id = ANY($1::uuid[])`, [[old, recent]])).rows.map(r => r.id);
    assert.deepEqual(left, [recent]);
    assert.equal((await sql(`SELECT count(*)::int AS n FROM live_players WHERE game_id = $1`, [old])).rows[0].n, 0);
    assert.equal((await sql(`SELECT count(*)::int AS n FROM live_players WHERE game_id = $1`, [recent])).rows[0].n, 2);
  });

  it("limits a teacher to 30 new games an hour", async () => {
    const results = [];
    for (let i = 0; i < 32; i++) results.push((await call("POST", "/live-host/games", { userId: otherTeacher, body: GAME })).status);
    assert.equal(results.filter(s => s === 201).length, 30);
    assert.deepEqual(results.slice(30), [429, 429]);
    // Per teacher: the first teacher is unaffected.
    assert.equal((await call("POST", "/live-host/games", { userId: teacher, body: GAME })).status, 201);
  });

  it("slows a prober at 300 rejected tokens a minute, and never a valid player", async () => {
    let limited = 0;
    for (let i = 0; i < 310; i++) {
      const r = await call("GET", `/live/${code}/state`, { live: `${i}`.padStart(64, "0") });
      if (r.status === 429) {
        limited++;
        assert.equal(r.json.code, "rate_limited");
      } else assert.equal(r.status, 401);
    }
    assert.ok(limited >= 1, "the prober was limited");
    assert.equal((await state("sara")).status, 200, "a valid player on the same address is untouched");
  });
});
