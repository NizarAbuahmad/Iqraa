# «ملخص الدرس» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A student revision screen derived from the approved «شرح الدرس», with a self-test drawn from book items and the question bank, a one-route availability check, and a library tile that lists the lessons that have one.

**Architecture:** Pure card builder over the existing `lesson-teaching` artifact (no new AI call, no new approval queue) + a pure self-test picker over `takeBookItem` / `takeConcreteMath` / `takeConcreteChem` + one student GET on the existing guarded `/student/lesson-explanation` prefix. Two new screens under `/curriculum`, which students may already open.

**Tech Stack:** Express + Drizzle (api-server), Expo Router / React Native (mobile), `node --test` with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-11-lesson-summary-design.md`

## Global Constraints

- Branch `claude/upbeat-meitner-86ut3x` (draft PR #1688). Stage **named paths only**, never `git add -A` or `.`. No `sed -i` / `perl -pi` on source: use the Edit tool.
- Extensionless relative imports break under bare `node --test`: every relative import in a file a test loads ends in `.ts`.
- New mobile tests live in `artifacts/mobile/services/__tests__/` or they never run. New api-server tests live in `src/**/__tests__/`.
- The student routes must not import generation, budget or OpenAI code (`studentLessonExplanation.test.ts` scans for it).
- No screen text says «تم التحقق». A generated bank question is labelled «تمرين مولَّد» and never verified.
- Carry the KB lesson id; never re-derive a lesson from its title. Pass the KB lesson itself to the bank wrappers so they resolve its own subject.
- Arabic is the product language, UI is RTL-first. Latin maths stays Latin and goes through `isolateForeignRuns`. Latin product name is «Iqrra», never «Iqraa».
- A screen draws colours from `useColors()` and never imports `palette`. Icons are `<Ionicons>` at sizes 14/16/20/24. Touch targets are at least 44 pt. Disclosure buttons carry `aria-expanded`.
- Do not add a `KeyboardAvoidingView`; none of these screens has an input.
- Same-day merge rule: the «ما الجديد» entry is dated the day it merges.

## File Structure

| File | Responsibility |
| --- | --- |
| `artifacts/api-server/src/lib/lessonExplanation.ts` (modify) | add pure `parseLessonIds` |
| `artifacts/api-server/src/lib/lessonExplanationStore.ts` (modify) | add `readAvailableLessonRefs` |
| `artifacts/api-server/src/routes/studentLessonExplanation.ts` (modify) | add `GET /student/lesson-explanation` |
| `artifacts/mobile/services/lessonSummaryCards.ts` (create) | pure: `LessonTeachingOutput` → summary cards |
| `artifacts/mobile/services/lessonSelfTest.ts` (create) | pure: KB lesson → up to 3 labelled self-test items |
| `artifacts/mobile/services/lessonSummaryList.ts` (create) | pure: `chunkIds`, `buildSummaryRows` |
| `artifacts/mobile/services/lessonExplanation.ts` (modify) | add `getAvailableLessonIds` |
| `artifacts/mobile/components/ui/LessonSummaryButton.tsx` (create) | the lesson-page button |
| `artifacts/mobile/app/curriculum/lesson-summary.tsx` (create) | the summary screen |
| `artifacts/mobile/app/curriculum/summaries.tsx` (create) | the list screen |
| `artifacts/mobile/app/curriculum/resources.tsx`, `lesson-detail.tsx`, `app/_layout.tsx` (modify) | tile, button, two `Stack.Screen`s |
| `artifacts/mobile/services/locales/ar.ts`, `en.ts` (modify) | strings |
| `artifacts/mobile/services/whatsNew.ts` (modify) | one entry |

---

### Task 1: Availability route

**Files:**
- Modify: `artifacts/api-server/src/lib/lessonExplanation.ts` (append after `parseLanguage`)
- Modify: `artifacts/api-server/src/lib/lessonExplanationStore.ts` (append)
- Modify: `artifacts/api-server/src/routes/studentLessonExplanation.ts` (add the route and its import)
- Create: `artifacts/api-server/src/lib/__tests__/lessonExplanationAvailability.test.ts`
- Modify: `artifacts/api-server/src/routes/__tests__/studentLessonExplanation.test.ts` (extend the store scan)
- Modify: `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (one more 401 assertion)

**Interfaces:**
- Produces: `parseLessonIds(value: unknown): string[] | null` and `MAX_AVAILABILITY_IDS = 100` (lib); `readAvailableLessonRefs(lessonRefs: readonly string[], language: "arabic" | "english"): Promise<string[]>` (store); HTTP `GET /student/lesson-explanation?lessonIds=a,b,c&language=arabic|english` → `200 { available: string[] }`, `400` for a bad list, `401/403` from the guard.

- [ ] **Step 1: Write the failing test**

Create `artifacts/api-server/src/lib/__tests__/lessonExplanationAvailability.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_AVAILABILITY_IDS, parseLessonIds } from "../lessonExplanation.ts";

describe("parseLessonIds", () => {
  it("splits, trims and de-duplicates a comma list", () => {
    assert.deepEqual(parseLessonIds("kbl-a, kbl-b ,kbl-a"), ["kbl-a", "kbl-b"]);
  });

  it("refuses an absent, empty or non-string value", () => {
    for (const bad of [undefined, null, "", " , ,", 42, ["kbl-a"]]) {
      assert.equal(parseLessonIds(bad), null, String(bad));
    }
  });

  it("refuses one id that is not a lesson ref, whole", () => {
    assert.equal(parseLessonIds("kbl-a,bad id"), null);
    assert.equal(parseLessonIds("kbl-a,../x"), null);
  });

  it("accepts exactly the cap and refuses one more", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `kbl-${i}`).join(",");
    assert.equal(parseLessonIds(ids(MAX_AVAILABILITY_IDS))?.length, MAX_AVAILABILITY_IDS);
    assert.equal(parseLessonIds(ids(MAX_AVAILABILITY_IDS + 1)), null);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/lessonExplanationAvailability.test.ts`
Expected: FAIL — `parseLessonIds` / `MAX_AVAILABILITY_IDS` is not exported.

- [ ] **Step 3: Implement the pure parser**

Append to `artifacts/api-server/src/lib/lessonExplanation.ts`:

```ts
/** The most lessons one availability check may ask about. */
export const MAX_AVAILABILITY_IDS = 100;

/**
 * `?lessonIds=a,b,c` as a de-duplicated list of lesson refs, or null when the
 * value is absent, empty, over the cap, or holds anything that is not a ref.
 * One bad id refuses the whole list: a caller that sends a malformed id has a bug.
 */
export function parseLessonIds(value: unknown): string[] | null {
  if (typeof value !== "string") return null;
  const ids = [...new Set(value.split(",").map(s => s.trim()).filter(s => s.length > 0))];
  if (ids.length === 0 || ids.length > MAX_AVAILABILITY_IDS) return null;
  return ids.every(isLessonRef) ? ids : null;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: the same command. Expected: PASS (4 tests).

- [ ] **Step 5: Extend the store scan test (failing first)**

In `artifacts/api-server/src/routes/__tests__/studentLessonExplanation.test.ts`, change the loop list in the last test from `["readApprovedExplanations", "isStudentVisibleExplanation"]` to `["readApprovedExplanations", "isStudentVisibleExplanation", "readAvailableLessonRefs"]`.

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/routes/__tests__/studentLessonExplanation.test.ts`
Expected: FAIL — `readAvailableLessonRefs not found in the store`.

- [ ] **Step 6: Add the store function**

Append to `artifacts/api-server/src/lib/lessonExplanationStore.ts`:

```ts
/**
 * Which of these lesson refs have a live, approved explanation in this
 * language. One query for the whole list, so the library's lesson list does
 * not probe lesson by lesson. Same three filters as the other student reads.
 */
export async function readAvailableLessonRefs(
  lessonRefs: readonly string[],
  language: "arabic" | "english",
): Promise<string[]> {
  const { db, aiArtifacts } = await import("@workspace/db");
  const { and, eq, inArray, isNotNull, isNull } = await import("drizzle-orm");
  const rows = await db
    .selectDistinct({ lessonRef: aiArtifacts.lessonRef })
    .from(aiArtifacts)
    .where(
      and(
        eq(aiArtifacts.kind, "lesson-teaching"),
        eq(aiArtifacts.language, language),
        inArray(aiArtifacts.lessonRef, [...lessonRefs]),
        isNull(aiArtifacts.retiredAt),
        isNotNull(aiArtifacts.studentApprovedAt),
      ),
    );
  return rows.map(r => r.lessonRef).filter((r): r is string => typeof r === "string");
}
```

Run the scan test again. Expected: PASS.

- [ ] **Step 7: Add the route**

In `artifacts/api-server/src/routes/studentLessonExplanation.ts`: add `parseLessonIds` to the import from `../lib/lessonExplanation.ts` and `readAvailableLessonRefs` to the import from `../lib/lessonExplanationStore.ts`; then add this above the `GET .../:lessonId` handler (a path with no segment never meets `/:lessonId`):

```ts
/**
 * GET /student/lesson-explanation?lessonIds=a,b,c&language=arabic|english
 *
 * Which of up to 100 lessons have an approved explanation, for the library's
 * summaries list. Same guard as the rest of this prefix (the `router.use` above).
 */
router.get("/student/lesson-explanation", async (req: AuthenticatedRequest, res) => {
  const ids = parseLessonIds(one(req.query["lessonIds"] as string | undefined));
  if (!ids) {
    res.status(400).json({ error: "lessonIds must be 1 to 100 lesson ids, comma-separated." });
    return;
  }
  try {
    const available = await readAvailableLessonRefs(ids, parseLanguage(one(req.query["language"] as string | undefined)));
    res.json({ available });
  } catch (err) {
    logger.error({ err }, "student lesson-explanation availability failed");
    res.status(500).json({ error: "Failed to check the lessons." });
  }
});
```

- [ ] **Step 8: Guard assertion**

In `mountOrder.test.ts`, inside `"guards the student lesson-explanation routes and the approval route"`, after the `read` assertion add:

```ts
    const available = await fetch(`${base}/student/lesson-explanation?lessonIds=kbl-x`);
    assert.equal(available.status, 401);
```

- [ ] **Step 9: Build and run the api-server suite**

Run: `cd artifacts/api-server && pnpm build && pnpm test && pnpm typecheck`
Expected: all pass. (The mount-order suite boots the built bundle, so build first.)

- [ ] **Step 10: Commit**

```bash
git add artifacts/api-server/src/lib/lessonExplanation.ts artifacts/api-server/src/lib/lessonExplanationStore.ts artifacts/api-server/src/routes/studentLessonExplanation.ts artifacts/api-server/src/lib/__tests__/lessonExplanationAvailability.test.ts artifacts/api-server/src/routes/__tests__/studentLessonExplanation.test.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts
git diff --cached --stat
git commit -m "feat(api): student availability check for approved lesson explanations"
```

---

### Task 2: Summary cards and list helpers (pure)

**Files:**
- Create: `artifacts/mobile/services/lessonSummaryCards.ts`
- Create: `artifacts/mobile/services/lessonSummaryList.ts`
- Test: `artifacts/mobile/services/__tests__/lessonSummaryCards.test.ts`, `artifacts/mobile/services/__tests__/lessonSummaryList.test.ts`

**Interfaces:**
- Consumes: `stripMarker`, `realAnswer` (already exported from `lessonExplanationCards.ts`); `LessonTeachingOutput` (type, `services/ai/AIService.ts`).
- Produces:
  - `SummaryCard = { kind: 'know'; items: { title: string; point: string }[] } | { kind: 'example'; problem: string; steps: string[]; answer: string } | { kind: 'mistakes'; items: string[] }`
  - `MAX_CONCEPTS = 4`, `buildSummaryCards(content: LessonTeachingOutput | null | undefined): SummaryCard[]`
  - `chunkIds(ids: readonly string[], size?: number): string[][]` (default 100)
  - `SummaryRow = { id: string; title: string; available: boolean }`, `buildSummaryRows(lessons: readonly { id: string; titleAr: string; titleEn: string }[], available: ReadonlySet<string>, lang: 'ar' | 'en'): SummaryRow[]`

- [ ] **Step 1: Write the failing card tests**

Create `artifacts/mobile/services/__tests__/lessonSummaryCards.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummaryCards, MAX_CONCEPTS } from '../lessonSummaryCards.ts';

const full = {
  hook: { question: 'سؤال افتتاحي' },
  concepts: [
    { title: 'المول وحدة عدّ', points: ['• المول = 6.022×10²³ جسيمًا', 'مثال: 12 g'], misconception: 'المول ليس كتلة' },
    { title: 'الكتلة المولية', points: [' ', '1. كتلة مول واحد بالغرام'], misconception: 'المول ليس كتلة' },
    { title: 'مفهوم بلا نقاط', points: [' '] },
  ],
  workedExample: { problem: 'كم مولًا في 24 g من الكربون؟', steps: ['n = m / M', '- 3x = 6'], answer: '2 mol' },
  practice: { problem: 'كم مولًا في 36 g؟', hint: 'اقسم على 12', answer: '3 mol' },
  mistake: { claim: 'ادّعاء خاطئ', answer: 'تصحيح' },
};

test('know, example and mistakes, in that order — no hook, practice or mistake card', () => {
  const cards = buildSummaryCards(full);
  assert.deepEqual(cards.map(c => c.kind), ['know', 'example', 'mistakes']);
});

test('know takes each concept\'s title and its first usable point, markers stripped', () => {
  const [know] = buildSummaryCards(full);
  assert.deepEqual(know, {
    kind: 'know',
    items: [
      { title: 'المول وحدة عدّ', point: 'المول = 6.022×10²³ جسيمًا' },
      { title: 'الكتلة المولية', point: 'كتلة مول واحد بالغرام' },
    ],
  });
});

test('a concept with no usable point is left out, and at most MAX_CONCEPTS are kept', () => {
  const many = { concepts: Array.from({ length: 7 }, (_, i) => ({ title: `مفهوم ${i}`, points: [`نقطة ${i}`] })) };
  const [know] = buildSummaryCards(many);
  assert.equal(know!.kind, 'know');
  assert.equal((know as { items: unknown[] }).items.length, MAX_CONCEPTS);
});

test('the example keeps maths that merely starts with a dash', () => {
  const example = buildSummaryCards(full).find(c => c.kind === 'example')!;
  assert.deepEqual(example, {
    kind: 'example',
    problem: 'كم مولًا في 24 g من الكربون؟',
    steps: ['n = m / M', '- 3x = 6'],
    answer: '2 mol',
  });
});

test('an example whose answer is only a placeholder is dropped', () => {
  for (const answer of ['—', ' - ', '…', '؟']) {
    const cards = buildSummaryCards({ ...full, workedExample: { ...full.workedExample, answer } });
    assert.equal(cards.some(c => c.kind === 'example'), false, answer);
  }
});

test('misconceptions are de-duplicated and blanks dropped', () => {
  const mistakes = buildSummaryCards(full).find(c => c.kind === 'mistakes')!;
  assert.deepEqual(mistakes, { kind: 'mistakes', items: ['المول ليس كتلة'] });
});

test('nothing usable gives no cards, and a hostile value does not throw', () => {
  assert.deepEqual(buildSummaryCards(null), []);
  assert.deepEqual(buildSummaryCards(undefined), []);
  assert.deepEqual(buildSummaryCards({}), []);
  assert.deepEqual(buildSummaryCards({ concepts: 'x' as never, workedExample: 7 as never }), []);
});
```

Create `artifacts/mobile/services/__tests__/lessonSummaryList.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummaryRows, chunkIds } from '../lessonSummaryList.ts';

test('chunkIds splits into parts of at most the size and keeps order', () => {
  const ids = Array.from({ length: 250 }, (_, i) => `kbl-${i}`);
  const parts = chunkIds(ids);
  assert.deepEqual(parts.map(p => p.length), [100, 100, 50]);
  assert.deepEqual(parts.flat(), ids);
  assert.deepEqual(chunkIds([]), []);
});

test('rows keep book order, are titled in the language, and mark availability', () => {
  const lessons = [
    { id: 'a', titleAr: 'أ', titleEn: 'A' },
    { id: 'b', titleAr: 'ب', titleEn: '' },
  ];
  assert.deepEqual(buildSummaryRows(lessons, new Set(['b']), 'ar'), [
    { id: 'a', title: 'أ', available: false },
    { id: 'b', title: 'ب', available: true },
  ]);
  // An empty English title falls back to the Arabic one rather than a blank row.
  assert.equal(buildSummaryRows(lessons, new Set(), 'en')[1]!.title, 'ب');
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/lessonSummaryCards.test.ts services/__tests__/lessonSummaryList.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement**

Create `artifacts/mobile/services/lessonSummaryCards.ts`:

```ts
/**
 * «ملخص الدرس»: the cards a student revises from, derived from the same stored,
 * admin-approved `lesson-teaching` artifact that «شرح الدرس» draws.
 *
 * Pure, so it runs under bare `node --test`. There is no model call and no new
 * approval: every word here was already approved for a student. What it leaves
 * out is deliberate — the hook and the practice question belong to the first
 * reading, and the server strips `mistake`, `teacherNote`, `check` and
 * `verification` before a student ever receives the artifact, so none of them
 * can appear. Cleaning (list markers, placeholder answers) is
 * `lessonExplanationCards.ts`'s own, so the two screens never disagree about a line.
 */
import type { LessonTeachingOutput } from './ai/AIService.ts';
import { realAnswer, stripMarker } from './lessonExplanationCards.ts';

export type SummaryCard =
  | { kind: 'know'; items: { title: string; point: string }[] }
  | { kind: 'example'; problem: string; steps: string[]; answer: string }
  | { kind: 'mistakes'; items: string[] };

/** A revision card is short on purpose: four ideas, not the whole lesson. */
export const MAX_CONCEPTS = 4;

const clean = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const cleanList = (values: unknown): string[] =>
  Array.isArray(values) ? values.map(v => stripMarker(clean(v))).filter(Boolean) : [];

export function buildSummaryCards(content: LessonTeachingOutput | null | undefined): SummaryCard[] {
  if (!content) return [];
  const cards: SummaryCard[] = [];
  const concepts = Array.isArray(content.concepts) ? content.concepts : [];

  const know: { title: string; point: string }[] = [];
  for (const concept of concepts) {
    const title = clean(concept?.title);
    const point = cleanList(concept?.points)[0] ?? '';
    if (title && point) know.push({ title, point });
    if (know.length === MAX_CONCEPTS) break;
  }
  if (know.length > 0) cards.push({ kind: 'know', items: know });

  const example = content.workedExample;
  const problem = clean(example?.problem);
  const answer = realAnswer(example?.answer);
  // A worked example without its answer teaches nothing on its own.
  if (problem && answer) cards.push({ kind: 'example', problem, steps: cleanList(example?.steps), answer });

  const mistakes = [...new Set(concepts.map(c => clean(c?.misconception)).filter(Boolean))].slice(0, MAX_CONCEPTS);
  if (mistakes.length > 0) cards.push({ kind: 'mistakes', items: mistakes });

  return cards;
}
```

Create `artifacts/mobile/services/lessonSummaryList.ts`:

```ts
/**
 * The summaries list: which lessons to ask the server about, in parts it will
 * accept, and the rows to draw from its answer. Pure.
 */
export function chunkIds(ids: readonly string[], size = 100): string[][] {
  const parts: string[][] = [];
  for (let i = 0; i < ids.length; i += size) parts.push(ids.slice(i, i + size));
  return parts;
}

export type SummaryRow = { id: string; title: string; available: boolean };

export function buildSummaryRows(
  lessons: readonly { id: string; titleAr: string; titleEn: string }[],
  available: ReadonlySet<string>,
  lang: 'ar' | 'en',
): SummaryRow[] {
  return lessons.map(l => ({
    id: l.id,
    title: (lang === 'ar' ? l.titleAr || l.titleEn : l.titleEn || l.titleAr) || l.id,
    available: available.has(l.id),
  }));
}
```

- [ ] **Step 4: Run them to verify they pass**

Run the Step 2 command. Expected: PASS (7 + 2 tests).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/lessonSummaryCards.ts artifacts/mobile/services/lessonSummaryList.ts artifacts/mobile/services/__tests__/lessonSummaryCards.test.ts artifacts/mobile/services/__tests__/lessonSummaryList.test.ts
git diff --cached --stat
git commit -m "feat(mobile): lesson summary card builder and list helpers"
```

---

### Task 3: Self-test picker

**Files:**
- Create: `artifacts/mobile/services/lessonSelfTest.ts`
- Test: `artifacts/mobile/services/__tests__/lessonSelfTest.test.ts`

**Interfaces:**
- Consumes: `takeBookItem`, `bookCitation`, `bookStatusLabel`, `displayMath`, `BookItem` from `@workspace/curriculum/bookItems`; `takeConcreteMath`, `isMathContext` from `./ai/mathPractice.ts`; `takeConcreteChem`, `isChemContext`, `detectChemFamily` from `./ai/chemPractice.ts`; `lessonTextBlob` from `@workspace/math-practice`; `KBLesson` from `./knowledgeBase.ts`.
- Produces: `SelfTestItem = { id: string; source: 'book' | 'generated'; question: string; answer: string; label: string | null; caveat: string | null }`, `SELF_TEST_COUNT = 3`, `pickSelfTest(kb: KBLesson, lang: 'ar' | 'en', opts?: { count?: number; rng?: () => number }): SelfTestItem[]`.

- [ ] **Step 1: Write the failing test**

Create `artifacts/mobile/services/__tests__/lessonSelfTest.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookItemsForLesson } from '@workspace/curriculum/bookItems';
import { lessonTextBlob } from '@workspace/math-practice';
import { getLessonsInScope } from '../knowledgeBase.ts';
import { detectChemFamily } from '../ai/chemPractice.ts';
import { pickSelfTest, SELF_TEST_COUNT } from '../lessonSelfTest.ts';

const maths = getLessonsInScope('grade-10', 'mathematics');
const chem = getLessonsInScope('grade-10', 'chemistry');

test('the Grade 10 catalogs are present (the rest of this file is vacuous otherwise)', () => {
  assert.ok(maths.length > 0 && chem.length > 0);
});

test('at most three items, each with a question and an answer, ids unique', () => {
  for (const lesson of [...maths, ...chem]) {
    const picks = pickSelfTest(lesson, 'ar');
    assert.ok(picks.length <= SELF_TEST_COUNT, lesson.id);
    assert.equal(new Set(picks.map(p => p.id)).size, picks.length, lesson.id);
    for (const p of picks) {
      assert.ok(p.question.trim() && p.answer.trim(), `${lesson.id}: ${p.id}`);
    }
  }
});

test('nothing on screen claims verification, in either language', () => {
  for (const lang of ['ar', 'en'] as const) {
    for (const lesson of [...maths, ...chem]) {
      const text = JSON.stringify(pickSelfTest(lesson, lang));
      assert.doesNotMatch(text, /تم التحقق|verified/i, lesson.id);
    }
  }
});

test('book items come first, are cited, and the same rng gives the same book picks', () => {
  const lesson = maths.find(l => bookItemsForLesson(l.id).length > 0);
  assert.ok(lesson, 'expected a Grade 10 maths lesson with served book items');
  const a = pickSelfTest(lesson, 'ar', { rng: () => 0 });
  const b = pickSelfTest(lesson, 'ar', { rng: () => 0 });
  assert.equal(a[0]!.source, 'book');
  assert.match(a[0]!.label ?? '', /ص|اختبار/);
  assert.deepEqual(a.filter(p => p.source === 'book').map(p => p.id), b.filter(p => p.source === 'book').map(p => p.id));
});

test('a generated item is labelled by the screen, not here, and carries no book caveat', () => {
  for (const lesson of [...maths, ...chem]) {
    for (const p of pickSelfTest(lesson, 'ar')) {
      if (p.source === 'generated') assert.deepEqual([p.label, p.caveat], [null, null], p.id);
    }
  }
});

test('chemistry never draws book items or maths, and a lesson whose family is undetected gets nothing', () => {
  for (const lesson of chem) {
    const picks = pickSelfTest(lesson, 'ar');
    assert.ok(picks.every(p => p.source === 'generated'), lesson.id);
    if (detectChemFamily(lessonTextBlob(lesson.titleAr || lesson.titleEn, lesson)) === 'general_chem') {
      assert.deepEqual(picks, [], lesson.id);
    }
  }
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/lessonSelfTest.test.ts`
Expected: FAIL — `../lessonSelfTest.ts` not found.

- [ ] **Step 3: Implement**

Create `artifacts/mobile/services/lessonSelfTest.ts`:

```ts
/**
 * «جرّب نفسك»: up to three questions a student answers from memory, each
 * labelled with what it really is.
 *
 *  1. Book items first (Grade 10 maths today): cited to the page, and carrying
 *     `bookStatusLabel`'s caveat when the key was only computed.
 *  2. Then the lesson's bank questions, which are `generated`. Nothing has
 *     checked them, so they are never called verified — and no item here ever
 *     says «تم التحقق» (CLAUDE.md, *Things that have bitten before*).
 *
 * The lesson arrives as a KB lesson, never a title, so the bank wrappers
 * resolve its own subject. Chemistry's bank falls back to `general_chem` for
 * any lesson at all, so this refuses to draw from it unless the lesson's family
 * was actually detected. Pure apart from `Math.random` inside the bank.
 */
import { bookCitation, bookStatusLabel, displayMath, takeBookItem, type BookItem } from '@workspace/curriculum/bookItems';
import { lessonTextBlob } from '@workspace/math-practice';
import type { KBLesson } from './knowledgeBase.ts';
import { detectChemFamily, isChemContext, takeConcreteChem } from './ai/chemPractice.ts';
import { isMathContext, takeConcreteMath, type DiffTier, type PracticeWQ } from './ai/mathPractice.ts';

export type SelfTestItem = {
  id: string;
  source: 'book' | 'generated';
  question: string;
  answer: string;
  /** The book citation, or null for a generated item (the screen names those). */
  label: string | null;
  /** What the student should be told about the key, or null. */
  caveat: string | null;
};

export const SELF_TEST_COUNT = 3;

/** Easy to hard, so the three questions climb. */
const TIERS: readonly DiffTier[] = ['easy', 'medium', 'hard'];

function fromBook(item: BookItem, lang: 'ar' | 'en'): SelfTestItem {
  return {
    id: `book:${item.id}`,
    source: 'book',
    question: `${item.instruction}\n${displayMath(item.stem)}`,
    answer: displayMath(item.printedAnswer ?? item.computedAnswer),
    label: bookCitation(item, lang),
    caveat: bookStatusLabel(item, lang),
  };
}

function bankTake(kb: KBLesson, topic: string, lang: 'ar' | 'en', tier: DiffTier, session: Set<string>): PracticeWQ | null {
  if (isChemContext(topic, kb)) {
    if (detectChemFamily(lessonTextBlob(topic, kb)) === 'general_chem') return null;
    return takeConcreteChem('short_answer', topic, kb, tier, lang, 1, session, false);
  }
  if (isMathContext(topic, kb)) return takeConcreteMath('short_answer', topic, kb, tier, lang, 1, session, false);
  return null;
}

export function pickSelfTest(
  kb: KBLesson,
  lang: 'ar' | 'en',
  opts: { count?: number; rng?: () => number } = {},
): SelfTestItem[] {
  const count = opts.count ?? SELF_TEST_COUNT;
  const rng = opts.rng ?? Math.random;
  const out: SelfTestItem[] = [];

  const spent = new Set<string>();
  for (let i = 0; out.length < count; i++) {
    const book = takeBookItem({ lessonId: kb.id, kind: ['exercise', 'unit-test'], tier: TIERS[i % TIERS.length]!, session: spent, rng });
    if (!book) break;
    out.push(fromBook(book, lang));
  }

  // The same Arabic title in both languages keeps family detection from
  // depending on the UI language.
  const topic = kb.titleAr || kb.titleEn;
  const bankSession = new Set<string>();
  for (let i = out.length; out.length < count && i < count * 2; i++) {
    const q = bankTake(kb, topic, lang, TIERS[i % TIERS.length]!, bankSession);
    if (!q) break;
    if (out.some(o => o.question === q.text)) continue;
    out.push({ id: `gen:${out.length}`, source: 'generated', question: q.text, answer: q.answer, label: null, caveat: null });
  }
  return out;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run the Step 2 command. Expected: PASS. If the book-items test fails because no Grade 10 maths lesson has served items, stop and report: that means the data changed and the spec's «من كتابك» promise needs re-checking.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/lessonSelfTest.ts artifacts/mobile/services/__tests__/lessonSelfTest.test.ts
git diff --cached --stat
git commit -m "feat(mobile): lesson self-test picker with honest provenance"
```

---

### Task 4: The summary screen, its button and strings

**Files:**
- Modify: `artifacts/mobile/services/locales/ar.ts` and `en.ts` (add keys next to `lessonExplain*`)
- Modify: `artifacts/mobile/app/_layout.tsx` (one `Stack.Screen`, beside `curriculum/lesson-explanation` at line ~247)
- Create: `artifacts/mobile/components/ui/LessonSummaryButton.tsx`
- Create: `artifacts/mobile/app/curriculum/lesson-summary.tsx`
- Modify: `artifacts/mobile/app/curriculum/lesson-detail.tsx` (render the button under `LessonExplanationButton`, line ~165)

**Interfaces:**
- Consumes: `getLessonExplanation`, `reportLessonExplanation`, `LessonExplanation` (`services/lessonExplanation.ts`); `buildSummaryCards`, `SummaryCard` (Task 2); `pickSelfTest`, `SelfTestItem` (Task 3); `getLessonById as getKbLessonById` from `services/knowledgeBase.ts`.
- Produces: route `/curriculum/lesson-summary?lessonId=<kbl id>&subjectColor=<hex>`; `LessonSummaryButton({ lessonId, accent, fill })`.

- [ ] **Step 1: Strings**

`i18n.test.ts` fails if Arabic and English key sets differ, so add both. In `ar.ts`, directly after `lessonExplainRetry: 'إعادة المحاولة',`:

```ts
  lessonSummaryButton: 'لخّص لي الدرس',
  lessonSummarySoon: 'ملخص الدرس قريبًا',
  lessonSummaryTitle: 'ملخص الدرس',
  lessonSummaryKnow: 'ما يجب أن تعرفه',
  lessonSummarySolution: 'أظهر الحل',
  lessonSummaryMistakes: 'أخطاء شائعة',
  lessonSummaryTryYourself: 'جرّب نفسك',
  lessonSummaryGenerated: 'تمرين مولَّد',
  lessonSummaryEmpty: 'لا يوجد ملخص لهذا الدرس بعد',
  lessonSummaryError: 'تعذّر تحميل الملخص. تأكد من الاتصال وحاول مرة أخرى.',
```

In `en.ts`, directly after the English `lessonExplainRetry` line:

```ts
  lessonSummaryButton: 'Summarise this lesson',
  lessonSummarySoon: 'Lesson summary coming soon',
  lessonSummaryTitle: 'Lesson summary',
  lessonSummaryKnow: 'What you need to know',
  lessonSummarySolution: 'Show the solution',
  lessonSummaryMistakes: 'Common mistakes',
  lessonSummaryTryYourself: 'Test yourself',
  lessonSummaryGenerated: 'Generated exercise',
  lessonSummaryEmpty: 'There is no summary for this lesson yet',
  lessonSummaryError: 'Could not load the summary. Check your connection and try again.',
```

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/i18n.test.ts services/__tests__/i18nTerminology.test.ts`
Expected: PASS. If `i18nTerminology` rejects a word, replace that word and re-run.

- [ ] **Step 2: The button**

Create `artifacts/mobile/components/ui/LessonSummaryButton.tsx`. It mirrors `LessonExplanationButton` (same three states, same cached fetch), but outlined, so the primary «اشرح لي الدرس» stays the one filled action:

```tsx
import { TYPE } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getLessonExplanation } from '@/services/lessonExplanation';
import { readableOn } from '@/services/readableColor';

type State = 'checking' | 'ready' | 'soon';

/**
 * «لخّص لي الدرس» — students only (the lesson page decides who sees it).
 *
 * The summary is derived from the same approved explanation, so availability
 * is the same question and goes through the same cached call: «قريبًا» only on
 * the server's explicit `not_available`; any other failure leaves the button
 * enabled, because the screen it opens has a retry.
 */
export function LessonSummaryButton({ lessonId, accent }: { lessonId: string; accent: string; fill?: string }) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    let cancelled = false;
    setState('checking');
    getLessonExplanation(lessonId, lang === 'ar' ? 'ar' : 'en')
      .then(result => { if (!cancelled) setState(result.status === 'ok' ? 'ready' : 'soon'); })
      .catch(() => { if (!cancelled) setState('ready'); });
    return () => { cancelled = true; };
  }, [lessonId, lang]);

  const disabled = state !== 'ready';
  const ink = disabled ? colors.mutedForeground : readableOn(accent, colors.background);
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push({ pathname: '/curriculum/lesson-summary', params: { lessonId, subjectColor: accent } } as never);
      }}
      style={[
        styles.button,
        {
          borderColor: disabled ? colors.border : ink,
          borderRadius: colors.radius,
          flexDirection: isRTL ? 'row-reverse' : 'row',
          opacity: state === 'checking' ? 0.7 : 1,
        },
      ]}
    >
      {state === 'checking' ? (
        <ActivityIndicator size="small" color={colors.mutedForeground} />
      ) : (
        <Ionicons name={disabled ? 'time-outline' : 'albums-outline'} size={20} color={ink} />
      )}
      <Text style={[styles.text, { color: ink, fontFamily: 'ReadexPro_600SemiBold' }]}>
        {state === 'soon' ? t('lessonSummarySoon') : t('lessonSummaryButton')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16, borderWidth: 1, minHeight: 44 },
  text: { fontSize: TYPE.body },
});
```

In `lesson-detail.tsx`, add `import { LessonSummaryButton } from '@/components/ui/LessonSummaryButton';` beside the existing button import (line 23) and replace the student block (line ~164–166) with:

```tsx
        {isStudentRole(user?.role) ? (
          <>
            <LessonExplanationButton lessonId={lesson.id} accent={color} fill={colorFill} />
            <LessonSummaryButton lessonId={lesson.id} accent={color} />
          </>
        ) : null}
```

- [ ] **Step 3: The screen**

Create `artifacts/mobile/app/curriculum/lesson-summary.tsx`:

```tsx
import { TYPE } from '@/constants/theme';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { BackButton } from '@/components/ui/BackButton';
import { getLessonById as getKbLessonById } from '@/services/knowledgeBase';
import {
  getLessonExplanation,
  reportLessonExplanation,
  type LessonExplanation,
} from '@/services/lessonExplanation';
import { readableOn } from '@/services/readableColor';
import { isolateForeignRuns } from '@/services/mathRender';
import { buildSummaryCards, type SummaryCard } from '@/services/lessonSummaryCards';
import { pickSelfTest, type SelfTestItem } from '@/services/lessonSelfTest';

type Phase = 'loading' | 'ready' | 'soon' | 'error';
type ReportState = 'idle' | 'sending' | 'sent' | 'failed';

/**
 * «ملخص الدرس»: a revision pass over the stored, approved explanation, then a
 * self-test. Read-only, and nothing here can start a generation. Reveals are
 * keyed by `variantId`, so one explanation's open answers never carry to
 * another. Only the latest `load()` may set state.
 */
export default function LessonSummaryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { lessonId, subjectColor } = useLocalSearchParams<{ lessonId: string; subjectColor?: string }>();
  const kb = lessonId ? getKbLessonById(lessonId) : undefined;
  const lessonTitle = kb ? (lang === 'ar' ? kb.titleAr || kb.titleEn : kb.titleEn || kb.titleAr) : '';
  const accent = subjectColor ?? colors.primary;
  const accentFill = readableOn(accent, '#FFFFFF');
  const align = { textAlign: isRTL ? 'right' : 'left' } as const;
  const dir = { writingDirection: isRTL ? 'rtl' : 'ltr' } as const;

  const [phase, setPhase] = useState<Phase>('loading');
  const [explanation, setExplanation] = useState<LessonExplanation | null>(null);
  const [reports, setReports] = useState<Record<string, ReportState>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latestLoad.current;
    if (!lessonId) { setExplanation(null); setPhase('soon'); return; }
    setPhase('loading');
    try {
      const result = await getLessonExplanation(lessonId, lang === 'ar' ? 'ar' : 'en');
      if (mine !== latestLoad.current) return;
      if (result.status === 'ok') { setExplanation(result.explanation); setPhase('ready'); }
      else { setExplanation(null); setPhase('soon'); }
    } catch {
      if (mine !== latestLoad.current) return;
      setPhase('error');
    }
  }, [lessonId, lang]);

  useEffect(() => {
    void load();
    return () => { latestLoad.current += 1; };
  }, [load]);

  const variantId = explanation?.variantId ?? '';
  const cards: SummaryCard[] = useMemo(() => (explanation ? buildSummaryCards(explanation.content) : []), [explanation]);
  // Picked once per explanation and language, so a re-render never swaps the questions under the student.
  const selfTest: SelfTestItem[] = useMemo(
    () => (kb && variantId ? pickSelfTest(kb, lang === 'ar' ? 'ar' : 'en') : []),
    [kb, variantId, lang],
  );
  const report: ReportState = reports[variantId] ?? 'idle';

  const sendReport = async () => {
    if (!variantId || report === 'sending' || report === 'sent') return;
    const setFor = (state: ReportState) => setReports(r => ({ ...r, [variantId]: state }));
    setFor('sending');
    try { await reportLessonExplanation(variantId); setFor('sent'); } catch { setFor('failed'); }
  };

  const card = [styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }];
  const heading = (text: string) => (
    <Text style={[styles.cardLabel, align, { color: accent, fontFamily: 'ReadexPro_600SemiBold' }]}>{text}</Text>
  );
  const body = [styles.body, align, { color: colors.foreground, fontFamily: 'Almarai_400Regular' }];
  const strong = [body, dir, styles.strong];

  // A disclosure: it stays after the tap (a screen reader hears «expanded») and a second tap hides it.
  const reveal = (key: string, buttonLabel: string, content: string) => {
    const id = `${variantId}:${key}`;
    const open = shown[id] === true;
    return (
      <>
        <Pressable
          accessibilityRole="button"
          aria-expanded={open}
          onPress={() => setShown(s => ({ ...s, [id]: !s[id] }))}
          style={[styles.revealBtn, { borderColor: accent, borderRadius: colors.radius }]}
        >
          <Text style={{ color: accent, fontFamily: 'ReadexPro_500Medium', fontSize: 14 }}>{buttonLabel}</Text>
        </Pressable>
        {open ? (
          <View style={[styles.revealed, { backgroundColor: colors.muted, borderRadius: colors.radius }]}>
            <Text style={[body, dir]}>{isolateForeignRuns(content)}</Text>
          </View>
        ) : null}
      </>
    );
  };

  const renderCard = (c: SummaryCard, i: number) => {
    switch (c.kind) {
      case 'know':
        return (
          <View key={i} style={card}>
            {heading(t('lessonSummaryKnow'))}
            {c.items.map((item, j) => (
              <View key={j} style={styles.item}>
                <Text style={[styles.itemTitle, align, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold' }]}>{item.title}</Text>
                <Text style={[body, dir]}>{isolateForeignRuns(item.point)}</Text>
              </View>
            ))}
          </View>
        );
      case 'example': {
        const solution = [...c.steps.map((s, j) => `${j + 1}. ${s}`), `${t('lessonExplainAnswer')}: ${c.answer}`].join('\n');
        return (
          <View key={i} style={card}>
            {heading(t('lessonExplainExample'))}
            <Text style={strong}>{isolateForeignRuns(c.problem)}</Text>
            {reveal(`${i}:solution`, t('lessonSummarySolution'), solution)}
          </View>
        );
      }
      case 'mistakes':
        return (
          <View key={i} style={card}>
            {heading(t('lessonSummaryMistakes'))}
            {c.items.map((m, j) => <Text key={j} style={[body, dir]}>{isolateForeignRuns(m)}</Text>)}
          </View>
        );
    }
  };

  const reportLink = (
    <Pressable
      accessibilityRole="button"
      aria-disabled={report === 'sending' || report === 'sent'}
      disabled={report === 'sending' || report === 'sent'}
      onPress={() => void sendReport()}
      hitSlop={8}
      style={styles.reportBtn}
    >
      <Text
        style={[align, {
          color: report === 'failed' ? colors.destructive : colors.mutedForeground,
          fontFamily: 'Almarai_400Regular',
          fontSize: 13,
          textDecorationLine: report === 'sent' ? 'none' : 'underline',
        }]}
      >
        {report === 'sent' ? t('lessonExplainReported') : report === 'failed' ? t('lessonExplainReportFailed') : t('lessonExplainReport')}
      </Text>
    </Pressable>
  );

  const nothing = cards.length === 0 && selfTest.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { backgroundColor: colors.card, paddingTop: insets.top + 12, borderBottomColor: colors.border }]}>
        <BackButton color={colors.foreground} style={[styles.backBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]} />
        <Text style={[styles.title, align, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{t('lessonSummaryTitle')}</Text>
        {lessonTitle ? <Text style={[styles.subtitle, align, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{lessonTitle}</Text> : null}
      </View>

      {phase === 'loading' ? (
        <View style={styles.center} aria-busy><ActivityIndicator color={accent} /></View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('lessonSummaryError')}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()} style={[styles.retry, { backgroundColor: accentFill, borderRadius: colors.radius }]}>
            <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>{t('lessonExplainRetry')}</Text>
          </Pressable>
        </View>
      ) : phase === 'soon' ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('lessonSummaryEmpty')}</Text>
        </View>
      ) : nothing ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('lessonSummaryEmpty')}</Text>
          {reportLink}
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false}>
          {cards.map(renderCard)}
          {selfTest.length > 0 ? (
            <View style={card}>
              {heading(t('lessonSummaryTryYourself'))}
              {selfTest.map((item, j) => (
                <View key={item.id} style={styles.item}>
                  <Text style={[styles.sourceLabel, align, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                    {item.source === 'book' ? item.label : t('lessonSummaryGenerated')}
                  </Text>
                  <Text style={strong}>{isolateForeignRuns(item.question)}</Text>
                  {item.caveat ? (
                    <Text style={[styles.sourceLabel, align, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{item.caveat}</Text>
                  ) : null}
                  {reveal(`test:${j}`, t('lessonExplainShowAnswer'), item.answer)}
                </View>
              ))}
            </View>
          ) : null}
          {reportLink}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: 1 },
  backBtn: { padding: 4, marginBottom: 4 },
  title: { fontSize: 24, marginBottom: 2 },
  subtitle: { fontSize: TYPE.body, lineHeight: 22 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  notice: { fontSize: TYPE.body, lineHeight: 24, textAlign: 'center' },
  retry: { paddingHorizontal: 24, paddingVertical: 12 },
  scroll: { padding: 20, paddingBottom: 48, gap: 16 },
  card: { borderWidth: 1, padding: 16, gap: 12 },
  cardLabel: { fontSize: 13 },
  item: { gap: 6 },
  itemTitle: { fontSize: TYPE.body, lineHeight: 24 },
  sourceLabel: { fontSize: 12 },
  body: { fontSize: TYPE.body, lineHeight: 25 },
  strong: { fontFamily: 'ReadexPro_500Medium' },
  revealed: { padding: 12, gap: 4 },
  revealBtn: { borderWidth: 1, paddingVertical: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  reportBtn: { alignSelf: 'center', paddingVertical: 12, minHeight: 44, justifyContent: 'center' },
});
```

- [ ] **Step 4: Register the route**

In `artifacts/mobile/app/_layout.tsx`, directly under `<Stack.Screen name="curriculum/lesson-explanation" options={{ headerShown: false }} />` add:

```tsx
      <Stack.Screen name="curriculum/lesson-summary" options={{ headerShown: false }} />
```

- [ ] **Step 5: Typecheck**

Run: `cd artifacts/mobile && pnpm run typecheck`
Expected: no new errors in the files this task touched. (The container already shows 12 unrelated errors in `pushTokens`, `dailyReminder`, `quranAudio`, `expo-file-system` — see the 2026-12-10 status-log entry. Compare against `git stash`-free baseline by reading the file names in the output, not the count.)

- [ ] **Step 6: Run the mobile suite**

Run: `cd artifacts/mobile && pnpm test` (prints nothing until it finishes, minutes).
Expected: 0 fail. Structural tests (`designScale`, `iconSystem`, `statusBar`, `localeParity`-style ones) will name any rule the new files break; fix the file, not the test.

- [ ] **Step 7: Look at it**

Run `pnpm run dev:mobile:web` (API with `AI_LIVE_MODE=false`, as `LOCAL_SETUP.md` describes), sign in as a student whose lesson has an approved explanation, and open lesson → «لخّص لي الدرس». Check phone and desktop widths, light and dark, RTL. Check that «6.022×10²³» and `x²` next to Arabic read in the right order, and that Escape/keyboard reaches the disclosure buttons. If no approved explanation exists locally, say so in the PR and show the «قريبًا» state instead; do not claim the cards were seen.

- [ ] **Step 8: Commit**

```bash
git add artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/app/_layout.tsx artifacts/mobile/components/ui/LessonSummaryButton.tsx artifacts/mobile/app/curriculum/lesson-summary.tsx artifacts/mobile/app/curriculum/lesson-detail.tsx
git diff --cached --stat
git commit -m "feat(mobile): lesson summary screen and button"
```

---

### Task 5: The summaries list and the library tile

**Files:**
- Modify: `artifacts/mobile/services/lessonExplanation.ts` (add `getAvailableLessonIds`)
- Modify: `artifacts/mobile/services/locales/ar.ts`, `en.ts` (keys)
- Create: `artifacts/mobile/app/curriculum/summaries.tsx`
- Modify: `artifacts/mobile/app/_layout.tsx` (one `Stack.Screen`)
- Modify: `artifacts/mobile/app/curriculum/resources.tsx` (one front tile, students only)

**Interfaces:**
- Consumes: `chunkIds`, `buildSummaryRows` (Task 2); route and screen from Tasks 1 and 4; `getLessonsInScope` (`knowledgeBase.ts`); `MVP_SUBJECT_IDS` (`curriculumData.ts`); `subjectLabel(id, lang)` (`classSubjects.ts`).
- Produces: `getAvailableLessonIds(lessonIds: readonly string[], lang: 'ar' | 'en'): Promise<Set<string>>`; route `/curriculum/summaries?gradeId=grade-10`.

- [ ] **Step 1: Client call**

In `artifacts/mobile/services/lessonExplanation.ts` add `import { chunkIds } from './lessonSummaryList.ts';` with the other imports and append:

```ts
/**
 * Which of these lessons have an approved explanation, in parts of 100 (the
 * server's cap). Only used by the summaries list; a rejected part rejects the
 * whole call so the list can offer a retry rather than show a half-true list.
 */
export async function getAvailableLessonIds(lessonIds: readonly string[], lang: 'ar' | 'en'): Promise<Set<string>> {
  const found = new Set<string>();
  for (const part of chunkIds(lessonIds)) {
    const ids = part.map(encodeURIComponent).join(',');
    const res = await apiJson<{ available: string[] }>(
      `/student/lesson-explanation?lessonIds=${ids}&language=${lang === 'ar' ? 'arabic' : 'english'}`,
    );
    for (const id of res.available) found.add(id);
  }
  return found;
}
```

- [ ] **Step 2: Strings**

`ar.ts`, after `lessonSummaryError`:

```ts
  summariesTileTitle: 'ملخصات الدروس',
  summariesTileDesc: 'راجع الدرس في دقيقتين ثم اختبر نفسك',
  summariesEmpty: 'لا توجد ملخصات لصفك بعد',
  summariesError: 'تعذّر تحميل القائمة. تأكد من الاتصال وحاول مرة أخرى.',
  summariesRowSoon: 'قريبًا',
```

`en.ts`, after `lessonSummaryError`:

```ts
  summariesTileTitle: 'Lesson summaries',
  summariesTileDesc: 'Revise a lesson in two minutes, then test yourself',
  summariesEmpty: 'There are no summaries for your grade yet',
  summariesError: 'Could not load the list. Check your connection and try again.',
  summariesRowSoon: 'Soon',
```

- [ ] **Step 3: The list screen**

Create `artifacts/mobile/app/curriculum/summaries.tsx`. A subject appears only when at least one of its lessons has a summary (then all its lessons are listed, the others muted with «قريبًا»); a student is never shown a wall of «قريبًا».

```tsx
import { TYPE } from '@/constants/theme';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { BackButton } from '@/components/ui/BackButton';
import { getLessonsInScope } from '@/services/knowledgeBase';
import { MVP_SUBJECT_IDS } from '@/services/curriculumData';
import { subjectLabel } from '@/services/classSubjects';
import { getAvailableLessonIds } from '@/services/lessonExplanation';
import { buildSummaryRows } from '@/services/lessonSummaryList';

type Phase = 'loading' | 'ready' | 'error';

/**
 * «ملخصات الدروس»: the grade's lessons that have a summary to open. Read-only;
 * one availability call per 100 lessons, never one per row.
 */
export default function SummariesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { gradeId } = useLocalSearchParams<{ gradeId?: string }>();
  const align = { textAlign: isRTL ? 'right' : 'left' } as const;
  const uiLang = lang === 'ar' ? 'ar' : 'en';

  const groups = useMemo(
    () => (gradeId ? MVP_SUBJECT_IDS.map(subjectId => ({ subjectId, lessons: getLessonsInScope(gradeId, subjectId) })).filter(g => g.lessons.length > 0) : []),
    [gradeId],
  );
  const [phase, setPhase] = useState<Phase>('loading');
  const [available, setAvailable] = useState<ReadonlySet<string>>(new Set());
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latestLoad.current;
    setPhase('loading');
    try {
      const found = await getAvailableLessonIds(groups.flatMap(g => g.lessons.map(l => l.id)), uiLang);
      if (mine !== latestLoad.current) return;
      setAvailable(found);
      setPhase('ready');
    } catch {
      if (mine !== latestLoad.current) return;
      setPhase('error');
    }
  }, [groups, uiLang]);

  useEffect(() => {
    void load();
    return () => { latestLoad.current += 1; };
  }, [load]);

  const sections = groups
    .map(g => ({ subjectId: g.subjectId, rows: buildSummaryRows(g.lessons, available, uiLang) }))
    .filter(s => s.rows.some(r => r.available));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { backgroundColor: colors.card, paddingTop: insets.top + 12, borderBottomColor: colors.border }]}>
        <BackButton color={colors.foreground} style={[styles.backBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]} />
        <Text style={[styles.title, align, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{t('summariesTileTitle')}</Text>
      </View>

      {phase === 'loading' ? (
        <View style={styles.center} aria-busy><ActivityIndicator color={colors.primary} /></View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('summariesError')}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()} style={[styles.retry, { backgroundColor: colors.primary, borderRadius: colors.radius }]}>
            <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>{t('lessonExplainRetry')}</Text>
          </Pressable>
        </View>
      ) : sections.length === 0 ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('summariesEmpty')}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false}>
          {sections.map(s => (
            <View key={s.subjectId} style={styles.section}>
              <Text style={[styles.sectionTitle, align, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{subjectLabel(s.subjectId, lang)}</Text>
              {s.rows.map(row => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  aria-disabled={!row.available}
                  disabled={!row.available}
                  onPress={() => router.push({ pathname: '/curriculum/lesson-summary', params: { lessonId: row.id } } as never)}
                  style={[
                    styles.row,
                    { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row', opacity: row.available ? 1 : 0.6 },
                  ]}
                >
                  <Text style={[styles.rowTitle, align, { color: colors.foreground, fontFamily: 'Almarai_400Regular' }]}>{row.title}</Text>
                  {row.available ? null : (
                    <Text style={[styles.soon, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('summariesRowSoon')}</Text>
                  )}
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: 1 },
  backBtn: { padding: 4, marginBottom: 4 },
  title: { fontSize: 24, marginBottom: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  notice: { fontSize: TYPE.body, lineHeight: 24, textAlign: 'center' },
  retry: { paddingHorizontal: 24, paddingVertical: 12 },
  scroll: { padding: 20, gap: 24 },
  section: { gap: 8 },
  sectionTitle: { fontSize: TYPE.bodyLg, lineHeight: 26 },
  row: { borderWidth: 1, paddingVertical: 12, paddingHorizontal: 16, minHeight: 44, alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowTitle: { flex: 1, fontSize: TYPE.body, lineHeight: 24 },
  soon: { fontSize: 12 },
});
```

- [ ] **Step 4: Route and tile**

In `app/_layout.tsx`, under the `curriculum/lesson-summary` line add `<Stack.Screen name="curriculum/summaries" options={{ headerShown: false }} />`.

In `resources.tsx`, inside `front`, directly before the `...(isStudent || isParent ? [{ key: 'exams', …` entry, add:

```tsx
    // «ملخصات الدروس»: a student's revision pass over a lesson that has an approved explanation.
    // The API route is student-only, so the tile is too (a parent's account would be refused).
    ...(isStudent
      ? [{
          key: 'summaries', icon: 'albums-outline' as const, title: t('summariesTileTitle'), desc: t('summariesTileDesc'), ...BRAND_TILE,
          go: () => router.push({ pathname: '/curriculum/summaries' as never, params: { gradeId: grade } }),
        }]
      : []),
```

- [ ] **Step 5: Verify**

Run: `cd artifacts/mobile && pnpm run typecheck && pnpm test`
Expected: no new type errors; 0 test failures. Then repeat Task 4's visual check on the library front row and the list (a student account, grade 10): the tile appears for a student and not for a teacher or parent; a subject with no available lesson is absent; a tapped row opens the summary.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/lessonExplanation.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/app/curriculum/summaries.tsx artifacts/mobile/app/_layout.tsx artifacts/mobile/app/curriculum/resources.tsx
git diff --cached --stat
git commit -m "feat(mobile): summaries list and library tile for students"
```

---

### Task 6: «ما الجديد», write-up and final verification

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (top of `WHATS_NEW`)
- Modify: `artifacts/mobile/services/locales/ar.ts`, `en.ts` (two keys)
- Modify: `docs/status-log.md` (new entry at the top, under the header)
- Modify: `docs/superpowers/specs/2026-12-11-lesson-summary-design.md` (status line)

- [ ] **Step 1: The entry**

In `whatsNew.ts`, add as the first element of `WHATS_NEW`:

```ts
  {
    // No `route`: the dialog opens on the student's home, and the tile is in the library.
    id: 'lesson-summary',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-11',
    roles: ['student'],
    titleKey: 'whatsNewLessonSummaryTitle',
    bodyKey: 'whatsNewLessonSummaryBody',
  },
```

`ar.ts` (after `whatsNewStudentPathBody`):

```ts
  whatsNewLessonSummaryTitle: 'ملخص الدرس قبل الاختبار',
  whatsNewLessonSummaryBody: 'في صفحة أي درس لديه شرح، اضغط «لخّص لي الدرس»: أهم الأفكار، ومثال محلول، وأخطاء شائعة، ثم أسئلة تجرّب بها نفسك. وتجد كل الملخصات في «المكتبة» ← «ملخصات الدروس».',
```

`en.ts` (after `whatsNewStudentPathBody`):

```ts
  whatsNewLessonSummaryTitle: 'A lesson summary for revising',
  whatsNewLessonSummaryBody: 'On any lesson that has an explanation, tap «Summarise this lesson»: the key ideas, a worked example, common mistakes, then questions to test yourself. Every summary is also under Library → Lesson summaries.',
```

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/whatsNew.test.ts services/__tests__/i18n.test.ts`
Expected: PASS.

- [ ] **Step 2: The write-up**

Read the first 40 lines of `docs/status-log.md` and add, directly under the header block and above the newest entry, a section titled `## Lesson summary for students — 2026-12-11` in the same shape as its neighbours: **Why** (parents asked for ملخصات and said the books do not talk to students smartly), **What changed** (the five pieces, with file names), **Verified** (exact commands run and their counts from Steps 3–4, and what was seen in the browser), **Not verified / limits** (coverage depends on approved explanations, which no check here could count in production; chemistry's bank is small; Grade 10 maths is the only subject with book items; the research behind the format is mixed and partly vendor-sourced). `STATUS.md` changes only if one of its lines stopped being true: read it and say so in the PR body either way.

- [ ] **Step 3: Run what CI runs**

```bash
pnpm run typecheck
cd artifacts/api-server && pnpm build && pnpm test
cd ../mobile && pnpm test
cd ../../lib/curriculum && pnpm test && pnpm run verify
```

Expected: no new type errors (compare file names against the 12 known ones), 0 failures everywhere. Quote the pass counts in the write-up. If any fail, use `systematic-debugging`; never skip or loosen a test.

- [ ] **Step 4: Update the spec status and commit**

Change the spec's first status line to `Status: implemented in this PR (see docs/status-log.md).`

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md docs/superpowers/specs/2026-12-11-lesson-summary-design.md docs/superpowers/plans/2026-12-11-lesson-summary.md
git diff --cached --stat
git commit -m "feat: «ما الجديد» entry and write-up for lesson summaries"
git push -u origin claude/upbeat-meitner-86ut3x
```

- [ ] **Step 5: PR**

Update PR #1688's title to «feat: ملخص الدرس — student revision summaries» and its body to the template's headings. Keep it a **draft** until a person has looked at the screens. Say in the body: no schema change, so no migration; the API route deploys with the API job and the screens with the web build and OTA, so a student on an older app simply has no button; coverage is limited to lessons with an approved explanation.

---

## Self-review

**Spec coverage.** Four card groups → Task 2 (`know`, `example`, `mistakes`) and Task 4 (self-test group, rendered). Self-test sourcing and labelling → Task 3 (+ its no-«تم التحقق» test). Button → Task 4. Availability route → Task 1. List screen and tile → Task 5. Errors (`soon`, `error` with retry, empty) → Task 4 and Task 5. Report link → Task 4. Tests, locale keys both languages, «ما الجديد», write-up → Tasks 1–6. The spec's pilot and coverage limits are in the write-up, not code.

**Placeholders.** None: every code step carries its code. The one instruction that points at an existing file for shape is the status-log entry (Task 6, Step 2), which names the sections it needs.

**Type consistency.** `SummaryCard`, `MAX_CONCEPTS`, `buildSummaryCards` (Task 2) match Task 4's `renderCard`. `SelfTestItem` fields (`id`, `source`, `question`, `answer`, `label`, `caveat`) match Task 4's render. `chunkIds`, `buildSummaryRows` (Task 2) match Task 5. `getAvailableLessonIds` returns `Set<string>` and Task 5 stores it as `ReadonlySet<string>`, which `buildSummaryRows` takes. `parseLessonIds` / `readAvailableLessonRefs` names match across Task 1's lib, store and route.

**Known risks the executor should watch.** (1) `takeBookItem`'s `kind` array excludes `unit-test-mcq` on purpose: its options would need a different card. (2) `pickSelfTest` is random inside the bank, so its tests assert invariants, not exact output. (3) The summaries screen asks about every MVP subject's lessons for the grade, which is a few hundred ids and so two or three calls; if that proves slow on a phone, restrict to the subjects the pilot covers rather than caching.
