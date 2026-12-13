/**
 * «هدف الصف»: a class's standing weekly goal for homework handed in on time
 * (docs/superpowers/specs/2026-12-13-class-goal-design.md).
 *
 * Pure on purpose — no database, no clock — so `node --test` can pin the week
 * arithmetic and the reached test. The query is `lib/classGoalCounts.ts`.
 *
 * A week is Sunday 00:00 to Saturday 23:59:59.999 in Asia/Amman (a fixed UTC+3,
 * like `rules.ts`), named by its Sunday as `YYYY-MM-DD`. A homework is due in a
 * week when its `due_at` falls inside `weekBounds` — a due moment is always
 * 23:59:59.999 Amman, so a Saturday homework is the last millisecond of its week.
 */
import { addDays } from "./rules.ts";

const AMMAN_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const CLASS_GOAL_TARGETS = [50, 60, 70, 80, 90, 100] as const;
export type ClassGoalTarget = (typeof CLASS_GOAL_TARGETS)[number];

/** Below this many trackable students a student sees no bar: with so few, one child's tick is visible. */
export const CLASS_GOAL_MIN_STUDENTS = 5;

/** The Sunday (`YYYY-MM-DD`) of the Amman calendar week `now` falls in. */
export function weekStartOf(now: Date): string {
  const amman = new Date(now.getTime() + AMMAN_OFFSET_MS);
  const sunday = new Date(Date.UTC(amman.getUTCFullYear(), amman.getUTCMonth(), amman.getUTCDate() - amman.getUTCDay()));
  return sunday.toISOString().slice(0, 10);
}

/** The instants a week covers, both inclusive: Sunday 00:00 Amman to Saturday 23:59:59.999 Amman. */
export function weekBounds(weekStart: string): { from: Date; to: Date } {
  const from = new Date(Date.parse(`${weekStart}T00:00:00.000Z`) - AMMAN_OFFSET_MS);
  return { from, to: new Date(from.getTime() + 7 * DAY_MS - 1) };
}

export function previousWeek(weekStart: string): string {
  return addDays(weekStart, -7);
}

export interface WeekCounts {
  weekStart: string;
  /** Ticks made on time (`done_at <= due_at`) by counted students on that week's homework. */
  done: number;
  /** Homework due in the week × counted students. */
  possible: number;
}

export interface WeekTally extends WeekCounts {
  /** `floor(done × 100 / possible)`, or null when nothing was possible. For display only. */
  percent: number | null;
  reached: boolean;
}

/** `reached` is the exact integer test, never the rounded percent: 79.9% must not read as «٨٠٪». */
export function tally(counts: WeekCounts, target: number | null): WeekTally {
  const { done, possible } = counts;
  return {
    ...counts,
    percent: possible > 0 ? Math.floor((done * 100) / possible) : null,
    reached: target !== null && possible > 0 && done * 100 >= target * possible,
  };
}

export type ParsedGoalBody = { ok: true; percent: ClassGoalTarget | null } | { ok: false; error: string };

export function parseGoalBody(body: unknown): ParsedGoalBody {
  const v = (body as { percent?: unknown } | null | undefined)?.percent;
  if (v === null) return { ok: true, percent: null };
  if (typeof v === "number" && (CLASS_GOAL_TARGETS as readonly number[]).includes(v)) {
    return { ok: true, percent: v as ClassGoalTarget };
  }
  return { ok: false, error: "percent must be 50, 60, 70, 80, 90, 100 or null" };
}

export interface TeacherGoalView {
  target: number | null;
  thisWeek: WeekTally;
  lastWeek: WeekTally;
}

export function teacherView(target: number | null, thisWeek: WeekCounts, lastWeek: WeekCounts): TeacherGoalView {
  return { target, thisWeek: tally(thisWeek, target), lastWeek: tally(lastWeek, target) };
}

export interface StudentGoalView {
  target: number;
  thisWeek: { weekStart: string; percent: number | null; reached: boolean };
  lastWeek: { weekStart: string; percent: number | null };
}

/** What a student may see: percentages only — no `done`, no `possible`, no ids. `null` below the floor. */
export function studentView(
  target: number,
  thisWeek: WeekCounts,
  lastWeek: WeekCounts,
  trackable: number,
): StudentGoalView | null {
  if (trackable < CLASS_GOAL_MIN_STUDENTS) return null;
  const a = tally(thisWeek, target);
  const b = tally(lastWeek, target);
  return {
    target,
    thisWeek: { weekStart: a.weekStart, percent: a.percent, reached: a.reached },
    lastWeek: { weekStart: b.weekStart, percent: b.percent },
  };
}
