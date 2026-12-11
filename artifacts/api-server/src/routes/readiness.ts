/**
 * The readiness check («اختبار جاهزية»): a short paper on a unit's prior
 * concepts, sent from the lesson-plan screen before the lesson.
 *
 * - `POST /readiness/draft` — the model writes one question per concept. Not
 *   stored: the teacher reviews and edits it first.
 * - `POST /readiness` — stores the teacher's paper as a draft evaluation for
 *   one of their classes. The app then publishes it with the ordinary
 *   `POST /evaluations/:id/publish`, so share codes, expiry and audience rules
 *   are the exams' own.
 * - `GET /readiness/latest?lessonId=` — the newest such paper for the lesson,
 *   with per-concept results (most missed first) from marked attempts only.
 *
 * Logic lives in `modules/assessment/readiness.ts`.
 */
import { Router, type Response } from "express";
import { db, attemptResults, attempts, classGroups, evaluationQuestions, evaluations, levelScales } from "@workspace/db";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { createRateLimiter } from "../lib/rateLimit";
import { logger } from "../lib/logger";
import { findLiveClass } from "../lib/classOwnership.js";
import {
  AiBudgetExceededError,
  AiLiveModeOffError,
  AiUserQuotaExceededError,
  assertBudgetAvailable,
  assertLiveModeEnabled,
  assertUserQuotaAvailable,
  getGenerationModel,
  recordUsage,
} from "../lib/aiBudget.ts";
import { completeAi } from "../lib/aiComplete.ts";
import { extractJSON } from "../lib/generationShape.ts";
import { aggregateClass, finishedAttempts } from "../modules/assessment/classInsights";
import { QUESTION_TYPES } from "../modules/assessment/questionTypes";
import type { ObjectiveScore } from "../modules/assessment/scoring";
import {
  parseReadinessCreate,
  parseReadinessDraft,
  readinessPrompt,
  readinessQuestionRow,
  readinessResults,
  readinessScope,
} from "../modules/assessment/readiness.ts";

const router = Router();
// Path-scoped: unscoped, this would guard every router mounted after it.
router.use("/readiness", authMiddleware, requireRole(...TEACHER_ROLES));

const draftLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  name: "ai-readiness-draft",
  key: req => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

function respondAiError(res: Response, err: unknown): void {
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
  logger.error({ err }, "readiness draft failed");
  res.status(502).json({ error: "Could not write the questions. Try again, or write them yourself.", code: "ai_unavailable" });
}

router.get("/readiness/concepts", (req: AuthenticatedRequest, res) => {
  const lessonId = typeof req.query["lessonId"] === "string" ? req.query["lessonId"] : "";
  const scope = readinessScope(lessonId);
  if (!scope) {
    res.status(404).json({ error: "This lesson has no prior-knowledge list", code: "no_prior_knowledge" });
    return;
  }
  res.json({ lessonTitle: scope.lessonTitle, concepts: scope.concepts });
});

router.post("/readiness/draft", draftLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const lessonId = typeof body["lessonId"] === "string" ? body["lessonId"] : "";
    const language = body["language"] === "en" ? "en" : "ar";
    const scope = readinessScope(lessonId);
    if (!scope) {
      res.status(404).json({ error: "This lesson has no prior-knowledge list", code: "no_prior_knowledge" });
      return;
    }

    assertLiveModeEnabled();
    assertBudgetAvailable();
    await assertUserQuotaAvailable(req.user!.id);

    const prompt = readinessPrompt(scope, language);
    const completion = await completeAi({
      model: getGenerationModel(),
      maxTokens: 2000,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
    });
    recordUsage(completion.usage, completion.model, {
      kind: "quiz",
      promptVersion: "readiness-1",
      userId: req.user!.id,
    });
    const questions = parseReadinessDraft(extractJSON(completion.text ?? "{}"), scope.concepts);
    // `saved: false`: nothing is stored until the teacher sends the paper.
    res.json({ concepts: scope.concepts, questions, model: completion.model, saved: false });
  } catch (err) {
    respondAiError(res, err);
  }
});

// It writes an exam and its questions; the draft route has its own ceiling.
const createLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  name: "readiness-create",
  key: req => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

router.post("/readiness", createLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseReadinessCreate(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { value, scope } = parsed;
    if (!(await findLiveClass(value.classGroupId, req.user!.id))) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    const rows = value.questions.map(q => ({ q, row: readinessQuestionRow(q) }));
    const problems = rows.flatMap(({ row }, i) =>
      QUESTION_TYPES[row.type].validate({ ...row, rubric: null }).map(p => `Q${i + 1}: ${p}`),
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
      res.status(409).json({ error: "No level scale is configured.", code: "no_level_scale" });
      return;
    }

    const evaluation = await db.transaction(async tx => {
      const [row] = await tx
        .insert(evaluations)
        .values({
          teacherId: req.user!.id,
          title: value.title,
          titleAr: value.title,
          gradeId: scope.gradeId,
          subjectId: scope.subjectId,
          bookId: scope.bookId,
          unitId: scope.unitId,
          lessonId: scope.lessonId,
          // `prior:` ids, never the lesson's own objectives — see readiness.ts.
          objectiveIds: value.questions.map(q => q.objectiveId),
          difficulty: "standard",
          targetQuestionCount: value.questions.length,
          assessmentTypes: ["multiple_choice"],
          language: scope.subjectId === "english" ? "en" : value.language,
          levelScaleId: defaultScale.id,
          classGroupId: value.classGroupId,
          generator: "llm",
          generationParams: {
            readiness: {
              lessonId: scope.lessonId,
              unitId: scope.unitId,
              // Texts kept with the ids: a `prior:` id is a position in the book's
              // list, and results must stay with the concept the class was asked.
              concepts: value.questions.map(q => ({
                objectiveId: q.objectiveId,
                text: scope.concepts.find(c => c.objectiveId === q.objectiveId)?.text ?? "",
              })),
            },
          },
          totalMarks: value.questions.length.toFixed(2),
          // The teacher's alone: no marks for students or parents, and
          // `/results-release` and `/instant-feedback` refuse to turn them on.
          instantFeedback: false,
          releaseResultsToStudent: false,
        })
        .returning();
      await tx.insert(evaluationQuestions).values(
        rows.map(({ q, row: r }, i) => ({
          evaluationId: row!.id,
          orderIndex: i,
          type: r.type,
          body: r.body,
          expectedAnswer: r.expectedAnswer,
          rubric: null,
          objectiveId: q.objectiveId,
          competencyKey: "knowledge" as const,
          marks: "1.00",
          difficulty: "standard" as const,
          gradingMode: QUESTION_TYPES[r.type].defaultGradingMode,
          source: q.source ?? ("teacher" as const),
        })),
      );
      return row!;
    });
    res.status(201).json({ evaluation });
  } catch (err) {
    logger.error({ err }, "readiness create failed");
    res.status(500).json({ error: "Failed to save the readiness check" });
  }
});

router.get("/readiness/latest", async (req: AuthenticatedRequest, res) => {
  try {
    const lessonId = typeof req.query["lessonId"] === "string" ? req.query["lessonId"] : "";
    if (!lessonId) {
      res.status(400).json({ error: "lessonId is required" });
      return;
    }
    const [evaluation] = await db
      .select({
        id: evaluations.id,
        title: evaluations.titleAr,
        status: evaluations.status,
        shareCode: evaluations.shareCode,
        classGroupId: evaluations.classGroupId,
        className: sql<string | null>`coalesce(nullif(${classGroups.nameAr}, ''), ${classGroups.name})`,
        createdAt: evaluations.createdAt,
        generationParams: evaluations.generationParams,
      })
      .from(evaluations)
      .leftJoin(classGroups, eq(classGroups.id, evaluations.classGroupId))
      .where(
        and(
          eq(evaluations.teacherId, req.user!.id),
          isNull(evaluations.archivedAt),
          sql`${evaluations.generationParams} -> 'readiness' ->> 'lessonId' = ${lessonId}`,
        ),
      )
      // A paper students could sit beats a newer unpublished draft (one whose
      // publish failed), which would otherwise hide results that exist.
      .orderBy(sql`(${evaluations.status} = 'draft')`, desc(evaluations.createdAt))
      .limit(1);
    if (!evaluation) {
      res.json({ latest: null });
      return;
    }

    const rows = await db
      .select({ objectiveScores: attemptResults.objectiveScores, isProvisional: attemptResults.isProvisional })
      .from(attemptResults)
      .innerJoin(attempts, eq(attempts.id, attemptResults.attemptId))
      .where(eq(attempts.evaluationId, evaluation.id));
    const marked = finishedAttempts(
      rows
        .map(r => ({
          objectiveScores: (r.objectiveScores as ObjectiveScore[]) ?? [],
          isProvisional: r.isProvisional === true,
        }))
        .filter(a => a.objectiveScores.length > 0),
    );
    const insights = aggregateClass(marked);
    const { generationParams, ...paper } = evaluation;
    const readiness = (generationParams as { readiness?: { concepts?: unknown } } | null)?.readiness;
    res.json({
      latest: {
        ...paper,
        createdAt: evaluation.createdAt.toISOString(),
        studentCount: insights.studentCount,
        concepts: readinessResults(insights.objectiveScores, Array.isArray(readiness?.concepts) ? readiness.concepts : []),
      },
    });
  } catch (err) {
    logger.error({ err }, "readiness latest failed");
    res.status(500).json({ error: "Failed to load the readiness results" });
  }
});

export default router;
