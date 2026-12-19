/**
 * The batch's reads and writes on the shared catalog. Uses systemDb because catalog rows have no owner
 * and the app role's row-level security gives it no catalog write; it runs from a script with no user.
 *
 * The insert is ONE statement with ON CONFLICT DO NOTHING and NO conflict target, so it covers both unique
 * indexes: `bank_questions_owner_lesson_stem_uq` (one catalog stem per lesson; it has no status in it, so a
 * retired stem keeps its slot and is never resurrected) and `bank_questions_origin_ref_uq`.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { systemDb, bankQuestions } from "@workspace/db";
import { questionStem } from "../assessment/llmGenerator.ts";
import type { BankRowInput } from "./fromBookItem.ts";

/** Stems of every catalog row of the lesson, any status. A teacher's private row is never read. */
export async function existingCatalogStems(lessonId: string): Promise<string[]> {
  const rows = await systemDb
    .select({ body: bankQuestions.body })
    .from(bankQuestions)
    .where(and(eq(bankQuestions.lessonId, lessonId), isNull(bankQuestions.ownerId)));
  return rows.map(r => questionStem(r.body as Record<string, unknown>)).filter((s): s is string => !!s);
}

/** Non-retired `ai_batch` catalog rows of the lesson. */
export async function countAiBatch(lessonId: string): Promise<number> {
  const [r] = await systemDb
    .select({ n: sql<number>`count(*)::int` })
    .from(bankQuestions)
    .where(and(
      eq(bankQuestions.lessonId, lessonId),
      isNull(bankQuestions.ownerId),
      eq(bankQuestions.origin, "ai_batch"),
      inArray(bankQuestions.status, ["draft", "approved"]),
    ));
  return r?.n ?? 0;
}

export async function insertDrafts(rows: BankRowInput[]): Promise<{ insertedRefs: string[]; conflicted: number }> {
  if (rows.length === 0) return { insertedRefs: [], conflicted: 0 };
  const done = await systemDb
    .insert(bankQuestions)
    .values(rows)
    .onConflictDoNothing()
    .returning({ originRef: bankQuestions.originRef });
  return { insertedRefs: done.map(d => d.originRef!), conflicted: rows.length - done.length };
}
