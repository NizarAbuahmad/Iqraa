/**
 * The first-run checklist on Create (docs/superpowers/specs/2026-12-10-first-run-checklist-design.md):
 * «الطريق إلى أول نتيجة», four short steps that end in the class-result card.
 *
 * Pure, so it runs under the bare node test runner. Nothing here is stored per
 * step: each is derived from what Create already loads (the account's teaching
 * assignments, saved materials, classes, and whether a quiz has been sent), so
 * the card can never disagree with the app. The only thing kept on the device is
 * that the teacher closed it (`firstRunClosedKey`).
 */
import { summarizeClass, type ClassResultSummary } from './classResult.ts';
import type { SupportGroup } from './supportGroups.ts';

export const FIRST_RUN_STEP_IDS = ['assignments', 'material', 'class', 'quiz'] as const;
export type FirstRunStepId = (typeof FIRST_RUN_STEP_IDS)[number];

export interface FirstRunInputs {
  /**
   * The teacher has chosen what they teach: `!needsTeacherSetup(user)`. The sign-in gate
   * makes this mandatory for a teacher, so on Create it is almost always done: the card
   * starts at «١ من ٤», as the mockup does.
   */
  hasAssignments: boolean;
  /** At least one saved material on this device. */
  hasMaterial: boolean;
  /** At least one class. */
  hasClass: boolean;
  /** A quiz that has left draft: students have been given it. */
  hasPublishedQuiz: boolean;
}

export interface FirstRunStep {
  id: FirstRunStepId;
  done: boolean;
}

export interface FirstRunProgress {
  steps: FirstRunStep[];
  doneCount: number;
  /** The first step not done: what the card's one main button does. `null` when all are. */
  next: FirstRunStepId | null;
  allDone: boolean;
}

/**
 * Steps are not forced in order — a teacher may have a class before a material —
 * so `next` is simply the first one still open.
 */
export function firstRunSteps(input: FirstRunInputs): FirstRunProgress {
  const done: Record<FirstRunStepId, boolean> = {
    assignments: input.hasAssignments,
    material: input.hasMaterial,
    class: input.hasClass,
    quiz: input.hasPublishedQuiz,
  };
  const steps = FIRST_RUN_STEP_IDS.map(id => ({ id, done: done[id] }));
  const doneCount = steps.filter(s => s.done).length;
  const next = steps.find(s => !s.done)?.id ?? null;
  return { steps, doneCount, next, allDone: next === null };
}

/**
 * `closed` is `null` until the device flag has been read: a card the teacher
 * closed must never flash back for a frame, so "not read" hides it too.
 */
export function shouldShowFirstRun(opts: {
  isTeacher: boolean;
  /** A class already has a marked paper: the result card owns the slot. */
  resultShown: boolean;
  closed: boolean | null;
  /** The first-run tour is on screen, and its rings must not land beside this card. */
  tourActive: boolean;
}): boolean {
  return opts.isTeacher && !opts.resultShown && opts.closed === false && !opts.tourActive;
}

/** A quiz counts once students have been given it: published, or already closed. */
export function hasPublishedQuiz(evaluations: readonly { status: string }[]): boolean {
  return evaluations.some(e => e.status === 'published' || e.status === 'closed');
}

/** Per account, so a second teacher on the same phone still sees the card. */
export function firstRunClosedKey(userId: string): string {
  return `@iqra_first_run_closed_v1:${userId}`;
}

/**
 * The map the «جرّب بصف تجريبي» preview draws: made-up, built through the real
 * `summarizeClass` so it has exactly the shape the real card is given and cannot
 * drift from it. 32 students: 17 mastered, 8 on the way, 7 need support.
 *
 * `worksheet` is null on purpose: in the preview «ورقة علاجية» opens nothing.
 */
export function demoClassSummary(): ClassResultSummary {
  const percents = [
    ...Array.from({ length: 7 }, (_, i) => 30 + i * 4), // 30..54: under 60
    ...Array.from({ length: 8 }, (_, i) => 62 + i * 2), // 62..76: on the way
    ...Array.from({ length: 17 }, (_, i) => 82 + (i % 9)), // 82..90: mastered
  ];
  const students = percents.map((percent, i) => ({
    studentId: `demo-${i}`,
    displayName: `demo-${i}`,
    attemptCount: 1,
    percent,
    objectiveScores: [],
  }));
  const group: SupportGroup = {
    objectiveId: 'demo-objective',
    titleAr: 'تحليل كثيرات الحدود إلى عواملها',
    lessonId: 'demo-lesson',
    lessonTitleAr: 'تحليل كثيرات الحدود',
    classPercent: 62,
    members: students.slice(0, 7).map(s => ({ studentId: s.studentId, displayName: s.displayName, percent: s.percent })),
    latestCheck: null,
  };
  const summary = summarizeClass({ evaluationCount: 2, students }, [group], students.length);
  // Built from fixed, non-empty input, so it is never null.
  if (!summary || !summary.top) throw new Error('demo class summary is empty');
  return { ...summary, top: { ...summary.top, worksheet: null } };
}
