/**
 * Pure helpers for the school-review screens: labels, the stale banner, the «معتمد» badge
 * and a structured outline of a frozen copy. No react-native, so `node --test` loads it.
 * The types live in services/school.ts next to the calls; they are imported as types only.
 */
import type { PublishedItem, ReviewKind, ReviewStatus, ReviewSummary } from './school.ts';

type Lang = 'ar' | 'en';

export const SEND_NOTICE_AR = 'ستبقى نسخة لدى المدرسة';
export const SEND_NOTICE_EN = 'The school will keep a copy';

const KIND_UNKNOWN = { ar: 'عنصر', en: 'Item' };
const KIND: Record<ReviewKind, { ar: string; en: string }> = {
  evaluation: { ar: 'امتحان', en: 'Exam' },
  homework: { ar: 'واجب', en: 'Homework' },
  saved_material: { ar: 'مادة', en: 'Material' },
  class_resource: { ar: 'مورد صف', en: 'Class resource' },
  teaching_plan: { ar: 'خطة تدريس', en: 'Teaching plan' },
};
export const reviewKindLabel = (k: ReviewKind, lang: Lang): string => (KIND[k] ?? KIND_UNKNOWN)[lang];

const STATUS_UNKNOWN = { ar: 'غير معروف', en: 'Unknown' };
const STATUS: Record<ReviewStatus, { ar: string; en: string }> = {
  pending: { ar: 'بانتظار المراجعة', en: 'Waiting for review' },
  commented: { ar: 'عليها ملاحظات', en: 'Has notes' },
  approved: { ar: 'معتمد', en: 'Approved' },
};
export const reviewStatusLabel = (s: ReviewStatus, lang: Lang): string => (STATUS[s] ?? STATUS_UNKNOWN)[lang];

/** The follow-up list says «exam / material / resource»; a review takes the source table's kind. */
export function reviewKindOfPublished(kind: PublishedItem['kind']): ReviewKind {
  // An unknown kind (a newer server) falls back to the most general one rather than undefined.
  return ({ exam: 'evaluation', homework: 'homework', material: 'saved_material', resource: 'class_resource' } as Record<string, ReviewKind>)[kind] ?? 'saved_material';
}

/** The banner on a review whose original changed after the copy (spec §3.5). Null when it is current or cannot be told. */
export function staleLine(d: { stale: boolean | null; status: ReviewStatus }, lang: Lang): string | null {
  if (!d.stale) return null;
  if (d.status === 'approved') return lang === 'ar' ? 'اعتُمدت نسخة سابقة' : 'An earlier version was approved';
  return lang === 'ar' ? 'عدّل المعلم هذه المادة بعد هذه النسخة' : 'The teacher edited this after this copy';
}

/**
 * The badge on a teacher's own list row (spec §4): «approved» when the newest approved review of
 * that item is current, «previous» when the item has changed since that copy. Pending or
 * commented reviews never show a badge.
 */
export function badgeFor(reviews: ReviewSummary[], kind: ReviewKind, sourceId: string, itemUpdatedAt?: string | null): 'approved' | 'previous' | null {
  const approved = reviews
    .filter(r => r.sourceKind === kind && r.sourceId === sourceId && r.status === 'approved')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!approved) return null;
  if (itemUpdatedAt && Date.parse(itemUpdatedAt) > Date.parse(approved.sourceUpdatedAt)) return 'previous';
  return 'approved';
}

const SKIP_KEYS = new Set(['id', 'kind', 'lessonId', 'orderIndex', 'url', 'thumbnailUrl']);

/** A frozen copy as indented lines of text: values only, no keys, so it reads in any language. */
export function outlineOf(value: unknown, max = 400): { depth: number; text: string }[] {
  const out: { depth: number; text: string }[] = [];
  const walk = (v: unknown, depth: number): void => {
    if (out.length >= max) return;
    if (typeof v === 'string') {
      if (v.trim()) out.push({ depth, text: v.trim() });
    } else if (typeof v === 'number') {
      out.push({ depth, text: String(v) });
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + (typeof x === 'object' && x !== null ? 0 : 1));
    } else if (typeof v === 'object' && v !== null) {
      for (const [k, x] of Object.entries(v)) if (!SKIP_KEYS.has(k)) walk(x, depth + (typeof x === 'string' || typeof x === 'number' ? 0 : 1));
    }
  };
  walk(value, 0);
  return out.slice(0, max);
}
