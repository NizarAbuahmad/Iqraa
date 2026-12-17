/**
 * Reads the question bank for the route. Uses the RLS-scoped `db`, so a teacher
 * sees the approved catalog plus their own rows and nothing else; the filters
 * below only narrow that. Never the owner connection (the pinned-files test greps for its name).
 */
import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { db, bankQuestions, type BankQuestionRow } from "@workspace/db";
import type { ListQuery } from "./listQuery.ts";

export { parseListQuery, type ListQuery } from "./listQuery.ts";

/** No ownerId, stemHash, approvedBy/At or timestamps: another teacher's identity must not leak. */
export interface BankQuestionDto {
  id: string;
  lessonId: string;
  type: BankQuestionRow["type"];
  body: unknown;
  expectedAnswer: unknown;
  rubric: unknown;
  difficulty: BankQuestionRow["difficulty"];
  marks: number;
  gradingMode: BankQuestionRow["gradingMode"];
  keyBasis: BankQuestionRow["keyBasis"];
  verification: unknown;
  origin: BankQuestionRow["origin"];
  mine: boolean;
}

export function toDto(r: BankQuestionRow, userId: string): BankQuestionDto {
  return {
    id: r.id,
    lessonId: r.lessonId,
    type: r.type,
    body: r.body,
    expectedAnswer: r.expectedAnswer,
    rubric: r.rubric,
    difficulty: r.difficulty,
    marks: Number(r.marks),
    gradingMode: r.gradingMode,
    keyBasis: r.keyBasis,
    verification: r.verification,
    origin: r.origin,
    mine: r.ownerId === userId,
  };
}

export async function listBankQuestions(
  userId: string,
  q: ListQuery,
): Promise<{ items: BankQuestionDto[]; total: number }> {
  const conds = [eq(bankQuestions.lessonId, q.lessonId), ne(bankQuestions.status, "retired")];
  if (q.type) conds.push(eq(bankQuestions.type, q.type));
  if (q.difficulty) conds.push(eq(bankQuestions.difficulty, q.difficulty));
  if (q.scope === "catalog") conds.push(isNull(bankQuestions.ownerId));
  if (q.scope === "mine") conds.push(eq(bankQuestions.ownerId, userId));
  const where = and(...conds);
  const rows = await db
    .select()
    .from(bankQuestions)
    .where(where)
    .orderBy(asc(bankQuestions.createdAt), asc(bankQuestions.id))
    .limit(q.limit)
    .offset(q.offset);
  const [counted] = await db.select({ n: sql<number>`count(*)::int` }).from(bankQuestions).where(where);
  return { items: rows.map(r => toDto(r, userId)), total: counted?.n ?? 0 };
}
