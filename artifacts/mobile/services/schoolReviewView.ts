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

const yesNo = (b: boolean, lang: Lang): string => (b ? (lang === 'ar' ? 'نعم' : 'Yes') : (lang === 'ar' ? 'لا' : 'No'));
const BOOL_KEYS: Record<string, { ar: string; en: string }> = { requiresSubmission: { ar: 'يتطلب تسليمًا', en: 'Requires submission' } };
const boolKeyLabel = (k: string, lang: Lang): string => BOOL_KEYS[k]?.[lang] ?? k;

const SKIP_KEYS = new Set(['id', 'kind', 'lessonId', 'orderIndex', 'url', 'thumbnailUrl']);

/** A lesson-plan value ({ value, how, source: 'book' | 'list', page? }) reduced to its name and sentence; anything else is returned as it is. */
function planValueLines(v: unknown): unknown {
  if (typeof v !== 'object' || v === null) return v;
  const o = v as Record<string, unknown>;
  if (typeof o.value !== 'string' || (o.source !== 'book' && o.source !== 'list')) return v;
  return { value: o.value, how: o.how };
}

/** A frozen copy as indented lines of text: values only, no keys, so it reads in any language. */
export function outlineOf(value: unknown, max = 400, lang: Lang = 'ar'): { depth: number; text: string }[] {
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
      for (const [k, x] of Object.entries(v)) {
        if (SKIP_KEYS.has(k)) continue;
        if (typeof x === 'boolean') { out.push({ depth, text: `${boolKeyLabel(k, lang)}: ${yesNo(x, lang)}` }); continue; }
        // A plan's values carry `source` ('book' | 'list') and `page` for the card's tag; a reviewer reads the value and its sentence only.
        const shown = k === 'values' && Array.isArray(x) ? x.map(planValueLines) : x;
        walk(shown, depth + (typeof x === 'string' || typeof x === 'number' ? 0 : 1));
      }
    }
  };
  walk(value, 0);
  return out.slice(0, max);
}

// Keyed on the real values (lib/db evaluations.ts QuestionType / Difficulty); wording matches the app's own type/difficulty labels.
const TYPE_LABEL: Record<string, { ar: string; en: string }> = {
  multiple_choice: { ar: 'اختيار متعدد', en: 'Multiple choice' },
  true_false: { ar: 'صح / خطأ', en: 'True / false' },
  matching: { ar: 'توصيل', en: 'Matching' },
  fill_blank: { ar: 'إكمال الفراغات', en: 'Fill in the blank' },
  short_answer: { ar: 'إجابة قصيرة', en: 'Short answer' },
  open_ended: { ar: 'سؤال مفتوح', en: 'Open-ended' },
  problem_solving: { ar: 'حل مسألة', en: 'Problem solving' },
  practical_task: { ar: 'مهمة عملية', en: 'Practical task' },
  read_aloud: { ar: 'قراءة جهرية', en: 'Read aloud' },
  dictation: { ar: 'إملاء', en: 'Dictation' },
};
const DIFF_LABEL: Record<string, { ar: string; en: string }> = {
  basic: { ar: 'أساسي', en: 'Basic' }, standard: { ar: 'متوسط', en: 'Standard' }, advanced: { ar: 'متقدّم', en: 'Advanced' },
};

/** Marks arrive as a number or a numeric string ('20.00'); show '20' or '2.5'. Null when absent or not a number. */
export function formatMarks(v: unknown): string | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? String(n) : null;
}

/** The one-line header of a frozen exam: total marks and time, when present. Empty when neither is. */
export function examHeaderLine(snap: Record<string, unknown>, lang: Lang): string {
  const parts: string[] = [];
  const total = formatMarks(snap.totalMarks);
  if (total !== null) parts.push(lang === 'ar' ? `المجموع: ${total}` : `Total: ${total}`);
  if (typeof snap.timeLimitMin === 'number') parts.push(lang === 'ar' ? `الزمن: ${snap.timeLimitMin} دقيقة` : `Time: ${snap.timeLimitMin} min`);
  if (typeof snap.difficulty === 'string' && snap.difficulty) parts.push(DIFF_LABEL[snap.difficulty]?.[lang] ?? snap.difficulty);
  return parts.join(' · ');
}

/** A question's type, difficulty and marks as one caption line. */
export function questionMetaLine(q: Record<string, unknown>, lang: Lang): string {
  const parts: string[] = [];
  if (typeof q.type === 'string' && q.type) parts.push(TYPE_LABEL[q.type]?.[lang] ?? q.type);
  if (typeof q.difficulty === 'string' && q.difficulty) parts.push(DIFF_LABEL[q.difficulty]?.[lang] ?? q.difficulty);
  return parts.join(' · ');
}

/** The server caps each school review list at this many rows (LIST_LIMIT, api lib/schoolReviews.ts). */
export const REVIEW_LIST_LIMIT = 200;

/** True when any list came back full, so rows beyond the cap may be missing. */
export const reviewListMayBeIncomplete = (counts: number[]): boolean => counts.some(n => n >= REVIEW_LIST_LIMIT);
