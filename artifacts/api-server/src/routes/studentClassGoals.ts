/**
 * «هدف الصف», the student's side: for each live class the account's own roster rows sit in that has a goal and at
 * least `CLASS_GOAL_MIN_STUDENTS` counted students, the target and this and last week's PERCENT. No counts, no
 * names, no roster ids — a class this small or this visible must not point at a child.
 *
 * `systemDb` on purpose, and the file is pinned in systemDbFiles.test.ts: the percentage is made of the OTHER
 * students' completions, which a student's own identity cannot read (row-level security would not error, it would
 * return fewer rows and the bar would quietly read low). The class ids it queries come only from the account's own
 * `self` links, resolved first; only the aggregate leaves this file.
 */
import { Router } from "express";
import { systemDb, classGroups, classMemberships } from "@workspace/db";
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { authMiddleware, requireRole, type AuthenticatedRequest } from "../middlewares/auth.js";
import { studentAccountsEnabled } from "../lib/features.js";
import { selfLinkedStudentIds } from "../lib/familyAccess.ts";
import { weekCounts } from "../lib/classGoalCounts.ts";
import { logger } from "../lib/logger";
import { previousWeek, studentView, weekStartOf } from "../modules/homework/classGoal.ts";

const router = Router();

router.use("/student/class-goals", authMiddleware, requireRole("student"));

router.get("/student/class-goals", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({ code: "student_accounts_disabled", error: "Parent and student accounts are not available yet." });
      return;
    }
    const own = await selfLinkedStudentIds(req.user!.id);
    if (own.length === 0) {
      res.json({ goals: [] });
      return;
    }
    const classes = await systemDb
      .selectDistinct({ id: classGroups.id, name: classGroups.name, nameAr: classGroups.nameAr, target: classGroups.homeworkGoalPercent })
      .from(classMemberships)
      .innerJoin(classGroups, eq(classGroups.id, classMemberships.classGroupId))
      .where(and(inArray(classMemberships.studentId, own), isNull(classGroups.archivedAt), isNotNull(classGroups.homeworkGoalPercent)))
      .orderBy(asc(classGroups.name));

    const thisWeek = weekStartOf(new Date());
    const goals = [];
    for (const c of classes) {
      const [a, b] = await Promise.all([weekCounts(systemDb, c.id, thisWeek), weekCounts(systemDb, c.id, previousWeek(thisWeek))]);
      const view = studentView(c.target!, a, b, a.trackable);
      if (view) goals.push({ classGroupId: c.id, name: c.name, nameAr: c.nameAr, ...view });
    }
    res.json({ goals });
  } catch (err) {
    logger.error({ err }, "student class goals failed");
    res.status(500).json({ error: "Failed to load your class goal" });
  }
});

export default router;
