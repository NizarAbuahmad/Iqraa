/**
 * The other half of "report" — somewhere the reports go.
 *
 * `POST /messaging/reports` has existed since messaging shipped, writing rows
 * that nothing ever read: no route listed them, nothing moved `status` off
 * `open`, and nothing had ever set `chatMessages.archivedAt` even though the
 * message list already filters on it. So the button worked, the table filled
 * up, and no report could be acted on. Apple's guideline 1.2 asks for four
 * things from an app carrying user content — filtering, reporting, blocking,
 * and the developer removing content and ejecting the offender within 24
 * hours. Only the middle two existed.
 *
 * Two endpoints do the work, because a moderator does not browse and then act
 * later; they open a report and decide once. `resolve` is that decision —
 * hide the message, suspend the author, both, or neither — applied as one
 * call so a queue cannot end up with a hidden message and an open report
 * disagreeing about what happened.
 *
 * Admin-only, deliberately. The teacher who owns a thread already sees every
 * message in it, so a per-teacher queue would add no visibility; what was
 * missing is the operator-level power to act, which is what 1.2 asks of the
 * developer specifically.
 */
import { Router } from "express";
import { artifactReportLabel } from "../lib/artifactReportLabel.ts";
import {
  aiArtifacts,
  aiArtifactReports,
  bankQuestions,
  bankQuestionReports,
  chatMessages,
  chatReports,
  chatThreads,
  systemDb as db, // Acts without (or beyond) the caller's identity — see lib/db/src/scopedPool.ts.
  users,
  type ArtifactReportStatus,
  type ChatReportStatus,
} from "@workspace/db";
import { and, asc, desc, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { authMiddleware, requireRole, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { retireVariant } from "../lib/artifactCache.ts";
import { APPROVE_MAX, parseApproveBody } from "../lib/lessonExplanation.ts";
import { markApprovedForStudents } from "../lib/lessonExplanationStore.ts";
import {
  parseIdsBody, parseDraftsQuery, parseReportsQuery, parseResolveBody, lessonLabelOf, groundingOf, subjectOf, SUBJECT_PREFIX,
} from "../modules/questionBank/adminBody.ts";
import { isUuid } from "../modules/questionBank/writeBody.ts";

const router = Router();
const ADMIN_ROLES = ["school_admin", "system_admin"];
const STATUSES: ChatReportStatus[] = ["open", "reviewed", "dismissed"];

// Separate from the chat-moderation ADMIN_ROLES on purpose: artifact
// quality is a curriculum/content concern, not a per-school one, so
// school_admin is deliberately left out.
const ARTIFACT_ADMIN_ROLES = ["system_admin"];
const ARTIFACT_REPORT_STATUSES: ArtifactReportStatus[] = ["open", "approved", "dismissed"];

// Two joins onto the same table need two names, or the query silently reads
// one person's row for both sides of the report.
const reporter = alias(users, "reporter");
const reported = alias(users, "reported");

/**
 * GET /moderation/reports?status=open&limit=&offset=
 *
 * Newest first. Carries the reported message's own text and attachment
 * alongside the report, because a moderator deciding whether to hide
 * something must be able to read it without opening the thread as somebody
 * they are not.
 */
router.get("/moderation/reports", authMiddleware, requireRole(...ADMIN_ROLES), async (req, res) => {
  try {
    const { status, limit, offset } = req.query as {
      status?: string;
      limit?: string;
      offset?: string;
    };

    const pageSize = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const pageOffset = Math.max(Number(offset) || 0, 0);
    const wanted = STATUSES.includes(status as ChatReportStatus)
      ? (status as ChatReportStatus)
      : undefined;
    const where = wanted ? eq(chatReports.status, wanted) : undefined;

    const rows = await db
      .select({
        id: chatReports.id,
        reason: chatReports.reason,
        status: chatReports.status,
        createdAt: chatReports.createdAt,
        threadId: chatReports.threadId,
        threadTitle: chatThreads.title,
        messageId: chatReports.messageId,
        // Null when the report named no message, and also when the message
        // has since been deleted — `chatReports.messageId` is `set null`, so
        // "reported a person, not a post" and "the post is gone" look the
        // same here on purpose.
        messageBody: chatMessages.body,
        messageAttachmentKind: chatMessages.attachmentKind,
        messageArchivedAt: chatMessages.archivedAt,
        reporterId: reporter.id,
        reporterName: sql<string>`${reporter.firstName} || ' ' || ${reporter.lastName}`,
        reportedId: reported.id,
        reportedName: sql<string>`${reported.firstName} || ' ' || ${reported.lastName}`,
        reportedEmail: reported.email,
        reportedRole: reported.role,
        reportedSuspendedAt: reported.suspendedAt,
      })
      .from(chatReports)
      .innerJoin(reporter, eq(chatReports.reporterUserId, reporter.id))
      .innerJoin(reported, eq(chatReports.reportedUserId, reported.id))
      .innerJoin(chatThreads, eq(chatReports.threadId, chatThreads.id))
      .leftJoin(chatMessages, eq(chatReports.messageId, chatMessages.id))
      .where(where)
      .orderBy(desc(chatReports.createdAt))
      .limit(pageSize)
      .offset(pageOffset);

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(chatReports)
      .where(where);

    // The open count is what says whether the 24-hour obligation is being
    // met, so it is returned whatever the current filter is.
    const [{ count: openCount }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(chatReports)
      .where(eq(chatReports.status, "open"));

    res.json({ reports: rows, total: count, openCount });
  } catch (err) {
    logger.error({ err }, "list moderation reports failed");
    res.status(500).json({ error: "Failed to load reports" });
  }
});

/**
 * POST /moderation/reports/:id/resolve
 *
 * Body: { outcome: 'reviewed' | 'dismissed', hideMessage?: boolean,
 *         suspendUser?: boolean, suspendReason?: string }
 *
 * One call for the whole decision. `dismissed` with actions attached is
 * refused rather than quietly honoured: "there was nothing wrong here" and
 * "I hid it and suspended them" cannot both be true of one report, and a
 * queue that accepts the contradiction stops being an audit trail.
 */
router.post(
  "/moderation/reports/:id/resolve",
  authMiddleware,
  requireRole(...ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { outcome, hideMessage, suspendUser, suspendReason } = req.body as {
        outcome?: string;
        hideMessage?: boolean;
        suspendUser?: boolean;
        suspendReason?: string;
      };

      if (outcome !== "reviewed" && outcome !== "dismissed") {
        res.status(400).json({ error: "outcome must be 'reviewed' or 'dismissed'" });
        return;
      }
      if (outcome === "dismissed" && (hideMessage || suspendUser)) {
        res.status(400).json({ error: "A dismissed report cannot also hide or suspend" });
        return;
      }

      const [report] = await db
        .select()
        .from(chatReports)
        .where(eq(chatReports.id, req.params["id"] as string))
        .limit(1);
      if (!report) {
        res.status(404).json({ error: "Report not found" });
        return;
      }

      // A moderator must not be able to lock themselves — or every other
      // admin — out of the tool that reverses a suspension.
      if (suspendUser) {
        const [target] = await db
          .select({ role: users.role })
          .from(users)
          .where(eq(users.id, report.reportedUserId))
          .limit(1);
        if (!target) {
          res.status(404).json({ error: "Reported user no longer exists" });
          return;
        }
        if (ADMIN_ROLES.includes(target.role)) {
          res.status(403).json({ error: "An administrator cannot be suspended from here" });
          return;
        }
      }

      let hidden = false;
      if (hideMessage) {
        if (!report.messageId) {
          res.status(400).json({ error: "This report does not name a message to hide" });
          return;
        }
        // Hide, never delete: `chatMessages.archivedAt` is already filtered
        // out of every thread read (see routes/messaging.ts), so this removes
        // it from view while the evidence survives an appeal.
        const updated = await db
          .update(chatMessages)
          .set({ archivedAt: new Date() })
          .where(and(eq(chatMessages.id, report.messageId), sql`${chatMessages.archivedAt} is null`))
          .returning({ id: chatMessages.id });
        hidden = updated.length > 0;
      }

      if (suspendUser) {
        await db
          .update(users)
          .set({
            suspendedAt: new Date(),
            suspendedReason: (suspendReason ?? "").trim().slice(0, 500),
          })
          .where(eq(users.id, report.reportedUserId));
      }

      const [saved] = await db
        .update(chatReports)
        .set({ status: outcome })
        .where(eq(chatReports.id, report.id))
        .returning();

      // The only durable record of who did what: there is no moderation audit
      // table, and the report row holds an outcome but not an actor.
      // ponytail: logs, not a table. Add one when a second moderator exists.
      logger.info(
        {
          reportId: report.id,
          moderatorId: req.user!.id,
          outcome,
          hidden,
          suspendedUserId: suspendUser ? report.reportedUserId : undefined,
        },
        "moderation action",
      );

      res.json({ report: saved, hidden });
    } catch (err) {
      logger.error({ err }, "resolve moderation report failed");
      res.status(500).json({ error: "Failed to resolve report" });
    }
  },
);

/**
 * POST /moderation/users/:id/unsuspend
 *
 * Not folded into `resolve`: lifting a suspension is not a decision about a
 * report, and by the time someone appeals, the report that caused it is
 * closed.
 */
router.post(
  "/moderation/users/:id/unsuspend",
  authMiddleware,
  requireRole(...ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    try {
      const [updated] = await db
        .update(users)
        .set({ suspendedAt: null, suspendedReason: "" })
        .where(eq(users.id, req.params["id"] as string))
        .returning({ id: users.id, email: users.email });

      if (!updated) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      logger.info(
        { userId: updated.id, moderatorId: req.user!.id },
        "moderation suspension lifted",
      );
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err }, "unsuspend failed");
      res.status(500).json({ error: "Failed to lift the suspension" });
    }
  },
);

const artifactReporter = alias(users, "artifact_reporter");

/**
 * GET /moderation/artifact-reports?status=open&limit=&offset=
 *
 * Same shape as GET /moderation/reports: newest first, carries the
 * artifact's own kind/lesson/language and the reporter's name so an admin
 * can decide without leaving this screen.
 */
router.get(
  "/moderation/artifact-reports",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req, res) => {
    try {
      const { status, limit, offset } = req.query as {
        status?: string;
        limit?: string;
        offset?: string;
      };

      const pageSize = Math.min(Math.max(Number(limit) || 50, 1), 200);
      const pageOffset = Math.max(Number(offset) || 0, 0);
      const wanted = ARTIFACT_REPORT_STATUSES.includes(status as ArtifactReportStatus)
        ? (status as ArtifactReportStatus)
        : undefined;
      const where = wanted ? eq(aiArtifactReports.status, wanted) : undefined;

      const rows = await db
        .select({
          id: aiArtifactReports.id,
          status: aiArtifactReports.status,
          createdAt: aiArtifactReports.createdAt,
          artifactId: aiArtifactReports.artifactId,
          // What the reporter said was wrong — "" when they gave no reason.
          reason: aiArtifactReports.reason,
          kind: aiArtifacts.kind,
          lessonRef: aiArtifacts.lessonRef,
          language: aiArtifacts.language,
          artifactRetiredAt: aiArtifacts.retiredAt,
          // The admin judges the report by reading what was served, so the
          // artifact itself rides along (a page is at most 200 rows).
          content: aiArtifacts.content,
          reporterId: artifactReporter.id,
          reporterName: sql<string>`${artifactReporter.firstName} || ' ' || ${artifactReporter.lastName}`,
        })
        .from(aiArtifactReports)
        .innerJoin(aiArtifacts, eq(aiArtifactReports.artifactId, aiArtifacts.id))
        .innerJoin(artifactReporter, eq(aiArtifactReports.reporterUserId, artifactReporter.id))
        .where(where)
        .orderBy(desc(aiArtifactReports.createdAt))
        .limit(pageSize)
        .offset(pageOffset);

      const [{ count: total }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(aiArtifactReports)
        .where(where);
      const [{ count: openCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(aiArtifactReports)
        .where(eq(aiArtifactReports.status, "open"));

      res.json({
        reports: rows.map((r) => ({ ...r, label: artifactReportLabel(r.kind, r.lessonRef) })),
        total,
        openCount,
      });
    } catch (err) {
      logger.error({ err }, "list artifact reports failed");
      res.status(500).json({ error: "Failed to load reports" });
    }
  },
);

/**
 * POST /moderation/artifact-reports/:id/resolve
 *
 * Body: { outcome: 'approved' | 'dismissed' }
 *
 * `approved` calls the SAME `retireVariant` the teacher-facing route used to
 * call directly — approving a report is now the only path to that function.
 * `dismissed` only closes the report; the artifact was never touched.
 */
router.post(
  "/moderation/artifact-reports/:id/resolve",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { outcome } = req.body as { outcome?: string };
      if (outcome !== "approved" && outcome !== "dismissed") {
        res.status(400).json({ error: "outcome must be 'approved' or 'dismissed'" });
        return;
      }

      const [report] = await db
        .select()
        .from(aiArtifactReports)
        .where(eq(aiArtifactReports.id, req.params["id"] as string))
        .limit(1);
      if (!report) {
        res.status(404).json({ error: "Report not found" });
        return;
      }

      const retired = outcome === "approved" ? await retireVariant(report.artifactId) : false;
      if (outcome === "approved" && !retired) {
        // `false` is both "already retired" and a swallowed DB error. Closing
        // the report on the second would leave the bad artifact serving with
        // nothing left in the queue to say so.
        const [artifact] = await db
          .select({ retiredAt: aiArtifacts.retiredAt })
          .from(aiArtifacts)
          .where(eq(aiArtifacts.id, report.artifactId))
          .limit(1);
        if (artifact && !artifact.retiredAt) {
          res.status(500).json({ error: "Could not retire the artifact; the report is still open" });
          return;
        }
      }

      const [saved] = await db
        .update(aiArtifactReports)
        .set({ status: outcome })
        .where(eq(aiArtifactReports.id, report.id))
        .returning();

      logger.info(
        { reportId: report.id, moderatorId: req.user!.id, outcome, retired },
        "artifact-report moderation action",
      );

      res.json({ report: saved, retired });
    } catch (err) {
      logger.error({ err }, "resolve artifact report failed");
      res.status(500).json({ error: "Failed to resolve report" });
    }
  },
);

/**
 * POST /moderation/lesson-explanations/approve
 *
 * Body: { variantIds: string[] }  (1..200 uuids)
 *
 * Marks stored `lesson-teaching` rows as fit for students
 * (`ai_artifacts.student_approved_at`). `system_admin` only — the same role
 * that resolves artifact reports — because what this releases is shown to
 * minors. There is no revoke: retiring a row (an approved student report)
 * already stops it being served.
 *
 * The caller is `scripts/pregenerate.ts --approve=<review file>`, run after a
 * person has read the file and deleted the entries they reject.
 */
router.post(
  "/moderation/lesson-explanations/approve",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const ids = parseApproveBody(req.body);
    if (!ids) {
      res.status(400).json({ error: `variantIds must be 1-${APPROVE_MAX} uuids` });
      return;
    }
    try {
      const approved = await markApprovedForStudents(ids);
      logger.info(
        { moderatorId: req.user!.id, requested: ids.length, approved },
        "lesson explanations approved for students",
      );
      res.json({ requested: ids.length, approved });
    } catch (err) {
      logger.error({ err }, "approve lesson explanations failed");
      res.status(500).json({ error: "Failed to approve" });
    }
  },
);

/**
 * The question bank's approval queue. `system_admin` only, and NOT behind QUESTION_BANK_ENABLED: an admin
 * reviews the AI batch's drafts while the bank is still off. Per-route guards only, never a `router.use`
 * (this router is mounted without a prefix). Everything goes through the owner connection: catalog rows
 * have no owner, and a teacher's identity can neither see a draft nor write the catalog.
 */
const AI_CATALOG = and(
  isNull(bankQuestions.ownerId),
  eq(bankQuestions.visibility, "catalog"),
  eq(bankQuestions.origin, "ai_batch"),
);

/**
 * GET /moderation/question-bank/drafts?status=draft|approved&subject=math|chem&lessonId=&limit=&offset=
 *
 * `total` follows the filters; `openCount` is every draft whatever they are. A lesson's label is read from the
 * catalog by its id, never derived from a title.
 */
router.get(
  "/moderation/question-bank/drafts",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req, res) => {
    const parsed = parseDraftsQuery(req.query as Record<string, unknown>);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error, code: "invalid_query" });
      return;
    }
    const q = parsed.value;
    try {
      const where = and(
        AI_CATALOG,
        eq(bankQuestions.status, q.status),
        q.subject ? like(bankQuestions.lessonId, `${SUBJECT_PREFIX[q.subject]}%`) : undefined,
        q.lessonId ? eq(bankQuestions.lessonId, q.lessonId) : undefined,
      );
      const rows = await db
        .select({
          id: bankQuestions.id,
          lessonId: bankQuestions.lessonId,
          type: bankQuestions.type,
          body: bankQuestions.body,
          expectedAnswer: bankQuestions.expectedAnswer,
          difficulty: bankQuestions.difficulty,
          marks: bankQuestions.marks,
          keyBasis: bankQuestions.keyBasis,
          verification: bankQuestions.verification,
          status: bankQuestions.status,
          model: sql<string | null>`${bankQuestions.verification}->'batch'->>'model'`,
          createdAt: bankQuestions.createdAt,
        })
        .from(bankQuestions)
        .where(where)
        .orderBy(asc(bankQuestions.lessonId), asc(bankQuestions.createdAt), asc(bankQuestions.id))
        .limit(q.limit)
        .offset(q.offset);
      const [total] = await db.select({ n: sql<number>`count(*)::int` }).from(bankQuestions).where(where);
      const [open] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(bankQuestions)
        .where(and(AI_CATALOG, eq(bankQuestions.status, "draft")));
      res.json({
        items: rows.map(r => ({
          ...r,
          marks: Number(r.marks),
          subject: subjectOf(r.lessonId),
          lessonLabel: lessonLabelOf(r.lessonId),
          grounding: groundingOf(r.verification),
        })),
        total: total?.n ?? 0,
        openCount: open?.n ?? 0,
      });
    } catch (err) {
      logger.error({ err }, "question bank drafts list failed");
      res.status(500).json({ error: "Failed to load drafts" });
    }
  },
);

/**
 * POST /moderation/question-bank/approve   Body: { ids: uuid[1..200] }
 *
 * One statement. It can only move a catalog `ai_batch` DRAFT, so a book row, a private row, a retired row and an
 * already-approved row are out of its reach and a repeat approves nothing. Approval never downgrades `verified`
 * (the verifier's word outranks an admin's reading), and the raw verdict stays in `verification`.
 */
router.post(
  "/moderation/question-bank/approve",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const ids = parseIdsBody(req.body);
    if (!ids) {
      res.status(400).json({ error: "ids must be 1-200 question ids", code: "invalid_ids" });
      return;
    }
    try {
      const done = await db
        .update(bankQuestions)
        .set({
          status: "approved",
          approvedBy: req.user!.id,
          approvedAt: sql`now()`,
          updatedAt: sql`now()`,
          keyBasis: sql`CASE WHEN ${bankQuestions.keyBasis} = 'verified' THEN 'verified' ELSE 'admin_approved_ai' END`,
        })
        .where(and(inArray(bankQuestions.id, ids), eq(bankQuestions.status, "draft"), AI_CATALOG))
        .returning({ id: bankQuestions.id });
      logger.info({ moderatorId: req.user!.id, requested: ids.length, approved: done.length }, "question bank drafts approved");
      res.json({ requested: ids.length, approved: done.length });
    } catch (err) {
      logger.error({ err }, "approve question bank drafts failed");
      res.status(500).json({ error: "Failed to approve" });
    }
  },
);

/**
 * POST /moderation/question-bank/retire   Body: { ids: uuid[1..200] }
 *
 * Soft: the row stays (its stem keeps its slot, so a re-run of the batch does not bring it back) and a copy
 * already on an evaluation or a saved paper is a snapshot and does not change. A teacher's private row is out of
 * reach (they retire their own). Any CATALOG row can be retired here, a book row included; the screen lists only
 * `ai_batch` rows.
 */
router.post(
  "/moderation/question-bank/retire",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const ids = parseIdsBody(req.body);
    if (!ids) {
      res.status(400).json({ error: "ids must be 1-200 question ids", code: "invalid_ids" });
      return;
    }
    try {
      const done = await db
        .update(bankQuestions)
        .set({ status: "retired", updatedAt: sql`now()` })
        .where(and(
          inArray(bankQuestions.id, ids),
          isNull(bankQuestions.ownerId),
          eq(bankQuestions.visibility, "catalog"),
          inArray(bankQuestions.status, ["draft", "approved"]),
        ))
        .returning({ id: bankQuestions.id });
      logger.info({ moderatorId: req.user!.id, requested: ids.length, retired: done.length }, "question bank rows retired");
      res.json({ requested: ids.length, retired: done.length });
    } catch (err) {
      logger.error({ err }, "retire question bank rows failed");
      res.status(500).json({ error: "Failed to retire" });
    }
  },
);

/**
 * GET /moderation/question-bank/reports?status=open|approved|dismissed&limit=&offset=
 *
 * Teachers' reports on a catalog question, newest first. `total` follows the status filter; `openCount` is every
 * open report, and each item's `openCount` is the open reports on that question, whatever the filter. Read through
 * the owner connection: the app role sees only a teacher's own reports. The lesson label comes from the catalog
 * by id, as in the drafts list.
 */
router.get(
  "/moderation/question-bank/reports",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req, res) => {
    const parsed = parseReportsQuery(req.query as Record<string, unknown>);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error, code: "invalid_query" });
      return;
    }
    const q = parsed.value;
    try {
      const where = eq(bankQuestionReports.status, q.status);
      const rows = await db
        .select({
          id: bankQuestionReports.id,
          status: bankQuestionReports.status,
          createdAt: bankQuestionReports.createdAt,
          reason: bankQuestionReports.reason,
          reporterName: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
          openCount: sql<number>`(SELECT count(*)::int FROM bank_question_reports o WHERE o.question_id = ${bankQuestionReports.questionId} AND o.status = 'open')`,
          questionId: bankQuestions.id,
          lessonId: bankQuestions.lessonId,
          type: bankQuestions.type,
          body: bankQuestions.body,
          expectedAnswer: bankQuestions.expectedAnswer,
          keyBasis: bankQuestions.keyBasis,
          verification: bankQuestions.verification,
          origin: bankQuestions.origin,
          questionStatus: bankQuestions.status,
        })
        .from(bankQuestionReports)
        .innerJoin(bankQuestions, eq(bankQuestions.id, bankQuestionReports.questionId))
        .innerJoin(users, eq(users.id, bankQuestionReports.reporterUserId))
        .where(where)
        .orderBy(desc(bankQuestionReports.createdAt), desc(bankQuestionReports.id))
        .limit(q.limit)
        .offset(q.offset);
      const [total] = await db.select({ n: sql<number>`count(*)::int` }).from(bankQuestionReports).where(where);
      const [open] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(bankQuestionReports)
        .where(eq(bankQuestionReports.status, "open"));
      res.json({
        items: rows.map(r => ({ ...r, lessonLabel: lessonLabelOf(r.lessonId) })),
        total: total?.n ?? 0,
        openCount: open?.n ?? 0,
      });
    } catch (err) {
      logger.error({ err }, "question bank reports list failed");
      res.status(500).json({ error: "Failed to load reports" });
    }
  },
);

/**
 * POST /moderation/question-bank/reports/:id/resolve   Body: { outcome: 'approved' | 'dismissed' }
 *
 * One transaction. The report row is locked first, so two admins (or a double tap) cannot both resolve it: the
 * second sees it closed and gets 409. `dismissed` closes that report only. `approved` soft-retires the question
 * (as the retire route does: the stem keeps its slot) and closes EVERY open report on it; a question already
 * retired still closes them. If either write fails the transaction rolls back and the report stays open.
 */
router.post(
  "/moderation/question-bank/reports/:id/resolve",
  authMiddleware,
  requireRole(...ARTIFACT_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params["id"] ?? "");
    if (!isUuid(id)) {
      res.status(404).json({ error: "Report not found", code: "not_found" });
      return;
    }
    const outcome = parseResolveBody(req.body);
    if (!outcome) {
      res.status(400).json({ error: "outcome must be approved or dismissed", code: "invalid_outcome" });
      return;
    }
    const adminId = req.user!.id;
    try {
      const result = await db.transaction(async tx => {
        const [report] = await tx
          .select({ id: bankQuestionReports.id, questionId: bankQuestionReports.questionId, status: bankQuestionReports.status })
          .from(bankQuestionReports)
          .where(eq(bankQuestionReports.id, id))
          .for("update");
        if (!report) return { kind: "not_found" as const };
        if (report.status !== "open") return { kind: "already_resolved" as const };

        let retired = false;
        if (outcome === "approved") {
          const done = await tx
            .update(bankQuestions)
            .set({ status: "retired", updatedAt: sql`now()` })
            .where(and(
              eq(bankQuestions.id, report.questionId),
              isNull(bankQuestions.ownerId),
              eq(bankQuestions.visibility, "catalog"),
              sql`${bankQuestions.status} <> 'retired'`,
            ))
            .returning({ id: bankQuestions.id });
          retired = done.length > 0;
        }
        const closedRows = await tx
          .update(bankQuestionReports)
          .set({ status: outcome, resolvedAt: sql`now()`, resolvedBy: adminId })
          .where(
            outcome === "approved"
              ? and(eq(bankQuestionReports.questionId, report.questionId), eq(bankQuestionReports.status, "open"))
              : and(eq(bankQuestionReports.id, id), eq(bankQuestionReports.status, "open")),
          )
          .returning({ id: bankQuestionReports.id });
        return { kind: "ok" as const, retired, closed: closedRows.length };
      });
      if (result.kind === "not_found") {
        res.status(404).json({ error: "Report not found", code: "not_found" });
        return;
      }
      if (result.kind === "already_resolved") {
        res.status(409).json({ error: "Report already resolved", code: "already_resolved" });
        return;
      }
      logger.info({ moderatorId: adminId, reportId: id, outcome, retired: result.retired, closed: result.closed }, "question bank report resolved");
      res.json({ report: { id, status: outcome }, retired: result.retired, closed: result.closed });
    } catch (err) {
      logger.error({ err }, "resolve question bank report failed");
      res.status(500).json({ error: "Failed to resolve report" });
    }
  },
);

export default router;
