/**
 * The answer tally on the insights route is an add-on: computing it must never
 * take down the class insights that worked before it existed. A legacy row with
 * a malformed `body` or `response` can make the loader or the tally throw, so
 * that failure is logged (the evaluation id only, no student data) and the
 * response carries an empty tally with `classBigEnough: false` instead.
 */
import { tallyClass, type ClassTally } from "./distractors.ts";
import type { DistractorSource } from "./distractorData.ts";

export type DistractorsPayload = ClassTally & { aiAvailable: boolean };

export async function safeDistractors(
  evaluationId: string,
  load: (evaluationId: string) => Promise<DistractorSource>,
  aiAvailable: () => boolean,
  logError: (fields: { err: unknown; evaluationId: string }, msg: string) => void,
): Promise<DistractorsPayload> {
  try {
    const source = await load(evaluationId);
    return {
      ...tallyClass(source.questions, source.answers, source.classPapers),
      aiAvailable: aiAvailable(),
    };
  } catch (err) {
    logError({ err, evaluationId }, "answer tally failed; insights sent without it");
    return { ...tallyClass([], [], 0), aiAvailable: false };
  }
}
