/**
 * A school manager appraises a teacher (spec 2026-12-29-teacher-appraisal-design.md §2-§4).
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { APPRAISAL_CRITERIA_IDS } from "../../lib/appraisalCriteria.ts";

describeDb("a school manager appraises a teacher", () => {
  let db: TestDb;
  let server: TestServer;
  const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
  const user = async (first: string, role = "teacher") =>
    (await q(`INSERT INTO users (first_name, last_name, role, email, email_verified) VALUES ($1, 'T', $2, $3, true) RETURNING id`,
      [first, role, `${crypto.randomUUID()}@example.test`]))[0].id as string;
  const school = async (code: string) => (await q(`INSERT INTO schools (name, join_code) VALUES ('مدرسة', $1) RETURNING id`, [code]))[0].id as string;
  const member = (u: string, s: string | null) => q(`UPDATE users SET school_id = $2 WHERE id = $1`, [u, s]);
  const manager = async (u: string, s: string) => {
    await member(u, s);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, u]);
  };
  let sA = "", sB = "", mA = "", mA2 = "", tA = "", tA2 = "", tB = "", mB = "", outsider = "";

  const six = (rating = 3, note = "") => APPRAISAL_CRITERIA_IDS.map(criterion => ({ criterion, rating, note }));
  const create = (as: string, schoolId: string, teacherId: string, body?: Record<string, unknown>) =>
    call(server, "POST", `/school/${schoolId}/teachers/${teacherId}/appraisals`, as, body);
  const save = (as: string, id: string, body: Record<string, unknown>) => call(server, "PUT", `/school/appraisals/${id}`, as, body);
  const finalise = (as: string, id: string) => call(server, "POST", `/school/appraisals/${id}/finalise`, as);
  const get = (as: string, id: string) => call(server, "GET", `/school/appraisals/${id}`, as);
  /** A new draft by mA for `teacher`, returning its id. */
  const draftFor = async (teacher: string) => {
    const r = await create(mA, sA, teacher);
    assert.equal(r.status, 201, r.text);
    return r.json.appraisal.id as string;
  };
  /** A finished appraisal: draft, six ratings, finalised. */
  const finalFor = async (teacher: string, rating = 3) => {
    const id = await draftFor(teacher);
    assert.equal((await save(mA, id, { ratings: six(rating), overallComment: "جيد" })).status, 200);
    assert.equal((await finalise(mA, id)).status, 200);
    return id;
  };

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    sA = await school("APRSCHA1"); sB = await school("APRSCHB1");
    mA = await user("Amal"); await manager(mA, sA);
    mA2 = await user("Noor"); await manager(mA2, sA);
    tA = await user("Basma"); await member(tA, sA);
    tA2 = await user("Huda"); await member(tA2, sA);
    tB = await user("Dana"); await member(tB, sB);
    mB = await user("Maha"); await manager(mB, sB);
    outsider = await user("Eman");
  });
  after(async () => { await server?.stop(); await db?.drop(); });

  it("a manager creates a draft for a teacher of their school", async () => {
    const r = await create(mA, sA, tA);
    assert.equal(r.status, 201, r.text);
    const a = r.json.appraisal;
    assert.equal(a.status, "draft");
    assert.equal(a.schoolId, sA);
    assert.equal(a.teacherId, tA);
    assert.equal(a.criteriaVersion, 1);
    assert.equal(a.ratedCount, 0);
    assert.equal(a.average, null);
    assert.equal(a.viewer, "manager");
    assert.equal(a.canEdit, true);
    assert.equal(a.canFinalise, false);
  });

  it("anyone else is told 404, never 403, on every route", async () => {
    const id = await draftFor(tA);
    for (const who of [outsider, tA, tA2, mB, tB]) {
      assert.equal((await create(who, sA, tA2)).status, 404, "create");
      assert.equal((await get(who, id)).status, 404, "get");
      assert.equal((await save(who, id, { overallComment: "x" })).status, 404, "save");
      assert.equal((await finalise(who, id)).status, 404, "finalise");
      assert.equal((await call(server, "GET", `/school/${sA}/teachers/${tA}/appraisals`, who)).status, 404, "list");
    }
    assert.equal((await get(mA, "not-a-uuid")).status, 404);
  });

  it("a teacher not in the manager's school, or not a member, cannot be appraised", async () => {
    assert.equal((await create(mA, sA, tB)).status, 404);
    assert.equal((await create(mA, sA, outsider)).status, 404);
  });

  it("a manager cannot appraise themselves (403), on any write route", async () => {
    assert.equal((await create(mA, sA, mA)).status, 403);
    // A co-manager is a teacher of the school too: mA appraises mA2, then mA2 may not write to it.
    const id = await draftFor(mA2);
    assert.equal((await save(mA2, id, { overallComment: "x" })).status, 403);
    assert.equal((await finalise(mA2, id)).status, 403);
    // …and their own draft is invisible to them.
    assert.equal((await get(mA2, id)).status, 404);
  });

  it("a draft is invisible to the appraised teacher", async () => {
    const id = await draftFor(tA2);
    assert.equal((await get(tA2, id)).status, 404);
    const mine = await call(server, "GET", "/school/appraisals/mine", tA2);
    assert.equal(mine.status, 200);
    assert.deepEqual(mine.json.items, []);
  });

  it("saving ratings and a comment on a draft", async () => {
    const id = await draftFor(tA);
    const r = await save(mA, id, { ratings: [{ criterion: "planning", rating: 4, note: "  خطط واضحة " }, { criterion: "methods", rating: 2 }], overallComment: " ملاحظة عامة " });
    assert.equal(r.status, 200, r.text);
    const a = r.json.appraisal;
    assert.equal(a.ratedCount, 2);
    assert.equal(a.average, 3);
    assert.equal(a.overallComment, "ملاحظة عامة");
    assert.deepEqual(a.ratings.map((x: { criterion: string }) => x.criterion), ["planning", "methods"]);
    assert.equal(a.ratings[0].note, "خطط واضحة");
    assert.equal(a.canFinalise, false);
    // Saving again REPLACES the set of ratings.
    const again = await save(mA, id, { ratings: [{ criterion: "classroom", rating: 1 }] });
    assert.equal(again.json.appraisal.ratedCount, 1);
    assert.equal(again.json.appraisal.overallComment, "ملاحظة عامة");
  });

  it("refuses bad input with 400", async () => {
    const id = await draftFor(tA);
    const bad = async (body: Record<string, unknown>) => (await save(mA, id, body)).status;
    assert.equal(await bad({ ratings: "x" }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "nope", rating: 3 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 5 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 0 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 2.5 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: "3" }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 3 }, { criterion: "planning", rating: 4 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 3, note: "ا".repeat(501) }] }), 400);
    assert.equal(await bad({ overallComment: "ا".repeat(2001) }), 400);
    assert.equal(await bad({ overallComment: 5 }), 400);
    assert.equal((await save(mA, id, { ratings: [{ criterion: "planning", rating: 3, note: "ا".repeat(500) }] })).status, 200);
  });

  it("finalising needs all six ratings, then freezes the appraisal", async () => {
    const id = await draftFor(tA);
    await save(mA, id, { ratings: six().slice(0, 5) });
    const early = await finalise(mA, id);
    assert.equal(early.status, 400);
    assert.equal((await save(mA, id, { ratings: six(4) })).json.appraisal.canFinalise, true);
    const ok = await finalise(mA2, id); // a co-manager may finalise
    assert.equal(ok.status, 200, ok.text);
    const a = ok.json.appraisal;
    assert.equal(a.status, "final");
    assert.ok(a.finalisedAt);
    assert.equal(a.average, 4);
    assert.equal(a.canEdit, false);
    assert.equal((await save(mA, id, { overallComment: "تعديل" })).status, 409);
    assert.equal((await finalise(mA, id)).status, 409);
  });

  it("two finalises at once report one change", async () => {
    const id = await draftFor(tA);
    await save(mA, id, { ratings: six() });
    const [a, b] = await Promise.all([finalise(mA, id), finalise(mA2, id)]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  });

  it("the teacher sees their final appraisal, read-only", async () => {
    const id = await finalFor(tA2, 4);
    const r = await get(tA2, id);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.appraisal.viewer, "teacher");
    assert.equal(r.json.appraisal.canEdit, false);
    assert.equal(r.json.appraisal.canFinalise, false);
    const mine = await call(server, "GET", "/school/appraisals/mine", tA2);
    assert.ok(mine.json.items.some((x: { id: string }) => x.id === id));
    // …and cannot write to it: a plain teacher gets 404.
    assert.equal((await save(tA2, id, { overallComment: "x" })).status, 404);
    assert.equal((await finalise(tA2, id)).status, 404);
  });

  it("a manager who is appraised sees their own final appraisal as a teacher", async () => {
    const id = await finalFor(mA2);
    const r = await get(mA2, id);
    assert.equal(r.status, 200);
    assert.equal(r.json.appraisal.viewer, "teacher");
    assert.equal(r.json.appraisal.canEdit, false);
  });

  it("a teacher who left loses sight of it; the manager keeps it, marked former", async () => {
    const leaver = await user("Layla"); await member(leaver, sA);
    const final = await finalFor(leaver);
    const draft = await draftFor(leaver);
    await member(leaver, null);
    assert.equal((await get(leaver, final)).status, 404);
    assert.deepEqual((await call(server, "GET", "/school/appraisals/mine", leaver)).json.items, []);
    const seen = await get(mA, final);
    assert.equal(seen.status, 200);
    assert.equal(seen.json.appraisal.former, true);
    assert.equal((await save(mA, draft, { overallComment: "x" })).status, 409);
    assert.equal((await create(mA, sA, leaver)).status, 404);
    const list = await call(server, "GET", `/school/${sA}/teachers/${leaver}/appraisals`, mA);
    assert.equal(list.status, 200);
    assert.equal(list.json.items.length, 2);
  });

  it("deleting the teacher's account keeps the appraisal with no teacher", async () => {
    const gone = await user("Zaid"); await member(gone, sA);
    const id = await finalFor(gone);
    await q(`DELETE FROM users WHERE id = $1`, [gone]);
    const r = await get(mA, id);
    assert.equal(r.status, 200);
    assert.equal(r.json.appraisal.teacherId, null);
    assert.equal(r.json.appraisal.former, true);
  });

  it("a correction supersedes the old appraisal once, and only a final one of the same teacher", async () => {
    const old = await finalFor(tA);
    const newer = await create(mA, sA, tA, { supersedesId: old });
    assert.equal(newer.status, 201, newer.text);
    assert.equal(newer.json.appraisal.supersedesId, old);
    assert.equal((await create(mA, sA, tA, { supersedesId: old })).status, 409);
    const draft = await draftFor(tA);
    assert.equal((await create(mA, sA, tA, { supersedesId: draft })).status, 400);
    const other = await finalFor(tA2);
    assert.equal((await create(mA, sA, tA, { supersedesId: other })).status, 400);
    assert.equal((await create(mA, sA, tA, { supersedesId: "nope" })).status, 400);
    // The manager's list marks the old one as replaced.
    const list = await call(server, "GET", `/school/${sA}/teachers/${tA}/appraisals`, mA);
    assert.equal(list.json.items.find((x: { id: string }) => x.id === old).supersededById, newer.json.appraisal.id);
  });

  it("the teacher is never told the id of a replacement that is still a draft", async () => {
    const t = await user("Rana"); await member(t, sA);
    const old = await finalFor(t);
    const replacement = await create(mA, sA, t, { supersedesId: old });
    const mine = await call(server, "GET", "/school/appraisals/mine", t);
    const seen = mine.json.items.find((x: { id: string }) => x.id === old);
    assert.equal(seen.supersededById, null);
    assert.equal(seen.supersededByStatus, null);
    assert.ok(!JSON.stringify(mine.json).includes(replacement.json.appraisal.id));
    await save(mA, replacement.json.appraisal.id, { ratings: six(4) });
    await finalise(mA, replacement.json.appraisal.id);
    const after = await call(server, "GET", "/school/appraisals/mine", t);
    assert.equal(after.json.items.find((x: { id: string }) => x.id === old).supersededById, replacement.json.appraisal.id);
  });

  it("a manager sees whether the replacement is still a draft, then final once it is finalised", async () => {
    const t = await user("Hind"); await member(t, sA);
    const old = await finalFor(t);
    const replacement = await create(mA, sA, t, { supersedesId: old });
    const row = async () => (await call(server, "GET", `/school/${sA}/teachers/${t}/appraisals`, mA)).json.items.find((x: { id: string }) => x.id === old);
    const draft = await row();
    assert.equal(draft.supersededById, replacement.json.appraisal.id);
    assert.equal(draft.supersededByStatus, "draft");
    await save(mA, replacement.json.appraisal.id, { ratings: six(4) });
    await finalise(mA, replacement.json.appraisal.id);
    assert.equal((await row()).supersededByStatus, "final");
  });

  it("the manager's list is newest first and closed to others", async () => {
    const t = await user("Sara"); await member(t, sA);
    const first = await draftFor(t);
    const second = await draftFor(t);
    const list = await call(server, "GET", `/school/${sA}/teachers/${t}/appraisals`, mA);
    assert.equal(list.status, 200);
    assert.deepEqual(list.json.items.map((x: { id: string }) => x.id), [second, first]);
    assert.equal((await call(server, "GET", `/school/${sA}/teachers/${mA}/appraisals`, mA)).status, 404);
  });

  it("an upper-case copy of one's own id does not get past the self-checks", async () => {
    assert.equal((await create(mA, sA, mA.toUpperCase())).status, 403);
    assert.equal((await create(mA, sA.toUpperCase(), mA.toUpperCase())).status, 403);
    assert.equal((await call(server, "GET", `/school/${sA}/teachers/${mA.toUpperCase()}/appraisals`, mA)).status, 404);
    // …and a legitimate target still works in upper case.
    assert.equal((await create(mA, sA.toUpperCase(), tA.toUpperCase())).status, 201);
  });

  it("a NUL character in a note or the comment is a 400, not a 500", async () => {
    const id = await draftFor(tA);
    const nul = String.fromCharCode(0);
    assert.equal((await save(mA, id, { ratings: [{ criterion: "planning", rating: 3, note: `a${nul}b` }] })).status, 400);
    assert.equal((await save(mA, id, { overallComment: `a${nul}b` })).status, 400);
  });

  it("strangers get 404 on a FINAL appraisal too, on every route", async () => {
    const id = await finalFor(tA);
    for (const who of [outsider, tA2, mB, tB]) {
      assert.equal((await get(who, id)).status, 404, "get");
      assert.equal((await save(who, id, { overallComment: "x" })).status, 404, "save");
      assert.equal((await finalise(who, id)).status, 404, "finalise");
      assert.equal((await call(server, "GET", `/school/${sA}/teachers/${tA}/appraisals`, who)).status, 404, "list");
    }
  });

  it("the response carries no email, join code or student data", async () => {
    const id = await finalFor(tA);
    const r = await get(mA, id);
    assert.doesNotMatch(r.text, /email|joinCode|join_code|shareCode|studentId/i);
  });
});
