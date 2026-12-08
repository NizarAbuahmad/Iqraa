/**
 * The rules of school membership (spec 2026-12-04-school-manager-design.md §1–§2),
 * shared by routes/school.ts and routes/admin.ts so a teacher leaves a school the
 * same way whoever moves them.
 *
 * Plain `db`: `users`, `schools`, `school_staff` and `school_join_requests` are all
 * RLS-deferred (lib/db rlsCoverage.test.ts), like the admin school routes.
 */
import { db, schoolJoinRequests, schoolStaff, schools, users } from "@workspace/db";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { generateSchoolCode } from "./schoolCode.ts";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Q = typeof db | Tx;

/** A refusal the route turns into `status` with `message` as the error. */
export class SchoolRuleError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * Serialise changes to one school's managers: take the school row's lock for the
 * rest of the transaction, before counting managers. Without it two managers
 * leaving (or being demoted) at once can both see "two left" and strand the school.
 */
export async function lockSchool(tx: Tx, schoolId: string): Promise<void> {
  await tx.select({ id: schools.id }).from(schools).where(eq(schools.id, schoolId)).for("update");
}

/**
 * The one definition of a manager: a `school_staff` row whose user is a teacher
 * who is a member of that school now. Both checks below use it.
 */
function managersOf(schoolId: string) {
  return and(
    eq(schoolStaff.schoolId, schoolId),
    eq(users.id, schoolStaff.userId),
    eq(users.schoolId, schoolStaff.schoolId),
    eq(users.role, "teacher"),
  );
}

export async function isManagerOf(userId: string, schoolId: string, q: Q = db): Promise<boolean> {
  const rows = await q
    .select({ one: sql<number>`1` })
    .from(schoolStaff)
    .innerJoin(users, managersOf(schoolId))
    .where(eq(schoolStaff.userId, userId))
    .limit(1);
  return rows.length > 0;
}

export async function managerCount(q: Q, schoolId: string): Promise<number> {
  const [row] = await q
    .select({ n: sql<number>`count(*)::int` })
    .from(schoolStaff)
    .innerJoin(users, managersOf(schoolId));
  return row?.n ?? 0;
}

/** Every manager of the school now (the same definition as isManagerOf). */
export async function managerIds(schoolId: string, q: Q = db): Promise<string[]> {
  const rows = await q.select({ id: schoolStaff.userId }).from(schoolStaff).innerJoin(users, managersOf(schoolId));
  return rows.map(r => r.id);
}

/**
 * Put a teacher in `schoolId`, or in no school (null). Whoever does it — the
 * teacher leaving, a manager approving or removing, the platform admin moving —
 * the teacher's pending request goes, and so does every manager row for a school
 * they are no longer in. Call inside a transaction.
 */
export async function setTeacherSchool(tx: Tx, teacherId: string, schoolId: string | null): Promise<void> {
  await tx
    .delete(schoolStaff)
    .where(and(eq(schoolStaff.userId, teacherId), schoolId ? ne(schoolStaff.schoolId, schoolId) : undefined));
  await tx.delete(schoolJoinRequests).where(eq(schoolJoinRequests.teacherId, teacherId));
  await tx.update(users).set({ schoolId }).where(eq(users.id, teacherId));
}

/**
 * The school's code, made now if it has none. Race-safe: the new code is written
 * only where none is stored yet, and the stored code is read back — so two first
 * reads at once both answer the one code that stuck.
 */
export async function ensureJoinCode(tx: Tx, schoolId: string): Promise<string> {
  const [row] = await tx.select({ code: schools.joinCode }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  if (!row) throw new SchoolRuleError(404, "Not found");
  if (row.code) return row.code;
  await tx
    .update(schools)
    .set({ joinCode: generateSchoolCode(), joinCodeRotatedAt: new Date() })
    .where(and(eq(schools.id, schoolId), isNull(schools.joinCode)));
  const [stored] = await tx.select({ code: schools.joinCode }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  if (!stored?.code) throw new SchoolRuleError(404, "Not found");
  return stored.code;
}

/**
 * A new code; the old one stops working at once. 31⁸ codes make a clash
 * vanishingly rare, and the unique constraint turns one into a 500 rather than
 * two schools sharing a code.
 */
export async function rotateJoinCode(tx: Tx, schoolId: string): Promise<string> {
  const code = generateSchoolCode();
  await tx.update(schools).set({ joinCode: code, joinCodeRotatedAt: new Date() }).where(eq(schools.id, schoolId));
  return code;
}
