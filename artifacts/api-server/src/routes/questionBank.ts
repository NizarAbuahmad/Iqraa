/**
 * The question bank (`/question-bank/*`), read side. Off unless
 * QUESTION_BANK_ENABLED=true.
 *
 * - `GET /question-bank/questions?lessonId=&scope=&type=&difficulty=&limit=&offset=`
 *   — the approved catalog plus the caller's own non-retired questions, `{ items, total }`. The query's
 *   WHERE mirrors the select policy, so this holds without RLS_ENFORCE; row-level security is the second wall.
 *
 * Auth runs first, so an unauthenticated caller gets 401 whatever the flag says;
 * a teacher gets 404 while the flag is off.
 */
import { Router, type Response } from "express";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { questionBankEnabled } from "../lib/features.js";
import { logger } from "../lib/logger";
import { listBankQuestions } from "../modules/questionBank/list.ts";
import { parseListQuery } from "../modules/questionBank/listQuery.ts";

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

export default router;
