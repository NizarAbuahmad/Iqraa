/**
 * «اختباراتي»: the exams a signed-in student has, and what each one says.
 *
 * Until this route the share link was the only way into an exam, and a
 * result was visible only on the hand-in screen of that one sitting. A
 * student who closed the tab had no way back to either.
 *
 * Which exams: every published or closed exam set to a class the student
 * sits in, plus any exam the student already holds a sitting on — a paper
 * the teacher typed in for them, or one from a class they have since left.
 * "The student" is every roster row this account is `self`-linked to; an
 * account can be linked in more than one teacher's class.
 *
 * What each row says is decided by `studentExamRow`, which is the part that
 * is tested: links only while `/take/:code` would admit them, results only
 * when `/take/attempt/result` would release them.
 *
 * Path-scoped guard, like every other router here — see `mountOrder.test.ts`.
 */
import { Router } from "express";
import {
  db,
  attemptAnswers,
  attemptQuestionGrades,
  attemptResults,
  attemptRetakes,
  attempts,
  classGroups,
  classMemberships,
  evaluationQuestions,
  evaluations,
  masteryOverrides,
  rosterLinks,
  students,
} from "@workspace/db";
import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { lessonIdsForObjectiveIds } from "@workspace/curriculum";
import { authMiddleware, requireRole, type AuthenticatedRequest } from "../middlewares/auth.js";
import { masteryGateEnabled, studentAccountsEnabled } from "../lib/features.js";
import { logger } from "../lib/logger";
import { isSchemaMissing } from "../lib/schemaMissing.js";
import { studentGradeIds } from "../lib/studentGrades.ts";
import {
  MASTERY_PASS_PERCENT,
  quizLessonIds,
  studentLessonProgress,
  withUnlocks,
} from "../modules/assessment/lessonProgress.ts";
import { audioKeysForAttempt, deleteAttemptAudio } from "../lib/attemptAudio.ts";
import { retakeDecision } from "../modules/assessment/retake.ts";
import { examVisibleTo } from "../modules/assessment/audience.ts";
import { notReadinessPaper } from "../modules/assessment/readinessFilter.ts";
import { assignedStudentsByEvaluation } from "../lib/evaluationAudience.ts";
import { guardianLinkedStudents, selfLinkedStudentIds } from "../lib/familyAccess.ts";
import { paperExamIdsFromFlags } from "../modules/assessment/paperExam.ts";
import {
  feedbackItems,
  feedbackReady,
  reviewItems,
  rescueLessons,
  studentReviewReady,
  type ReviewQuestion,
} from "../modules/assessment/answerReview.ts";
import { groupChildren } from "../modules/family/children.ts";
import {
  guardianExamRow,
  sortStudentExams,
  studentExamRow,
  type ResultForStudent,
  type SittingForStudent,
  type StudentExamRow,
} from "../modules/assessment/studentExams.ts";

const router = Router();

router.use("/student", authMiddleware, requireRole("student"));
router.use("/parent", authMiddleware, requireRole("parent"));

interface RetakeCandidate {
  attemptId: string;
  evaluationId: string;
  studentId: string;
  shareCode: string | null;
  decision: ReturnType<typeof retakeDecision>;
  failedPercent: unknown;
}

/**
 * Every submitted sitting these roster rows hold, each with the verdict on
 * whether it may be thrown away for a retake. Shared by `/student/progress`
 * (which lists the eligible ones) and the retake route (which acts on one),
 * so "may retake" is decided in exactly one place. Throws a missing-table
 * error if `attempt_retakes` has not been pushed; callers decide what that means.
 */
async function loadRetakeCandidates(studentIds: string[], now: Date): Promise<RetakeCandidate[]> {
  if (studentIds.length === 0) return [];
  const sittings = await db
    .select({
      attemptId: attempts.id,
      evaluationId: attempts.evaluationId,
      studentId: attempts.studentId,
      source: attempts.source,
      submittedAt: attempts.submittedAt,
      percent: attemptResults.percent,
      isProvisional: attemptResults.isProvisional,
      objectiveIds: evaluations.objectiveIds,
      status: evaluations.status,
      released: evaluations.releaseResultsToStudent,
      instantFeedback: evaluations.instantFeedback,
      shareCode: evaluations.shareCode,
      shareCodeExpiresAt: evaluations.shareCodeExpiresAt,
    })
    .from(attempts)
    .innerJoin(evaluations, eq(evaluations.id, attempts.evaluationId))
    .leftJoin(attemptResults, eq(attemptResults.attemptId, attempts.id))
    .where(and(inArray(attempts.studentId, studentIds), isNotNull(attempts.submittedAt), notReadinessPaper));

  const used = await db
    .select({
      evaluationId: attemptRetakes.evaluationId,
      studentId: attemptRetakes.studentId,
      n: sql<number>`count(*)::int`,
    })
    .from(attemptRetakes)
    .where(inArray(attemptRetakes.studentId, studentIds))
    .groupBy(attemptRetakes.evaluationId, attemptRetakes.studentId);
  const usedBy = new Map(used.map(u => [`${u.evaluationId}:${u.studentId}`, u.n]));

  return sittings.map(s => ({
    attemptId: s.attemptId,
    evaluationId: s.evaluationId,
    studentId: s.studentId,
    shareCode: s.shareCode,
    failedPercent: s.percent,
    decision: retakeDecision({
      submitted: s.submittedAt !== null,
      studentSitting: s.source === "student_link",
      released: s.released,
      // No result row means grading never ran; treat it as not final.
      isProvisional: s.isProvisional ?? true,
      percent: s.percent,
      threshold: MASTERY_PASS_PERCENT,
      retakesUsed: usedBy.get(`${s.evaluationId}:${s.studentId}`) ?? 0,
      singleLesson: lessonIdsForObjectiveIds(s.objectiveIds).length === 1,
      open: s.status === "published" && (!s.shareCodeExpiresAt || s.shareCodeExpiresAt.getTime() > now.getTime()),
      instantFeedback: s.instantFeedback,
    }),
  }));
}

/** How far a sitting has got, so a duplicate keeps the more advanced one. */
function progress(s: { submittedAt: Date | null }): number {
  return s.submittedAt ? 1 : 0;
}

/**
 * The grades this student is in, so the library and the curriculum browser
 * open on theirs rather than on the first grade in the catalog. Same live
 * rows as the exam list: self-linked, not archived, live classes only.
 */
router.get("/student/grades", async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select({ studentGradeId: students.gradeId, classGradeId: classGroups.gradeId })
      .from(rosterLinks)
      .innerJoin(students, eq(students.id, rosterLinks.studentId))
      .leftJoin(classMemberships, eq(classMemberships.studentId, students.id))
      .leftJoin(classGroups, and(eq(classGroups.id, classMemberships.classGroupId), isNull(classGroups.archivedAt)))
      .where(and(eq(rosterLinks.userId, req.user!.id), eq(rosterLinks.relation, "self"), isNull(students.archivedAt)));
    res.json({ gradeIds: studentGradeIds(rows) });
  } catch (err) {
    logger.error({ err }, "student grades failed");
    res.status(500).json({ error: "Failed to load your grade" });
  }
});

/**
 * Every exam a set of roster rows has, as rows the list can render. One
 * function for both lists, so a student and their parent can never disagree
 * about what is released.
 */
async function examRowsFor(studentIds: string[]): Promise<StudentExamRow[]> {
  // Live classes only: an archived class's exams are over, and any sitting
  // the student holds on one still comes back through `held` below.
  const memberships = await db
    .select({ classGroupId: classMemberships.classGroupId })
    .from(classMemberships)
    .innerJoin(classGroups, eq(classGroups.id, classMemberships.classGroupId))
    .where(and(inArray(classMemberships.studentId, studentIds), isNull(classGroups.archivedAt)));
  const classIds = [...new Set(memberships.map(m => m.classGroupId))];

  const held = await db
    .select({
      id: attempts.id,
      evaluationId: attempts.evaluationId,
      status: attempts.status,
      source: attempts.source,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
    })
    .from(attempts)
    .where(inArray(attempts.studentId, studentIds));
  const heldEvaluationIds = [...new Set(held.map(a => a.evaluationId))];

  const setForClass = classIds.length
    ? and(inArray(evaluations.classGroupId, classIds), inArray(evaluations.status, ["published", "closed"]))
    : undefined;
  const alreadyHeld = heldEvaluationIds.length ? inArray(evaluations.id, heldEvaluationIds) : undefined;
  const where = setForClass && alreadyHeld ? or(setForClass, alreadyHeld) : (setForClass ?? alreadyHeld);
  if (!where) return [];

  const exams = await db
    .select({
      id: evaluations.id,
      title: evaluations.title,
      titleAr: evaluations.titleAr,
      subjectId: evaluations.subjectId,
      gradeId: evaluations.gradeId,
      status: evaluations.status,
      shareCode: evaluations.shareCode,
      shareCodeExpiresAt: evaluations.shareCodeExpiresAt,
      timeLimitMin: evaluations.timeLimitMin,
      totalMarks: evaluations.totalMarks,
      releaseResultsToStudent: evaluations.releaseResultsToStudent,
      showSolutionsToStudent: evaluations.showSolutionsToStudent,
      instantFeedback: evaluations.instantFeedback,
      publishedAt: evaluations.publishedAt,
      closedAt: evaluations.closedAt,
      examDate: evaluations.examDate,
      examTime: evaluations.examTime,
    })
    .from(evaluations)
    // A readiness check is the teacher's alone (readinessFilter.ts).
    .where(and(where, notReadinessPaper));

  // A group check is listed only for its students (support groups); a sitting
  // the student already holds keeps it listed whatever the group.
  const assignedByExam = await assignedStudentsByEvaluation(exams.map(e => e.id));
  const heldIds = new Set(heldEvaluationIds);
  const visibleExams = exams.filter(e => examVisibleTo(assignedByExam.get(e.id), studentIds, heldIds.has(e.id)));

  // "Paper" is the question shape (paperExam.ts), not a column: an exam whose
  // every live question is a paper question is sat in class and has no link.
  // The flag is `isPaperQuestion`'s rule in SQL — a manually marked question
  // with an empty body — so the (possibly large) body itself never leaves the
  // database just to be tested for emptiness on every focus of the list.
  const paperIds = visibleExams.length
    ? paperExamIdsFromFlags(
        await db
          .select({
            evaluationId: evaluationQuestions.evaluationId,
            isPaper: sql<boolean>`(${evaluationQuestions.gradingMode} = 'manual' AND ${evaluationQuestions.body} = '{}'::jsonb)`.as("is_paper"),
          })
          .from(evaluationQuestions)
          .where(and(inArray(evaluationQuestions.evaluationId, visibleExams.map(e => e.id)), isNull(evaluationQuestions.deletedAt))),
      )
    : new Set<string>();

  // One sitting per student per exam is a database rule, but an account
  // linked to two roster rows could in principle hold one through each.
  // Keep the one that got further.
  const sittingByExam = new Map<string, (typeof held)[number]>();
  for (const a of held) {
    const prev = sittingByExam.get(a.evaluationId);
    if (!prev || progress(a) > progress(prev)) sittingByExam.set(a.evaluationId, a);
  }

  const attemptIds = [...sittingByExam.values()].filter(a => a.submittedAt).map(a => a.id);
  const results = attemptIds.length
    ? await db.select().from(attemptResults).where(inArray(attemptResults.attemptId, attemptIds))
    : [];
  const resultByAttempt = new Map(results.map(r => [r.attemptId, r]));

  const now = new Date();
  const rows = visibleExams
    .map(exam => {
      const sitting = sittingByExam.get(exam.id) ?? null;
      const result = sitting ? (resultByAttempt.get(sitting.id) ?? null) : null;
      return studentExamRow(
        { ...exam, paper: paperIds.has(exam.id) },
        sitting as SittingForStudent | null,
        result as ResultForStudent | null,
        now,
      );
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return sortStudentExams(rows);
}

router.get("/student/exams", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not available yet.",
      });
      return;
    }

    const studentIds = await selfLinkedStudentIds(req.user!.id);
    if (studentIds.length === 0) {
      res.json({ exams: [] });
      return;
    }

    res.json({ exams: await examRowsFor(studentIds) });
  } catch (err) {
    logger.error({ err }, "student exam list failed");
    res.status(500).json({ error: "Failed to load your exams" });
  }
});

/**
 * The lessons this student has passed, for the mastery gate.
 *
 * Reports `enabled: false` (and nothing else) until `MASTERY_GATE=true`, so a
 * client that asks before the pilot starts locks nothing. Only lesson ids come
 * back, never marks, and nothing about a paper the teacher has not released
 * (`releaseResultsToStudent`): until then its lesson is in `awaitingLessonIds`
 * — handed in, waiting for the teacher — and is neither passed nor offered a
 * retake. What counts is `studentLessonProgress` and `retakeDecision`.
 */
router.get("/student/progress", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not available yet.",
      });
      return;
    }
    if (!masteryGateEnabled()) {
      res.json({
        enabled: false,
        passedLessonIds: [],
        awaitingLessonIds: [],
        quizLessonIds: [],
        retakeEvaluationIds: [],
        threshold: MASTERY_PASS_PERCENT,
      });
      return;
    }

    const studentIds = await selfLinkedStudentIds(req.user!.id);

    // Quizzes the student could sit right now: published, link not expired,
    // set to a live class they are in. Closed or expired ones hold nobody back.
    const classIds = studentIds.length
      ? (
          await db
            .select({ classGroupId: classMemberships.classGroupId })
            .from(classMemberships)
            .innerJoin(classGroups, eq(classGroups.id, classMemberships.classGroupId))
            .where(and(inArray(classMemberships.studentId, studentIds), isNull(classGroups.archivedAt)))
        ).map(m => m.classGroupId)
      : [];
    const now = new Date();
    const openExamRows = classIds.length
      ? (
          await db
            .select({
              id: evaluations.id,
              objectiveIds: evaluations.objectiveIds,
              shareCodeExpiresAt: evaluations.shareCodeExpiresAt,
            })
            .from(evaluations)
            .where(
              and(
                inArray(evaluations.classGroupId, [...new Set(classIds)]),
                eq(evaluations.status, "published"),
                notReadinessPaper,
              ),
            )
        ).filter(e => !e.shareCodeExpiresAt || e.shareCodeExpiresAt.getTime() > now.getTime())
      : [];
    // A group check never holds back a student outside the group.
    const openAssigned = await assignedStudentsByEvaluation(openExamRows.map(e => e.id));
    const openExams = openExamRows.filter(e => examVisibleTo(openAssigned.get(e.id), studentIds, false));

    // Every handed-in sitting, graded or not: one with no result row yet is
    // still "waiting for your teacher", never passed.
    const sittings = studentIds.length
      ? (
          await db
            .select({
              objectiveIds: evaluations.objectiveIds,
              percent: attemptResults.percent,
              isProvisional: attemptResults.isProvisional,
              released: evaluations.releaseResultsToStudent,
            })
            .from(attempts)
            .leftJoin(attemptResults, eq(attemptResults.attemptId, attempts.id))
            .innerJoin(evaluations, eq(evaluations.id, attempts.evaluationId))
            .where(and(inArray(attempts.studentId, studentIds), isNotNull(attempts.submittedAt), notReadinessPaper))
        ).map(s => ({ ...s, isProvisional: s.isProvisional ?? true }))
      : [];
    const lessons = studentLessonProgress(sittings, lessonIdsForObjectiveIds);

    // Which failed quizzes could be retaken. If `attempt_retakes` has not been
    // pushed yet, offer none rather than failing the whole gate.
    let retakeEvaluationIds: string[] = [];
    try {
      retakeEvaluationIds = (await loadRetakeCandidates(studentIds, now))
        .filter(c => c.decision.ok)
        .map(c => c.evaluationId);
    } catch (err) {
      if (!isSchemaMissing(err)) throw err;
      logger.error({ err }, "attempt_retakes is missing from this database; offering no retakes");
    }

    // Lessons a teacher has let this student through. If the table has not
    // been pushed yet there are none to count; the student just stays gated.
    let unlockedLessonIds: string[] = [];
    if (studentIds.length > 0) {
      try {
        unlockedLessonIds = (
          await db
            .select({ lessonId: masteryOverrides.lessonId })
            .from(masteryOverrides)
            .where(inArray(masteryOverrides.studentId, studentIds))
        ).map(o => o.lessonId);
      } catch (err) {
        if (!isSchemaMissing(err)) throw err;
        logger.error({ err }, "mastery_overrides is missing from this database; counting no unlocks");
      }
    }

    res.json({
      enabled: true,
      passedLessonIds: withUnlocks(lessons.passed, unlockedLessonIds),
      awaitingLessonIds: lessons.awaiting,
      quizLessonIds: quizLessonIds(openExams, lessonIdsForObjectiveIds),
      retakeEvaluationIds: [...new Set(retakeEvaluationIds)],
      threshold: MASTERY_PASS_PERCENT,
    });
  } catch (err) {
    logger.error({ err }, "student progress failed");
    res.status(500).json({ error: "Failed to load your progress" });
  }
});

/**
 * Throw away a failed lesson-quiz sitting so the student can sit it again.
 *
 * Deletes the `attempts` row (answers, grades and result go with it by
 * cascade) and records the discarded mark in `attempt_retakes`, so the next
 * `/take/:code/claim-self` starts a clean sitting through the ordinary path.
 * Whether it is allowed is `retakeDecision`; the refusal code is returned so
 * the app can say why. The delete and the record are one transaction, and the
 * delete is guarded on `submitted_at`, so two taps cannot both succeed.
 */
router.post("/student/exams/:evaluationId/retake", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not available yet.",
      });
      return;
    }
    if (!masteryGateEnabled()) {
      res.status(403).json({ code: "mastery_gate_disabled", error: "Retakes are not available." });
      return;
    }

    const studentIds = await selfLinkedStudentIds(req.user!.id);
    const evaluationId = req.params["evaluationId"] as string;
    const candidate = (await loadRetakeCandidates(studentIds, new Date())).find(
      c => c.evaluationId === evaluationId,
    );
    if (!candidate) {
      res.status(404).json({ code: "no_sitting", error: "You have no finished sitting on this exam." });
      return;
    }
    if (!candidate.decision.ok) {
      res.status(409).json({ code: candidate.decision.code, error: "This quiz cannot be retaken." });
      return;
    }

    const failedPercent = Number(candidate.failedPercent);
    // Read before the cascade removes the rows that name them, deleted after
    // commit — otherwise a minor's recordings stay in R2 with nothing pointing at them.
    const audioKeys = await audioKeysForAttempt(candidate.attemptId);
    const done = await db.transaction(async tx => {
      const removed = await tx
        .delete(attempts)
        .where(and(eq(attempts.id, candidate.attemptId), isNotNull(attempts.submittedAt)))
        .returning({ id: attempts.id });
      if (removed.length === 0) return false;
      await tx.insert(attemptRetakes).values({
        evaluationId: candidate.evaluationId,
        studentId: candidate.studentId,
        failedPercent: (Number.isFinite(failedPercent) ? failedPercent : 0).toFixed(2),
      });
      return true;
    });
    if (!done) {
      res.status(409).json({ code: "already_reset", error: "This sitting was already reset." });
      return;
    }
    await deleteAttemptAudio(audioKeys, { attemptId: candidate.attemptId, reason: "retake" });
    res.json({ ok: true, shareCode: candidate.shareCode });
  } catch (err) {
    if (isSchemaMissing(err)) {
      logger.error({ err }, "retake failed — attempt_retakes table is missing from this database");
      res.status(503).json({ code: "retakes_unavailable", error: "Retakes are not set up on this server yet." });
      return;
    }
    logger.error({ err }, "student retake failed");
    res.status(500).json({ error: "Failed to reset this quiz" });
  }
});

/**
 * «راجع إجاباتك»: the paper this student sat, each question with their answer,
 * the correct one and any worked steps — only once `studentReviewReady` holds
 * (see modules/assessment/answerReview.ts). Anything short of that is the same
 * 404 as "no sitting", so the route says nothing about how far along the
 * teacher is.
 */
router.get("/student/exams/:evaluationId/review", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not available yet.",
      });
      return;
    }
    const studentIds = await selfLinkedStudentIds(req.user!.id);
    const evaluationId = req.params["evaluationId"] as string;
    const notReady = () => {
      res.status(404).json({ code: "no_review", error: "There is no answer review for this exam." });
    };
    if (studentIds.length === 0) {
      notReady();
      return;
    }

    const [row] = await db
      .select({ attempt: attempts, evaluation: evaluations, result: attemptResults })
      .from(attempts)
      .innerJoin(evaluations, eq(evaluations.id, attempts.evaluationId))
      .leftJoin(attemptResults, eq(attemptResults.attemptId, attempts.id))
      .where(
        and(
          eq(attempts.evaluationId, evaluationId),
          inArray(attempts.studentId, studentIds),
          isNotNull(attempts.submittedAt),
          notReadinessPaper,
        ),
      )
      .limit(1);
    if (!row) {
      notReady();
      return;
    }
    // The full review (with the answers) wins; short of it, an exam with
    // «تغذية راجعة فورية» on shows right and wrong only — `feedbackItems`
    // carries no answer key, so nothing here depends on the exam being closed.
    const full = studentReviewReady({
      status: row.evaluation.status,
      released: row.evaluation.releaseResultsToStudent,
      solutionsShown: row.evaluation.showSolutionsToStudent,
      result: row.result ?? undefined,
    });
    const feedback =
      !full &&
      feedbackReady({
        instantFeedback: row.evaluation.instantFeedback,
        released: row.evaluation.releaseResultsToStudent,
        submitted: true,
      });
    if (!full && !feedback) {
      notReady();
      return;
    }

    const snapshot = (row.attempt.questionSnapshot as ReviewQuestion[]) ?? [];
    const [answers, grades, live] = await Promise.all([
      db.select().from(attemptAnswers).where(eq(attemptAnswers.attemptId, row.attempt.id)),
      db.select().from(attemptQuestionGrades).where(eq(attemptQuestionGrades.attemptId, row.attempt.id)),
      snapshot.length
        ? db
            .select({ id: evaluationQuestions.id, workedSteps: evaluationQuestions.workedSteps })
            .from(evaluationQuestions)
            .where(inArray(evaluationQuestions.id, snapshot.map(q => q.id)))
        : Promise.resolve([]),
    ]);

    const input = {
      snapshot,
      answers,
      grades,
      stepsById: new Map(live.map(q => [q.id, q.workedSteps])),
      isAr: row.evaluation.language !== "en",
    };
    const items = full ? reviewItems(input) : feedbackItems({ ...input, attemptId: row.attempt.id });

    res.json({
      evaluationId,
      title: row.evaluation.title,
      titleAr: row.evaluation.titleAr,
      subjectId: row.evaluation.subjectId,
      // "feedback": right and wrong only, the answers come once the exam closes.
      mode: full ? "full" : "feedback",
      items,
      // «أنقذ أخطاءك»: the lessons behind the questions missed, a lesson id and a
      // count each. Right and wrong is all the feedback mode shows too, so it
      // needs no gate of its own and gives nothing the items do not.
      rescue: rescueLessons(items, snapshot, objectiveId => lessonIdsForObjectiveIds([objectiveId])[0]),
    });
  } catch (err) {
    logger.error({ err }, "student answer review failed");
    res.status(500).json({ error: "Failed to load the answer review" });
  }
});

/**
 * A parent's view of the same lists, one per child: every roster row this
 * account is `guardian`-linked to, each entry carrying `key`, the
 * `groupChildren` key of its child (rows of one child under two teachers share
 * it). Results follow the student's release rule
 * exactly (`examRowsFor` → `studentExamRow`), so a parent sees a mark when —
 * and only when — the child can; no row carries the exam link.
 */
router.get("/parent/exams", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({
        code: "student_accounts_disabled",
        error: "Parent and student accounts are not available yet.",
      });
      return;
    }

    const links = await guardianLinkedStudents(req.user!.id);
    // One entry per roster row, as before, each labelled with its child's key —
    // the same grouping /parent/homework and /parent/schedule use — so the
    // School tab can put a child's rows from two teachers under one name.
    const keyOf = new Map<string, string>();
    for (const child of groupChildren(links)) for (const studentId of child.studentIds) keyOf.set(studentId, child.key);

    const lists = await Promise.all(
      links.map(async child => ({
        key: keyOf.get(child.studentId) ?? child.studentId,
        studentId: child.studentId,
        displayName: child.displayName,
        exams: (await examRowsFor([child.studentId])).map(guardianExamRow),
      })),
    );
    res.json({ children: lists });
  } catch (err) {
    logger.error({ err }, "parent exam list failed");
    res.status(500).json({ error: "Failed to load your children's exams" });
  }
});

export default router;
