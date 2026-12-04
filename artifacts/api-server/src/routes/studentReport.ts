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
import {
  isSkillKey,
  parseNoteBody,
  parseRatingBody,
  parseSemesterParam,
  type SkillGrid,
  type StudentReport,
} from "@workspace/student-report";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { requireRosterConsent } from "../lib/rosterConsent.js";
import { findLiveClass } from "../lib/classOwnership.js";
import { isUuid } from "../lib/classResource.ts";
import { logger } from "../lib/logger.js";
import { studentIdsWithSelfAccount } from "../lib/familyAccess.ts";
import {
  marksForSemester,
  responsibilityHint,
  understandingForLessons,
  type LessonInfo,
} from "../lib/studentReport.ts";
import {
  findClassStudent,
  listClassStudents,
  loadDefaultBands,
  loadEvidence,
  loadHomeworkRows,
  loadNote,
  loadOverrides,
  loadRatings,
  loadSupporting,
  saveNote,
  saveRating,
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

    const [evidence, overrides, supporting, bands, homeworkByStudent, ratingsByStudent, note, withAccount] = await Promise.all([
      loadEvidence(classId, studentId),
      loadOverrides(studentId, teacherId),
      loadSupporting(studentId),
      loadDefaultBands(),
      loadHomeworkRows(classId, [studentId]),
      loadRatings(classId, semester, [studentId]),
      loadNote(classId, studentId, semester),
      studentIdsWithSelfAccount([studentId]),
    ]);

    const body: StudentReport = {
      student,
      className: group.nameAr || group.name,
      semester,
      marks: marksForSemester(evidence, semester, bands),
      understanding: { lessons: understandingForLessons(evidence, describeObjective, overrides, bands, supporting) },
      skills: {
        ratings: ratingsByStudent.get(studentId) ?? {},
        responsibility: responsibilityHint(
          homeworkByStudent.get(studentId) ?? [],
          semester,
          now,
          withAccount.has(studentId),
        ),
      },
      note,
    };
    res.json(body);
  } catch (err) {
    fail(res, err, "load the student report");
  }
});

router.get("/classes/:id/skill-ratings", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const classId = req.params["id"] as string;
    const teacherId = req.user!.id;
    const now = new Date();
    const semester = parseSemesterParam(req.query["semester"], now);
    if (semester === null) {
      res.status(400).json({ error: "semester must be 1 or 2" });
      return;
    }
    if (!isUuid(classId) || !(await findLiveClass(classId, teacherId))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    const members = await listClassStudents(classId, teacherId);
    const ids = members.map(m => m.id);
    const [ratings, homework, withAccount] = await Promise.all([
      loadRatings(classId, semester, ids),
      loadHomeworkRows(classId, ids),
      // Only a row with a student account can tick homework: the rest are never late or missing.
      studentIdsWithSelfAccount(ids),
    ]);
    const body: SkillGrid = {
      semester,
      students: members.map(m => ({
        studentId: m.id,
        displayName: m.displayName,
        ratings: ratings.get(m.id) ?? {},
        responsibility: responsibilityHint(homework.get(m.id) ?? [], semester, now, withAccount.has(m.id)),
      })),
    };
    res.json(body);
  } catch (err) {
    fail(res, err, "load the skill grid");
  }
});

/** The class and the student, or the one 404. Writes and reads use the same check. */
async function ownedStudent(req: AuthenticatedRequest) {
  const classId = req.params["id"] as string;
  const studentId = req.params["studentId"] as string;
  const teacherId = req.user!.id;
  if (!isUuid(classId) || !isUuid(studentId)) return null;
  if (!(await findLiveClass(classId, teacherId))) return null;
  const student = await findClassStudent(classId, studentId, teacherId);
  return student ? { classId, studentId, teacherId } : null;
}

router.put("/classes/:id/students/:studentId/skill-ratings/:skill", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const skill = req.params["skill"];
    const parsed = parseRatingBody(req.body);
    // Ownership is checked before the body only so every route answers a stranger the same way (404 first);
    // validating the body depends on nothing the resource holds, so either order would leak nothing.
    const owned = await ownedStudent(req);
    if (!owned) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    if (!isSkillKey(skill)) {
      res.status(400).json({ error: "Unknown skill" });
      return;
    }
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    await saveRating(owned.classId, owned.studentId, parsed.value.semester, skill, parsed.value.level, owned.teacherId);
    res.json({ ok: true, skill, semester: parsed.value.semester, level: parsed.value.level });
  } catch (err) {
    fail(res, err, "save the rating");
  }
});

router.put("/classes/:id/students/:studentId/report-note", ...guards, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseNoteBody(req.body);
    const owned = await ownedStudent(req);
    if (!owned) {
      res.status(404).json({ error: "Student not found" });
      return;
    }
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    await saveNote(owned.classId, owned.studentId, parsed.value.semester, parsed.value.note, owned.teacherId);
    res.json({ ok: true, semester: parsed.value.semester, note: parsed.value.note });
  } catch (err) {
    fail(res, err, "save the note");
  }
});

export default router;
