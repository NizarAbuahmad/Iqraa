/**
 * Before and after, for a re-check («اختبار قصير للتحقق») and the exam it follows.
 *
 * Only students who sat BOTH papers are compared, and only on papers the teacher
 * has finished marking: comparing the whole class's first paper with the few who
 * sat the re-check would show a rise that is only who turned up. Each objective is
 * marks-weighted over those students, the same rule `aggregateClass` applies one
 * level up, and counted only for students who had that objective on both papers.
 *
 * It is indicative, not a controlled test: the questions differ. The route says so,
 * and below `RETEST_MIN_PAIRED` students it shows no figure at all rather than noise.
 */
import { STUDENT_GAP_PERCENT } from "./classInsights.ts";
import type { ObjectiveScore } from "./scoring.ts";

/** Fewer paired students than this and a class before/after is noise (judgment, not measured). */
export const RETEST_MIN_PAIRED = 5;

export interface SatPaper {
  /** The roster row; a paper with none cannot be matched to the other sitting. */
  studentId: string | null;
  objectiveScores: readonly ObjectiveScore[];
  isProvisional: boolean;
}

export interface RetestObjectiveChange {
  objectiveId: string;
  /** Marks-weighted percent over the paired students, 0–100, two decimals. */
  before: number;
  after: number;
  delta: number;
  /** Paired students under the gap line on this objective, then and now. */
  belowBefore: number;
  belowAfter: number;
  /** Paired students who had this objective on both papers. */
  students: number;
}

export interface RetestComparison {
  /** Students with a finished sitting on both papers. */
  paired: number;
  /** True when `paired` is under the minimum: no per-objective figures are returned. */
  tooFew: boolean;
  objectives: RetestObjectiveChange[];
  /** Paired students still under the gap line on at least one re-checked objective. */
  stillBelow: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A student's finished paper by roster row; one per student (the schema allows one sitting each). */
function byStudent(papers: readonly SatPaper[]): Map<string, readonly ObjectiveScore[]> {
  const map = new Map<string, readonly ObjectiveScore[]>();
  for (const p of papers) {
    if (p.studentId === null || p.isProvisional || p.objectiveScores.length === 0) continue;
    map.set(p.studentId, p.objectiveScores);
  }
  return map;
}

const find = (scores: readonly ObjectiveScore[], id: string) => scores.find(s => s.objectiveId === id);

export function compareRetest(
  source: readonly SatPaper[],
  retest: readonly SatPaper[],
  objectiveIds: readonly string[],
): RetestComparison {
  const before = byStudent(source);
  const after = byStudent(retest);
  const pairedIds = [...after.keys()].filter(id => before.has(id));

  if (pairedIds.length < RETEST_MIN_PAIRED) {
    return { paired: pairedIds.length, tooFew: true, objectives: [], stillBelow: 0 };
  }

  const objectives: RetestObjectiveChange[] = [];
  const below = new Set<string>();

  for (const objectiveId of objectiveIds) {
    let earnedBefore = 0;
    let totalBefore = 0;
    let earnedAfter = 0;
    let totalAfter = 0;
    let belowBefore = 0;
    let belowAfter = 0;
    let students = 0;

    for (const id of pairedIds) {
      const b = find(before.get(id)!, objectiveId);
      const a = find(after.get(id)!, objectiveId);
      if (!b || !a) continue;
      students += 1;
      earnedBefore += b.earned;
      totalBefore += b.total;
      earnedAfter += a.earned;
      totalAfter += a.total;
      if (b.percent < STUDENT_GAP_PERCENT) belowBefore += 1;
      if (a.percent < STUDENT_GAP_PERCENT) {
        belowAfter += 1;
        below.add(id);
      }
    }
    // An objective only one paper tested has nothing to compare.
    if (students === 0 || totalBefore <= 0 || totalAfter <= 0) continue;

    const pctBefore = round2((earnedBefore / totalBefore) * 100);
    const pctAfter = round2((earnedAfter / totalAfter) * 100);
    objectives.push({
      objectiveId,
      before: pctBefore,
      after: pctAfter,
      delta: round2(pctAfter - pctBefore),
      belowBefore,
      belowAfter,
      students,
    });
  }

  return { paired: pairedIds.length, tooFew: false, objectives, stillBelow: below.size };
}
