# Curriculum match card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A quiet «مطابقة المنهج» card on quiz and worksheet results that states facts about what the item was made from (lesson, book/bank vs model questions, offline sample, key terms touched) and never claims the content is verified.

**Architecture:** One pure module (`services/curriculumMatch.ts`) computes plain counts from the result and the frozen generation scope; one presentational card (`components/ui/CurriculumMatchCard.tsx`) draws them; the quiz and worksheet screens mount it after `GroundingNotice`. No API, schema or migration change.

**Tech Stack:** TypeScript, React Native (Expo), `node:test` under the bare runner (no `react-native` in tested modules), `@workspace/curriculum/glossary` for Arabic normalisation.

**Spec:** `docs/superpowers/specs/2027-01-01-curriculum-match-design.md`

## Global Constraints

- The card never says «تم التحقق» / "verified", and shows no score, percentage or pass/fail. It says what was not checked: «فحص شكلي: لا يقيّم صحة المعنى، راجع الأسئلة قبل الاستخدام».
- Banned wording in new copy: «طلاب» (use «طلبة»), exact «اقرأ» (use «اقرَأ»), "Iqraa"/"IQRA", "roster", "guardian", «رمز الصف», «منزلي», "please ".
- Lesson lookups are by lesson id through the scope already on the screen, never by title (CLAUDE.md, "A lesson title does not identify a lesson"). This change does no new lookup: the screens already hold `generated.lesson`.
- Colours come from `useColors()`, never `palette`; coloured text on a card goes through `readableOn(colour, colors.card)`; a shadow/surface comes from `useSurface()` and the surface sets no `overflow: 'hidden'` and no `borderWidth: 1` of its own. `aria-*` props, not `accessibilityState=`. Touch targets ≥ 44.
- `services/curriculumMatch.ts` must import nothing from `react-native`/`expo-*` (the mobile runner is bare `node --test`), and relative imports inside `services/` use explicit `.ts` extensions.
- Mobile tests live in `artifacts/mobile/services/__tests__/`; run one with `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`.
- Edit with the Edit/Write tools only (no `sed -i`, `perl -pi`, or script rewrites of source). Stage named paths only; never `git add -A`/`.`.
- A user-visible change adds a «ما الجديد» entry dated the merge day (Task 3); status-log write-up goes at the TOP of `docs/status-log.md`.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.

## Plan rulings (deviations from the spec's table, made while reading the code)

1. The lesson line shows the lesson title (or scope label) only, not «(grade، subject)»: the screens do not hold one ready name for them and `GroundingNotice` just above already names the lesson. Cost if wrong: add two strings to the card's props.
2. The offline line is decided inside the card with `useLastGeneration()` + `resultFallbackNotice(DEMO_MODE, …)` (the way `AiFallbackNotice` does), not inside the pure module. The pure module therefore takes no provenance input. Cost if wrong: move one boolean into the module.
3. Term matching uses the output language: Arabic terms for an Arabic result, English terms for an English one (English subjects). Cost if wrong: a one-line change in the screens.

---

### Task 1: The pure match module

**Files:**
- Create: `artifacts/mobile/services/curriculumMatch.ts`
- Test: `artifacts/mobile/services/__tests__/curriculumMatch.test.ts`

**Interfaces:**
- Consumes: `bareWords` from `@workspace/curriculum/glossary` (exported: `bareWords(text): string` returns the text with harakat removed, one alef, ى≡ي, ة≡ه, a leading «ال» dropped from each word, padded with one space each side).
- Produces (later tasks rely on these exact names):
  - `type MatchQuestion = { text: string; options?: readonly string[]; fromBank?: boolean; lessonId?: string }`
  - `type MatchScope = 'lesson' | 'wide' | 'none'`
  - `type CurriculumMatch = { scope: MatchScope; total: number; bankCount: number; lessonCount: number; termsTotal: number | null; touched: string[]; untouched: string[] }`
  - `buildCurriculumMatch(input: { questions: readonly MatchQuestion[]; scope: MatchScope; terms: readonly string[] }): CurriculumMatch`
  - `quizMatchQuestions(out: { questions: readonly QuizLike[] }): MatchQuestion[]` and `worksheetMatchQuestions(out: { sections: readonly { questions: readonly WorksheetLike[] }[] }): MatchQuestion[]`, where `QuizLike = { text: string; options?: readonly string[]; fromBank?: boolean; lessonId?: string }` and `WorksheetLike` is the same shape.

- [ ] **Step 1: Write the failing test**

```ts
// artifacts/mobile/services/__tests__/curriculumMatch.test.ts
//
// The curriculum match card (docs/superpowers/specs/2027-01-01-curriculum-match-design.md) states FACTS about a
// generated quiz or worksheet: which lesson it was made for, how many questions came from the book or the bank, and
// how many of the lesson's key terms the text touches. It never scores, and it never says "verified": nothing here
// checks that a question's meaning matches the book. These tests pin the counting, the Arabic term matching (whole
// terms only, harakat / «ال» / ة-ه tolerated), and that a lesson without terms gives null, never "0 of 0".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCurriculumMatch,
  quizMatchQuestions,
  worksheetMatchQuestions,
  type MatchQuestion,
} from '../curriculumMatch.ts';

const q = (text: string, extra: Partial<MatchQuestion> = {}): MatchQuestion => ({ text, ...extra });

test('counts book/bank questions and the total', () => {
  const m = buildCurriculumMatch({
    questions: [q('a', { fromBank: true }), q('b'), q('c', { fromBank: true }), q('d')],
    scope: 'lesson',
    terms: [],
  });
  assert.equal(m.total, 4);
  assert.equal(m.bankCount, 2);
  assert.equal(m.scope, 'lesson');
});

test('a wide paper counts distinct per-question lesson ids', () => {
  const m = buildCurriculumMatch({
    questions: [q('a', { lessonId: 'l1' }), q('b', { lessonId: 'l2' }), q('c', { lessonId: 'l1' }), q('d')],
    scope: 'wide',
    terms: [],
  });
  assert.equal(m.lessonCount, 2);
});

test('a lesson with no terms gives null, never "0 of 0"', () => {
  const m = buildCurriculumMatch({ questions: [q('سؤال')], scope: 'lesson', terms: [] });
  assert.equal(m.termsTotal, null);
  assert.deepEqual(m.touched, []);
  assert.deepEqual(m.untouched, []);
});

test('blank and duplicate terms are ignored', () => {
  const m = buildCurriculumMatch({ questions: [q('الذرة')], scope: 'lesson', terms: ['', '  ', 'الذرة', 'الذرة'] });
  assert.equal(m.termsTotal, 1);
  assert.deepEqual(m.touched, ['الذرة']);
});

test('terms match whole words, tolerating harakat, «ال», ة/ه and hamza forms', () => {
  const m = buildCurriculumMatch({
    questions: [q('ما هي الذَرّة؟'), q('عرّف الأيون', { options: ['إلكترون', 'نواة'] })],
    scope: 'lesson',
    terms: ['ذرة', 'ايون', 'الكترون', 'مول'],
  });
  assert.deepEqual(m.touched.sort(), ['الكترون', 'ايون', 'ذرة'].sort());
  assert.deepEqual(m.untouched, ['مول']);
  assert.equal(m.termsTotal, 4);
});

test('a term does not match inside a longer word', () => {
  const m = buildCurriculumMatch({ questions: [q('المذرّة والتذرية')], scope: 'lesson', terms: ['ذرة'] });
  assert.deepEqual(m.touched, []);
  assert.deepEqual(m.untouched, ['ذرة']);
});

test('a multi-word term matches even when its second word carries «ال»', () => {
  const m = buildCurriculumMatch({
    questions: [q('اذكر خصائص الجدول الدوري')],
    scope: 'lesson',
    terms: ['الجدول الدوري'],
  });
  assert.deepEqual(m.touched, ['الجدول الدوري']);
});

test('English terms match case-insensitively on whole words', () => {
  const m = buildCurriculumMatch({
    questions: [q('Choose the correct Noun.', { options: ['verb', 'adjective'] })],
    scope: 'lesson',
    terms: ['noun', 'verb', 'adverb'],
  });
  assert.deepEqual(m.touched.sort(), ['noun', 'verb']);
  assert.deepEqual(m.untouched, ['adverb']);
});

test('an empty result does not crash and touches nothing', () => {
  const m = buildCurriculumMatch({ questions: [], scope: 'none', terms: ['ذرة'] });
  assert.equal(m.total, 0);
  assert.equal(m.bankCount, 0);
  assert.equal(m.scope, 'none');
  assert.deepEqual(m.touched, []);
});

test('the output has no score-like field', () => {
  const m = buildCurriculumMatch({ questions: [q('a')], scope: 'lesson', terms: ['x'] });
  for (const key of Object.keys(m)) assert.doesNotMatch(key, /score|percent|pass|verified|match(ed)?$/i, key);
});

test('adapters flatten a quiz and a worksheet into match questions', () => {
  const quiz = quizMatchQuestions({
    questions: [{ text: 'q1', options: ['a', 'b'], fromBank: true, lessonId: 'l1' }, { text: 'q2' }],
  });
  assert.deepEqual(quiz, [
    { text: 'q1', options: ['a', 'b'], fromBank: true, lessonId: 'l1' },
    { text: 'q2', options: undefined, fromBank: undefined, lessonId: undefined },
  ]);
  const ws = worksheetMatchQuestions({
    sections: [{ questions: [{ text: 'w1' }, { text: 'w2', fromBank: true }] }, { questions: [{ text: 'w3' }] }],
  });
  assert.deepEqual(ws.map(x => x.text), ['w1', 'w2', 'w3']);
  assert.equal(ws[1].fromBank, true);
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/curriculumMatch.test.ts`
Expected: FAIL (cannot find module `../curriculumMatch.ts`).

- [ ] **Step 3: Write the module**

```ts
// artifacts/mobile/services/curriculumMatch.ts
/**
 * The facts behind the «مطابقة المنهج» card on a generated quiz or worksheet
 * (docs/superpowers/specs/2027-01-01-curriculum-match-design.md).
 *
 * What it does: counts. How many questions came from the book or the bank, how many lessons a wide paper
 * spans, and how many of the lesson's key terms appear in the text.
 *
 * What it does not do: judge. It cannot tell whether a question's meaning matches the book, and it returns no score,
 * no percentage and no pass/fail: a "match" number on a maths paper (Latin symbols against Arabic terms) would call
 * good items weak, and a badge that says "verified" for something nobody verified is the mistake CLAUDE.md warns of.
 *
 * Free of react-native so `node --test` can load it.
 */
import { bareWords } from '@workspace/curriculum/glossary';

export type MatchQuestion = {
  text: string;
  options?: readonly string[];
  /** A question a person wrote or checked (the bank or a book item). */
  fromBank?: boolean;
  /** Set per question on a wide (unit/semester/book) paper. */
  lessonId?: string;
};

/** `lesson`: one lesson was picked. `wide`: a unit/semester/book. `none`: nothing was picked. */
export type MatchScope = 'lesson' | 'wide' | 'none';

export type CurriculumMatch = {
  scope: MatchScope;
  total: number;
  bankCount: number;
  /** Distinct per-question lesson ids (meaningful for `wide`). */
  lessonCount: number;
  /** How many distinct key terms the lesson has, or null when it has none (the card then shows no term line). */
  termsTotal: number | null;
  /** Key terms (as given) that appear in the text, and those that do not. */
  touched: string[];
  untouched: string[];
};

/**
 * One spelling for both sides: Latin lower-cased, punctuation (including «؟» and «،») turned into spaces so a term
 * before a question mark still matches, Arabic via the glossary's normaliser, space-padded. Combining marks are kept
 * through the punctuation step because `bareWords` is what removes the harakat.
 */
function padded(text: string): string {
  return bareWords(text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' '));
}

export function buildCurriculumMatch(input: {
  questions: readonly MatchQuestion[];
  scope: MatchScope;
  terms: readonly string[];
}): CurriculumMatch {
  const { questions, scope } = input;

  const corpus = padded(
    questions.flatMap(x => [x.text, ...(x.options ?? [])]).join(' \n '),
  );

  const seen = new Set<string>();
  const touched: string[] = [];
  const untouched: string[] = [];
  for (const term of input.terms) {
    const trimmed = term.trim();
    if (!trimmed) continue;
    const needle = padded(trimmed);
    if (needle.trim() === '' || seen.has(needle)) continue;
    seen.add(needle);
    (corpus.includes(needle) ? touched : untouched).push(trimmed);
  }

  const lessonIds = new Set<string>();
  for (const x of questions) if (x.lessonId) lessonIds.add(x.lessonId);

  return {
    scope,
    total: questions.length,
    bankCount: questions.filter(x => x.fromBank).length,
    lessonCount: lessonIds.size,
    termsTotal: seen.size === 0 ? null : seen.size,
    touched,
    untouched,
  };
}

type QuestionLike = {
  text: string;
  options?: readonly string[];
  fromBank?: boolean;
  lessonId?: string;
};

const toMatch = (x: QuestionLike): MatchQuestion => ({
  text: x.text,
  options: x.options,
  fromBank: x.fromBank,
  lessonId: x.lessonId,
});

export function quizMatchQuestions(out: { questions: readonly QuestionLike[] }): MatchQuestion[] {
  return out.questions.map(toMatch);
}

export function worksheetMatchQuestions(out: {
  sections: readonly { questions: readonly QuestionLike[] }[];
}): MatchQuestion[] {
  return out.sections.flatMap(s => s.questions.map(toMatch));
}
```

- [ ] **Step 4: Run it to see it pass**

Run: the Step 2 command.
Expected: PASS, all tests. (The test texts deliberately put «؟» and «.» right after a term: punctuation must not block a match.) If the Arabic-variant test (`'ذرة'` vs `'الذَرّة'`) fails, fix the module, not the test: `bareWords` removes harakat and the leading «ال»; `'ذَرّة'` has a shadda (U+0651, inside the harakat range), so it must match `'ذرة'`. If `'إلكترون'` ≠ `'الكترون'` fails, note `bareWords` normalises `إ`→`ا` but `'إلكترون'` begins «إل», not «ال»: `spelled` gives `'الكترون'` and then the leading «ال» is dropped from BOTH the text and the term, so they agree.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/curriculumMatch.ts artifacts/mobile/services/__tests__/curriculumMatch.test.ts
git diff --cached --stat
git commit -m "Curriculum match: the pure counting module

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 2: The card, the copy, and the two screens

**Files:**
- Create: `artifacts/mobile/components/ui/CurriculumMatchCard.tsx`
- Modify: `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts` (keys beside `notGroundedTitle`)
- Modify: `artifacts/mobile/app/ai-tools/quiz.tsx` (mount after `GroundingNotice`, ~line 811-823)
- Modify: `artifacts/mobile/app/ai-tools/worksheet.tsx` (mount after `GroundingNotice`, ~line 1065-1079)
- Test: `artifacts/mobile/services/__tests__/curriculumMatchScreens.test.ts`

**Interfaces:**
- Consumes (Task 1): `buildCurriculumMatch`, `quizMatchQuestions`, `worksheetMatchQuestions`, `type CurriculumMatch`, `type MatchScope`.
- Also consumes existing: `useLastGeneration` (`@/components/ui/AiSourceBadge`), `resultFallbackNotice`, `AiGenerationKind` (`@/services/ai/aiProvenance`), `DEMO_MODE` (`@/services/ai/demoMode`), `useLanguage` (`@/context/LanguageContext`: `t`, `isRTL`), `useColors` (`@/hooks/useColors`), `useSurface` (`@/components/ui/Surface`), `readableOn` (`@/services/readableColor`), `SPACE`, `TYPE` (`@/constants/theme`), `PressableScale` (`@/components/ui`).
- Produces: `<CurriculumMatchCard match lessonLabel kinds />` where `match: CurriculumMatch`, `lessonLabel: string | null`, `kinds: readonly AiGenerationKind[]`.

- [ ] **Step 1: Locale keys.** In `services/locales/ar.ts` add after the `notGroundedHint` line (find it next to `notGroundedTitle`, ~line 1226):

```ts
  cmTitle: 'مطابقة المنهج',
  cmLesson: (lesson: string) => `أُعدّ لدرس: ${lesson}`,
  cmWide: (n: number) => `عدد الدروس في الورقة: ${n}`,
  cmNoLesson: 'لم يُربط بدرس محدد',
  cmBank: (k: number, n: number) => `من الكتاب أو بنك الأسئلة: ${k} من ${n}`,
  cmSample: 'نسخة تجريبية بلا ذكاء اصطناعي',
  cmTerms: (a: number, b: number) => `مصطلحات الدرس المذكورة: ${a} من ${b}`,
  cmTermsUsed: 'وردت',
  cmTermsNot: 'لم ترد',
  cmFooter: 'فحص شكلي: لا يقيّم صحة المعنى، راجع الأسئلة قبل الاستخدام.',
  cmMore: 'التفاصيل',
  cmLess: 'إخفاء التفاصيل',
```

and in `services/locales/en.ts`, beside `notGroundedTitle`:

```ts
  cmTitle: 'Curriculum match',
  cmLesson: (lesson: string) => `Made for lesson: ${lesson}`,
  cmWide: (n: number) => `Lessons in this paper: ${n}`,
  cmNoLesson: 'Not tied to a specific lesson',
  cmBank: (k: number, n: number) => `From the book or question bank: ${k} of ${n}`,
  cmSample: 'Offline sample, no AI',
  cmTerms: (a: number, b: number) => `Lesson key terms mentioned: ${a} of ${b}`,
  cmTermsUsed: 'Mentioned',
  cmTermsNot: 'Not mentioned',
  cmFooter: 'A form check: it does not judge whether the meaning is right. Read the questions before using them.',
  cmMore: 'Details',
  cmLess: 'Hide details',
```

The key names must not already exist in either file (grep `cmTitle` first) and both files must carry the same key set (the translations test checks).

- [ ] **Step 2: Write the failing source-scan test**

```ts
// artifacts/mobile/services/__tests__/curriculumMatchScreens.test.ts
//
// The match card is mounted on the quiz and worksheet result screens and must stay a FACTS card: no «تم التحقق»,
// no score, colours only from useColors, and it sits right after the grounding notice. The bare `node --test`
// runner cannot load react-native, so the screens and the component are pinned by reading their source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import translations from '../i18n.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const code = (src: string) => src.split('\n').filter(l => !/^\s*(\/\/|\/?\*)/.test(l)).join('\n');

const CARD = read('components', 'ui', 'CurriculumMatchCard.tsx');
const QUIZ = read('app', 'ai-tools', 'quiz.tsx');
const WORKSHEET = read('app', 'ai-tools', 'worksheet.tsx');

const KEYS = ['cmTitle', 'cmLesson', 'cmWide', 'cmNoLesson', 'cmBank', 'cmSample', 'cmTerms', 'cmTermsUsed', 'cmTermsNot', 'cmFooter', 'cmMore', 'cmLess'];

test('both screens mount the card right after the grounding notice', () => {
  for (const [name, src] of [['quiz', QUIZ], ['worksheet', WORKSHEET]] as const) {
    assert.match(src, /import \{ CurriculumMatchCard \} from '@\/components\/ui\/CurriculumMatchCard'/, name);
    const notice = src.indexOf('<GroundingNotice');
    const card = src.indexOf('<CurriculumMatchCard');
    assert.ok(notice > -1 && card > notice, `${name}: the card must come after GroundingNotice`);
    assert.equal(src.split('<CurriculumMatchCard').length - 1, 1, `${name}: mounted once`);
    // Between the notice and the card there is nothing but the notice's own props: same block.
    assert.ok(card - notice < 900, `${name}: card is next to the notice`);
  }
});

test('each screen builds the match from its own result with the right adapter and the output language', () => {
  assert.match(QUIZ, /quizMatchQuestions\(result\)/);
  assert.match(WORKSHEET, /worksheetMatchQuestions\(result\)/);
  for (const src of [QUIZ, WORKSHEET]) {
    assert.match(src, /buildCurriculumMatch\(/);
    assert.match(src, /outLang === 'ar' \? k\.ar : k\.en/);
    assert.match(src, /wideFrozen \? 'wide'/);
  }
  assert.match(QUIZ, /kinds=\{\['quiz'\]\}/);
  assert.match(WORKSHEET, /kinds=\{\['worksheet', 'homework'\]\}/);
});

test('the card says only facts: no verified wording, no score, no percent', () => {
  const src = code(CARD);
  assert.doesNotMatch(src, /تم التحقق|verified|score|percent|%/i);
  for (const lang of ['ar', 'en'] as const) {
    for (const k of KEYS) {
      const v = (translations as Record<string, Record<string, unknown>>)[lang][k];
      assert.ok(v !== undefined, `${lang}.${k} exists`);
      const text = typeof v === 'function' ? (v as (...a: number[]) => string)(1, 2) : String(v);
      assert.doesNotMatch(text, /تم التحقق|verified|طلاب|اقرأ|Iqraa|منزلي|please /i, `${lang}.${k}`);
    }
  }
});

test('the footer says the meaning is not checked', () => {
  const t = translations as Record<string, Record<string, unknown>>;
  assert.match(String(t.ar.cmFooter), /لا يقيّم صحة المعنى/);
  assert.match(String(t.en.cmFooter), /does not judge whether the meaning is right/);
  assert.match(code(CARD), /t\('cmFooter'\)/);
});

test('the card follows the design rules: useColors, no palette, aria state, 44pt toggle, readableOn on warnings', () => {
  const src = code(CARD);
  assert.match(src, /useColors\(\)/);
  assert.doesNotMatch(src, /\bpalette\b/);
  assert.doesNotMatch(src, /accessibilityState=/);
  assert.match(src, /aria-expanded=\{open\}/);
  assert.match(src, /minHeight: 44/);
  assert.match(src, /readableOn\(colors\.warning, colors\.card\)/);
  assert.doesNotMatch(src, /overflow: 'hidden'/);
});

test('the offline line is decided like AiFallbackNotice does, inside the card', () => {
  const src = code(CARD);
  assert.match(src, /useLastGeneration\(\)/);
  assert.match(src, /resultFallbackNotice\(DEMO_MODE, last, kinds\)/);
});
```

- [ ] **Step 3: Run it to see it fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/curriculumMatchScreens.test.ts`
Expected: FAIL (the component file does not exist).

- [ ] **Step 4: Write the card**

Read `components/ui/GroundingNotice.tsx` and `components/ui/AiFallbackNotice.tsx` first for the house style (they use `StyleSheet`, `TYPE`, `SPACE`). If a token used below (`SPACE.md`, `TYPE.caption`…) does not exist in `constants/theme.ts`, use the nearest real one and list the change in your report. `PressableScale` is in `@/components/ui` (check its export and props: it takes `onPress` and style like `Pressable`).

```tsx
// artifacts/mobile/components/ui/CurriculumMatchCard.tsx
/**
 * «مطابقة المنهج» — facts about what a generated quiz or worksheet was made from
 * (docs/superpowers/specs/2027-01-01-curriculum-match-design.md).
 *
 * Deliberately a FACTS card: the lesson, how many questions came from the book or bank, whether this is the offline
 * sample, and how many of the lesson's key terms appear. It shows no score and never says a thing is verified; its
 * footer says the meaning was not checked. The numbers come from `buildCurriculumMatch` (pure, tested).
 *
 * Collapsed to its first two lines, expands on tap. Only the offline and no-lesson lines use the warning colour.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from '@/components/ui';
import { useSurface } from '@/components/ui/Surface';
import { useLastGeneration } from '@/components/ui/AiSourceBadge';
import { DEMO_MODE } from '@/services/ai/demoMode';
import { type AiGenerationKind, resultFallbackNotice } from '@/services/ai/aiProvenance';
import { type CurriculumMatch } from '@/services/curriculumMatch';
import { readableOn } from '@/services/readableColor';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { SPACE, TYPE } from '@/constants/theme';

type Props = {
  match: CurriculumMatch;
  /** The lesson's title in the result's language, or a wide scope's label; null when nothing was picked. */
  lessonLabel: string | null;
  /** The generation kinds this screen makes (same meaning as in `AiFallbackNotice`). */
  kinds: readonly AiGenerationKind[];
};

type Line = { key: string; text: string; warn?: boolean };

export function CurriculumMatchCard({ match, lessonLabel, kinds }: Props) {
  const { t, isRTL } = useLanguage();
  const colors = useColors();
  const surface = useSurface();
  const last = useLastGeneration();
  const [open, setOpen] = useState(false);

  const sample = DEMO_MODE || resultFallbackNotice(DEMO_MODE, last, kinds) !== null;
  const align = isRTL ? 'right' : 'left';

  const lines: Line[] = [];
  if (match.scope === 'lesson' && lessonLabel) lines.push({ key: 'lesson', text: t('cmLesson', lessonLabel) });
  else if (match.scope === 'wide') lines.push({ key: 'wide', text: t('cmWide', match.lessonCount) });
  else lines.push({ key: 'none', text: t('cmNoLesson'), warn: true });
  if (match.total > 0) lines.push({ key: 'bank', text: t('cmBank', match.bankCount, match.total) });
  if (sample) lines.push({ key: 'sample', text: t('cmSample'), warn: true });
  if (match.termsTotal !== null) {
    lines.push({ key: 'terms', text: t('cmTerms', match.touched.length, match.termsTotal) });
  }

  const shown = open ? lines : lines.slice(0, 2);
  const hasMore = lines.length > 2 || match.termsTotal !== null;
  const warnText = readableOn(colors.warning, colors.card);

  return (
    <View style={[styles.wrap, surface, { backgroundColor: colors.card }]}>
      <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('cmTitle')}</Text>
      {shown.map(l => (
        <Text
          key={l.key}
          style={[styles.line, { color: l.warn ? warnText : colors.foreground, textAlign: align }]}
        >
          {l.text}
        </Text>
      ))}
      {open && match.termsTotal !== null && (
        <View style={{ gap: 2 }}>
          {match.touched.length > 0 && (
            <Text style={[styles.detail, { color: colors.mutedForeground, textAlign: align }]}>
              {t('cmTermsUsed')}: {match.touched.join('، ')}
            </Text>
          )}
          {match.untouched.length > 0 && (
            <Text style={[styles.detail, { color: colors.mutedForeground, textAlign: align }]}>
              {t('cmTermsNot')}: {match.untouched.join('، ')}
            </Text>
          )}
        </View>
      )}
      <Text style={[styles.detail, { color: colors.mutedForeground, textAlign: align }]}>{t('cmFooter')}</Text>
      {hasMore && (
        <PressableScale
          onPress={() => setOpen(o => !o)}
          role="button"
          aria-expanded={open}
          aria-label={open ? t('cmLess') : t('cmMore')}
          style={[styles.toggle, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <Text style={[styles.toggleText, { color: readableOn(colors.primary, colors.card) }]}>
            {open ? t('cmLess') : t('cmMore')}
          </Text>
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={readableOn(colors.primary, colors.card)}
          />
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: SPACE.md, borderRadius: 12, gap: 4, marginTop: SPACE.sm },
  title: { fontSize: TYPE.body, fontWeight: '700' },
  line: { fontSize: TYPE.caption, lineHeight: 20 },
  detail: { fontSize: TYPE.caption, lineHeight: 18 },
  toggle: { minHeight: 44, alignItems: 'center', gap: 6 },
  toggleText: { fontSize: TYPE.caption, fontWeight: '600' },
});
```

Notes for the implementer: the footer is shown always (collapsed too), as the spec says; the toggle only reveals the lines past the second and the term lists. If `TYPE.body`/`TYPE.caption`/`SPACE.md`/`SPACE.sm` are not real token names in `constants/theme.ts`, use the real ones.

- [ ] **Step 5: Mount it in the quiz screen.** In `app/ai-tools/quiz.tsx`: add imports near the `GroundingNotice` import (~line 47):

```tsx
import { CurriculumMatchCard } from '@/components/ui/CurriculumMatchCard';
import { buildCurriculumMatch, quizMatchQuestions } from '@/services/curriculumMatch';
```

and right after the closing `/>` of `<GroundingNotice …/>` (and before `{curriculumGrounded && (<BookFiguresPanel`), add:

```tsx
          <CurriculumMatchCard
            match={buildCurriculumMatch({
              questions: quizMatchQuestions(result),
              scope: wideFrozen ? 'wide' : generated?.lesson ? 'lesson' : 'none',
              terms: generated?.lesson?.keyTerms.map(k => (outLang === 'ar' ? k.ar : k.en)) ?? [],
            })}
            lessonLabel={groundedLesson}
            kinds={['quiz']}
          />
```

Use the exact variable names that the neighbouring `GroundingNotice` uses (`result`, `generated`, `wideFrozen`, `groundedLesson`, `outLang`: confirm each exists in scope with `grep -n`). Do the same in `app/ai-tools/worksheet.tsx` with `worksheetMatchQuestions(result)` and `kinds={['worksheet', 'homework']}`.

- [ ] **Step 6: Run the tests**

Run: `curriculumMatchScreens`, `curriculumMatch`, `i18nTerminology`, `designScale`, `iconSystem`, `generatorScreens` and the translations/locale-parity test (list `services/__tests__` for the exact name: `grep -l "locales" services/__tests__/*.test.ts | head`), then root `pnpm run typecheck` (check the exit code).
Expected: all pass, typecheck exit 0. `generatorScreens.test.ts` pins the generator screens' invariants: if it fails on the new JSX, fix the card/mount, never the pin.

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/components/ui/CurriculumMatchCard.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/app/ai-tools/quiz.tsx artifacts/mobile/app/ai-tools/worksheet.tsx artifacts/mobile/services/__tests__/curriculumMatchScreens.test.ts
git diff --cached --stat
git commit -m "Curriculum match card on quiz and worksheet results

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 3: «ما الجديد», the write-up and the gate

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (one entry at the top of `WHATS_NEW`)
- Modify: `artifacts/mobile/services/locales/ar.ts`, `en.ts` (two keys each, beside `whatsNewAppraisalTitle`/`…Body` or the newest `whatsNew*` keys)
- Modify: `docs/status-log.md` (a section at the TOP, directly under the header)

**Interfaces:**
- Consumes: nothing new. Produces: the entry id `curriculum-match-card`.

- [ ] **Step 1: Locale keys.** ar:

```ts
  whatsNewMatchTitle: 'بطاقة «مطابقة المنهج» في الاختبارات وأوراق العمل',
  whatsNewMatchBody: 'تحت كل اختبار أو ورقة عمل تجدون الآن بطاقة تقول لأي درس أُعدّت المادة، وكم سؤالًا جاء من الكتاب أو بنك الأسئلة، وكم من مصطلحات الدرس ورد فيها. هي فحص شكلي ولا تقيّم صحة المعنى، فراجعوا الأسئلة قبل استخدامها.',
```

en:

```ts
  whatsNewMatchTitle: 'A «Curriculum match» card on quizzes and worksheets',
  whatsNewMatchBody: 'Under every quiz or worksheet there is now a card saying which lesson it was made for, how many questions came from the book or question bank, and how many of the lesson\'s key terms appear. It is a form check and does not judge whether the meaning is right, so read the questions before using them.',
```

- [ ] **Step 2: The entry.** Read the top of `WHATS_NEW` in `services/whatsNew.ts` (newest first) and add as the new first element, dated the merge day (today's date when you write it; the controller re-dates at merge if needed):

```ts
  {
    id: 'curriculum-match-card',
    // The day it merges: re-date it if the merge is another day.
    date: '2027-01-01',
    roles: ['teacher'],
    titleKey: 'whatsNewMatchTitle',
    bodyKey: 'whatsNewMatchBody',
    route: '/ai-tools/quiz',
  },
```

Run `whatsNew.test.ts` (checks keys, date, and that the route may be opened by `teacher`). If it says the date must not precede the newest entry, use the newest existing date or later.

- [ ] **Step 3: The write-up.** At the TOP of `docs/status-log.md` (under the header paragraph, above the newest section) add a section «## Curriculum match card on quizzes and worksheets — {date}». Content, honestly: built (pure module + card + both screens + «ما الجديد»), what it checks (lesson id, book/bank count, offline sample, key-term touch counts), what it does NOT check (meaning, answer correctness, wording against the book), that no score/«تم التحقق» is shown, that lesson plans/slides/homework/activities have no card yet, the three plan rulings, and under **Verified** ONLY the commands you actually ran with counts; under **Not verified** say the card has not been seen in a browser, on a device, in RTL, in dark mode, or on phone vs desktop, and that the Arabic copy is a draft for the owner to read.

- [ ] **Step 4: The gate.** From `/home/user/wt-match` (a fresh worktree: if `node_modules` is missing, run a full `pnpm install` and `tsc --build` at the root first, per CLAUDE.md): root `pnpm run typecheck` (check the exit code); `cd artifacts/mobile && pnpm test` (silent for 10+ minutes: run in the background redirected to a file in the scratchpad and check in bounded waits); `cd lib/curriculum && pnpm test` and its `verify` script. The api-server is untouched: do not run its suite. Record each command, exit code and counts in the report. A failure caused by Tasks 1-2: report it; a failure unrelated and flaky: re-run that file once and say so; never skip or weaken a test.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md
git diff --cached --stat
git commit -m "Curriculum match card: ما الجديد entry and write-up

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```
