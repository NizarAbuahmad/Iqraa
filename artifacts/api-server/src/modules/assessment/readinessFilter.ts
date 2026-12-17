/**
 * A readiness check («اختبار جاهزية», routes/readiness.ts) is for the teacher
 * alone: students sit it, but it is never listed to a student or a parent, its
 * marks are never released, and it does not count towards a student's lesson
 * progress. The paper is marked by `generationParams.readiness`.
 */
import { evaluations } from "@workspace/db";
import { sql } from "drizzle-orm";

/** SQL: this evaluation is not a readiness check. */
export const notReadinessPaper = sql`(${evaluations.generationParams} -> 'readiness') is null`;

export function isReadinessPaper(evaluation: { generationParams?: unknown }): boolean {
  const gp = evaluation.generationParams;
  return !!gp && typeof gp === "object" && (gp as Record<string, unknown>)["readiness"] != null;
}
