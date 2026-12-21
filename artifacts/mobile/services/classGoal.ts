/**
 * «هدف الصف» on the device: the target list, the normalisers for the two API bodies, and the one display state
 * the teacher's card and the student's line share (docs/superpowers/specs/2026-12-13-class-goal-design.md).
 * Pure — no react-native, no expo — so `node --test` loads it. The fetchers are `classGoalApi.ts`.
 *
 * Bodies from an older server, or a broken one, normalise to "no goal" and an empty list: a screen that cannot
 * read the goal draws nothing, never an error over the homework list.
 */
export const GOAL_TARGETS: readonly number[] = [50, 60, 70, 80, 90, 100];
export const DEFAULT_GOAL = 80;

export function goalIndex(target: number | null): number {
  return target === null ? -1 : GOAL_TARGETS.indexOf(target);
}

export interface GoalWeek {
  weekStart: string;
  done: number;
  possible: number;
  percent: number | null;
  reached: boolean;
}

export interface TeacherGoal {
  target: number | null;
  thisWeek: GoalWeek | null;
  lastWeek: GoalWeek | null;
}

const NO_GOAL: TeacherGoal = { target: null, thisWeek: null, lastWeek: null };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function week(raw: unknown): GoalWeek | null {
  if (!isObj(raw)) return null;
  const { weekStart, done, possible, percent, reached } = raw;
  if (typeof weekStart !== 'string' || typeof done !== 'number' || typeof possible !== 'number') return null;
  if (percent !== null && typeof percent !== 'number') return null;
  if (typeof reached !== 'boolean') return null;
  return { weekStart, done, possible, percent, reached };
}

export function normalizeTeacherGoal(raw: unknown): TeacherGoal {
  if (!isObj(raw)) return NO_GOAL;
  const target = typeof raw.target === 'number' && GOAL_TARGETS.includes(raw.target) ? raw.target : null;
  if (target === null) return NO_GOAL;
  return { target, thisWeek: week(raw.thisWeek), lastWeek: week(raw.lastWeek) };
}

export interface StudentGoal {
  classGroupId: string;
  name: string;
  nameAr: string;
  target: number;
  percent: number | null;
  reached: boolean;
  lastPercent: number | null;
}

export function normalizeStudentGoals(raw: unknown): StudentGoal[] {
  if (!isObj(raw) || !Array.isArray(raw.goals)) return [];
  const out: StudentGoal[] = [];
  for (const g of raw.goals) {
    if (!isObj(g)) continue;
    const { classGroupId, name, nameAr, target, thisWeek, lastWeek } = g;
    if (typeof classGroupId !== 'string' || typeof name !== 'string' || typeof nameAr !== 'string') continue;
    if (typeof target !== 'number' || !GOAL_TARGETS.includes(target)) continue;
    if (!isObj(thisWeek) || typeof thisWeek.reached !== 'boolean') continue;
    const percent = typeof thisWeek.percent === 'number' ? thisWeek.percent : null;
    const lastPercent = isObj(lastWeek) && typeof lastWeek.percent === 'number' ? lastWeek.percent : null;
    out.push({ classGroupId, name, nameAr, target, percent, reached: thisWeek.reached, lastPercent });
  }
  return out;
}

export type GoalState = 'none' | 'noHomework' | 'progress' | 'reached';

export function goalState(target: number | null, w: { percent: number | null; reached: boolean } | null): GoalState {
  if (target === null) return 'none';
  if (!w || w.percent === null) return 'noHomework';
  return w.reached ? 'reached' : 'progress';
}
