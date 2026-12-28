# Values in Lesson Plans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every lesson plan can carry a «القيم والاتجاهات» section of one to three values, each labelled «من الكتاب · ص<page>» (the book printed it) or «مقترحة» (from one fixed national list), shown on screen and in the text, PDF/print and Ministry-form exports.

**Architecture:** One pure module in `lib/curriculum` (`values.ts`) owns the fixed list, the book data lookup, the deterministic matcher and `sanitizePlanValues`. The client computes a lesson's candidate values from its lesson id and (a) the offline generator writes them into the plan, (b) the live request carries them as `lessonValues`, the API prompt shows them to the model, and the API route sanitizes the reply with the same function the offline path uses, so both paths obey one rule. Book values come from a conservative extractor script that writes committed data, like `extract_book_items.py`.

**Tech Stack:** TypeScript (pnpm monorepo, `node --test`), Python 3 (extractor + unittest), Express API prompts, Expo/React Native UI.

**Spec:** `docs/superpowers/specs/2026-12-28-values-in-lesson-plans-design.md` (read it first; the plan argues from it).

## Global Constraints

- Plan field: `values?: Array<{ value: string; how: string; source: 'book' | 'list'; page?: number }>` on `LessonPlanOutput` (`artifacts/mobile/services/ai/AIService.ts`). Optional, so saved plans still open and print nothing extra.
- One to three values per plan. A lesson with no keyword match and no book values gets none; the list is never padded.
- Book values keep their wording word for word; their tag is «من الكتاب · ص<page>». List values are tagged «مقترحة». A book value is never relabelled «مقترحة» and a list value never «من الكتاب». Nothing in this feature says «تم التحقق».
- Join to lessons by lesson id (unit id for unit-level lines), never by title.
- The teacher voice of `how` is first person, future («سأطلب …»), as `teacherVoiceAr` in `artifacts/api-server/src/lib/prompts.ts` requires; `lessonPlanTeacherVoice.test.ts` must stay green.
- Banned wording (`i18nTerminology`): «طلاب» (use «طلبة»), the exact «اقرأ» (use «اقرَأ» for the verb), "Iqraa"/"IQRA", "roster", "guardian", «رمز الصف», «منزلي», "please ". Latin product name "Iqrra"; Arabic brand «إقرأ».
- No schema, API route, env or flag change. Quiz, worksheet, activity, slides generators do not use values.
- No `sed -i`, `perl -pi`, python/node replace scripts, or heredoc appends on source: use the Edit and Write tools. Never read `.env` files. Stage named paths only; check `git diff --cached --stat` before each commit; a `Bin N -> M bytes` line for a text file means corruption.
- Extensionless relative imports only work through esbuild; anything loaded by `node --test` needs an explicit `.ts` extension.
- Colours in new UI come from `useColors()`, never `palette`; state via `aria-*`, never `accessibilityState=`; spacing from SPACE/RADIUS tokens (`designScale.test.ts`).
- Commit messages end with:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.
- Worktree is `/home/user/wt-values` on branch `claude/values-in-plans`. A fresh worktree needs `pnpm install --frozen-lockfile` and `npx tsc --build` at the root first.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `lib/curriculum/src/valuesList.ts` (create) | The fixed national list: 12 values, each name, a first-person classroom prompt, theme keywords |
| `lib/curriculum/src/bookValues.ts` (create, generated) | `BOOK_VALUES`: lesson/unit id → book lines with page; written by the extractor |
| `lib/curriculum/src/values.ts` (create) | `PlanValue` type, `valuesForLesson`, `sanitizePlanValues`, `valuesPromptBlockAr` |
| `lib/curriculum/package.json` (modify) | export `./values` |
| `scripts/extract_book_values.py` + `scripts/test_extract_book_values.py` (create) | the conservative extractor and its tests |
| `artifacts/mobile/services/ai/AIService.ts` (modify) | `LessonPlanOutput.values`, `AIRequest.lessonValues` |
| `artifacts/mobile/services/ai/generators.ts` (modify) | offline path attaches values |
| `artifacts/mobile/services/ai/RemoteAIService.ts` (modify) | live path sends `lessonValues`, sanitizes the reply |
| `artifacts/api-server/src/lib/prompts.ts` + `routes/generate.ts` (modify) | prompt clause, JSON shape line, route sanitization |
| `artifacts/mobile/components/ui/LessonPlanView.tsx` (modify) | the card, delete and edit-`how` |
| `artifacts/mobile/services/exportText.ts`, `exportHtml.ts`, `ministryPlan.ts` (modify) | exports |
| `artifacts/mobile/services/locales/{ar,en}.ts`, `whatsNew.ts`, `appHelp.ts`, `usageAreas` n/a | copy, «ما الجديد», help |
| `docs/status-log.md` (modify, top) | write-up with the extractor's coverage numbers |

---

### Task 1: The fixed list and the pure resolver

**Files:**
- Create: `lib/curriculum/src/valuesList.ts`, `lib/curriculum/src/values.ts`, `lib/curriculum/src/bookValues.ts` (empty data for now), `lib/curriculum/src/__tests__/values.test.ts`
- Modify: `lib/curriculum/package.json` (add `"./values": "./src/values.ts"` to `exports`)

**Interfaces:**
- Produces (Tasks 3–6 import these exactly):

```ts
// values.ts
export interface PlanValue { value: string; how: string; source: 'book' | 'list'; page?: number }
export interface LessonValueInput { lessonId?: string; unitId?: string; title: string; objectives: readonly string[] }
export function valuesForLesson(input: LessonValueInput): PlanValue[]            // 0–3, deterministic
export function sanitizePlanValues(proposed: unknown, candidates: readonly PlanValue[]): PlanValue[]
export function valuesPromptBlockAr(candidates: readonly PlanValue[]): string    // '' when none
export function valueTag(v: PlanValue, isAr: boolean): string                    // «من الكتاب · ص٤٢» | «مقترحة»
// valuesList.ts
export interface ListValue { name: string; prompt: string; keywords: readonly string[] }
export const VALUES_LIST: readonly ListValue[]
// bookValues.ts
export interface BookValueLine { value: string; how: string; page: number; source: string }
export const BOOK_VALUES: Readonly<Record<string, readonly BookValueLine[]>>
```

- [ ] **Step 1: Write the failing test** `lib/curriculum/src/__tests__/values.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VALUES_LIST } from '../valuesList.ts';
import { BOOK_VALUES } from '../bookValues.ts';
import { valuesForLesson, sanitizePlanValues, valuesPromptBlockAr, valueTag, type PlanValue } from '../values.ts';

const BANNED = [/طلاب/, /اقرأ/, /Iqraa/i, /IQRA\b/, /roster/i, /guardian/i, /رمز الصف/, /منزلي/, /please /i, /تم التحقق/];

test('the list has twelve distinct values, each with a first-person future prompt and keywords', () => {
  assert.equal(VALUES_LIST.length, 12);
  assert.equal(new Set(VALUES_LIST.map(v => v.name)).size, 12);
  for (const v of VALUES_LIST) {
    assert.ok(v.prompt.startsWith('سأ'), `${v.name}: prompt must be first person future`);
    assert.ok(v.keywords.length >= 3, `${v.name}: needs keywords`);
    for (const re of BANNED) assert.ok(!re.test(`${v.name} ${v.prompt}`), `${v.name}: banned wording ${re}`);
  }
});

test('a lesson with no keyword match and no book values gets none (never padded)', () => {
  assert.deepEqual(valuesForLesson({ title: 'xyz', objectives: [] }), []);
});

test('list values are matched by keyword, tagged list, at most three, deterministic', () => {
  const input = { title: 'التعاون والعمل الجماعي والأمانة في الإنجاز', objectives: ['يحترم الوقت ويلتزم بالمواعيد'] };
  const a = valuesForLesson(input);
  const b = valuesForLesson(input);
  assert.deepEqual(a, b);
  assert.ok(a.length >= 1 && a.length <= 3);
  for (const v of a) { assert.equal(v.source, 'list'); assert.equal(v.page, undefined); assert.ok(v.how.length > 0); }
});

test('book values win over the list and keep their words and page', () => {
  const key = '__test-lesson__';
  (BOOK_VALUES as Record<string, unknown>)[key] = [{ value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', page: 42, source: 'g10-math-s1-teacher-guide' }];
  try {
    const out = valuesForLesson({ lessonId: key, title: 'التعاون', objectives: [] });
    assert.deepEqual(out, [{ value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 }]);
  } finally { delete (BOOK_VALUES as Record<string, unknown>)[key]; }
});

test('sanitize keeps only candidate names, keeps book words and source, edits only `how` for list values', () => {
  const candidates: PlanValue[] = [
    { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 },
    { value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' },
  ];
  const out = sanitizePlanValues([
    { value: 'الأمانة', how: 'نص آخر من النموذج', source: 'list', page: 1 },   // book wins, model cannot relabel
    { value: 'التعاون', how: 'سأطلب من كل مجموعة تقسيم المهام.', source: 'book', page: 9 }, // list value cannot become book
    { value: 'قيمة مخترعة', how: 'سأفعل شيئًا.', source: 'list' },          // invented → dropped
  ], candidates);
  assert.deepEqual(out, [
    { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 },
    { value: 'التعاون', how: 'سأطلب من كل مجموعة تقسيم المهام.', source: 'list' },
  ]);
});

test('sanitize falls back to the candidates when the reply is not an array or holds none valid', () => {
  const c: PlanValue[] = [{ value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' }];
  assert.deepEqual(sanitizePlanValues(undefined, c), c);
  assert.deepEqual(sanitizePlanValues([{ value: 'x', how: 'y' }], c), c);
  assert.deepEqual(sanitizePlanValues([], []), []);
});

test('tags: book shows the page in Arabic-Indic digits, list shows «مقترحة»', () => {
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'book', page: 42 }, true), 'من الكتاب · ص٤٢');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'list' }, true), 'مقترحة');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'book', page: 42 }, false), 'From the book · p. 42');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'list' }, false), 'Suggested');
});

test('prompt block is empty without candidates and states the rules with them', () => {
  assert.equal(valuesPromptBlockAr([]), '');
  const block = valuesPromptBlockAr([{ value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' }]);
  assert.ok(block.includes('التعاون'));
  assert.ok(block.includes('"values"'));
});
```

- [ ] **Step 2: Run to verify it fails.** Run: `cd /home/user/wt-values/lib/curriculum && node --experimental-strip-types --test src/__tests__/values.test.ts` — Expected: FAIL (cannot find module `../valuesList.ts`).

- [ ] **Step 3: Write `valuesList.ts`.** Twelve values; every `prompt` starts with «سأ»; no banned wording; ≥ 3 keywords each (keywords are plain stems matched with `String.includes` against the title + objectives, so give 2–4-letter-safe stems).

```ts
/**
 * The fixed national list of classroom values a plan may suggest when the lesson's book prints none.
 * Written by us, not extracted from a book: it is shown as «مقترحة», never as the book's. Reviewed by the product
 * owner before it ships (docs/superpowers/specs/2026-12-28-values-in-lesson-plans-design.md).
 */
export interface ListValue { name: string; prompt: string; keywords: readonly string[] }

export const VALUES_LIST: readonly ListValue[] = [
  { name: 'الأمانة', prompt: 'سأطلب من كل طالب أن يراجع حله بنفسه قبل التسليم، وأُبيّن أن الأمانة تعني أن يكتب ما توصّل إليه فعلًا.', keywords: ['أمان', 'صدق', 'دقة', 'تدقيق'] },
  { name: 'التعاون', prompt: 'سأوزّع المهمة على مجموعات صغيرة، وأطلب من كل مجموعة أن تُسمّي من يقرأ ومن يكتب ومن يعرض.', keywords: ['تعاون', 'جماع', 'مجموع', 'شراك'] },
  { name: 'احترام الوقت', prompt: 'سأحدّد زمنًا واضحًا لكل خطوة وأعرضه أمام الصف، وأسأل الطلبة كيف ساعدهم الالتزام به.', keywords: ['وقت', 'زمن', 'موعد', 'جدول'] },
  { name: 'المسؤولية', prompt: 'سأطلب من كل طالب أن يتولّى جزءًا محدّدًا من المهمة وأن يشرح للصف ما أنجزه.', keywords: ['مسؤول', 'التزام', 'واجب', 'مهمة'] },
  { name: 'المثابرة', prompt: 'سأعرض مسألة تحتاج أكثر من محاولة، وأمدح المحاولة الثانية والثالثة قبل أن أعرض الحل.', keywords: ['مثابر', 'محاول', 'تحدّ', 'تحد', 'صعب'] },
  { name: 'احترام الرأي الآخر', prompt: 'سأطلب من الطلبة أن يستمعوا إلى طريقة زميلهم في الحل ثم يذكروا ما أعجبهم فيها قبل أن يعلّقوا.', keywords: ['حوار', 'نقاش', 'رأي', 'استماع', 'احترام'] },
  { name: 'الانتماء والمواطنة', prompt: 'سأربط مثال الدرس بموقع أو مشروع من الأردن، وأسأل الطلبة كيف يخدم هذا العمل الوطن.', keywords: ['وطن', 'أردن', 'مواطن', 'انتماء', 'سكان'] },
  { name: 'المحافظة على البيئة', prompt: 'سأسأل الطلبة عن أثر ما نتعلمه في البيئة من حولنا، وأطلب منهم اقتراح تصرّف واحد يحافظ عليها.', keywords: ['بيئ', 'ماء', 'مياه', 'طاقة', 'تلوث', 'موارد'] },
  { name: 'التفكير الناقد', prompt: 'سأعرض حلًا فيه خطأ مقصود، وأطلب من الطلبة أن يكتشفوا الخطأ ويبرّروا اعتراضهم.', keywords: ['برهان', 'تبرير', 'استدلال', 'خطأ', 'تحليل', 'مقارن'] },
  { name: 'الفضول وحب الاستكشاف', prompt: 'سأبدأ بسؤال مفتوح لا يعرف الطلبة إجابته بعد، وأترك لهم وقتًا ليقترحوا كيف يبحثون عنها.', keywords: ['اكتشاف', 'استكشاف', 'تجرب', 'ملاحظ', 'فرضي'] },
  { name: 'الدقة والإتقان', prompt: 'سأطلب من الطلبة أن يراجعوا كل خطوة من خطوات الحل قبل الانتقال إلى التالية، وأُبيّن أثر خطأ صغير في النتيجة.', keywords: ['دقة', 'قياس', 'حساب', 'مراجع', 'إتقان', 'تقريب'] },
  { name: 'الاعتماد على النفس', prompt: 'سأترك للطلبة وقتًا ليحلّوا بأنفسهم قبل أن أساعد، وأسأل كل طالب ما الذي استطاع إنجازه وحده.', keywords: ['مستقل', 'ذاتي', 'تدريب', 'تمرين', 'تطبيق'] },
];
```

- [ ] **Step 4: Write `bookValues.ts` (empty until Task 2) and `values.ts`.**

```ts
// bookValues.ts — WRITTEN BY scripts/extract_book_values.py; do not edit by hand.
export interface BookValueLine { value: string; how: string; page: number; source: string }
export const BOOK_VALUES: Readonly<Record<string, readonly BookValueLine[]>> = {};
```

```ts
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
القيم والاتجاهات: اختر من القائمة الآتية فقط ما يناسب هذا الدرس (قيمة إلى ثلاث)، ولا تضف قيمة من خارجها. اكتب لكل قيمة في الحقل "how" جملة واحدة بصيغة المتكلم المستقبل («سأطلب…») تبيّن أين يمكن تعليمها في هذا الدرس. القيم التي من كتاب الدرس تبقى كما هي:
${lines.join('\n')}`;
}
```

- [ ] **Step 5: Add the export** in `lib/curriculum/package.json`: after `"./blooms": "./src/blooms.ts",` add `"./values": "./src/values.ts",`.

- [ ] **Step 6: Run the test.** Same command as Step 2. Expected: PASS (7 tests). If the keyword test finds no match, widen that test's title with a stem from `VALUES_LIST` rather than loosening the assertion.

- [ ] **Step 7: Commit.**

```bash
cd /home/user/wt-values && git add lib/curriculum/src/valuesList.ts lib/curriculum/src/values.ts lib/curriculum/src/bookValues.ts lib/curriculum/src/__tests__/values.test.ts lib/curriculum/package.json && git diff --cached --stat && git commit -m "feat(values): fixed values list and pure resolver

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 2: The book-values extractor and its data

**Files:**
- Create: `scripts/extract_book_values.py`, `scripts/test_extract_book_values.py`
- Modify (generated): `lib/curriculum/src/bookValues.ts`; write `lib/curriculum/src/data/book-values/report.json`
- Test: `lib/curriculum/src/__tests__/bookValues.test.ts`

**Interfaces:**
- Consumes: `BookValueLine`, `BOOK_VALUES` shape from Task 1; `lib/curriculum/src/data/extracted/<sourceId>.json` (`{ pages, text: [{ page, text }] }`).
- Produces: `bookValues.ts` rewritten with the same exported names; `report.json` with `{ bySource: {sourceId: {pagesWithHeading, kept, dropped: [{page, reason}]}}, lessonsWithValues: n, lessonsWithoutValues: [...] }`.

Facts established while planning (re-verify in Step 1): the heading «القيم والاتجاهات» occurs in only a few extracted books today (`g5-islamic-s1/s2-teacher-guide`, `g9-islamic-s2-student-book`, `g4-arabic-s1-student-book`, `g9-digital-literacy-s2-student-book`, `islamic-s1-teacher-guide`, `islamic-s2-teacher-guide`, `g4-islamic-s1-teacher-guide`); none for Grade 10 maths or chemistry. The text layer is partly garbled (stray diacritics, flattened layout). **Coverage will be small and that is acceptable (spec, «Known limits»).** The extractor must never guess a join.

- [ ] **Step 1: Discover.** Write the gate and a discovery mode first (`python3 scripts/extract_book_values.py --discover` prints, per extracted book, each page whose text holds the heading plus the 200 characters after it). Run it, read every hit, and record in your report which pages are clean enough to keep.

- [ ] **Step 2: Write the failing tests** `scripts/test_extract_book_values.py` (unittest, runs on the REAL committed text like `test_extract_book_items.py`; use `python3 -X utf8 scripts/test_extract_book_values.py` from the repo root):

```python
import json, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_book_values as x

class Gate(unittest.TestCase):
    def test_clean_line_passes(self):
        self.assertEqual(x.clean_value_line('التعاون'), 'التعاون')
    def test_garbled_diacritic_soup_is_dropped_with_reason(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('قيمِ.َّتَُر اتِ الِموَعالُةًّ')
        self.assertEqual(str(c.exception), 'garbled')
    def test_latin_or_digit_debris_is_dropped(self):
        for raw in ['QR Code هاتف', '12 3 45']:
            with self.assertRaises(x.Drop): x.clean_value_line(raw)
    def test_too_long_is_dropped(self):
        with self.assertRaises(x.Drop) as c: x.clean_value_line('كلمة ' * 30)
        self.assertEqual(str(c.exception), 'too_long')

class RealData(unittest.TestCase):
    def test_every_kept_entry_cites_a_real_page_of_a_real_book(self):
        data = x.build()
        for lesson_id, lines in data['values'].items():
            for l in lines:
                src = json.load(open(x.EXTRACTED / f"{l['source']}.json", encoding='utf-8'))
                self.assertTrue(1 <= l['page'] <= src['pages'], (lesson_id, l))
                page_text = next(p['text'] for p in src['text'] if p['page'] == l['page'])
                self.assertIn(x.HEADING, page_text)
    def test_every_key_is_a_known_lesson_or_unit_id(self):
        data = x.build()
        known = x.known_ids()
        for key in data['values']:
            self.assertIn(key, known, key)

if __name__ == '__main__':
    unittest.main()
```

- [ ] **Step 3: Implement `extract_book_values.py`** with: `HEADING = 'القيم والاتجاهات'`; `class Drop(Exception)`; `clean_value_line(raw) -> str` (strip; normalise NBSP; raise `Drop('garbled')` if the share of Arabic diacritic marks (U+064B–U+0652) over letters exceeds 0.15 or the string holds a diacritic directly after punctuation, `Drop('latin_or_digit')` if any Latin letter or ASCII digit, `Drop('too_long')` if more than 12 words, `Drop('empty')`); `JOIN` = a hand-written table `{ (sourceId, page): [lessonId-or-unitId, ...] }` that you fill ONLY for pages Step 1 showed to be clean AND whose lesson is unambiguous from the page itself (the lesson title printed on that page, resolved with `node scripts/dump_lesson_titles.mjs` output, scoped to that book's grade and subject — never by a bare title); `known_ids()` loads the catalog's lesson and unit ids by running `node scripts/dump_lesson_titles.mjs --ids` (add that flag to the script if it does not print ids; read it first); `build()` returns `{ 'values': {id: [{value, how, page, source}]}, 'report': {...} }`. A kept line's `how`: the book gives only the value's name, so the extractor does not invent a teaching sentence. Set `how` to the prompt of the same-named entry in `VALUES_LIST` when there is one (dump the list with `node --experimental-strip-types -e "import('./lib/curriculum/src/valuesList.ts').then(m => console.log(JSON.stringify(m.VALUES_LIST)))"` from the repo root), otherwise to the fixed sentence `سأبيّن للطلبة أين تظهر هذه القيمة في الدرس.` (first person, future, no banned wording). `main()` writes `lib/curriculum/src/bookValues.ts` (header comment «WRITTEN BY scripts/extract_book_values.py; do not edit by hand.», Arabic written as UTF-8) and `lib/curriculum/src/data/book-values/report.json`.

If Step 1 finds no page that passes the gate and joins unambiguously, ship an empty `BOOK_VALUES = {}` with the report listing every dropped page and its reason, and say so in the commit message and your report. That is a valid outcome.

- [ ] **Step 4: Run** `python3 -X utf8 scripts/extract_book_values.py` then `python3 -X utf8 scripts/test_extract_book_values.py`. Expected: tests PASS; the script prints a coverage summary (kept lessons, dropped pages by reason).

- [ ] **Step 5: TS data test** `lib/curriculum/src/__tests__/bookValues.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOK_VALUES } from '../bookValues.ts';

const BANNED = [/طلاب/, /اقرأ/, /Iqraa/i, /roster/i, /guardian/i, /رمز الصف/, /منزلي/, /please /i, /تم التحقق/];

test('every book value has a name, a first-person how, a page and a source, and no banned wording', () => {
  for (const [id, lines] of Object.entries(BOOK_VALUES)) {
    assert.ok(lines.length >= 1 && lines.length <= 3, id);
    for (const l of lines) {
      assert.ok(l.value.trim(), id);
      assert.ok(l.how.startsWith('سأ'), `${id}: how must be first person future`);
      assert.ok(Number.isInteger(l.page) && l.page > 0, id);
      assert.ok(l.source, id);
      for (const re of BANNED) assert.ok(!re.test(`${l.value} ${l.how}`), `${id}: ${re}`);
    }
  }
});
```

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/bookValues.test.ts` — Expected PASS.

- [ ] **Step 6: Commit** (named paths: the two scripts, `bookValues.ts`, `data/book-values/report.json`, `bookValues.test.ts`). Put the coverage numbers from the report into the commit body.

---

### Task 3: The plan field, the offline path and the request field

**Files:**
- Modify: `artifacts/mobile/services/ai/AIService.ts` (`LessonPlanOutput`, `AIRequest`), `artifacts/mobile/services/ai/generators.ts` (`lessonPlanOnce`, ~l.1469 onward: the ordinary Arabic and English returns, and the early-grade return), `artifacts/mobile/services/ai/RemoteAIService.ts` (`generateLessonPlan`, ~l.155)
- Create: `artifacts/mobile/services/planValues.ts`
- Test: `artifacts/mobile/services/__tests__/planValues.test.ts`

**Interfaces:**
- Consumes: `valuesForLesson`, `sanitizePlanValues`, `PlanValue` from `@workspace/curriculum/values` (Task 1). Read how other mobile services import from `@workspace/curriculum/...` and use the same specifier style; under `node --test` the alias is registered by `scripts/registerTestAlias.mjs`.
- Produces: `lessonValuesFor(kb: KBLesson | null, req: { lessonId?: string }): PlanValue[]` in `services/planValues.ts`; `AIRequest.lessonValues?: PlanValue[]`; `LessonPlanOutput.values?: PlanValue[]`.

- [ ] **Step 1: Read first:** `AIRequest` (~l.35 of `AIService.ts`, find the lesson fields), `groundedKb` and `lessonPlanOnce` in `generators.ts`, and `KBLesson` (`title`, `objectives`, `id`, `unitId`).

- [ ] **Step 2: Write the failing test** `services/__tests__/planValues.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lessonValuesFor } from '../planValues.ts';

const kb = (over: object = {}) => ({ id: 'L1', unitId: 'U1', titleAr: 'التعاون في حل المسائل', objectives: ['يتعاون مع زملائه'], ...over }) as never;

test('no kb lesson means no values', () => {
  assert.deepEqual(lessonValuesFor(null, {}), []);
});

test('a lesson whose title and outcomes match the list gets list values', () => {
  const v = lessonValuesFor(kb(), { lessonId: 'L1' });
  assert.ok(v.length >= 1);
  assert.ok(v.every(x => x.source === 'list'));
});
```

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/planValues.test.ts` — Expected FAIL (module missing).

- [ ] **Step 3: Implement `services/planValues.ts`:**

```ts
import { valuesForLesson, type PlanValue } from '@workspace/curriculum/values';
import type { KBLesson } from './knowledgeBase.ts';

/** The values a lesson may carry, from its own id (never its title): the book's lines, else the fixed list. */
export function lessonValuesFor(kb: Pick<KBLesson, 'id' | 'unitId' | 'titleAr' | 'objectives'> | null, req: { lessonId?: string }): PlanValue[] {
  if (!kb) return [];
  return valuesForLesson({ lessonId: req.lessonId ?? kb.id, unitId: kb.unitId, title: kb.titleAr, objectives: kb.objectives ?? [] });
}
```

- [ ] **Step 4: Add the types.** In `AIService.ts` import `type { PlanValue } from '@workspace/curriculum/values'`; add to `LessonPlanOutput` after `ministryRoles`:
`/** 1–3 values the lesson can teach: the book's own lines or suggestions from the fixed list. Absent on older plans and on plans with no lesson. */ values?: PlanValue[];`
and to `AIRequest` (next to `lessonId`): `/** Candidate values for a lesson plan, computed by the client from the lesson id; the live prompt shows them to the model. */ lessonValues?: PlanValue[];`

- [ ] **Step 5: Attach on the offline path.** In `lessonPlanOnce`, after `const kb = ...` compute `const values = lang === 'ar' ? lessonValuesFor(kb, req) : [];` (Arabic plans only; English plans carry none because the list is Arabic). Add `...(values.length ? { values } : {})` to the returned object of the early-grade plan (the `earlyPlan` return) and of the final Arabic return (the `if (lang === 'ar')` return at the end of the function). Do NOT add it to the document-grounded returns (`docs.present`): a plan from the teacher's file has no lesson id. Read the end of `lessonPlanOnce` to find both returns before editing; the Arabic ordinary return is the one built after the `if (lang === 'ar') {` line.

- [ ] **Step 6: Live path.** In `RemoteAIService.generateLessonPlan`, replace the inner `plan` with a version that (a) sends `lessonValues` and (b) sanitizes the reply:

```ts
async generateLessonPlan(req: AIRequest, opts?: GenerateOptions): Promise<LessonPlanOutput> {
  const candidates = req.language === 'english' ? [] : req.lessonValues ?? [];
  const plan = async (live: AIRequest) => {
    const out = plainLessonPlan(await generateWithProvenance(
      'lesson-plan',
      () => postJSON<LessonPlanOutput>('/generate/lesson-plan', { ...live, ...(candidates.length ? { lessonValues: candidates } : {}) }, opts, DOCUMENT_TIMEOUT_MS),
      () => this.fallback.generateLessonPlan(req),
    ));
    const values = sanitizePlanValues(out.values, candidates);
    const { values: _drop, ...rest } = out;
    return values.length ? { ...rest, values } : rest;
  };
  return opts?.plain ? plan(req) : bookFirst(req, bookLessonPlan, plan);
}
```

Callers that have the lesson (`lesson-plan.tsx` l.419, `LessonPrepPanel.tsx` l.166, `lessonFlowRunner.ts` l.135, `chatArtifacts.ts` l.242, `cqv/batch.ts` l.91) must set `lessonValues: lessonValuesFor(kb, req)` where they hold the grounded lesson; in this task wire only `lesson-plan.tsx` (read how it builds the request and which grounded lesson it holds, `groundingRequestFields`), and leave the others without it (they get no values on the live path, and the mock fallback attaches its own). State this limit in your report.

- [ ] **Step 7: Tests.** Extend `planValues.test.ts`:

```ts
import { aiService } from '../ai/generators.ts';
import { KB_LESSONS, getBookForLesson } from '../knowledgeBase.ts';
import type { AIRequest } from '../ai/AIService.ts';
import { sanitizePlanValues } from '@workspace/curriculum/values';

(aiService as unknown as { delay: () => Promise<void> }).delay = async () => {};

const withValues = KB_LESSONS.find(l => getBookForLesson(l) && lessonValuesFor(l, { lessonId: l.id }).length > 0);

const req = (l: NonNullable<typeof withValues>, language: 'arabic' | 'english'): AIRequest => {
  const b = getBookForLesson(l)!;
  return { grade: b.gradeId, subject: b.subjectId, topic: l.titleAr, lessonId: l.id, language, duration: 45, teachingStyle: 'direct' } as AIRequest;
};

test('the offline Arabic plan for a lesson with candidates carries exactly those values; an English plan carries none', async () => {
  assert.ok(withValues, 'at least one catalog lesson must match a list keyword');
  const ar = await aiService.generateLessonPlan(req(withValues, 'arabic'));
  assert.deepEqual(ar.values, lessonValuesFor(withValues, { lessonId: withValues.id }));
  assert.ok(ar.values!.length >= 1 && ar.values!.length <= 3);
  assert.ok(ar.values!.every(v => v.how.startsWith('سأ')));
  const en = await aiService.generateLessonPlan(req(withValues, 'english'));
  assert.equal(en.values, undefined);
});

test('the live reply is reduced to the candidates (an invented value never reaches the plan)', () => {
  const candidates = lessonValuesFor(withValues!, { lessonId: withValues!.id });
  const out = sanitizePlanValues([{ value: 'قيمة مخترعة', how: 'سأفعل شيئًا.', source: 'list' }, ...candidates], candidates);
  assert.deepEqual(out.map(v => v.value), candidates.map(v => v.value));
});
```

Add the imports at the top of the file with the existing ones. If `withValues` is undefined the list's keywords match no catalog lesson, which is itself a defect in `valuesList.ts`: widen the keywords, do not weaken the test.

- [ ] **Step 8: Run** the new test, `lessonPlanTeacherVoice.test.ts`, `lessonPlanPlainText.test.ts`, and the root `pnpm run typecheck` (check the exit code). Expected: all pass, exit 0.

- [ ] **Step 9: Commit** (named paths).

---

### Task 4: The live prompt, the JSON shape and the route

**Files:**
- Modify: `artifacts/api-server/src/lib/prompts.ts` (`lessonPlanPromptAr` ~l.381; leave `lessonPlanPromptEn` unchanged), `artifacts/api-server/src/routes/generate.ts` (`/generate/lesson-plan` ~l.785)
- Test: `artifacts/api-server/src/lib/__tests__/lessonValuesPrompt.test.ts`

**Interfaces:**
- Consumes: `valuesPromptBlockAr`, `sanitizePlanValues`, `PlanValue` (Task 1); `b.lessonValues` on the request body.
- Produces: the plan JSON gains `"values"` when candidates exist; the route returns only sanitized values.

- [ ] **Step 1: Failing test** `lessonValuesPrompt.test.ts` (run with `OPENAI_API_KEY=dummy node --experimental-strip-types --test src/lib/__tests__/lessonValuesPrompt.test.ts` from `artifacts/api-server`):

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lessonPlanPromptAr } from '../prompts.ts';

const body = (extra: object = {}) => ({ subject: 'الرياضيات', grade: 'العاشر', topic: 'المشتقة', duration: 45, ...extra });

test('without candidates the prompt is byte for byte what it was (no values clause, no values key)', () => {
  const p = lessonPlanPromptAr(body());
  assert.ok(!p.includes('"values"'));
  assert.ok(!p.includes('القيم والاتجاهات'));
});

test('with candidates the prompt names them, tells the model to keep book values verbatim, and asks for "values"', () => {
  const p = lessonPlanPromptAr(body({ lessonValues: [
    { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 },
    { value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' },
  ] }));
  assert.ok(p.includes('الأمانة') && p.includes('التعاون'));
  assert.ok(p.includes('حرفيًا'));
  assert.ok(p.includes('"values"'));
});
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** In `prompts.ts`: `import { valuesPromptBlockAr, type PlanValue } from '@workspace/curriculum/values';` (check that api-server already imports `@workspace/curriculum/...` elsewhere and copy that specifier; if the package is not a dependency of api-server, it is, per CLAUDE.md «shared by app and API»). In `lessonPlanPromptAr`, compute `const valueCandidates: PlanValue[] = Array.isArray(b.lessonValues) ? b.lessonValues.filter(isPlanValue) : [];` (write `isPlanValue` locally: object with string `value`/`how`, `source` 'book'|'list'), insert `${valuesPromptBlockAr(valueCandidates)}` on its own line after `${teacherVoiceAr(b, hasPriorReview)}`, and add to the JSON shape, after the `"homework"` line and before the `ministryRoles` spread: `${valueCandidates.length ? `,\n  "values": [ { "value": "اسم قيمة من القائمة", "how": "سأ… جملة واحدة" } ]` : ""}` — keep the existing `"homework": "..."` line as is and put the new fragment right after it with the template literal so the JSON stays valid when absent.
- [ ] **Step 4:** In `generate.ts`, after `const result = await generateContent(...)`, before `res.json(withMeta(result, grounding))`: read how `result` is shaped (`generateContent` returns the parsed object; confirm by reading its type) and replace `result.values` with `sanitizePlanValues(result.values, candidates)` where `candidates` is the validated `req.body.lessonValues` (same `isPlanValue` filter, exported from a small `lib/lessonValues.ts` so prompt and route share it — create it and move `isPlanValue` there), deleting `values` when the result is empty. English requests (`!isAr`) delete `values`.
- [ ] **Step 5:** Add a route-level test in the same test file for the pure helper `normalizeLessonValues(result, body)` that you factor out of the route (`lib/lessonValues.ts` exports it): invented names dropped, book value words kept, English deletes values. Run both test files and `pnpm --filter @workspace/api-server run build` then the existing `lessonKindPrompts.test.ts`, `lessonTeachingPrompt.test.ts`, `llmGeneratorPromptPin.test.ts`. Expected PASS; the pin test proves a request without `lessonValues` is unchanged.
- [ ] **Step 6:** Commit (named paths).

---

### Task 5: Screen card, edit/delete, exports, Ministry line

**Files:**
- Modify: `artifacts/mobile/components/ui/LessonPlanView.tsx`, `artifacts/mobile/app/ai-tools/lesson-plan.tsx`, `artifacts/mobile/services/exportText.ts` (`formatLessonPlanText`), `artifacts/mobile/services/exportHtml.ts` (`buildLessonPlanHTML`), `artifacts/mobile/services/ministryPlan.ts` + `artifacts/mobile/app/teaching-plans/index.tsx`, `artifacts/mobile/services/locales/ar.ts`, `en.ts`
- Test: `services/__tests__/planValuesExport.test.ts`, extend `generatorScreens`-style source scan in `services/__tests__/planValuesScreen.test.ts`

**Interfaces:**
- Consumes: `PlanValue`, `valueTag` (Task 1), `LessonPlanOutput.values` (Task 3).
- Produces: locale keys `sectionValues` (ar «القيم والاتجاهات», en «Values & Attitudes»), `valuesDelete` (ar «حذف القيمة», en «Remove value»); `MinistryLessonPage.values?: readonly string[]`.

- [ ] **Step 1: Failing export tests** `planValuesExport.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLessonPlanText } from '../exportText.ts';
import { buildLessonPlanHTML } from '../exportHtml.ts';

const base = { title: 't', grade: 'العاشر', subject: 'الرياضيات', duration: 45, objectives: ['a'], materials: ['m'], introduction: 'i', mainActivity: 'm', guidedPractice: 'g', independentPractice: 'p', closure: 'c', assessment: 'a', differentiation: 'd', homework: 'h' };
const values = [
  { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book' as const, page: 42 },
  { value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' as const },
];
const meta = { subject: 'الرياضيات', grade: 'العاشر', duration: 45 };

test('text export prints the section with tags when values exist and nothing when absent', () => {
  const withV = formatLessonPlanText({ ...base, values }, 't', meta, true);
  assert.ok(withV.includes('القيم والاتجاهات'));
  assert.ok(withV.includes('الأمانة') && withV.includes('من الكتاب · ص٤٢'));
  assert.ok(withV.includes('التعاون') && withV.includes('مقترحة'));
  assert.ok(!formatLessonPlanText(base, 't', meta, true).includes('القيم والاتجاهات'));
});

test('print html carries the same lines, black-and-white safe (no colour-only meaning)', () => {
  const html = buildLessonPlanHTML({ ...base, values }, 't', meta, true);
  assert.ok(html.includes('القيم والاتجاهات') && html.includes('من الكتاب · ص٤٢') && html.includes('مقترحة'));
  assert.ok(!buildLessonPlanHTML(base, 't', meta, true).includes('القيم والاتجاهات'));
});
```

- [ ] **Step 2:** Run → FAIL. **Step 3: Implement.**
  - `exportText.ts`: import `valueTag`; after the Objectives block (lesson plan) add
    `if (plan.values?.length) { lines.push(H(isAr ? 'القيم والاتجاهات' : 'Values & Attitudes')); plan.values.forEach(v => lines.push(`• ${v.value} (${valueTag(v, isAr)}): ${v.how}`)); }`.
  - `exportHtml.ts` `buildLessonPlanHTML`: after the objectives `bullets(...)` line add `${plan.values?.length ? bullets(L('القيم والاتجاهات', 'Values & Attitudes'), '🌱', '#0F766E', plan.values.map(v => `${v.value} (${valueTag(v, isAr)}): ${v.how}`)) : ''}`. The tag is text, so black-and-white print keeps the meaning.
  - `ministryPlan.ts`: add `values?: readonly string[]` to `MinistryLessonPage` after `outcomes`; in `buildMinistryPlanDocx` find where `outcomes` is drawn (read it; search `outcomes`) and, when `page.values?.length`, draw one extra labelled line «القيم والاتجاهات: » + `values.join(' · ')` directly under the outcomes in the same style. In `app/teaching-plans/index.tsx` (~l.544, where `pages` are built) set `values: plan.values?.map(v => v.value)` from the plan it already has for that page (read the loop to find the variable).
  - Locale keys in `ar.ts` (next to `sectionDifferentiation`, ~l.1129) and `en.ts` (~l.1080): `sectionValues`, `valuesDelete`.
  - `LessonPlanView.tsx`: a new `Section title={t('sectionValues')} icon="heart-outline"` rendered right after the Materials section when `plan.values?.length`. Each value: name (bold), a small tag text from `valueTag(v, isRTL)` in `colors.mutedForeground` (text, never colour-only), then the `how` as `EditableText` when `onEdit` is set (field key `values` handled below) else `MathParagraph`. When `onEdit` is set each row has a 44-point delete `Pressable` with `aria-label={t('valuesDelete')}`. Edits call `onEdit('values', sanitizePlanValues(next, originalCandidates))` — the screen passes the edited array and the view clamps names to the plan's own existing values: `const clamp = (next: PlanValue[]) => sanitizePlanValues(next, plan.values ?? [])`. Colours only from the `colors` prop; spacing from `SPACE`/`RADIUS`.
  - `lesson-plan.tsx`: read how `onEdit` writes a field into the edited plan and which fields are tracked in `editedFields`; make `values` an accepted `LessonPlanOutput` key there (`SECTION_LABEL_KEY` is `satisfies Record<LessonPlanSection, string>` — do NOT add `values` to `LESSON_PLAN_SECTIONS` unless you also add its skeleton label `sectionValues` there; add it, after `materials`, and conditional like `priorReview` only if you also change `lessonPlanSections()`; simplest correct choice: leave the preview skeleton unchanged and keep `values` out of `LESSON_PLAN_SECTIONS`).
- [ ] **Step 4: Source-scan test** `planValuesScreen.test.ts` reading `components/ui/LessonPlanView.tsx` as text (copy the pattern of `generatorScreens.test.ts`): assert it contains `aria-label`, `valueTag`, no `accessibilityState=`, no `palette`, and contains `sectionValues`.
- [ ] **Step 5: Run:** the two new tests, `exportText.test.ts`, `exportHtml.test.ts`, `ministryPlan.test.ts`, `ariaState.test.ts`, `designScale.test.ts`, `i18nTerminology` test (find with `ls services/__tests__ | grep -i terminolog`), `generatorSummary` tests, and root `pnpm run typecheck`. Expected PASS / exit 0.
- [ ] **Step 6:** Commit (named paths).

---

### Task 6: Registration, status log and closing verification

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `services/locales/{ar,en}.ts` (entry strings), `services/appHelp.ts` (+ `appHelpRules.ts` if the help test needs a rule), `docs/status-log.md` (TOP)
- Test: `services/__tests__/whatsNew.test.ts`, `appHelp.test.ts` (existing pins)

**Interfaces:**
- Consumes: everything above. Produces: nothing downstream.

- [ ] **Step 1: «ما الجديد».** Add at the TOP of `WHATS_NEW` (newest first; date 2026-12-28, re-date if it merges later): `{ id: 'values-in-plans', date: '2026-12-28', roles: ['teacher'], titleKey: 'whatsNewValuesTitle', bodyKey: 'whatsNewValuesBody', route: '/ai-tools/lesson-plan' }` — no `toolId` (not a new tool). Locale text: title «القيم في خطة الدرس», body «تضم خطة الدرس الآن قسم «القيم والاتجاهات»: قيمة إلى ثلاث، مع جملة تبيّن أين تعلّمها في الدرس. ما ظهر معه «من الكتاب» فهو من كتاب الدرس، وما ظهر «مقترحة» فهو اقتراح يمكنك تعديله أو حذفه.» (en equivalent). Run `whatsNew.test.ts`.
- [ ] **Step 2: Help answer.** Read how `howIdeaReplies` was registered on `main` (`git log -S howIdeaReplies --oneline` then `git show` that commit for `appHelp.ts`/`appHelpRules.ts`/test pins) and add «هل أجد القيم في خطة الدرس؟» the same way. Answer: where the card is, what «من الكتاب» and «مقترحة» mean, that the teacher can edit or delete, that plans made from an uploaded file carry none. No «تم التحقق». Run `appHelp.test.ts`.
- [ ] **Step 3: Full verification** (gate every commit on these results, never chain a commit after a test without checking): root `pnpm run typecheck` (exit 0); `cd artifacts/api-server && pnpm build && pnpm test`; `cd artifacts/mobile && pnpm test` (silent 10+ minutes — not a hang); `cd lib/curriculum && pnpm test` and its `verify` script if `package.json` has one; `python3 -X utf8 scripts/test_extract_book_values.py`; `cd artifacts/math-verifier && python -X utf8 test_equations.py`. Record each result.
- [ ] **Step 4: Status log.** Add at the TOP of `docs/status-log.md`: «Values in lesson plans («القيم والاتجاهات») — 2026-12-28»: what shipped; the extractor's real coverage numbers from `report.json` (lessons with book values, pages dropped by reason, maths/chemistry coverage stated plainly, possibly zero); what was and was not verified (no device, no browser/Android/RTL/dark-mode look at the card, Word export of the Ministry line not opened in Word); known limits copied from the spec; callers other than `lesson-plan.tsx` do not send `lessonValues` (list them). Keep both entries when `main` moved, mine first.
- [ ] **Step 5: Commit** (named paths) and report the verification table.

---

## Self-Review (run before handoff)

1. **Spec coverage:** book-first/list-fallback (T1–T2); plan field optional (T3); two paths + parity (T3 offline, T4 live, both through `sanitizePlanValues`; the pinned parity is the shared function plus T4's byte-identical-without-candidates test); on-screen card with delete/edit-`how` only (T5); text, print/PDF and Ministry exports (T5); voice/banned-wording tests (T1, T2, T3 `lessonPlanTeacherVoice`); no schema/API route/env (none touched); «ما الجديد», help, status log (T6); known limits (T6).
2. **Spec deviation to flag:** the spec lists Word and share outputs. This plan covers the plain-text (also used for share), print/PDF HTML, and the Ministry Word form; a separate Word lesson-plan export was not found in the code reading (only the Ministry form and the remedial-plan Word file exist). Task 5's implementer must grep `buildLessonPlan` / `Docx` exporters for the plan and report if one exists; if it does, add the same line there.
3. **Type consistency:** `PlanValue`, `valuesForLesson`, `sanitizePlanValues`, `valuesPromptBlockAr`, `valueTag`, `lessonValuesFor`, `AIRequest.lessonValues`, `LessonPlanOutput.values`, `MinistryLessonPage.values` are spelled the same in every task.
4. **Known open points for the controller:** `valuesList.ts` wording needs the product owner's review before merge (the PR body says so); extractor coverage may be zero for Grade 10 maths and chemistry.
