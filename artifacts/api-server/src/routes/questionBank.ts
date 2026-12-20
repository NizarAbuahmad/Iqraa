/**
 * The question bank (`/question-bank/*`): read, and a teacher's own saves. Off unless
 * QUESTION_BANK_ENABLED=true.
 *
 * - `GET /question-bank/questions?lessonId=&scope=&type=&difficulty=&limit=&offset=`
 *   — the approved catalog plus the caller's own non-retired questions, `{ items, total }`. The query's
 *   WHERE mirrors the select policy, so this holds without RLS_ENFORCE; row-level security is the second wall.
 *
 * - `POST /question-bank/questions` — save one of the caller's own evaluation questions
 *   (`{ evaluationQuestionId, lessonId }`) or a question's content (`{ lessonId, origin?, question }`).
 *   201 `{ item, created: true }`; 200 `{ item, created: false }` for a stem already in their bank.
 *   The key basis, status, visibility and owner are the server's; no other body key is read.
 * - `PATCH /question-bank/questions/:id` — difficulty, marks, objectiveId, competencyKey only.
 * - `DELETE /question-bank/questions/:id` — retire it, 204.
 * Another teacher's row, a catalog row or a retired one is 404 to all three, never 403.
 * - `POST /question-bank/questions/:id/report` — report an approved catalog question (`{ reason? }`), 201
 *   `{ reported, created: true }`, or 200 `created: false` for a repeat. Anything else is 404.
 *
 * Auth runs first, so an unauthenticated caller gets 401 whatever the flag says;
 * a teacher gets 404 while the flag is off.
 */
import { Router, type Response } from "express";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { questionBankEnabled } from "../lib/features.js";
import { logger } from "../lib/logger";
import { listBankQuestions, toDto } from "../modules/questionBank/list.ts";
import { parseListQuery } from "../modules/questionBank/listQuery.ts";
import { rebuildQuestion } from "../modules/questionBank/rebuild.ts";
import { patchBankQuestion, retireBankQuestion, saveToBank, type SaveInput } from "../modules/questionBank/save.ts";
import { isUuid, parsePatchBody, parseSaveBody } from "../modules/questionBank/writeBody.ts";
import { getLessonById } from "@workspace/curriculum";
import { notifyAdminsOfBankQuestionReport } from "../lib/adminNotify.ts";
import { shouldNotifyAdminsOfBankReport } from "../lib/bankReportPush.ts";
import { pushWithin } from "../lib/pushWithin.ts";
import { reportBankQuestion } from "../modules/questionBank/report.ts";
import { parseReportBody } from "../modules/questionBank/reportBody.ts";
import { createRateLimiter } from "../lib/rateLimit.js";

const router = Router();
// Path-scoped: this router is mounted without a prefix, so an unscoped guard would cover every later router.
router.use("/question-bank", authMiddleware, requireRole(...TEACHER_ROLES));
router.use("/question-bank", (_req, res: Response, next) => {
  if (!questionBankEnabled()) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  next();
});

router.get("/question-bank/questions", async (req: AuthenticatedRequest, res: Response) => {
  const parsed = parseListQuery(req.query);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    res.json(await listBankQuestions(req.user!.id, parsed.value));
  } catch (err) {
    logger.error({ err }, "question bank list failed");
    res.status(500).json({ error: "Could not load the question bank" });
  }
});

// After the guards, so it counts only signed-in teachers, one bucket each.
const writeLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  name: "question-bank-write",
  key: req => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

const notFound = (res: Response) => res.status(404).json({ error: "Question not found", code: "not_found" });

router.post("/question-bank/questions", writeLimiter, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = parseSaveBody(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error, code: parsed.code });
    return;
  }
  const body = parsed.value;
  let input: SaveInput;
  if (body.from === "content") {
    const rebuilt = rebuildQuestion(body.question);
    if (!rebuilt.ok) {
      res.status(400).json({ error: rebuilt.error, code: rebuilt.code });
      return;
    }
    input = { from: "content", origin: body.origin, lessonId: body.lessonId, question: rebuilt.value };
  } else {
    input = body;
  }
  try {
    const userId = req.user!.id;
    const result = await saveToBank(userId, input);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, code: result.code });
      return;
    }
    res.status(result.created ? 201 : 200).json({ item: toDto(result.row, userId), created: result.created });
  } catch (err) {
    logger.error({ err }, "question bank save failed");
    res.status(500).json({ error: "Could not save the question" });
  }
});

router.patch("/question-bank/questions/:id", writeLimiter, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params["id"];
  if (!isUuid(id)) {
    notFound(res);
    return;
  }
  const parsed = parsePatchBody(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error, code: parsed.code });
    return;
  }
  try {
    const userId = req.user!.id;
    const row = await patchBankQuestion(userId, id, parsed.value);
    if (!row) {
      notFound(res);
      return;
    }
    res.json({ item: toDto(row, userId) });
  } catch (err) {
    logger.error({ err }, "question bank patch failed");
    res.status(500).json({ error: "Could not change the question" });
  }
});

router.delete("/question-bank/questions/:id", writeLimiter, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params["id"];
  if (!isUuid(id)) {
    notFound(res);
    return;
  }
  try {
    if (!(await retireBankQuestion(req.user!.id, id))) {
      notFound(res);
      return;
    }
    res.status(204).end();
  } catch (err) {
    logger.error({ err }, "question bank retire failed");
    res.status(500).json({ error: "Could not remove the question" });
  }
});

router.post("/question-bank/questions/:id/report", writeLimiter, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params["id"];
  if (!isUuid(id)) {
    notFound(res);
    return;
  }
  const parsed = parseReportBody(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error, code: parsed.code });
    return;
  }
  try {
    const { reason } = parsed.value;
    const result = await reportBankQuestion(req.user!.id, id, reason);
    if (!result.ok) {
      notFound(res);
      return;
    }
    if (shouldNotifyAdminsOfBankReport({ created: result.created, role: req.user!.role })) {
      // Awaited, but capped at 4 s: Cloud Run throttles CPU once the response is sent, so work left running
      // after `res.json` can stall until the next request. `pushWithin` never throws.
      const lessonLabel = getLessonById(result.lessonId)?.title ?? result.lessonId;
      await pushWithin("question bank report notice", () =>
        notifyAdminsOfBankQuestionReport({ lessonLabel, reason: reason || undefined }),
      );
    }
    res.status(result.created ? 201 : 200).json({ reported: true, created: result.created });
  } catch (err) {
    logger.error({ err }, "question bank report failed");
    res.status(500).json({ error: "Could not file the report" });
  }
});

export default router;
