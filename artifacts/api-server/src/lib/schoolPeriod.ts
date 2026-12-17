/**
 * The follow-up periods a manager picks (spec 2026-12-04-school-manager-design.md §3.2):
 * this week, this month, this semester — each from its first Amman day until now.
 * A week starts on Sunday, the Jordanian school week; a semester follows `semesterOf`
 * in @workspace/student-report (September–January, February–August). Pure.
 */
import { addDays, ammanDay, ammanDayStart } from "./dailyActivity.ts";

export const PERIODS = ["week", "month", "semester"] as const;
export type Period = (typeof PERIODS)[number];

export interface PeriodWindow {
  period: Period;
  /** First Amman day of the period (YYYY-MM-DD), for `usage_minutes.day`. */
  fromDay: string;
  /** The instant that day starts, for timestamps. */
  from: Date;
}

export function parsePeriod(raw: unknown): Period | null {
  if (raw === undefined) return "week";
  return typeof raw === "string" && (PERIODS as readonly string[]).includes(raw) ? (raw as Period) : null;
}

export function periodStartDay(period: Period, now: Date): string {
  const today = ammanDay(now);
  if (period === "week") return addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
  if (period === "month") return `${today.slice(0, 8)}01`;
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (month >= 9) return `${year}-09-01`;
  if (month === 1) return `${year - 1}-09-01`;
  return `${year}-02-01`;
}

export function periodWindow(period: Period, now: Date = new Date()): PeriodWindow {
  const fromDay = periodStartDay(period, now);
  return { period, fromDay, from: ammanDayStart(fromDay) };
}
