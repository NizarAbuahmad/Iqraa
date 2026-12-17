/**
 * How the manager's screens word a teacher's activity and what waits for them
 * (spec 2026-12-04-school-manager-design.md §3). Counts only: never a rank, never
 * red or green — an idle teacher reads «لا نشاط في هذه الفترة», in grey. Pure — no
 * react-native — so `node --test` loads it.
 */
import { arCountPhrase } from './arCount.ts';

export const SCHOOL_PERIODS = ['week', 'month', 'semester'] as const;
export type SchoolPeriod = (typeof SCHOOL_PERIODS)[number];

export interface ActivityCounts {
  examsPublished: number;
  homeworkPosted: number;
  materialsShared: number;
  classResources: number;
  teachingPlans: number;
  minutes: number;
}

/** What waits for a manager (GET /school/me `waiting`). */
export interface SchoolWaiting {
  joinRequests: number;
  pendingReviews: number;
}

export function periodLabel(p: SchoolPeriod, lang: 'ar' | 'en'): string {
  const ar = { week: 'هذا الأسبوع', month: 'هذا الشهر', semester: 'هذا الفصل' } as const;
  const en = { week: 'This week', month: 'This month', semester: 'This semester' } as const;
  return (lang === 'ar' ? ar : en)[p];
}

export function isIdle(c: ActivityCounts): boolean {
  return Object.values(c).every(n => !n);
}

/** «واحد/واحدة» for one, then the four-case agreement (arCountPhrase). */
const ar = (n: number, one: string, sing: string, dual: string, plural: string) => (n === 1 ? one : arCountPhrase(n, sing, dual, plural));

export function activityLine(c: ActivityCounts, lang: 'ar' | 'en'): string {
  const materials = c.materialsShared + c.classResources;
  const parts =
    lang === 'ar'
      ? [
          c.examsPublished && ar(c.examsPublished, 'امتحان واحد', 'امتحانًا', 'امتحانان', 'امتحانات'),
          c.homeworkPosted && ar(c.homeworkPosted, 'واجب واحد', 'واجبًا', 'واجبان', 'واجبات'),
          materials && ar(materials, 'مادة واحدة', 'مادة', 'مادتان', 'مواد'),
          c.teachingPlans && ar(c.teachingPlans, 'خطة واحدة', 'خطة', 'خطتان', 'خطط'),
          c.minutes && ar(c.minutes, 'دقيقة واحدة', 'دقيقة', 'دقيقتان', 'دقائق'),
        ]
      : [
          c.examsPublished && `${c.examsPublished} ${c.examsPublished === 1 ? 'exam' : 'exams'}`,
          c.homeworkPosted && `${c.homeworkPosted} homework`,
          materials && `${materials} ${materials === 1 ? 'material' : 'materials'}`,
          c.teachingPlans && `${c.teachingPlans} ${c.teachingPlans === 1 ? 'plan' : 'plans'}`,
          c.minutes && `${c.minutes} min`,
        ];
  const said = parts.filter((p): p is string => typeof p === 'string' && p !== '');
  if (said.length === 0) return lang === 'ar' ? 'لا نشاط في هذه الفترة' : 'No activity in this period';
  return said.join(' · ');
}

/** Today's «مدرستي» line, or null when nothing waits (the card then hides). */
export function schoolWaitingLine(w: SchoolWaiting | null | undefined, lang: 'ar' | 'en'): string | null {
  const reviews = w?.pendingReviews ?? 0;
  const requests = w?.joinRequests ?? 0;
  if (reviews <= 0 && requests <= 0) return null;
  const parts = lang === 'ar'
    ? [reviews > 0 ? `${reviews} بانتظار المراجعة` : '', requests > 0 ? arCountPhrase(requests, 'طلب انضمام', 'طلبا انضمام', 'طلبات انضمام') : '']
    : [reviews > 0 ? `${reviews} to review` : '', requests > 0 ? `${requests} ${requests === 1 ? 'request' : 'requests'} to join` : ''];
  return `${lang === 'ar' ? 'مدرستي' : 'My school'}: ${parts.filter(Boolean).join(' · ')}`;
}

/** The sidebar badge: what waits on the manager, join requests and reviews together. */
export function schoolWaitingTotal(w: SchoolWaiting | null | undefined): number {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  return n(w?.joinRequests) + n(w?.pendingReviews);
}
