/**
 * What these guard: a router mounted without a path prefix must not install
 * middleware for the whole API.
 *
 * `roster.ts` and `evaluations.ts` are mounted at the root of /api. Both called
 * a bare `router.use(authMiddleware)`, which in Express matches every path — so
 * every request that reached them was answered 401 before the routers mounted
 * after them (chat, generate, verified-math) were ever consulted. Those three
 * were guarded by accident of ordering, not by intent, and reordering the
 * mounts would have silently made two OpenAI-backed routes public.
 *
 * This runs against the built bundle rather than the source: the API's import
 * graph uses extensionless specifiers that only esbuild resolves, so importing
 * app.ts directly under node --test fails. Booting dist is also what actually
 * ships, which is the thing worth asserting about.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(here, "../../..");
const entry = path.join(serverRoot, "dist", "index.mjs");

// The bundle is a build artifact; skip rather than fail when it is absent, so a
// bare `pnpm test` on a clean checkout stays green. CI runs build before test.
const built = existsSync(entry);

const MOUNT_ORDER_CRON_KEY = "mount-order-cron-key";

describe("API mount order", { skip: built ? false : "run `pnpm build` first" }, () => {
  let child: ChildProcess;
  let base: string;

  before(async () => {
    const port = 8100 + Math.floor(Math.random() * 400);
    base = `http://127.0.0.1:${port}/api`;
    child = spawn(process.execPath, [entry], {
      env: {
        ...process.env,
        PORT: String(port),
        // Deliberately unreachable: port 1 is closed, so a route that does
        // query the database fails with a refused connection. Not 5432 on
        // purpose - CI runs a real Postgres there, which would no longer be
        // unreachable.
        DATABASE_URL: "postgres://u:p@127.0.0.1:1/none",
        // Long enough to clear the boot check in index.ts. A short one here
        // is not a test failure but a container that never starts, which
        // presents as every request below timing out.
        SESSION_SECRET: "test-secret-padded-to-clear-the-32-char-boot-check",
        // chat.ts and generate.ts still construct the OpenAI client at module
        // scope, so the bundle needs a key present to boot even though nothing
        // here calls a model. Production passes a placeholder for the same
        // reason (see render.yaml).
        OPENAI_API_KEY: "sk-test-placeholder",
        INTERNAL_CRON_KEY: MOUNT_ORDER_CRON_KEY,
        // The sweep's deploy-only switch (routes/internal.ts): without it the sweep route is a 404 even
        // with the key, so the case below could not tell "mounted" from "switched off".
        HOMEWORK_SUBMISSION_SWEEP: "on",
      },
      stdio: "ignore",
    });

    const deadline = Date.now() + 20_000;
    for (;;) {
      try {
        const res = await fetch(`${base}/healthz`);
        if (res.ok) break;
      } catch {
        /* not listening yet */
      }
      if (Date.now() > deadline) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 150));
    }
  });

  after(() => child?.kill());

  it("serves the Render health check", async () => {
    // /healthz must stay cheap and dependency-free: it is the path Render polls
    // to decide the service is alive, so the verifier probe lives separately.
    const res = await fetch(`${base}/healthz`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string };
    assert.equal(body.status, "ok");
  });

  it("keeps /site/ask public, POST-only and open to the site's own origin, and shadows nothing", async () => {
    // No token and a dead database. The rate-limit store fails open (and logs),
    // so the body check is what answers: a 400 proves the route is mounted and
    // public. A 401 would mean a guard mounted elsewhere is swallowing it.
    const bad = await fetch(`${base}/site/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(bad.status, 400);

    // Only POST is answered; anything else falls through to the 404.
    const get = await fetch(`${base}/site/ask`);
    assert.equal(get.status, 404);

    // A browser on the site sends a preflight before it posts JSON.
    const preflight = await fetch(`${base}/site/ask`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://www.iqrra.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "https://www.iqrra.com");

    // CORS only constrains browsers, but it must not be open to every page.
    const foreign = await fetch(`${base}/site/ask`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://evil.example",
        "Access-Control-Request-Method": "POST",
      },
    });
    assert.equal(foreign.headers.get("access-control-allow-origin"), null);

    // Mounting it made nothing underneath it public.
    const below = await fetch(`${base}/site/ask/extra`, { method: "POST" });
    assert.equal(below.status, 404);
  });

  it("answers a greeting to /site/ask from the fixed answers, with no database, no live mode and no model", async () => {
    // The fixed answers are decided first, so this holds with a dead database,
    // regardless of AI_LIVE_MODE (the harness inherits process.env; a fixed
    // answer is decided before any env read) and with only a placeholder OpenAI
    // key: a model call here could not succeed anyway.
    for (const message of ["مرحبا", "hello"]) {
      const res = await fetch(`${base}/site/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.answered, true);
      assert.equal(body.source, "curated");
      assert.equal(typeof body.content, "string");
      assert.ok((body.content as string).length > 0);
      // The route answers in the language of the question.
      assert.equal(
        /\p{Script=Arabic}/u.test(body.content as string),
        message === "مرحبا",
        `${message}: wrong language in ${JSON.stringify(body.content)}`,
      );
      assert.ok(!("reason" in body), "a fixed answer carries no refusal reason");
    }
  });

  it("keeps published curriculum data public", async () => {
    const res = await fetch(`${base}/curriculum/grades`);
    assert.equal(res.status, 200);
  });

  it("guards the student lesson-explanation routes and the approval route", async () => {
    // No token: refused before any database access (DATABASE_URL is a dead
    // address here), so these prove the guards are mounted, not that a query
    // works. Role refusal (403) is requireRole's own and is exercised by the
    // existing /student routes.
    const read = await fetch(`${base}/student/lesson-explanation/kbl-x`);
    assert.equal(read.status, 401);
    const available = await fetch(`${base}/student/lesson-explanation?lessonIds=kbl-x`);
    assert.equal(available.status, 401);
    const report = await fetch(
      `${base}/student/lesson-explanation/00000000-0000-4000-8000-000000000000/report`,
      { method: "POST" },
    );
    assert.equal(report.status, 401);
    const approve = await fetch(`${base}/moderation/lesson-explanations/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantIds: [] }),
    });
    assert.equal(approve.status, 401);
  });

  it("guards the two exam-scan routes, and they shadow nothing", async () => {
    // Both read photographs of minors' papers and spend model budget, so an
    // unguarded one would be a public vision endpoint. No token: refused before
    // any database or model access (DATABASE_URL is a dead address here).
    const setup = await fetch(`${base}/evaluations/scan-paper`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: [], objectiveIds: [] }),
    });
    assert.equal(setup.status, 401);
    const batch = await fetch(
      `${base}/evaluations/00000000-0000-4000-8000-000000000000/scan-class-paper`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: "data:image/jpeg;base64,AAAA" }),
      },
    );
    assert.equal(batch.status, 401);
    // `scan-paper` is a fixed path next to `/evaluations/:id/...` routes; a path
    // the router does not own must still be answered by the guard, not swallowed.
    const other = await fetch(`${base}/evaluations/scan-paper/extra`, { method: "POST" });
    assert.ok(other.status === 401 || other.status === 404, `got ${other.status}`);
  });

  it("keeps the bank catalog public, and free of what it cannot serve", async () => {
    // Same reasoning as curriculum: titles and provenance, not documents.
    const res = await fetch(`${base}/bank/items?kind=exam`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      items: Array<{ kind: string; usePolicy: string; driveId?: string; status: string }>;
      total: number;
    };
    assert.ok(body.total >= 10, `only ${body.total} exam papers`);
    for (const item of body.items) {
      assert.equal(item.kind, "exam");
      // The policy travels with the item: a caller assembling something a
      // teacher exports must not have to go and look it up.
      assert.ok(["quotable", "reference-only"].includes(item.usePolicy));
      // No handle to a file this API does not serve.
      assert.equal(item.driveId, undefined);
    }
    assert.ok(body.items.some(i => i.usePolicy === "reference-only"));
  });

  it("refuses a kind from the retired vocabulary rather than ignoring it", async () => {
    // `quiz` was the old catalog's word for both exams and question banks.
    // Answering 200 with the whole bank would look like a working query.
    const res = await fetch(`${base}/bank/items?kind=quiz`);
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.equal(body.error, "unknown_kind");
  });

  it("scopes bank items to a unit, and says which tags it used", async () => {
    const res = await fetch(`${base}/bank/items?unitId=kbu-math-s1-nccd-u2`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { total: number; unitTags: string[] };
    assert.deepEqual(body.unitTags, ["s1-u2", "s1"]);
    assert.ok(body.total > 0);
  });

  it("distinguishes an unscoped unit from a unit with no material", async () => {
    // An unrecognised unit id resolves to no tags at all. Returning an empty
    // list for both cases would conflate "nothing on file" with "bad id".
    const res = await fetch(`${base}/bank/items?unitId=not-a-unit`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { total: number; unitTags: string[] };
    assert.deepEqual(body.unitTags, []);
    assert.equal(body.total, 0);
  });

  it("answers what the bank holds for a set of objectives", async () => {
    const objectives = await (await fetch(
      `${base}/curriculum/objectives?unitId=kbu-math-s1-nccd-u2`,
    )).json() as { objectives: Array<{ id: string }> };
    assert.ok(objectives.objectives.length > 0);
    const ids = objectives.objectives.slice(0, 2).map(o => o.id).join(",");

    const res = await fetch(`${base}/bank/for-objectives?objectiveIds=${encodeURIComponent(ids)},nope`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      total: number; unitIds: string[]; unknownObjectiveIds: string[];
    };
    assert.ok(body.total > 0);
    assert.deepEqual(body.unitIds, ["kbu-math-s1-nccd-u2"]);
    // An id that resolves to nothing is named, not silently dropped.
    assert.deepEqual(body.unknownObjectiveIds, ["nope"]);
  });

  it("reports how much of the bank has actually been read", async () => {
    const res = await fetch(`${base}/bank/stats`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { usable: number; ingested: number; pending: number };
    assert.equal(body.usable, body.ingested + body.pending);
    // Flipped 2026-08-26 alongside lib/curriculum's bank.test.ts: 51 documents
    // were ingested that day, taking ingested past pending for the first time.
    assert.ok(body.pending > 0, "the bank should still have unread documents to say so about");
    assert.ok(body.ingested > body.pending, "most of the bank has been read — say so");
  });

  it("keeps the verifier probe public", async () => {
    // Whether the verifier is deployed must be answerable without logging in.
    // 503 here means reachable-and-down, which is a valid answer, not a refusal.
    const res = await fetch(`${base}/healthz/verifier`);
    assert.ok(
      res.status === 200 || res.status === 503,
      `expected 200 or 503, got ${res.status}`,
    );
    const body = (await res.json()) as { verifier: string };
    assert.ok(["ok", "unreachable"].includes(body.verifier));
  });

  it("hides the AI budget status without ADMIN_DEBUG_KEY", async () => {
    // It was public until 2026-12-12: spend, remaining budget and the model
    // names tell an attacker when exhausting the shared budget is cheap. It is
    // the operator's, so it is gated like /healthz/errors and /healthz/pool.
    // 404 whatever header is sent, and the body must not carry any budget field.
    for (const headers of [{}, { "X-Admin-Key": "guess" }, { "X-Admin-Key": "" }]) {
      const res = await fetch(`${base}/healthz/ai-budget`, { headers });
      assert.equal(res.status, 404);
      const text = await res.text();
      assert.ok(!/limitUsd|spentUsd|liveMode|Model/.test(text), `leaked budget fields: ${text}`);
    }
  });

  it("hides the recent-errors endpoint without ADMIN_DEBUG_KEY set", async () => {
    const res = await fetch(`${base}/healthz/errors`);
    assert.equal(res.status, 404);
  });

  it("guards the resources library, reads and writes alike", async () => {
    // Writes put files in a public bucket for every teacher; an unguarded
    // upload route would be free file hosting.
    const get = await fetch(`${base}/library?gradeId=grade-5`);
    assert.equal(get.status, 401, "listing the library must require a token");
    for (const route of ["/library/link", "/library/file"]) {
      const res = await fetch(`${base}${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      assert.equal(res.status, 401, `${route} must require a token`);
    }
  });

  it("guards the question bank before its flag, and leaves unowned paths alone", async () => {
    // The harness has a dead database, so it cannot sign in a teacher: the flag-off/on cases live in
    // questionBank.db.test.ts. Here: no token is a 401 whatever the flag says (auth runs first), and a
    // path that merely starts with the prefix is nobody's, so a 404 and not a 401.
    const list = await fetch(`${base}/question-bank/questions?lessonId=x`);
    assert.equal(list.status, 401, "the question bank must require a token");
    const unowned = await fetch(`${base}/question-bankz/x`);
    assert.equal(unowned.status, 404, "a path the bank does not own must fall through, not be guarded");
  });

  it("guards the exam calendar and school assignment, and leaves unowned paths alone", async () => {
    // The calendar is the one route where a teacher reads a colleague's data,
    // and school assignment decides who counts as a colleague. Neither may be
    // reachable without a token, and the guard must stay scoped to its own path
    // — an unowned path still answers 404, not 401.
    const calendar = await fetch(`${base}/exam-calendar?from=2026-10-01&to=2026-10-31`);
    assert.equal(calendar.status, 401, "the exam calendar must require a token");
    const schools = await fetch(`${base}/admin/schools`);
    assert.equal(schools.status, 401, "listing schools must require a token");
    const assign = await fetch(`${base}/admin/users/00000000-0000-4000-8000-000000000000/school`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(assign.status, 401, "assigning a school must require a token");
    const mySchool = await fetch(`${base}/school/me`);
    assert.equal(mySchool.status, 401, "a teacher's school must require a token");
    const notSchool = await fetch(`${base}/school-nothing-lives-here`);
    assert.equal(notSchool.status, 404, "the /school guard must not swallow other paths");
    const unowned = await fetch(`${base}/exam-calendar-nothing-lives-here`);
    assert.equal(unowned.status, 404);
  });

  it("guards the OpenAI-backed routes", async () => {
    // `/practice/read-aloud` belongs here for the same reason as the rest: it
    // spends money on transcription per call. Unauthenticated it would have no
    // identity to bill and no per-user cap to sit behind, which would make it
    // a free transcription service rather than a practice feature.
    for (const route of [
      "/chat",
      "/generate/lesson-plan",
      "/generate/classroom-activity",
      "/generate/lesson-teaching",
      "/generate/prompt-slides",
      // The clarifying round spends money too, on a model of its own. It is a
      // second route under the same prefix, so it is a second chance to get
      // the mount wrong.
      "/generate/prompt-slides/questions",
      // Spends a model call (two after a contradiction) per request.
      "/generate/solve",
      "/practice/read-aloud",
    ]) {
      const res = await fetch(`${base}${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      assert.equal(res.status, 401, `${route} must require a token`);
    }
  });

  it("mounts both claim-code routes inside the roster's guarded prefix", async () => {
    // The read route is new. Had it landed outside `router.use(["/classes",
    // "/students"], …)` it would answer 404 rather than 401 — and a teacher's
    // link code would be readable with no token at all. That is the exact
    // mount-order failure this suite exists to catch, and it is invisible from
    // the client, which would just see a working screen.
    const id = "00000000-0000-0000-0000-000000000000";
    const get = await fetch(`${base}/students/${id}/claim-code`);
    assert.equal(get.status, 401, "reading a link code must require a token");

    const post = await fetch(`${base}/students/${id}/claim-code`, { method: "POST" });
    assert.equal(post.status, 401, "minting a link code must require a token");
  });

  it("mounts the class-resource routes inside the roster's guarded prefix", async () => {
    // Like the claim-code routes: had these landed outside `router.use(["/classes",
    // "/students"], …)` they would answer 404 rather than 401, and a teacher's class
    // shelf would be readable and writable with no token at all. NB this passes
    // before the routes exist (the prefix guard answers 401 for any /classes/** path)
    // — it is a guard against someone moving them out, not a test that they exist.
    const id = "00000000-0000-0000-0000-000000000000";
    const get = await fetch(`${base}/classes/${id}/resources`);
    assert.equal(get.status, 401, "listing class resources must require a token");

    const post = await fetch(`${base}/classes/${id}/resources`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(post.status, 401, "adding a class resource must require a token");

    const del = await fetch(`${base}/classes/${id}/resources/${id}`, { method: "DELETE" });
    assert.equal(del.status, 401, "removing a class resource must require a token");
  });

  it("mounts the student record inside the roster's guarded prefix", async () => {
    // Like the class-resource routes: outside `router.use(["/classes", "/students"], …)`
    // this would answer 404 rather than 401, and one child's marks would be
    // readable with no token. Passes before the route exists — it guards the move.
    const id = "00000000-0000-0000-0000-000000000000";
    const res = await fetch(`${base}/classes/${id}/students/${id}/record`);
    assert.equal(res.status, 401, "a student's record must require a token");
  });

  it("guards the whole-student report", async () => {
    // routes/studentReport.ts carries its own guards per route (it is mounted at
    // the root, so a bare `router.use` there would guard every later router).
    // Like the record, it also sits under the roster's guarded prefix, so this
    // passes before the route exists; a 404 would mean that prefix was lost.
    const id = "00000000-0000-0000-0000-000000000000";
    const res = await fetch(`${base}/classes/${id}/students/${id}/report`);
    assert.equal(res.status, 401, "a student's report must require a token");
  });

  it("guards the class mark book", async () => {
    // Writes marks for a whole class; it must never answer without a teacher
    // token. This pins the `/evaluations` prefix guard, not the route itself:
    // it passes before the route exists, because the guard answers 401 first.
    const id = "00000000-0000-0000-0000-000000000000";
    const res = await fetch(`${base}/evaluations/${id}/paper-totals`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ totals: [{ studentId: id, marks: 1 }] }),
    });
    assert.equal(res.status, 401, "typing a class's marks must require a token");
  });

  it("guards the teacher homework routes", async () => {
    // /homework is path-scoped inside its own router and the class read carries
    // its guards on the route. A 404 here would mean the mount was lost; a 200
    // or 5xx would mean a teacher's homework (and its counts) is open.
    const id = "00000000-0000-0000-0000-000000000000";
    const json = { "Content-Type": "application/json" };
    const cases: Array<[string, string, RequestInit]> = [
      ["POST", "/homework", { method: "POST", headers: json, body: "{}" }],
      ["PATCH", "/homework/x", { method: "PATCH", headers: json, body: "{}" }],
      ["DELETE", "/homework/x", { method: "DELETE" }],
      ["GET", `/classes/${id}/homework`, {}],
    ];
    for (const [method, route, init] of cases) {
      const res = await fetch(`${base}${route}`, init);
      assert.equal(res.status, 401, `${method} ${route} must require a token`);
    }
  });

  it("mounts support groups inside the roster's guarded prefix", async () => {
    const id = "00000000-0000-0000-0000-000000000000";
    const res = await fetch(`${base}/classes/${id}/support-groups`);
    assert.equal(res.status, 401, "who is under the line in a class must require a token");
  });

  it("mounts account deletion, and refuses it without a token", async () => {
    // Apple 5.1.1(v) and Play both require this route to exist, so the thing
    // worth pinning is that it is *mounted* — a 404 here is a submission
    // blocker, and would look identical to a typo in the path. 401 says the
    // route resolved and the guard ran; anything past that needs a database,
    // which this suite deliberately does not have.
    const res = await fetch(`${base}/auth/users/me`, { method: "DELETE" });
    assert.equal(res.status, 401, "account deletion must exist and require a token");
  });

  it("mounts the account-type switch behind a token", async () => {
    // The only route that rewrites users.role after signup. A 404 here means
    // the screen holding a mis-registered parent has no way out; a 200 would
    // mean anyone could ask for anybody's role to change. 401 is the mount
    // plus the guard — the rules themselves are in lib/__tests__/roleSwitch.
    const res = await fetch(`${base}/auth/role`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "teacher" }),
    });
    assert.equal(res.status, 401, "the account-type switch must exist and require a token");
  });

  it("guards the notification switches — signed-in only, any role", async () => {
    // Account-level, under /auth beside /me. A 404 would mean the routes were
    // never mounted; a 200 that anyone could read or flip them.
    const get = await fetch(`${base}/auth/me/push-preferences`);
    assert.equal(get.status, 401, "reading the switches must require a token");
    const put = await fetch(`${base}/auth/me/push-preferences`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ homework: false }),
    });
    assert.equal(put.status, 401, "changing the switches must require a token");
  });

  it("keeps the unverified-email routes public, since the caller has no session yet", async () => {
    // All three serve the verify screen, which by definition runs before any
    // session exists — a 401 on any of them means somebody moved them behind
    // authMiddleware and locked every pending signup out of finishing.
    // 400 is the intended answer to an empty body, and it is reached before
    // the database this suite deliberately cannot supply.
    for (const path of ["/auth/verify-email", "/auth/resend-verification", "/auth/change-unverified-email"]) {
      const res = await fetch(`${base}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      assert.equal(res.status, 400, `${path} must be mounted, public, and validate its body`);
    }
  });

  it("answers 400, not 500, when an email, code or password is not a string", async () => {
    // JSON can carry a number, array or object where the app always sends a
    // string. Those used to pass a truthiness check and throw inside
    // `.toLowerCase()` / `.trim()` / bcrypt, so a malformed request was a 500
    // and an error-log line. /login was fixed first; these are its siblings.
    // As with the empty body above, a 400 is reached before the database this
    // suite cannot supply, so a pass also proves the type check runs first.
    const strong = "Str0ngPassw0rd!x";
    const cases: [path: string, body: Record<string, unknown>, code: string][] = [
      ["/auth/verify-email", { email: { a: 1 }, code: "123456" }, "missing_fields"],
      ["/auth/verify-email", { email: ["a@example.com"], code: "123456" }, "missing_fields"],
      ["/auth/verify-email", { email: "a@example.com", code: 123456 }, "missing_fields"],
      ["/auth/verify-email", { email: "a@example.com", code: ["123456"] }, "missing_fields"],
      ["/auth/resend-verification", { email: 5 }, "missing_fields"],
      ["/auth/resend-verification", { email: { a: 1 } }, "missing_fields"],
      ["/auth/forgot-password", { email: { a: 1 } }, "invalid_email"],
      // An array holding "@" used to satisfy the `includes("@")` check.
      ["/auth/forgot-password", { email: ["@"] }, "invalid_email"],
      ["/auth/reset-password", { email: { a: 1 }, code: "123456", password: strong }, "missing_fields"],
      ["/auth/reset-password", { email: "a@example.com", code: 123456, password: strong }, "missing_fields"],
      // The policy check turns its argument into a string, so an array holding a strong password passed it, and
      // its length (1) passed the 128 cap too. It then failed inside the hasher, after the account lookup.
      ["/auth/reset-password", { email: "a@example.com", code: "123456", password: [strong] }, "password_policy"],
      ["/auth/reset-password", { email: "a@example.com", code: "123456", password: [[strong]] }, "password_policy"],
      ["/auth/change-unverified-email", { email: { a: 1 }, password: strong, newEmail: "b@example.com" }, "missing_fields"],
      ["/auth/change-unverified-email", { email: "a@example.com", password: { a: 1 }, newEmail: "b@example.com" }, "missing_fields"],
    ];
    for (const [path, body, code] of cases) {
      const res = await fetch(`${base}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const label = `${path} ${JSON.stringify(body)}`;
      assert.equal(res.status, 400, `${label} is a malformed request, not a server error`);
      assert.equal(((await res.json()) as { code: string }).code, code, label);
    }
  });

  it("refuses a malformed address before an account exists for it", async () => {
    // «info@zarya.gate@gmail.com» used to pass a bare includes("@") check: the
    // account was created, the app said "code sent", and no mail could ever be
    // delivered. Both entry points must answer invalid_email — and do so
    // before the database, which this suite cannot supply, so a pass here
    // also proves the check runs first.
    const bad = "info@zarya.gate@gmail.com";
    const post = (path: string, body: unknown) =>
      fetch(`${base}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

    const register = await post("/auth/register", {
      firstName: "A",
      lastName: "B",
      email: bad,
      password: "Sufficiently1Strong!",
      acceptedTerms: true,
    });
    assert.equal(register.status, 400);
    assert.equal(((await register.json()) as { code: string }).code, "invalid_email");

    const change = await post("/auth/change-unverified-email", {
      email: "someone@example.com",
      password: "Sufficiently1Strong!",
      newEmail: bad,
    });
    assert.equal(change.status, 400);
    assert.equal(((await change.json()) as { code: string }).code, "invalid_email");
  });

  it("reports that student accounts are off, and refuses one", async () => {
    // v1 is teacher-only, and the app reads this endpoint rather than a
    // build-time copy so the two cannot disagree about which doors to show.
    const features = await fetch(`${base}/healthz/features`);
    assert.equal(features.status, 200);
    const body = (await features.json()) as { studentAccounts: boolean };
    assert.equal(body.studentAccounts, false, "the suite must run with the shipping default");

    // The refusal is the enforcement; hiding the option in the app is not.
    // 403 before any database work, which is why this passes with no DB.
    const res = await fetch(`${base}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "A",
        lastName: "B",
        email: "child@example.com",
        password: "Sufficiently1Strong!",
        role: "student",
        claimCode: "ABC123",
      }),
    });
    assert.equal(res.status, 403, "a student registration must be refused");
    const refusal = (await res.json()) as { code?: string };
    assert.equal(refusal.code, "student_accounts_disabled");
  });

  it("publishes the roster consent statement without a token", async () => {
    // The app renders a translation of this; serving it keeps the wording a
    // teacher agrees to and the wording the version stamp identifies as one
    // thing rather than two.
    const res = await fetch(`${base}/auth/roster-consent`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { version: string; statement: string };
    assert.ok(body.version, "the statement must carry a version");
    assert.ok(body.statement.length > 40, "the statement must actually be the statement");
  });

  it("mounts the moderation queue, and refuses it without a token", async () => {
    // The report button has always worked; until 2026-09-05 nothing read the
    // rows. These are the routes that make a report actionable, so a 404
    // here is the same submission blocker as a missing delete route.
    const res = await fetch(`${base}/moderation/reports`);
    assert.equal(res.status, 401, "the moderation queue must exist and require a token");

    for (const route of [
      "/moderation/reports/00000000-0000-0000-0000-000000000000/resolve",
      "/moderation/users/00000000-0000-0000-0000-000000000000/unsuspend",
    ]) {
      const post = await fetch(`${base}${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      assert.equal(post.status, 401, `${route} must require a token`);
    }
  });

  it("mounts the artifact-report queue, and refuses it without a token", async () => {
    // Same shape as the chat-moderation queue above, but for reported AI
    // artifacts: a report has always been possible since this route
    // existed as an immediate retire, so a 404 here would mean the new
    // review surface silently isn't reachable.
    const res = await fetch(`${base}/moderation/artifact-reports`);
    assert.equal(res.status, 401, "the artifact-report queue must exist and require a token");

    const resolve = await fetch(
      `${base}/moderation/artifact-reports/00000000-0000-0000-0000-000000000000/resolve`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
    );
    assert.equal(resolve.status, 401, "resolving an artifact report must require a token");
  });

  it("guards the question-bank approval queue, and a look-alike path is not claimed by it", async () => {
    const id = "00000000-0000-0000-0000-000000000000";
    const drafts = await fetch(`${base}/moderation/question-bank/drafts`);
    assert.equal(drafts.status, 401, "the approval queue must require a token");
    for (const action of ["approve", "retire"]) {
      const res = await fetch(`${base}/moderation/question-bank/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [id] }),
      });
      assert.equal(res.status, 401, `${action} must require a token`);
    }
    const reports = await fetch(`${base}/moderation/question-bank/reports`);
    assert.equal(reports.status, 401, "the report queue must require a token");
    const resolve = await fetch(`${base}/moderation/question-bank/reports/${id}/resolve`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outcome: "dismissed" }),
    });
    assert.equal(resolve.status, 401, "resolving a question report must require a token");
    const lookalike = await fetch(`${base}/moderation/question-banks`);
    assert.equal(lookalike.status, 404, "a path that only starts like the queue must stay unowned (404, not 401)");
  });

  it("guards roster, evaluation, attempt and workspace routes", async () => {
    for (const route of ["/students", "/classes", "/evaluations", "/attempts", "/workspace/items"]) {
      const res = await fetch(`${base}${route}`);
      assert.equal(res.status, 401, `${route} must require a token`);
    }
  });

  it("guards messaging routes — signed-in only, not teacher-only", async () => {
    for (const route of ["/messaging/threads", "/messaging/contacts"]) {
      const res = await fetch(`${base}${route}`);
      assert.equal(res.status, 401, `${route} must require a token`);
    }
    const readAll = await fetch(`${base}/messaging/threads/read-all`, { method: "POST" });
    assert.equal(readAll.status, 401, "/messaging/threads/read-all must require a token");
    const broadcast = await fetch(`${base}/messaging/threads/broadcast`, { method: "POST" });
    assert.equal(broadcast.status, 401, "/messaging/threads/broadcast must require a token");
  });

  it("guards the reaction routes like the rest of /messaging", async () => {
    const path = "/messaging/threads/00000000-0000-0000-0000-000000000001/messages/00000000-0000-0000-0000-000000000002/reaction";
    const put = await fetch(`${base}${path}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji: "👍" }),
    });
    assert.equal(put.status, 401, "PUT reaction must require a token");
    const del = await fetch(`${base}${path}`, { method: "DELETE" });
    assert.equal(del.status, 401, "DELETE reaction must require a token");
  });

  it("keeps the student exam link public, and only the link", async () => {
    // The one unauthenticated write surface. What is asserted is the absence of
    // a 401: that status would mean an earlier guard swallowed the request and
    // the public router never saw it, which is the failure this whole file
    // exists for.
    //
    // 500 is the *expected* answer here, not a flaw — this suite boots with a
    // deliberately unreachable DATABASE_URL, and reaching a database error is
    // itself proof the request got through to the handler. The other public
    // routes return 200 only because they never touch the database.
    const res = await fetch(`${base}/take/ZZZZZZ`);
    assert.notEqual(res.status, 401, "the student link must not require a token");
    assert.ok(
      res.status === 404 || res.status === 500,
      `expected 404 (no such code) or 500 (no database in this suite), got ${res.status}`,
    );
  });

  it("keeps a material's share link public, and its answers and save-a-copy guarded", async () => {
    // The public read must get past every guard mounted before it (404 or a
    // database 500, never 401); the teacher's view and the copy must not.
    const open = await fetch(`${base}/shared/ZZZZZZZZ`);
    assert.notEqual(open.status, 401, "the share link must not require a token");
    assert.ok(open.status === 404 || open.status === 500, `expected 404 or 500, got ${open.status}`);
    assert.equal((await fetch(`${base}/shared/ZZZZZZZZ/full`)).status, 401, "/full must require a token");
    assert.equal((await fetch(`${base}/shared/ZZZZZZZZ/save`, { method: "POST" })).status, 401, "/save must require a token");
    // Sharing is an owner's write on the guarded workspace router.
    assert.equal((await fetch(`${base}/workspace/items/x/share`, { method: "POST" })).status, 401);
  });

  it("guards the signed-in auto-claim, unlike every other /take route", async () => {
    // The one authenticated route on an otherwise-public router. A regression
    // here is either direction: leaking `router.use(authMiddleware, …)` onto
    // the whole file would fail the test above; forgetting the guard on this
    // one route specifically would let an anonymous request claim an
    // attempt without the self-link check ever running.
    const res = await fetch(`${base}/take/ZZZZZZ/claim-self`, { method: "POST" });
    assert.equal(res.status, 401, "claim-self must require a token");
  });

  it("keeps the players' side of a live game public, and the host's side guarded", async () => {
    // /live/* is public like /take, with its own token check inside the router.
    // A 401 here is acceptable ONLY as that router's own answer — code
    // `token_invalid` — never the auth middleware's ("No token provided"): the
    // latter would mean an earlier guard swallowed the request. With a token the
    // request reaches the (unreachable) database: 404 or 500, never 401.
    const noToken = await fetch(`${base}/live/ZZZZZZ/state`);
    assert.equal(noToken.status, 401);
    assert.equal(((await noToken.json()) as { code?: string }).code, "token_invalid", "must be the live router's own 401");
    const withToken = await fetch(`${base}/live/ZZZZZZ/state`, { headers: { "X-Live-Token": "not-a-real-token" } });
    // A token the router looks up: 401 token_invalid (a miss, uniform for an
    // unknown code too) or 500 here, where the database is unreachable.
    assert.ok(
      withToken.status === 401 || withToken.status === 500,
      `expected 401 (token miss) or 500 (no database in this suite), got ${withToken.status}`,
    );
    if (withToken.status === 401) {
      assert.equal(((await withToken.json()) as { code?: string }).code, "token_invalid");
    }
    const answer = await fetch(`${base}/live/ZZZZZZ/answer`, { method: "POST" });
    assert.equal(((await answer.json()) as { code?: string }).code, "token_invalid");
    const join = await fetch(`${base}/live/ZZZZZZ/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Sara" }),
    });
    assert.notEqual(join.status, 401, "joining must not require a session");

    // The host's side is the opposite, and /live must not have swallowed it.
    const create = await fetch(`${base}/live-host/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(create.status, 401, "POST /live-host/games must require a token");
    assert.notEqual(((await create.json()) as { code?: string }).code, "token_invalid");
    const read = await fetch(`${base}/live-host/games/00000000-0000-4000-8000-000000000000`);
    assert.equal(read.status, 401, "GET /live-host/games/:id must require a token");

    // And the guard stayed on its own prefix: an unowned path is still a 404.
    const unowned = await fetch(`${base}/live-nothing/here`);
    assert.equal(unowned.status, 404);
    const unownedLive = await fetch(`${base}/live/ZZZZZZ/nothing`);
    assert.equal(unownedLive.status, 404);
  });

  it("guards «اختباراتي», and keeps it from shadowing the roster's /students", async () => {
    // Two traps in one place. The list is a student's own exams and results,
    // so an anonymous request must be refused. And Express prefix-matches by
    // segment: "/student" must not swallow "/students/…", which roster.ts
    // guards for teachers — the tell would be a different 401 or 403 there.
    const mine = await fetch(`${base}/student/exams`);
    assert.equal(mine.status, 401, "/student/exams must require a token");
    const grades = await fetch(`${base}/student/grades`);
    assert.equal(grades.status, 401, "/student/grades must require a token");
    const progress = await fetch(`${base}/student/progress`);
    assert.equal(progress.status, 401, "/student/progress must require a token");
    const retake = await fetch(`${base}/student/exams/00000000-0000-0000-0000-000000000000/retake`, { method: "POST" });
    assert.equal(retake.status, 401, "/student/exams/:id/retake must require a token");
    const roster = await fetch(`${base}/students/00000000-0000-0000-0000-000000000000`);
    assert.equal(roster.status, 401, "the roster route keeps its own guard");
  });

  it("guards a parent's view of their children's exams", async () => {
    const theirs = await fetch(`${base}/parent/exams`);
    assert.equal(theirs.status, 401, "/parent/exams must require a token");
  });

  it("guards the family schedule, for both roles", async () => {
    // Same two traps as «اختباراتي»: refuse an anonymous caller, and never
    // answer for a path the teacher router owns. /schedule (teacher) and
    // /student/schedule (family) share a word and nothing else.
    for (const p of ["/student/schedule", "/parent/schedule"]) {
      const res = await fetch(`${base}${p}`);
      assert.equal(res.status, 401, `${p} must require a token`);
    }
    const teacher = await fetch(`${base}/schedule`);
    assert.equal(teacher.status, 401, "the teacher timetable keeps its own guard");
  });

  it("guards family homework, for both roles and the done toggle", async () => {
    // Same shape as the schedule: refuse anonymous callers on every verb, and
    // never answer for the teacher's /homework, which shares a word and nothing else.
    for (const [method, p] of [
      ["GET", "/student/homework"],
      ["PUT", "/student/homework/x/done"],
      ["DELETE", "/student/homework/x/done"],
      ["GET", "/parent/homework"],
    ] as const) {
      const res = await fetch(`${base}${p}`, { method });
      assert.equal(res.status, 401, `${method} ${p} must require a token`);
    }
    const teacher = await fetch(`${base}/homework`, { method: "POST" });
    assert.equal(teacher.status, 401, "the teacher homework route keeps its own guard");
  });

  it("guards homework project submissions for the student, the parent and the teacher", async () => {
    // The 401s pin the end-to-end behaviour: every verb is refused without a token. The prefixes are
    // also guarded by earlier routers (familyHomework.ts, homework.ts), so they do not by themselves
    // prove the guards in homeworkSubmissions.ts. The unowned-path 404 below is what pins that the
    // new router installed no bare guard.
    const id = "00000000-0000-4000-8000-000000000000";
    for (const [method, p] of [
      ["GET", `/student/homework/${id}/submission`],
      ["POST", `/student/homework/${id}/submission/photos`],
      ["DELETE", `/student/homework/${id}/submission/photos/${id}`],
      ["PUT", `/student/homework/${id}/submission`],
      ["POST", `/student/homework/${id}/submission/submit`],
      ["GET", `/parent/homework/${id}/submissions`],
      ["GET", `/homework/${id}/submissions`],
      ["GET", `/homework/${id}/submissions/${id}`],
      ["DELETE", `/homework/${id}/submissions/${id}`],
    ] as const) {
      const res = await fetch(`${base}${p}`, { method });
      assert.equal(res.status, 401, `${method} ${p} must require a token`);
    }
    // An unowned path is still a 404, not a 401: the new router must not have installed a guard for everything after it.
    const unowned = await fetch(`${base}/no-such-homework-path/${id}`);
    assert.equal(unowned.status, 404);
  });

  it("guards Math Corner practice for the student write and the teacher read", async () => {
    const id = "00000000-0000-0000-0000-000000000000";
    for (const [method, p] of [
      ["PUT", "/student/math-practice"],
      ["GET", "/student/math-practice"],
      ["GET", `/classes/${id}/math-practice`],
    ] as const) {
      const res = await fetch(`${base}${p}`, { method });
      assert.equal(res.status, 401, `${method} ${p} must require a token`);
    }
  });

  it("guards the class goal routes", async () => {
    const id = "00000000-0000-0000-0000-000000000000";
    for (const [method, p] of [
      ["GET", `/classes/${id}/homework-goal`],
      ["PUT", `/classes/${id}/homework-goal`],
      ["GET", "/student/class-goals"],
    ] as const) {
      const res = await fetch(`${base}${p}`, { method });
      assert.equal(res.status, 401, `${method} ${p} must require a token`);
    }
    // The new routers must not have installed a guard for everything after them.
    const unowned = await fetch(`${base}/no-such-class-goal-path/${id}`);
    assert.equal(unowned.status, 404);
  });

  it("keeps the class join-code lookup public, and closed while student accounts are off", async () => {
    // The trap this guards: roster.ts mounts
    // `router.use(["/classes","/students"], authMiddleware, …)`, and Express
    // prefix-matches, so naming this route /classes/join/:code would answer 401
    // to the parents it exists for — silently, since nothing else would change.
    // Under /auth there is no such guard. A 401 here means somebody moved it.
    const res = await fetch(`${base}/auth/join/AAAAAA`);
    assert.notEqual(res.status, 401, "the join-code lookup must not require a token");

    // 403 with no database touched: the feature flag is checked before any
    // query, so this is deterministic in a suite that has no reachable DB.
    // It is also the assertion that the one unauthenticated endpoint returning
    // children's names stays shut in a teacher-only deployment.
    assert.equal(res.status, 403, "student accounts are off, so the lookup must refuse");
    const body = (await res.json()) as { code?: string };
    assert.equal(body.code, "student_accounts_disabled");
  });

  it("guards minting a class join code, and unlinking an account", async () => {
    const mint = await fetch(`${base}/classes/00000000-0000-4000-8000-000000000000/join-code`, {
      method: "POST",
    });
    assert.equal(mint.status, 401, "minting a join code must require a token");

    const unlink = await fetch(
      `${base}/students/00000000-0000-4000-8000-000000000000/links/00000000-0000-4000-8000-000000000001`,
      { method: "DELETE" },
    );
    assert.equal(unlink.status, 401, "unlinking an account must require a token");
  });

  it("still refuses a student token where a teacher token is required", async () => {
    // A student's bearer token is scoped to one attempt. Presenting anything at
    // all to a teacher route must not be mistaken for a session.
    const res = await fetch(`${base}/evaluations`, {
      headers: { authorization: "Bearer not-a-teacher-token" },
    });
    assert.equal(res.status, 401);
  });

  it("guards lesson-media upload, which writes to a bucket", async () => {
    // The rest of /media reads: an Unsplash search, a YouTube lookup, a signed
    // URL. This one WRITES — an 8MB data URL straight into R2 — and was mounted
    // under the same `authMiddleware`-only guard as the readers, so any
    // signed-in account, student or parent included, could use it as file
    // hosting. It is teacher-only now, and rate limited.
    const res = await fetch(`${base}/media/lesson`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId: "x", dataUrl: "data:image/png;base64,AA==" }),
    });
    assert.equal(res.status, 401, "uploading lesson media must require a token");
  });

  it("guards the Unsplash lookup route", async () => {
    // Shares one server-side access key across every teacher — an
    // unauthenticated caller could otherwise exhaust the app's whole rate limit.
    const res = await fetch(`${base}/media/unsplash-photo?query=math`);
    assert.equal(res.status, 401);
  });

  it("guards the YouTube lookup route", async () => {
    const res = await fetch(`${base}/media/youtube-video?query=math`);
    assert.equal(res.status, 401);
  });

  it("guards the external-asset route, and never takes a bucket key", async () => {
    // It hands out signed URLs into a private bucket, so it must sit behind
    // the same auth as the rest of /media.
    const res = await fetch(`${base}/media/external/voa-nutrients-and-nutrition`);
    assert.equal(res.status, 401);

    // And the id is looked up in the manifest rather than used as a key —
    // a traversal attempt must not even reach the bucket. It is refused by
    // auth first here, which is the point: there is no unauthenticated path
    // to it at all.
    const traversal = await fetch(`${base}/media/external/${encodeURIComponent("../../secret")}`);
    assert.equal(traversal.status, 401);
  });

  it("guards feedback and admin-usage-summary routes", async () => {
    const postRes = await fetch(`${base}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(postRes.status, 401, "POST /feedback must require a token");

    for (const route of ["/feedback", "/admin/usage-summary", "/admin/users", "/admin/metrics", "/admin/signups", "/admin/ai-costs"]) {
      const res = await fetch(`${base}${route}`);
      assert.equal(res.status, 401, `${route} must require a token`);
    }
    const del = await fetch(`${base}/feedback/${crypto.randomUUID()}`, { method: "DELETE" });
    assert.equal(del.status, 401, "DELETE /feedback/:id must require a token");
    for (const route of ["/admin/metrics", "/admin/invites", "/admin/broadcasts", `/admin/users/${crypto.randomUUID()}/suspend`]) {
      const res = await fetch(`${base}${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      assert.equal(res.status, 401, `POST ${route} must require a token`);
    }
  });

  it("serves the waitlist unsubscribe page without a session, and refuses an unsigned link", async () => {
    // Opened from an inbox by someone with no session, so no guard may sit in
    // front of it — and the token, not the route, is what protects it. 400 is
    // the tell: 401 means a guard shadows it, 404 means it isn't mounted.
    const id = crypto.randomUUID();
    const get = await fetch(`${base}/site/unsubscribe?id=${id}&t=forged`);
    assert.equal(get.status, 400);
    assert.match(await get.text(), /not valid/);
    const post = await fetch(`${base}/site/unsubscribe?id=${id}&t=forged`, { method: "POST" });
    assert.equal(post.status, 400, "a forged link must not unsubscribe anyone");
  });

  it("serves the unsubscribe page in every email without a session, and refuses a forged link", async () => {
    // Same reasoning as the waitlist page above: 400 means mounted and unguarded, and the token is the check.
    const get = await fetch(`${base}/email/unsubscribe?t=forged`);
    assert.equal(get.status, 400);
    assert.match(await get.text(), /not valid/);
    for (const path of ["unsubscribe", "resubscribe"]) {
      const post = await fetch(`${base}/email/${path}?t=forged`, { method: "POST" });
      assert.equal(post.status, 400, `a forged link must not ${path} anyone`);
    }
  });

  it("hides the site-signup ingest without the shared key", async () => {
    // Server-to-server only (iqrra.com's Vercel functions). Without the key
    // it must look like no route at all, not like a guarded one.
    const res = await fetch(`${base}/site/signups`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-site-key": "wrong" },
      body: JSON.stringify({ kind: "waitlist", email: "a@b.co" }),
    });
    assert.equal(res.status, 404);
  });

  it("hides the homework-reminder trigger without the shared key, and opens it with the key", async () => {
    // Server-to-server (Cloud Scheduler). Without the key it must look like no
    // route at all — 404, not a guarded 401 — and no session guard may sit in
    // front of it (the scheduler has no session).
    const post = (headers: Record<string, string>) => fetch(`${base}/internal/homework-reminders`, { method: "POST", headers });
    assert.equal((await post({})).status, 404, "no key");
    assert.equal((await post({ "x-internal-key": "wrong" })).status, 404, "wrong key");
    assert.equal((await fetch(`${base}/internal/homework-reminders`)).status, 404, "GET is not a route");
    const right = await post({ "x-internal-key": MOUNT_ORDER_CRON_KEY });
    assert.notEqual(right.status, 404, "the right key reaches the route");
    assert.notEqual(right.status, 401, "no session guard in front of it");
  });

  it("hides the homework-submission sweep without the shared key, and opens it with the key", async () => {
    // Same posture as the reminder: Cloud Scheduler, one shared key, 404 for everyone else, and no
    // session guard in front. With the right key (and HOMEWORK_SUBMISSION_SWEEP=on, set above; the
    // switch being off is tested in homeworkSubmissionSweep.db.test.ts) it reaches the route (here
    // the database is unreachable, so it answers 500 or 200 — anything but 404/401). `?dryRun=1` so
    // that even a reachable database would change nothing.
    const post = (headers: Record<string, string>) =>
      fetch(`${base}/internal/homework-submission-sweep?dryRun=1`, { method: "POST", headers });
    assert.equal((await post({})).status, 404, "no key");
    assert.equal((await post({ "x-internal-key": "wrong" })).status, 404, "wrong key");
    assert.equal((await fetch(`${base}/internal/homework-submission-sweep`)).status, 404, "GET is not a route");
    const right = await post({ "x-internal-key": MOUNT_ORDER_CRON_KEY });
    assert.notEqual(right.status, 404, "the right key reaches the route");
    assert.notEqual(right.status, 401, "no session guard in front of it");
  });

  it("answers unknown paths with 404, not with another router's 401", async () => {
    // The tell for the original bug: a path no router owns came back 401,
    // because a root-mounted guard replied before routing finished.
    const res = await fetch(`${base}/no-such-route`);
    assert.equal(res.status, 404);
  });

  it("no longer serves classroom-activity at its old unguarded path", async () => {
    // Regression: this route was once registered without the /generate
    // prefix, so it sat outside authMiddleware's scope entirely — reachable,
    // unauthenticated, at /api/classroom-activity. It now only exists at
    // /generate/classroom-activity (covered above). 404 here, not 401 or 200,
    // confirms the stray route isn't still reachable under its old name.
    const res = await fetch(`${base}/classroom-activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(res.status, 404);
  });

  /*
   * Response headers, asserted here rather than in a file of their own so
   * they share this suite's already-booted bundle — a second `describe` means
   * a second process and another twenty seconds of waiting for a health check,
   * to test middleware that is installed three lines away from the mounts
   * above.
   *
   * NODE_ENV is not "production" under `node --test`, so the localhost origins
   * are in the allowlist here; that is why the refused case below uses an
   * outside origin rather than a localhost port.
   */
  it("answers a first-party browser origin with permission to read the response", async () => {
    const res = await fetch(`${base}/healthz`, {
      headers: { Origin: "https://app.iqrra.com" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "https://app.iqrra.com");
  });

  it("withholds that permission from every other origin", async () => {
    // Not a 4xx: the server answers normally and simply omits the header, and
    // it is the browser that then refuses to hand the body to the page. A
    // status assertion here would be asserting the wrong mechanism.
    const res = await fetch(`${base}/healthz`, {
      headers: { Origin: "https://not-ours.example" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), null);
  });

  it("still answers a request with no Origin at all", async () => {
    // Every native app request, curl, and Cloud Run's own health check. An
    // allowlist that refused these would take the whole mobile app down, which
    // is the expensive way to find out `Origin` is a browser-only header.
    const res = await fetch(`${base}/healthz`);
    assert.equal(res.status, 200);
  });

  it("sends the baseline security headers, and never caches a response", async () => {
    const res = await fetch(`${base}/healthz`);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.match(res.headers.get("strict-transport-security") ?? "", /max-age=\d+/);
    // Everything this API returns is a roster, a paper or a child's marks.
    assert.equal(res.headers.get("cache-control"), "no-store");
  });

  it("serves the guardian-approval config without a token, and closes the rest with the flag off", async () => {
    const config = await fetch(`${base}/guardian-consent/config`);
    assert.equal(config.status, 200);
    assert.deepEqual(await config.json(), { enabled: false });
    const post = (path: string, body: unknown) =>
      fetch(`${base}/guardian-consent/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const lookup = await post("lookup", { token: "a".repeat(43) });
    assert.equal(lookup.status, 404);
    assert.equal(((await lookup.json()) as { code: string }).code, "guardian_approval_disabled");
    const decide = await post("decide", { token: "a".repeat(43), decision: "declined" });
    assert.equal(decide.status, 404);
    assert.equal(((await decide.json()) as { code: string }).code, "guardian_approval_disabled");
  });

  it("does not let the guardian-consent router shadow an unowned path", async () => {
    const res = await fetch(`${base}/guardian-consents-typo`);
    assert.equal(res.status, 404);
  });
});

describe("API register (student accounts enabled)", { skip: built ? false : "run `pnpm build` first" }, () => {
  // Separate server/describe from the suite above: that one pins the
  // shipping default (STUDENT_ACCOUNTS unset), so proving the *other* branch
  // — the code requirement actually removed from /register's validation —
  // needs its own child process with the flag flipped on.
  let child: ChildProcess;
  let base: string;

  before(async () => {
    const port = 8500 + Math.floor(Math.random() * 400);
    base = `http://127.0.0.1:${port}/api`;
    child = spawn(process.execPath, [entry], {
      env: {
        ...process.env,
        PORT: String(port),
        STUDENT_ACCOUNTS: "true",
        // Deliberately unreachable (port 1 is closed); not 5432, where CI
        // runs a real Postgres.
        DATABASE_URL: "postgres://u:p@127.0.0.1:1/none",
        // Long enough to clear the boot check in index.ts. A short one here
        // is not a test failure but a container that never starts, which
        // presents as every request below timing out.
        SESSION_SECRET: "test-secret-padded-to-clear-the-32-char-boot-check",
        OPENAI_API_KEY: "sk-test-placeholder",
      },
      stdio: "ignore",
    });

    const deadline = Date.now() + 20_000;
    for (;;) {
      try {
        const res = await fetch(`${base}/healthz`);
        if (res.ok) break;
      } catch {
        /* not listening yet */
      }
      if (Date.now() > deadline) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 150));
    }
  });

  after(() => child?.kill());

  it("no longer requires a class code to register as a parent or student", async () => {
    // Decoupled account creation from roster-code claiming: a parent/student
    // account is created bare now, and claims a roster row afterwards through
    // POST /auth/claim. The old behavior refused this with 400 "A class code
    // is required..." before ever touching the database — proving that is
    // gone means proving the request instead reaches the database call, which
    // this suite's deliberately unreachable DATABASE_URL turns into a 500.
    // A 500 here is progress, not a flaw — same reasoning the /take/:code and
    // /auth/join/:code tests above rely on.
    const res = await fetch(`${base}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "A",
        lastName: "B",
        email: "child@example.com",
        password: "Sufficiently1Strong!",
        role: "parent",
        acceptedTerms: true,
        termsVersion: "2026-09-06",
      }),
    });
    assert.notEqual(res.status, 400, "a missing class code must not be refused anymore");
    assert.equal(res.status, 500, "no database in this suite — reaching it is the proof");
  });

  it("refuses a new account that did not accept the terms, before touching the database", async () => {
    // The register screen's checkbox used to be the only thing standing here,
    // and «متابعة عبر Google» skipped it. The server is the boundary now
    // (lib/termsAcceptance.ts); a 400 rather than this suite's database 500
    // proves the refusal happens first.
    const res = await fetch(`${base}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "A",
        lastName: "B",
        email: "teacher@example.com",
        password: "Sufficiently1Strong!",
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code?: string };
    assert.equal(body.code, "terms_required");
  });
});

describe("the built bundle ships its data, not just its code", { skip: built ? false : "run `pnpm build` first" }, () => {
  it("puts the extracted knowledge-bank text where the bundle actually looks for it", () => {
    // `@workspace/curriculum/passages.ts` resolves `data/extracted` relative
    // to its OWN module's `import.meta.url` — correct in source and under
    // `node --test`, where that file really does sit next to a `data/`
    // sibling. Bundling collapses every module into this one dist/index.mjs,
    // so at runtime `import.meta.url` points at the bundle, not at
    // passages.ts's original location: the same expression now resolves to
    // dist/data/extracted. Nothing copied the files there, `existsSync`
    // failed, and `passagesForUnit` took the documented-honest "no text
    // extracted for this source" path — indistinguishable from a source that
    // genuinely has none. Grounding found zero passages for every production
    // request since it shipped; the UI showed a "grounded" lesson match with
    // no page citation, which is exactly what a client-side topic match with
    // an empty server-side `sources` array looks like. `build.mjs` now copies
    // the files to this exact path — assert the copy landed, not just that
    // the script contains a copy step.
    const extractedDir = path.join(path.dirname(entry), "data", "extracted");
    assert.ok(existsSync(extractedDir), "dist/data/extracted does not exist — grounding will find nothing");
    const files = readdirSync(extractedDir).filter(f => f.endsWith(".json"));
    assert.ok(files.length >= 6, `only ${files.length} extraction files shipped next to the built bundle`);
  });
});
