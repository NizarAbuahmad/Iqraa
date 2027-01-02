/**
 * Person-to-person chat — direct teacher↔parent/student threads, plus
 * auto-managed class-group threads. Custom (teacher-picked) groups and
 * attachments still arrive later — see the phased rollout in the chat plan.
 * Not the AI teaching-assistant chat (that's routes/chat.ts, mounted at
 * /chat) — this is deliberately /messaging, its own namespace, so the two
 * are never ambiguous in a URL or a grep.
 *
 * Two rules carry the whole safety design here:
 *
 * 1. A direct thread may only ever have one teacher-role participant and one
 *    non-teacher (parent or student) participant — enforced in
 *    POST /messaging/threads. There is no path that creates a direct thread
 *    any other shape, which is what rules out unsupervised parent↔student or
 *    student↔student contact entirely.
 * 2. A class-group thread's membership is *derived*, not editable: it is
 *    exactly the class's teacher plus every student self-linked to a member
 *    of that class (never parents — see syncClassGroupThread). The owning
 *    teacher is included unconditionally and is the one row this sync will
 *    never remove, so a teacher who is a member of a group always stays able
 *    to see every message a minor sends in it.
 * 3. A group is an announcement channel by default: only teachers may post,
 *    until the group's owning teacher flips studentPostingEnabled. So
 *    minor-to-minor traffic does not exist anywhere unless a specific teacher
 *    deliberately turned it on for one specific group — which is what makes
 *    the consent question a per-group decision a teacher owns, rather than a
 *    property of the whole product.
 * 4. Reactions are not posts. A reaction is one of six fixed emoji, one per
 *    person per message, and is allowed in an announcement-only group where the
 *    person cannot send (see lib/messageReactions.ts). It is deliberately NOT
 *    gated by studentPostingEnabled — that gate is on POST …/messages only.
 *    Non-teachers see counts; only teacher-role viewers are told who reacted.
 *
 * Block and report sit on top of both: a block never removes anyone from a
 * shared thread or hides anything from the owning teacher, it only filters
 * the blocker's own view (see blockedSenderIds) and stops a new direct
 * thread from forming between the two. A report is an accountability log the
 * owning teacher can act on, not a moderation queue — the teacher already
 * sees the content, being a permanent participant.
 */
import { Router } from "express";
import { db, systemDb } from "@workspace/db";
import {
  chatThreads,
  chatParticipants,
  chatMessages,
  chatMessageReads,
  chatMessageReactions,
  chatBlocks,
  chatReports,
  rosterLinks,
  students,
  classGroups,
  classMemberships,
  users,
  devicePushTokens,
  type DevicePushPlatform,
} from "@workspace/db";
import { and, asc, count, desc, eq, inArray, isNull, lt, ne, notInArray, or } from "drizzle-orm";
import {
  authMiddleware,
  TEACHER_ROLES,
  type AuthenticatedRequest,
} from "../middlewares/auth.js";
import { holdScopedConnection } from "../middlewares/holdScopedConnection.js";
import { logger } from "../lib/logger.js";
import { createRateLimiter } from "../lib/rateLimit.js";
import { isAllowedReaction, reactionAccess, summarizeReactions, type ReactionSummary } from "../lib/messageReactions.ts";
import { isSchemaMissing } from "../lib/schemaMissing.js";
import { sendExpoPush, deadTokensFrom, PUSH_CHANNEL } from "../lib/pushNotifications.js";
import { UUID } from "../lib/adminMetrics.js";
import { visibleGroupMembers } from "../lib/groupMemberView.ts";
import { isHiddenFor } from "../lib/threadHiding.ts";
import { latestVisibleMessages, unreadCounts, unreadTotals } from "../lib/inboxSummary.ts";
import { isR2Configured, newChatMediaKey, presignedGetUrl, putObject } from "../lib/r2.js";
import { syncClassGroupThread } from "../lib/classThread.js";
import { pairKey, studentNamesByPair } from "../lib/chatThreadContext.js";
import { resolveReport } from "../lib/reportDecision.js";
import { pushWithin } from "../lib/pushWithin.ts";
import { alertMessageReport } from "../lib/messageReportAlert.ts";
import { EXTENSION_BY_MIME, MAX_DATA_URL_LENGTH, kindForMime, parseDataUrl } from "../lib/lessonMediaUpload.js";

const router = Router();

// Path-scoped — see the note in roster.ts. Every /messaging/* route requires
// sign-in, but (unlike roster/evaluations/workspace/generate) NOT a teacher
// role: this is the one surface parents and students are meant to reach.
router.use("/messaging", authMiddleware);

const DEFAULT_MESSAGE_LIMIT = 30;
const MAX_MESSAGE_LIMIT = 100;
const MAX_BODY_LENGTH = 4000;
/** A report's free-text reason: a sentence or two, and the moderation queue lists fifty a page. */
const MAX_REPORT_REASON_LENGTH = 1000;

function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Single exit for every messaging failure: 503 + a code when the schema is absent. Mirrors failRoster. */
function failMessaging(
  res: Parameters<Parameters<typeof router.get>[1]>[1],
  err: unknown,
  action: string,
  message: string,
): void {
  if (isSchemaMissing(err)) {
    logger.error(
      { err },
      `${action} failed — messaging tables are missing from this database. ` +
        "Run `pnpm --filter @workspace/db run push` against DATABASE_URL.",
    );
    res.status(503).json({
      code: "messaging_storage_unavailable",
      error: "Messaging storage is not set up on this server yet.",
    });
    return;
  }
  logger.error({ err }, `${action} failed`);
  res.status(500).json({ error: message });
}

function isTeacherRole(role: string): boolean {
  return TEACHER_ROLES.includes(role);
}

/** True if `otherUserId` is linked (as self or guardian) to a student this teacher owns. */
async function isConnected(teacherId: string, otherUserId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: rosterLinks.id })
    .from(rosterLinks)
    .innerJoin(students, eq(students.id, rosterLinks.studentId))
    .where(and(eq(students.teacherId, teacherId), eq(rosterLinks.userId, otherUserId)))
    .limit(1);
  return !!row;
}

/**
 * Names of the (unarchived) roster students that link each pair of accounts,
 * keyed by `pairKey(teacherId, otherUserId)`. One query for every pair asked
 * about — `pairs` is `[teacherId, otherUserId]` — so the inbox pays for it once,
 * not per thread. Over-fetches the cross product of the ids involved and lets
 * the caller pick its pairs out, which at roster scale is cheaper than building
 * an OR per thread.
 */
async function linkedStudentNames(pairs: Array<[string, string]>): Promise<Map<string, string[]>> {
  if (pairs.length === 0) return new Map();
  const teacherIds = [...new Set(pairs.map(([t]) => t))];
  const otherIds = [...new Set(pairs.map(([, o]) => o))];
  const rows = await db
    .select({ teacherId: students.teacherId, userId: rosterLinks.userId, studentName: students.displayName })
    .from(rosterLinks)
    .innerJoin(students, eq(students.id, rosterLinks.studentId))
    .where(
      and(
        inArray(students.teacherId, teacherIds),
        inArray(rosterLinks.userId, otherIds),
        isNull(students.archivedAt),
      ),
    )
    .orderBy(asc(students.displayName));
  return studentNamesByPair(rows);
}

/** A participant's own row in a thread, or null if they aren't in it. */
/**
 * Membership in a *live* thread. Archiving a class archives its thread
 * (lib/classThread.ts) but removes nobody from it, and until this filter
 * existed only the inbox honoured `archivedAt`: a student whose app still
 * held the thread id could keep reading and posting after the teacher had
 * archived the class and stopped seeing it — the unsupervised channel the
 * file header says cannot exist. Reporting passes `includeArchived` because
 * a report about an archived thread must still reach moderation.
 */
async function participantOf(
  threadId: string,
  userId: string,
  opts: { includeArchived?: boolean } = {},
) {
  // A malformed id is "not a participant" (404), not a uuid cast error (500).
  if (!UUID.test(threadId)) return null;
  const [row] = await db
    .select({ participant: chatParticipants })
    .from(chatParticipants)
    .innerJoin(chatThreads, eq(chatThreads.id, chatParticipants.threadId))
    .where(
      and(
        eq(chatParticipants.threadId, threadId),
        eq(chatParticipants.userId, userId),
        ...(opts.includeArchived ? [] : [isNull(chatThreads.archivedAt)]),
      ),
    )
    .limit(1);
  return row?.participant ?? null;
}

/**
 * The teacher who owns a group thread — its creator for a custom group, the
 * class's own teacher for a class group (whose createdBy is null by design).
 * Null for a direct thread, which has no owner: both sides are equal there.
 */
async function groupOwnerId(thread: typeof chatThreads.$inferSelect): Promise<string | null> {
  if (thread.type === "custom_group") return thread.createdBy;
  if (thread.type === "class_group" && thread.classGroupId) {
    const [group] = await db
      .select({ teacherId: classGroups.teacherId })
      .from(classGroups)
      .where(eq(classGroups.id, thread.classGroupId))
      .limit(1);
    return group?.teacherId ?? null;
  }
  return null;
}

/**
 * In the order they joined, ties broken by id. Without an ORDER BY Postgres may
 * return the rows in any order, and the same read answered differently with RLS
 * on and off (rlsDiff.test.ts). Rows added in one statement share a `created_at`,
 * so the id is what orders them. The app lists members in the order it gets them.
 */
async function participantsOf(threadId: string) {
  return db
    .select({ userId: users.id, firstName: users.firstName, lastName: users.lastName, role: users.role })
    .from(chatParticipants)
    .innerJoin(users, eq(users.id, chatParticipants.userId))
    .where(eq(chatParticipants.threadId, threadId))
    .orderBy(chatParticipants.createdAt, users.id);
}

/** A message as sent over the wire: the R2 key never leaves the server, only a time-limited signed URL (see lib/r2.ts). */
async function toClientMessage(row: typeof chatMessages.$inferSelect) {
  const { attachmentKey, ...rest } = row;
  return {
    ...rest,
    attachmentUrl: attachmentKey ? await presignedGetUrl(attachmentKey) : null,
    // Filled in by the list route; a fresh or summarised message has none to show.
    reactions: [] as ReactionSummary[],
  };
}

async function toClientMessages(rows: (typeof chatMessages.$inferSelect)[]) {
  return Promise.all(rows.map(toClientMessage));
}

/** Every userId `viewerId` has blocked — teachers never filter (see file header), so callers should skip this for them. */
async function blockedSenderIds(viewerId: string): Promise<Set<string>> {
  const rows = await db
    .select({ blockedUserId: chatBlocks.blockedUserId })
    .from(chatBlocks)
    .where(eq(chatBlocks.blockerUserId, viewerId));
  return new Set(rows.map(r => r.blockedUserId));
}

const PUSH_BODY_PREVIEW_LENGTH = 120;

/** Delete tokens Expo confirmed are gone. Called after every send, chat or test. */
async function pruneDeadTokens(results: Awaited<ReturnType<typeof sendExpoPush>>): Promise<void> {
  const dead = deadTokensFrom(results);
  if (dead.length === 0) return;
  // systemDb: a dead token belongs to whoever registered it, not to the caller.
  await systemDb.delete(devicePushTokens).where(inArray(devicePushTokens.expoPushToken, dead));
}

/**
 * The send-message and broadcast handlers await this through `pushWithin`
 * BEFORE answering: capped, and a push failure never fails the send. After the
 * response it raced the caller's next request — the block list below was read
 * whenever it ran, so an unblock sent straight after a post decided who got the
 * push — and Cloud Run throttles CPU once a response is out.
 * Skips anyone who has blocked the sender, same as the in-app view does (see
 * blockedSenderIds).
 */
async function notifyThreadParticipants(threadId: string, senderId: string, body: string): Promise<void> {
  const participants = await participantsOf(threadId);
  const recipientIds = participants.map(p => p.userId).filter(id => id !== senderId);
  if (recipientIds.length === 0) return;

  // systemDb: whether a recipient has blocked the sender is the recipient's row, not the sender's.
  const blockedByRows = await systemDb
    .select({ blockerUserId: chatBlocks.blockerUserId })
    .from(chatBlocks)
    .where(and(inArray(chatBlocks.blockerUserId, recipientIds), eq(chatBlocks.blockedUserId, senderId)));
  const blockedBy = new Set(blockedByRows.map(r => r.blockerUserId));
  const notifiable = recipientIds.filter(id => !blockedBy.has(id));
  if (notifiable.length === 0) return;

  // systemDb: pushing to other people needs their tokens.
  const tokenRows = await systemDb
    .select({ userId: devicePushTokens.userId, expoPushToken: devicePushTokens.expoPushToken })
    .from(devicePushTokens)
    .where(inArray(devicePushTokens.userId, notifiable));
  if (tokenRows.length === 0) return;

  // The app-icon badge: each recipient's whole-inbox unread count, this
  // message included — the number their bell will show once the app opens.
  const withDevices = [...new Set(tokenRows.map(t => t.userId))];
  const teacherIds = participants.filter(p => withDevices.includes(p.userId) && isTeacherRole(p.role)).map(p => p.userId);
  const unread = await unreadTotals(withDevices, teacherIds);

  const [sender] = await db
    .select({ firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(eq(users.id, senderId))
    .limit(1);
  const senderName = sender ? `${sender.firstName} ${sender.lastName}` : "Iqrra";
  const preview = body.length > PUSH_BODY_PREVIEW_LENGTH ? `${body.slice(0, PUSH_BODY_PREVIEW_LENGTH - 1)}…` : body;

  const results = await sendExpoPush(
    tokenRows.map(t => ({
      to: t.expoPushToken,
      title: senderName,
      body: preview,
      data: { threadId },
      channelId: PUSH_CHANNEL.messages,
      badge: unread.get(t.userId) ?? 0,
    })),
  );
  await pruneDeadTokens(results);
}

// ─── Contacts ────────────────────────────────────────────────────────────────

/**
 * Who this user is allowed to start a direct thread with — there is no open
 * directory, only people connected through a claimed roster link. A teacher
 * sees each of their students' guardians; a parent or student sees each
 * linked student's teacher.
 */
router.get("/messaging/contacts", async (req: AuthenticatedRequest, res) => {
  try {
    if (isTeacherRole(req.user!.role)) {
      const rows = await db
        .select({
          studentId: students.id,
          studentName: students.displayName,
          userId: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          role: users.role,
        })
        .from(students)
        .innerJoin(rosterLinks, eq(rosterLinks.studentId, students.id))
        .innerJoin(users, eq(users.id, rosterLinks.userId))
        .where(and(eq(students.teacherId, req.user!.id), isNull(students.archivedAt)))
        .orderBy(asc(students.displayName));

      // Which classes each student sits in, so the picker can offer "everyone
      // in 10-أ" rather than thirty individual ticks. A separate query and not
      // a join on `rows` above: a student belongs to many classes by design
      // (see the comment on classMemberships), so joining would multiply every
      // contact row by that student's class count and the grouping below would
      // have to undo it.
      const classRows = await db
        .select({
          studentId: classMemberships.studentId,
          id: classGroups.id,
          name: classGroups.name,
          nameAr: classGroups.nameAr,
        })
        .from(classMemberships)
        .innerJoin(classGroups, eq(classGroups.id, classMemberships.classGroupId))
        .innerJoin(students, eq(students.id, classMemberships.studentId))
        .where(and(eq(students.teacherId, req.user!.id), isNull(classGroups.archivedAt)))
        .orderBy(asc(classGroups.name));

      const classesByStudent = new Map<string, { id: string; name: string; nameAr: string }[]>();
      for (const row of classRows) {
        const list = classesByStudent.get(row.studentId);
        const entry = { id: row.id, name: row.name, nameAr: row.nameAr };
        if (list) list.push(entry);
        else classesByStudent.set(row.studentId, [entry]);
      }

      const byStudent = new Map<
        string,
        {
          studentId: string;
          studentName: string;
          classes: { id: string; name: string; nameAr: string }[];
          contacts: typeof rows;
        }
      >();
      for (const row of rows) {
        const entry = byStudent.get(row.studentId);
        if (entry) entry.contacts.push(row);
        else
          byStudent.set(row.studentId, {
            studentId: row.studentId,
            studentName: row.studentName,
            classes: classesByStudent.get(row.studentId) ?? [],
            contacts: [row],
          });
      }
      res.json({ students: [...byStudent.values()] });
      return;
    }

    const rows = await db
      .select({
        studentId: students.id,
        studentName: students.displayName,
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
      })
      .from(rosterLinks)
      .innerJoin(students, eq(students.id, rosterLinks.studentId))
      .innerJoin(users, eq(users.id, students.teacherId))
      .where(and(eq(rosterLinks.userId, req.user!.id), isNull(students.archivedAt)));

    res.json({ students: rows });
  } catch (err) {
    failMessaging(res, err, "list contacts", "Failed to load contacts");
  }
});

// ─── Threads ─────────────────────────────────────────────────────────────────

router.get("/messaging/threads", holdScopedConnection, async (req: AuthenticatedRequest, res) => {
  try {
    const mine = await db
      .select({ threadId: chatParticipants.threadId, hiddenAt: chatParticipants.hiddenAt })
      .from(chatParticipants)
      .where(eq(chatParticipants.userId, req.user!.id));

    if (mine.length === 0) {
      res.json({ threads: [] });
      return;
    }

    const threadIds = mine.map(m => m.threadId);
    const hiddenAtByThread = new Map(mine.map(m => [m.threadId, m.hiddenAt]));

    const threadRows = await db
      .select()
      .from(chatThreads)
      .where(and(inArray(chatThreads.id, threadIds), isNull(chatThreads.archivedAt)));

    // The other person in a *direct* thread only. Group threads used to get
    // an arbitrary other member here — usually a classmate's name, sent to a
    // child who never asked for it, and read by nothing (the client names a
    // group by its title).
    const directIds = threadRows.filter(t => t.type === "direct").map(t => t.id);
    const otherParticipants = directIds.length
      ? await db
          .select({
            threadId: chatParticipants.threadId,
            userId: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            role: users.role,
            subjectIds: users.subjectIds,
          })
          .from(chatParticipants)
          .innerJoin(users, eq(users.id, chatParticipants.userId))
          .where(and(inArray(chatParticipants.threadId, directIds), ne(chatParticipants.userId, req.user!.id)))
      : [];

    // Which students connect me to each of them — one query for the whole
    // inbox. The teacher is whichever side holds a teacher role (exactly one
    // does — POST /messaging/threads), so the pair is the same whoever looks.
    const meIsTeacher = isTeacherRole(req.user!.role);
    const pairOf = (otherId: string): [string, string] =>
      meIsTeacher ? [req.user!.id, otherId] : [otherId, req.user!.id];
    const studentNames = await linkedStudentNames(otherParticipants.map(p => pairOf(p.userId)));
    const otherByThread = new Map(
      otherParticipants.map(p => [
        p.threadId,
        { ...p, aboutStudents: studentNames.get(pairKey(...pairOf(p.userId))) ?? [] },
      ]),
    );

    // Teachers never filter blocked senders (see file header) — only worth
    // the extra query for a non-teacher viewer.
    const blocked = isTeacherRole(req.user!.role) ? [] : [...(await blockedSenderIds(req.user!.id))];

    // The latest message and the unread count per thread, asked of the
    // database — see lib/inboxSummary.ts for why this no longer loads every
    // message of every thread.
    const liveIds = threadRows.map(t => t.id);
    const [latestRows, unreadByThread] = await Promise.all([
      latestVisibleMessages(liveIds, blocked),
      unreadCounts(liveIds, req.user!.id, blocked),
    ]);
    const latestByThread = new Map(latestRows.map(m => [m.threadId, m]));

    // First names for the senders of each thread's last message, so the
    // client can show "Ahmad: Hi" instead of just "Hi".
    const lastSenderIds = [...new Set(latestRows.map(m => m.senderId))];
    const senderRows = lastSenderIds.length
      ? await db.select({ id: users.id, firstName: users.firstName }).from(users).where(inArray(users.id, lastSenderIds))
      : [];
    const senderNames = new Map(senderRows.map(u => [u.id, u.firstName]));

    // «حذف المحادثة» / «إخفاء المجموعة» — see lib/threadHiding.ts.
    const shownRows = threadRows.filter(
      t => !isHiddenFor(hiddenAtByThread.get(t.id), latestByThread.get(t.id)?.createdAt),
    );
    const threads = await Promise.all(shownRows.map(async thread => {
      const latest = latestByThread.get(thread.id);
      const lastMessage = latest
        ? { ...await toClientMessage(latest), senderName: senderNames.get(latest.senderId) ?? null }
        : null;
      const unreadCount = unreadByThread.get(thread.id) ?? 0;

      return {
        id: thread.id,
        type: thread.type,
        title: thread.title,
        titleAr: thread.titleAr,
        createdBy: thread.createdBy,
        otherParticipant: otherByThread.get(thread.id) ?? null,
        lastMessage,
        unreadCount,
        updatedAt: thread.updatedAt,
      };
    }));

    threads.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    res.json({ threads });
  } catch (err) {
    failMessaging(res, err, "list threads", "Failed to load threads");
  }
});

/**
 * Get-or-create the direct thread between two accounts and make sure `userId`
 * has it in their inbox. Shared by POST /messaging/threads and the broadcast
 * route below — both callers have already checked the pair is allowed.
 */
async function openDirectThread(userId: string, counterpartUserId: string): Promise<typeof chatThreads.$inferSelect> {
  const directKey = [userId, counterpartUserId].sort().join(":");

  let [thread] = await db.select().from(chatThreads).where(eq(chatThreads.directKey, directKey)).limit(1);
  if (!thread) {
    const inserted = await db
      .insert(chatThreads)
      .values({ type: "direct", directKey, createdBy: userId })
      .onConflictDoNothing()
      .returning();
    thread = inserted[0];
    if (!thread) {
      // Lost a create race to a concurrent request — the row exists now.
      [thread] = await db.select().from(chatThreads).where(eq(chatThreads.directKey, directKey)).limit(1);
    }
  }
  if (!thread) throw new Error("Failed to create thread");

  await db
    .insert(chatParticipants)
    .values([
      { threadId: thread.id, userId },
      { threadId: thread.id, userId: counterpartUserId },
    ])
    .onConflictDoNothing();

  // Opening the conversation again is asking for it back.
  await db
    .update(chatParticipants)
    .set({ hiddenAt: null })
    .where(and(eq(chatParticipants.threadId, thread.id), eq(chatParticipants.userId, userId)));

  return thread;
}

/**
 * Get-or-create a direct thread. The only rule that matters here: exactly one
 * side must be a teacher, and the two must already be connected through a
 * claimed roster link — see the file header.
 */
router.post("/messaging/threads", async (req: AuthenticatedRequest, res) => {
  try {
    const counterpartUserId = trimmed(req.body?.counterpartUserId);
    if (!counterpartUserId) {
      res.status(400).json({ error: "counterpartUserId is required" });
      return;
    }
    if (counterpartUserId === req.user!.id) {
      res.status(400).json({ error: "Cannot start a thread with yourself", code: "invalid_input" });
      return;
    }

    const [counterpart] = await db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(eq(users.id, counterpartUserId))
      .limit(1);
    if (!counterpart) {
      res.status(404).json({ error: "User not found", code: "not_found" });
      return;
    }

    const meIsTeacher = isTeacherRole(req.user!.role);
    const counterpartIsTeacher = isTeacherRole(counterpart.role);
    if (meIsTeacher === counterpartIsTeacher) {
      res.status(403).json({ error: "Direct messages are only between a teacher and a parent or student", code: "same_side" });
      return;
    }

    const teacherId = meIsTeacher ? req.user!.id : counterpart.id;
    const otherId = meIsTeacher ? counterpart.id : req.user!.id;
    if (!(await isConnected(teacherId, otherId))) {
      res.status(403).json({ error: "You are not connected to this person", code: "not_connected" });
      return;
    }

    // systemDb: a block in either direction stops a new thread, and one direction is the other person's row.
    const [existingBlock] = await systemDb
      .select({ id: chatBlocks.id })
      .from(chatBlocks)
      .where(
        or(
          and(eq(chatBlocks.blockerUserId, req.user!.id), eq(chatBlocks.blockedUserId, counterpartUserId)),
          and(eq(chatBlocks.blockerUserId, counterpartUserId), eq(chatBlocks.blockedUserId, req.user!.id)),
        ),
      )
      .limit(1);
    if (existingBlock) {
      res.status(403).json({ error: "Cannot start a conversation with this person", code: "blocked" });
      return;
    }

    const thread = await openDirectThread(req.user!.id, counterpartUserId);

    res.status(201).json({ thread });
  } catch (err) {
    failMessaging(res, err, "create thread", "Failed to create thread");
  }
});

/**
 * Get-or-create the thread for a class. Reachable by the owning teacher, or
 * by a student self-linked to a current member of the class — never by a
 * parent (class-group threads never include parents; see the file header).
 * 404, not 403, on anyone else: whether this class exists isn't theirs to know.
 */
router.get("/messaging/threads/class/:classGroupId", async (req: AuthenticatedRequest, res) => {
  try {
    const classGroupId = req.params["classGroupId"] as string;
    // An archived class has no live thread to get or create — without this
    // filter a student could re-fetch the archived thread's id from the
    // class id and keep using it.
    const [group] = await db
      .select()
      .from(classGroups)
      .where(and(eq(classGroups.id, classGroupId), isNull(classGroups.archivedAt)))
      .limit(1);
    if (!group) {
      res.status(404).json({ error: "Class not found", code: "not_found" });
      return;
    }

    let isMember = group.teacherId === req.user!.id;
    if (!isMember) {
      const [link] = await db
        .select({ id: rosterLinks.id })
        .from(rosterLinks)
        .innerJoin(classMemberships, eq(classMemberships.studentId, rosterLinks.studentId))
        .innerJoin(students, eq(students.id, rosterLinks.studentId))
        .where(
          and(
            eq(rosterLinks.userId, req.user!.id),
            eq(rosterLinks.relation, "self"),
            eq(classMemberships.classGroupId, classGroupId),
            isNull(students.archivedAt),
          ),
        )
        .limit(1);
      isMember = !!link;
    }
    if (!isMember) {
      res.status(404).json({ error: "Class not found", code: "not_found" });
      return;
    }

    const thread = await syncClassGroupThread(classGroupId, group.teacherId, group.name, group.nameAr);
    const isOwner = group.teacherId === req.user!.id;
    // Opened from the class itself — that is asking for a hidden group back.
    await db
      .update(chatParticipants)
      .set({ hiddenAt: null })
      .where(and(eq(chatParticipants.threadId, thread.id), eq(chatParticipants.userId, req.user!.id)));
    // Same view as GET /messaging/threads/:id — not the whole class to every child.
    const participants = visibleGroupMembers({
      members: await participantsOf(thread.id),
      viewerId: req.user!.id,
      viewerIsOwner: isOwner,
      studentPostingEnabled: thread.studentPostingEnabled,
      isStaff: isTeacherRole,
    });
    res.json({ thread, participants, isOwner });
  } catch (err) {
    failMessaging(res, err, "get class thread", "Failed to load class thread");
  }
});

const MAX_CUSTOM_GROUP_MEMBERS = 100;

/**
 * Teacher-only, arbitrary member list — every member must already be
 * connected to this teacher through a claimed roster link (see isConnected),
 * same trust boundary as a direct thread. `createdBy` is this group's owner
 * for every membership-management route below; it is a permanent member and
 * this is the only route that adds them (see removeParticipant's guard).
 */
/**
 * The bell panel's «علّم الكل مقروءًا». Moves `lastReadAt` — the unread-count
 * mechanism — on every thread I am in, and nothing else: it deliberately
 * writes no per-message receipts (POST /messaging/threads/:id/read), so a
 * parent letter is never reported as seen by someone who only cleared a badge.
 */
router.post("/messaging/threads/read-all", async (req: AuthenticatedRequest, res) => {
  try {
    const updated = await db
      .update(chatParticipants)
      .set({ lastReadAt: new Date() })
      .where(eq(chatParticipants.userId, req.user!.id))
      .returning({ threadId: chatParticipants.threadId });
    res.json({ threads: updated.length });
  } catch (err) {
    failMessaging(res, err, "mark all threads read", "Failed to mark messages read");
  }
});

/**
 * «حذف المحادثة» / «إخفاء المجموعة»: takes the thread out of MY inbox only.
 * Nothing is deleted and nobody else's view changes — the other side keeps the
 * whole conversation, and a message newer than this brings it back (see
 * lib/threadHiding.ts). It is the only way out of a class group, whose
 * membership is derived from the roster and so cannot be left. Marking read
 * as well keeps the bell from counting messages in a thread I just dismissed.
 */
router.post("/messaging/threads/:id/hide", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    if (!(await participantOf(threadId, req.user!.id))) {
      res.status(404).json({ error: "Thread not found", code: "not_found" });
      return;
    }
    const now = new Date();
    await db
      .update(chatParticipants)
      .set({ hiddenAt: now, lastReadAt: now })
      .where(and(eq(chatParticipants.threadId, threadId), eq(chatParticipants.userId, req.user!.id)));
    res.json({ hidden: true });
  } catch (err) {
    failMessaging(res, err, "hide thread", "Failed to hide conversation");
  }
});

router.post("/messaging/threads/custom", async (req: AuthenticatedRequest, res) => {
  try {
    if (!isTeacherRole(req.user!.role)) {
      res.status(403).json({ error: "Only a teacher can create a group", code: "teacher_only" });
      return;
    }

    const title = trimmed(req.body?.title);
    const titleAr = trimmed(req.body?.titleAr) || title;
    const memberIds = [...new Set(Array.isArray(req.body?.participantUserIds) ? req.body.participantUserIds : [])]
      .filter((id): id is string => typeof id === "string" && id !== req.user!.id);

    if (!title) {
      res.status(400).json({ error: "title is required", code: "missing_fields" });
      return;
    }
    if (memberIds.length === 0) {
      res.status(400).json({ error: "At least one other member is required", code: "missing_fields" });
      return;
    }
    if (memberIds.length > MAX_CUSTOM_GROUP_MEMBERS) {
      res.status(400).json({ error: `A group can have at most ${MAX_CUSTOM_GROUP_MEMBERS} other members`, code: "group_too_large" });
      return;
    }

    const connected = await Promise.all(memberIds.map(id => isConnected(req.user!.id, id)));
    if (connected.some(ok => !ok)) {
      res.status(403).json({ error: "You are not connected to every person in this list", code: "not_connected" });
      return;
    }

    const [thread] = await db
      .insert(chatThreads)
      .values({ type: "custom_group", title, titleAr, createdBy: req.user!.id })
      .returning();
    if (!thread) throw new Error("Failed to create group");

    await db
      .insert(chatParticipants)
      .values([req.user!.id, ...memberIds].map(userId => ({ threadId: thread.id, userId })));

    res.status(201).json({ thread, participants: await participantsOf(thread.id), isOwner: true });
  } catch (err) {
    failMessaging(res, err, "create group", "Failed to create group");
  }
});

/** Adds members to a custom group — the owning teacher only (see the file header on why class-group membership can't be edited this way). */
router.post("/messaging/threads/:id/participants", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    const [thread] = await db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1);
    if (!thread || thread.type !== "custom_group" || thread.createdBy !== req.user!.id) {
      res.status(404).json({ error: "Group not found", code: "not_found" });
      return;
    }

    const memberIds = [...new Set(Array.isArray(req.body?.participantUserIds) ? req.body.participantUserIds : [])]
      .filter((id): id is string => typeof id === "string" && id !== req.user!.id);
    if (memberIds.length === 0) {
      res.status(400).json({ error: "At least one member id is required", code: "missing_fields" });
      return;
    }

    // The cap belongs on the total, not the batch: it was only ever checked on
    // create, so a group could be grown past MAX_CUSTOM_GROUP_MEMBERS by
    // repeated adds — and each id in an unbounded array costs its own
    // isConnected round trip below. Counted before that loop for exactly that
    // reason. Already-present ids are conflict-ignored on insert rather than
    // subtracted here, so re-adding an existing member can refuse near the
    // ceiling; that is the safe direction to be wrong in.
    const [{ count: currentMembers }] = await db
      .select({ count: count() })
      .from(chatParticipants)
      .where(eq(chatParticipants.threadId, threadId));
    if (currentMembers + memberIds.length > MAX_CUSTOM_GROUP_MEMBERS) {
      res.status(400).json({ error: `A group can hold at most ${MAX_CUSTOM_GROUP_MEMBERS} members`, code: "group_too_large" });
      return;
    }

    const connected = await Promise.all(memberIds.map(id => isConnected(req.user!.id, id)));
    if (connected.some(ok => !ok)) {
      res.status(403).json({ error: "You are not connected to every person in this list", code: "not_connected" });
      return;
    }

    await db
      .insert(chatParticipants)
      .values(memberIds.map(userId => ({ threadId, userId })))
      .onConflictDoNothing();

    res.status(201).json({ participants: await participantsOf(threadId) });
  } catch (err) {
    failMessaging(res, err, "add group members", "Failed to add members");
  }
});

/**
 * Removes one member — the owning teacher can remove anyone else; anyone
 * else can only remove themselves (leaving). The owner can never be removed,
 * by either path — that guarantee is the whole point of a "permanent
 * teacher" group, so it is checked before either of the two paths above it.
 */
router.delete("/messaging/threads/:id/participants/:userId", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    const targetUserId = req.params["userId"] as string;
    const [thread] = await db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1);
    if (!thread || thread.type !== "custom_group" || !(await participantOf(threadId, req.user!.id))) {
      res.status(404).json({ error: "Group not found", code: "not_found" });
      return;
    }

    if (targetUserId === thread.createdBy) {
      res.status(400).json({ error: "The group owner cannot be removed", code: "cannot_remove_owner" });
      return;
    }
    if (targetUserId !== req.user!.id && thread.createdBy !== req.user!.id) {
      res.status(403).json({ error: "Only the group owner can remove another member", code: "owner_only" });
      return;
    }

    await db
      .delete(chatParticipants)
      .where(and(eq(chatParticipants.threadId, threadId), eq(chatParticipants.userId, targetUserId)));

    res.json({ removedUserId: targetUserId });
  } catch (err) {
    failMessaging(res, err, "remove group member", "Failed to remove member");
  }
});

/**
 * Flips who may post in a group — the owning teacher only. The one setting
 * that decides whether minors can message each other here, so it is deliberately
 * not delegable: 404 (not 403) for anyone else, since whether this group exists
 * is not theirs to learn.
 */
router.patch("/messaging/threads/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    const [thread] = await db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1);
    if (!thread || thread.type === "direct") {
      res.status(404).json({ error: "Group not found", code: "not_found" });
      return;
    }

    const ownerId = await groupOwnerId(thread);
    if (!ownerId || ownerId !== req.user!.id) {
      res.status(404).json({ error: "Group not found", code: "not_found" });
      return;
    }

    if (typeof req.body?.studentPostingEnabled !== "boolean") {
      res.status(400).json({ error: "studentPostingEnabled must be a boolean" });
      return;
    }

    const [updated] = await db
      .update(chatThreads)
      .set({ studentPostingEnabled: req.body.studentPostingEnabled, updatedAt: new Date() })
      .where(eq(chatThreads.id, threadId))
      .returning();

    res.json({ thread: updated });
  } catch (err) {
    failMessaging(res, err, "update group", "Failed to update group");
  }
});

router.get("/messaging/threads/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    if (!(await participantOf(threadId, req.user!.id))) {
      res.status(404).json({ error: "Thread not found", code: "not_found" });
      return;
    }

    const [thread] = await db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1);
    if (!thread) {
      res.status(404).json({ error: "Thread not found", code: "not_found" });
      return;
    }

    if (thread.type !== "direct") {
      const isOwner = (await groupOwnerId(thread)) === req.user!.id;
      // Not the whole class to every child in it — see lib/groupMemberView.ts.
      const participants = visibleGroupMembers({
        members: await participantsOf(threadId),
        viewerId: req.user!.id,
        viewerIsOwner: isOwner,
        studentPostingEnabled: thread.studentPostingEnabled,
        isStaff: isTeacherRole,
      });
      res.json({ thread, otherParticipant: null, participants, isOwner });
      return;
    }

    const [otherRow] = await db
      .select({
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        subjectIds: users.subjectIds,
      })
      .from(chatParticipants)
      .innerJoin(users, eq(users.id, chatParticipants.userId))
      .where(and(eq(chatParticipants.threadId, threadId), ne(chatParticipants.userId, req.user!.id)))
      .limit(1);

    // Same shape as the inbox row, so the header and the list never disagree.
    let other: (typeof otherRow & { aboutStudents: string[] }) | undefined;
    if (otherRow) {
      const meIsTeacher = isTeacherRole(req.user!.role);
      const pair: [string, string] = meIsTeacher ? [req.user!.id, otherRow.userId] : [otherRow.userId, req.user!.id];
      const names = await linkedStudentNames([pair]);
      other = { ...otherRow, aboutStudents: names.get(pairKey(...pair)) ?? [] };
    }

    let isBlocked = false;
    if (other) {
      const [b] = await db
        .select({ id: chatBlocks.id })
        .from(chatBlocks)
        .where(and(eq(chatBlocks.blockerUserId, req.user!.id), eq(chatBlocks.blockedUserId, other.userId)))
        .limit(1);
      isBlocked = !!b;
    }

    res.json({ thread, otherParticipant: other ?? null, isBlocked });
  } catch (err) {
    failMessaging(res, err, "get thread", "Failed to load thread");
  }
});

// ─── Messages ────────────────────────────────────────────────────────────────

/**
 * Cursor-paginated by createdAt, newest page first. Also marks the thread
 * read for the caller — this endpoint IS "mark as read"; there is no
 * separate one, since opening the thread is what reading means.
 */
router.get("/messaging/threads/:id/messages", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    if (!(await participantOf(threadId, req.user!.id))) {
      res.status(404).json({ error: "Thread not found", code: "not_found" });
      return;
    }

    const before = trimmed(req.query["before"]);
    const beforeDate = before ? new Date(before) : null;
    if (before && (!beforeDate || Number.isNaN(beforeDate.getTime()))) {
      res.status(400).json({ error: "before must be a valid ISO date" });
      return;
    }

    // Floored: a fractional limit reaches Postgres as a bigint parameter and 500s.
    const requestedLimit = Math.floor(Number(req.query["limit"]));
    const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, MAX_MESSAGE_LIMIT)
      : DEFAULT_MESSAGE_LIMIT;

    // Teachers never filter blocked senders — see the file header on why.
    // The exclusion is in the query, before `limit`: filtering the page in
    // JS afterwards returned a short or empty page while older messages
    // still existed, and the client reads an empty page as the end.
    const blocked = isTeacherRole(req.user!.role) ? new Set<string>() : await blockedSenderIds(req.user!.id);
    const messages = await db
      .select()
      .from(chatMessages)
      .where(
        and(
          eq(chatMessages.threadId, threadId),
          isNull(chatMessages.archivedAt),
          beforeDate ? lt(chatMessages.createdAt, beforeDate) : undefined,
          blocked.size > 0 ? notInArray(chatMessages.senderId, [...blocked]) : undefined,
        ),
      )
      .orderBy(desc(chatMessages.createdAt))
      .limit(limit);

    await db
      .update(chatParticipants)
      .set({ lastReadAt: new Date() })
      .where(and(eq(chatParticipants.threadId, threadId), eq(chatParticipants.userId, req.user!.id)));

    // Which of the caller's own messages someone else's screen has shown —
    // the rows POST /threads/:id/read writes. Only the sender learns it, and
    // only as a yes/no: who read it is not exposed.
    const ownIds = messages.filter(m => m.senderId === req.user!.id).map(m => m.id);
    const seenIds = new Set<string>();
    if (ownIds.length > 0) {
      const reads = await db
        .selectDistinct({ messageId: chatMessageReads.messageId })
        .from(chatMessageReads)
        .where(and(inArray(chatMessageReads.messageId, ownIds), ne(chatMessageReads.userId, req.user!.id)));
      for (const r of reads) seenIds.add(r.messageId);
    }

    // Reactions for this page, summarised for this viewer. `blocked` is the same
    // set the message filter above used (empty for a teacher), so a non-teacher
    // never sees a reaction from someone they blocked.
    const reactionRows =
      messages.length === 0
        ? []
        : await db
            .select({
              messageId: chatMessageReactions.messageId,
              userId: chatMessageReactions.userId,
              emoji: chatMessageReactions.emoji,
            })
            .from(chatMessageReactions)
            .where(inArray(chatMessageReactions.messageId, messages.map(m => m.id)));
    const reactionsByMessage = summarizeReactions(reactionRows, req.user!.id, {
      viewerIsTeacher: isTeacherRole(req.user!.role),
      hiddenUserIds: blocked,
    });

    const client = await toClientMessages(messages);
    res.json({
      messages: client.map(m => {
        const withSeen = m.senderId === req.user!.id ? { ...m, seen: seenIds.has(m.id) } : m;
        return { ...withSeen, reactions: reactionsByMessage.get(m.id) ?? [] };
      }),
    });
  } catch (err) {
    failMessaging(res, err, "list messages", "Failed to load messages");
  }
});

/**
 * Keyed by user, not IP: a school shares one NAT address, and an IP-keyed
 * limit here would let one active class silence the rest of the building.
 * Every request past authMiddleware has a user id, so there is no reason to
 * settle for the coarser key (see lib/rateLimit.ts).
 *
 * 30/minute is set to stop a script, not to police a conversation — nobody
 * types thirty messages a minute, and a person who briefly does is only
 * delayed. It matters because this route writes to R2: a send may carry a
 * 12MB attachment (`express.json` limit, app.ts), so unbounded sends are a
 * storage bill as well as a spam channel.
 *
 * ponytail: one ceiling covers text and attachments together. If attachment
 * abuse shows up on its own, give uploads a second, tighter limiter rather
 * than dropping this one — text sends are cheap and shouldn't pay for it.
 */
const sendMessageLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  name: "message-send",
  key: req => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

/**
 * Text and/or one attachment (`attachmentDataUrl`, a `data:` URL — same
 * shape `lessonMedia.ts` uses; there is no multipart path in this server).
 * At least one of the two is required. Attachment upload reuses R2 and the
 * mime allowlist from lib/lessonMediaUpload.ts wholesale — a chat photo has
 * the same size/type constraints a lesson photo does.
 */
/** Caps one report; a screen shows a few dozen messages at most, and a list is re-reported only as it scrolls. */
const MAX_READ_REPORT = 100;

/**
 * The reader's screen says which messages it actually rendered. Per message,
 * unlike `lastReadAt` above, which is per thread and stays the unread-count
 * mechanism: this exists so a parent *letter* can be called read when the
 * parent saw it, not when they opened the thread for anything (see
 * lib/parentContactRead.ts). Ids outside this thread, or sent by the caller,
 * are dropped silently — a client that reports its own messages is not an
 * error worth failing the batch over.
 */
router.post("/messaging/threads/:id/read", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    if (!(await participantOf(threadId, req.user!.id))) {
      res.status(404).json({ error: "Thread not found", code: "not_found" });
      return;
    }
    const raw: unknown = req.body?.messageIds;
    const ids = Array.isArray(raw)
      ? [...new Set(raw.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))].slice(0, MAX_READ_REPORT)
      : [];
    if (ids.length === 0) {
      res.json({ marked: 0 });
      return;
    }
    const mine = await db
      .select({ id: chatMessages.id })
      .from(chatMessages)
      .where(and(eq(chatMessages.threadId, threadId), inArray(chatMessages.id, ids), ne(chatMessages.senderId, req.user!.id)));
    if (mine.length === 0) {
      res.json({ marked: 0 });
      return;
    }
    await db
      .insert(chatMessageReads)
      .values(mine.map(m => ({ messageId: m.id, userId: req.user!.id })))
      .onConflictDoNothing();
    res.json({ marked: mine.length });
  } catch (err) {
    failMessaging(res, err, "mark messages read", "Failed to mark messages read");
  }
});

router.post("/messaging/threads/:id/messages", sendMessageLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = req.params["id"] as string;
    if (!(await participantOf(threadId, req.user!.id))) {
      res.status(404).json({ error: "Thread not found", code: "not_found" });
      return;
    }

    // A group is an announcement channel unless its owning teacher opened it
    // — see chatThreads.studentPostingEnabled. Enforced here rather than only
    // hiding the composer, because a hidden button is not a rule.
    const [sendThread] = await db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1);
    if (
      sendThread &&
      sendThread.type !== "direct" &&
      !sendThread.studentPostingEnabled &&
      !isTeacherRole(req.user!.role)
    ) {
      res.status(403).json({ error: "Only the teacher can post in this group", code: "group_read_only" });
      return;
    }

    const body = trimmed(req.body?.body);
    const dataUrl = typeof req.body?.attachmentDataUrl === "string" ? req.body.attachmentDataUrl : "";
    if (!body && !dataUrl) {
      res.status(400).json({ error: "body or an attachment is required", code: "missing_fields" });
      return;
    }
    if (body.length > MAX_BODY_LENGTH) {
      res.status(400).json({ error: `body must be at most ${MAX_BODY_LENGTH} characters`, code: "too_long" });
      return;
    }

    let attachment: { key: string; kind: "image" | "audio" | "document"; mime: string; sizeBytes: number } | null = null;
    if (dataUrl) {
      if (!isR2Configured()) {
        res.status(503).json({
          code: "lesson_media_unavailable",
          error: "Attachments are not set up on this server yet.",
        });
        return;
      }
      if (dataUrl.length > MAX_DATA_URL_LENGTH) {
        res.status(413).json({ error: "That file is too large.", code: "file_too_large" });
        return;
      }
      const parsed = parseDataUrl(dataUrl);
      if (!parsed) {
        res.status(400).json({ error: "attachmentDataUrl must be a data: URL", code: "bad_data_url" });
        return;
      }
      const extension = EXTENSION_BY_MIME[parsed.mime];
      if (!extension) {
        res.status(400).json({ error: `Unsupported file type: ${parsed.mime}`, code: "unsupported_type" });
        return;
      }
      const key = newChatMediaKey(extension);
      await putObject(key, parsed.buffer, parsed.mime);
      attachment = { key, kind: kindForMime(parsed.mime), mime: parsed.mime, sizeBytes: parsed.buffer.length };
    }

    const [message] = await db
      .insert(chatMessages)
      .values({
        threadId,
        senderId: req.user!.id,
        body,
        attachmentKey: attachment?.key ?? null,
        attachmentKind: attachment?.kind ?? null,
        attachmentMime: attachment?.mime ?? null,
        attachmentSizeBytes: attachment?.sizeBytes ?? null,
      })
      .returning();

    // systemDb: the post is already authorised, and the inbox sorts by this column — a participant
    // who did not create the thread may not update it, so under RLS the bump matched no row.
    await systemDb.update(chatThreads).set({ updatedAt: new Date() }).where(eq(chatThreads.id, threadId));
    await db
      .update(chatParticipants)
      .set({ lastReadAt: new Date() })
      .where(and(eq(chatParticipants.threadId, threadId), eq(chatParticipants.userId, req.user!.id)));

    await pushWithin("chat message", () => notifyThreadParticipants(threadId, req.user!.id, body || "📎"));
    res.status(201).json({ message: await toClientMessage(message!) });
  } catch (err) {
    failMessaging(res, err, "send message", "Failed to send message");
  }
});

/**
 * Teacher-only broadcast: one message to a hand-picked set of people, each
 * landing in their own private direct thread. The difference from a custom
 * group is the reply — in a group everyone reads everyone, here a parent's
 * answer goes to the teacher alone. Same trust boundary as a direct thread
 * (connected through a claimed roster link); a blocked pair is skipped, not
 * failed, so one block cannot sink the other 39 sends. Text only.
 * One call counts once against sendMessageLimiter, bounded by the member cap.
 */
router.post("/messaging/threads/broadcast", sendMessageLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isTeacherRole(req.user!.role)) {
      res.status(403).json({ error: "Only a teacher can send a broadcast", code: "teacher_only" });
      return;
    }
    const teacherId = req.user!.id;

    const body = trimmed(req.body?.body);
    const recipientIds = [...new Set(Array.isArray(req.body?.participantUserIds) ? req.body.participantUserIds : [])]
      .filter((id): id is string => typeof id === "string" && id !== teacherId);
    if (!body || recipientIds.length === 0) {
      res.status(400).json({ error: "body and at least one recipient are required", code: "missing_fields" });
      return;
    }
    if (body.length > MAX_BODY_LENGTH) {
      res.status(400).json({ error: `body must be at most ${MAX_BODY_LENGTH} characters`, code: "too_long" });
      return;
    }
    if (recipientIds.length > MAX_CUSTOM_GROUP_MEMBERS) {
      res.status(400).json({ error: `A broadcast can reach at most ${MAX_CUSTOM_GROUP_MEMBERS} people`, code: "group_too_large" });
      return;
    }
    // A malformed id reaches Postgres as a uuid cast error and 500s.
    if (recipientIds.some(id => !UUID.test(id))) {
      res.status(400).json({ error: "participantUserIds must be user ids", code: "invalid_input" });
      return;
    }

    const connected = await Promise.all(recipientIds.map(id => isConnected(teacherId, id)));
    if (connected.some(ok => !ok)) {
      res.status(403).json({ error: "You are not connected to every person in this list", code: "not_connected" });
      return;
    }

    // Direct threads are teacher↔parent/student only (file header, rule 1).
    const roles = await db.select({ id: users.id, role: users.role }).from(users).where(inArray(users.id, recipientIds));
    const eligible = new Set(roles.filter(u => !isTeacherRole(u.role)).map(u => u.id));

    const blockRows = await db
      .select({ blocker: chatBlocks.blockerUserId, blocked: chatBlocks.blockedUserId })
      .from(chatBlocks)
      .where(
        or(
          and(eq(chatBlocks.blockerUserId, teacherId), inArray(chatBlocks.blockedUserId, recipientIds)),
          and(eq(chatBlocks.blockedUserId, teacherId), inArray(chatBlocks.blockerUserId, recipientIds)),
        ),
      );
    const blockedIds = new Set(blockRows.map(r => (r.blocker === teacherId ? r.blocked : r.blocker)));

    const sentThreadIds: string[] = [];
    for (const id of recipientIds) {
      if (!eligible.has(id) || blockedIds.has(id)) continue;
      const thread = await openDirectThread(teacherId, id);
      const now = new Date();
      await db.insert(chatMessages).values({ threadId: thread.id, senderId: teacherId, body });
      // systemDb: as above — the thread may have been opened by the recipient.
      await systemDb.update(chatThreads).set({ updatedAt: now }).where(eq(chatThreads.id, thread.id));
      // The teacher's read mark is left alone: they have not opened this thread,
      // and a reply waiting in it must stay unread. Their own message is never
      // counted (unread skips the viewer's sends), so nothing needs clearing.
      sentThreadIds.push(thread.id);
    }

    // Before the response, like a single message (see notifyThreadParticipants),
    // and one at a time: 100 parallel Expo calls are not worth the seconds saved.
    // One failed recipient must not stop the rest; past the cap the remainder
    // carries on as best it can.
    await pushWithin("chat broadcast", async () => {
      for (const threadId of sentThreadIds) {
        await notifyThreadParticipants(threadId, teacherId, body).catch(err =>
          logger.error({ err }, "broadcast push notify failed"),
        );
      }
    });
    res.status(201).json({ sent: sentThreadIds.length, skipped: recipientIds.length - sentThreadIds.length });
  } catch (err) {
    failMessaging(res, err, "send broadcast", "Failed to send message");
  }
});

// ─── Reactions ───────────────────────────────────────────────────────────────

/**
 * Keyed by user, like sends. Higher than the 30/min send ceiling because a tap is
 * cheap and a person catching up on an announcement thread may react to several
 * messages in a row; low enough to stop a script.
 */
const reactionLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  name: "message-react",
  key: req => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

type ReactionTarget =
  | { status: "ok"; messageId: string; isTeacher: boolean; blocked: Set<string> }
  | { status: "not_found" | "invalid_input" };

/**
 * Looks everything up, then hands the facts to the pure `reactionAccess`. Note
 * what it does NOT consult: `studentPostingEnabled`. Reactions are allowed in
 * announcement-only groups — see the file header, rule 4.
 */
async function resolveReactionTarget(req: AuthenticatedRequest): Promise<ReactionTarget> {
  const threadId = req.params["id"] as string;
  const messageId = req.params["messageId"] as string;
  // A malformed message id would reach Postgres as a uuid cast error and 500.
  if (!UUID.test(messageId)) return { status: "invalid_input" };

  const viewer = req.user!;
  const isTeacher = isTeacherRole(viewer.role);
  const participant = await participantOf(threadId, viewer.id);
  const [thread] = participant
    ? await db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1)
    : [];
  const [message] = participant
    ? await db
        .select({ id: chatMessages.id, threadId: chatMessages.threadId, senderId: chatMessages.senderId, archivedAt: chatMessages.archivedAt })
        .from(chatMessages)
        .where(eq(chatMessages.id, messageId))
        .limit(1)
    : [];
  const blocked = isTeacher ? new Set<string>() : await blockedSenderIds(viewer.id);

  const verdict = reactionAccess({
    isParticipant: !!participant && !!thread,
    messageInThread: !!message && message.threadId === threadId,
    messageArchived: !!message?.archivedAt,
    viewerIsTeacher: isTeacher,
    viewerBlocksSender: !!message && blocked.has(message.senderId),
    threadType: thread?.type ?? "direct",
    studentPostingEnabled: thread?.studentPostingEnabled ?? false,
  });
  return verdict === "ok" ? { status: "ok", messageId, isTeacher, blocked } : { status: "not_found" };
}

/** The message's reactions as this viewer sees them — the body both routes answer with. */
async function reactionsAfterWrite(target: Extract<ReactionTarget, { status: "ok" }>, viewerId: string): Promise<ReactionSummary[]> {
  const rows = await db
    .select({ messageId: chatMessageReactions.messageId, userId: chatMessageReactions.userId, emoji: chatMessageReactions.emoji })
    .from(chatMessageReactions)
    .where(eq(chatMessageReactions.messageId, target.messageId));
  return (
    summarizeReactions(rows, viewerId, { viewerIsTeacher: target.isTeacher, hiddenUserIds: target.blocked }).get(target.messageId) ?? []
  );
}

function refuseReaction(res: Parameters<Parameters<typeof router.get>[1]>[1], status: "not_found" | "invalid_input"): void {
  if (status === "invalid_input") {
    res.status(400).json({ error: "messageId is not a valid id", code: "invalid_input" });
    return;
  }
  res.status(404).json({ error: "Message not found", code: "not_found" });
}

/**
 * Set or replace the caller's reaction. An upsert on (message, user): replacing
 * is one statement, the same emoji twice changes nothing, and two simultaneous
 * taps cannot both insert. Touches no thread or read state — a reaction does not
 * reorder the inbox, change an unread count, or send a push.
 */
router.put("/messaging/threads/:id/messages/:messageId/reaction", reactionLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const target = await resolveReactionTarget(req);
    if (target.status !== "ok") {
      refuseReaction(res, target.status);
      return;
    }
    const emoji: unknown = req.body?.emoji;
    if (!isAllowedReaction(emoji)) {
      res.status(400).json({ error: "emoji is not an allowed reaction", code: "invalid_reaction" });
      return;
    }
    await db
      .insert(chatMessageReactions)
      .values({ messageId: target.messageId, userId: req.user!.id, emoji })
      .onConflictDoUpdate({
        target: [chatMessageReactions.messageId, chatMessageReactions.userId],
        set: { emoji, updatedAt: new Date() },
      });
    res.json({ reactions: await reactionsAfterWrite(target, req.user!.id) });
  } catch (err) {
    failMessaging(res, err, "set reaction", "Failed to save reaction");
  }
});

/** Remove the caller's reaction. Idempotent: removing one that is not there is still 200, so a retry after a lost response is harmless. */
router.delete("/messaging/threads/:id/messages/:messageId/reaction", reactionLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const target = await resolveReactionTarget(req);
    if (target.status !== "ok") {
      refuseReaction(res, target.status);
      return;
    }
    await db
      .delete(chatMessageReactions)
      .where(and(eq(chatMessageReactions.messageId, target.messageId), eq(chatMessageReactions.userId, req.user!.id)));
    res.json({ reactions: await reactionsAfterWrite(target, req.user!.id) });
  } catch (err) {
    failMessaging(res, err, "remove reaction", "Failed to remove reaction");
  }
});

// ─── Block & report ─────────────────────────────────────────────────────────

router.post("/messaging/blocks", async (req: AuthenticatedRequest, res) => {
  try {
    const blockedUserId = trimmed(req.body?.blockedUserId);
    if (!blockedUserId) {
      res.status(400).json({ error: "blockedUserId is required" });
      return;
    }
    // A non-uuid reaches Postgres as a cast error and came back a 500.
    if (!UUID.test(blockedUserId)) {
      res.status(400).json({ error: "blockedUserId is not a valid id", code: "invalid_input" });
      return;
    }
    if (blockedUserId === req.user!.id) {
      res.status(400).json({ error: "Cannot block yourself", code: "invalid_input" });
      return;
    }
    // Blocking exists so a parent or student can stop an adult reaching
    // them — never the reverse. A student's block filters that sender out of
    // *every* thread, the class announcement group included, so blocking the
    // teacher silently muted the class and left the teacher with an
    // unexplained 403. Report a teacher instead; that reaches someone.
    if (!isTeacherRole(req.user!.role)) {
      const [target] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, blockedUserId))
        .limit(1);
      if (target && isTeacherRole(target.role)) {
        res.status(403).json({ error: "A teacher cannot be blocked. Report the message instead.", code: "cannot_block_teacher" });
        return;
      }
    }

    await db
      .insert(chatBlocks)
      .values({ blockerUserId: req.user!.id, blockedUserId })
      .onConflictDoNothing();

    res.status(201).json({ blockedUserId });
  } catch (err) {
    failMessaging(res, err, "block user", "Failed to block user");
  }
});

router.delete("/messaging/blocks/:blockedUserId", async (req: AuthenticatedRequest, res) => {
  try {
    const blockedUserId = req.params["blockedUserId"] as string;
    if (!UUID.test(blockedUserId)) {
      res.status(400).json({ error: "blockedUserId is not a valid id", code: "invalid_input" });
      return;
    }
    await db
      .delete(chatBlocks)
      .where(and(eq(chatBlocks.blockerUserId, req.user!.id), eq(chatBlocks.blockedUserId, blockedUserId)));
    res.json({ unblockedUserId: blockedUserId });
  } catch (err) {
    failMessaging(res, err, "unblock user", "Failed to unblock user");
  }
});

/**
 * Logs a concern for the thread's owning teacher to act on — they already
 * see the content (they're a permanent participant), so this adds
 * accountability, not new visibility. See the file header.
 */
router.post("/messaging/reports", async (req: AuthenticatedRequest, res) => {
  try {
    const threadId = trimmed(req.body?.threadId);
    const reportedUserId = trimmed(req.body?.reportedUserId);
    const messageId = trimmed(req.body?.messageId) || null;
    const reason = trimmed(req.body?.reason);

    if (!threadId || !reportedUserId) {
      res.status(400).json({ error: "threadId and reportedUserId are required" });
      return;
    }
    if (![threadId, reportedUserId, ...(messageId ? [messageId] : [])].every(id => UUID.test(id))) {
      res.status(400).json({ error: "threadId, reportedUserId and messageId must be valid ids", code: "invalid_input" });
      return;
    }
    if (reason.length > MAX_REPORT_REASON_LENGTH) {
      res.status(400).json({ error: `reason must be at most ${MAX_REPORT_REASON_LENGTH} characters`, code: "too_long" });
      return;
    }

    // Both named ids are checked against the thread, not just the reporter's
    // own membership — moderation suspends `reportedUserId` and archives
    // `messageId` off this row without consulting the thread again. Rules and
    // wording live in reportDecision.ts, where they can be tested.
    const decision = await resolveReport({
      threadId,
      reporterUserId: req.user!.id,
      reportedUserId,
      messageId,
      isParticipant: async (userId) =>
        (await participantOf(threadId, userId, { includeArchived: true })) !== null,
      threadIdOfMessage: async (id) => {
        const [row] = await db
          .select({ threadId: chatMessages.threadId })
          .from(chatMessages)
          .where(eq(chatMessages.id, id))
          .limit(1);
        return row?.threadId ?? null;
      },
    });
    if (!decision.ok) {
      res.status(decision.status).json({ error: decision.error, code: decision.code });
      return;
    }

    const [report] = await db
      .insert(chatReports)
      .values({ reporterUserId: req.user!.id, reportedUserId, threadId, messageId, reason })
      .returning();

    // Tell the admins: a reported message carries a 24-hour moderation
    // obligation. Awaited (capped, never throwing) because Cloud Run throttles
    // the CPU after the response, which would leave the push and mail stalled.
    // Fixed wording only — no message text, reason or names (lib/messageReportAlert.ts).
    await pushWithin("message report", () => alertMessageReport(req.user!.id));

    res.status(201).json({ report });
  } catch (err) {
    failMessaging(res, err, "report", "Failed to submit report");
  }
});

// ─── Device push tokens ─────────────────────────────────────────────────────

const PUSH_PLATFORMS: DevicePushPlatform[] = ["ios", "android", "web"];

/**
 * Upsert by token, not by user: the same token re-registering (app restart,
 * re-login) just needs its owner brought up to date, not a duplicate row —
 * see devicePushTokens's "one row per device" note in the schema.
 */
router.post("/messaging/device-tokens", async (req: AuthenticatedRequest, res) => {
  try {
    const expoPushToken = trimmed(req.body?.expoPushToken);
    const platform = trimmed(req.body?.platform) as DevicePushPlatform;
    if (!expoPushToken || !PUSH_PLATFORMS.includes(platform)) {
      res.status(400).json({ error: "expoPushToken and a valid platform are required" });
      return;
    }

    // systemDb: a phone handed to another account re-registers a token that still belongs to the last one.
    await systemDb
      .insert(devicePushTokens)
      .values({ userId: req.user!.id, expoPushToken, platform })
      .onConflictDoUpdate({
        target: devicePushTokens.expoPushToken,
        set: { userId: req.user!.id, platform, updatedAt: new Date() },
      });

    res.status(201).json({ ok: true });
  } catch (err) {
    failMessaging(res, err, "register device token", "Failed to register device token");
  }
});

// ponytail: per-user cap, not global — this only ever pushes to the caller's
// own devices, so the only abuse it enables is spamming yourself.
const testPushLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: 5,
  name: "device-token-test-push",
  key: req => (req as AuthenticatedRequest).user?.id ?? req.ip ?? "unknown",
});

/**
 * Closes the "push was never verified end to end" gap: sends a real Expo
 * push to every token the caller has registered, so a human with the app
 * open can confirm delivery without needing another account to message them.
 * Also prunes any of the caller's tokens Expo reports as dead, same as a
 * real chat send does.
 */
router.post("/messaging/device-tokens/test", testPushLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const tokenRows = await db
      .select({ expoPushToken: devicePushTokens.expoPushToken })
      .from(devicePushTokens)
      .where(eq(devicePushTokens.userId, req.user!.id));
    if (tokenRows.length === 0) {
      res.status(404).json({ error: "No push tokens registered for this account" });
      return;
    }

    const results = await sendExpoPush(
      tokenRows.map(t => ({
        to: t.expoPushToken,
        title: "Iqrra",
        body: "Test notification — if you see this, push works.",
        data: { test: true },
        channelId: PUSH_CHANNEL.messages,
      })),
    );
    await pruneDeadTokens(results);

    res.json({ sent: results.length, results });
  } catch (err) {
    failMessaging(res, err, "test push", "Failed to send test push");
  }
});

router.delete("/messaging/device-tokens/:token", async (req: AuthenticatedRequest, res) => {
  try {
    const token = req.params["token"] as string;
    await db
      .delete(devicePushTokens)
      .where(and(eq(devicePushTokens.userId, req.user!.id), eq(devicePushTokens.expoPushToken, token)));
    res.json({ ok: true });
  } catch (err) {
    failMessaging(res, err, "unregister device token", "Failed to unregister device token");
  }
});

export default router;
