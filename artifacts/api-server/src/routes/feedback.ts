import { Router } from "express";
import { db, feedback, users } from "@workspace/db";
import { desc, eq, and, gte, lt, sql } from "drizzle-orm";
import { authMiddleware, requireRole, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { parseDateRange, UUID } from "../lib/adminMetrics.js";
import { isFeedbackRating, parseFeedbackInput } from "../lib/feedbackInput.js";
import { ideaReplyChanged, isIdeaStatus, parseIdeaReply, type IdeaStatus } from "../lib/feedbackReply.js";
import { pushWithin } from "../lib/pushWithin.js";
import { notifyAuthorOfIdeaReply } from "../lib/ideaReplyNotify.js";

const router = Router();

const ADMIN_ROLES = ["school_admin", "system_admin"];

// POST /feedback — any signed-in user: a thumb on the content they were just
// shown, or a feature idea from «اقترح ميزة» (rating 'idea'). See feedbackInput.ts.
router.post("/feedback", authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseFeedbackInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const [row] = await db
      .insert(feedback)
      .values({ userId: req.user!.id, ...parsed.value })
      .returning();

    res.status(201).json(row);
  } catch (err) {
    logger.error({ err }, "submit feedback failed");
    res.status(500).json({ error: "Failed to submit feedback" });
  }
});

// "Unseen" = answered, and not opened since: the author's own marker is null or older than the answer.
const unseenSql = sql<boolean>`(${feedback.answeredAt} IS NOT NULL AND (${feedback.seenByAuthorAt} IS NULL OR ${feedback.seenByAuthorAt} < ${feedback.answeredAt}))`;

// GET /feedback/mine — the caller's own ideas (never thumbs), newest first; `?summary=1` is only the two numbers the Profile dot needs.
// Declared before any /feedback/:id route.
router.get("/feedback/mine", authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const mine = and(eq(feedback.userId, req.user!.id), eq(feedback.rating, "idea"));
    if (req.query["summary"] === "1") {
      const [row] = await db
        .select({ total: sql<number>`count(*)::int`, unseen: sql<number>`count(*) FILTER (WHERE ${unseenSql})::int` })
        .from(feedback)
        .where(mine);
      res.json({ total: row?.total ?? 0, unseen: row?.unseen ?? 0 });
      return;
    }
    const items = await db
      .select({
        id: feedback.id,
        comment: feedback.comment,
        status: feedback.status,
        reply: feedback.reply,
        createdAt: feedback.createdAt,
        answeredAt: feedback.answeredAt,
        unseen: unseenSql,
      })
      .from(feedback)
      .where(mine)
      .orderBy(desc(feedback.createdAt))
      .limit(100);
    res.json({ items });
  } catch (err) {
    logger.error({ err }, "list my ideas failed");
    res.status(500).json({ error: "Failed to fetch your ideas" });
  }
});

// POST /feedback/mine/seen — the author opened «اقتراحاتي»: every answered idea of theirs is now seen. Idempotent.
router.post("/feedback/mine/seen", authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(feedback)
      .set({ seenByAuthorAt: new Date() })
      .where(and(eq(feedback.userId, req.user!.id), eq(feedback.rating, "idea"), sql`${feedback.answeredAt} IS NOT NULL`));
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "mark ideas seen failed");
    res.status(500).json({ error: "Failed to mark your ideas as seen" });
  }
});

// GET /feedback — admin only. Paginated, newest first, optional rating/materialType filters.
router.get("/feedback", authMiddleware, requireRole(...ADMIN_ROLES), async (req, res) => {
  try {
    const { rating, status, materialType, limit, offset } = req.query as {
      rating?: string;
      status?: string;
      materialType?: string;
      limit?: string;
      offset?: string;
    };

    const pageSize = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const parsedOffset = Math.floor(Number(offset));
    const pageOffset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;
    const range = parseDateRange(req.query as Record<string, unknown>);
    if ("error" in range) {
      res.status(400).json({ error: range.error });
      return;
    }

    const conditions = [
      isFeedbackRating(rating) ? eq(feedback.rating, rating) : undefined,
      isIdeaStatus(status) ? eq(feedback.status, status) : undefined,
      materialType ? eq(feedback.materialType, materialType) : undefined,
      range.from ? gte(feedback.createdAt, range.from) : undefined,
      range.to ? lt(feedback.createdAt, range.to) : undefined,
    ].filter((c): c is NonNullable<typeof c> => c !== undefined);
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await db
      .select({
        id: feedback.id,
        materialType: feedback.materialType,
        toolId: feedback.toolId,
        rating: feedback.rating,
        comment: feedback.comment,
        status: feedback.status,
        reply: feedback.reply,
        answeredAt: feedback.answeredAt,
        createdAt: feedback.createdAt,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        userEmail: users.email,
      })
      .from(feedback)
      .innerJoin(users, eq(feedback.userId, users.id))
      .where(where)
      .orderBy(desc(feedback.createdAt))
      .limit(pageSize)
      .offset(pageOffset);

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(feedback)
      .where(where);

    res.json({ items: rows, total: count, limit: pageSize, offset: pageOffset });
  } catch (err) {
    logger.error({ err }, "list feedback failed");
    res.status(500).json({ error: "Failed to fetch feedback" });
  }
});

// DELETE /feedback/:id — admin only. "I've read this one": a note is removed
// once acted on, so the list is a to-do, not an archive. Counts in
// usage-summary drop with it, which is the honest reading of "handled". For an idea, deleting also removes the
// author's own record in «اقتراحاتي» (their reply and status go with it); the author is not told.
router.delete("/feedback/:id", authMiddleware, requireRole(...ADMIN_ROLES), async (req: AuthenticatedRequest, res) => {
  const id = req.params["id"] as string;
  if (!UUID.test(id)) {
    res.status(404).json({ error: "Feedback not found" });
    return;
  }
  try {
    const [gone] = await db.delete(feedback).where(eq(feedback.id, id)).returning({ id: feedback.id });
    if (!gone) {
      res.status(404).json({ error: "Feedback not found" });
      return;
    }
    logger.info({ actorId: req.user!.id, feedbackId: id }, "admin deleted feedback");
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "delete feedback failed");
    res.status(500).json({ error: "Failed to delete feedback" });
  }
});

// PATCH /feedback/:id — admin only. Answer an idea: a status and/or a one-line reply. Only an idea can be answered.
// Nothing changed → 200 { changed: false }, no write and no push. The author is pushed once per real change, awaited
// (Cloud Run throttles CPU after the response).
router.patch("/feedback/:id", authMiddleware, requireRole(...ADMIN_ROLES), async (req: AuthenticatedRequest, res) => {
  const id = req.params["id"] as string;
  if (!UUID.test(id)) {
    res.status(404).json({ error: "Feedback not found" });
    return;
  }
  const parsed = parseIdeaReply(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const [row] = await db.select().from(feedback).where(eq(feedback.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: "Feedback not found" });
      return;
    }
    if (row.rating !== "idea") {
      res.status(400).json({ error: "Only ideas can be answered" });
      return;
    }
    if (!ideaReplyChanged(row, parsed.value)) {
      res.json({ changed: false, status: row.status, reply: row.reply, answeredAt: row.answeredAt });
      return;
    }
    const status = parsed.value.status ?? (row.status as IdeaStatus);
    const reply = parsed.value.reply ?? row.reply;
    const [updated] = await db
      .update(feedback)
      .set({ status, reply, answeredAt: new Date(), answeredBy: req.user!.id })
      .where(eq(feedback.id, id))
      .returning();
    if (!updated) {
      // Deleted between the read above and this update: nothing was answered, so nobody is pushed.
      res.status(404).json({ error: "Feedback not found" });
      return;
    }
    logger.info({ actorId: req.user!.id, feedbackId: id, status }, "admin answered an idea");
    await pushWithin("idea reply push", () => notifyAuthorOfIdeaReply({ userId: row.userId, status, reply }));
    res.json({ changed: true, status: updated.status, reply: updated.reply, answeredAt: updated.answeredAt });
  } catch (err) {
    logger.error({ err }, "answer idea failed");
    res.status(500).json({ error: "Failed to answer the idea" });
  }
});

export default router;
