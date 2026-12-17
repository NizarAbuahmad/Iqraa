/**
 * «هدف الصف», the teacher's side: set or clear the class's weekly target and read this week and last week.
 * The student's side is routes/studentClassGoals.ts. Only the target is stored (`class_groups.homework_goal_percent`);
 * every week is computed (lib/classGoalCounts.ts, modules/homework/classGoal.ts).
 *
 * The guards are on the routes: these paths live under `/classes`, which the roster router already guards, and an
 * extra router-level `use("/classes")` here would be the unscoped middleware CLAUDE.md warns about. The PUT
 * therefore inherits the `/classes` write consent gate (403 `roster_consent_required` for a teacher who has not
 * attested); the GET does not, because `requireRosterConsent` lets reads through.
 */
import { Router } from "express";
import { db, classGroups } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { findLiveClass } from "../lib/classOwnership.js";
import { weekCounts } from "../lib/classGoalCounts.ts";
import { logger } from "../lib/logger";
import { parseGoalBody, previousWeek, teacherView, weekStartOf } from "../modules/homework/classGoal.ts";

const router = Router();
const NO_CLASS = { error: "Class not found" } as const;

async function viewOf(classId: string, target: number | null) {
  const thisWeek = weekStartOf(new Date());
  const [a, b] = await Promise.all([weekCounts(db, classId, thisWeek), weekCounts(db, classId, previousWeek(thisWeek))]);
  return teacherView(target, a, b);
}

router.get("/classes/:id/homework-goal", authMiddleware, requireRole(...TEACHER_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    const klass = await findLiveClass(String(req.params["id"]), req.user!.id);
    if (!klass) {
      res.status(404).json(NO_CLASS);
      return;
    }
    res.json(await viewOf(klass.id, klass.homeworkGoalPercent));
  } catch (err) {
    logger.error({ err }, "class goal read failed");
    res.status(500).json({ error: "Failed to load the class goal" });
  }
});

router.put("/classes/:id/homework-goal", authMiddleware, requireRole(...TEACHER_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    const klass = await findLiveClass(String(req.params["id"]), req.user!.id);
    if (!klass) {
      res.status(404).json(NO_CLASS);
      return;
    }
    const parsed = parseGoalBody(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error, code: "invalid" });
      return;
    }
    await db
      .update(classGroups)
      .set({ homeworkGoalPercent: parsed.percent })
      .where(and(eq(classGroups.id, klass.id), eq(classGroups.teacherId, req.user!.id)));
    res.json(await viewOf(klass.id, parsed.percent));
  } catch (err) {
    logger.error({ err }, "class goal save failed");
    res.status(500).json({ error: "Failed to save the class goal" });
  }
});

export default router;
