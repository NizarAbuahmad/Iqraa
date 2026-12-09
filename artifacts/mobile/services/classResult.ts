/**
 * «ماذا فهم الصف؟» on Create — pure, so it runs under the bare node test runner.
 *
 * It only reshapes two answers the class screen already uses: `getClassMastery`
 * (each marked student's overall percent) and `getSupportGroups` (who is under
 * the line on which objective). Nothing here asks a server for anything new.
 *
 * Three lines, each pinned to a rule that already exists, so the card and the
 * class screen cannot disagree about who is "under":
 * - below 60 needs support — `STUDENT_GAP_PERCENT` (api-server classInsights.ts),
 *   the line «مجموعات الدعم» draws;
 * - 80 and up is mastered — `MASTERY_PASS_PERCENT` (api-server lessonProgress.ts),
 *   the line that unlocks a student's next lesson;
 * - in between is on the way.
 * A roster student with no marked paper is not weak, so they are an empty square
 * of their own, never counted in a level.
 */
import { arCountPhrase } from './arCount.ts';
import { groupWorksheetAction, type SupportGroup } from './supportGroups.ts';
import type { ClassMastery } from './roster.ts';

export const GAP_PERCENT = 60;
export const PASS_PERCENT = 80;

export type ResultLevel = 'support' | 'onTrack' | 'mastered';
export type SquareKind = ResultLevel | 'unmarked';

export function levelOf(percent: number): ResultLevel {
  if (percent < GAP_PERCENT) return 'support';
  if (percent < PASS_PERCENT) return 'onTrack';
  return 'mastered';
}

export type ResultCounts = Record<SquareKind, number>;

export interface ClassResultSummary {
  /** One per student, weakest first, with the unmarked at the end. */
  squares: SquareKind[];
  counts: ResultCounts;
  /** How many evaluations this rests on: one check and six are different claims. */
  evaluationCount: number;
  /** The support group with the most students under the line, or null. */
  top: null | {
    objectiveId: string;
    titleAr: string;
    memberCount: number;
    worksheet: ReturnType<typeof groupWorksheetAction>;
  };
}

const ORDER: Record<SquareKind, number> = { support: 0, onTrack: 1, mastered: 2, unmarked: 3 };

/**
 * `null` when nothing is marked yet: the card then stays away rather than draw
 * a map of dashes. `rosterCount` is the class's own `studentCount`.
 */
export function summarizeClass(
  mastery: Pick<ClassMastery, 'evaluationCount' | 'students'>,
  groups: readonly SupportGroup[],
  rosterCount: number,
): ClassResultSummary | null {
  if (mastery.evaluationCount <= 0 || mastery.students.length === 0) return null;

  const counts: ResultCounts = { support: 0, onTrack: 0, mastered: 0, unmarked: 0 };
  const squares: SquareKind[] = [];
  for (const s of mastery.students) {
    const level = levelOf(s.percent);
    counts[level] += 1;
    squares.push(level);
  }
  counts.unmarked = Math.max(0, rosterCount - mastery.students.length);
  for (let i = 0; i < counts.unmarked; i++) squares.push('unmarked');
  squares.sort((a, b) => ORDER[a] - ORDER[b]);

  const first = groups[0];
  return {
    squares,
    counts,
    evaluationCount: mastery.evaluationCount,
    top: first
      ? {
          objectiveId: first.objectiveId,
          titleAr: first.titleAr,
          memberCount: first.members.length,
          worksheet: groupWorksheetAction(first),
        }
      : null,
  };
}

function supportAr(n: number): string {
  if (n === 1) return 'طالب واحد يحتاج دعمًا';
  if (n === 2) return 'طالبان يحتاجان دعمًا';
  return `${n} ${n >= 11 ? 'طالبًا' : 'طلبة'} يحتاجون دعمًا`;
}

/** «7 يحتاجون دعمًا · 8 في الطريق · 17 متقن», leaving out an empty level. */
export function classResultCounts(counts: ResultCounts, lang: 'ar' | 'en'): string {
  const parts: string[] = [];
  if (lang === 'ar') {
    if (counts.support) parts.push(supportAr(counts.support));
    if (counts.onTrack) parts.push(`${counts.onTrack} في الطريق`);
    if (counts.mastered) parts.push(`${counts.mastered} متقن`);
  } else {
    if (counts.support) parts.push(`${counts.support} need support`);
    if (counts.onTrack) parts.push(`${counts.onTrack} on the way`);
    if (counts.mastered) parts.push(`${counts.mastered} mastered`);
  }
  return parts.join(' · ');
}

/** The roster students with no marked paper, on a line of their own (never counted as weak). */
export function classResultUnmarked(n: number, lang: 'ar' | 'en'): string {
  if (n <= 0) return '';
  if (lang === 'en') return `${n} ${n === 1 ? 'student has' : 'students have'} no marked paper yet`;
  if (n === 1) return 'طالب واحد لم تُصحَّح ورقته بعد';
  if (n === 2) return 'طالبان لم تُصحَّح ورقتاهما بعد';
  return `${arCountPhrase(n, 'طالب واحد', 'طالبان', 'طلبة')} لم تُصحَّح أوراقهم بعد`;
}

/** «بناءً على اختبارين مصحَّحين»: how much evidence the picture rests on. */
export function classResultBasis(n: number, lang: 'ar' | 'en'): string {
  if (lang === 'en') return `Based on ${n} marked ${n === 1 ? 'test' : 'tests'}`;
  if (n === 1) return 'بناءً على اختبار واحد مصحَّح';
  if (n === 2) return 'بناءً على اختبارين مصحَّحين';
  return `بناءً على ${n} ${n >= 11 ? 'اختبارًا' : 'اختبارات'} مصحَّحة`;
}
