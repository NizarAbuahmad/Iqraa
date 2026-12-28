// values.ts
import { VALUES_LIST } from './valuesList.ts';
import { BOOK_VALUES } from './bookValues.ts';

export interface PlanValue { value: string; how: string; source: 'book' | 'list'; page?: number }
export interface LessonValueInput { lessonId?: string; unitId?: string; title: string; objectives: readonly string[] }

const MAX_VALUES = 3;

const ARABIC_LETTER = '\\u0621-\\u064A';
// A keyword counts at the start of a word; the prefixes «ال», «بال», «وال», «لل» and a single و/ف/ب/ك/ل may come before it.
const keywordRe = (k: string) => new RegExp(`(?<![${ARABIC_LETTER}])(?:[وفبك]?(?:ال|لل)|[وفبكل])?${k}`);

/** Vowel marks (U+064B–U+0652) and tatweel (U+0640) sit between letters in a vowelled title and would hide a keyword. */
const stripMarks = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, '');

const BANNED_HOW = [/طلاب/, /اقرأ/, /Iqraa/i, /IQRA\b/, /roster/i, /guardian/i, /رمز الصف/, /منزلي/, /please /i, /تم التحقق/];
const MAX_HOW = 300;

function usableHow(how: unknown): string | null {
  if (typeof how !== 'string') return null;
  const t = how.trim();
  if (!t.startsWith('سأ') || t.length > MAX_HOW || BANNED_HOW.some(re => re.test(t))) return null;
  return t;
}

function bookLines(input: LessonValueInput): PlanValue[] {
  const byLesson = input.lessonId ? BOOK_VALUES[input.lessonId] : undefined;
  const byUnit = input.unitId ? BOOK_VALUES[input.unitId] : undefined;
  const lines = byLesson?.length ? byLesson : byUnit?.length ? byUnit : [];
  return lines.slice(0, MAX_VALUES).map(l => ({ value: l.value, how: l.how, source: 'book' as const, page: l.page }));
}

/** 0–3 values for a lesson: the book's own lines when it has them, else keyword matches from the fixed list. Deterministic. */
export function valuesForLesson(input: LessonValueInput): PlanValue[] {
  const book = bookLines(input);
  if (book.length) return book;
  const haystack = stripMarks(`${input.title}\n${input.objectives.join('\n')}`);
  const scored = VALUES_LIST
    .map((v, index) => ({ v, index, score: v.keywords.filter(k => keywordRe(k).test(haystack)).length }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_VALUES);
  return scored.map(({ v }) => ({ value: v.name, how: v.prompt, source: 'list' as const }));
}

/**
 * A value the CLIENT named, rebuilt from our own data: the lesson's (else the unit's) book lines first, then the fixed list.
 * Only the name is read from the caller; `how`, source and page always come from the data. Null when neither holds the name.
 * The data arguments exist so a test can supply book lines (the shipped table may be empty).
 */
export function resolveValueByName(
  name: string,
  ids: { lessonId?: string; unitId?: string },
  book: Readonly<Record<string, readonly { value: string; how: string; page: number }[]>> = BOOK_VALUES,
  list: readonly { name: string; prompt: string }[] = VALUES_LIST,
): PlanValue | null {
  const n = name.trim();
  const byLesson = ids.lessonId && Object.hasOwn(book, ids.lessonId) ? book[ids.lessonId] : undefined;
  const byUnit = ids.unitId && Object.hasOwn(book, ids.unitId) ? book[ids.unitId] : undefined;
  const lines = byLesson?.length ? byLesson : byUnit?.length ? byUnit : [];
  const hit = lines.find(l => l.value === n);
  if (hit) return { value: hit.value, how: hit.how, source: 'book', page: hit.page };
  const entry = list.find(l => l.name === n);
  return entry ? { value: entry.name, how: entry.prompt, source: 'list' } : null;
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
      out.push({ value: cand.value, how: usableHow(p?.how) ?? cand.how, source: 'list' });
    }
  }
  return (out.length ? out : candidates.map(c => ({ ...c }))).slice(0, MAX_VALUES);
}

/**
 * A TEACHER's edit of the plan's values (not model output): names are clamped to `current`, source and page never change,
 * and the teacher's own `how` is kept as typed (trimmed, cut at 300) — no wording check. An empty edit keeps the old line.
 */
export function clampTeacherValues(next: unknown, current: readonly PlanValue[]): PlanValue[] {
  if (!Array.isArray(next)) return [];
  const byName = new Map(current.map(c => [c.value, c]));
  const out: PlanValue[] = [];
  for (const p of next) {
    if (!p || typeof p !== 'object') continue;
    const cur = byName.get(typeof p.value === 'string' ? p.value.trim() : '');
    if (!cur || out.some(o => o.value === cur.value)) continue;
    const how = String(p.how ?? '').trim().slice(0, MAX_HOW);
    out.push({ ...cur, how: how || cur.how });
  }
  return out.slice(0, MAX_VALUES);
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arDigits = (n: number) => String(n).replace(/\d/g, d => AR_DIGITS[Number(d)]);

export function valueTag(v: PlanValue, isAr: boolean): string {
  if (v.source === 'book') {
    if (!v.page) return isAr ? 'من الكتاب' : 'From the book';
    return isAr ? `من الكتاب · ص${arDigits(v.page)}` : `From the book · p. ${v.page}`;
  }
  return isAr ? 'مقترحة' : 'Suggested';
}

/** The clause the lesson-plan prompt carries. Empty when the lesson has no candidates. */
export function valuesPromptBlockAr(candidates: readonly PlanValue[]): string {
  if (!candidates.length) return '';
  const lines = candidates.map(c => `- ${c.value}${c.source === 'book' ? ' (من كتاب الدرس، أبقِ اسمها وسطرها كما هما حرفيًا)' : ''}: ${c.how}`);
  return `
القيم والاتجاهات: أعد في الحقل "values" مصفوفة عناصرها كائنات، لكل منها "value" و"how"، واختر من القائمة الآتية فقط ما يناسب هذا الدرس (قيمة إلى ثلاث)، ولا تضف قيمة من خارجها. اكتب لكل قيمة في الحقل "how" جملة واحدة بصيغة المتكلم المستقبل («سأطلب…») تبيّن أين يمكن تعليمها في هذا الدرس. القيم التي من كتاب الدرس تبقى كما هي:
${lines.join('\n')}`;
}
