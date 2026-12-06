/**
 * The rows the answer tally is built from, for one evaluation.
 *
 * Shared by the class insights route (the free tally) and the diagnose route,
 * so the two can never disagree about which papers count. "Finished" is the
 * insights route's own rule: a result row that is not provisional and has an
 * objective breakdown (`finishedAttempts`).
 *
 * Questions are read as they are now (stem and options of the live question),
 * not from an attempt's frozen snapshot. An answer under an option id the
 * teacher has since removed lands in `other` in the tally, which is honest: the
 * count of «other» says "this changed after students sat it".
 */
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db, attemptResults, attempts, attemptAnswers, evaluationQuestions } from "@workspace/db";
import { finishedAttempts } from "./classInsights.ts";
import type { TallyAnswer, TallyQuestion } from "./distractors.ts";

export interface DistractorSource {
  questions: TallyQuestion[];
  answers: TallyAnswer[];
  classPapers: number;
}

export async function loadDistractorSource(evaluationId: string): Promise<DistractorSource> {
  const questionRows = await db
    .select()
    .from(evaluationQuestions)
    .where(and(eq(evaluationQuestions.evaluationId, evaluationId), isNull(evaluationQuestions.deletedAt)))
    .orderBy(asc(evaluationQuestions.orderIndex));

  const resultRows = await db
    .select({
      attemptId: attemptResults.attemptId,
      objectiveScores: attemptResults.objectiveScores,
      isProvisional: attemptResults.isProvisional,
    })
    .from(attemptResults)
    .innerJoin(attempts, eq(attempts.id, attemptResults.attemptId))
    .where(eq(attempts.evaluationId, evaluationId));

  const finished = finishedAttempts(
    resultRows
      .filter(r => ((r.objectiveScores as unknown[]) ?? []).length > 0)
      .map(r => ({ attemptId: r.attemptId, isProvisional: r.isProvisional === true })),
  );
  const attemptIds = finished.map(r => r.attemptId);

  const answerRows =
    attemptIds.length === 0
      ? []
      : await db
          .select({ questionId: attemptAnswers.questionId, response: attemptAnswers.response })
          .from(attemptAnswers)
          .where(inArray(attemptAnswers.attemptId, attemptIds));

  return {
    questions: questionRows.map(q => ({
      id: q.id,
      objectiveId: q.objectiveId,
      type: q.type,
      body: q.body,
      expectedAnswer: q.expectedAnswer,
    })),
    answers: answerRows.map(a => ({ questionId: a.questionId, response: a.response })),
    classPapers: attemptIds.length,
  };
}
