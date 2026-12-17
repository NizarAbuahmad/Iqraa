/**
 * School reviews: a teacher sends an item to the school's manager, or a manager opens
 * something that reached students, and a frozen, sanitised copy is taken
 * (spec 2026-12-04-school-manager-design.md §1–§4). Plain `db`: material_reviews and
 * review_comments are RLS-deferred, so access is decided HERE — a manager of the review's
 * school (isManagerOf, now), or the review's own teacher, and nobody else (404). The only
 * reads of someone else's original are in lib/reviewSources.ts.
 */
import { db, materialReviews, reviewComments, users } from "@workspace/db";
import type { MaterialReviewRow, ReviewOrigin, ReviewSide, ReviewSourceKind, ReviewStatus } from "@workspace/db";
import { and, asc, desc, eq, ne, sql, type SQL } from "drizzle-orm";
import { SchoolRuleError, isManagerOf } from "./schoolMembership.ts";
import { SnapshotError } from "./reviewSnapshot.ts";
import { isSourceKind, loadSource, versionOf } from "./reviewSources.ts";

export const COMMENT_MAX = 2000;
export const NOTE_MAX = 1000;
const LIST_LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ReviewSummary {
  id: string;
  sourceKind: ReviewSourceKind;
  sourceId: string;
  title: string;
  gradeId: string;
  subjectId: string;
  origin: ReviewOrigin;
  status: ReviewStatus;
  teacherNote: string;
  teacherId: string | null;
  teacherName: string;
  /** The teacher is no longer a member of the review's school (left, removed, moved, or the account is gone). */
  formerTeacher: boolean;
  createdAt: string;
  sourceUpdatedAt: string;
  approvedAt: string | null;
  commentCount: number;
}
export interface ReviewComment { id: string; side: ReviewSide; authorName: string; body: string; createdAt: string }
export interface ReviewDetail extends ReviewSummary {
  snapshot: Record<string, unknown>;
  comments: ReviewComment[];
  /** The original changed after this copy was taken; null when it cannot be told (teacher gone, original gone). */
  stale: boolean | null;
  viewer: "manager" | "teacher";
  canComment: boolean;
  canApprove: boolean;
}

const fullName = (first: string | null, last: string | null) => `${first ?? ""} ${last ?? ""}`.trim();

type SummaryRow = { r: MaterialReviewRow; first: string | null; last: string | null; memberOf: string | null; comments: number };
const summaryOf = (x: SummaryRow): ReviewSummary => ({
  id: x.r.id, sourceKind: x.r.sourceKind, sourceId: x.r.sourceId, title: x.r.title, gradeId: x.r.gradeId, subjectId: x.r.subjectId,
  origin: x.r.origin, status: x.r.status, teacherNote: x.r.teacherNote, teacherId: x.r.teacherId,
  teacherName: fullName(x.first, x.last), formerTeacher: x.r.teacherId === null || x.memberOf !== x.r.schoolId,
  createdAt: x.r.createdAt.toISOString(), sourceUpdatedAt: x.r.sourceUpdatedAt.toISOString(),
  approvedAt: x.r.approvedAt?.toISOString() ?? null, commentCount: x.comments,
});

async function summaries(where: SQL | undefined): Promise<SummaryRow[]> {
  return db
    .select({
      r: materialReviews, first: users.firstName, last: users.lastName, memberOf: users.schoolId,
      comments: sql<number>`(select count(*)::int from review_comments c where c.review_id = ${materialReviews.id})`,
    })
    .from(materialReviews).leftJoin(users, eq(users.id, materialReviews.teacherId))
    .where(where).orderBy(desc(materialReviews.createdAt)).limit(LIST_LIMIT);
}

const one = async (id: string) => (await summaries(eq(materialReviews.id, id)))[0] ?? null;

function parseSource(kind: unknown, sourceId: unknown): { kind: ReviewSourceKind; sourceId: string } {
  if (!isSourceKind(kind) || typeof sourceId !== "string" || !UUID.test(sourceId)) throw new SchoolRuleError(400, "kind and sourceId are required");
  return { kind, sourceId };
}

async function build(src: { snapshot: () => Record<string, unknown> }): Promise<Record<string, unknown>> {
  try {
    return src.snapshot();
  } catch (err) {
    if (err instanceof SnapshotError && err.code === "too_large") throw new SchoolRuleError(422, "This item is too large to send");
    throw err;
  }
}

/** A teacher sends one of their own items to their school's manager. A same-version resend returns the existing review (ruling 5). */
export async function sendForReview(userId: string, input: { kind: unknown; sourceId: unknown; note: unknown }): Promise<{ review: ReviewSummary; created: boolean }> {
  const { kind, sourceId } = parseSource(input.kind, input.sourceId);
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > NOTE_MAX) throw new SchoolRuleError(400, "Write a note of up to 1000 characters");
  const [me] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, userId)).limit(1);
  if (!me?.schoolId) throw new SchoolRuleError(409, "You are not in a school");
  const src = await loadSource(kind, sourceId, { as: "owner", userId });
  if (!src) throw new SchoolRuleError(404, "Not found");
  const schoolId = me.schoolId;

  // Check-then-insert under one lock per (teacher, item): a double-tap cannot make two same-version reviews.
  const out = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId + sourceId}))`);
    const [latest] = await tx.select().from(materialReviews).where(and(
      eq(materialReviews.schoolId, schoolId), eq(materialReviews.teacherId, userId),
      eq(materialReviews.sourceKind, kind), eq(materialReviews.sourceId, sourceId), eq(materialReviews.origin, "teacher_sent"),
    )).orderBy(desc(materialReviews.createdAt)).limit(1);
    if (latest && latest.sourceUpdatedAt.getTime() === src.version.getTime()) return { id: latest.id, created: false };
    const snapshot = await build(src);
    const [row] = await tx.insert(materialReviews).values({
      schoolId, teacherId: userId, sourceKind: kind, sourceId, sourceUpdatedAt: src.version, snapshot,
      title: src.title, gradeId: src.gradeId, subjectId: src.subjectId, origin: "teacher_sent", teacherNote: note,
    }).returning({ id: materialReviews.id });
    return { id: row!.id, created: true };
  });
  return { review: summaryOf((await one(out.id))!), created: out.created };
}

export async function listMine(userId: string): Promise<ReviewSummary[]> {
  return (await summaries(eq(materialReviews.teacherId, userId))).map(summaryOf);
}

/** A review, if the caller is a manager of its school now or its own teacher; otherwise null (the route's 404). */
async function reviewFor(userId: string, reviewId: string): Promise<{ row: MaterialReviewRow; viewer: "manager" | "teacher"; own: boolean } | null> {
  if (!UUID.test(reviewId)) return null;
  const [row] = await db.select().from(materialReviews).where(eq(materialReviews.id, reviewId)).limit(1);
  if (!row) return null;
  const own = row.teacherId === userId;
  if (await isManagerOf(userId, row.schoolId)) return { row, viewer: "manager", own };
  if (own) return { row, viewer: "teacher", own };
  return null;
}

/** Is the review's teacher still a member of the review's school? Closed reviews take no comment or approval (ruling 8). */
async function isOpen(row: MaterialReviewRow): Promise<boolean> {
  if (!row.teacherId) return false;
  const [t] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, row.teacherId)).limit(1);
  return t?.schoolId === row.schoolId;
}

export async function getReview(userId: string, reviewId: string): Promise<ReviewDetail | null> {
  const ref = await reviewFor(userId, reviewId);
  if (!ref) return null;
  const { row, viewer } = ref;
  const summary = summaryOf((await one(row.id))!);
  const open = await isOpen(row);
  const comments = await db
    .select({ c: reviewComments, first: users.firstName, last: users.lastName })
    .from(reviewComments).leftJoin(users, eq(users.id, reviewComments.authorId))
    .where(eq(reviewComments.reviewId, row.id)).orderBy(asc(reviewComments.createdAt));
  let stale: boolean | null = null;
  if (open) {
    const current = await versionOf(row.sourceKind, row.sourceId);
    stale = current ? current.getTime() !== row.sourceUpdatedAt.getTime() : null;
  }
  return {
    ...summary,
    snapshot: row.snapshot,
    comments: comments.map(x => ({ id: x.c.id, side: x.c.side, authorName: fullName(x.first, x.last), body: x.c.body, createdAt: x.c.createdAt.toISOString() })),
    stale, viewer,
    canComment: open,
    canApprove: viewer === "manager" && open && row.teacherId !== userId && row.status !== "approved",
  };
}

export async function addComment(userId: string, reviewId: string, body: unknown): Promise<{ comment: ReviewComment; review: ReviewSummary; side: ReviewSide } | null> {
  const text = typeof body === "string" ? body.trim() : "";
  if (text.length === 0 || text.length > COMMENT_MAX) throw new SchoolRuleError(400, "Write a comment of up to 2000 characters");
  const ref = await reviewFor(userId, reviewId);
  if (!ref) return null;
  if (!(await isOpen(ref.row))) throw new SchoolRuleError(409, "This review is closed");
  // A teacher's own reply is a teacher-side comment even when they also manage the school: it never changes status and never pushes the sender.
  const side: ReviewSide = ref.own ? "teacher" : ref.viewer;
  const [c] = await db.insert(reviewComments).values({ reviewId, authorId: userId, side, body: text }).returning();
  if (side === "manager" && ref.row.status === "pending") {
    await db.update(materialReviews).set({ status: "commented" }).where(and(eq(materialReviews.id, reviewId), eq(materialReviews.status, "pending")));
  }
  const [me] = await db.select({ first: users.firstName, last: users.lastName }).from(users).where(eq(users.id, userId)).limit(1);
  return {
    comment: { id: c!.id, side, authorName: fullName(me?.first ?? null, me?.last ?? null), body: c!.body, createdAt: c!.createdAt.toISOString() },
    review: summaryOf((await one(reviewId))!),
    side,
  };
}

export const REVIEW_STATUSES = ["pending", "commented", "approved"] as const;
export function parseReviewStatus(v: unknown): ReviewStatus | null {
  return typeof v === "string" && (REVIEW_STATUSES as readonly string[]).includes(v) ? (v as ReviewStatus) : null;
}

/** What waits for a manager: teacher-sent, untouched. A manager-opened copy nobody acted on is not waiting (ruling 2). */
const waiting = (schoolId: string) => and(eq(materialReviews.schoolId, schoolId), eq(materialReviews.status, "pending"), eq(materialReviews.origin, "teacher_sent"));

export async function listForSchool(schoolId: string, status: ReviewStatus): Promise<ReviewSummary[]> {
  const where = status === "pending" ? waiting(schoolId) : and(eq(materialReviews.schoolId, schoolId), eq(materialReviews.status, status));
  return (await summaries(where)).map(summaryOf);
}

/**
 * The badge count is deliberately NOT the pending tab's length. The tab (`listForSchool`) shows every
 * pending teacher-sent review, a closed one included, tagged «معلم سابق». The count is what THIS manager
 * can still act on: a review whose teacher left the school (or whose account is gone) answers 409 «closed»
 * to comment and approve, and the viewer's own sent work answers 403 to approve — so neither is counted.
 */
export async function pendingCount(schoolId: string, viewerId: string): Promise<number> {
  const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(materialReviews)
    .innerJoin(users, and(eq(users.id, materialReviews.teacherId), eq(users.schoolId, materialReviews.schoolId)))
    .where(and(waiting(schoolId), ne(materialReviews.teacherId, viewerId)));
  return n;
}

/** A manager opens something that reached students: take the copy, or reuse the newest one if the original has not changed. */
export async function openForReview(managerId: string, schoolId: string, teacherId: string, input: { kind: unknown; sourceId: unknown }): Promise<{ review: ReviewSummary; created: boolean }> {
  if (!(await isManagerOf(managerId, schoolId))) throw new SchoolRuleError(404, "Not found");
  const { kind, sourceId } = parseSource(input.kind, input.sourceId);
  // The teacher must be a teacher-member of this school NOW, or this is a stranger's work.
  const [t] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, teacherId), eq(users.schoolId, schoolId), eq(users.role, "teacher"))).limit(1);
  if (!t) throw new SchoolRuleError(404, "Not found");
  const src = await loadSource(kind, sourceId, { as: "manager", teacherId });
  if (!src) throw new SchoolRuleError(404, "Not found");
  const [newest] = await db.select().from(materialReviews).where(and(
    eq(materialReviews.schoolId, schoolId), eq(materialReviews.sourceKind, kind), eq(materialReviews.sourceId, sourceId),
  )).orderBy(desc(materialReviews.createdAt)).limit(1);
  if (newest && newest.sourceUpdatedAt.getTime() === src.version.getTime()) {
    return { review: summaryOf((await one(newest.id))!), created: false };
  }
  const snapshot = await build(src);
  const [row] = await db.insert(materialReviews).values({
    schoolId, teacherId, sourceKind: kind, sourceId, sourceUpdatedAt: src.version, snapshot,
    title: src.title, gradeId: src.gradeId, subjectId: src.subjectId, origin: "manager_opened",
  }).returning({ id: materialReviews.id });
  return { review: summaryOf((await one(row!.id))!), created: true };
}

/** A manager approves a review. `changed` is false when it already was (no push then). */
export async function approve(managerId: string, reviewId: string): Promise<{ review: ReviewSummary; changed: boolean } | null> {
  const ref = await reviewFor(managerId, reviewId);
  if (!ref || ref.viewer !== "manager") return null;
  if (ref.row.teacherId === managerId) throw new SchoolRuleError(403, "You cannot approve your own work");
  if (!(await isOpen(ref.row))) throw new SchoolRuleError(409, "This review is closed");
  // One conditional write decides who approved: a concurrent second approval matches no row and changes nothing.
  const won = await db.update(materialReviews).set({ status: "approved", approvedBy: managerId, approvedAt: new Date() })
    .where(and(eq(materialReviews.id, reviewId), ne(materialReviews.status, "approved"))).returning({ id: materialReviews.id });
  return { review: summaryOf((await one(reviewId))!), changed: won.length > 0 };
}
