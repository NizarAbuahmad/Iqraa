/**
 * A teacher's report that a catalog question is wrong or unsuitable.
 *
 * Not loadable by `node --test` (it imports `@workspace/db`); the pure body parser is reportBody.ts and the
 * route's behaviour is covered end to end by questionBankReport.db.test.ts.
 *
 * `db` is the app connection: the reporter's own scope. Filing a report writes only to
 * `bank_question_reports` and never touches `bank_questions`; an admin resolves it (moderation.ts).
 */
import { and, eq, isNull } from "drizzle-orm";
import { db, bankQuestions, bankQuestionReports } from "@workspace/db";

export type ReportResult = { ok: false } | { ok: true; created: boolean; lessonId: string };

export async function reportBankQuestion(userId: string, questionId: string, reason: string): Promise<ReportResult> {
  // Only an approved catalog row can be reported. Row-level security is the second wall; the filter holds
  // without it. Own, other teachers', draft, retired and unknown rows all come back as nothing.
  const [question] = await db
    .select({ lessonId: bankQuestions.lessonId })
    .from(bankQuestions)
    .where(
      and(
        eq(bankQuestions.id, questionId),
        isNull(bankQuestions.ownerId),
        eq(bankQuestions.visibility, "catalog"),
        eq(bankQuestions.status, "approved"),
      ),
    )
    .limit(1);
  if (!question) return { ok: false };

  // `bank_question_reports_open_uq` (one open report per question and reporter) turns a repeat into no row.
  const inserted = await db
    .insert(bankQuestionReports)
    .values({ questionId, reporterUserId: userId, reason, status: "open" })
    .onConflictDoNothing()
    .returning({ id: bankQuestionReports.id });
  return { ok: true, created: inserted.length > 0, lessonId: question.lessonId };
}
