/**
 * Setting an exam's «تغذية راجعة فورية» — the one write both the exam screen's
 * switch (`POST /evaluations/:id/instant-feedback`) and a homework that links an
 * exam (`/homework`, see `homeworkFeedbackTarget`) go through, so the two cannot
 * disagree about what turning it on means.
 *
 * Turning it on for an exam already published or closed also releases its
 * results, since a mark per question is a mark (`feedbackReady`): the same
 * conditional update as `/results-release`, so a release that was already on
 * announces nothing and two racing presses cannot both announce. The
 * announcement is awaited, capped, before the caller answers (CLAUDE.md, «Work
 * after `res.json`…»). On a draft it only sets the flag; publishing releases.
 * Turning it off leaves the release alone: hiding a mark is the release
 * button's job.
 */
import { db, evaluations } from "@workspace/db";
import type { Evaluation } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { pushWithin } from "./pushWithin.ts";
import { announceResultsRelease } from "./resultsReleaseNotify.ts";

export async function applyInstantFeedback(
  evaluation: Pick<Evaluation, "id" | "status">,
  enabled: boolean,
): Promise<Evaluation | undefined> {
  const live = evaluation.status === "published" || evaluation.status === "closed";
  const [turnedOn] =
    enabled && live
      ? await db
          .update(evaluations)
          .set({ instantFeedback: true, releaseResultsToStudent: true, updatedAt: new Date() })
          .where(and(eq(evaluations.id, evaluation.id), eq(evaluations.releaseResultsToStudent, false)))
          .returning()
      : [];
  const [updated] = turnedOn
    ? [turnedOn]
    : await db
        .update(evaluations)
        .set({ instantFeedback: enabled, updatedAt: new Date() })
        .where(eq(evaluations.id, evaluation.id))
        .returning();
  if (turnedOn) await pushWithin("instant feedback released results", () => announceResultsRelease(turnedOn));
  return updated;
}
