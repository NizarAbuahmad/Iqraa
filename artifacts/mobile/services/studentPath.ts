/**
 * «مسارك» — what a student's path says about each lesson of a unit.
 * Design: docs/superpowers/specs/2026-12-10-student-path-design.md.
 *
 * Pure and free of React Native, so the bare runner loads it
 * (services/__tests__/studentPath.test.ts). It adds no rule of its own about
 * locking: `lockState` (lessonLock.ts) decides which lessons are held back, and a
 * gate that is off or a progress read that failed (`NO_PROGRESS`) draws nothing
 * done, nothing next, nothing locked — it fails open, exactly as the lock does.
 *
 * **Only a passed quiz makes a lesson done.** A Math Corner practice score is a
 * separate marker on the node; it never changes a state and never unlocks anything
 * (the schema says «Practice never feeds mastery»). A lesson with no open quiz is
 * plain `open`: nothing has checked it, so it is never «done» and never blocks.
 */
import { lockState, type MasteryProgress } from './lessonLock.ts';

export type PathState = 'done' | 'awaiting' | 'next' | 'locked' | 'open';

export interface PracticeScore {
  lessonId: string;
  correct: number;
  total: number;
}

export interface PathNode {
  lessonId: string;
  state: PathState;
  practice: PracticeScore | null;
}

export interface PathCounts {
  done: number;
  total: number;
}

export interface PathUnit {
  id: string;
  subjectId: string;
  lessonIds: readonly string[];
}

/**
 * The lesson holding the rest of the unit back: the first quiz lesson not yet passed,
 * which is the gate's own rule. Deliberately NOT `lockState().blockedBy`: that is null
 * whenever nothing after the blocking lesson is locked, so a unit whose only unpassed
 * quiz is its last lesson would have no `next` and would be skipped by `pickUnitId`.
 */
export function blockingLessonId(lessonIds: readonly string[], progress: MasteryProgress): string | null {
  if (!progress.enabled) return null;
  const quiz = new Set(progress.quizLessonIds);
  const passed = new Set(progress.passedLessonIds);
  return lessonIds.find(id => quiz.has(id) && !passed.has(id)) ?? null;
}

export function pathNodes(
  lessonIds: readonly string[],
  progress: MasteryProgress,
  practice: readonly PracticeScore[],
): PathNode[] {
  const scores = new Map(practice.map(p => [p.lessonId, p]));
  const passed = new Set(progress.passedLessonIds);
  const awaiting = new Set(progress.awaitingLessonIds);
  const lock = lockState(lessonIds, progress);
  const blocking = blockingLessonId(lessonIds, progress);
  return lessonIds.map(lessonId => {
    let state: PathState = 'open';
    if (progress.enabled) {
      if (passed.has(lessonId)) state = 'done';
      else if (awaiting.has(lessonId)) state = 'awaiting';
      else if (lock.locked.has(lessonId)) state = 'locked';
      else if (lessonId === blocking) state = 'next';
    }
    return { lessonId, state, practice: scores.get(lessonId) ?? null };
  });
}

/** The lesson the unit is waiting on: the first `next`, or the quiz handed in and not yet released. */
export function leadNode(nodes: readonly PathNode[]): PathNode | null {
  return nodes.find(n => n.state === 'next' || n.state === 'awaiting') ?? null;
}

/**
 * «٣ من ٨ دروس»: counted over lessons that have (or had) a quiz, so a lesson
 * nothing checks is never counted as pending. 0 of 0 means "no quizzes here".
 */
export function pathCounts(lessonIds: readonly string[], progress: MasteryProgress): PathCounts {
  if (!progress.enabled) return { done: 0, total: 0 };
  const quiz = new Set(progress.quizLessonIds);
  const passed = new Set(progress.passedLessonIds);
  let done = 0;
  let total = 0;
  for (const id of lessonIds) {
    if (passed.has(id)) {
      done += 1;
      total += 1;
    } else if (quiz.has(id)) {
      total += 1;
    }
  }
  return { done, total };
}

/** The first unit holding a blocking quiz lesson, whatever its subject; else the first unit. */
export function pickUnitId(units: readonly PathUnit[], progress: MasteryProgress): string | null {
  for (const u of units) {
    if (blockingLessonId(u.lessonIds, progress)) return u.id;
  }
  return units[0]?.id ?? null;
}

const NODE_GRADES: readonly string[] = ['grade-5', 'grade-6', 'grade-7', 'grade-8', 'grade-9'];

/** Rounded nodes for Grades 5–9, the compact list for Grade 10, nothing outside Grades 5–10. */
export function pathStyle(gradeId: string): 'nodes' | 'list' | null {
  if (NODE_GRADES.includes(gradeId)) return 'nodes';
  return gradeId === 'grade-10' ? 'list' : null;
}

export function pathGradeId(gradeIds: readonly string[] | null | undefined): string | null {
  return (gradeIds ?? []).find(g => pathStyle(g) !== null) ?? null;
}

/** The card is a student's, in Grade 5–10. A parent, a teacher and Grades 1–4 never see it. */
export function showsPathCard(user: { role?: string; gradeIds?: readonly string[] } | null | undefined): boolean {
  return user?.role === 'student' && pathGradeId(user.gradeIds) !== null;
}

/**
 * Subjects in the order the switcher shows them. A student's grade picker saves no
 * subjects, so `preferred` is normally empty: mathematics leads, the rest keep the
 * catalog's order. Anything in `preferred` that is not a candidate is ignored.
 */
export function orderSubjectIds(candidates: readonly string[], preferred: readonly string[] = []): string[] {
  const rank = (id: string): number => {
    const p = preferred.indexOf(id);
    if (p >= 0) return p;
    return id === 'mathematics' ? preferred.length : preferred.length + 1;
  };
  return candidates
    .map((id, index) => ({ id, index }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.index - b.index)
    .map(x => x.id);
}

/** What the practice read may hand back, defended: a malformed row is dropped, never drawn. */
export function cleanPractice(raw: unknown): PracticeScore[] {
  if (!Array.isArray(raw)) return [];
  const out: PracticeScore[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const { lessonId, correct, total } = r as Record<string, unknown>;
    if (
      typeof lessonId === 'string' &&
      Number.isInteger(correct) &&
      Number.isInteger(total) &&
      (total as number) > 0 &&
      (correct as number) >= 0 &&
      (correct as number) <= (total as number)
    ) {
      out.push({ lessonId, correct: correct as number, total: total as number });
    }
  }
  return out;
}
