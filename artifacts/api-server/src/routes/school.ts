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
import { eq } from "drizzle-orm";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { normalizeSchoolCode } from "../lib/schoolCode.js";
import { SchoolRuleError, lockSchool, managerCount, setTeacherSchool, isManagerOf } from "../lib/schoolMembership.js";

const router = Router();

// Scoped to this router's own path — a bare `router.use(mw)` here would guard
// every router mounted after it. routes/__tests__/mountOrder.test.ts asserts it.
router.use("/school", authMiddleware, requireRole(...TEACHER_ROLES));

function refuse(res: import("express").Response, err: unknown, what: string): void {
  if (err instanceof SchoolRuleError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  logger.error({ err }, what);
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
    res.json({ school: school ?? null, pending: await pendingOf(uid), managesSchoolIds: staff.map(s => s.schoolId) });
  } catch (err) {
    refuse(res, err, "school me failed");
  }
});

/** POST /school/join { code } — ask to join; a manager approves. */
router.post("/school/join", async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role !== "teacher") throw new SchoolRuleError(403, "Only a teacher can join a school");
    const code = normalizeSchoolCode((req.body as { code?: unknown } | undefined)?.code);
    if (!code) throw new SchoolRuleError(400, "That is not a school code");
    const uid = req.user!.id;

    const outcome = await db.transaction(async tx => {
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
      if (open) return "same" as const;
      // teacher_id is unique: a concurrent identical request inserts nothing here.
      const inserted = await tx
        .insert(schoolJoinRequests)
        .values({ schoolId: school.id, teacherId: uid })
        .onConflictDoNothing()
        .returning({ id: schoolJoinRequests.id });
      if (inserted.length > 0) return "created" as const;
      const [now] = await tx
        .select({ schoolId: schoolJoinRequests.schoolId })
        .from(schoolJoinRequests)
        .where(eq(schoolJoinRequests.teacherId, uid))
        .limit(1);
      if (now && now.schoolId !== school.id) throw new SchoolRuleError(409, "Cancel your request to the other school first");
      return "same" as const;
    });

    logger.info({ actorId: uid, outcome }, "school join requested");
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

export default router;
