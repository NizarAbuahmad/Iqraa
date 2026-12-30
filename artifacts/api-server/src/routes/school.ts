/**
 * A teacher's school, and — for its managers — running it
 * (spec docs/superpowers/specs/2026-12-04-school-manager-design.md).
 *
 * Teacher: GET /school/me, POST|DELETE /school/join, POST /school/leave.
 * Manager endpoints (Task 4) live under /school/:schoolId/… and answer 404 to
 * anyone who does not manage that school now.
 */
import { Router } from "express";
import { db, schoolJoinRequests, schoolStaff, schools, users } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { pushWithin } from "../lib/pushWithin.js";
import { safeErrorFields } from "../lib/safeErrorLog.js";
import { notifyManagersOfJoinRequest } from "../lib/schoolJoinNotify.js";
import { normalizeSchoolCode } from "../lib/schoolCode.js";
import { parsePeriod, periodWindow, type PeriodWindow } from "../lib/schoolPeriod.js";
import { addComment, approve, getReview, listForSchool, listMine, openForReview, parseReviewStatus, pendingCount, sendForReview } from "../lib/schoolReviews.js";
import { notifyManagersOfReview, notifyTeacherOfFeedback } from "../lib/schoolReviewNotify.js";
import { createDraft as createAppraisal, finalise as finaliseAppraisal, getAppraisal, listForTeacher as listTeacherAppraisals, listMine as listMyAppraisals, saveDraft as saveAppraisal } from "../lib/teacherAppraisals.js";
import { schoolActivity, teacherOverview } from "../lib/schoolOversight.js";
import { SchoolRuleError, type Tx, ensureJoinCode, lockSchool, managerCount, rotateJoinCode, setTeacherSchool, isManagerOf } from "../lib/schoolMembership.js";

const router = Router();

// Scoped to this router's own path — a bare `router.use(mw)` here would guard
// every router mounted after it. routes/__tests__/mountOrder.test.ts asserts it.
router.use("/school", authMiddleware, requireRole(...TEACHER_ROLES));

function refuse(res: import("express").Response, err: unknown, what: string): void {
  if (err instanceof SchoolRuleError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // Never `{ err }`: a database error's message holds the query's params (ratings, notes, comments).
  logger.error(safeErrorFields(err), what);
  res.status(500).json({ error: "Something went wrong" });
}

async function pendingOf(teacherId: string) {
  const [row] = await db
    .select({ schoolName: schools.name, createdAt: schoolJoinRequests.createdAt })
    .from(schoolJoinRequests)
    .innerJoin(schools, eq(schools.id, schoolJoinRequests.schoolId))
    .where(eq(schoolJoinRequests.teacherId, teacherId))
    .limit(1);
  return row ?? null;
}

/** GET /school/me — my school, my waiting request, and which schools I manage. */
router.get("/school/me", async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.id;
    const [me] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, uid)).limit(1);
    const [school] = me?.schoolId
      ? await db.select({ id: schools.id, name: schools.name }).from(schools).where(eq(schools.id, me.schoolId)).limit(1)
      : [];
    const staff = await db.select({ schoolId: schoolStaff.schoolId }).from(schoolStaff).where(eq(schoolStaff.userId, uid));
    // What waits for a manager — join requests, and teacher-sent reviews nobody has touched. Null for everyone else.
    const managesNow = school ? await isManagerOf(uid, school.id) : false;
    const [w] = managesNow
      ? await db.select({ n: sql<number>`count(*)::int` }).from(schoolJoinRequests).where(eq(schoolJoinRequests.schoolId, school!.id))
      : [];
    res.json({
      school: school ?? null,
      pending: await pendingOf(uid),
      managesSchoolIds: staff.map(s => s.schoolId),
      waiting: managesNow ? { joinRequests: w?.n ?? 0, pendingReviews: await pendingCount(school!.id, uid) } : null,
    });
  } catch (err) {
    refuse(res, err, "school me failed");
  }
});

/** POST /school/reviews { kind, sourceId, note? } — send one of my own items to my school's manager. */
router.post("/school/reviews", async (req: AuthenticatedRequest, res) => {
  try {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const out = await sendForReview(req.user!.id, { kind: b["kind"], sourceId: b["sourceId"], note: b["note"] });
    if (out.created) await pushWithin("school review push", () => notifyManagersOfReview({ reviewId: out.review.id }));
    res.status(out.created ? 201 : 200).json(out);
  } catch (err) {
    refuse(res, err, "send for review failed");
  }
});

/** GET /school/reviews/mine — the reviews of what I sent or a manager opened of mine. */
router.get("/school/reviews/mine", async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ items: await listMine(req.user!.id) });
  } catch (err) {
    refuse(res, err, "my reviews failed");
  }
});

/** GET /school/reviews/:id — a review: its copy and comments. A manager of its school or its teacher; anyone else 404. */
router.get("/school/reviews/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const detail = await getReview(req.user!.id, uuidParam(req, "id"));
    if (!detail) throw new SchoolRuleError(404, "Not found");
    res.json(detail);
  } catch (err) {
    refuse(res, err, "get review failed");
  }
});

/** POST /school/reviews/:id/comments { body } — the teacher or a manager of the school writes on it. */
router.post("/school/reviews/:id/comments", async (req: AuthenticatedRequest, res) => {
  try {
    const out = await addComment(req.user!.id, uuidParam(req, "id"), (req.body as { body?: unknown } | undefined)?.body);
    if (!out) throw new SchoolRuleError(404, "Not found");
    if (out.side === "manager") await pushWithin("school review feedback push", () => notifyTeacherOfFeedback({ reviewId: out.review.id, kind: "comment" }));
    res.status(201).json({ comment: out.comment, review: out.review });
  } catch (err) {
    refuse(res, err, "review comment failed");
  }
});

/** GET /school/:schoolId/reviews?status= — the inbox: pending (teacher-sent, untouched), commented, approved. */
router.get("/school/:schoolId/reviews", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    // A stranger gets 404 whatever they send: manager check before the status is parsed.
    if (!(await isManagerOf(req.user!.id, schoolId))) throw new SchoolRuleError(404, "Not found");
    const status = parseReviewStatus(req.query["status"] ?? "pending");
    if (!status) throw new SchoolRuleError(400, "status must be pending, commented or approved");
    res.json({ status, items: await listForSchool(schoolId, status) });
  } catch (err) {
    refuse(res, err, "school reviews failed");
  }
});

/** POST /school/:schoolId/teachers/:teacherId/reviews { kind, sourceId } — open something that reached students; takes (or reuses) the copy. */
router.post("/school/:schoolId/teachers/:teacherId/reviews", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const out = await openForReview(req.user!.id, schoolId, teacherId, { kind: b["kind"], sourceId: b["sourceId"] });
    res.status(out.created ? 201 : 200).json(out);
  } catch (err) {
    refuse(res, err, "open for review failed");
  }
});

/** POST /school/reviews/:id/approve — «معتمد». A manager of the review's school, not for their own work. */
router.post("/school/reviews/:id/approve", async (req: AuthenticatedRequest, res) => {
  try {
    const out = await approve(req.user!.id, uuidParam(req, "id"));
    if (!out) throw new SchoolRuleError(404, "Not found");
    if (out.changed) await pushWithin("school review feedback push", () => notifyTeacherOfFeedback({ reviewId: out.review.id, kind: "approved" }));
    res.json({ review: out.review });
  } catch (err) {
    refuse(res, err, "approve review failed");
  }
});

// ── Teacher appraisals (spec 2026-12-29-teacher-appraisal-design.md §4) ──────────────────────────────

/** GET /school/appraisals/mine — the teacher's own FINAL appraisals. Registered before `:id` so `mine` is not read as an id. */
router.get("/school/appraisals/mine", async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ items: await listMyAppraisals(req.user!.id) });
  } catch (err) {
    refuse(res, err, "my appraisals failed");
  }
});

/** GET /school/appraisals/:id — a manager of its school, or the appraised teacher once it is final. */
router.get("/school/appraisals/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const appraisal = await getAppraisal(req.user!.id, uuidParam(req, "id"));
    if (!appraisal) throw new SchoolRuleError(404, "Not found");
    res.json({ appraisal });
  } catch (err) {
    refuse(res, err, "get appraisal failed");
  }
});

/** PUT /school/appraisals/:id { ratings?, overallComment? } — save a draft; a `ratings` list replaces the set. */
router.put("/school/appraisals/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const b = (req.body ?? {}) as Record<string, unknown>;
    res.json({ appraisal: await saveAppraisal(req.user!.id, uuidParam(req, "id"), { ratings: b["ratings"], overallComment: b["overallComment"] }) });
  } catch (err) {
    refuse(res, err, "save appraisal failed");
  }
});

/** POST /school/appraisals/:id/finalise — freeze a draft that has all six criteria rated. */
router.post("/school/appraisals/:id/finalise", async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ appraisal: await finaliseAppraisal(req.user!.id, uuidParam(req, "id")) });
  } catch (err) {
    refuse(res, err, "finalise appraisal failed");
  }
});

/** POST /school/:schoolId/teachers/:teacherId/appraisals { supersedesId? } — a manager starts a draft. */
router.post("/school/:schoolId/teachers/:teacherId/appraisals", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    const b = (req.body ?? {}) as Record<string, unknown>;
    res.status(201).json({ appraisal: await createAppraisal(req.user!.id, schoolId, teacherId, { supersedesId: b["supersedesId"] }) });
  } catch (err) {
    refuse(res, err, "create appraisal failed");
  }
});

/** GET /school/:schoolId/teachers/:teacherId/appraisals — one teacher's appraisals, for the school's managers. */
router.get("/school/:schoolId/teachers/:teacherId/appraisals", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    res.json({ items: await listTeacherAppraisals(req.user!.id, schoolId, teacherId) });
  } catch (err) {
    refuse(res, err, "list appraisals failed");
  }
});

/** POST /school/join { code } — ask to join; a manager approves. */
router.post("/school/join", async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role !== "teacher") throw new SchoolRuleError(403, "Only a teacher can join a school");
    const code = normalizeSchoolCode((req.body as { code?: unknown } | undefined)?.code);
    if (!code) throw new SchoolRuleError(400, "That is not a school code");
    const uid = req.user!.id;

    const result = await db.transaction(async tx => {
      const [school] = await tx.select({ id: schools.id }).from(schools).where(eq(schools.joinCode, code)).limit(1);
      if (!school) throw new SchoolRuleError(404, "No school has this code");
      const [me] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, uid)).limit(1);
      if (me?.schoolId === school.id) throw new SchoolRuleError(409, "You are already in this school");
      if (me?.schoolId) throw new SchoolRuleError(409, "Leave your school before joining another");
      const [open] = await tx
        .select({ schoolId: schoolJoinRequests.schoolId })
        .from(schoolJoinRequests)
        .where(eq(schoolJoinRequests.teacherId, uid))
        .limit(1);
      if (open && open.schoolId !== school.id) throw new SchoolRuleError(409, "Cancel your request to the other school first");
      if (open) return { outcome: "same" as const, schoolId: school.id };
      // teacher_id is unique: a concurrent identical request inserts nothing here.
      const inserted = await tx
        .insert(schoolJoinRequests)
        .values({ schoolId: school.id, teacherId: uid })
        .onConflictDoNothing()
        .returning({ id: schoolJoinRequests.id });
      if (inserted.length > 0) return { outcome: "created" as const, schoolId: school.id };
      const [now] = await tx
        .select({ schoolId: schoolJoinRequests.schoolId })
        .from(schoolJoinRequests)
        .where(eq(schoolJoinRequests.teacherId, uid))
        .limit(1);
      if (now && now.schoolId !== school.id) throw new SchoolRuleError(409, "Cancel your request to the other school first");
      return { outcome: "same" as const, schoolId: school.id };
    });

    const { outcome, schoolId } = result;
    logger.info({ actorId: uid, outcome }, "school join requested");
    // Only a NEW request is news; awaited before answering (Cloud Run throttles after res.json).
    if (outcome === "created") {
      await pushWithin("school join request", () => notifyManagersOfJoinRequest({ schoolId, teacherId: uid }));
    }
    res.status(outcome === "created" ? 201 : 200).json({ pending: await pendingOf(uid) });
  } catch (err) {
    refuse(res, err, "school join failed");
  }
});

/** DELETE /school/join — withdraw my waiting request (never touches membership). */
router.delete("/school/join", async (req: AuthenticatedRequest, res) => {
  try {
    await db.delete(schoolJoinRequests).where(eq(schoolJoinRequests.teacherId, req.user!.id));
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school join withdraw failed");
  }
});

/** POST /school/leave — leave my school. The last manager must name another first. */
router.post("/school/leave", async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.id;
    await db.transaction(async tx => {
      const [me] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, uid)).limit(1);
      if (!me?.schoolId) throw new SchoolRuleError(409, "You are not in a school");
      await lockSchool(tx, me.schoolId);
      if ((await isManagerOf(uid, me.schoolId, tx)) && (await managerCount(tx, me.schoolId)) <= 1) {
        throw new SchoolRuleError(409, "Name another manager before you leave");
      }
      await setTeacherSchool(tx, uid, null);
    });
    logger.info({ actorId: uid }, "teacher left school");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school leave failed");
  }
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidParam(req: AuthenticatedRequest, name: string): string {
  const v = req.params[name] as string;
  if (!UUID.test(v)) throw new SchoolRuleError(404, "Not found");
  // Lower-cased: ids are compared as strings later (self-checks), and Postgres prints uuids in lower case.
  return v.toLowerCase();
}

/** The school in the path, if the caller manages it now; otherwise a 404 SchoolRuleError. */
async function managedSchool(req: AuthenticatedRequest): Promise<string> {
  const schoolId = uuidParam(req, "schoolId");
  if (!(await isManagerOf(req.user!.id, schoolId))) throw new SchoolRuleError(404, "Not found");
  return schoolId;
}

/**
 * Inside a write transaction: lock the school, then re-check the caller still
 * manages it (they may have been removed while this call waited for the lock).
 */
async function lockAsManager(tx: Tx, req: AuthenticatedRequest, schoolId: string): Promise<void> {
  await lockSchool(tx, schoolId);
  if (!(await isManagerOf(req.user!.id, schoolId, tx))) throw new SchoolRuleError(404, "Not found");
}

/** GET /school/:schoolId/requests — teachers waiting to join, oldest first. */
router.get("/school/:schoolId/requests", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const items = await db
      .select({
        id: schoolJoinRequests.id,
        teacherId: schoolJoinRequests.teacherId,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        createdAt: schoolJoinRequests.createdAt,
      })
      .from(schoolJoinRequests)
      .innerJoin(users, eq(users.id, schoolJoinRequests.teacherId))
      .where(eq(schoolJoinRequests.schoolId, schoolId))
      .orderBy(schoolJoinRequests.createdAt);
    res.json({ items });
  } catch (err) {
    refuse(res, err, "school requests list failed");
  }
});

/** POST /school/:schoolId/requests/:requestId/approve */
router.post("/school/:schoolId/requests/:requestId/approve", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const requestId = uuidParam(req, "requestId");
    await db.transaction(async tx => {
      await lockAsManager(tx, req, schoolId);
      // Claim the request: a teacher who withdrew it meanwhile leaves nothing to claim.
      const [r] = await tx
        .delete(schoolJoinRequests)
        .where(and(eq(schoolJoinRequests.id, requestId), eq(schoolJoinRequests.schoolId, schoolId)))
        .returning({ teacherId: schoolJoinRequests.teacherId });
      if (!r) throw new SchoolRuleError(404, "Not found");
      // Lock the teacher and re-read: someone may have moved them while we waited.
      // A 409 rolls the transaction back, so the request survives and can be rejected.
      const [t] = await tx
        .select({ role: users.role, current: users.schoolId })
        .from(users)
        .where(eq(users.id, r.teacherId))
        .for("update");
      if (t?.role !== "teacher" || t.current) throw new SchoolRuleError(409, "This account can no longer join");
      await setTeacherSchool(tx, r.teacherId, schoolId);
    });
    logger.info({ actorId: req.user!.id, schoolId, requestId }, "school join approved");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school join approve failed");
  }
});

/** POST /school/:schoolId/requests/:requestId/reject */
router.post("/school/:schoolId/requests/:requestId/reject", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const requestId = uuidParam(req, "requestId");
    const gone = await db
      .delete(schoolJoinRequests)
      .where(and(eq(schoolJoinRequests.id, requestId), eq(schoolJoinRequests.schoolId, schoolId)))
      .returning({ id: schoolJoinRequests.id });
    if (gone.length === 0) throw new SchoolRuleError(404, "Not found");
    logger.info({ actorId: req.user!.id, schoolId, requestId }, "school join rejected");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school join reject failed");
  }
});

/** GET /school/:schoolId/teachers — the school's teachers, and who manages. */
router.get("/school/:schoolId/teachers", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const [school] = await db.select({ id: schools.id, name: schools.name }).from(schools).where(eq(schools.id, schoolId)).limit(1);
    const rows = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        staffUser: schoolStaff.userId,
      })
      .from(users)
      .leftJoin(schoolStaff, and(eq(schoolStaff.userId, users.id), eq(schoolStaff.schoolId, schoolId)))
      .where(eq(users.schoolId, schoolId))
      .orderBy(users.firstName, users.lastName);
    res.json({
      school,
      items: rows.map(({ staffUser, ...r }) => ({ ...r, isManager: staffUser !== null })),
    });
  } catch (err) {
    refuse(res, err, "school teachers list failed");
  }
});

function windowOf(req: AuthenticatedRequest): PeriodWindow {
  const period = parsePeriod(req.query["period"]);
  if (!period) throw new SchoolRuleError(400, "period must be week, month or semester");
  return periodWindow(period);
}

/** GET /school/:schoolId/activity?period= — per teacher, what reached students: counts only (lib/schoolOversight.ts). */
router.get("/school/:schoolId/activity", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    // A stranger gets 404 whatever they send: manager check before the period is parsed.
    if (!(await isManagerOf(req.user!.id, schoolId))) throw new SchoolRuleError(404, "Not found");
    const activity = await schoolActivity(req.user!.id, schoolId, windowOf(req));
    if (!activity) throw new SchoolRuleError(404, "Not found");
    res.json(activity);
  } catch (err) {
    refuse(res, err, "school activity failed");
  }
});

/** GET /school/:schoolId/teachers/:teacherId?period= — one teacher: counts, classes (no students), what reached students. */
router.get("/school/:schoolId/teachers/:teacherId", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    // A stranger gets 404 whatever they send: manager check before the period is parsed.
    if (!(await isManagerOf(req.user!.id, schoolId))) throw new SchoolRuleError(404, "Not found");
    const overview = await teacherOverview(req.user!.id, schoolId, teacherId, windowOf(req));
    if (!overview) throw new SchoolRuleError(404, "Not found");
    res.json(overview);
  } catch (err) {
    refuse(res, err, "school teacher overview failed");
  }
});

/** DELETE /school/:schoolId/teachers/:teacherId — remove a teacher (yourself: leave instead). */
router.delete("/school/:schoolId/teachers/:teacherId", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const teacherId = uuidParam(req, "teacherId");
    if (teacherId === req.user!.id) throw new SchoolRuleError(400, "To leave the school, use leave");
    await db.transaction(async tx => {
      await lockAsManager(tx, req, schoolId);
      const [t] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, teacherId)).limit(1);
      if (t?.schoolId !== schoolId) throw new SchoolRuleError(404, "Not found");
      await setTeacherSchool(tx, teacherId, null);
    });
    logger.info({ actorId: req.user!.id, schoolId, teacherId }, "manager removed teacher from school");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school remove teacher failed");
  }
});

/** POST /school/:schoolId/managers { userId } — name a member a co-manager. */
router.post("/school/:schoolId/managers", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const userId = (req.body as { userId?: unknown } | undefined)?.userId;
    if (typeof userId !== "string" || !UUID.test(userId)) throw new SchoolRuleError(400, "userId is required");
    await db.transaction(async tx => {
      await lockAsManager(tx, req, schoolId);
      const [t] = await tx.select({ schoolId: users.schoolId, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
      if (t?.schoolId !== schoolId || t.role !== "teacher") throw new SchoolRuleError(404, "Not found");
      await tx.insert(schoolStaff).values({ schoolId, userId, role: "manager", grantedBy: req.user!.id }).onConflictDoNothing();
    });
    logger.info({ actorId: req.user!.id, schoolId, userId }, "manager named co-manager");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school add manager failed");
  }
});

/** DELETE /school/:schoolId/managers/:userId — end someone's managing (never the last). */
router.delete("/school/:schoolId/managers/:userId", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const userId = uuidParam(req, "userId");
    await db.transaction(async tx => {
      await lockAsManager(tx, req, schoolId);
      if (!(await isManagerOf(userId, schoolId, tx))) throw new SchoolRuleError(404, "Not found");
      if ((await managerCount(tx, schoolId)) <= 1) throw new SchoolRuleError(409, "A school needs at least one manager");
      await tx.delete(schoolStaff).where(and(eq(schoolStaff.schoolId, schoolId), eq(schoolStaff.userId, userId)));
    });
    logger.info({ actorId: req.user!.id, schoolId, userId }, "manager removed co-manager");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school remove manager failed");
  }
});

/** GET /school/:schoolId/code — the code to share (made now if missing). */
router.get("/school/:schoolId/code", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    res.json({ code: await db.transaction(tx => ensureJoinCode(tx, schoolId)) });
  } catch (err) {
    refuse(res, err, "school code read failed");
  }
});

/** POST /school/:schoolId/code — a new code; the old one stops working at once. */
router.post("/school/:schoolId/code", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const code = await db.transaction(async tx => {
      await lockAsManager(tx, req, schoolId);
      return rotateJoinCode(tx, schoolId);
    });
    logger.info({ actorId: req.user!.id, schoolId }, "school code rotated");
    res.json({ code });
  } catch (err) {
    refuse(res, err, "school code rotate failed");
  }
});

export default router;
