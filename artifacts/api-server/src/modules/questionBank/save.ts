/**
 * Save, patch and retire a teacher's own bank questions.
 *
 * Not loadable by `node --test` (it imports `@workspace/db`, like seedBook.ts); everything
 * worth unit-testing lives in the pure keyBasis.ts. The routes test covers this end to end.
 *
 * `db` is the app connection, so ownership is checked explicitly here as well as by RLS.
 */
import { and, eq, isNull, ne } from "drizzle-orm";
import { db, bankQuestions, evaluationQuestions, evaluations } from "@workspace/db";
import type { BankQuestionRow, CompetencyKey, Difficulty } from "@workspace/db";
import { isUniqueViolation } from "../../lib/pgErrors";
import { QUESTION_TYPES } from "../assessment/questionTypes.ts";
import { studentVisual } from "../assessment/questionVisual.ts";
import { keyBasisForSave, keyBasisForBankCopy, isBankCopy, questionIdentityHash } from "./keyBasis.ts";
import { rebuildQuestion, type RebuiltQuestion } from "./rebuild.ts";

export type SaveInput =
  | { from: "evaluation_question"; evaluationQuestionId: string; lessonId: string }
  | { from: "content"; origin: "typed" | "saved_from_paper"; lessonId: string; question: RebuiltQuestion };

export type SaveResult =
  | { ok: true; created: boolean; row: BankQuestionRow }
  | { ok: false; status: 400 | 404; error: string; code: string };

const notFound: SaveResult = { ok: false, status: 404, error: "Question not found", code: "not_found" };

/** The caller's own private row that is still live: what patch and retire may touch. */
const ownLive = (userId: string, id: string) =>
  and(
    eq(bankQuestions.id, id),
    eq(bankQuestions.ownerId, userId),
    eq(bankQuestions.visibility, "private"),
    ne(bankQuestions.status, "retired"),
  );

export async function saveToBank(userId: string, input: SaveInput): Promise<SaveResult> {
  let q: RebuiltQuestion;
  let basis: ReturnType<typeof keyBasisForSave>;
  let origin: "typed" | "saved_from_paper";
  let originRef: string | null = null;
  let objectiveId: string | null = null;
  let competencyKey: CompetencyKey | null = null;
  let verification: Record<string, unknown> | null = null;
  let gradingMode: BankQuestionRow["gradingMode"];

  if (input.from === "evaluation_question") {
    // Joined to the caller's own evaluation: someone else's question reads as not there.
    const [src] = await db
      .select({ q: evaluationQuestions })
      .from(evaluationQuestions)
      .innerJoin(evaluations, eq(evaluations.id, evaluationQuestions.evaluationId))
      .where(
        and(
          eq(evaluationQuestions.id, input.evaluationQuestionId),
          eq(evaluations.teacherId, userId),
          isNull(evaluationQuestions.deletedAt),
        ),
      )
      .limit(1);
    if (!src) return notFound;
    const row = src.q;

    const rebuilt = rebuildQuestion({
      type: row.type,
      body: row.body,
      expectedAnswer: row.expectedAnswer,
      rubric: row.rubric,
      difficulty: row.difficulty,
      marks: Number(row.marks),
    });
    if (!rebuilt.ok) {
      return { ok: false, status: 400, error: rebuilt.error, code: rebuilt.code };
    }
    q = rebuilt.value;
    origin = "saved_from_paper";
    originRef = row.id;
    objectiveId = row.objectiveId;
    competencyKey = row.competencyKey;
    gradingMode = row.gradingMode;
    basis = keyBasisForSave({
      kind: "evaluation_question",
      source: row.source,
      verification: row.verification,
      aiMetadata: row.aiMetadata,
    });
    verification = { fromEvaluationQuestionId: row.id, evaluationVerification: row.verification ?? null };
    // The rebuild drops `visual` (a client's drawing is never taken). A stored one comes back only as the
    // figure gate rebuilds it, the same door every student-facing question passes (questionVisual.ts).
    // One the gate now refuses is gone, and the key was checked against the question WITH it, so the
    // copy no longer claims what the verifier or the book said.
    const storedVisual = (row.body as Record<string, unknown>)["visual"];
    if (storedVisual !== undefined && storedVisual !== null) {
      const figure = studentVisual(row.body);
      if (figure) q = { ...q, body: { ...q.body, visual: figure } };
      else if (basis === "verified" || basis === "computed") basis = "ai_unchecked";
    }
    // A copy the bank handed out is stored as `teacher`; which is not what it is. Take the basis from
    // the bank row it came from, kept only while the copy is still that question.
    const meta = row.aiMetadata as Record<string, unknown> | null;
    if (basis === "teacher" && isBankCopy(meta)) {
      const sourceId = meta?.["bankQuestionId"];
      let source: { keyBasis: string; stemHash: string } | null = null;
      if (typeof sourceId === "string" && /^[0-9a-f-]{36}$/i.test(sourceId)) {
        const [found] = await db
          .select({ keyBasis: bankQuestions.keyBasis, stemHash: bankQuestions.stemHash })
          .from(bankQuestions)
          .where(eq(bankQuestions.id, sourceId))
          .limit(1);
        source = found ?? null;
      }
      basis = keyBasisForBankCopy(source, questionIdentityHash(q.type, q.body));
    }
  } else {
    q = input.question;
    origin = input.origin;
    basis = keyBasisForSave({ kind: "client", origin });
    gradingMode = QUESTION_TYPES[q.type].defaultGradingMode;
  }

  const hash = questionIdentityHash(q.type, q.body);
  // Everything a save decides. A revived row takes all of it, so its key basis always describes the key it holds.
  const content = {
    type: q.type,
    body: q.body,
    expectedAnswer: q.expectedAnswer,
    rubric: q.rubric,
    difficulty: q.difficulty,
    marks: String(q.marks),
    gradingMode,
    objectiveId,
    competencyKey,
    keyBasis: basis,
    verification,
    status: "approved" as const,
    origin,
    originRef,
  };
  try {
    const [row] = await db
      .insert(bankQuestions)
      .values({ ownerId: userId, visibility: "private", lessonId: input.lessonId, stemHash: hash, ...content })
      .returning();
    return { ok: true, created: true, row: row! };
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    const sameStem = and(
      eq(bankQuestions.ownerId, userId),
      eq(bankQuestions.lessonId, input.lessonId),
      eq(bankQuestions.stemHash, hash),
    );
    const [existing] = await db.select().from(bankQuestions).where(sameStem).limit(1);
    if (!existing) throw e;
    if (existing.status !== "retired") return { ok: true, created: false, row: existing };
    // The teacher retired this stem and is saving it again. The unique index keeps the retired row,
    // which no read shows and no patch reaches, so bring it back with this save's content. Only a
    // retired row is overwritten; a live duplicate above is returned untouched.
    const [revived] = await db
      .update(bankQuestions)
      .set({ ...content, updatedAt: new Date() })
      .where(and(eq(bankQuestions.id, existing.id), eq(bankQuestions.ownerId, userId), eq(bankQuestions.status, "retired")))
      .returning();
    if (revived) return { ok: true, created: true, row: revived };
    // Another request revived it first: it is a live duplicate now.
    const [now] = await db.select().from(bankQuestions).where(eq(bankQuestions.id, existing.id)).limit(1);
    if (!now) throw e;
    return { ok: true, created: false, row: now };
  }
}

/**
 * Only metadata is editable in 2a. A content edit would change the stem hash and the basis of the
 * key, so a teacher saves a new question instead.
 */
export async function patchBankQuestion(
  userId: string,
  id: string,
  patch: { difficulty?: Difficulty; marks?: number; objectiveId?: string | null; competencyKey?: CompetencyKey | null },
): Promise<BankQuestionRow | null> {
  const set: Partial<typeof bankQuestions.$inferInsert> = { updatedAt: new Date() };
  if (patch.difficulty !== undefined) set.difficulty = patch.difficulty;
  if (patch.marks !== undefined) set.marks = String(patch.marks);
  if (patch.objectiveId !== undefined) set.objectiveId = patch.objectiveId;
  if (patch.competencyKey !== undefined) set.competencyKey = patch.competencyKey;
  const [row] = await db
    .update(bankQuestions)
    .set(set)
    .where(ownLive(userId, id))
    .returning();
  return row ?? null;
}

export async function retireBankQuestion(userId: string, id: string): Promise<boolean> {
  const rows = await db
    .update(bankQuestions)
    .set({ status: "retired", updatedAt: new Date() })
    .where(ownLive(userId, id))
    .returning({ id: bankQuestions.id });
  return rows.length > 0;
}
