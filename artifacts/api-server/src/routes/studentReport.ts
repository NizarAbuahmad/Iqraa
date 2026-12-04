/**
 * The whole-student report: marks, per-lesson understanding and five
 * teacher-rated skills for one student, plus the class grid that rates them.
 * Teacher-only in phase 1 — see docs/superpowers/specs/2026-12-04-student-report-design.md.
 *
 * Mounted at the root of /api, so nothing here is a bare `router.use`: each
 * route carries its own guards. Every refusal is the same 404 for the reason
 * routes/roster.ts gives: "exists but not yours" must not be distinguishable.
 */
import { Router } from "express";
import { getObjectiveById } from "@workspace/curriculum";
import { parseSemesterParam, type StudentReport } from "@workspace/student-report";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { requireRosterConsent } from "../lib/rosterConsent.js";
import { findLiveClass } from "../lib/classOwnership.js";
import { isUuid } from "../lib/classResource.ts";
import { logger } from "../lib/logger.js";
import {
  marksForSemester,
  responsibilityHint,
  understandingForLessons,
  type LessonInfo,
} from "../lib/studentReport.ts";
import {
  findClassStudent,
  loadDefaultBands,
  loadEvidence,
  loadHomeworkRows,
  loadNote,
  loadOverrides,
  loadRatings,
  loadSupporting,
} from "../lib/studentReportData.ts";

const router = Router();

const guards = [authMiddleware, requireRole(...TEACHER_ROLES), requireRosterConsent];

type Res = Parameters<Parameters<typeof router.get>[1]>[1];

function fail(res: Res, err: unknown, action: string): void {
  logger.error({ err }, `${action} failed`);
  res.status(500).json({ error: `Failed to ${action}` });
}

/** How the catalog describes an objective: the lesson it belongs to, never a title match. */
const describeObjective = (objectiveId: string): LessonInfo | null => {
  const o = getObjectiveById(objectiveId);
  return o
    ? { titleAr: o.descriptionAr || o.description, lessonId: o.lessonId, lessonTitleAr: o.lessonTitleAr || o.lessonTitle }
    : null;
};

router.get("/classes/:id/students/:studentId/report", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const studentId = req.params["studentId"] as string;
    const teacherId = req.user!.id;
    const now = new Date();

    const semester = parseSemesterParam(req.query["semester"], now);
    if (semester === null) {
      res.status(400).json({ error: "semester must be 1 or 2" });
      return;
    }
    if (!isUuid(classId) || !isUuid(studentId)) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    const group = await findLiveClass(classId, teacherId);
    if (!group) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    const student = await findClassStudent(classId, studentId, teacherId);
    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    const [evidence, overrides, supporting, bands, homeworkByStudent, ratingsByStudent, note] = await Promise.all([
      loadEvidence(classId, studentId),
      loadOverrides(studentId, teacherId),
      loadSupporting(studentId),
      loadDefaultBands(),
      loadHomeworkRows(classId, [studentId]),
      loadRatings(classId, semester, [studentId]),
      loadNote(classId, studentId, semester),
    ]);

    const body: StudentReport = {
      student,
      className: group.nameAr || group.name,
      semester,
      marks: marksForSemester(evidence, semester, bands),
      understanding: { lessons: understandingForLessons(evidence, describeObjective, overrides, bands, supporting) },
      skills: {
        ratings: ratingsByStudent.get(studentId) ?? {},
        responsibility: responsibilityHint(homeworkByStudent.get(studentId) ?? [], semester, now),
      },
      note,
    };
    res.json(body);
  } catch (err) {
    fail(res, err, "load the student report");
  }
});

export default router;
