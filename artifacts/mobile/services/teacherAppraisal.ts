/**
 * The appraisal criteria as the app shows them, and the small pure helpers the screens use
 * (spec 2026-12-29-teacher-appraisal-design.md §1, §5). The WORDING is a draft the owner approves; it is
 * an internal school appraisal, never the Ministry's. The ids and limits are pinned equal to
 * artifacts/api-server/src/lib/appraisalCriteria.ts by teacherAppraisal.test.ts.
 */
export type Lang = 'ar' | 'en';

export const APPRAISAL_CRITERIA = [
  { id: 'planning', ar: 'التخطيط والإعداد للدروس', en: 'Lesson planning and preparation' },
  { id: 'methods', ar: 'أساليب التدريس وإشراك الطلبة', en: 'Teaching methods and student engagement' },
  { id: 'assessment', ar: 'التقويم والتغذية الراجعة للطلبة', en: 'Assessment and feedback to students' },
  { id: 'classroom', ar: 'إدارة الصف', en: 'Classroom management' },
  { id: 'tools', ar: 'استخدام أدوات التطبيق ومواده في التعليم', en: 'Using the app’s tools and materials in teaching' },
  { id: 'conduct', ar: 'السلوك المهني والتعاون', en: 'Professional conduct and collaboration' },
] as const;

export type CriterionId = (typeof APPRAISAL_CRITERIA)[number]['id'];

export const APPRAISAL_SCALE = [
  { value: 1, ar: 'يحتاج إلى دعم كبير', en: 'Needs significant support', meaningAr: 'لم يتحقق المطلوب بعد، ويلزمه دعم مباشر.', meaningEn: 'The expectation is not yet met and direct support is needed.' },
  { value: 2, ar: 'في طور التطور', en: 'Developing', meaningAr: 'يتقدّم نحو المطلوب لكنه لا يبلغه بثبات.', meaningEn: 'Moving toward the expectation but not yet consistent.' },
  { value: 3, ar: 'يحقق التوقعات', en: 'Meets expectations', meaningAr: 'يحقق المطلوب بثبات.', meaningEn: 'Meets the expectation consistently.' },
  { value: 4, ar: 'يتجاوز التوقعات', en: 'Exceeds expectations', meaningAr: 'يتجاوز المطلوب ويمكن أن يكون مثالًا لزملائه.', meaningEn: 'Goes beyond the expectation and can be an example to colleagues.' },
] as const;

export const NOTE_MAX = 500;
export const COMMENT_MAX = 2000;

export type AppraisalRatingLike = { criterion: string; rating: number; note: string };

export function criterionLabel(id: string, lang: Lang): string {
  const c = APPRAISAL_CRITERIA.find(x => x.id === id);
  return c ? c[lang] : '';
}

export function ratingLabel(value: number, lang: Lang): string {
  const s = APPRAISAL_SCALE.find(x => x.value === value);
  return s ? s[lang] : '';
}

export function ratingMeaning(value: number, lang: Lang): string {
  const s = APPRAISAL_SCALE.find(x => x.value === value);
  return s ? (lang === 'ar' ? s.meaningAr : s.meaningEn) : '';
}

/** The mean to one decimal, for reference only; null when nothing is rated. */
export function averageRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
}

/** An appraisal can be finalised only when every criterion is rated. */
export function canFinalise(list: readonly AppraisalRatingLike[]): boolean {
  return APPRAISAL_CRITERIA.every(c => list.some(r => r.criterion === c.id));
}

const orderOf = (id: string) => APPRAISAL_CRITERIA.findIndex(c => c.id === id);

/** Adds or replaces one criterion's rating, keeping the criteria in display order and any note already written. */
export function setRating(list: readonly AppraisalRatingLike[], criterion: string, rating: number): AppraisalRatingLike[] {
  const existing = list.find(r => r.criterion === criterion);
  const rest = list.filter(r => r.criterion !== criterion);
  return [...rest, { criterion, rating, note: existing?.note ?? '' }].sort((a, b) => orderOf(a.criterion) - orderOf(b.criterion));
}

/** Sets the note of a criterion that is already rated; anything else is returned unchanged. Clipped at NOTE_MAX. */
export function setNote(list: readonly AppraisalRatingLike[], criterion: string, note: string): AppraisalRatingLike[] {
  if (!list.some(r => r.criterion === criterion)) return [...list];
  return list.map(r => (r.criterion === criterion ? { ...r, note: note.slice(0, NOTE_MAX) } : r));
}

/** What the save call sends: only the three fields, the note trimmed. */
export function toPayload(list: readonly AppraisalRatingLike[]): AppraisalRatingLike[] {
  return list.map(r => ({ criterion: r.criterion, rating: r.rating, note: r.note.trim() }));
}

export function appraisalLine(
  a: { status: 'draft' | 'final'; average: number | null; former: boolean; supersededById: string | null },
  lang: Lang,
  dayText: string,
): string {
  const ar = lang === 'ar';
  const parts = [a.status === 'final' ? (ar ? 'نهائي' : 'Final') : (ar ? 'مسودة' : 'Draft'), dayText];
  if (a.average !== null) parts.push(`${ar ? 'المتوسط' : 'Average'} ${a.average.toFixed(1)}`);
  if (a.supersededById) parts.push(ar ? 'حلّ محله تقييم أحدث' : 'Replaced by a newer appraisal');
  if (a.former) parts.push(ar ? 'معلم سابق' : 'Former teacher');
  return parts.join(' · ');
}
