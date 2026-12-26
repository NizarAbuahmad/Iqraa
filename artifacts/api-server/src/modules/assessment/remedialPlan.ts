/**
 * The remedial plan for one exam: which objectives were weak, and who was under the line on each.
 *
 * "Weak" is the results screen's own flag — the class's marks-weighted percent on the objective is under 60 — so the plan
 * and the gaps panel never disagree. "Under the line" is one student's own percent on that objective in THIS exam under
 * `STUDENT_GAP_PERCENT`, the same threshold `aggregateClass` counts `studentsBelowGap` with. Only finished papers count,
 * as in `/evaluations/:id/insights`: a provisional result is scored over only what the machine could mark.
 *
 * Pure: the route fetches plain rows. The reteach text is NOT here — the app already holds the recommendations and the
 * wrong-answer tally, and joins them itself (one rule, one place).
 */
import { aggregateClass, finishedAttempts, STUDENT_GAP_PERCENT } from "./classInsights.ts";
import type { ObjectiveScore } from "./scoring.ts";

/** The same cap as the results screen's gaps panel. */
export const MAX_PLAN_OBJECTIVES = 4;

export interface PlanPaper {
  studentId: string;
  displayName: string;
  isProvisional: boolean;
  /**
   * The roster row is archived. The paper still counts in the class numbers (so the percent keeps agreeing with the gaps
   * panel, which does not filter by roster state), but the student is never NAMED on the plan.
   */
  archived: boolean;
  objectiveScores: ObjectiveScore[];
}

export interface PlanObjectiveInfo {
  title: string;
  titleAr: string;
  lessonId: string | null;
  lessonTitleAr: string;
}

export interface PlanStudent {
  studentId: string;
  displayName: string;
  percent: number;
}

export interface PlanObjective {
  objectiveId: string;
  title: string;
  titleAr: string;
  lessonId: string | null;
  lessonTitleAr: string;
  classPercent: number;
  studentsBelowGap: number;
  studentCount: number;
  students: PlanStudent[];
}

export interface RemedialPlan {
  /** Finished, marked papers the plan describes. */
  paperCount: number;
  /** Marked papers left out because they are still provisional. */
  leftOut: number;
  objectives: PlanObjective[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildRemedialPlan(
  papers: readonly PlanPaper[],
  describe: (objectiveId: string) => PlanObjectiveInfo | undefined,
): RemedialPlan {
  const marked = papers.filter(p => p.objectiveScores.length > 0);
  const finished = finishedAttempts(marked);
  const leftOut = marked.length - finished.length;
  const insights = aggregateClass(finished);

  const objectives: PlanObjective[] = insights.objectiveScores
    .filter(o => o.percent < STUDENT_GAP_PERCENT)
    // `objectiveScores` is already weakest-by-marks-lost first; the id breaks exact ties so the order never flickers.
    .sort((a, b) => b.marksLost - a.marksLost || a.objectiveId.localeCompare(b.objectiveId))
    .slice(0, MAX_PLAN_OBJECTIVES)
    .map(o => {
      const info = describe(o.objectiveId);
      const students: PlanStudent[] = [];
      // `studentsBelowGap` (from `aggregateClass`) counts every finished paper, archived students included, so «n of N» may
      // exceed the names listed by exactly the archived students under the line.
      for (const p of finished) {
        if (p.archived) continue;
        const mine = p.objectiveScores.find(s => s.objectiveId === o.objectiveId);
        if (mine && mine.percent < STUDENT_GAP_PERCENT) {
          students.push({ studentId: p.studentId, displayName: p.displayName, percent: round2(mine.percent) });
        }
      }
      students.sort((a, b) => a.percent - b.percent || a.displayName.localeCompare(b.displayName, "ar"));
      return {
        objectiveId: o.objectiveId,
        title: info?.title ?? "",
        titleAr: info?.titleAr ?? "",
        lessonId: info?.lessonId ?? null,
        lessonTitleAr: info?.lessonTitleAr ?? "",
        classPercent: o.percent,
        studentsBelowGap: o.studentsBelowGap,
        studentCount: o.studentCount,
        students,
      };
    });

  return { paperCount: finished.length, leftOut, objectives };
}
