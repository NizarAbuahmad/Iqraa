/**
 * Copies the NCCD book items into the shared catalog. Uses systemDb because the
 * catalog has no owner and RLS gives the app role no catalog write. Idempotent:
 * keyed by (origin='book', origin_ref=item id).
 *
 *  - `status` is set by the INSERT only. An admin's decision (retired, draft) survives a re-seed.
 *  - Content follows the data, but only when something differs, so a second run is a no-op
 *    (`updated_at` untouched). keyBasis comes from the item's own status, never from here.
 *  - A change of key_basis is reported in `basisChanged`, because it moves what the catalog
 *    claims about an answer key and must not happen silently.
 */
import { sql } from "drizzle-orm";
import { systemDb, bankQuestions } from "@workspace/db";
import { allBookItems } from "@workspace/curriculum/bookItems";
import { bookItemToBankRow } from "./fromBookItem.ts";

export interface SeedResult {
  inserted: number;
  updated: number;
  unchanged: number;
  skipped: number;
  basisChanged: Array<{ originRef: string; from: string; to: string }>;
}

const differs = (col: unknown, name: string) => sql`${col} is distinct from excluded.${sql.raw(name)}`;

export async function seedBookItems(): Promise<SeedResult> {
  const out: SeedResult = { inserted: 0, updated: 0, unchanged: 0, skipped: 0, basisChanged: [] };
  const before = await systemDb
    .select({ ref: bankQuestions.originRef, basis: bankQuestions.keyBasis })
    .from(bankQuestions)
    .where(sql`${bankQuestions.origin} = 'book'`);
  const oldBasis = new Map(before.map(r => [r.ref, r.basis as string]));

  for (const item of allBookItems()) {
    const row = bookItemToBankRow(item);
    if (!row) { out.skipped++; continue; }
    let res: Array<{ inserted: boolean }>;
    try {
      res = await systemDb
        .insert(bankQuestions)
        .values(row)
        .onConflictDoUpdate({
          target: [bankQuestions.origin, bankQuestions.originRef],
          // must equal the unique index's predicate (catalog-scoped), or Postgres cannot infer the index
          targetWhere: sql`${bankQuestions.originRef} is not null and ${bankQuestions.ownerId} is null`,
          set: {
            lessonId: row.lessonId, type: row.type, body: row.body, expectedAnswer: row.expectedAnswer,
            rubric: row.rubric ?? null, difficulty: row.difficulty, gradingMode: row.gradingMode,
            keyBasis: row.keyBasis, verification: row.verification, stemHash: row.stemHash,
            updatedAt: sql`now()`,
          },
          setWhere: sql`(${differs(bankQuestions.stemHash, "stem_hash")}
            or ${differs(bankQuestions.body, "body")}
            or ${differs(bankQuestions.expectedAnswer, "expected_answer")}
            or ${differs(bankQuestions.rubric, "rubric")}
            or ${differs(bankQuestions.verification, "verification")}
            or ${differs(bankQuestions.keyBasis, "key_basis")}
            or ${differs(bankQuestions.difficulty, "difficulty")}
            or ${differs(bankQuestions.lessonId, "lesson_id")}
            or ${differs(bankQuestions.type, "type")}
            or ${differs(bankQuestions.gradingMode, "grading_mode")})`,
        })
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
    } catch (e) {
      throw new Error(`seeding book item ${item.id}: ${(e as Error).message}`, { cause: e });
    }
    if (res.length === 0) { out.unchanged++; continue; }
    if (res[0]!.inserted) { out.inserted++; continue; }
    out.updated++;
    const from = oldBasis.get(item.id);
    if (from !== undefined && from !== row.keyBasis) out.basisChanged.push({ originRef: item.id, from, to: row.keyBasis });
  }
  return out;
}
