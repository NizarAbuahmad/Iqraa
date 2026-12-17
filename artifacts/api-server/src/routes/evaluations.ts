/**
 * Evaluation authoring.
 *
 * Curriculum scope is resolved server-side on every write. The client sends
 * objective ids; the server decides whether they exist and whether they belong
 * to the book being evaluated. Taking the client's word for it would make
 * "stay within the selected grade and curriculum" a request rather than a
 * constraint.
 */
import { Router, type Response } from "express";
import { createRateLimiter } from "../lib/rateLimit";
import { db } from "@workspace/db";
import {
  attemptResults,
  attempts,
  bankQuestions,
  classMemberships,
  evaluations,
  evaluationQuestions,
  levelScales,
  masteryOverrides,
  students,
} from "@workspace/db";
import type { Difficulty, QuestionType } from "@workspace/db";
import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  getBookById,
  getEvaluableBookIds,
  getObjectiveById,
  getObjectivesForBook,
  lessonIdsForObjectiveIds,
  objectivesAreWithinBook,
  resolveObjectiveIds,
} from "@workspace/curriculum";
import {
  authMiddleware,
  requireRole,
  TEACHER_ROLES,
  type AuthenticatedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger";
import { masteryGateEnabled, questionBankEnabled } from "../lib/features.js";
import { aiMetadataAfterEdit, bankRowToEvaluationValues } from "../modules/questionBank/toEvaluation.ts";
import { isSchemaMissing } from "../lib/schemaMissing.js";
import { resolveExamPatch } from "../lib/examDate.js";
import { passedLessonIds, unlockState } from "../modules/assessment/lessonProgress.ts";
import { findLiveClass } from "../lib/classOwnership.js";
import { isUuid } from "../lib/classResource.ts";
import { archiveDecision } from "../lib/evaluationArchive";
import {
  classChangeAllowed,
  inAudience,
} from "../modules/assessment/audience.ts";
import {
  assignedStudentsByEvaluation,
  evaluationAudience,
} from "../lib/evaluationAudience.ts";
import {
  bankContextFor,
  generateMockEvaluation,
  type GenerationResult,
} from "../modules/assessment/mockGenerator";
import { validateGenerated } from "../modules/assessment/validator";
import { inPaperOrder } from "../modules/assessment/paperOrder";
import { shuffleChoices } from "../modules/assessment/choiceOrder.ts";
import { fitToTotal, scaleRubric } from "../modules/assessment/marksTotal.ts";
import { FIRST_GRADE_DEFAULT_TYPES, evaluationTypesForGrade } from "@workspace/exam-paper";
import {
  contradictionWarning,
  contradictionWarningAr,
  verificationAfterEdit,
  verifyAnswerKeys,
} from "../modules/assessment/keyVerification.ts";
import * as notes from "../modules/assessment/generationNotes.ts";
import type { Note } from "../modules/assessment/generationNotes.ts";
import {
  assembleLivePaper,
  drawBookQuestions,
  isBookItemsLiveOn,
  bookItemsRecord,
  planBook,
  previousBookItemIds,
} from "../modules/assessment/bookQuestions.ts";
import { relateAnswerKey } from "../lib/mathVerifierClient.ts";
import { QUESTION_TYPES } from "../modules/assessment/questionTypes";
import { bodyAfterEdit } from "../modules/assessment/questionVisual.ts";
import {
  allocateQuestions,
  COMPETENCY_KEYS,
  competencyForBlooms,
  remainingQuota,
  type CompetencyKey,
} from "../modules/assessment/competency";
import { convertWorksheet, type ConvertResult } from "../modules/assessment/fromWorksheet.ts";
import { convertQuiz } from "../modules/assessment/fromQuiz.ts";
import { parseWorksheetRequest } from "../modules/assessment/worksheetRequest.ts";
import { parseQuizRequest } from "../modules/assessment/quizRequest.ts";
import { isPaperQuestion, parsePaperRows } from "../modules/assessment/paperExam";
import { partitionForRegeneration } from "../modules/assessment/regeneration";
import { aggregateClass, finishedAttempts } from "../modules/assessment/classInsights";
import { generateShareCode } from "../modules/assessment/studentView";
import {
  generateWithModel,
  generationPromptVersion,
  type LlmSupplied,
  paperIsMathematics,
  questionStem,
} from "../modules/assessment/llmGenerator";
import { OVERLAP_REJECT_ABOVE, overlapRatio, signatureLines } from "../lib/variation.ts";
import {
  AiBudgetExceededError,
  AiLiveModeOffError,
  AiUserQuotaExceededError,
  assertBudgetAvailable,
  assertLiveModeEnabled,
  assertUserQuotaAvailable,
  getGenerationModel,
  getPricing,
  isAiLiveModeOn,
  recordUsage,
} from "../lib/aiBudget.ts";
import { extractJSON } from "../lib/generationShape.ts";
import { DIAGNOSE_KIND, createDiagnoseSpendGate, isDiagnoseEnabled } from "../lib/diagnoseBudget.ts";
import { DIAGNOSE_PROMPT_VERSION } from "../lib/diagnosePrompts.ts";
import { estimateCostUsd } from "../lib/siteAskBudget.ts";
import { tallyClass } from "../modules/assessment/distractors";
import { loadDistractorSource } from "../modules/assessment/distractorData";
import { createDiagnoseCache, diagnoseObjective } from "../modules/assessment/diagnose";
import { diagnoseReply } from "../modules/assessment/diagnoseReply";
import { safeDistractors } from "../modules/assessment/distractorSafe";
import { groundingForObjectives } from "../lib/grounding.ts";
import { claimGeneration, releaseBeforeResponding } from "../lib/generationClaim.ts";
import { completeAi } from "../lib/aiComplete.ts";
import { recommendationsFor } from "../modules/assessment/recommend";
import { objectiveTitles } from "../lib/objectiveTitles.ts";
import {
  buildScanPrompt,
  parseNameRead,
  parseScanResponse,
  parseTotalRead,
  type ScannableQuestion,
} from "../modules/assessment/scanMarks.ts";
import { buildPaperScanPrompt, parsePaperScanResponse } from "../modules/assessment/scanPaper.ts";
import { checkScanImage, classScanGate, parsePaperScanBody } from "../modules/assessment/scanRequest.ts";
import { matchStudent, type RosterEntry } from "../modules/assessment/studentMatch.ts";
import type { ObjectiveScore } from "../modules/assessment/scoring";

import { findOrStartTeacherEntry } from "../lib/teacherEntry.ts";
import { savePaperTotals } from "../lib/paperTotals.ts";
import { parsePaperTotals, PAPER_TOTALS_REFUSAL } from "../modules/assessment/paperTotals.ts";
import { resultsReleaseDecision } from "../lib/resultsRelease.ts";
import {
  WORKED_STEPS_TOKENS,
  needsWorkedSteps,
  parseWorkedSteps,
  stepsProblemText,
  workedStepsPrompt,
  workedStepsSystemPrompt,
} from "../modules/assessment/workedSteps.ts";
import { correctAnswerText, instantFeedbackDecision, solutionsDecision } from "../modules/assessment/answerReview.ts";
import { isReadinessPaper } from "../modules/assessment/readinessFilter.ts";
import { announceResultsRelease } from "../lib/resultsReleaseNotify.ts";
import { pushWithin } from "../lib/pushWithin.ts";
import { applyInstantFeedback } from "../lib/instantFeedback.ts";
import { announceExamDate, announcePaperResults } from "../lib/familyPushEvents.ts";
import { isUniqueViolation } from "../lib/pgErrors.ts";
import { examDateNotice, publishNotice } from "../modules/notifications/examDateNotice.ts";
const router = Router();
// Path-scoped — see the note in roster.ts. Unscoped, this swallowed every
// request reaching it, including routes belonging to later routers.
// requireRole closes the gap where any authenticated user, not just a
// teacher, could author or read evaluations.
router.use("/evaluations", authMiddleware, requireRole(...TEACHER_ROLES));

// Burst ceiling on the one model-backed route here. /chat and /generate get
// theirs in routes/index.ts; this one was missed, so a loop could call the
// model as fast as it answered. Mounted after authMiddleware so it keys per
// user, not per school NAT address.
const aiLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  name: "ai-evaluation-generate",
  key: (req) => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

// The two scan routes below read photographs, so they are model calls. A class
// of 30–40 papers goes through the second one three at a time from the phone, so
// this is looser than the generator's ten a minute — but still a ceiling, and
// keyed per user like the rest.
const scanLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  name: "ai-scan-class",
  key: (req) => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

/** The same answers `POST /attempts/:id/scan-marks` gives, so a screen maps one set of codes. */
function respondScanError(res: Response, err: unknown, what: string): void {
  if (err instanceof AiUserQuotaExceededError) {
    res.status(429).json({ error: err.message, code: "user_quota_exceeded" });
    return;
  }
  if (err instanceof AiBudgetExceededError) {
    res.status(429).json({ error: err.message, code: "budget_exceeded" });
    return;
  }
  if (err instanceof AiLiveModeOffError) {
    res.status(503).json({ error: err.message, code: "live_mode_off" });
    return;
  }
  logger.error({ err }, what);
  res.status(502).json({
    error: "Could not read that photo. Nothing was changed — try again, or enter the marks by hand.",
    code: "scan_unavailable",
  });
}

const ALL_TYPES = Object.keys(QUESTION_TYPES) as QuestionType[];

/**
 * Types a model may not be asked to write.
 *
 * `read_aloud` needs an English passage at a controlled reading level, and the
 * prompt builder hands an uncontracted type to the model as `- <type>: {}` —
 * free rein. Asked for one, it would invent the passage, which is the "no
 * invented subject content" line every other generator here declines to cross,
 * and would put text nobody vetted in front of a class as a reading exercise.
 * Passages come from the curated external-resource manifest instead.
 *
 * `dictation` is the same failure in Arabic. Its key IS a spelling, so a model
 * that writes «هذة» for «هذه» ships a wrong answer to a whole class — and
 * unlike a maths key there is no verifier to catch it. The words come from the
 * curriculum spelling bank or from the teacher.
 *
 * Enforced server-side as well as hidden in the picker, because the picker is
 * a client and a stale one still gets a vote.
 */
const NOT_AI_GENERATABLE: readonly QuestionType[] = ["read_aloud", "dictation"];
const GENERATABLE_TYPES = ALL_TYPES.filter(t => !NOT_AI_GENERATABLE.includes(t));
const DIFFICULTIES: Difficulty[] = ["basic", "standard", "advanced"];
const MAX_QUESTIONS = 50;
/** The largest total a teacher may ask a paper to be out of. */
const MAX_TARGET_TOTAL = 200;

/**
 * How long a published exam's link stays open, from the most recent publish.
 *
 * A week: long enough that publishing on Sunday for a Thursday sitting needs no
 * thought, and that a teacher re-opening the paper to check a mark afterwards
 * still finds it live. Short enough that a photographed whiteboard stops being
 * a roster of minors within the same school week.
 *
 * `studentAttempt.ts` enforces it. Attempts already in progress are unaffected:
 * a student who has claimed a name holds a six-hour attempt token and never
 * touches the code again.
 */
const SHARE_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const trimmed = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** "This column still holds what the request read" — null included. */
const stillHolds = (col: AnyPgColumn, value: string | null) => sql`${col} IS NOT DISTINCT FROM ${value}`;

/** Owned-or-404. Never distinguish "not yours" from "not there". */
async function ownedEvaluation(id: string, teacherId: string) {
  const [row] = await db
    .select()
    .from(evaluations)
    .where(and(eq(evaluations.id, id), eq(evaluations.teacherId, teacherId)))
    .limit(1);
  return row;
}

async function liveQuestions(evaluationId: string) {
  return db
    .select()
    .from(evaluationQuestions)
    .where(
      and(
        eq(evaluationQuestions.evaluationId, evaluationId),
        isNull(evaluationQuestions.deletedAt),
      ),
    )
    .orderBy(asc(evaluationQuestions.orderIndex));
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Recompute the denormalized mark total after a question write, from what is live
 * in `tx` (so it sees the write it follows, and no other request's half-done one).
 */
async function recomputeTotalIn(tx: Tx, evaluationId: string): Promise<number> {
  const rows = await tx
    .select({ marks: evaluationQuestions.marks })
    .from(evaluationQuestions)
    .where(and(eq(evaluationQuestions.evaluationId, evaluationId), isNull(evaluationQuestions.deletedAt)));
  const total = rows.reduce((sum, q) => sum + Number(q.marks), 0);
  await tx
    .update(evaluations)
    .set({ totalMarks: total.toFixed(2), updatedAt: new Date() })
    .where(eq(evaluations.id, evaluationId));
  return total;
}

/**
 * Run a write to a draft's questions in one transaction behind a lock on the
 * evaluation row, and only if the evaluation is still a live draft once it has
 * the lock.
 *
 * The routes check "is it a draft" from a read made before they write, and publish
 * locks this same row and reads the questions under that lock. So a write that did
 * not take the lock could land after the publish had read, checked and totalled the
 * paper, and change an exam students are already sitting; two overlapping writes
 * could read the same highest position or each delete before the other had inserted;
 * and a failure partway through left half a change behind. Behind the lock the
 * status is re-read, the writes are all-or-nothing, and the total is computed from
 * what this transaction wrote. «Delete» archives an evaluation and leaves its
 * status as it was, so a removed draft is still status = 'draft': the archived
 * check is the same one generate and publish make.
 *
 * `{ ok: false }` means it was published, closed or removed meanwhile; nothing was
 * written. Whatever `write` throws rolls the whole write back.
 */
async function withLockedDraft<T>(
  evaluationId: string,
  write: (tx: Tx) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  return db.transaction(async tx => {
    const [locked] = await tx
      .select({ status: evaluations.status, archivedAt: evaluations.archivedAt })
      .from(evaluations)
      .where(eq(evaluations.id, evaluationId))
      .for("update");
    if (!locked || locked.status !== "draft" || locked.archivedAt) return { ok: false as const };
    return { ok: true as const, value: await write(tx) };
  });
}

/** The 409 for a question edit that found the evaluation published, closed or removed. */
function noLongerDraft(res: Response): void {
  res.status(409).json({
    error: "This evaluation was published or removed while you were editing it. Nothing was changed.",
    code: "no_longer_draft",
  });
}

// ─── Evaluation CRUD ─────────────────────────────────────────────────────────

router.post("/evaluations", async (req: AuthenticatedRequest, res) => {
  try {
    const bookId = trimmed(req.body?.bookId);
    const book = bookId ? getBookById(bookId) : undefined;
    if (!book) {
      res.status(400).json({ error: "A valid bookId is required" });
      return;
    }

    const objectiveIds: string[] = Array.isArray(req.body?.objectiveIds)
      ? req.body.objectiveIds.filter((id: unknown) => typeof id === "string")
      : [];

    // An evaluation with no objectives cannot measure anything, and the whole
    // downstream chain (competencies, gaps, recommendations) keys off them.
    if (objectiveIds.length === 0) {
      res.status(400).json({ error: "Select at least one learning objective" });
      return;
    }

    const { missing } = resolveObjectiveIds(objectiveIds);
    if (missing.length > 0) {
      res.status(400).json({ error: "Unknown objective ids", missing });
      return;
    }
    if (!objectivesAreWithinBook(objectiveIds, bookId)) {
      res.status(400).json({ error: "Objectives must all belong to the selected book" });
      return;
    }

    const difficulty: Difficulty = DIFFICULTIES.includes(req.body?.difficulty)
      ? req.body.difficulty
      : "standard";

    const askedTypes: QuestionType[] = Array.isArray(req.body?.assessmentTypes)
      ? req.body.assessmentTypes.filter((t: QuestionType) => GENERATABLE_TYPES.includes(t))
      : [];
    if (askedTypes.length === 0) {
      res.status(400).json({ error: "Select at least one assessment type" });
      return;
    }
    // A Grade 1 paper is answered by choosing, matching, one word in a blank or a
    // task the teacher watches — never written sentences (`evaluationTypesForGrade`).
    const requestedTypes = evaluationTypesForGrade(book.gradeId, askedTypes);
    if (requestedTypes.length === 0) {
      res.status(400).json({
        error: "A Grade 1 evaluation takes multiple choice, true/false, matching, fill in the blank or a practical task",
        code: "grade1_types",
      });
      return;
    }

    const count = Number(req.body?.targetQuestionCount ?? 10);
    if (!Number.isInteger(count) || count < 1 || count > MAX_QUESTIONS) {
      res.status(400).json({ error: `Question count must be between 1 and ${MAX_QUESTIONS}` });
      return;
    }

    // Optional. Whole marks, at least one per question (`marksTotal.ts`).
    const rawTotal = req.body?.targetTotalMarks;
    const targetTotalMarks = rawTotal === undefined || rawTotal === null || rawTotal === "" ? null : Number(rawTotal);
    if (
      targetTotalMarks !== null
      && (!Number.isInteger(targetTotalMarks) || targetTotalMarks < count || targetTotalMarks > MAX_TARGET_TOTAL)
    ) {
      res.status(400).json({
        error: `The paper's total must be a whole number from ${count} (one mark a question) to ${MAX_TARGET_TOTAL}`,
        code: "target_total_marks",
      });
      return;
    }

    const [defaultScale] = await db
      .select({ id: levelScales.id })
      .from(levelScales)
      .where(and(eq(levelScales.scope, "system"), eq(levelScales.isDefault, true)))
      .limit(1);
    // Refuse here rather than storing a null scale and failing later.
    // Without this an evaluation is created happily, and the teacher only
    // finds out three screens on — at answer entry, where the attempt cannot
    // be graded against a scale that does not exist. An error belongs where
    // its cause is.
    if (!defaultScale) {
      res.status(409).json({
        error:
          "No level scale is configured. Seed the assessment configuration before creating evaluations.",
        code: "no_level_scale",
      });
      return;
    }

    const [row] = await db
      .insert(evaluations)
      .values({
        teacherId: req.user!.id,
        title: trimmed(req.body?.title),
        titleAr: trimmed(req.body?.titleAr),
        gradeId: book.gradeId,
        subjectId: book.subjectId,
        bookId,
        unitId: trimmed(req.body?.unitId) || null,
        lessonId: trimmed(req.body?.lessonId) || null,
        objectiveIds,
        difficulty,
        targetQuestionCount: count,
        targetTotalMarks,
        assessmentTypes: requestedTypes,
        // English is examined in English whatever the app's UI language.
        language: book.subjectId === "english" ? "en" : trimmed(req.body?.language) || "ar",
        levelScaleId: defaultScale.id,
      })
      .returning();

    res.status(201).json({ evaluation: row });
  } catch (err) {
    logger.error({ err }, "create evaluation failed");
    res.status(500).json({ error: "Failed to create evaluation" });
  }
});

/** What a paper sent to a class needs beyond its converted questions. */
interface PaperToSend {
  objectiveId: string;
  classGroupId: string;
  title: string;
  language: "ar" | "en";
  /** Which generator the evaluation row records, and the params that make it reproducible. */
  generator: "worksheet" | "quiz";
  generationParams: Record<string, unknown>;
  /** The converter, run once the book's grade is known (Grade 1 keeps to its own types). */
  convert: (opts: { firstGrade: boolean }) => ConvertResult;
}

/**
 * Shared by `from-worksheet` and `from-quiz`: check the objective and the class,
 * convert, validate every question against the type registry, and store a draft
 * evaluation and its questions in one transaction. Writes the response itself.
 */
async function sendPaperToClass(req: AuthenticatedRequest, res: Response, p: PaperToSend): Promise<void> {
  const objective = getObjectiveById(p.objectiveId);
  const book = objective ? getBookById(objective.bookId) : undefined;
  if (!objective || !book || !getEvaluableBookIds().includes(book.id)) {
    res.status(400).json({ error: "Unknown objective" });
    return;
  }
  if (!(await findLiveClass(p.classGroupId, req.user!.id))) {
    res.status(404).json({ error: "Class not found" });
    return;
  }

  // A Grade 1 paper holds only the types a six-year-old can answer (`fromWorksheet.ts`).
  const converted = p.convert({ firstGrade: book.gradeId === "grade-1" });
  if (!converted.ok) {
    res.status(400).json({ error: "Some questions have no answer in the key", missingKey: converted.missingKey });
    return;
  }
  // The converter's tests prove this; the route still does not store what
  // the registry would refuse to put in front of a student.
  const problems = converted.questions.flatMap((q, i) =>
    QUESTION_TYPES[q.type].validate({ ...q, rubric: null }).map(pr => `Q${i + 1}: ${pr}`),
  );
  if (problems.length > 0) {
    res.status(400).json({ error: problems.join("; ") });
    return;
  }

  const [defaultScale] = await db
    .select({ id: levelScales.id })
    .from(levelScales)
    .where(and(eq(levelScales.scope, "system"), eq(levelScales.isDefault, true)))
    .limit(1);
  if (!defaultScale) {
    res.status(409).json({
      error:
        "No level scale is configured. Seed the assessment configuration before creating evaluations.",
      code: "no_level_scale",
    });
    return;
  }

  const competencyKey = competencyForBlooms(objective.effectiveBloomsLevel);
  const total = converted.questions.reduce((sum, q) => sum + q.marks, 0);

  const evaluation = await db.transaction(async tx => {
    const [row] = await tx
      .insert(evaluations)
      .values({
        teacherId: req.user!.id,
        title: p.title,
        titleAr: p.title,
        gradeId: book.gradeId,
        subjectId: book.subjectId,
        bookId: book.id,
        unitId: objective.unitId,
        lessonId: objective.lessonId,
        objectiveIds: [p.objectiveId],
        difficulty: "standard",
        targetQuestionCount: converted.questions.length,
        // The converter already keeps a Grade 1 paper to its types; this is the backstop.
        assessmentTypes: evaluationTypesForGrade(book.gradeId, [...new Set(converted.questions.map(q => q.type))]),
        language: book.subjectId === "english" ? "en" : p.language,
        levelScaleId: defaultScale.id,
        classGroupId: p.classGroupId,
        generator: p.generator,
        generationParams: p.generationParams,
        totalMarks: total.toFixed(2),
        // A paper sent to the class is practice: students see where they
        // went wrong the moment they hand it in (the teacher can turn it off).
        instantFeedback: true,
      })
      .returning();
    await tx.insert(evaluationQuestions).values(
      converted.questions.map((q, i) => ({
        evaluationId: row!.id,
        orderIndex: i,
        type: q.type,
        body: q.body,
        expectedAnswer: q.expectedAnswer,
        rubric: null,
        objectiveId: p.objectiveId,
        competencyKey,
        marks: q.marks.toFixed(2),
        difficulty: "standard" as const,
        gradingMode: QUESTION_TYPES[q.type].defaultGradingMode,
        source: "teacher" as const,
      })),
    );
    return row!;
  });

  res.status(201).json({
    evaluation,
    autoMarked: converted.autoMarked,
    teacherMarked: converted.teacherMarked,
  });
}

/**
 * A worksheet the teacher generated or saved, sent to one of their classes as a
 * draft evaluation — reviewed and published on the ordinary detail screen.
 *
 * Scope comes from the one objective the teacher picked (its book, grade,
 * subject; its Bloom level gives every question its competency). The questions
 * come from `convertWorksheet`, which decides what is safe to mark
 * automatically and sends the rest to the teacher; a question with no key
 * stops the send rather than getting an invented one. Everything is written in
 * one transaction, so a failure leaves no half-built draft behind.
 *
 * `source: "teacher"` — the teacher chose this paper. `verification` is left
 * empty: nothing here was checked by the verifier, and nothing may claim it was.
 */
router.post("/evaluations/from-worksheet", async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseWorksheetRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { worksheet, objectiveId, classGroupId, title, language } = parsed.value;
    await sendPaperToClass(req, res, {
      objectiveId,
      classGroupId,
      title,
      language,
      generator: "worksheet",
      generationParams: { fromWorksheet: true },
      convert: opts => convertWorksheet(worksheet, language, opts),
    });
  } catch (err) {
    logger.error({ err }, "evaluation from worksheet failed");
    res.status(500).json({ error: "Failed to send the worksheet" });
  }
});

/**
 * A generated quiz sent to one of the teacher's classes as a draft evaluation —
 * the quiz twin of `from-worksheet`. The quiz is adapted to the worksheet shape
 * (`fromQuiz.ts`) and the same converter decides what is marked automatically.
 * Nothing the phone sends can mark a question verified.
 */
router.post("/evaluations/from-quiz", async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseQuizRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { quiz, objectiveId, classGroupId, title, language } = parsed.value;
    await sendPaperToClass(req, res, {
      objectiveId,
      classGroupId,
      title,
      language,
      generator: "quiz",
      generationParams: { fromQuiz: true },
      convert: opts => convertQuiz(quiz, language, opts),
    });
  } catch (err) {
    logger.error({ err }, "evaluation from quiz failed");
    res.status(500).json({ error: "Failed to send the quiz" });
  }
});

/**
 * Read the pages of an exam the teacher set, to fill the paper-exam grid.
 *
 * Stateless on purpose: the grid is saved together with the evaluation
 * (`new.tsx` creates the evaluation, then `PUT .../questions/paper`), so when a
 * teacher scans the paper there is no evaluation row to hang this off. The
 * objectives they have ticked travel in the body instead, and are resolved here
 * against the curriculum like every other write.
 *
 * **It writes nothing.** The rows pre-fill a grid the teacher edits; the paper
 * `PUT` still validates and stores them. Photos are not stored.
 */
router.post("/evaluations/scan-paper", scanLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const body = parsePaperScanBody(req.body);
    if (!body.ok) {
      res.status(body.refusal.status).json({ error: body.refusal.error, code: body.refusal.code });
      return;
    }
    const { found, missing } = resolveObjectiveIds(body.objectiveIds);
    if (missing.length > 0 || found.length === 0) {
      res.status(400).json({ error: "Unknown objective", code: "unknown_objectives", details: missing });
      return;
    }

    assertLiveModeEnabled();
    assertBudgetAvailable();
    await assertUserQuotaAvailable(req.user!.id);

    const prompt = buildPaperScanPrompt(
      found.map(o => ({ id: o.id, label: o.descriptionAr || o.description })),
    );
    const completion = await completeAi({
      model: getGenerationModel(),
      maxTokens: 3000,
      messages: [
        { role: "system", content: prompt.system },
        {
          role: "user",
          content: [
            { type: "text", text: prompt.user },
            ...body.images.map(url => ({ type: "image_url" as const, image_url: { url } })),
          ],
        },
      ],
    });
    // The model that answered, which an expired key on the first provider can make
    // the other one: spend is recorded, and the response named, against it.
    const model = completion.model;
    recordUsage(completion.usage, model, {
      kind: "quiz",
      promptVersion: "scan-paper-1",
      userId: req.user!.id,
    });

    const parsed = parsePaperScanResponse(
      extractJSON(completion.text ?? "{}"),
      found.map(o => o.id),
    );
    // `saved: false` is stated in the response so a client cannot present these
    // as stored.
    res.json({ ...parsed, model, saved: false });
  } catch (err) {
    respondScanError(res, err, "scan paper failed");
  }
});

router.get("/evaluations", async (req: AuthenticatedRequest, res) => {
  try {
    const classId = trimmed(req.query["classId"]);
    const rows = await db
      .select({
        id: evaluations.id,
        classGroupId: evaluations.classGroupId,
        shareCode: evaluations.shareCode,
        title: evaluations.title,
        titleAr: evaluations.titleAr,
        subjectId: evaluations.subjectId,
        bookId: evaluations.bookId,
        status: evaluations.status,
        difficulty: evaluations.difficulty,
        totalMarks: evaluations.totalMarks,
        createdAt: evaluations.createdAt,
        /**
         * Students a group check is assigned to; 0 for a class-wide check.
         * `evaluations.id` is literal: a `${evaluations.id}` column reference
         * renders unqualified (`"id"`) and would bind to ea.id inside.
         */
        audienceSize: sql<number>`(
          SELECT count(*)::int FROM evaluation_assignments ea
          WHERE ea.evaluation_id = evaluations.id AND ea.student_id IS NOT NULL
        )`,
        questionCount: sql<number>`(
          SELECT count(*)::int FROM evaluation_questions eq
          WHERE eq.evaluation_id = evaluations.id AND eq.deleted_at IS NULL
        )`,
        /**
         * How many papers the teacher has FINISHED marking.
         *
         * Counted from `attempt_results` rather than from attempt status,
         * because status alone does not say whether marks exist. But a result
         * row is not the same thing as a finished paper: a link submission is
         * auto-marked on arrival and gets a row scored over only the questions
         * the machine could mark, so a student who answered 2 of 8 carries
         * `total_marks > 0` with six answers still untouched.
         *
         * `is_provisional` is the server's own word for that difference, and
         * excluding it here is the same rule `finishedAttempts` applies to the
         * class insights and `summariseAttempts` to the results dashboard —
         * the alternative is a list telling a teacher three papers are marked
         * when nobody has marked one.
         */
        markedCount: sql<number>`(
          SELECT count(*)::int FROM attempt_results ar
          JOIN attempts a ON a.id = ar.attempt_id
          WHERE a.evaluation_id = evaluations.id
            AND ar.total_marks > 0
            AND ar.is_provisional = false
        )`,
      })
      .from(evaluations)
      .where(
        and(
          eq(evaluations.teacherId, req.user!.id),
          // Removed from the teacher's lists; the row and its results stay.
          isNull(evaluations.archivedAt),
          // `?classId=` filters to one class; `?classId=none` is how the attach
          // sheet asks for exams that belong to no class yet. Without the
          // second form the sheet would have to fetch everything and filter
          // client-side, which is the shape that made "already attached
          // elsewhere" look attachable in the materials sheet.
          classId === "none"
            ? isNull(evaluations.classGroupId)
            : classId
              ? eq(evaluations.classGroupId, classId)
              : undefined,
        ),
      )
      .orderBy(asc(evaluations.createdAt));
    res.json({ evaluations: rows });
  } catch (err) {
    logger.error({ err }, "list evaluations failed");
    res.status(500).json({ error: "Failed to load evaluations" });
  }
});

router.get("/evaluations/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const row = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!row) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    // Teacher view — answers and rubrics included. The student projection is a
    // different endpoint entirely, so the two cannot be confused.
    const assigned = (await assignedStudentsByEvaluation([row.id])).get(row.id);
    res.json({ evaluation: row, questions: await liveQuestions(row.id), audience: assigned ?? null });
  } catch (err) {
    logger.error({ err }, "get evaluation failed");
    res.status(500).json({ error: "Failed to load evaluation" });
  }
});

// ─── Generation ──────────────────────────────────────────────────────────────

/**
 * Attach this exam to a class, or detach it — and/or set when it is planned to
 * be sat (`examDate`, `examTime`; `null` clears), which is what the school exam
 * calendar reads. Any one of the three may be sent alone.
 *
 * Attaching happens here rather than at authoring time for the same reason it
 * does for materials: a teacher does not know which section a paper is for
 * while they are writing it, and putting a class picker in the authoring flow
 * would mean answering that question before it can be answered.
 *
 * `classGroupId: null` detaches. The check is `!== undefined`, not truthiness —
 * treating null as "not provided" would make attach work and detach silently
 * do nothing, which is exactly the bug `pickDefined` was extracted to prevent.
 *
 * A date that moves on an exam families can see is pushed to them
 * (modules/notifications/examDateNotice.ts). The announcing write is conditional
 * on the values the request read, so a racing save with the same values should
 * announce at most once — no test could be made to show that it matters.
 */
router.patch("/evaluations/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }

    const raw = req.body?.classGroupId;
    const touchesSchedule = req.body?.examDate !== undefined || req.body?.examTime !== undefined;
    if (raw === undefined && !touchesSchedule) {
      res.status(400).json({ error: "classGroupId, examDate or examTime is required" });
      return;
    }
    // A readiness check is the teacher's alone (readinessFilter.ts): a date
    // would be announced to families and shown on colleagues' calendars.
    // Clearing one is still allowed.
    if (isReadinessPaper(evaluation) && (req.body?.examDate != null || req.body?.examTime != null)) {
      res.status(409).json({ error: "A readiness check has no exam date.", code: "readiness_no_exam_date" });
      return;
    }

    // The planned sitting (examDate/examTime) is independent of the class: either
    // may arrive alone. A message string thrown here is a 400, not a 500.
    let schedule: { examDate: string | null; examTime: string | null };
    try {
      schedule = resolveExamPatch(
        { examDate: evaluation.examDate, examTime: evaluation.examTime },
        { examDate: req.body?.examDate, examTime: req.body?.examTime },
      );
    } catch (msg) {
      res.status(400).json({ error: String(msg) });
      return;
    }

    const classGroupId = raw === undefined ? evaluation.classGroupId : raw === null ? null : trimmed(raw);
    // Owned and not archived — the same lookup the roster routes use, so an
    // exam cannot be attached to a class the teacher has already removed.
    // Only when the class is actually being changed: a schedule-only update on an
    // exam whose class has since been archived must not 404 on the old class.
    if (raw !== undefined && classGroupId && !(await findLiveClass(classGroupId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    // A group check's students were checked against its class when the group
    // was set. Detaching is always fine, and so is the class it is already in;
    // moving it anywhere else is allowed only when that class holds every
    // student in the group (audience.ts, classChangeAllowed).
    const target = classGroupId || null;
    if (target !== null && target !== evaluation.classGroupId) {
      const assigned = (await assignedStudentsByEvaluation([evaluation.id])).get(evaluation.id) ?? [];
      const inTarget = assigned.length
        ? await db
            .select({ id: students.id })
            .from(classMemberships)
            .innerJoin(students, eq(students.id, classMemberships.studentId))
            .where(
              and(
                eq(classMemberships.classGroupId, target),
                inArray(classMemberships.studentId, assigned),
                eq(students.teacherId, req.user!.id),
                isNull(students.archivedAt),
              ),
            )
        : [];
      if (!classChangeAllowed(assigned, new Set(inTarget.map(m => m.id)), target, evaluation.classGroupId)) {
        res.status(409).json({ error: "This check is for a group in another class", code: "audience_class_locked" });
        return;
      }
    }

    const next = { classGroupId: classGroupId || null, examDate: schedule.examDate, examTime: schedule.examTime };
    const values = { ...next, updatedAt: new Date() };
    // Families hear about a date only when it actually moved on an exam they
    // can see (examDateNotice). The write that announces is conditional on
    // the values this request read, so two PATCHes racing each other cannot
    // both announce: the loser falls through to the plain write and stays quiet.
    const notice = examDateNotice(evaluation, next);
    const [claimed] = notice
      ? await db
          .update(evaluations)
          .set(values)
          .where(
            and(
              eq(evaluations.id, evaluation.id),
              stillHolds(evaluations.classGroupId, evaluation.classGroupId),
              stillHolds(evaluations.examDate, evaluation.examDate),
              stillHolds(evaluations.examTime, evaluation.examTime),
            ),
          )
          .returning()
      : [];
    const [updated] = claimed
      ? [claimed]
      : await db.update(evaluations).set(values).where(eq(evaluations.id, evaluation.id)).returning();
    if (claimed && notice) await pushWithin("exam date", () => announceExamDate(claimed, notice));

    res.json({ evaluation: updated });
  } catch (err) {
    logger.error({ err }, "update evaluation failed");
    res.status(500).json({ error: "Failed to update the evaluation" });
  }
});

router.post("/evaluations/:id/generate", aiLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const stored = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!stored) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (stored.status !== "draft") {
      res.status(409).json({ error: "Only a draft can be generated into" });
      return;
    }
    // A Grade 1 evaluation saved before its types were limited (or by an old app)
    // is generated with the Grade 1 ones: what it kept, else choice and صح/خطأ.
    const gradeTypes = evaluationTypesForGrade(stored.gradeId, stored.assessmentTypes);
    const evaluation = {
      ...stored,
      assessmentTypes: gradeTypes.length > 0 ? gradeTypes : [...FIRST_GRADE_DEFAULT_TYPES] as QuestionType[],
    };

    // A readiness check (`routes/readiness.ts`) is on earlier grades' concepts, which
    // are not curriculum objectives: there is nothing to generate from, and saying
    // "no longer exist in the curriculum" would be wrong.
    if ((stored.generationParams as Record<string, unknown> | null)?.["readiness"]) {
      res.status(409).json({
        error: "A readiness check's questions are edited by the teacher, not generated",
        code: "readiness_not_generated",
      });
      return;
    }
    const { found: objectives, missing } = resolveObjectiveIds(evaluation.objectiveIds);
    if (objectives.length === 0) {
      res.status(400).json({
        error: "This evaluation's objectives no longer exist in the curriculum",
        missing,
      });
      return;
    }

    // One generation at a time per exam. The app gives up after 45 s and the model can
    // take longer, so a second tap arrives while the first is still writing; without
    // this it starts a second model call that replaces the first's paper. Taken here,
    // after the cheap refusals above and before anything that costs; freed before the
    // response is written, whichever way the request ends (lib/generationClaim.ts).
    const generationClaim = await claimGeneration(evaluation.id);
    if (!generationClaim) {
      res.setHeader("Retry-After", "30");
      res.status(429).json({
        error: "Questions are already being generated for this evaluation. Wait for them, then reload.",
        code: "generation_in_progress",
      });
      return;
    }
    releaseBeforeResponding(res, generationClaim);

    /**
     * Which generator wrote this paper, and the one rule about it.
     *
     * With live mode off, the mock runs — four Arabic templates that cannot
     * produce a single self-marking question type. With it on, a model writes
     * them properly.
     *
     * **A failed model call does not quietly become the mock.** This repo has
     * been bitten once by mock output that looked identical to real output;
     * four template questions appearing where a teacher asked for a real paper
     * is the same bug wearing a different hat. The failure is reported and the
     * teacher decides.
     */
    const live = isAiLiveModeOn();
    let result: GenerationResult;
    let generator: "mock" | "llm" = "mock";
    let modelId: string | null = null;
    // Each note in English and Arabic (`generationNotes.ts`): the app shows the
    // teacher's language from `warningsAr` / `warnings`.
    const generationNotes: Note[] = [];
    const dropped = stored.assessmentTypes.filter(t => !evaluation.assessmentTypes.includes(t));
    if (dropped.length > 0) {
      generationNotes.push(notes.firstGradeTypesDropped(evaluation.assessmentTypes, dropped));
    }

    // The exact request handed to the generator, stored on the evaluation —
    // the schema has promised this since Phase 3 and nothing ever wrote it.
    const generationParams: Record<string, unknown> = {
      objectiveIds: evaluation.objectiveIds,
      assessmentTypes: evaluation.assessmentTypes,
      count: evaluation.targetQuestionCount,
      difficulty: evaluation.difficulty,
      language: evaluation.language,
    };

    if (live) {
      assertLiveModeEnabled();
      assertBudgetAvailable();
      await assertUserQuotaAvailable(req.user!.id);

      // The book, where there is one. Exam questions written from an
      // objective's title alone are the thing this whole path exists to stop
      // being the ceiling; `null` when nothing has been read for these units,
      // and the prompt then omits the section entirely.
      const grounding = groundingForObjectives(objectives, evaluation.language !== "en");
      if (grounding) {
        generationNotes.push(notes.groundedOn(grounding.sources));
      } else {
        // Say so, loudly. A paper written without the book reading exactly
        // like one written from it is how ungrounded content slips through.
        generationNotes.push(notes.notGrounded());
      }

      // What this teacher was already shown, if this is a regeneration — the
      // request is otherwise identical every time (same objectives, same
      // count, same difficulty), which is exactly what produced "regenerate
      // returns the same questions reworded" elsewhere in this codebase. Only
      // the stems are sent; see `lib/variation.ts`.
      const previousQuestions = await liveQuestions(evaluation.id);
      const avoid = signatureLines(
        previousQuestions.map(q => ({ text: questionStem(q.body as Record<string, unknown>) })),
      );

      // Real book questions are added after the model has written its share, so
      // the model is asked for that many fewer. When BOOK_ITEMS_LIVE is not
      // "true" (the default), `bookPlanned` is 0 and nothing below changes.
      const bookEnabled = isBookItemsLiveOn();
      // The items this teacher was already shown: the dry run avoids them like
      // the real draw below does, so the plan describes the paper that will exist.
      const shownBookItemIds = previousBookItemIds(previousQuestions);
      const plan = planBook({
        objectives,
        assessmentTypes: evaluation.assessmentTypes,
        count: evaluation.targetQuestionCount,
        subjectId: evaluation.subjectId ?? undefined,
        enabled: bookEnabled,
        difficulty: evaluation.difficulty,
        avoidIds: shownBookItemIds,
      });
      const bookPlanned = plan.k;
      const modelCount = evaluation.targetQuestionCount - bookPlanned;

      // What the model is told the book supplies, and how many of each
      // competency it should therefore write so the WHOLE paper lands on the
      // target mix. Undefined when nothing is planned, so the request (and the
      // prompt version) are exactly what they were before. `plan.supplied`
      // counts the same k questions as `bookPlanned`, so the quota sums to
      // `modelCount`; `buildGenerationPrompt` throws if that ever stops being true.
      const supplied: LlmSupplied | undefined = bookPlanned > 0
        ? {
            ...plan.supplied,
            count: bookPlanned,
            paperTotal: evaluation.targetQuestionCount,
            newByCompetency: allocateQuestions(
              evaluation.targetQuestionCount,
              evaluation.difficulty,
              plan.supplied.byCompetency,
            ),
          }
        : undefined;
      // How many of each competency the model writes, and with it the fixed
      // marks per competency: the book's quota when the book supplies questions,
      // otherwise the paper's own target mix (`allocateQuestions`).
      const quota = supplied?.newByCompetency
        ?? allocateQuestions(modelCount, evaluation.difficulty);
      // One value for the usage rows and the stored params: every batch of this
      // paper (first, retry, top-up) carries the same `supplied` or none, and a quota.
      const promptVersion = generationPromptVersion({ supplied, quota });

      // `count` defaults to the model's share; the top-up below passes what is missing,
      // the quota rescaled to it, and a `suppliedFor` whose quota is rescaled the same way.
      const runLlm = (
        avoidList: readonly string[],
        insistent: boolean,
        count = modelCount,
        suppliedFor: LlmSupplied | undefined = supplied,
        quotaFor: Record<CompetencyKey, number> = quota,
      ) => generateWithModel(
        {
          objectives,
          gradeId: evaluation.gradeId,
          assessmentTypes: evaluation.assessmentTypes,
          count,
          difficulty: evaluation.difficulty,
          language: evaluation.language,
          bookExcerpts: grounding?.block,
          avoid: avoidList,
          insistent,
          ...(suppliedFor ? { supplied: suppliedFor } : {}),
          quota: suppliedFor?.newByCompetency ?? quotaFor,
        },
        async prompt => {
          const completion = await completeAi({
            model: getGenerationModel(),
            // Room for a full paper of questions with options and rubrics. A
            // truncated response parses to something plausible, which is worse
            // than an error.
            // Scaled to the paper: 30 questions with options and rubrics do not
            // fit the 8000 that suits ten, and reasoning tokens bill against it.
            maxTokens: Math.min(24000, Math.max(8000, 2000 + 700 * evaluation.targetQuestionCount)),
            messages: [
              { role: "system", content: prompt.system },
              { role: "user", content: prompt.user },
            ],
          });
          // The model that answered, not the one asked for: a paper written by the
          // other provider after a dead key must not be recorded as the first's.
          const model = completion.model;
          recordUsage(completion.usage, model, {
            kind: "quiz",
            promptVersion,
            userId: req.user!.id,
          });
          return {
            parsed: extractJSON(completion.text ?? "{}"),
            model,
          };
        },
      ).then(result => {
        // The only way to see how a live model uses the optional `visual` field:
        // what it proposed, what was kept, and why each dropped one was.
        const kept = result.questions.filter(q => q.body["visual"]).length;
        if (kept + result.visualsDropped.length > 0) {
          logger.info(
            { evaluationId: evaluation.id, kept, dropped: result.visualsDropped },
            "exam visuals",
          );
        }
        return result;
      });

      let llm = await runLlm(avoid, false);
      if (avoid.length > 0) {
        const repeated = overlapRatio(
          signatureLines(llm.questions.map(q => ({ text: questionStem(q.body) }))),
          avoid,
        );
        if (repeated > OVERLAP_REJECT_ABOVE) {
          // The directive was read as a suggestion — see the identical check
          // in routes/generate.ts and CLAUDE.md on flags that describe an
          // intention rather than a result. One retry, not a loop.
          logger.warn(
            { evaluationId: evaluation.id, repeated: Number(repeated.toFixed(2)) },
            "evaluation regeneration repeated most of the previous paper — retrying once",
          );
          llm = await runLlm(avoid, true);
        }
      }

      // A reply can be well-formed and still short: asked for 20, a model will
      // often send 10 and stop. Ask once more for only what is missing, with the
      // stems already written so the second batch is new questions. Best effort
      // — the paper is served short, and the shortfall warning says so, if it fails.
      // Measured against the model's own share, not the paper: the book supplies the rest.
      const missing = modelCount - llm.questions.length;
      if (missing > 0) {
        logger.warn(
          { evaluationId: evaluation.id, asked: modelCount, got: llm.questions.length },
          "evaluation came back short — asking for the rest",
        );
        try {
          const have = signatureLines(llm.questions.map(q => ({ text: questionStem(q.body) })));
          const more = await runLlm(
            [...avoid, ...have],
            false,
            missing,
            supplied && {
              ...supplied,
              newByCompetency: remainingQuota(supplied.newByCompetency, llm.questions, missing),
              // The prompt then says the quota is what remains of the model's share.
              alreadyWritten: llm.questions.length,
            },
            remainingQuota(quota, llm.questions, missing),
          );
          llm.questions.push(...more.questions);
          llm.notes.push(...more.notes);
          llm.notesAr.push(...more.notesAr);
        } catch (err) {
          logger.warn({ err, evaluationId: evaluation.id }, "evaluation top-up failed - serving the short paper");
        }
      }

      generator = "llm";
      modelId = llm.model;
      generationParams["promptVersion"] = promptVersion;
      generationParams["grounded"] = Boolean(grounding);
      generationParams["groundingSources"] = grounding
        ? grounding.sources.map(s => ({ sourceId: s.sourceId, page: s.page }))
        : [];
      generationNotes.push(...llm.notes.map((en, i) => ({ en, ar: llm.notesAr[i] ?? en })));

      // The model's surplus is cut to its share first, then the book's questions
      // are drawn and appended (see assembleLivePaper). With a book share the paper
      // cannot exceed the request, so the surplus trim further down cannot fire;
      // `inPaperOrder` below puts the whole paper into type blocks.
      const assembled = assembleLivePaper({
        modelQuestions: llm.questions,
        requested: evaluation.targetQuestionCount,
        k: bookPlanned,
        draw: accepted => drawBookQuestions({
          objectives,
          assessmentTypes: evaluation.assessmentTypes,
          difficulty: evaluation.difficulty,
          k: bookPlanned,
          accepted,
          avoidIds: shownBookItemIds,
          rng: Math.random,
        }),
      });
      if (evaluation.subjectId === "mathematics") {
        // `supplied` is what the model was told the book supplies (the dry run's
        // summary, before the real draw); `quota` is the per-competency count it
        // was asked to write. Both are empty/absent when nothing was planned.
        generationParams["bookItems"] = bookItemsRecord({
          enabled: bookEnabled,
          planned: bookPlanned,
          supplied: plan.supplied,
          quota: supplied?.newByCompetency,
          drawn: assembled.drawn,
          ids: assembled.questions
            .filter(q => q.aiMetadata["generator"] === "book")
            .map(q => q.aiMetadata["bookItemId"]),
        });
      }
      if (assembled.trimmed > 0) {
        generationNotes.push(notes.modelSurplusTrimmed(assembled.trimmed, modelCount));
      }
      if (assembled.drawn > 0) {
        generationNotes.push(notes.bookItemsDrawn(assembled.drawn));
      }
      if (assembled.drawn < bookPlanned) {
        generationNotes.push(notes.bookItemsShort(assembled.drawn, bookPlanned));
      }
      result = {
        questions: assembled.questions,
        // The model was asked for every requested type, so nothing is
        // "unavailable" the way it is for the mock — a type that came back
        // wrong is a discard, and llm.notes already says so.
        unavailableTypes: [],
        shortfall: Math.max(0, evaluation.targetQuestionCount - assembled.questions.length),
        notes: [],
        notesAr: [],
        // Still worth carrying: the bank pointer answers "where else could I
        // look", which is useful whether or not the generator declined
        // anything. It just is not a consolation prize here.
        bankContext: bankContextFor(objectives),
      };
    } else {
      result = generateMockEvaluation({
        objectives,
        assessmentTypes: evaluation.assessmentTypes,
        count: evaluation.targetQuestionCount,
        difficulty: evaluation.difficulty,
        // Unlocks the concrete maths bank, and with it the only self-marking
        // questions this generator can honestly produce.
        subjectId: evaluation.subjectId,
        // Grades 1–6 get arithmetic sized to the grade, not the Grade 10 bank.
        gradeId: evaluation.gradeId,
      });
      // The seed the template variation ran on — with it, this exact paper
      // can be regenerated; without it, "reproducible" would be a lie.
      generationParams["seed"] = result.seed;
    }

    // Before the validator, which counts answer positions only among what was
    // left in its writer's order. The offline generator shuffles on its own seed
    // (so `generationParams.seed` still replays the paper); live output here.
    const validation = validateGenerated(live ? shuffleChoices(result.questions) : result.questions, {
      allowedObjectiveIds: evaluation.objectiveIds,
      allowedTypes: evaluation.assessmentTypes,
    });

    /**
     * SymPy checks every key that states one, before a teacher sees the paper.
     *
     * Placed after the structural validator and before the insert. It removes
     * nothing: a key the verifier agrees with is marked verified, one it
     * disagrees with is kept and flagged in the warnings below (the check may be
     * the thing that is wrong — see `keyVerification.ts`), and one it cannot
     * judge, or a verifier that cannot be reached, leaves the question as it is.
     */
    const keyCheck = await verifyAnswerKeys(validation.accepted, relateAnswerKey);
    // The model is asked for `count` questions and is free to send more. A
    // paper longer than the teacher asked for changes its marks and its length.
    const surplus = keyCheck.kept.length - evaluation.targetQuestionCount;
    if (surplus > 0) {
      keyCheck.kept.splice(evaluation.targetQuestionCount);
      generationNotes.push(notes.surplusTrimmed(surplus, evaluation.targetQuestionCount));
    }
    // Stored as a ministry paper: one block per type, in the usual order. After
    // the surplus trim above, so which questions were dropped is still the
    // generator's own choice and not "whatever type came last".
    keyCheck.kept = inPaperOrder(keyCheck.kept, k => k.question.type);
    // After the trim AND the sort, so the warning never names a question that is
    // not on the paper and its positions are the ones the review screen shows.
    const contradiction = contradictionWarning(keyCheck.kept);
    if (contradiction) {
      generationNotes.push({ en: contradiction, ar: contradictionWarningAr(keyCheck.kept) ?? contradiction });
    }
    generationParams["keysChecked"] = keyCheck.checked;
    generationParams["keysVerified"] = keyCheck.verified;
    generationParams["keysContradicted"] = keyCheck.contradicted;

    /**
     * A maths paper where nothing was checkable is the quiet failure mode of
     * this whole feature: everything succeeds, and not one key was verified.
     * Say it out loud rather than leaving it to be discovered by reading
     * `generationParams` in the database. `keyCheck.warnings` already covers
     * the verifier being unreachable, which is a different cause and says so.
     */
    if (
      live
      && keyCheck.kept.length > 0
      && keyCheck.checked === 0
      && keyCheck.warnings.length === 0
      && paperIsMathematics(objectives)
    ) {
      generationNotes.push(notes.noKeyChecked());
    }

    // Replace rather than append: generating twice should not silently double
    // the length of the evaluation. Questions the teacher wrote survive — see
    // `partitionForRegeneration` — and move after the new generated ones.
    //
    // One transaction behind a lock on the evaluation row, because the draft
    // check at the top of this route was made before a model call that can take
    // a minute. Without the lock two requests for one draft (the app gives up
    // after 45 s and the teacher taps again) could both read an empty paper and
    // both insert it; without the status check under the lock a draft published
    // meanwhile had its questions replaced; and without the transaction an
    // insert that failed after the old questions were soft-deleted left no paper
    // under an error that says "Nothing was changed". Any throw below rolls the
    // whole write back, which makes that sentence true.
    const totalMarks = await db.transaction(async tx => {
      const [locked] = await tx
        .select({ status: evaluations.status, archivedAt: evaluations.archivedAt })
        .from(evaluations)
        .where(eq(evaluations.id, evaluation.id))
        .for("update");
      // «Delete» archives an evaluation and leaves its status as it was, so a removed
      // draft is still status = 'draft'; publish refuses archived ones for the same reason.
      if (!locked || locked.status !== "draft" || locked.archivedAt) return null;

      const { keep, replace } = partitionForRegeneration(
        await tx
          .select()
          .from(evaluationQuestions)
          .where(and(eq(evaluationQuestions.evaluationId, evaluation.id), isNull(evaluationQuestions.deletedAt)))
          .orderBy(asc(evaluationQuestions.orderIndex)),
      );
      if (replace.length > 0) {
        await tx
          .update(evaluationQuestions)
          .set({ deletedAt: new Date() })
          .where(inArray(evaluationQuestions.id, replace.map(q => q.id)));
      }
      for (const [i, q] of keep.entries()) {
        await tx
          .update(evaluationQuestions)
          .set({ orderIndex: keyCheck.kept.length + i })
          .where(eq(evaluationQuestions.id, q.id));
      }

      // The teacher's chosen total, met by the generated questions alone: the
      // teacher's own questions keep the marks they gave them.
      const fitted = fitToTotal(
        keyCheck.kept.map(k => k.question.marks),
        keep.reduce((s, q) => s + Number(q.marks), 0),
        evaluation.targetTotalMarks,
        evaluation.targetQuestionCount,
      );
      if (fitted.note) generationNotes.push({ en: fitted.note, ar: fitted.noteAr ?? fitted.note });
      if (evaluation.targetTotalMarks !== null) generationParams["targetTotalMarks"] = evaluation.targetTotalMarks;

      if (keyCheck.kept.length > 0) {
        await tx.insert(evaluationQuestions).values(
          keyCheck.kept.map(({ question: q, verification }, i) => ({
            evaluationId: evaluation.id,
            orderIndex: i,
            type: q.type,
            body: q.body,
            expectedAnswer: q.expectedAnswer,
            // Its criteria carry marks on the question's scale, so they follow it.
            rubric: scaleRubric(q.rubric, q.marks, fitted.marks[i]!),
            objectiveId: q.objectiveId,
            competencyKey: q.competencyKey,
            skill: q.skill,
            difficulty: q.difficulty,
            marks: fitted.marks[i]!.toFixed(2),
            gradingMode: q.gradingMode as never,
            source: "ai" as const,
            // The column the schema has described since Phase 3 and nothing
            // wrote. `verified` is the verifier's own word or false — never an
            // inference from the question having looked fine.
            verification,
            aiMetadata: q.aiMetadata,
          })),
        );
      }

      // The total from what is live now, in this transaction: the kept
      // teacher-written questions plus the new paper.
      const marks = await tx
        .select({ marks: evaluationQuestions.marks })
        .from(evaluationQuestions)
        .where(and(eq(evaluationQuestions.evaluationId, evaluation.id), isNull(evaluationQuestions.deletedAt)));
      const total = marks.reduce((sum, q) => sum + Number(q.marks), 0);

      // Recorded on the evaluation, not just in each question's aiMetadata, so
      // "was this paper written by a model or by four templates?" is answerable
      // without opening a question.
      await tx
        .update(evaluations)
        .set({ generator, modelId, generationParams, totalMarks: total.toFixed(2), updatedAt: new Date() })
        .where(eq(evaluations.id, evaluation.id));
      return total;
    });
    if (totalMarks === null) {
      // Published, closed or removed while the questions were being written.
      // The model's paper is dropped rather than put under students.
      res.status(409).json({
        error:
          "This evaluation was published or removed while its questions were being generated. "
          + "Nothing was changed.",
        code: "no_longer_draft",
      });
      return;
    }

    res.json({
      questions: await liveQuestions(evaluation.id),
      totalMarks,
      generator,
      modelId,
      requested: evaluation.targetQuestionCount,
      produced: keyCheck.kept.length,
      // Everything the generator declined or the validator dropped, stated
      // plainly. A teacher seeing 12 of 15 should know why, not wonder.
      unavailableTypes: result.unavailableTypes,
      // What the library holds for these units. Pairs with unavailableTypes:
      // the types we declined, and where real items for them would come from.
      bankContext: result.bankContext,
      rejected: validation.rejected,
      warnings: [
        ...result.notes,
        ...generationNotes.map(n => n.en),
        ...validation.warnings,
        ...keyCheck.warnings,
      ],
      // The same warnings in Arabic, one for one and in the same order.
      warningsAr: [
        ...result.notesAr,
        ...generationNotes.map(n => n.ar),
        ...validation.warningsAr,
        ...keyCheck.warningsAr,
      ],
    });
  } catch (err) {
    // Four different things a teacher can do something about, and they are not
    // the same thing. "Generation failed" for all of them is the message that
    // makes a spend cap look like an outage and an outage look like a bug.
    if (err instanceof AiUserQuotaExceededError) {
      res.status(429).json({ error: err.message, code: "user_quota_exceeded" });
      return;
    }
    if (err instanceof AiBudgetExceededError) {
      res.status(429).json({ error: err.message, code: "budget_exceeded" });
      return;
    }
    if (err instanceof AiLiveModeOffError) {
      res.status(503).json({ error: err.message, code: "live_mode_off" });
      return;
    }
    logger.error({ err }, "generate evaluation failed");
    res.status(502).json({
      // Says which half failed. Nothing was written — the questions are only
      // replaced after a successful generation — so retrying is safe, and
      // saying so stops a teacher wondering whether they now have half a paper.
      error:
        "The question generator did not respond. Nothing was changed — try again, "
        + "or switch this evaluation to a paper exam.",
      code: "generator_unavailable",
    });
  }
});

/**
 * Replace this evaluation's questions with a paper-exam grid.
 *
 * For an exam the teacher set themselves: no question text, because the paper
 * has it — just marks, objective and competency per question. That is the
 * minimum the app needs to mark the paper, score it, and afterwards say which
 * objectives the class is weak on.
 *
 * Questions land as `open_ended` with an empty body and `gradingMode: 'manual'`.
 * The type is the honest one available: nothing here can be marked
 * automatically, so the deterministic pass leaves every question alone and the
 * teacher marks each by hand. An empty `body` is also what tells the answer
 * screen there is no prompt to show and no student answer to transcribe.
 *
 * Replace, not append — same as generate. Sending the grid twice must not
 * double the length of the paper.
 */
router.put("/evaluations/:id/questions/paper", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (evaluation.status !== "draft") {
      res.status(409).json({ error: "Only a draft can be edited" });
      return;
    }

    const parsed = parsePaperRows(req.body?.questions, {
      allowedObjectiveIds: evaluation.objectiveIds,
      maxQuestions: MAX_QUESTIONS,
    });
    if (!parsed.ok) {
      res.status(400).json({
        error: parsed.error,
        code: "invalid_paper_grid",
        ...(parsed.index === undefined ? {} : { questionIndex: parsed.index }),
      });
      return;
    }

    // Locked, and all or nothing: see withLockedDraft. Saved twice at once (a retry
    // after the app's timeout) each used to delete before the other had inserted, and
    // the paper held the grid twice; an insert that failed left no paper at all.
    const saved = await withLockedDraft(evaluation.id, async tx => {
      await tx
        .update(evaluationQuestions)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(evaluationQuestions.evaluationId, evaluation.id),
            isNull(evaluationQuestions.deletedAt),
          ),
        );

      await tx.insert(evaluationQuestions).values(
        parsed.rows.map((q, i) => ({
          evaluationId: evaluation.id,
          orderIndex: i,
          type: "open_ended" as QuestionType,
          body: {},
          expectedAnswer: {},
          objectiveId: q.objectiveId,
          competencyKey: q.competencyKey,
          difficulty: q.difficulty,
          marks: q.marks.toFixed(2),
          gradingMode: "manual" as const,
          source: "teacher" as const,
        })),
      );

      return recomputeTotalIn(tx, evaluation.id);
    });
    if (!saved.ok) {
      noLongerDraft(res);
      return;
    }
    res.json({ questions: await liveQuestions(evaluation.id), totalMarks: saved.value });
  } catch (err) {
    logger.error({ err }, "save paper questions failed");
    res.status(500).json({ error: "Failed to save the paper" });
  }
});

// ─── Question editing ────────────────────────────────────────────────────────

/**
 * Add one question a teacher wrote themselves.
 *
 * Every other question in this system arrives in bulk — generated, or typed
 * into the paper grid — and both of those replace the whole set. This appends
 * a single one, which is what a type the generator must never write needs:
 * `read_aloud` carries an English passage that has to be real text at a known
 * reading level, so a person chooses it and pastes it. See NOT_AI_GENERATABLE.
 *
 * Deliberately not restricted to that type. The endpoint validates through the
 * same registry as everything else, so any type a teacher can fill in
 * correctly is one they may add; narrowing it to read_aloud would be a rule
 * with no reason behind it beyond "that is what we needed first".
 *
 * `source: "teacher"` is the point of the provenance field — these are not
 * AI output and must never be counted as it.
 */
router.post("/evaluations/:id/questions", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (evaluation.status !== "draft") {
      // Same rule the paper grid holds: a published paper has a share code and
      // students may already be sitting it.
      res.status(409).json({ error: "Only a draft can be edited" });
      return;
    }

    const type = trimmed(req.body?.type) as QuestionType;
    if (!ALL_TYPES.includes(type)) {
      res.status(400).json({ error: "Unknown question type" });
      return;
    }

    const objectiveId = trimmed(req.body?.objectiveId);
    if (!evaluation.objectiveIds.includes(objectiveId)) {
      res.status(400).json({ error: "Objective is not in this evaluation's scope" });
      return;
    }

    const competencyKey = trimmed(req.body?.competencyKey) as CompetencyKey;
    if (!COMPETENCY_KEYS.includes(competencyKey)) {
      res.status(400).json({ error: "Unknown competency" });
      return;
    }

    const marks = Number(req.body?.marks ?? 1);
    if (!(marks > 0)) {
      res.status(400).json({ error: "Marks must be greater than zero" });
      return;
    }

    const difficulty: Difficulty = DIFFICULTIES.includes(req.body?.difficulty)
      ? req.body.difficulty
      : "standard";

    // A drawing is never taken from the client (modules/assessment/questionVisual.ts):
    // a new question has none, and PATCH only ever puts back the stored one.
    const sentBody = (req.body?.body ?? {}) as Record<string, unknown>;
    let body = sentBody;
    if (sentBody && typeof sentBody === "object" && !Array.isArray(sentBody)) {
      const { visual: _sentVisual, ...rest } = sentBody;
      body = rest;
    }
    const expectedAnswer = (req.body?.expectedAnswer ?? {}) as Record<string, unknown>;
    const rubric = (req.body?.rubric ?? null) as Record<string, unknown> | null;

    const problems = QUESTION_TYPES[type].validate({ type, body, expectedAnswer, rubric });
    if (problems.length > 0) {
      res.status(400).json({ error: problems.join("; ") });
      return;
    }

    // The position, the limit and the total are all read from the paper as it stands
    // under the lock: two adds at once used to read the same highest position and
    // tie, and the count could be passed by one.
    const added = await withLockedDraft(evaluation.id, async tx => {
      const existingCount = await tx
        .select({ id: evaluationQuestions.id, orderIndex: evaluationQuestions.orderIndex })
        .from(evaluationQuestions)
        .where(
          and(
            eq(evaluationQuestions.evaluationId, evaluation.id),
            isNull(evaluationQuestions.deletedAt),
          ),
        );
      if (existingCount.length >= MAX_QUESTIONS) return null;

      const [created] = await tx
        .insert(evaluationQuestions)
        .values({
          evaluationId: evaluation.id,
          // Appended, not inserted: one past the highest live `orderIndex`, so
          // adding a question never renumbers one a teacher has already placed.
          // Not the count — after a delete leaves a gap, the count equals the
          // last question's index and the new one would tie with it.
          orderIndex: Math.max(-1, ...existingCount.map(q => q.orderIndex)) + 1,
          type,
          body,
          expectedAnswer,
          rubric,
          objectiveId,
          competencyKey,
          marks: marks.toFixed(2),
          difficulty,
          gradingMode: QUESTION_TYPES[type].defaultGradingMode,
          source: "teacher",
        })
        .returning();

      return { created, totalMarks: await recomputeTotalIn(tx, evaluation.id) };
    });
    if (!added.ok) {
      noLongerDraft(res);
      return;
    }
    if (added.value === null) {
      res.status(400).json({ error: `An evaluation may hold ${MAX_QUESTIONS} questions` });
      return;
    }
    res.status(201).json({ question: added.value.created, totalMarks: added.value.totalMarks });
  } catch (err) {
    logger.error({ err }, "add question failed");
    res.status(500).json({ error: "Failed to add the question" });
  }
});

/** How many bank questions one request may copy. */
const MAX_FROM_BANK = 20;

/**
 * Copy questions from the question bank onto a draft (off unless QUESTION_BANK_ENABLED=true).
 * Body `{ bankQuestionIds: uuid[] (1–20; a repeat is copied once), objectiveId?, competencyKey? }`;
 * the two optional fields fill in a row whose own objective is not on this paper or whose
 * competency is unset. 201 `{ created, totalMarks }`.
 *
 * All or nothing: every id must be a row the caller may see (an approved catalog row or their own
 * live one) — any other is 404 `bank_question_not_found` for the whole request, so a teacher cannot
 * tell another teacher's private question from a missing one. The copies are appended in the order
 * asked for, under the same lock and cap as adding one question. What a copy carries is decided in
 * `modules/questionBank/toEvaluation.ts`. The same bank question may be copied again by a later
 * request: a teacher may repeat a question on purpose.
 */
router.post("/evaluations/:id/questions/from-bank", async (req: AuthenticatedRequest, res) => {
  if (!questionBankEnabled()) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }

    const rawIds: unknown = req.body?.bankQuestionIds;
    if (
      !Array.isArray(rawIds) ||
      rawIds.length < 1 ||
      rawIds.length > MAX_FROM_BANK ||
      !rawIds.every(id => isUuid(id))
    ) {
      res.status(400).json({
        error: `bankQuestionIds must list 1 to ${MAX_FROM_BANK} question ids`,
        code: "invalid_request",
      });
      return;
    }
    const ids = [...new Set(rawIds.map(id => id.toLowerCase()))];
    const objectiveId = trimmed(req.body?.objectiveId) || undefined;
    const competencyKey = (trimmed(req.body?.competencyKey) || undefined) as CompetencyKey | undefined;

    if (evaluation.status !== "draft") {
      noLongerDraft(res);
      return;
    }

    const userId = req.user!.id;
    const outcome = await withLockedDraft(
      evaluation.id,
      async (
        tx,
      ): Promise<
        | { fail: { status: number; error: string; code: string; bankQuestionId?: string } }
        | { created: (typeof evaluationQuestions.$inferSelect)[]; totalMarks: number }
      > => {
        // The select policy spelled out (as in modules/questionBank/list.ts), so this holds with
        // RLS_ENFORCE off too; with it on, the scoped connection is the second wall.
        const found = await tx
          .select()
          .from(bankQuestions)
          .where(
            and(
              inArray(bankQuestions.id, ids),
              or(
                and(
                  isNull(bankQuestions.ownerId),
                  eq(bankQuestions.visibility, "catalog"),
                  eq(bankQuestions.status, "approved"),
                ),
                and(eq(bankQuestions.ownerId, userId), ne(bankQuestions.status, "retired")),
              ),
            ),
          );
        const byId = new Map(found.map(r => [r.id, r]));
        if (ids.some(id => !byId.has(id))) {
          return { fail: { status: 404, error: "Question not found", code: "bank_question_not_found" } };
        }

        const values = [];
        for (const id of ids) {
          const copied = bankRowToEvaluationValues(byId.get(id)!, evaluation, { objectiveId, competencyKey });
          if (!copied.ok) {
            return { fail: { status: 400, error: copied.error, code: copied.code, bankQuestionId: id } };
          }
          values.push(copied.values);
        }

        const existing = await tx
          .select({ orderIndex: evaluationQuestions.orderIndex })
          .from(evaluationQuestions)
          .where(and(eq(evaluationQuestions.evaluationId, evaluation.id), isNull(evaluationQuestions.deletedAt)));
        if (existing.length + values.length > MAX_QUESTIONS) {
          return {
            fail: {
              status: 400,
              error: `An evaluation may hold ${MAX_QUESTIONS} questions`,
              code: "too_many_questions",
            },
          };
        }

        // Appended after the highest live position, as adding one question does.
        const start = Math.max(-1, ...existing.map(q => q.orderIndex)) + 1;
        const created = await tx
          .insert(evaluationQuestions)
          .values(
            values.map((v, i) => ({
              ...v,
              // The jsonb columns' types; a bank row's content was validated for its type when it was saved.
              body: v.body as Record<string, unknown>,
              expectedAnswer: v.expectedAnswer as Record<string, unknown>,
              rubric: v.rubric as Record<string, unknown> | null,
              evaluationId: evaluation.id,
              orderIndex: start + i,
            })),
          )
          .returning();
        created.sort((x, y) => x.orderIndex - y.orderIndex);
        return { created, totalMarks: await recomputeTotalIn(tx, evaluation.id) };
      },
    );
    if (!outcome.ok) {
      noLongerDraft(res);
      return;
    }
    if ("fail" in outcome.value) {
      const { status, ...body } = outcome.value.fail;
      res.status(status).json(body);
      return;
    }
    res.status(201).json(outcome.value);
  } catch (err) {
    logger.error({ err }, "copy bank questions failed");
    res.status(500).json({ error: "Failed to add the questions" });
  }
});

router.patch(
  "/evaluations/:id/questions/:qid",
  async (req: AuthenticatedRequest, res) => {
    try {
      const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
      if (!evaluation) {
        res.status(404).json({ error: "Evaluation not found" });
        return;
      }
      // Same rule as adding: once published, students may be sitting it.
      if (evaluation.status !== "draft") {
        res.status(409).json({ error: "Only a draft can be edited" });
        return;
      }

      // Everything below runs behind the lock (withLockedDraft), because the question
      // is read, checked and rewritten: a read made before a publish, written after
      // it, would change a question of an exam students are sitting. A refusal is
      // returned, not sent, so the transaction ends before the response is written.
      const outcome = await withLockedDraft(
        evaluation.id,
        async (
          tx,
        ): Promise<
          | { fail: { status: number; error: string } }
          | { updated: typeof evaluationQuestions.$inferSelect; totalMarks: number }
        > => {
          const [existing] = await tx
            .select()
            .from(evaluationQuestions)
            .where(
              and(
                eq(evaluationQuestions.id, req.params["qid"] as string),
                eq(evaluationQuestions.evaluationId, evaluation.id),
                isNull(evaluationQuestions.deletedAt),
              ),
            )
            .limit(1);

          if (!existing) return { fail: { status: 404, error: "Question not found" } };

          const patch: Record<string, unknown> = { updatedAt: new Date() };

          if (req.body?.objectiveId !== undefined) {
            const objectiveId = trimmed(req.body.objectiveId);
            // A teacher may retarget a question, but only within the objectives the
            // evaluation was scoped to — otherwise the results claim to measure
            // something the evaluation was never about.
            if (!evaluation.objectiveIds.includes(objectiveId)) {
              return { fail: { status: 400, error: "Objective is not in this evaluation's scope" } };
            }
            patch["objectiveId"] = objectiveId;
          }

          if (req.body?.competencyKey !== undefined) {
            const key = trimmed(req.body.competencyKey) as CompetencyKey;
            if (!COMPETENCY_KEYS.includes(key)) {
              return { fail: { status: 400, error: "Unknown competency" } };
            }
            patch["competencyKey"] = key;
          }

          if (req.body?.marks !== undefined) {
            const marks = Number(req.body.marks);
            if (!(marks > 0)) {
              return { fail: { status: 400, error: "Marks must be greater than zero" } };
            }
            patch["marks"] = marks.toFixed(2);
          }

          if (req.body?.difficulty !== undefined) {
            if (!DIFFICULTIES.includes(req.body.difficulty)) {
              return { fail: { status: 400, error: "Unknown difficulty" } };
            }
            patch["difficulty"] = req.body.difficulty;
          }

          // Body / answer / rubric edits are re-validated against the type, so a
          // teacher cannot save a question that would break in front of a student.
          const nextBody = req.body?.body ?? existing.body;
          const nextAnswer = req.body?.expectedAnswer ?? existing.expectedAnswer;
          const nextRubric = req.body?.rubric !== undefined ? req.body.rubric : existing.rubric;

          if (
            req.body?.body !== undefined ||
            req.body?.expectedAnswer !== undefined ||
            req.body?.rubric !== undefined
          ) {
            const problems = QUESTION_TYPES[existing.type].validate({
              type: existing.type,
              body: nextBody,
              expectedAnswer: nextAnswer,
              rubric: nextRubric,
            });
            if (problems.length > 0) return { fail: { status: 400, error: problems.join("; ") } };
            // A drawing is put back from the stored question only if nothing the
            // student reads has changed (modules/assessment/questionVisual.ts).
            patch["body"] = bodyAfterEdit(
              { body: existing.body, expectedAnswer: existing.expectedAnswer },
              { body: nextBody, expectedAnswer: nextAnswer },
            );
            patch["expectedAnswer"] = nextAnswer;
            patch["rubric"] = nextRubric;
            // The verdict was about the question as generated, not as edited.
            patch["verification"] = verificationAfterEdit(existing.verification);
            // A rewritten bank copy (source "teacher", so no ai_edited) must stop citing the book.
            const meta = aiMetadataAfterEdit(existing.aiMetadata);
            if (meta) patch["aiMetadata"] = meta;
          }

          // Mark the provenance honestly: this is no longer purely AI output.
          if (existing.source === "ai") patch["source"] = "ai_edited";

          const [updated] = await tx
            .update(evaluationQuestions)
            .set(patch)
            .where(eq(evaluationQuestions.id, existing.id))
            .returning();

          return { updated: updated!, totalMarks: await recomputeTotalIn(tx, evaluation.id) };
        },
      );
      if (!outcome.ok) {
        noLongerDraft(res);
        return;
      }
      if ("fail" in outcome.value) {
        res.status(outcome.value.fail.status).json({ error: outcome.value.fail.error });
        return;
      }
      res.json({ question: outcome.value.updated, totalMarks: outcome.value.totalMarks });
    } catch (err) {
      logger.error({ err }, "update question failed");
      res.status(500).json({ error: "Failed to update question" });
    }
  },
);

router.delete(
  "/evaluations/:id/questions/:qid",
  async (req: AuthenticatedRequest, res) => {
    try {
      const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
      if (!evaluation) {
        res.status(404).json({ error: "Evaluation not found" });
        return;
      }
      if (evaluation.status !== "draft") {
        res.status(409).json({ error: "Only a draft can be edited" });
        return;
      }
      const outcome = await withLockedDraft(evaluation.id, async tx => {
        const [removed] = await tx
          .update(evaluationQuestions)
          .set({ deletedAt: new Date() })
          .where(
            and(
              eq(evaluationQuestions.id, req.params["qid"] as string),
              eq(evaluationQuestions.evaluationId, evaluation.id),
              isNull(evaluationQuestions.deletedAt),
            ),
          )
          .returning({ id: evaluationQuestions.id });
        if (!removed) return null;
        return { removed: removed.id, totalMarks: await recomputeTotalIn(tx, evaluation.id) };
      });
      if (!outcome.ok) {
        noLongerDraft(res);
        return;
      }
      if (outcome.value === null) {
        res.status(404).json({ error: "Question not found" });
        return;
      }
      res.json(outcome.value);
    } catch (err) {
      logger.error({ err }, "delete question failed");
      res.status(500).json({ error: "Failed to delete question" });
    }
  },
);

// ─── Coverage & publish ──────────────────────────────────────────────────────

/**
 * What this evaluation actually measures, before anyone commits to it.
 *
 * Marks per competency and per objective, plus the blocking problems. The
 * competency numbers are marks-weighted rather than counts, because that is how
 * the level will be computed — a coverage meter that disagrees with the result
 * is worse than none.
 */
router.get("/evaluations/:id/coverage", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    const questions = await liveQuestions(evaluation.id);
    const total = questions.reduce((s, q) => s + Number(q.marks), 0);

    const byCompetency = Object.fromEntries(
      COMPETENCY_KEYS.map(k => {
        const mine = questions.filter(q => q.competencyKey === k);
        const marks = mine.reduce((s, q) => s + Number(q.marks), 0);
        return [
          k,
          {
            questionCount: mine.length,
            marks,
            share: total > 0 ? marks / total : 0,
            // Mirrors the scoring rule, so the meter warns about exactly what
            // the dashboard will later refuse to report.
            sufficient: mine.length >= 2 && total > 0 && marks / total >= 0.1,
          },
        ];
      }),
    );

    const byObjective = evaluation.objectiveIds.map(id => {
      const mine = questions.filter(q => q.objectiveId === id);
      return {
        objectiveId: id,
        questionCount: mine.length,
        marks: mine.reduce((s, q) => s + Number(q.marks), 0),
      };
    });

    const blockers: string[] = [];
    if (questions.length === 0) blockers.push("This evaluation has no questions");
    if (total <= 0) blockers.push("Total marks are zero");

    const uncovered = byObjective.filter(o => o.questionCount === 0);
    const warnings = uncovered.length
      ? [`${uncovered.length} objective(s) have no questions`]
      : [];

    res.json({ totalMarks: total, byCompetency, byObjective, blockers, warnings });
  } catch (err) {
    logger.error({ err }, "coverage failed");
    res.status(500).json({ error: "Failed to compute coverage" });
  }
});

router.post("/evaluations/:id/publish", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (evaluation.archivedAt) {
      res.status(409).json({ error: "This evaluation was removed from your list", code: "archived" });
      return;
    }

    // Everything that decides whether and how to publish happens behind a lock on
    // the evaluation row, in one transaction: the questions are read, checked and
    // totalled under it, and the UPDATE is made under it. Without that, a
    // generation committing between the read and the UPDATE (it locks the same
    // row) left the exam published with the OLD total, or with no questions at
    // all, and the checks below had been run on a paper that no longer existed.
    // The push for a dated exam is sent after the commit, so the lock is not
    // held across a call to Expo.
    const outcome = await db.transaction(async tx => {
      const [locked] = await tx
        .select()
        .from(evaluations)
        .where(eq(evaluations.id, evaluation.id))
        .for("update");
      // Read again under the lock: it may have been removed, or published by a
      // request ahead of this one, since the check above.
      if (!locked) return { kind: "gone" as const };
      if (locked.archivedAt) return { kind: "archived" as const };

      const questions = await tx
        .select()
        .from(evaluationQuestions)
        .where(and(eq(evaluationQuestions.evaluationId, evaluation.id), isNull(evaluationQuestions.deletedAt)))
        .orderBy(asc(evaluationQuestions.orderIndex));
      const total = questions.reduce((s, q) => s + Number(q.marks), 0);

      // Publishing is the point of no return for in-flight attempts, so the
      // blocking checks live here rather than being advisory.
      const blockers: string[] = [];
      if (questions.length === 0) blockers.push("Add at least one question before publishing");
      if (total <= 0) blockers.push("Total marks must be greater than zero");
      for (const q of questions) {
        // A paper exam's questions are on paper. There is no body to validate,
        // and demanding one would make a paper exam unpublishable.
        if (isPaperQuestion(q)) continue;
        const problems = QUESTION_TYPES[q.type].validate({
          type: q.type,
          body: q.body,
          expectedAnswer: q.expectedAnswer,
          rubric: q.rubric,
        });
        if (problems.length > 0) blockers.push(`Question ${q.orderIndex + 1}: ${problems[0]}`);
      }
      if (blockers.length > 0) return { kind: "blockers" as const, blockers };

      // The share code is issued once and kept. Re-publishing after an edit must
      // not invalidate a link a teacher has already written on the board.
      //
      // The retry is for the unique index, not for luck: 31^6 codes make a
      // collision vanishingly rare, and silently failing a publish because of one
      // would be a bug nobody could reproduce. Each attempt runs in a savepoint:
      // a unique violation aborts a Postgres transaction, and without one the
      // retry would only be refused with "current transaction is aborted".
      let updated;
      for (let attempt = 0; attempt < 5 && !updated; attempt++) {
        try {
          [updated] = await tx.transaction(sp =>
            sp
              .update(evaluations)
              .set({
                status: "published",
                publishedAt: new Date(),
                // Re-publishing reopens a closed exam; it is no longer closed.
                closedAt: null,
                // And it is being sat again, so its answers go back out of view
                // (`modules/assessment/answerReview.ts`).
                showSolutionsToStudent: false,
                // «تغذية راجعة فورية» shows a mark per question, which needs the
                // results released (`feedbackReady`). Only on the FIRST publish:
                // nobody has handed in yet, so there is nothing to announce. A
                // re-publish leaves the release as the teacher last set it — results
                // they hid on purpose must not come back because the exam reopened.
                ...(locked.instantFeedback && !locked.publishedAt ? { releaseResultsToStudent: true } : {}),
                updatedAt: new Date(),
                totalMarks: total.toFixed(2),
                shareCode: locked.shareCode ?? generateShareCode(),
                // Refreshed on every publish, unlike the code itself, which is
                // kept. A teacher who edits a paper the day before a sitting must
                // not find the link they already wrote on the board has a week
                // less life than they think. See the column's own note for why an
                // expiry exists at all: the link hands a class list of minors to
                // anyone holding it, and that used to be true forever.
                shareCodeExpiresAt: new Date(Date.now() + SHARE_CODE_TTL_MS),
              })
              .where(eq(evaluations.id, evaluation.id))
              .returning(),
          );
        } catch (err) {
          if (!isUniqueViolation(err) || locked.shareCode) throw err;
          logger.warn({ evaluationId: evaluation.id }, "share code collision, retrying");
        }
      }
      if (!updated) return { kind: "failed" as const };
      // From the row as it was under the lock, not the one read before it: a
      // publish ahead of this one has already moved the exam out of draft, so a
      // second publish of the same dated draft no longer announces it twice.
      return { kind: "published" as const, updated, notice: publishNotice(locked) };
    });

    if (outcome.kind === "gone") {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (outcome.kind === "archived") {
      res.status(409).json({ error: "This evaluation was removed from your list", code: "archived" });
      return;
    }
    if (outcome.kind === "blockers") {
      res.status(400).json({ error: "Evaluation is not ready to publish", blockers: outcome.blockers });
      return;
    }
    if (outcome.kind === "failed") {
      res.status(500).json({ error: "Failed to publish" });
      return;
    }

    // A dated draft leaving draft is the moment its date reaches families.
    const { updated, notice } = outcome;
    if (notice) await pushWithin("exam published with a date", () => announceExamDate(updated, notice));
    res.json({ evaluation: updated });
  } catch (err) {
    logger.error({ err }, "publish failed");
    res.status(500).json({ error: "Failed to publish" });
  }
});

/**
 * Close an exam: the link stops admitting new sittings and new answers.
 *
 * `EvaluationStatus` carried `'closed'` from the start and nothing ever set
 * it, so a published paper stayed open until its share code expired a week
 * later. The student route treats a closed exam exactly as an unknown code
 * (`evaluationByCode`) and refuses further answers on a sitting already under
 * way (`writeGate`); handing in what was already written stays allowed.
 *
 * Re-publishing reopens it, with a fresh share-code expiry and the same code.
 */
router.post("/evaluations/:id/close", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (evaluation.status !== "published") {
      res.status(409).json({ error: "Only a published evaluation can be closed", code: "not_published" });
      return;
    }
    const [updated] = await db
      .update(evaluations)
      .set({ status: "closed", closedAt: new Date(), updatedAt: new Date() })
      .where(eq(evaluations.id, evaluation.id))
      .returning();
    res.json({ evaluation: updated });
  } catch (err) {
    logger.error({ err }, "close failed");
    res.status(500).json({ error: "Failed to close" });
  }
});

/**
 * Remove an exam from the teacher's lists (soft delete — see
 * lib/evaluationArchive.ts). Draft or closed only; students' attempts and
 * results are untouched.
 */
router.delete("/evaluations/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    // Decided on the row as it is once this request holds its lock, not on the read
    // above: publish locks the same row and flips the status, and a publish that
    // committed in between would otherwise be hidden from its teacher while its
    // student link is live (the case archiveDecision exists to refuse).
    const decision = await db.transaction(async tx => {
      const [locked] = await tx
        .select({ status: evaluations.status, archivedAt: evaluations.archivedAt })
        .from(evaluations)
        .where(eq(evaluations.id, evaluation.id))
        .for("update");
      if (!locked) return null;
      const d = archiveDecision(locked);
      if (d.ok && !d.alreadyArchived) {
        await tx
          .update(evaluations)
          .set({ archivedAt: new Date(), updatedAt: new Date() })
          .where(eq(evaluations.id, evaluation.id));
      }
      return d;
    });
    if (!decision) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (!decision.ok) {
      res.status(decision.status).json({ error: decision.error, code: decision.code });
      return;
    }
    res.json({ archived: evaluation.id });
  } catch (err) {
    logger.error({ err }, "archive evaluation failed");
    res.status(500).json({ error: "Failed to remove the evaluation" });
  }
});

/**
 * Release (or take back) this exam's results to its students — see
 * lib/resultsRelease.ts. The teacher's own button on the exam screen.
 */
router.post("/evaluations/:id/results-release", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    const decision = resultsReleaseDecision(evaluation, req.body);
    if (!decision.ok) {
      res.status(decision.status).json({ error: decision.error, code: decision.code });
      return;
    }
    if (isReadinessPaper(evaluation) && decision.released) {
      res.status(409).json({
        error: "A readiness check's results are for the teacher only.",
        code: "readiness_results_private",
      });
      return;
    }
    // A release is announced at the moment it turns on. Conditional on the
    // old value so two presses racing each other cannot both see "off" and
    // announce twice; an un-release, or a release that was already on, falls
    // through to the plain update and announces nothing.
    const [turnedOn] = decision.released
      ? await db
          .update(evaluations)
          .set({ releaseResultsToStudent: true, updatedAt: new Date() })
          .where(and(eq(evaluations.id, evaluation.id), eq(evaluations.releaseResultsToStudent, false)))
          .returning()
      : [];
    const [updated] = turnedOn
      ? [turnedOn]
      : await db
          .update(evaluations)
          .set({ releaseResultsToStudent: decision.released, updatedAt: new Date() })
          .where(eq(evaluations.id, evaluation.id))
          .returning();
    res.json({ evaluation: updated });
    if (turnedOn) {
      announceResultsRelease(turnedOn).catch(err => logger.error({ err }, "results release announcement failed"));
    }
  } catch (err) {
    logger.error({ err }, "results release failed");
    res.status(500).json({ error: "Failed to update result release" });
  }
});

/**
 * «تغذية راجعة فورية» on or off — see `feedbackReady` in
 * modules/assessment/answerReview.ts. Any status: a draft keeps it for
 * publishing, which releases the results then.
 *
 * Turning it on for an exam already published or closed releases the results
 * too, since a mark per question is a mark — the same conditional update and
 * announcement as `/results-release`, so students who already handed in hear
 * of it once. Turning it off leaves the results as they are: hiding a mark is
 * the release button's job, and nobody who turns feedback off has asked for it.
 */
router.post("/evaluations/:id/instant-feedback", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    const decision = instantFeedbackDecision(req.body);
    if (!decision.ok) {
      res.status(decision.status).json({ error: decision.error, code: decision.code });
      return;
    }
    if (isReadinessPaper(evaluation) && decision.enabled) {
      res.status(409).json({
        error: "A readiness check's results are for the teacher only.",
        code: "readiness_results_private",
      });
      return;
    }
    if (evaluation.archivedAt) {
      res.status(409).json({ error: "This evaluation was removed from your list", code: "archived" });
      return;
    }
    const updated = await applyInstantFeedback(evaluation, decision.enabled);
    res.json({ evaluation: updated });
  } catch (err) {
    logger.error({ err }, "instant feedback toggle failed");
    res.status(500).json({ error: "Failed to update instant feedback" });
  }
});

/**
 * Let students review this exam's answers (or stop) — see
 * modules/assessment/answerReview.ts. A closed exam only.
 */
router.post("/evaluations/:id/solutions", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    const decision = solutionsDecision(evaluation, req.body);
    if (!decision.ok) {
      res.status(decision.status).json({ error: decision.error, code: decision.code });
      return;
    }
    const [updated] = await db
      .update(evaluations)
      .set({ showSolutionsToStudent: decision.shown, updatedAt: new Date() })
      .where(eq(evaluations.id, evaluation.id))
      .returning();
    res.json({ evaluation: updated });
  } catch (err) {
    logger.error({ err }, "solutions visibility failed");
    res.status(500).json({ error: "Failed to update answer review" });
  }
});

/**
 * Write the worked steps a maths exam's review shows — see
 * modules/assessment/workedSteps.ts. Fills only questions that have none, so
 * pressing again after a failure costs only the ones still missing. Each call
 * asks both spend caps first; a question the model could not explain is left
 * without steps and counted, never failed for the whole paper.
 */
router.post("/evaluations/:id/worked-steps", aiLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (evaluation.subjectId !== "mathematics") {
      res.status(409).json({ error: "Worked steps are for maths exams", code: "not_math" });
      return;
    }
    const isAr = evaluation.language !== "en";
    const todo = (await liveQuestions(evaluation.id)).filter(q => needsWorkedSteps(q, isAr));
    if (todo.length > 0) assertLiveModeEnabled();

    const askedModel = getGenerationModel();
    let missed = 0;
    // ponytail: five at a time keeps a 20-question paper near one model call's
    // latency per batch; a background job if papers grow past the request timeout.
    for (let i = 0; i < todo.length; i += 5) {
      await Promise.all(
        todo.slice(i, i + 5).map(async q => {
          assertBudgetAvailable();
          await assertUserQuotaAvailable(req.user!.id);
          try {
            const completion = await completeAi({
              model: askedModel,
              maxTokens: WORKED_STEPS_TOKENS,
              messages: [
                { role: "system", content: workedStepsSystemPrompt(isAr) },
                { role: "user", content: workedStepsPrompt(stepsProblemText(q)!, correctAnswerText(q, isAr)!, isAr) },
              ],
            });
            recordUsage(completion.usage, completion.model, {
              kind: "solve",
              promptVersion: "worked-steps-1",
              userId: req.user!.id,
            });
            const steps = parseWorkedSteps(extractJSON(completion.text ?? "{}"));
            if (!steps) {
              missed++;
              return;
            }
            await db
              .update(evaluationQuestions)
              .set({ workedSteps: steps, updatedAt: new Date() })
              .where(eq(evaluationQuestions.id, q.id));
          } catch (err) {
            logger.warn({ err, questionId: q.id }, "worked steps for one question failed");
            missed++;
          }
        }),
      );
    }
    res.json({ questions: await liveQuestions(evaluation.id), missed });
  } catch (err) {
    // A model failure is caught per question above; what reaches here is a
    // spend cap, live mode being off, or the database.
    if (err instanceof AiUserQuotaExceededError || err instanceof AiBudgetExceededError || err instanceof AiLiveModeOffError) {
      respondScanError(res, err, "worked steps refused");
      return;
    }
    logger.error({ err }, "worked steps failed");
    res.status(500).json({ error: "Failed to prepare worked steps" });
  }
});

// ─── Attempts (teacher answer entry) ────────────────────────────────────────
// Creation lives here, under /evaluations, because starting an attempt needs
// the evaluation's live questions and level scale. Everything after creation
// (answers, submit) is keyed by the attempt's own id and lives in attempts.ts.

async function ownedStudent(id: string, teacherId: string) {
  const [row] = await db
    .select()
    .from(students)
    .where(and(eq(students.id, id), eq(students.teacherId, teacherId)))
    .limit(1);
  return row;
}

router.get("/evaluations/:id/attempts", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }

    const rows = await db
      .select({
        id: attempts.id,
        studentId: attempts.studentId,
        studentName: students.displayName,
        status: attempts.status,
        startedAt: attempts.startedAt,
        submittedAt: attempts.submittedAt,
        gradedAt: attempts.gradedAt,
      })
      .from(attempts)
      .innerJoin(students, eq(students.id, attempts.studentId))
      .where(eq(attempts.evaluationId, evaluation.id))
      .orderBy(asc(students.displayName));

    const attemptIds = rows.map(r => r.id);
    const results = attemptIds.length
      ? await db.select().from(attemptResults).where(inArray(attemptResults.attemptId, attemptIds))
      : [];
    const byAttempt = new Map(results.map(r => [r.attemptId, r]));

    // What the mastery gate lets a teacher do about each student. Only a
    // one-lesson quiz with the gate on has anything to offer; if the unlock
    // table has not been pushed yet, offer nothing rather than fail the screen.
    const lessons = lessonIdsForObjectiveIds(evaluation.objectiveIds);
    const gateLesson = masteryGateEnabled() && lessons.length === 1 ? lessons[0]! : null;
    let granted = new Set<string>();
    if (gateLesson && rows.length > 0) {
      try {
        const g = await db
          .select({ studentId: masteryOverrides.studentId })
          .from(masteryOverrides)
          .where(
            and(
              eq(masteryOverrides.lessonId, gateLesson),
              inArray(masteryOverrides.studentId, rows.map(r => r.studentId)),
            ),
          );
        granted = new Set(g.map(x => x.studentId));
      } catch (err) {
        if (!isSchemaMissing(err)) throw err;
        logger.error({ err }, "mastery_overrides is missing from this database; offering no unlocks");
      }
    }

    res.json({
      attempts: rows.map(r => {
        const result = byAttempt.get(r.id) ?? null;
        const passed =
          result !== null &&
          passedLessonIds([{ objectiveIds: evaluation.objectiveIds, percent: result.percent, isProvisional: result.isProvisional }], lessonIdsForObjectiveIds).length > 0;
        return {
          ...r,
          result,
          masteryUnlock: unlockState({
            gateOn: gateLesson !== null,
            lessonId: gateLesson,
            passed,
            granted: granted.has(r.studentId),
          }),
        };
      }),
    });
  } catch (err) {
    logger.error({ err }, "list attempts failed");
    res.status(500).json({ error: "Failed to load attempts" });
  }
});

/**
 * Let a student through (or take it back) on the lesson this quiz covers.
 *
 * The mastery gate holds a student behind a quiz until they pass it; this is
 * the teacher's way out for one the quiz cannot move on — out of retakes, or
 * stuck on a question that was wrong. It writes a `mastery_overrides` row,
 * which `/student/progress` counts as a pass. Refused unless the exam is a
 * one-lesson quiz, because the unlock is for a lesson, and a term test spanning
 * six of them has no single lesson to open.
 */
async function masteryUnlockTarget(
  req: AuthenticatedRequest,
  res: Parameters<Parameters<typeof router.put>[1]>[1],
): Promise<{ lessonId: string; studentId: string } | null> {
  const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
  if (!evaluation) {
    res.status(404).json({ error: "Evaluation not found" });
    return null;
  }
  const studentId = req.params["studentId"] as string;
  const student = await ownedStudent(studentId, req.user!.id);
  if (!student) {
    res.status(404).json({ error: "Student not found" });
    return null;
  }
  if (evaluation.classGroupId) {
    const [member] = await db
      .select({ id: classMemberships.studentId })
      .from(classMemberships)
      .where(and(eq(classMemberships.classGroupId, evaluation.classGroupId), eq(classMemberships.studentId, studentId)))
      .limit(1);
    if (!member) {
      res.status(404).json({ error: "Student not found" });
      return null;
    }
  }
  const lessons = lessonIdsForObjectiveIds(evaluation.objectiveIds);
  if (lessons.length !== 1) {
    res.status(409).json({ code: "not_a_quiz", error: "Only a one-lesson quiz can unlock a lesson." });
    return null;
  }
  return { lessonId: lessons[0]!, studentId };
}

function failMasteryUnlock(res: Parameters<Parameters<typeof router.put>[1]>[1], err: unknown): void {
  if (isSchemaMissing(err)) {
    logger.error({ err }, "mastery unlock failed — mastery_overrides table is missing from this database");
    res.status(503).json({ code: "mastery_unlock_unavailable", error: "Unlocking is not set up on this server yet." });
    return;
  }
  logger.error({ err }, "mastery unlock failed");
  res.status(500).json({ error: "Failed to update this student's unlock" });
}

router.put("/evaluations/:id/students/:studentId/unlock", async (req: AuthenticatedRequest, res) => {
  try {
    const target = await masteryUnlockTarget(req, res);
    if (!target) return;
    await db
      .insert(masteryOverrides)
      .values({ studentId: target.studentId, lessonId: target.lessonId, teacherId: req.user!.id })
      .onConflictDoNothing();
    res.json({ ok: true, unlocked: true });
  } catch (err) {
    failMasteryUnlock(res, err);
  }
});

router.delete("/evaluations/:id/students/:studentId/unlock", async (req: AuthenticatedRequest, res) => {
  try {
    const target = await masteryUnlockTarget(req, res);
    if (!target) return;
    await db
      .delete(masteryOverrides)
      .where(and(eq(masteryOverrides.studentId, target.studentId), eq(masteryOverrides.lessonId, target.lessonId)));
    res.json({ ok: true, unlocked: false });
  } catch (err) {
    failMasteryUnlock(res, err);
  }
});

/**
 * Find-or-create: re-opening answer entry for a student who already has an
 * attempt returns it rather than starting a second one. Teacher entry has no
 * "resume where I left off" UI of its own — the attempt itself is that state.
 */
router.post("/evaluations/:id/attempts", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (evaluation.status !== "published") {
      res.status(409).json({ error: "Publish this evaluation before entering answers" });
      return;
    }

    const studentId = trimmed(req.body?.studentId);
    if (!studentId) {
      res.status(400).json({ error: "studentId is required" });
      return;
    }
    const student = await ownedStudent(studentId, req.user!.id);
    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    const started = await findOrStartTeacherEntry({ evaluation, studentId, teacherId: req.user!.id });
    if (!started.ok) {
      if (started.code === "not_in_group") {
        res.status(403).json({ error: "This check is for a group; this student is not in it", code: "not_in_group" });
      } else if (started.code === "no_questions") {
        res.status(409).json({ error: "This evaluation has no questions" });
      } else {
        res.status(409).json({ error: "No level scale is configured for this evaluation" });
      }
      return;
    }
    if (started.created) res.status(201).json({ attempt: started.attempt, created: true });
    else res.json({ attempt: started.attempt, created: false });
  } catch (err) {
    logger.error({ err }, "create attempt failed");
    res.status(500).json({ error: "Failed to start attempt" });
  }
});

// A whole class per request, each row a find-or-create, a mark and a hand-in;
// generous for a teacher saving a mark book, a wall for a loop.
const paperTotalsLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  name: "paper-totals",
  key: (req) => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

/**
 * The class mark book: one typed total per student for a quick paper exam
 * (exactly one paper question, worth N) — see lib/paperTotals.ts. Each row is
 * saved, refused or cleared on its own and reported back; a saved row is
 * handed in, so it reaches the student and their parents once — and only once
 * — the teacher releases results.
 *
 * Published or closed: a teacher may close a paper exam after the sitting and
 * then type the totals. A draft has nothing to mark yet.
 *
 * Archived counts as "not found" here, like a missing or malformed id: the
 * exam has left the teacher's lists, and a mark book must not write to it.
 *
 * Clearing (`marks: null`) deletes a teacher-entered sitting even after
 * results are released — the app asks the teacher to confirm first; the
 * server does not refuse (the paper was never the student's).
 *
 * A row saved while results are released is pushed to that child's family
 * (lib/familyPushEvents.ts). A sitting handed in after the release through
 * `POST /attempts/:id/submit` or the student link is not — a known gap.
 */
router.put("/evaluations/:id/paper-totals", paperTotalsLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const id = req.params["id"] as string;
    const evaluation = isUuid(id) ? await ownedEvaluation(id, req.user!.id) : undefined;
    if (!evaluation || evaluation.archivedAt) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    if (evaluation.status !== "published" && evaluation.status !== "closed") {
      res.status(409).json({ code: "not_published", error: "Publish this evaluation before entering marks" });
      return;
    }
    const parsed = parsePaperTotals(req.body);
    if (!parsed.ok) {
      res.status(400).json({ code: parsed.code, error: parsed.error, ...(parsed.index === undefined ? {} : { index: parsed.index }) });
      return;
    }
    const outcome = await savePaperTotals({ evaluation, teacherId: req.user!.id, rows: parsed.rows });
    if (!outcome.ok) {
      res.status(409).json({ code: outcome.code, error: PAPER_TOTALS_REFUSAL[outcome.code] });
      return;
    }
    // A mark typed after the release is visible to the family at once
    // (studentResultReady), and the release's own announcement has already
    // gone — so announce it now. Only rows this request changed: a re-save of
    // the same total answers "unchanged" and says nothing.
    const saved = outcome.results.filter(r => r.status === "saved").map(r => r.studentId);
    if (evaluation.releaseResultsToStudent && saved.length > 0) {
      await pushWithin("paper results", () => announcePaperResults(evaluation, saved));
    }
    res.json({ maxMarks: outcome.maxMarks, results: outcome.results });
  } catch (err) {
    logger.error({ err }, "save paper totals failed");
    res.status(500).json({ error: "Failed to save the marks" });
  }
});

/**
 * The class a scanned paper is matched against: current, non-archived members
 * of the exam's class, narrowed to its audience when it is a group check — the
 * rule `PATCH /attempts/:id` already applies when it moves a paper onto a
 * student. `hasAttempt` lets the screen warn before a save that would skip them.
 */
async function scanRoster(evaluation: {
  id: string;
  teacherId: string;
  classGroupId: string | null;
}): Promise<RosterEntry[]> {
  if (!evaluation.classGroupId) return [];
  const members = await db
    .select({ id: students.id, displayName: students.displayName })
    .from(students)
    .innerJoin(classMemberships, eq(classMemberships.studentId, students.id))
    .where(
      and(
        eq(classMemberships.classGroupId, evaluation.classGroupId),
        eq(students.teacherId, evaluation.teacherId),
        isNull(students.archivedAt),
      ),
    )
    .orderBy(asc(students.displayName));
  const audience = await evaluationAudience(evaluation.id);
  const sat = await db
    .select({ studentId: attempts.studentId })
    .from(attempts)
    .where(eq(attempts.evaluationId, evaluation.id));
  const hasAttempt = new Set(sat.map(a => a.studentId));
  return members
    .filter(m => inAudience(audience, m.id))
    .map(m => ({ studentId: m.id, displayName: m.displayName, hasAttempt: hasAttempt.has(m.id) }));
}

/**
 * Read one student's marked paper: the marks, and whose it is.
 *
 * The caller sends photos one at a time (three in flight), so one bad photo
 * costs one row, not the batch. Nothing is created: no attempt, no grade. The
 * response carries the name as written, a match against the class roster done
 * here (the model never sees the roster), and the marks as proposals. A client
 * saves them through the ordinary start-attempt and marking endpoints.
 */
router.post(
  "/evaluations/:id/scan-class-paper",
  scanLimiter,
  async (req: AuthenticatedRequest, res) => {
    try {
      const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
      if (!evaluation) {
        res.status(404).json({ error: "Evaluation not found" });
        return;
      }
      // Loaded before the gate: only a paper exam may be scanned this way.
      const live = await liveQuestions(evaluation.id);
      const refused = classScanGate(evaluation, live) ?? checkScanImage(req.body?.image);
      if (refused) {
        res.status(refused.status).json({ error: refused.error, code: refused.code });
        return;
      }
      const image = req.body.image as string;

      assertLiveModeEnabled();
      assertBudgetAvailable();
      await assertUserQuotaAvailable(req.user!.id);

      if (live.length === 0) {
        res.status(409).json({ error: "This evaluation has no questions" });
        return;
      }
      const questions: ScannableQuestion[] = live.map((q, i) => ({
        questionId: q.id,
        number: i + 1,
        maxMarks: Number(q.marks),
        type: q.type,
      }));
      const roster = await scanRoster(evaluation);

      const prompt = buildScanPrompt(questions, { readName: true });
      const completion = await completeAi({
        model: getGenerationModel(),
        maxTokens: 1500,
        messages: [
          { role: "system", content: prompt.system },
          {
            role: "user",
            content: [
              { type: "text", text: prompt.user },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
      });
      const model = completion.model;
      recordUsage(completion.usage, model, {
        kind: "quiz",
        promptVersion: "scan-class-paper-1",
        userId: req.user!.id,
      });

      const raw = extractJSON(completion.text ?? "{}");
      const parsed = parseScanResponse(raw, questions);
      const nameRead = parseNameRead(raw);
      res.json({
        nameRead,
        match: matchStudent(nameRead, roster),
        proposals: parsed.proposals,
        skipped: parsed.skipped,
        writtenTotal: parseTotalRead(raw),
        model,
        saved: false,
      });
    } catch (err) {
      respondScanError(res, err, "scan class paper failed");
    }
  },
);

/**
 * Books a teacher can actually build an evaluation from.
 *
 * Math S1 units 2–4 have lessons but no objectives, so offering them would put
 * a teacher in front of a generator with no curriculum behind it. Better to say
 * the unit is not ready than to invent questions for it.
 */
/**
 * What the class as a whole missed, and what to do about it.
 *
 * The per-student view answers "how did Sara do". After marking thirty papers
 * a teacher has one question, not thirty: what do I go back over tomorrow.
 *
 * Only marked attempts count. An attempt nobody has entered marks for carries
 * an empty objective breakdown, and letting those into the aggregate would
 * quietly drag every class percentage toward zero as the roster grows —
 * "the class is at 31%" would mean "you have not finished marking".
 */
router.get("/evaluations/:id/insights", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }

    const rows = await db
      .select({
        objectiveScores: attemptResults.objectiveScores,
        isProvisional: attemptResults.isProvisional,
      })
      .from(attemptResults)
      .innerJoin(attempts, eq(attempts.id, attemptResults.attemptId))
      .where(eq(attempts.evaluationId, evaluation.id));

    const marked = rows
      .map(r => ({
        objectiveScores: (r.objectiveScores as ObjectiveScore[]) ?? [],
        isProvisional: r.isProvisional === true,
      }))
      .filter(a => a.objectiveScores.length > 0);

    // Only papers the teacher has finished marking. A provisional result is
    // scored over the questions the machine could mark, so folding it in would
    // report a partial denominator as a class percentage.
    const insights = aggregateClass(finishedAttempts(marked));

    // Curriculum objectives and a readiness check's `prior:` concepts alike.
    const byId = objectiveTitles(insights.objectiveScores.map(o => o.objectiveId));
    const nextSteps = recommendationsFor(insights, id => byId.get(id));

    // The free half of answer diagnosis: counts only, no model. `aiAvailable`
    // lets the screen offer the button only where pressing it can work.
    // Guarded on its own: a failure here must not turn the insights into a 500.
    const distractors = await safeDistractors(
      evaluation.id,
      loadDistractorSource,
      () => isDiagnoseEnabled() && isAiLiveModeOn(),
      (fields, msg) => logger.error(fields, msg),
    );

    res.json({
      insights: {
        ...insights,
        objectiveScores: insights.objectiveScores.map(o => ({
          ...o,
          title: byId.get(o.objectiveId)?.title ?? "",
          titleAr: byId.get(o.objectiveId)?.titleAr ?? "",
        })),
      },
      // Computed per request, not stored: `recommendations` is keyed by
      // attempt, and a class has no attempt to hang these off. They are also
      // cheap and change the moment one more paper is marked.
      recommendations: nextSteps,
      scope: {
        gradeId: evaluation.gradeId,
        subjectId: evaluation.subjectId,
        bookId: evaluation.bookId,
      },
      distractors,
    });
  } catch (err) {
    logger.error({ err }, "class insights failed");
    res.status(500).json({ error: "Failed to load class insights" });
  }
});

const diagnoseCache = createDiagnoseCache();
const diagnoseGate = createDiagnoseSpendGate();

/**
 * Why did the class choose that wrong answer, and how could it be reteached?
 *
 * One objective, on a teacher's tap. The counts come from code (the same tally
 * the insights route returns) and are never taken from the model; the model
 * only explains the pattern. With the flag off, live AI off, a daily cap
 * reached, a small class or no pattern, nothing is sent to a model and the
 * answer says why. The reply never carries mock text.
 *
 * Teacher-only like everything under /evaluations (router.use above), and
 * owned-or-404.
 */
router.post("/evaluations/:id/diagnose", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }
    const objectiveId = trimmed(req.body?.objectiveId);
    if (!objectiveId) {
      res.status(400).json({ error: "objectiveId is required" });
      return;
    }
    const lang = req.body?.lang === "en" ? "en" : "ar";

    const source = await loadDistractorSource(evaluation.id);
    if (!source.questions.some(q => q.objectiveId === objectiveId)) {
      res.status(404).json({ error: "Objective not in this evaluation" });
      return;
    }
    const tally = tallyClass(source.questions, source.answers, source.classPapers);
    const found = resolveObjectiveIds([objectiveId]).found[0];

    const result = await diagnoseObjective(
      {
        evaluationId: evaluation.id,
        objectiveId,
        lang,
        objectiveTitle:
          (lang === "en"
            ? found?.description || found?.descriptionAr
            : found?.descriptionAr || found?.description) || "",
        gradeId: evaluation.gradeId,
        subjectId: evaluation.subjectId,
        tally,
      },
      {
        enabled: isDiagnoseEnabled,
        liveOn: isAiLiveModeOn,
        capOpen: () => diagnoseGate.isOpen(),
        cache: diagnoseCache,
        complete: async messages => {
          assertBudgetAvailable();
          await assertUserQuotaAvailable(req.user!.id);
          const startedAt = Date.now();
          const completion = await completeAi({
            model: getGenerationModel(),
            maxTokens: 2500,
            messages: [
              { role: "system", content: messages.system },
              { role: "user", content: messages.user },
            ],
          });
          recordUsage(completion.usage, completion.model, {
            kind: DIAGNOSE_KIND,
            promptVersion: DIAGNOSE_PROMPT_VERSION,
            userId: req.user!.id,
            durationMs: Date.now() - startedAt,
          });
          diagnoseGate.add(estimateCostUsd(completion.usage, getPricing(completion.model)));
          return { text: completion.text, model: completion.model };
        },
      },
    );

    // The result's `cause` is for the log only; `diagnoseReply` builds the
    // body field by field and the result is never spread into it.
    const reply = diagnoseReply(result);
    if (reply.logCause !== undefined) logger.error({ err: reply.logCause }, "diagnose failed");
    res.status(reply.httpStatus).json(reply.body);
  } catch (err) {
    logger.error({ err }, "diagnose failed");
    res.status(500).json({ error: "Failed to diagnose" });
  }
});

router.get("/evaluations/meta/evaluable", async (_req: AuthenticatedRequest, res) => {
  try {
    // Every book with at least one objective, from the curriculum catalog —
    // a hand-kept list here silently dropped chemistry S2 when it was added.
    const books = getEvaluableBookIds()
      .map(id => ({ book: getBookById(id), objectives: getObjectivesForBook(id) }))
      .filter(b => b.book)
      .map(b => ({
        bookId: b.book!.id,
        titleAr: b.book!.titleAr,
        objectiveCount: b.objectives.length,
        evaluable: b.objectives.length > 0,
      }));
    res.json({ books, types: ALL_TYPES, difficulties: DIFFICULTIES });
  } catch (err) {
    logger.error({ err }, "evaluable meta failed");
    res.status(500).json({ error: "Failed to load metadata" });
  }
});

export default router;
