/**
 * Reads the ORIGINAL a review is about — a teacher's own row, which row-level security
 * hides from every other user, so this file is on the systemDb allowlist
 * (lib/__tests__/systemDbFiles.test.ts). Two reads only: `loadSource` (to take a frozen
 * copy) and `versionOf` (the staleness banner). Everything else about a review reads plain
 * `db` in lib/schoolReviews.ts.
 *
 * `as: "owner"` is a teacher sending their own item: the row must be theirs and not
 * archived. `as: "manager"` is a manager opening something: the row must be the named
 * teacher's AND have reached students, by the same rules lib/schoolOversight.ts lists
 * (an exam published or closed, a homework not archived, a material while its share link is
 * live, a Library item added to a class). A teaching plan reaches no student, so a manager
 * can never open one this way.
 */
import { systemDb as db, classGroups, classResources, evaluationQuestions, evaluations, homework, savedMaterials, teachingPlans } from "@workspace/db";
import type { ReviewSourceKind } from "@workspace/db";
import { and, asc, eq, inArray, isNotNull, isNull, max } from "drizzle-orm";
import {
  classResourceSnapshot, evaluationSnapshot, homeworkSnapshot, savedMaterialSnapshot, teachingPlanSnapshot,
} from "./reviewSnapshot.ts";

export const SOURCE_KINDS = ["evaluation", "homework", "saved_material", "class_resource", "teaching_plan"] as const;
export function isSourceKind(v: unknown): v is ReviewSourceKind {
  return typeof v === "string" && (SOURCE_KINDS as readonly string[]).includes(v);
}

export type LoadAs = { as: "owner"; userId: string } | { as: "manager"; teacherId: string };

export interface LoadedSource {
  teacherId: string;
  title: string;
  gradeId: string;
  subjectId: string;
  version: Date;
  snapshot: () => Record<string, unknown>;
}
/** Internal: an evaluation read also carries its row, so loadSource reads the questions of the very row it vetted. It never leaves this module. */
type Read = LoadedSource & { row?: typeof evaluations.$inferSelect };

/** Who must own the row, and whether it must also have reached students. `null` = no check (versionOf). */
type Filter = { owner: string; reached: boolean } | null;
const filterOf = (as: LoadAs): Filter => (as.as === "owner" ? { owner: as.userId, reached: false } : { owner: as.teacherId, reached: true });
const later = (a: Date, b: Date | null | undefined) => (b && b.getTime() > a.getTime() ? b : a);

async function read(kind: ReviewSourceKind, id: string, f: Filter): Promise<Read | null> {
  switch (kind) {
    case "evaluation": {
      const [ev] = await db.select().from(evaluations).where(and(
        eq(evaluations.id, id),
        f ? eq(evaluations.teacherId, f.owner) : undefined,
        f && !f.reached ? isNull(evaluations.archivedAt) : undefined,
        f?.reached ? and(inArray(evaluations.status, ["published", "closed"]), isNotNull(evaluations.publishedAt)) : undefined,
      )).limit(1);
      if (!ev) return null;
      const [{ newest } = { newest: null }] = await db.select({ newest: max(evaluationQuestions.updatedAt) }).from(evaluationQuestions).where(eq(evaluationQuestions.evaluationId, id));
      return {
        teacherId: ev.teacherId, title: ev.titleAr.trim() || ev.title, gradeId: ev.gradeId, subjectId: ev.subjectId,
        version: later(ev.updatedAt, newest),
        row: ev,
        snapshot: () => ({}), // replaced by loadSource, which reads the questions; versionOf never builds a copy
      };
    }
    case "homework": {
      const [row] = await db.select({ h: homework, gradeId: classGroups.gradeId, subjectId: classGroups.subjectId })
        .from(homework).innerJoin(classGroups, eq(classGroups.id, homework.classGroupId))
        .where(and(eq(homework.id, id), f ? eq(homework.teacherId, f.owner) : undefined, f ? isNull(homework.archivedAt) : undefined)).limit(1);
      if (!row) return null;
      return {
        teacherId: row.h.teacherId, title: row.h.title, gradeId: row.gradeId, subjectId: row.subjectId, version: row.h.updatedAt,
        snapshot: () => homeworkSnapshot({ title: row.h.title, instructions: row.h.instructions, dueAt: row.h.dueAt, requiresSubmission: row.h.requiresSubmission, resources: row.h.resources }),
      };
    }
    case "saved_material": {
      const [m] = await db.select().from(savedMaterials).where(and(
        eq(savedMaterials.id, id),
        f ? eq(savedMaterials.userId, f.owner) : undefined,
        f?.reached ? and(isNotNull(savedMaterials.shareCode), isNotNull(savedMaterials.sharedAt)) : undefined,
      )).limit(1);
      if (!m) return null;
      return { teacherId: m.userId, title: m.title, gradeId: m.grade, subjectId: m.subject, version: m.updatedAt, snapshot: () => savedMaterialSnapshot(m) };
    }
    case "class_resource": {
      const [row] = await db.select({ r: classResources, gradeId: classGroups.gradeId, subjectId: classGroups.subjectId })
        .from(classResources).innerJoin(classGroups, eq(classGroups.id, classResources.classGroupId))
        .where(and(eq(classResources.id, id), f ? eq(classResources.teacherId, f.owner) : undefined)).limit(1);
      if (!row) return null;
      return { teacherId: row.r.teacherId, title: row.r.title, gradeId: row.gradeId, subjectId: row.subjectId, version: row.r.createdAt, snapshot: () => classResourceSnapshot(row.r) };
    }
    case "teaching_plan": {
      if (f?.reached) return null; // reaches no student: a manager reads one only if the teacher sent it
      const [p] = await db.select().from(teachingPlans).where(and(eq(teachingPlans.id, id), f ? eq(teachingPlans.teacherId, f.owner) : undefined, f ? isNull(teachingPlans.archivedAt) : undefined)).limit(1);
      if (!p) return null;
      return { teacherId: p.teacherId, title: p.title, gradeId: p.grades, subjectId: p.subjectId, version: p.updatedAt, snapshot: () => teachingPlanSnapshot(p) };
    }
  }
}

export async function loadSource(kind: ReviewSourceKind, id: string, as: LoadAs): Promise<LoadedSource | null> {
  const src = await read(kind, id, filterOf(as));
  if (!src) return null;
  const { row: ev, ...out } = src; // the raw row (share code and all) stays inside this module
  if (kind !== "evaluation") return out;
  // An exam's copy needs its questions; read them only when a copy is really being taken.
  if (!ev) return null;
  const questions = await db.select().from(evaluationQuestions)
    .where(and(eq(evaluationQuestions.evaluationId, id), isNull(evaluationQuestions.deletedAt))).orderBy(asc(evaluationQuestions.orderIndex));
  return { ...out, snapshot: () => evaluationSnapshot(ev, questions) };
}

/** The original's current version, or null when it is gone. No ownership check: the caller has already decided the teacher is a member. */
export async function versionOf(kind: ReviewSourceKind, id: string): Promise<Date | null> {
  return (await read(kind, id, null))?.version ?? null;
}
