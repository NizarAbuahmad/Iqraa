/**
 * Every read a school manager makes of another teacher's work (spec
 * 2026-12-04-school-manager-design.md §2 "Enforcement"). Each export takes the caller's
 * id first and answers null — the route's 404 — unless the caller manages that school
 * NOW (and, per teacher, the teacher is a member NOW). Nothing is cached: a teacher who
 * leaves or a manager who is removed stops at once.
 *
 * What it returns: counts per teacher, and the teacher's classes' grades and subjects
 * without their students. (Later follow-up reads in this file may add titles and dates
 * of what reached students.) Never a student, a mark, a draft, a share or join
 * code, or an email (§2's table) — routes/__tests__/schoolOversight.db.test.ts asserts
 * on the serialised body. "Reached students": an exam published or closed (never a
 * draft); a homework not archived; a saved material while its share link is live; a
 * Library item added to a class. Teaching plans are counted (§3.2), never listed.
 * Minutes are one total, never per area, and there is no "last seen".
 */
// systemDb: a manager reads OTHER teachers' rows — evaluations and class_groups are
// protected by row-level security, so `db` would come back quietly empty. The membership
// check (isManagerOf, plain db: users and school_staff are RLS-deferred) runs first.
import {
  systemDb as db,
  classGroups, classResources, evaluations, homework, savedMaterials, schoolStaff, teachingPlans, usageMinutes, users,
} from "@workspace/db";
import { and, asc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { isManagerOf } from "./schoolMembership.ts";
import type { PeriodWindow } from "./schoolPeriod.ts";

export interface ActivityCounts {
  examsPublished: number;
  homeworkPosted: number;
  materialsShared: number;
  classResources: number;
  teachingPlans: number;
  minutes: number;
}

export interface TeacherActivity {
  id: string;
  firstName: string;
  lastName: string;
  isManager: boolean;
  gradeIds: string[];
  subjectIds: string[];
  counts: ActivityCounts;
}

const zero = (): ActivityCounts => ({ examsPublished: 0, homeworkPosted: 0, materialsShared: 0, classResources: 0, teachingPlans: 0, minutes: 0 });
const count = () => sql<number>`count(*)::int`;
const PUBLISHED = ["published", "closed"] as const;

/** The school's teachers now (role teacher, users.school_id), by name, with who manages. */
async function teachersOf(schoolId: string) {
  const rows = await db
    .select({ id: users.id, firstName: users.firstName, lastName: users.lastName, staff: schoolStaff.userId })
    .from(users)
    .leftJoin(schoolStaff, and(eq(schoolStaff.userId, users.id), eq(schoolStaff.schoolId, schoolId)))
    .where(and(eq(users.schoolId, schoolId), eq(users.role, "teacher")))
    .orderBy(asc(users.firstName), asc(users.lastName));
  return rows.map(({ staff, ...t }) => ({ ...t, isManager: staff !== null }));
}

/** Live classes of these teachers: name, grade, subjects — never students or the class code. */
async function liveClassesOf(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select({
      id: classGroups.id, teacherId: classGroups.teacherId, name: classGroups.name, nameAr: classGroups.nameAr,
      gradeId: classGroups.gradeId, subjectId: classGroups.subjectId, subjectIds: classGroups.subjectIds,
    })
    .from(classGroups)
    .where(and(inArray(classGroups.teacherId, ids), isNull(classGroups.archivedAt)))
    .orderBy(asc(classGroups.createdAt));
  return rows.map(({ subjectId, subjectIds, ...k }) => {
    const list = (subjectIds ?? []).filter(s => typeof s === "string" && s.trim() !== "");
    return { ...k, subjectIds: list.length > 0 ? [...new Set(list)] : subjectId ? [subjectId] : [] };
  });
}

/** What each teacher put in front of students since the window's start. */
async function countsFor(ids: string[], win: PeriodWindow): Promise<Map<string, ActivityCounts>> {
  const out = new Map(ids.map(id => [id, zero()]));
  if (ids.length === 0) return out;
  const [exams, hw, shared, resources, plans, minutes] = await Promise.all([
    db.select({ teacherId: evaluations.teacherId, n: count() }).from(evaluations)
      .where(and(inArray(evaluations.teacherId, ids), inArray(evaluations.status, [...PUBLISHED]), gte(evaluations.publishedAt, win.from)))
      .groupBy(evaluations.teacherId),
    db.select({ teacherId: homework.teacherId, n: count() }).from(homework)
      .where(and(inArray(homework.teacherId, ids), isNull(homework.archivedAt), gte(homework.createdAt, win.from)))
      .groupBy(homework.teacherId),
    db.select({ teacherId: savedMaterials.userId, n: count() }).from(savedMaterials)
      .where(and(inArray(savedMaterials.userId, ids), isNotNull(savedMaterials.shareCode), gte(savedMaterials.sharedAt, win.from)))
      .groupBy(savedMaterials.userId),
    db.select({ teacherId: classResources.teacherId, n: count() }).from(classResources)
      .where(and(inArray(classResources.teacherId, ids), gte(classResources.createdAt, win.from)))
      .groupBy(classResources.teacherId),
    db.select({ teacherId: teachingPlans.teacherId, n: count() }).from(teachingPlans)
      .where(and(inArray(teachingPlans.teacherId, ids), isNull(teachingPlans.archivedAt), gte(teachingPlans.createdAt, win.from)))
      .groupBy(teachingPlans.teacherId),
    db.select({ teacherId: usageMinutes.userId, n: sql<number>`coalesce(sum(${usageMinutes.minutes}), 0)::int` }).from(usageMinutes)
      .where(and(inArray(usageMinutes.userId, ids), gte(usageMinutes.day, win.fromDay)))
      .groupBy(usageMinutes.userId),
  ]);
  const put = (rows: { teacherId: string; n: number }[], key: keyof ActivityCounts) => {
    for (const r of rows) {
      const c = out.get(r.teacherId);
      if (c) c[key] = Number(r.n) || 0;
    }
  };
  put(exams, "examsPublished");
  put(hw, "homeworkPosted");
  put(shared, "materialsShared");
  put(resources, "classResources");
  put(plans, "teachingPlans");
  put(minutes, "minutes");
  return out;
}

/** /school/:id/activity — null unless the caller manages the school now. */
export async function schoolActivity(callerId: string, schoolId: string, win: PeriodWindow) {
  if (!(await isManagerOf(callerId, schoolId))) return null;
  const teachers = await teachersOf(schoolId);
  const ids = teachers.map(t => t.id);
  const [counts, classes] = await Promise.all([countsFor(ids, win), liveClassesOf(ids)]);
  return {
    period: win.period,
    fromDay: win.fromDay,
    teachers: teachers.map((t): TeacherActivity => {
      const mine = classes.filter(k => k.teacherId === t.id);
      return {
        ...t,
        gradeIds: [...new Set(mine.map(k => k.gradeId).filter(Boolean))],
        subjectIds: [...new Set(mine.flatMap(k => k.subjectIds))],
        counts: counts.get(t.id) ?? zero(),
      };
    }),
  };
}
