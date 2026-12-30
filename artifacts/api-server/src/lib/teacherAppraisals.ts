/**
 * Teacher appraisals: a manager of a school rates one of its teachers on the fixed criteria
 * (spec 2026-12-29-teacher-appraisal-design.md). Plain `db`: the tables are RLS-deferred, so
 * access is decided HERE, in `accessFor`: the appraised teacher first (even if they also manage the
 * school), then a manager of the appraisal's school, and nobody else (404). Nothing in this file reads
 * app activity or lets it feed a rating.
 */
import { db, teacherAppraisalRatings, teacherAppraisals, users } from "@workspace/db";
import type { TeacherAppraisalRow } from "@workspace/db";
import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { SchoolRuleError, isManagerOf, lockSchool, type Tx } from "./schoolMembership.ts";
import {
  APPRAISAL_CRITERIA_IDS, APPRAISAL_CRITERIA_VERSION, COMMENT_MAX, NOTE_MAX, averageRating, isCriterion, isRating,
} from "./appraisalCriteria.ts";

const LIST_LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Viewer = "manager" | "teacher";

export interface AppraisalRating { criterion: string; rating: number; note: string }

export interface AppraisalSummary {
  id: string;
  schoolId: string;
  teacherId: string | null;
  teacherName: string;
  managerName: string;
  status: "draft" | "final";
  criteriaVersion: number;
  ratedCount: number;
  /** The mean of the ratings to one decimal, for reference only. */
  average: number | null;
  finalisedAt: string | null;
  createdAt: string;
  updatedAt: string;
  supersedesId: string | null;
  supersededById: string | null;
  /** The replacement's status: a manager sees «draft» while it is being written; a teacher only ever sees «final» (or null). */
  supersededByStatus: "draft" | "final" | null;
  /** The teacher is no longer in the school (or the account is gone): «معلم سابق», read-only. */
  former: boolean;
}

export interface AppraisalDetail extends AppraisalSummary {
  ratings: AppraisalRating[];
  overallComment: string;
  viewer: Viewer;
  canEdit: boolean;
  canFinalise: boolean;
}

const teacherUser = alias(users, "appraisal_teacher");
const managerUser = alias(users, "appraisal_manager");
const fullName = (first: string | null, last: string | null) => `${first ?? ""} ${last ?? ""}`.trim();
const order = (c: string) => (APPRAISAL_CRITERIA_IDS as readonly string[]).indexOf(c);

interface Loaded { summary: AppraisalSummary; ratings: AppraisalRating[]; comment: string }

/**
 * Rows with names, ratings and the replacement marker. `teacherView` hides the id of a replacement that is
 * still a draft: a teacher must not learn that a draft about them exists.
 */
async function load(where: SQL | undefined, teacherView: boolean): Promise<Loaded[]> {
  const onlyFinal = teacherView ? sql`and s.status = 'final'` : sql``;
  const rows = await db
    .select({
      a: teacherAppraisals,
      tFirst: teacherUser.firstName, tLast: teacherUser.lastName, tSchool: teacherUser.schoolId,
      mFirst: managerUser.firstName, mLast: managerUser.lastName,
      supersededById: sql<string | null>`(select s.id from teacher_appraisals s where s.supersedes_id = ${teacherAppraisals.id} ${onlyFinal} limit 1)`,
      supersededByStatus: sql<"draft" | "final" | null>`(select s.status from teacher_appraisals s where s.supersedes_id = ${teacherAppraisals.id} ${onlyFinal} limit 1)`,
    })
    .from(teacherAppraisals)
    .leftJoin(teacherUser, eq(teacherUser.id, teacherAppraisals.teacherId))
    .leftJoin(managerUser, eq(managerUser.id, teacherAppraisals.managerId))
    .where(where)
    .orderBy(desc(teacherAppraisals.createdAt), desc(teacherAppraisals.id))
    .limit(LIST_LIMIT);
  if (rows.length === 0) return [];
  const rated = await db.select().from(teacherAppraisalRatings)
    .where(inArray(teacherAppraisalRatings.appraisalId, rows.map(r => r.a.id)));
  return rows.map(r => {
    const ratings = rated
      .filter(x => x.appraisalId === r.a.id)
      .map(x => ({ criterion: x.criterion, rating: x.rating, note: x.note }))
      .sort((p, q) => order(p.criterion) - order(q.criterion));
    return {
      ratings,
      comment: r.a.overallComment,
      summary: {
        id: r.a.id,
        schoolId: r.a.schoolId,
        teacherId: r.a.teacherId,
        teacherName: fullName(r.tFirst, r.tLast),
        managerName: fullName(r.mFirst, r.mLast),
        status: r.a.status,
        criteriaVersion: r.a.criteriaVersion,
        ratedCount: ratings.length,
        average: averageRating(ratings.map(x => x.rating)),
        finalisedAt: r.a.finalisedAt ? r.a.finalisedAt.toISOString() : null,
        createdAt: r.a.createdAt.toISOString(),
        updatedAt: r.a.updatedAt.toISOString(),
        supersedesId: r.a.supersedesId,
        supersededById: r.supersededById,
        supersededByStatus: r.supersededByStatus,
        former: r.a.teacherId === null || r.tSchool !== r.a.schoolId,
      },
    };
  });
}

function detailOf(x: Loaded, viewer: Viewer): AppraisalDetail {
  const s = x.summary;
  const canEdit = viewer === "manager" && s.status === "draft" && !s.former;
  return {
    ...s,
    ratings: x.ratings,
    overallComment: x.comment,
    viewer,
    canEdit,
    canFinalise: canEdit && s.ratedCount === APPRAISAL_CRITERIA_IDS.length,
  };
}

async function isMember(userId: string, schoolId: string): Promise<boolean> {
  const [u] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, userId)).limit(1);
  return u?.schoolId === schoolId;
}

/** Who may touch this appraisal, and as what. The appraised teacher is a teacher here even if they also manage. */
async function accessFor(userId: string, id: string): Promise<{ row: TeacherAppraisalRow; viewer: Viewer } | null> {
  if (!UUID.test(id)) return null;
  const [row] = await db.select().from(teacherAppraisals).where(eq(teacherAppraisals.id, id)).limit(1);
  if (!row) return null;
  if (row.teacherId === userId) return { row, viewer: "teacher" };
  if (await isManagerOf(userId, row.schoolId)) return { row, viewer: "manager" };
  return null;
}

/** For the write routes: a manager of the school who is not the one being appraised. */
async function managerRef(userId: string, id: string): Promise<TeacherAppraisalRow> {
  const ref = await accessFor(userId, id);
  if (!ref) throw new SchoolRuleError(404, "Not found");
  if (ref.viewer === "teacher") {
    // A teacher who also manages the school learns why; anyone else just gets the stranger's answer.
    if (await isManagerOf(userId, ref.row.schoolId)) throw new SchoolRuleError(403, "You cannot appraise yourself");
    throw new SchoolRuleError(404, "Not found");
  }
  return ref.row;
}

function parseRatings(v: unknown): AppraisalRating[] {
  const shape = "ratings must be a list of criterion, rating and note";
  if (!Array.isArray(v) || v.length > APPRAISAL_CRITERIA_IDS.length) throw new SchoolRuleError(400, shape);
  const seen = new Set<string>();
  return v.map(x => {
    const o = (x ?? {}) as Record<string, unknown>;
    const criterion = o["criterion"];
    const rating = o["rating"];
    const rawNote = o["note"] ?? "";
    if (!isCriterion(criterion) || seen.has(criterion)) throw new SchoolRuleError(400, shape);
    seen.add(criterion);
    if (!isRating(rating)) throw new SchoolRuleError(400, "Ratings must be whole numbers from 1 to 4");
    if (typeof rawNote !== "string" || rawNote.includes("\u0000") || rawNote.trim().length > NOTE_MAX) throw new SchoolRuleError(400, `Write a note of up to ${NOTE_MAX} characters`);
    return { criterion, rating, note: rawNote.trim() };
  });
}

function parseComment(v: unknown): string {
  if (typeof v !== "string" || v.includes("\u0000") || v.trim().length > COMMENT_MAX) throw new SchoolRuleError(400, `Write a comment of up to ${COMMENT_MAX} characters`);
  return v.trim();
}

/** A manager starts a draft for a teacher of their school (optionally correcting an earlier final one). */
export async function createDraft(userId: string, schoolIdIn: string, teacherIdIn: string, input: { supersedesId?: unknown }): Promise<AppraisalDetail> {
  // Ids are compared as strings below: lower-case them so an upper-case copy of one cannot slip past the self-check.
  const me = userId.toLowerCase();
  const schoolId = schoolIdIn.toLowerCase();
  const teacherId = teacherIdIn.toLowerCase();
  if (!(await isManagerOf(userId, schoolId))) throw new SchoolRuleError(404, "Not found");
  if (teacherId === me) throw new SchoolRuleError(403, "You cannot appraise yourself");
  const raw = input.supersedesId ?? null;
  const badSupersedes = new SchoolRuleError(400, "supersedesId must name a final appraisal of this teacher");
  if (raw !== null && (typeof raw !== "string" || !UUID.test(raw))) throw badSupersedes;
  const wanted = raw === null ? null : (raw as string).toLowerCase();
  const id = await db.transaction(async tx => {
    // One lock per school: two managers correcting the same appraisal at once cannot both succeed.
    await lockSchool(tx, schoolId);
    // Still a manager now, under the lock (a demotion or removal may have landed since the check above).
    if (!(await isManagerOf(userId, schoolId, tx))) throw new SchoolRuleError(404, "Not found");
    const [t] = await tx.select({ schoolId: users.schoolId, role: users.role }).from(users).where(eq(users.id, teacherId)).limit(1);
    if (!t || t.schoolId !== schoolId || t.role !== "teacher") throw new SchoolRuleError(404, "Not found");
    if (wanted !== null) {
      const [old] = await tx.select().from(teacherAppraisals).where(eq(teacherAppraisals.id, wanted)).limit(1);
      if (!old || old.schoolId !== schoolId || old.teacherId !== teacherId || old.status !== "final") throw badSupersedes;
      const [taken] = await tx.select({ id: teacherAppraisals.id }).from(teacherAppraisals).where(eq(teacherAppraisals.supersedesId, wanted)).limit(1);
      if (taken) throw new SchoolRuleError(409, "This appraisal was already replaced");
    }
    const [row] = await tx.insert(teacherAppraisals)
      .values({ schoolId, teacherId, managerId: userId, criteriaVersion: APPRAISAL_CRITERIA_VERSION, supersedesId: wanted })
      .returning({ id: teacherAppraisals.id });
    return row!.id;
  });
  return detailOrNotFound(userId, id);
}

/** The appraisal as `userId` sees it; never null: a vanished row is the stranger's 404. */
async function detailOrNotFound(userId: string, id: string): Promise<AppraisalDetail> {
  const d = await getAppraisal(userId, id);
  if (!d) throw new SchoolRuleError(404, "Not found");
  return d;
}

/**
 * Lock order is always the school row, then the appraisal row. The caller read `ref` without a lock only to learn
 * the school; once both locks are held the row is re-read and must still belong to it, and the caller must still manage it.
 */
async function lockedDraftRow(tx: Tx, userId: string, ref: TeacherAppraisalRow): Promise<TeacherAppraisalRow> {
  await lockSchool(tx, ref.schoolId);
  if (!(await isManagerOf(userId, ref.schoolId, tx))) throw new SchoolRuleError(404, "Not found");
  const [row] = await tx.select().from(teacherAppraisals).where(eq(teacherAppraisals.id, ref.id)).limit(1).for("update");
  if (!row || row.schoolId !== ref.schoolId) throw new SchoolRuleError(404, "Not found");
  return row;
}

/** Saves ratings and/or the overall comment on a draft. A `ratings` list REPLACES the draft's whole set. */
export async function saveDraft(userId: string, id: string, input: { ratings?: unknown; overallComment?: unknown }): Promise<AppraisalDetail> {
  const ref = await managerRef(userId, id);
  const ratings = input.ratings === undefined ? null : parseRatings(input.ratings);
  const comment = input.overallComment === undefined ? null : parseComment(input.overallComment);
  await db.transaction(async tx => {
    const row = await lockedDraftRow(tx, userId, ref);
    if (row.status !== "draft") throw new SchoolRuleError(409, "This appraisal is final");
    if (!(await teacherStillIn(tx, row))) throw new SchoolRuleError(409, "This teacher has left the school");
    if (ratings) {
      await tx.delete(teacherAppraisalRatings).where(eq(teacherAppraisalRatings.appraisalId, id));
      if (ratings.length > 0) await tx.insert(teacherAppraisalRatings).values(ratings.map(r => ({ appraisalId: id, ...r })));
    }
    await tx.update(teacherAppraisals)
      .set({ ...(comment === null ? {} : { overallComment: comment }), updatedAt: new Date() })
      .where(eq(teacherAppraisals.id, id));
  });
  return detailOrNotFound(userId, id);
}

/** Freezes a draft that has all six criteria rated. The row lock makes two finalises at once report one change. */
export async function finalise(userId: string, id: string): Promise<AppraisalDetail> {
  const ref = await managerRef(userId, id);
  await db.transaction(async tx => {
    const row = await lockedDraftRow(tx, userId, ref);
    if (row.status !== "draft") throw new SchoolRuleError(409, "This appraisal is final");
    if (!(await teacherStillIn(tx, row))) throw new SchoolRuleError(409, "This teacher has left the school");
    const [n] = await tx.select({ n: sql<number>`count(*)::int` }).from(teacherAppraisalRatings).where(eq(teacherAppraisalRatings.appraisalId, id));
    if ((n?.n ?? 0) !== APPRAISAL_CRITERIA_IDS.length) throw new SchoolRuleError(400, "Rate every criterion before finalising");
    const now = new Date();
    await tx.update(teacherAppraisals).set({ status: "final", finalisedAt: now, updatedAt: now })
      .where(and(eq(teacherAppraisals.id, id), eq(teacherAppraisals.status, "draft")));
  });
  return detailOrNotFound(userId, id);
}

async function teacherStillIn(tx: Tx, row: TeacherAppraisalRow): Promise<boolean> {
  if (row.teacherId === null) return false;
  const [u] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, row.teacherId)).limit(1);
  return u?.schoolId === row.schoolId;
}

/** One appraisal for a manager of its school, or for the appraised teacher once it is final and they are still a member. */
export async function getAppraisal(userId: string, id: string): Promise<AppraisalDetail | null> {
  const ref = await accessFor(userId, id);
  if (!ref) return null;
  if (ref.viewer === "teacher" && (ref.row.status !== "final" || !(await isMember(userId, ref.row.schoolId)))) return null;
  const [one] = await load(eq(teacherAppraisals.id, id), ref.viewer === "teacher");
  return one ? detailOf(one, ref.viewer) : null;
}

/** A manager's list of one teacher's appraisals, drafts included, newest first. Not for the teacher themselves. */
export async function listForTeacher(userId: string, schoolIdIn: string, teacherIdIn: string): Promise<AppraisalSummary[]> {
  const schoolId = schoolIdIn.toLowerCase();
  const teacherId = teacherIdIn.toLowerCase();
  if (!(await isManagerOf(userId, schoolId))) throw new SchoolRuleError(404, "Not found");
  if (teacherId === userId.toLowerCase()) throw new SchoolRuleError(404, "Not found");
  const rows = await load(and(eq(teacherAppraisals.schoolId, schoolId), eq(teacherAppraisals.teacherId, teacherId)), false);
  return rows.map(x => x.summary);
}

/** The teacher's own FINAL appraisals in the school they are in now. */
export async function listMine(userId: string): Promise<AppraisalSummary[]> {
  const [me] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, userId)).limit(1);
  if (!me?.schoolId) return [];
  const rows = await load(
    and(eq(teacherAppraisals.teacherId, userId), eq(teacherAppraisals.schoolId, me.schoolId), eq(teacherAppraisals.status, "final")),
    true,
  );
  return rows.map(x => x.summary);
}
