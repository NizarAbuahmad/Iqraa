/**
 * Copies the NCCD book items into the shared catalog. Uses systemDb because the
 * catalog has no owner and RLS gives the app role no catalog write. Idempotent:
 * keyed by (origin='book', origin_ref=item id); a re-run refreshes the content
 * of a row that changed and never creates a second one. A retired row stays
 * retired, and keyBasis comes only from the item's own status, so a computed
 * item is never promoted to verified here.
 */
import { sql } from "drizzle-orm";
import { systemDb, bankQuestions } from "@workspace/db";
import { allBookItems } from "@workspace/curriculum/bookItems";
import { bookItemToBankRow } from "./fromBookItem.ts";

export async function seedBookItems(): Promise<{ inserted: number; updated: number; skipped: number }> {
  let inserted = 0, updated = 0, skipped = 0;
  for (const item of allBookItems()) {
    const row = bookItemToBankRow(item);
    if (!row) { skipped++; continue; }
    const res = await systemDb
      .insert(bankQuestions)
      .values(row)
      .onConflictDoUpdate({
        target: [bankQuestions.origin, bankQuestions.originRef],
        targetWhere: sql`${bankQuestions.originRef} is not null`,
        set: {
          lessonId: row.lessonId, type: row.type, body: row.body, expectedAnswer: row.expectedAnswer,
          rubric: row.rubric ?? null, difficulty: row.difficulty, gradingMode: row.gradingMode,
          keyBasis: row.keyBasis, verification: row.verification, stemHash: row.stemHash,
          status: sql`CASE WHEN ${bankQuestions.status} = 'retired' THEN 'retired' ELSE 'approved' END`,
          updatedAt: sql`now()`,
        },
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    if (res[0]?.inserted) inserted++; else updated++;
  }
  return { inserted, updated, skipped };
}
