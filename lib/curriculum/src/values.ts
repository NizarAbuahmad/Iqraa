// values.ts
import { VALUES_LIST } from './valuesList.ts';
import { BOOK_VALUES } from './bookValues.ts';

export interface PlanValue { value: string; how: string; source: 'book' | 'list'; page?: number }
export interface LessonValueInput { lessonId?: string; unitId?: string; title: string; objectives: readonly string[] }

const MAX_VALUES = 3;

function bookLines(input: LessonValueInput): PlanValue[] {
  const lines = (input.lessonId && BOOK_VALUES[input.lessonId]) || (input.unitId && BOOK_VALUES[input.unitId]) || [];
  return lines.slice(0, MAX_VALUES).map(l => ({ value: l.value, how: l.how, source: 'book' as const, page: l.page }));
}

/** 0–3 values for a lesson: the book's own lines when it has them, else keyword matches from the fixed list. Deterministic. */
export function valuesForLesson(input: LessonValueInput): PlanValue[] {
  const book = bookLines(input);
  if (book.length) return book;
  const haystack = `${input.title}\n${input.objectives.join('\n')}`;
  const scored = VALUES_LIST
    .map((v, index) => ({ v, index, score: v.keywords.filter(k => haystack.includes(k)).length }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_VALUES);
  return scored.map(({ v }) => ({ value: v.name, how: v.prompt, source: 'list' as const }));
}

/**
 * Whatever a model (or a teacher's edit) proposes, reduced to what the candidates allow: names outside the candidates are dropped,
 * a book value keeps its words, source and page, and a list value may only change its `how` line. A reply with nothing valid falls back to the candidates.
 */
export function sanitizePlanValues(proposed: unknown, candidates: readonly PlanValue[]): PlanValue[] {
  if (!candidates.length) return [];
  const byName = new Map(candidates.map(c => [c.value, c]));
  const out: PlanValue[] = [];
  if (Array.isArray(proposed)) {
    for (const p of proposed) {
      const name = typeof p?.value === 'string' ? p.value.trim() : '';
      const cand = byName.get(name);
      if (!cand || out.some(o => o.value === name)) continue;
      if (cand.source === 'book') { out.push({ ...cand }); continue; }
      const how = typeof p?.how === 'string' ? p.how.trim() : '';
      out.push({ value: cand.value, how: how || cand.how, source: 'list' });
    }
  }
  return (out.length ? out : candidates.map(c => ({ ...c }))).slice(0, MAX_VALUES);
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arDigits = (n: number) => String(n).replace(/\d/g, d => AR_DIGITS[Number(d)]);

export function valueTag(v: PlanValue, isAr: boolean): string {
  if (v.source === 'book') return isAr ? `من الكتاب · ص${arDigits(v.page ?? 0)}` : `From the book · p. ${v.page ?? ''}`;
  return isAr ? 'مقترحة' : 'Suggested';
}

/** The clause the lesson-plan prompt carries. Empty when the lesson has no candidates. */
export function valuesPromptBlockAr(candidates: readonly PlanValue[]): string {
  if (!candidates.length) return '';
  const lines = candidates.map(c => `- ${c.value}${c.source === 'book' ? ' (من كتاب الدرس، أبقِ اسمها وسطرها كما هما حرفيًا)' : ''}: ${c.how}`);
  return `
القيم والاتجاهات: أعد في الحقل "values" مصفوفة، واختر من القائمة الآتية فقط ما يناسب هذا الدرس (قيمة إلى ثلاث)، ولا تضف قيمة من خارجها. اكتب لكل قيمة في الحقل "how" جملة واحدة بصيغة المتكلم المستقبل («سأطلب…») تبيّن أين يمكن تعليمها في هذا الدرس. القيم التي من كتاب الدرس تبقى كما هي:
${lines.join('\n')}`;
}
