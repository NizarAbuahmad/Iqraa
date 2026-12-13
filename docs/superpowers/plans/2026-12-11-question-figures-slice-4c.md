# Question figures, slice 4c — class-interval histograms, the cumulative frequency curve, frequency density — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Worksheet and quiz questions in three more statistics lessons carry a drawing built from the question's own data. The lessons are G6 «الجداول والمخططات التكرارية ذات الفئات» (a histogram), G10 «المنحنى التكراري التراكمي» (a cumulative frequency curve) and G9 «المدرجات التكرارية» (its unequal-class, frequency-density half). With the drawing, the stem no longer types out the table.

**Architecture:** There are two new modes of the existing `chart` kind in `lib/figure`, `ogive` and `density-histogram`: gate, layout to the existing `Prim`s in a new `chartLayout3.ts`, alt text, and answer guards. The G6 lesson reuses the existing `histogram` mode (ruling R-N). Offline families live in a new `lib/math-practice/src/chartFigureClasses.ts`, hooked into `grouped` (G6 only) and `cumulative` in `stats.ts` and into `histogram_g9` kind 4 in `lessonFits.ts`, behind the slice-1a request-level `figures` opt-in. The live path offers the modes per topic (`chartModesFor`, `figureKindsFor`, a clause built from `FIGURE_LIMITS`) behind `QUESTION_FIGURES_LIVE`. Storage, edits, exports, deck, send payload and the student re-gate do not depend on the kind, and a mobile consumer test proves it again.

**Tech Stack:** TypeScript (Node `--experimental-strip-types`, `node:test`); `lib/figure`, `lib/math-practice`, `artifacts/api-server`, `artifacts/mobile`.

**Spec:** `docs/superpowers/specs/2026-12-11-question-figures-slice-4c-design.md` (rulings R-N to R-Q), which extends `docs/superpowers/specs/2026-12-06-question-figures-design.md`. The model for every task is slice 4b's plan, `docs/superpowers/plans/2026-12-11-question-figures-slice-4b.md`. Read it, then `lib/figure/src/chart.ts`, `chartFrame.ts`, `chartLayout2.ts` and `lib/math-practice/src/chartFigureMore.ts`, before Task 1.

## Scope: all three lessons are kept

The spec says R-P (and lesson 3) is dropped if the Jordanian G9 material teaches frequency density only with equal classes. **It does not: unequal classes are taught explicitly, so the slice keeps all three lessons.** Evidence, from `grep` over `lib/curriculum/src/data`:

- `extracted/g9-math-s2-teacher-guide.json`: «الكثافة التكرارية» ×12, «غير متساوية» ×6, «غير المتساوية» ×1. The unit outcomes read: «تعرّف مفهوم الكثافة التكرارية، وتوظيفه في تمثيل البيانات العددية المتصلة المنظَّمة في جداول تكرارية ذات فئات **غير متساوية الطول** بمدرَّجات تكرارية». The lesson notes say that equal-width histograms are «التي تعلّموا تمثيلها سابقًا في الصف السادس», and the unequal ones «سيتعلّمون تمثيلها في هذا الدرس». The answer pages (p. 174E/174F) give tables of «طول الفئة … الكثافة التكرارية» with widths 30, 50, 100, 50 and 8, 4, 4, 4, and densities 0.5, 0.36, 0.12, 6.5, 1.75 (see finding F2).
- `iqra_curriculum_g9_math_sem2.json`: lesson u8_l3 «المدرجات التكرارية» / "Histograms", vocabulary «الكثافة التكرارية».
- `premade_worksheets.json`: «في مدرج تكراري فئاته غير متساوية الطول …» ×9, the existing bank's `histogram_g9` kind 4.

**The real titles the tests use** (read from `lib/curriculum/src/data/iqra_curriculum_g*_math_sem*.json`):

| Lesson | `title_ar` as stored | plain (harakat stripped) | `title_en` | bank template (folded match) |
| --- | --- | --- | --- | --- |
| G6 u8_l3 | `الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ` | `الجداول والمخططات التكرارية ذات الفئات` | `Frequency Tables and Diagrams with Class Intervals` | `grouped_g6` (`stats.ts`, the shared `grouped` factory) |
| G10 u8_l2 | `المنحنى التكراري التراكمي` (no harakat) | same | **none** (`title_en` is absent) | `cumulative` (`stats.ts`, `/^المنحني التكراري التراكمي$/`) |
| G9 u8_l3 | `المدرجات التكرارية` | same | `Histograms` | `histogram_g9` (`lessonFits.ts`), kind 4 |

Neighbours that must stay words: G6 u8_l2 «الجَداوِلُ التَّكْرارِيَّةُ», G9 «الجداول التكرارية ذات الفئات» (`grouped_g9`), G10 «مقاييس التشتت للجداول التكرارية ذات الفئات», and the bare topic «الكثافة التكرارية» (vocabulary, not a lesson title).

## Plan-time findings (each one is the smallest fix that keeps a ruling workable)

- **F1, R-N's "lessonFits.ts entry" does not fit the code.** The G6 lesson is served by `grouped('grouped_g6', …)` in `stats.ts`, and the same factory serves `grouped_g9`. A new `lessonFits.ts` topic for G6 would replace that generator and move its figures-off stream. **Fix:** hook inside `grouped` behind `figures && grade === 6`. The new golden pins `grouped_g9` as well as `grouped_g6`, which proves Grade 9 is untouched. Lesson 3's hook does go in `lessonFits.ts` (`histogramG9`, kind 4).
- **F2, R-P with decimal densities.** The textbook's densities include 6.5, 1.75, 0.36 and 0.12. A decimal scale label needs an Arabic decimal separator, and no chart helper prints one today: `mathText("1.5")` gives «١.٥». **Fix:** densities are **integers on the bar-chart scale** (`chartSteps`, multiples of `step`, 0..100). The whole-frequency rule of R-P (density × width is a whole number) then holds by construction. A fractional density (6.5) is refused whole, and that is the hostile test. This matches the bank (`histogram_g9` kind 4 draws integer densities 1..12).
- **F3, R-P total.** The total frequency is capped at 999 (`chartDensityTotalMax`). A key of 1000 or more is spelled «1,200», which `readNumber` refuses as a thousands spelling, so such a drawing could never keep its key.
- **F4, R-O readability.** Each cumulative value must sit **on a gridline** (a multiple of `step`, as a histogram's counts do), and the total is at most 9 steps (the existing `scaleFits`). That way every point is read exactly. The offline families therefore redraw the G10 template's tables on a scale of 5 or 10.
- **F5, R-Q on G9.** «المدرجات التكرارية» is one lesson that teaches both halves, so its topic gets **both** `histogram` and `density-histogram`, and its clause lists both. The G6 title gets `histogram` only and G10 gets `ogive` only. Slice 4b's *flag-on* tests that pin G9 → `["histogram"]`, or list G6 and G10 as "no chart", must be updated (Task 4 lists every one). The *flag-off* sha256 pins in `chartFlagOffPins.test.ts` are not touched. G6 and G10 had no flag-off pins at all, so Task 4 **captures new ones at the base, first**.
- **F6, existing tests that will fail.** These are not new tests; they assert today's "stays words" for these templates and must change in the task that changes the behaviour:
  - `lib/math-practice/src/__tests__/chartFigure.test.ts:447`: its `hooked` set gains `grouped_g6` and `cumulative`.
  - `chartFigureMore.test.ts:688`, `:723`, `:737–750`: G9 families, the share window, and `MORE_FAMILIES.includes`.
  - In `artifacts/api-server/src/lib/__tests__`:
    - `chartMoreFigurePrompt.test.ts:66,74,109–124,143,204–219,489–496,520`
    - `chartFigurePrompt.test.ts:401`
    - `figuresKey.test.ts:111,162`
    - `figureTopicHarakat.test.ts:65`
    - `fixtures/figureTopicKinds.json` and `figureTopicKindsEn.json`

## Global Constraints

- **Slice 4's and 4b's Global Constraints apply unchanged.**
  - Data is in Latin digits and maths; Arabic digits appear only at draw time (`mathText`).
  - `verified`, `check` and `verificationSource` are **never** set. Every offline item is `computed`.
  - The gate **fails whole and never repairs**. These all → `null`: hostile payloads, `-0`, an own `__proto__` (via `JSON.parse`), extra keys at any level, wrong types, holes, and arrays that are really objects.
  - `maxBytes` 1500 holds for the largest legal figure of each new mode.
  - Offline opt-in is per request, with **byte-identical** figure-off draws, pinned by a golden **recorded from the unmodified templates in its own first commit, before any hook is edited**.
  - The live path sits behind `QUESTION_FIGURES_LIVE`. With the flag off, every prompt and pool key is byte-identical. The sha256 pins in `artifacts/api-server/src/lib/__tests__/chartFlagOffPins.test.ts` stay green **with the file unchanged**.
  - Nothing outside `lib/figure` special-cases a figure kind or mode by name. `lib/figure` stays a leaf, and nothing in it imports `react-native`.
- **What is printed.** An `ogive` prints its vertical scale, the caption «التكرار التراكمي» / "Cumulative frequency" and every class boundary. **No cumulative value** is printed. A `density-histogram` prints its density scale, the caption «الكثافة التكرارية» / "Frequency density" and every edge. **No density and no frequency** is printed. Alt text never states a cumulative value, a frequency, a density or the number of classes.
- **What is judged** (R-O, R-P): an `ogive` bare-number key agrees only with the total, a cumulative value at a printed upper boundary, or one class's frequency (the difference of two neighbouring points). **Median, quartiles, percentiles and anything read between points are not judged as agreeing: a bare-number key for them drops the drawing.** The existing words templates that ask for them stay words. A `density-histogram` key agrees only with a class frequency (density × width), the total, or the label «lo–hi» of the unique densest class. A density read off the scale alone does not agree. `chartLeaksAnswer` stays `false` for both modes, because nothing printed is a datum.
- Offline stems state **no plotted datum**. The only numbers allowed in a stem are printed class boundaries and the step, and a key never equals one of those or a number the alt text states.
- No `sed -i` / `perl -pi` (use the Edit tool). `git add` takes named paths only. `lib/*` tests use explicit `.ts` import extensions. Mobile tests cannot import `react-native` / `expo-*`. There are no import cycles (`devLoadOrder.test.ts` stays green). The web entry bundle stays under 23 MiB (`scripts/check-web-bundle-size.mjs`).
- A user-visible change adds a «ما الجديد» entry: new id `question-figures-charts-classes`, never reusing an existing id, dated the day it merges. The write-up goes at the **TOP** of `docs/status-log.md`. The Latin product name in copy is **Iqrra**.
- Commit trailers, at the end of every commit message:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb
  ```
  The PR is a **draft**. Work on a branch cut from this plan's branch (`claude/figures-slice-4c-spec-*`), never on `main`.
- **Baselines:** before Task 1, run each suite once on the untouched tree and write the pass counts into the PR body. These are `lib/figure` `pnpm test`, `lib/math-practice` `pnpm test`, `lib/curriculum` `test` + `verify`, api-server `pnpm build && pnpm test`, mobile `pnpm test` (pass and skipped), math-verifier `python -X utf8 test_equations.py`, and the web entry size. Every later "run" step reports its count against these.

## The parameter shapes (used by every task)

```ts
// added to ChartFigure in lib/figure/src/types.ts
  /** A cumulative frequency curve: 3-8 classes of one `width` (1-100), the first starting at `from` (0-900), from + classes × width <= 1000.
   *  `cum[i]` is the cumulative frequency at the upper boundary from + (i + 1) × width; the curve starts at (from, 0).
   *  Integers 0-200, each a multiple of `step`, never smaller than the one before; the last (the total) at least one step and at most 9 steps.
   *  Prints the scale, the caption and every class boundary, and NO cumulative value. */
  | { kind: 'chart'; mode: 'ogive'; step: number; from: number; width: number; cum: number[] }
  /** A histogram of unequal classes: class i runs from edges[i] up to (not including) edges[i + 1]; 3-6 classes, `edges` 4-7 strictly
   *  increasing integers 0-1000, widths not all equal, the widest at most 4 times the narrowest. A bar's height is `densities[i]`
   *  (integers 0-100, multiples of `step`, the tallest at most 9 steps, not all 0); its area densities[i] × width is the class's
   *  frequency (a whole number by construction); the total frequency is at most 999. Prints the density scale, the caption and every
   *  edge, and NO density or frequency. */
  | { kind: 'chart'; mode: 'density-histogram'; step: number; edges: number[]; densities: number[] }
```

The new limits, appended to `FIGURE_LIMITS` in `lib/figure/src/limits.ts`. Existing keys are untouched; the 4b mutation test classifies every key.

```ts
  /** Cumulative frequency curves (G10): 3-8 classes of one width (1-100) from `from` (0-900), ending at or below 1000; cumulative values 0-200 on the scale (`chartSteps`, at most `chartMaxIntervals - 1` steps up to the total). */
  chartOgiveMin: 3,
  chartOgiveMax: 8,
  chartOgiveFromMax: 900,
  chartOgiveWidthMax: 100,
  chartOgiveEnd: 1000,
  chartOgiveValueMax: 200,
  /** Frequency-density histograms (G9, unequal classes): 3-6 classes between integer edges 0-1000, the widest at most 4 times the narrowest and not all equal; densities on the bar chart's scale (0-`chartValueMax`, `chartSteps`); the total frequency at most 999 (a larger key is spelled «1,200», which `readNumber` refuses). */
  chartDensityMin: 3,
  chartDensityMax: 6,
  chartDensityEnd: 1000,
  chartDensityWidthRatio: 4,
  chartDensityTotalMax: 999,
```

## File Structure

- `lib/figure/src/`
  - `types.ts`, `limits.ts`: shapes and limits above.
  - `chart.ts`: `resolveOgive`, `resolveDensity`, `ogiveDetermined`, `densityDetermined`, `densityLabelKey`, and the two dispatch lines in `resolveChart` and `chartAnswerAgrees`.
  - `chartFrame.ts`: extract `scaleNumbers` from `scaleFrame`, verbatim, with output byte-identical.
  - **new** `chartLayout3.ts`: `edgeFrame`, `layoutOgive`, `layoutDensity`. It imports only `chartFrame.ts` and `drawing.ts`.
  - `chartLayout.ts`: two dispatch lines in `layoutChart`.
  - `alt.ts`: two branches in `chartAlt`.
  - `index.ts`: re-exports `chartLayout3.ts`.
  - `__tests__/chartGen.ts`: fixtures and random generators.
  - **new** `__tests__/chartClasses.test.ts` (gate, agreement, alt) and `__tests__/chartClassesLayout.test.ts` (layout, svg).
- `lib/math-practice/src/`
  - **new** `chartFigureClasses.ts`: families and `classChartDraft`.
  - `stats.ts`: hooks in `grouped` and `cumulative`.
  - `lessonFits.ts`: hook in `histogramG9` kind 4.
  - **new** `__tests__/chartClassesGolden.ts`, `__tests__/chartClassesGolden.test.ts`, `__tests__/fixtures/chartClassesGolden.json`, `__tests__/chartFigureClasses.test.ts`.
  - Edits to `__tests__/chartFigure.test.ts` and `__tests__/chartFigureMore.test.ts` (F6).
- `artifacts/api-server/src/lib/`
  - `chartMorePrompt.ts`: modes, topic patterns, lines, key text, rules, examples.
  - `figurePrompt.ts`: doc comments only (the functions are generic over `moreChartModesIn`).
  - `generationKey.ts`: comment only.
  - **new** `__tests__/chartClassesFlagOffPins.test.ts` (captured at the base first) and **new** `__tests__/chartClassesFigurePrompt.test.ts`.
  - Edits to the 4b and 4 prompt tests and fixtures (F6).
- `artifacts/mobile/`
  - **new** `services/__tests__/chartClassesConsumers.test.ts`.
  - `services/whatsNew.ts`, `services/locales/ar.ts`, `services/locales/en.ts`.
- `docs/`
  - `status-log.md` (TOP entry).
  - `question-figures-live-checklist.md`: a "What to generate" row, a "Sign-off" row, and the "Not covered" paragraph.

---

### Task 1: `lib/figure` — mode `ogive` (gate, answer guard, layout, alt)

**Files:**
- Modify: `lib/figure/src/types.ts` (the `ogive` member above), `limits.ts` (`chartOgive*`), `chart.ts`, `chartFrame.ts` (extract `scaleNumbers`), `chartLayout.ts` (dispatch), `alt.ts`, `index.ts`
- Create: `lib/figure/src/chartLayout3.ts`, `lib/figure/src/__tests__/chartClasses.test.ts`, `lib/figure/src/__tests__/chartClassesLayout.test.ts`
- Modify: `lib/figure/src/__tests__/chartGen.ts` (fixtures)

**Interfaces:**
- Consumes: `isInt`, `onlyKeys`, `readStep`, `scaleFits`, `readNumber`, `rhs`, `NEGATIVE_ZERO`, `NON_FINITE`, `sums`, `CLASS_RANGE` (all file-local in `chart.ts`); `bestFit`, `cnt`, `columnPath`, `DEFAULT_BOX`, `empty`, `f1`, `looseStep`, `MIN_PLOT`, `textW`, `midLine`, `Attempt` from `chartFrame.ts`; `mathText` from `drawing.ts`; `num` from `alt.ts`.
- Produces:
  - `resolveChart(raw)` now returns an `ogive` figure.
  - `chartAnswerAgrees(f, key)` judges it. `chartLeaksAnswer(f, key) === false` for it.
  - `layoutChart(f, box, lang)` draws it.
  - `figureAltText(f, lang)` describes it.
  - Exported `layoutOgive(f: OgiveChart, box?: Box, lang?: 'ar'|'en'): Drawing`.
  - Exported helper `scaleNumbers(scale: string[], left: number, H: number, yAt: (k: number) => number, size: number): Prim[]` in `chartFrame.ts`.
  - Internal `edgeFrame(...)` in `chartLayout3.ts`, which Task 2 reuses.
  - Fixtures `OGIVE_MARKS`, `OGIVE_FLAT`, `randomOgive(seed)` in `chartGen.ts`.

- [ ] **Step 0: Record baselines** (see Global Constraints) and paste them into a scratch note for the PR body.

- [ ] **Step 1: Add the fixtures** to `lib/figure/src/__tests__/chartGen.ts`. Append the following at the end of the file. It reuses the file's private `rng(seed)`.

```ts
/** Marks of 40 pupils in classes of 10 from 20: frequencies 5, 5, 10, 10, 10 → cumulative 5, 10, 20, 30, 40 on a scale of 5 (8 steps; the axis runs to 45). */
export const OGIVE_MARKS = { kind: 'chart', mode: 'ogive', step: 5, from: 20, width: 10, cum: [5, 10, 20, 30, 40] };
/** Eight classes of 20 from 0 with an empty first and last class (flat segments), total 90 = 9 steps of 10: the gate's edge. */
export const OGIVE_FLAT = { kind: 'chart', mode: 'ogive', step: 10, from: 0, width: 20, cum: [0, 10, 10, 40, 60, 80, 90, 90] };

/** A random VALID ogive: 3-8 classes, a step from the set, non-decreasing multiples of the step, the total 1-9 steps and at most 200. */
export function randomOgive(seed: number): Extract<ChartFigure, { mode: 'ogive' }> {
  const r = rng(seed);
  const n = r.int(3, 8);
  const step = r.pick([1, 2, 5, 10, 20] as const);
  const width = r.pick([1, 2, 5, 10, 20, 25, 50] as const);
  const from = 10 * r.int(0, Math.floor((1000 - n * width) / 10 / 2));
  const topSteps = Math.min(9, Math.floor(200 / step));
  const total = r.int(1, topSteps);
  const marks = Array.from({ length: n - 1 }, () => r.int(0, total)).sort((a, b) => a - b);
  const cum = [...marks, total].map(k => k * step);
  return { kind: 'chart', mode: 'ogive', step, from, width, cum };
}
```

- [ ] **Step 2: Write the failing gate, agreement and alt tests** in the new `lib/figure/src/__tests__/chartClasses.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chartAnswerAgrees, chartLeaksAnswer, resolveChart } from '../chart.ts';
import { resolveFigure } from '../gate.ts';
import { figureAltText } from '../alt.ts';
import { FIGURE_LIMITS as L } from '../limits.ts';
import type { ChartFigure } from '../types.ts';
import { OGIVE_FLAT, OGIVE_MARKS, randomOgive } from './chartGen.ts';

type Ogive = Extract<ChartFigure, { mode: 'ogive' }>;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const og = (over: Record<string, unknown> = {}) => ({ ...clone(OGIVE_MARKS), ...over });
const bad = (label: string, raw: unknown) => it(`refuses ${label}`, () => assert.equal(resolveChart(raw), null));

describe('ogive: the gate', () => {
  it('every fixture and 300 random figures resolve unchanged, as a fresh object, under maxBytes', () => {
    for (const raw of [OGIVE_MARKS, OGIVE_FLAT, ...Array.from({ length: 300 }, (_, s) => randomOgive(s))]) {
      const out = resolveFigure(clone(raw));
      assert.deepEqual(out, raw);
      assert.notEqual(out, raw);
      assert.ok(JSON.stringify(out).length <= L.maxBytes);
    }
  });
  it('the largest legal ogive is under maxBytes', () => {
    const big = { kind: 'chart', mode: 'ogive', step: 20, from: 900, width: 12, cum: [20, 40, 60, 80, 100, 120, 140, 180] };
    assert.deepEqual(resolveChart(big), big);
    assert.ok(JSON.stringify(big).length <= L.maxBytes);
  });
  bad('2 classes', og({ cum: [10, 40] }));
  bad('9 classes', og({ cum: [5, 5, 5, 5, 5, 5, 5, 5, 5] }));
  bad('a value that falls', og({ cum: [5, 15, 10, 30, 40] }));
  bad('a value off the step', og({ cum: [5, 10, 21, 30, 40] }));
  bad('all zero', og({ cum: [0, 0, 0] }));
  bad('a total of 10 steps', og({ cum: [5, 10, 20, 30, 50] }));
  bad('a value over 200', { kind: 'chart', mode: 'ogive', step: 50, from: 0, width: 10, cum: [50, 100, 250] });
  bad('width 0', og({ width: 0 }));
  bad('width 101', og({ width: 101 }));
  bad('from 901', og({ from: 901 }));
  bad('from + classes × width over 1000', og({ from: 900, width: 30 }));
  bad('-0 in cum', og({ cum: [-0, 10, 20, 30, 40] }));
  bad('-0 as from', og({ from: -0 }));
  bad('1.5 in cum', og({ cum: [5, 10, 20, 30, 40.5] }));
  bad('NaN', og({ cum: [5, 10, NaN, 30, 40] }));
  bad('a string number', og({ cum: [5, 10, '20', 30, 40] }));
  bad('a hole', og({ cum: [5, , 20, 30, 40] })); // eslint-disable-line no-sparse-arrays
  bad('cum as an object', og({ cum: { 0: 5, 1: 10, 2: 20, length: 3 } }));
  bad('an extra key', og({ labels: ['a'] }));
  bad('step 3', og({ step: 3 }));
  bad('an own __proto__', JSON.parse('{"kind":"chart","mode":"ogive","step":5,"from":20,"width":10,"cum":[5,10,20,30,40],"__proto__":{"x":1}}'));
});

describe('ogive: the answer guard (R-O: the total, a point at a printed boundary, one class)', () => {
  const f = resolveChart(OGIVE_MARKS) as Ogive; // cum 5, 10, 20, 30, 40; frequencies 5, 5, 10, 10, 10
  it('agrees with every point, the total and every class frequency', () => {
    for (const k of ['5', '10', '20', '30', '40', '٤٠', 'x = 30', '40.0']) assert.equal(chartAnswerAgrees(f, k), true, k);
  });
  it('refuses what the curve does not determine: an interpolated reading, a sum of non-neighbours, the width, the step, near misses', () => {
    // 25 (a median read between 20 and 30), 35 (30 + 5), 15 (5 + 10, two classes), 45 (the axis top), 41, 0 (no class is empty), the width 10 is also a point so is not tested here
    for (const k of ['25', '35', '15', '45', '41', '0', '22.5', '-0', '−0', 'Infinity', '20%', '13/2', '1e1', '0x14', '20–30']) assert.equal(chartAnswerAgrees(f, k), false, k);
  });
  it('a class frequency of 0 agrees only when a class is empty', () => {
    assert.equal(chartAnswerAgrees(resolveChart(OGIVE_FLAT) as Ogive, '0'), true);
  });
  it('words are not judged', () => assert.equal(chartAnswerAgrees(f, 'الوسيط تقريبًا خمسة وعشرون'), true));
  it('nothing printed is a datum: chartLeaksAnswer is false for every key', () => {
    for (const k of ['5', '20', '40', '50', '70']) assert.equal(chartLeaksAnswer(f, k), false, k);
  });
});

describe('ogive: alt text', () => {
  it('states the axis span and the scale, never a cumulative value, a frequency or the number of classes', () => {
    for (let s = 0; s < 200; s++) {
      const f = randomOgive(s);
      const end = f.from + f.cum.length * f.width;
      const freq = f.cum.map((c, i) => c - (i ? f.cum[i - 1]! : 0));
      for (const lang of ['ar', 'en'] as const) {
        const alt = figureAltText(f, lang);
        const nums = (alt.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? []).map(Number).sort((a, b) => a - b);
        assert.deepEqual(nums, [f.from, end, f.step].sort((a, b) => a - b), `${lang} ${alt}`);
        void freq;
      }
      assert.match(figureAltText(f, 'ar'), /^منحنى تكراري تراكمي/);
      assert.match(figureAltText(f, 'en'), /^Cumulative frequency curve/);
    }
  });
});
```

- [ ] **Step 3: Write the failing layout tests** in the new `lib/figure/src/__tests__/chartClassesLayout.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { layoutChart } from '../chartLayout.ts';
import { figureSvg } from '../svg.ts';
import { resolveChart } from '../chart.ts';
import type { Prim } from '../drawing.ts';
import type { ChartFigure } from '../types.ts';
import { OGIVE_FLAT, OGIVE_MARKS, randomOgive } from './chartGen.ts';

const AR = '٠١٢٣٤٥٦٧٨٩';
const latin = (s: string) => s.replace(/[٠-٩]/g, d => String(AR.indexOf(d)));
const numbersIn = (ps: Prim[]) => ps.flatMap(p => (p.t === 'text' ? (latin(p.s).match(/\d+/g) ?? []).map(Number) : [])).sort((a, b) => a - b);
const texts = (ps: Prim[]) => ps.filter((p): p is Extract<Prim, { t: 'text' }> => p.t === 'text');
const BOXES = [{ w: 300, h: 240 }, { w: 262, h: 200 }, { w: 420, h: 300 }];
const width = (s: string, size = 14) => Math.max(10, (s.replace(/[⁦⁧⁩‭‬]/g, '').length * size * 8) / 14 + 4);

/** The scale an ogive prints: 0 up to one step above the total (at most ten intervals). */
const scaleOf = (top: number, step: number) => Array.from({ length: Math.min(10, Math.ceil(top / step) + 1) + 1 }, (_, k) => k * step);

describe('ogive: layout', () => {
  it('never throws, stays in the box, and prints exactly the scale and the boundaries (no cumulative value), in both languages', () => {
    for (let s = 0; s < 200; s++) {
      const f = randomOgive(s);
      const edges = Array.from({ length: f.cum.length + 1 }, (_, i) => f.from + i * f.width);
      for (const box of BOXES) for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, box, lang);
        for (const p of d.prims) {
          const pts = p.t === 'line' ? [p.a, p.b] : p.t === 'text' || p.t === 'dot' ? [p.at] : [];
          for (const q of pts) assert.ok(q.x >= 0 && q.x <= box.w && q.y >= 0 && q.y <= box.h, `${s} ${lang} ${JSON.stringify(p)}`);
        }
        const printed = numbersIn(d.prims);
        const allowed = new Set([...scaleOf(f.cum[f.cum.length - 1]!, f.step), ...edges]);
        for (const n of printed) assert.ok(allowed.has(n), `${s} ${lang}: ${n} is printed and is neither a scale number nor a boundary`);
        for (const e of edges) assert.ok(printed.includes(e), `${s} ${lang}: boundary ${e} is not printed`);
        // the caption is there, and holds no digit
        const cap = texts(d.prims).find(t => /التكرار التراكمي|Cumulative frequency/.test(t.s));
        assert.ok(cap && !/\d|[٠-٩]/.test(cap.s), `${s} ${lang} caption`);
        // no two text boxes overlap
        const tb = texts(d.prims).map(t => { const w = width(t.s, t.size ?? 14); const x0 = t.anchor === 'middle' ? t.at.x - w / 2 : t.anchor === 'end' ? t.at.x - w : t.at.x; return { x0, x1: x0 + w, y: t.at.y }; });
        for (let i = 0; i < tb.length; i++) for (let j = i + 1; j < tb.length; j++) {
          const a = tb[i]!, b = tb[j]!;
          if (Math.abs(a.y - b.y) < 8) assert.ok(a.x1 <= b.x0 + 0.5 || b.x1 <= a.x0 + 0.5, `${s} ${lang} ${box.w}: texts overlap`);
        }
      }
    }
  });
  it('a dot at every boundary, the first at (from, 0), each at its cumulative height within 1 px, joined left to right in both languages', () => {
    for (const raw of [OGIVE_MARKS, OGIVE_FLAT, ...Array.from({ length: 50 }, (_, s) => randomOgive(s))]) {
      const f = resolveChart(raw) as Extract<ChartFigure, { mode: 'ogive' }>;
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 240 }, lang);
        const dots = d.prims.filter((p): p is Extract<Prim, { t: 'dot' }> => p.t === 'dot');
        assert.equal(dots.length, f.cum.length + 1);
        const lines = d.prims.filter((p): p is Extract<Prim, { t: 'line' }> => p.t === 'line');
        const grid = lines.filter(l => l.dash).map(l => l.a.y);
        const baseY = lines.find(l => !l.dash && l.a.y === l.b.y)!.a.y;
        const topY = Math.min(...grid);
        const I = grid.length;
        const heights = [0, ...f.cum];
        dots.forEach((p, i) => {
          assert.ok(Math.abs((baseY - p.at.y) - (heights[i]! / (f.step * I)) * (baseY - topY)) <= 1, `${lang} point ${i}`);
          if (i > 0) assert.ok(p.at.x > dots[i - 1]!.at.x, `${lang}: left to right`);
        });
        const path = d.prims.find(p => p.t === 'path');
        assert.ok(path && path.t === 'path' && path.d.startsWith(`M ${dots[0]!.at.x} ${dots[0]!.at.y}`));
      }
    }
  });
  it('Arabic digits in Arabic, Latin digits in English, and the svg is left to right at its root', () => {
    const ar = layoutChart(resolveChart(OGIVE_MARKS)!, { w: 300, h: 240 }, 'ar');
    for (const t of texts(ar.prims)) assert.ok(!/[0-9]/.test(t.s), t.s);
    const en = layoutChart(resolveChart(OGIVE_MARKS)!, { w: 300, h: 240 }, 'en');
    for (const t of texts(en.prims)) assert.ok(!/[٠-٩]/.test(t.s), t.s);
    assert.match(figureSvg(resolveChart(OGIVE_MARKS)!, { w: 300, h: 240 }, 'ar'), /^<svg [^>]*direction="ltr"/);
  });
  it('a figure that skipped the gate draws something bounded and never throws', () => {
    for (const raw of [{ kind: 'chart', mode: 'ogive' }, { kind: 'chart', mode: 'ogive', cum: 'x' }, { kind: 'chart', mode: 'ogive', step: 0, from: -5, width: 1e9, cum: [1e9, -3, NaN, 7] }]) {
      assert.doesNotThrow(() => layoutChart(raw as unknown as ChartFigure, { w: 300, h: 240 }, 'ar'));
    }
  });
  it('the bar-chart family draws byte for byte what it drew before the scale numbers were moved into chartFrame', () => {
    // guarded by every existing chartLayout.test.ts case passing unchanged; nothing to add here beyond running them
  });
});
```

Read `svg.ts` before relying on `figureSvg`. If its export has another name (`drawingSvg` takes a `Drawing`, and the figure-level export is what `svg.ts:34` sits in), use that name, and keep the assertion on `direction="ltr"`.

- [ ] **Step 4: Run them and see them fail.**

Run: `cd lib/figure && node --experimental-strip-types --test src/__tests__/chartClasses.test.ts src/__tests__/chartClassesLayout.test.ts 2>&1 | grep -E "^# (pass|fail)|not ok" | head -20`
Expected: FAIL. `resolveChart` returns `null` for every ogive fixture, and the layout draws nothing.

- [ ] **Step 5: Implement the gate and the guard** in `lib/figure/src/chart.ts`:

```ts
type OgiveChart = Extract<ChartFigure, { mode: 'ogive' }>;
const OGIVE_KEYS = new Set(['kind', 'mode', 'step', 'from', 'width', 'cum']);

/**
 * A cumulative frequency curve. Every point sits on a gridline (a multiple of the step), so it is read exactly; a value never falls
 * (a cumulative frequency only grows); the total is at least one step and leaves the scale its one gridline above it.
 */
function resolveOgive(raw: Rec): OgiveChart | null {
  if (!onlyKeys(raw, OGIVE_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  const from = raw['from'];
  const width = raw['width'];
  if (!isInt(from) || from < 0 || from > L.chartOgiveFromMax || !isInt(width) || width < 1 || width > L.chartOgiveWidthMax) return null;
  const list = raw['cum'];
  if (!Array.isArray(list) || list.length < L.chartOgiveMin || list.length > L.chartOgiveMax) return null;
  if (from + list.length * width > L.chartOgiveEnd) return null;
  const cum: number[] = [];
  for (const v of list) {
    if (!isInt(v) || v < 0 || v > L.chartOgiveValueMax || v % step !== 0) return null;
    if (cum.length > 0 && v < cum[cum.length - 1]!) return null;
    cum.push(v);
  }
  const total = cum[cum.length - 1]!;
  if (total === 0 || !scaleFits(total, step)) return null;
  return { kind: 'chart', mode: 'ogive', step, from, width, cum };
}
```

In `resolveChart`, before the final `return null`, add `if (mode === 'ogive') return resolveOgive(raw);`.

```ts
/**
 * What a cumulative frequency curve determines (R-O): the cumulative frequency at each printed upper boundary (the last is the
 * total) and one class's frequency (two neighbouring points). Nothing read BETWEEN points (a median, a quartile, a percentile) is
 * here: it is an estimate no gate can call wrong, so a bare-number key for it drops the drawing.
 */
function ogiveDetermined(f: OgiveChart): Set<number> {
  const ok = new Set<number>(f.cum);
  f.cum.forEach((c, i) => ok.add(c - (i === 0 ? 0 : f.cum[i - 1]!)));
  return ok;
}
```

In `chartAnswerAgrees`, add `: mode === 'ogive' ? ogiveDetermined(f as OgiveChart)` to the `determined` chain, before `: null`. `chartLeaksAnswer` is unchanged: it returns `false` for every mode but `pie`. Update the file's header comment to add `ogive` to the mode list, with one sentence: "an `ogive` prints its scale and its class boundaries, never a cumulative value".

- [ ] **Step 6: Extract `scaleNumbers`** in `lib/figure/src/chartFrame.ts`. Move the thinning loop out of `scaleFrame` **verbatim**:

```ts
/**
 * The scale's numbers, one at each gridline, thinned only when a small box cannot keep neighbours apart (the top gridline and the
 * baseline stay labelled). `scale[k]` is the text of gridline k. Shared by `scaleFrame` and the boundary charts (`chartLayout3.ts`).
 */
export function scaleNumbers(scale: string[], left: number, H: number, yAt: (k: number) => number, size: number): Prim[] {
  const I = scale.length - 1;
  const labels: Prim[] = [];
  const every = Math.max(1, Math.ceil((1.15 * size + 2) / (H / I || 1)));
  for (let k = 0; k <= I; k++) {
    if (every > 1) {
      const kept = k === I || (k % every === 0 && I - k >= every && (k > 0 || I >= every));
      if (!kept) continue;
    }
    labels.push({ t: 'text', at: { x: f1(left - 4), y: f1(midLine(yAt(k), size)) }, s: scale[k]!, tone: 'ink', anchor: 'end', ...(size !== 14 ? { size } : {}) });
  }
  return labels;
}
```

In `scaleFrame`, replace the old `const labels: Prim[] = []; const every = …; for (…) {…}` block with `const labels: Prim[] = scaleNumbers(scale, left, H, yAt, size);`. Then append the names exactly as before. Extend the header comment: "`chartLayout3.ts` draws the ogive and the density histogram with `scaleNumbers` and its own boundary axis."

- [ ] **Step 7: Create `lib/figure/src/chartLayout3.ts`**:

```ts
/**
 * The two charts drawn over class BOUNDARIES rather than equal slots (question figures slice 4c): the cumulative frequency curve
 * (`ogive`) and the histogram of unequal classes (`density-histogram`). Pure, like `chartLayout2.ts`: a figure and a box in,
 * primitives out, only the existing `Prim` types; it imports only `chartFrame.ts` and `drawing.ts`, never `chartLayout.ts`, so the
 * import graph stays a chain (`chartLayout.ts` → this file → `chartFrame.ts`).
 *
 * WHAT IS PRINTED is decided here: the vertical scale (a number at each gridline, 0 up to one step above the top, as every scaled
 * chart), an axis caption («التكرار التراكمي» / «الكثافة التكرارية»: the reader must know what a height is), and a number at EVERY
 * boundary under the baseline, placed to scale and staggered into rows when neighbours would touch. NEVER a cumulative value, a
 * density or a frequency. Left to right in both languages (nothing mirrored).
 */
import { bestFit, cnt, columnPath, DEFAULT_BOX, empty, f1, looseStep, MIN_PLOT, scaleNumbers, textW, type Attempt } from './chartFrame.ts';
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import type { ChartFigure } from './types.ts';

type OgiveChart = Extract<ChartFigure, { mode: 'ogive' }>;

const POINT_R = 3;
const TICK = 4;
export const CLASS_CAPTION = {
  ogive: { ar: 'التكرار التراكمي', en: 'Cumulative frequency' },
  density: { ar: 'الكثافة التكرارية', en: 'Frequency density' },
} as const;

type EdgeFrame = { prims: Prim[]; texts: Prim[]; xAt: (v: number) => number; yAt: (k: number) => number; baseY: number; I: number; fits: boolean };

/** The frame both charts share: the caption, the scale, dashed gridlines, the baseline, and a tick and a label at every edge, to scale. */
export function edgeFrame(edges: number[], step: number, top: number, caption: string, box: Box, lang: 'ar' | 'en', size: number): EdgeFrame {
  const I = Math.max(1, Math.min(10, Math.ceil(top / step) + 1));
  const scale = Array.from({ length: I + 1 }, (_, k) => mathText(String(k * step), lang));
  const left = Math.ceil(Math.max(...scale.map(s => textW(s, size)))) + 6;
  const right = box.w - 12;
  const e0 = edges[0]!;
  const span = Math.max(1, edges[edges.length - 1]! - e0);
  const xAt = (v: number) => left + ((v - e0) / span) * (right - left);

  // Edge labels left to right; each takes the first row whose last label ends 3 px before it begins.
  const lastEnd: number[] = [];
  const placed = edges.map(v => {
    const s = mathText(String(v), lang);
    const w = textW(s, size);
    const cx = Math.min(Math.max(xAt(v), 2 + w / 2), box.w - 2 - w / 2);
    let row = lastEnd.findIndex(end => cx - w / 2 >= end + 3);
    if (row < 0) { row = lastEnd.length; lastEnd.push(-Infinity); }
    lastEnd[row] = cx + w / 2;
    return { s, cx, row };
  });
  const sz = size !== 14 ? { size } : {};
  const pitch = 1.15 * size + 3;
  const capY = 2 + 0.86 * size;
  const topY = capY + 0.3 * size + 6;
  const baseY = box.h - (9 + lastEnd.length * pitch);
  const H = Math.max(0, baseY - topY);
  const yAt = (k: number) => baseY - (k / I) * H;
  const cap = mathText(caption, lang);
  const fits = H >= MIN_PLOT && left + textW(cap, size) <= box.w - 2 && lastEnd.length <= 2;

  const prims: Prim[] = [
    { t: 'line', a: { x: f1(left), y: f1(baseY) }, b: { x: f1(right), y: f1(baseY) }, tone: 'ink' },
    { t: 'line', a: { x: f1(left), y: f1(baseY) }, b: { x: f1(left), y: f1(yAt(I)) }, tone: 'ink' },
  ];
  for (let k = 1; k <= I; k++) prims.push({ t: 'line', a: { x: f1(left), y: f1(yAt(k)) }, b: { x: f1(right), y: f1(yAt(k)) }, tone: 'muted', dash: true });
  for (const v of edges) prims.push({ t: 'line', a: { x: f1(xAt(v)), y: f1(baseY) }, b: { x: f1(xAt(v)), y: f1(baseY + TICK) }, tone: 'ink' });
  const texts: Prim[] = [
    { t: 'text', at: { x: f1(left), y: f1(capY) }, s: cap, tone: 'ink', anchor: 'start', ...sz },
    ...scaleNumbers(scale, left, H, yAt, size),
    ...placed.map((p): Prim => ({ t: 'text', at: { x: f1(p.cx), y: f1(baseY + 8 + 0.86 * size + p.row * pitch) }, s: p.s, tone: 'ink', anchor: 'middle', ...sz })),
  ];
  return { prims, texts, xAt, yAt, baseY, I, fits };
}

function ogiveAttempt(f: OgiveChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const raw = (f as { cum?: unknown }).cum;
  const cum = (Array.isArray(raw) ? raw : []).slice(0, 8).map(v => cnt(v, 200));
  if (cum.length === 0) return { drawing: empty(box), fits: true };
  const step = looseStep(f);
  const from = cnt((f as { from?: unknown }).from, 1000);
  const width = Math.max(1, cnt((f as { width?: unknown }).width, 1000));
  const edges = Array.from({ length: cum.length + 1 }, (_, i) => from + i * width);
  const fr = edgeFrame(edges, step, Math.max(...cum), CLASS_CAPTION.ogive[lang], box, lang, size);
  const yOf = (c: number) => fr.yAt(Math.min(fr.I, c / step));
  // The curve starts at (from, 0), then one point at each upper boundary; a polyline (R-O), drawn in the mark tone, with no value on any point.
  const pts = [{ x: fr.xAt(from), y: fr.baseY }, ...cum.map((c, i) => ({ x: fr.xAt(edges[i + 1]!), y: yOf(c) }))];
  const prims: Prim[] = [...fr.prims];
  prims.push({ t: 'path', d: pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${f1(p.x)} ${f1(p.y)}`).join(' '), tone: 'mark' });
  for (const p of pts) prims.push({ t: 'dot', at: { x: f1(p.x), y: f1(p.y) }, r: POINT_R, tone: 'mark' });
  prims.push(...fr.texts);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits };
}

export function layoutOgive(f: OgiveChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => ogiveAttempt(f, box, lang, size));
}

void columnPath; // used by the density histogram (Task 2)
```

In `chartLayout.ts`: `import { layoutOgive } from './chartLayout3.ts';`, add the local type `type OgiveChart = Extract<ChartFigure, { mode: 'ogive' }>;`, and before `return empty(box);` add `if (mode === 'ogive') return layoutOgive(f as OgiveChart, box, lang);`. In `index.ts`, add `export * from './chartLayout3.ts';`.

- [ ] **Step 8: Write the alt text** in `lib/figure/src/alt.ts`, inside `chartAlt`, next to the histogram branch:

```ts
  // A cumulative frequency curve states its axis (the first lower and the last upper boundary) and its vertical scale, never a
  // cumulative value, a class frequency or the number of classes.
  if (f.mode === 'ogive') {
    const end = f.from + f.cum.length * f.width;
    return ar
      ? `منحنى تكراري تراكمي على محور من ${num(f.from, lang)} إلى ${num(end, lang)}. تدريج المحور الرأسي ${num(f.step, lang)}`
      : `Cumulative frequency curve on an axis from ${f.from} to ${end}. The vertical scale goes up in steps of ${f.step}`;
  }
```

Add «an ogive its axis and step» to the doc comment's list.

- [ ] **Step 9: Run** `cd lib/figure && pnpm test 2>&1 | grep -E "^# (pass|fail)|^not ok"`. Expected: no `not ok`. The count is the baseline plus the new tests, and every existing `chartLayout.test.ts` case still passes; that proves the `scaleNumbers` extraction changed no drawing. Then run root `pnpm run typecheck`. Expected: clean.

- [ ] **Step 10: Commit**

```bash
git add lib/figure/src/types.ts lib/figure/src/limits.ts lib/figure/src/chart.ts lib/figure/src/chartFrame.ts lib/figure/src/chartLayout.ts lib/figure/src/chartLayout3.ts lib/figure/src/alt.ts lib/figure/src/index.ts lib/figure/src/__tests__/chartGen.ts lib/figure/src/__tests__/chartClasses.test.ts lib/figure/src/__tests__/chartClassesLayout.test.ts
git diff --cached --stat   # no "Bin" line, no file you did not touch
git commit -m "lib/figure: the chart kind — the cumulative frequency curve (ogive)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb"
```

---

### Task 2: `lib/figure` — mode `density-histogram`

**Files:**
- Modify: `lib/figure/src/types.ts`, `limits.ts` (`chartDensity*`), `chart.ts`, `chartLayout3.ts`, `chartLayout.ts`, `alt.ts`, `__tests__/chartGen.ts`, `__tests__/chartClasses.test.ts`, `__tests__/chartClassesLayout.test.ts`

**Interfaces:**
- Consumes: Task 1's `edgeFrame`, `CLASS_CAPTION`, test helpers and file structure; `isStepped`, `CLASS_RANGE`, `ARABIC_DIGITS` in `chart.ts`.
- Produces:
  - `resolveChart`, `chartAnswerAgrees`, `layoutChart` and `figureAltText` cover `density-histogram`.
  - Exported `layoutDensity(f: DensityChart, box?: Box, lang?: 'ar'|'en'): Drawing`.
  - Fixtures `DENSITY_TV`, `DENSITY_WIDE`, `randomDensity(seed)`.

- [ ] **Step 1: Fixtures** (append to `chartGen.ts`):

```ts
/** Television time in minutes: classes 0–10, 10–20, 20–40, 40–60 (widths 10, 10, 20, 20), densities 2, 5, 4, 1 → frequencies 20, 50, 80, 20 (total 170). The densest class (10–20) is NOT the one with the most (20–40): the lesson's point. */
export const DENSITY_TV = { kind: 'chart', mode: 'density-histogram', step: 1, edges: [0, 10, 20, 40, 60], densities: [2, 5, 4, 1] };
/** Six classes from 100 to 500 (widths 50, 50, 100, 100, 50, 50), an empty last class, total 900: the class-count and total edges. */
export const DENSITY_WIDE = { kind: 'chart', mode: 'density-histogram', step: 1, edges: [100, 150, 200, 300, 400, 450, 500], densities: [1, 2, 4, 3, 1, 0] };

/** A random VALID density histogram: 3-6 classes of widths unit × (1..4), not all equal; densities multiples of the step, not all zero; total ≤ 999. */
export function randomDensity(seed: number): Extract<ChartFigure, { mode: 'density-histogram' }> {
  const r = rng(seed);
  for (;;) {
    const n = r.int(3, 6);
    const unit = r.pick([1, 2, 5, 10] as const);
    const mult = Array.from({ length: n }, () => r.int(1, 4));
    if (mult.every(m => m === mult[0])) continue;
    const edges = [5 * r.int(0, 20)];
    for (const m of mult) edges.push(edges[edges.length - 1]! + m * unit);
    const step = r.pick([1, 2, 5, 10] as const);
    const densities = Array.from({ length: n }, () => r.int(0, 9) * step);
    if (densities.every(d => d === 0)) continue;
    if (densities.reduce((s, d, i) => s + d * (edges[i + 1]! - edges[i]!), 0) > 999) continue;
    return { kind: 'chart', mode: 'density-histogram', step, edges, densities };
  }
}
```

- [ ] **Step 2: Failing tests.** Append to `chartClasses.test.ts`:

```ts
import { DENSITY_TV, DENSITY_WIDE, randomDensity } from './chartGen.ts';
type Density = Extract<ChartFigure, { mode: 'density-histogram' }>;
const dh = (over: Record<string, unknown> = {}) => ({ ...clone(DENSITY_TV), ...over });

describe('density-histogram: the gate', () => {
  it('every fixture and 300 random figures resolve unchanged, under maxBytes', () => {
    for (const raw of [DENSITY_TV, DENSITY_WIDE, ...Array.from({ length: 300 }, (_, s) => randomDensity(s))]) {
      assert.deepEqual(resolveFigure(clone(raw)), raw);
      assert.ok(JSON.stringify(raw).length <= L.maxBytes);
    }
  });
  bad('equal widths (that is the histogram mode)', dh({ edges: [0, 10, 20, 30, 40] }));
  bad('a class 5 times another', dh({ edges: [0, 10, 20, 70, 80] }));
  bad('2 classes', dh({ edges: [0, 10, 30], densities: [2, 5] }));
  bad('7 classes', dh({ edges: [0, 1, 2, 4, 6, 8, 9, 10], densities: [1, 1, 1, 1, 1, 1, 1] }));
  bad('edges one short', dh({ edges: [0, 10, 20, 40] }));
  bad('edges not increasing', dh({ edges: [0, 20, 10, 40, 60] }));
  bad('a repeated edge', dh({ edges: [0, 10, 10, 40, 60] }));
  bad('an edge over 1000', dh({ edges: [960, 970, 980, 1000, 1020] }));
  bad('a fractional density (R-P: 6.5 × 2 = 13 is whole, and still refused: F2)', dh({ densities: [2, 6.5, 4, 1] }));
  bad('a density off the step', { ...clone(DENSITY_TV), step: 2, densities: [2, 5, 4, 2] });
  bad('all zero', dh({ densities: [0, 0, 0, 0] }));
  bad('10 steps', dh({ densities: [2, 10, 4, 1] }));
  bad('a total over 999', dh({ edges: [0, 100, 200, 400, 600], densities: [1, 2, 3, 1] }));
  bad('-0', dh({ densities: [2, -0, 4, 1] }));
  bad('a hole', dh({ densities: [2, , 4, 1] })); // eslint-disable-line no-sparse-arrays
  bad('edges as an object', dh({ edges: { 0: 0, 1: 10, length: 2 } }));
  bad('an extra key', dh({ frequencies: [20, 50, 80, 20] }));
  bad('an own __proto__', JSON.parse('{"kind":"chart","mode":"density-histogram","step":1,"edges":[0,10,20,40,60],"densities":[2,5,4,1],"__proto__":{}}'));
});

describe('density-histogram: the answer guard (R-P: a frequency, the total, the densest class)', () => {
  const f = resolveChart(DENSITY_TV) as Density; // frequencies 20, 50, 80, 20; total 170; densest 10–20
  it('agrees with each frequency, the total, and the densest class written as its two edges', () => {
    for (const k of ['20', '50', '80', '170', '١٧٠', '10–20', '10-20', '١٠–٢٠']) assert.equal(chartAnswerAgrees(f, k), true, k);
  });
  it('refuses a density read alone, another class label, a wrong range, a near miss', () => {
    for (const k of ['5', '2', '4', '1', '20–40', '0–10', '10–19', '10—20', '171', '100', '-0', '50%', '13/2']) assert.equal(chartAnswerAgrees(f, k), false, k);
  });
  it('with two tallest bars no label agrees', () => {
    const tie = resolveChart(dh({ densities: [5, 5, 4, 1] })) as Density;
    assert.equal(chartAnswerAgrees(tie, '0–10'), false);
    assert.equal(chartAnswerAgrees(tie, '10–20'), false);
  });
  it('nothing printed is a datum', () => { for (const k of ['10', '20', '60']) assert.equal(chartLeaksAnswer(f, k), false); });
});

describe('density-histogram: alt text', () => {
  it('states the axis span and the density scale, never a density, a frequency, an edge between or the number of classes', () => {
    for (let s = 0; s < 200; s++) {
      const f = randomDensity(s);
      for (const lang of ['ar', 'en'] as const) {
        const alt = figureAltText(f, lang);
        const nums = (alt.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? []).map(Number).sort((a, b) => a - b);
        assert.deepEqual(nums, [f.edges[0]!, f.edges[f.edges.length - 1]!, f.step].sort((a, b) => a - b), alt);
      }
      assert.match(figureAltText(f, 'ar'), /^مدرج تكراري بالكثافة التكرارية لفئات غير متساوية الطول/);
    }
  });
});
```

Append to `chartClassesLayout.test.ts`:

```ts
import { DENSITY_TV, DENSITY_WIDE, randomDensity } from './chartGen.ts';

describe('density-histogram: layout', () => {
  it('prints exactly the density scale and the edges; every edge printed; caption present; in the box; no overlap', () => {
    for (let s = 0; s < 200; s++) {
      const f = randomDensity(s);
      for (const box of BOXES) for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, box, lang);
        const printed = numbersIn(d.prims);
        const allowed = new Set([...scaleOf(Math.max(...f.densities), f.step), ...f.edges]);
        for (const n of printed) assert.ok(allowed.has(n), `${s} ${lang}: ${n}`);
        for (const e of f.edges) assert.ok(printed.includes(e), `${s} ${lang}: edge ${e}`);
        assert.ok(texts(d.prims).some(t => /الكثافة التكرارية|Frequency density/.test(t.s)));
      }
    }
  });
  it('bars touch, each as wide as its class to scale and as tall as its density within 1 px, left to right in both languages', () => {
    for (const raw of [DENSITY_TV, DENSITY_WIDE, ...Array.from({ length: 50 }, (_, s) => randomDensity(s))]) {
      const f = resolveChart(raw) as Extract<ChartFigure, { mode: 'density-histogram' }>;
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 240 }, lang);
        const bars = d.prims.filter((p): p is Extract<Prim, { t: 'path' }> => p.t === 'path').map(p => {
          const n = p.d.split(/[ML ]+/).filter(Boolean).slice(0, 8).map(Number); // the outline rect: x0 y0 x1 y0 x1 y1 x0 y1
          return { x0: n[0]!, yTop: n[1]!, x1: n[2]!, base: n[5]! };
        });
        assert.equal(bars.length, f.densities.length);
        const span = f.edges[f.edges.length - 1]! - f.edges[0]!;
        const plotW = bars[bars.length - 1]!.x1 - bars[0]!.x0;
        const lines = d.prims.filter((p): p is Extract<Prim, { t: 'line' }> => p.t === 'line');
        const grid = lines.filter(l => l.dash).map(l => l.a.y);
        const I = grid.length, topY = Math.min(...grid);
        bars.forEach((b, i) => {
          if (i > 0) assert.ok(Math.abs(b.x0 - bars[i - 1]!.x1) <= 0.1, 'touching');
          assert.ok(Math.abs((b.x1 - b.x0) - ((f.edges[i + 1]! - f.edges[i]!) / span) * plotW) <= 1, 'width to scale');
          assert.ok(Math.abs((b.base - b.yTop) - (f.densities[i]! / (f.step * I)) * (b.base - topY)) <= 1, 'height = density');
        });
      }
    }
  });
});
```

- [ ] **Step 3: Run them and see them fail**: `cd lib/figure && node --experimental-strip-types --test src/__tests__/chartClasses.test.ts src/__tests__/chartClassesLayout.test.ts 2>&1 | grep -c "^not ok"`. Expected: a count above 0.

- [ ] **Step 4: Implement the gate and the guard** in `chart.ts`:

```ts
type DensityChart = Extract<ChartFigure, { mode: 'density-histogram' }>;
const DENSITY_KEYS = new Set(['kind', 'mode', 'step', 'edges', 'densities']);

/**
 * A histogram of unequal classes (R-P): bar height = frequency density, area = frequency. Densities are whole numbers on the bar
 * chart's scale (plan finding F2: a decimal scale label is printed nowhere today), so a class's frequency, density × width, is a
 * whole number by construction. Equal widths are the `histogram` mode and are refused here.
 */
function resolveDensity(raw: Rec): DensityChart | null {
  if (!onlyKeys(raw, DENSITY_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  const e = raw['edges'];
  const d = raw['densities'];
  if (!Array.isArray(e) || !Array.isArray(d) || d.length < L.chartDensityMin || d.length > L.chartDensityMax || e.length !== d.length + 1) return null;
  const edges: number[] = [];
  for (const v of e) {
    if (!isInt(v) || v < 0 || v > L.chartDensityEnd || (edges.length > 0 && v <= edges[edges.length - 1]!)) return null;
    edges.push(v);
  }
  const widths = edges.slice(1).map((v, i) => v - edges[i]!);
  const narrow = Math.min(...widths);
  const wide = Math.max(...widths);
  if (narrow === wide || wide > L.chartDensityWidthRatio * narrow) return null;
  const densities: number[] = [];
  let top = 0;
  let total = 0;
  for (let i = 0; i < d.length; i++) {
    const v = d[i];
    if (!isStepped(v, step)) return null;
    top = Math.max(top, v);
    total += v * widths[i]!;
    densities.push(v);
  }
  if (top === 0 || !scaleFits(top, step) || total > L.chartDensityTotalMax) return null;
  return { kind: 'chart', mode: 'density-histogram', step, edges, densities };
}

/** Each class's frequency: its density times its width. */
const densityFrequencies = (f: DensityChart): number[] => f.densities.map((v, i) => v * (f.edges[i + 1]! - f.edges[i]!));
/** What a density histogram determines as a number (R-P): each class's frequency and the total. A density alone is not here. */
function densityDetermined(f: DensityChart): Set<number> {
  const fr = densityFrequencies(f);
  return new Set<number>([...fr, sums(fr)]);
}
/** The index of the ONE tallest bar, or null when two tie. */
function densestIndex(f: DensityChart): number | null {
  const top = Math.max(...f.densities);
  const at = f.densities.indexOf(top);
  return f.densities.lastIndexOf(top) === at ? at : null;
}
/**
 * «Which class has the greatest frequency density?» is answered with the class's two edges as the drawing prints them, «lo–hi»
 * (a hyphen or an en dash). True only for the unique densest class; false for any other range; null when the key is not
 * range-shaped (the number rules judge it).
 */
function densityLabelKey(f: DensityChart, t: string): boolean | null {
  const m = CLASS_RANGE.exec(t);
  if (!m) return null;
  if (m[2] !== '-' && m[2] !== '–') return false;
  const digits = (s: string) => Number(s.replace(/[٠-٩]/g, c => String(ARABIC_DIGITS.indexOf(c))));
  const i = f.edges.indexOf(digits(m[1]!));
  return i >= 0 && f.edges[i + 1] === digits(m[3]!) && densestIndex(f) === i;
}
```

In `resolveChart`, add `if (mode === 'density-histogram') return resolveDensity(raw);`. In `chartAnswerAgrees`, add the label check right after the histogram one:

```ts
  if (mode === 'density-histogram') {
    const label = densityLabelKey(f as DensityChart, t);
    if (label !== null) return label;
  }
```

Then add `: mode === 'density-histogram' ? densityDetermined(f as DensityChart)` to the chain. `CLASS_RANGE` and `ARABIC_DIGITS` are declared further down the file than `resolveDensity`. Move both declarations above their first use, or keep the helpers below them; check that `node --test` does not hit a TDZ error. Update the header comment.

- [ ] **Step 5: Layout** in `chartLayout3.ts`. Remove the `void columnPath;` line and add:

```ts
type DensityChart = Extract<ChartFigure, { mode: 'density-histogram' }>;

function densityAttempt(f: DensityChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  // A figure that skipped the gate: keep only edges that increase, and one density per class between them.
  const rawE = (f as { edges?: unknown }).edges;
  const edges: number[] = [];
  for (const v of (Array.isArray(rawE) ? rawE : []).slice(0, 7)) {
    const n = cnt(v, 1000);
    if (edges.length === 0 || n > edges[edges.length - 1]!) edges.push(n);
  }
  const rawD = (f as { densities?: unknown }).densities;
  const dens = (Array.isArray(rawD) ? rawD : []).slice(0, Math.max(0, edges.length - 1)).map(v => cnt(v, 100));
  if (dens.length === 0) return { drawing: empty(box), fits: true };
  const step = looseStep(f);
  const used = edges.slice(0, dens.length + 1);
  const fr = edgeFrame(used, step, Math.max(...dens), CLASS_CAPTION.density[lang], box, lang, size);
  // The bars TOUCH and each is as wide as its class: area is the frequency, which is what the lesson is about.
  const prims: Prim[] = [...fr.prims];
  dens.forEach((v, i) => prims.push(columnPath('vertical', fr.xAt(used[i]!), fr.yAt(Math.min(fr.I, v / step)), fr.xAt(used[i + 1]!), fr.baseY)));
  prims.push(...fr.texts);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits };
}

export function layoutDensity(f: DensityChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => densityAttempt(f, box, lang, size));
}
```

In `chartLayout.ts`, extend the import to `{ layoutDensity, layoutOgive }`, add the `DensityChart` local type, and add `if (mode === 'density-histogram') return layoutDensity(f as DensityChart, box, lang);`.

- [ ] **Step 6: Alt** (`alt.ts`, beside the ogive branch):

```ts
  // A density histogram says it draws frequency density over unequal classes, its axis span and its density scale; never a density,
  // a frequency, an edge in between or the number of classes.
  if (f.mode === 'density-histogram') {
    const a = f.edges[0]!;
    const b = f.edges[f.edges.length - 1]!;
    return ar
      ? `مدرج تكراري بالكثافة التكرارية لفئات غير متساوية الطول على محور من ${num(a, lang)} إلى ${num(b, lang)}. تدريج الكثافة ${num(f.step, lang)}`
      : `Frequency density histogram of unequal classes on an axis from ${a} to ${b}. The density scale goes up in steps of ${f.step}`;
  }
```

- [ ] **Step 7: Run** the `lib/figure` suite (report the count against the baseline; no `not ok`), then root `pnpm run typecheck`.
- [ ] **Step 8: Commit** with the named paths and the trailers. Message: `lib/figure: the chart kind — histograms of unequal classes (frequency density)`.

---

### Task 3: `lib/math-practice` — the three lessons' families, golden first

**Files:**
- Create: `lib/math-practice/src/__tests__/chartClassesGolden.ts`, `__tests__/chartClassesGolden.test.ts`, `__tests__/fixtures/chartClassesGolden.json` (all **first commit**), `src/chartFigureClasses.ts`, `__tests__/chartFigureClasses.test.ts`
- Modify: `src/stats.ts` (`grouped`, `cumulative`), `src/lessonFits.ts` (`histogramG9`), `__tests__/chartFigure.test.ts:447`, `__tests__/chartFigureMore.test.ts` (F6)

**Interfaces:**
- Consumes: Tasks 1–2 (`resolveFigure`, the two shapes); `AS_DRAWN`, `byNearness`, `ints`, `sum`, `CHART_FIGURE_P` from `chartFigure.ts`; `int`, `pick`, `Draft`, `Rng` from `topicKit.ts`; `seeded`, `TIERS` from `__tests__/chartMoreGolden.ts`.
- Produces:
  - `CLASS_FAMILIES` (readonly tuple of the nine family names below) and `type ClassFamily`.
  - `classChartDraft(rng: Rng, diff: 'easy'|'medium'|'hard', family: ClassFamily): Draft`.
  - `groupedClassFamilies(kind: number): readonly ClassFamily[]`.
  - `OGIVE_FAMILIES`, `DENSITY_FAMILIES`.
  - The families: `g6hist_total`, `g6hist_tallest`, `g6hist_from` (G6, mode `histogram`); `ogive_total`, `ogive_at`, `ogive_class` (G10); `dens_freq`, `dens_total`, `dens_densest` (G9). Every `eq` starts `chart <family> `.

- [ ] **Step 1: Record the golden first: its own commit, no behaviour change.** Create `lib/math-practice/src/__tests__/chartClassesGolden.ts`:

```ts
/**
 * The golden draw for the templates the slice-4c figures hook into: `grouped_g6` (G6 «الجداول والمخططات التكرارية ذات الفئات»),
 * `grouped_g9` (the SAME factory, never hooked: pinned to prove the grade guard keeps Grade 9 untouched) and `cumulative` (G10
 * «المنحنى التكراري التراكمي»). `histogram_g9` (hooked for its kind 4) is already pinned by `chartMoreGolden.ts`, unchanged.
 * Recorded from the unmodified templates in the commit before any hook, generated twice, byte-identical.
 */
import { createHash } from 'node:crypto';
import { STATS_TOPICS } from '../stats.ts';
import { seeded, TIERS, SEEDS } from './chartMoreGolden.ts';

export const HOOKED_CLASSES: Array<{ id: string; grade: number }> = [
  { id: 'grouped_g6', grade: 6 },
  { id: 'grouped_g9', grade: 9 },
  { id: 'cumulative', grade: 10 },
];

export function drawClassVariant(id: string, grade: number, diff: (typeof TIERS)[number], asWord: boolean): string {
  const topic = STATS_TOPICS.find(t => t.id === id);
  if (!topic) throw new Error(`no template ${id}`);
  const rows: unknown[] = [];
  for (let s = 0; s < SEEDS; s++) {
    const rng = seeded(s * 7919 + 11);
    const item = topic.make({ rng, diff, grade, ...(asWord ? { word: true } : {}) });
    rows.push([item, rng()]);
  }
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

export function drawClassesGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grade } of HOOKED_CLASSES) for (const diff of TIERS) out[`${id}/${grade}/${diff}`] = drawClassVariant(id, grade, diff, false);
  return out;
}
```

Create `__tests__/chartClassesGolden.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOKED_CLASSES, drawClassVariant, drawClassesGolden } from './chartClassesGolden.ts';
import { TIERS } from './chartMoreGolden.ts';

const here = dirname(fileURLToPath(import.meta.url));
const GOLDEN: Record<string, string> = JSON.parse(readFileSync(join(here, 'fixtures', 'chartClassesGolden.json'), 'utf8'));

describe('the templates the slice-4c figures hook into', () => {
  it('a default draw is byte for byte what it was before the hooks', () => {
    const now = drawClassesGolden();
    assert.deepEqual(Object.keys(now), Object.keys(GOLDEN));
    for (const k of Object.keys(GOLDEN)) assert.equal(now[k], GOLDEN[k], `${k}: a default draw changed, or the random stream moved`);
  });
  it('a `word` draw equals the plain one (no hook reads `word`)', () => {
    for (const { id, grade } of HOOKED_CLASSES) for (const diff of TIERS) assert.equal(drawClassVariant(id, grade, diff, true), drawClassVariant(id, grade, diff, false), `${id}/${diff}`);
  });
});
```

`chartMoreGolden.ts` exports `seeded`, `TIERS` and `SEEDS`; confirm `SEEDS` is exported before relying on it. Record the fixture twice and compare:

```bash
cd lib/math-practice
node --experimental-strip-types -e "import('./src/__tests__/chartClassesGolden.ts').then(m => process.stdout.write(JSON.stringify(m.drawClassesGolden(), null, 1) + '\n'))" > src/__tests__/fixtures/chartClassesGolden.json
node --experimental-strip-types -e "import('./src/__tests__/chartClassesGolden.ts').then(m => process.stdout.write(JSON.stringify(m.drawClassesGolden(), null, 1) + '\n'))" | diff - src/__tests__/fixtures/chartClassesGolden.json && echo IDENTICAL
node --experimental-strip-types --test src/__tests__/chartClassesGolden.test.ts 2>&1 | grep -E "^# (pass|fail)"
```

Expected: `IDENTICAL`, then `# pass 2`, `# fail 0`. Also run `chartMoreGolden.test.ts`; it must pass, since it pins `histogram_g9`. Commit **only these three files**:

```bash
git add lib/math-practice/src/__tests__/chartClassesGolden.ts lib/math-practice/src/__tests__/chartClassesGolden.test.ts lib/math-practice/src/__tests__/fixtures/chartClassesGolden.json
git commit -m "math-practice: golden draw for the class-interval, cumulative-frequency and grouped templates" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb"
```

- [ ] **Step 2: Write the failing family tests** in the new `__tests__/chartFigureClasses.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, figureAnswerAgrees, figureLeaksAnswer, resolveFigure, type ChartFigure } from '@workspace/figure';
import { CLASS_FAMILIES, classChartDraft, groupedClassFamilies, type ClassFamily } from '../chartFigureClasses.ts';
import { STATS_TOPICS } from '../stats.ts';
import { LESSON_FIT_TOPICS } from '../lessonFits.ts';
import { topicFor } from '../topics.ts';
import { TIERS, seeded } from './chartMoreGolden.ts';
import type { Draft } from '../topicKit.ts';

type Hist = Extract<ChartFigure, { mode: 'histogram' }>;
type Ogive = Extract<ChartFigure, { mode: 'ogive' }>;
type Dens = Extract<ChartFigure, { mode: 'density-histogram' }>;
const MODE: Record<ClassFamily, string> = {
  g6hist_total: 'histogram', g6hist_tallest: 'histogram', g6hist_from: 'histogram',
  ogive_total: 'ogive', ogive_at: 'ogive', ogive_class: 'ogive',
  dens_freq: 'density-histogram', dens_total: 'density-histogram', dens_densest: 'density-histogram',
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const digitRuns = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
const CASES = CLASS_FAMILIES.flatMap(family => Array.from({ length: 200 }, (_, i) => ({ family, d: classChartDraft(seeded(i * 104729 + 7), TIERS[i % 3]!, family) })));

/** The answer worked out from the FIGURE by plain arithmetic, never through the library's agreement helpers. */
function recompute(family: ClassFamily, d: Draft): string {
  const nums = digitRuns(d.en);
  if (family.startsWith('g6hist')) {
    const f = d.visual as Hist;
    if (family === 'g6hist_total') return String(sum(f.counts));
    if (family === 'g6hist_tallest') { const i = f.counts.indexOf(Math.max(...f.counts)); const a = f.from + i * f.width; return `${a}–${a + f.width - 1}`; }
    const mark = nums[0]!, i = (mark - f.from) / f.width;
    return String(/from \d+ up/.test(d.en) ? sum(f.counts.slice(i)) : sum(f.counts.slice(0, i)));
  }
  if (family.startsWith('ogive')) {
    const f = d.visual as Ogive;
    const edges = Array.from({ length: f.cum.length + 1 }, (_, i) => f.from + i * f.width);
    if (family === 'ogive_total') return String(f.cum[f.cum.length - 1]);
    if (family === 'ogive_at') return String(f.cum[edges.indexOf(nums[0]!) - 1]);
    const j = edges.indexOf(nums[0]!);
    return String(f.cum[j]! - (j ? f.cum[j - 1]! : 0));
  }
  const f = d.visual as Dens;
  const freq = f.densities.map((v, i) => v * (f.edges[i + 1]! - f.edges[i]!));
  if (family === 'dens_total') return String(sum(freq));
  if (family === 'dens_freq') return String(freq[f.edges.indexOf(nums[0]!)]);
  const i = f.densities.indexOf(Math.max(...f.densities));
  return `${f.edges[i]}–${f.edges[i + 1]}`;
}

describe('the slice-4c families', () => {
  it('each figure is legal, of its family\'s mode, and survives the gate unchanged', () => {
    for (const { family, d } of CASES) {
      assert.deepEqual(resolveFigure(d.visual), d.visual, family);
      assert.equal((d.visual as ChartFigure).mode, MODE[family], family);
      assert.ok(d.eq.startsWith(`chart ${family} `), d.eq);
    }
  });
  it('the answer is recomputed from the figure, and exactly one option equals it', () => {
    for (const { family, d } of CASES) {
      assert.equal(d.answer, recompute(family, d), `${family}: ${d.en} ${JSON.stringify(d.visual)}`);
      assert.equal([d.answer, ...d.wrongs].filter(o => o === d.answer).length, 1);
      assert.equal(new Set(d.wrongs).size, d.wrongs.length);
      assert.ok(d.wrongs.length >= 3);
    }
  });
  it('the live guard vouches for every key (so the live path would keep the drawing), and no key leaks', () => {
    for (const { family, d } of CASES) {
      assert.equal(figureAnswerAgrees(d.visual!, d.answer), true, `${family} ${d.answer}`);
      assert.equal(figureLeaksAnswer(d.visual!, d.answer), false);
    }
  });
  it('no stem states a datum: the only numbers in it are printed class boundaries (both languages)', () => {
    for (const { family, d } of CASES) {
      const f = d.visual as ChartFigure;
      const bounds = f.mode === 'histogram' ? f.counts.map((_, i) => f.from + i * f.width)
        : f.mode === 'ogive' ? Array.from({ length: f.cum.length + 1 }, (_, i) => f.from + i * f.width)
        : (f as Dens).edges;
      for (const n of [...digitRuns(d.ar.replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))), ...digitRuns(d.en)]) assert.ok(bounds.includes(n), `${family}: ${n} in «${d.ar}»`);
    }
  });
  it('a numeric key is never a printed boundary, the step, or a number the alt text states', () => {
    for (const { family, d } of CASES) {
      if (!/^\d+$/.test(d.answer)) continue;
      const alt = [...digitRuns(figureAltText(d.visual!, 'en'))];
      assert.ok(!alt.includes(Number(d.answer)), `${family}: ${d.answer} is in the alt «${figureAltText(d.visual!, 'en')}»`);
      assert.ok(!digitRuns(d.en).includes(Number(d.answer)), `${family}: the key is named in the stem`);
    }
  });
  it('never verified, never a check, and a stable draw per seed', () => {
    for (const { d } of CASES) { assert.equal((d as Record<string, unknown>)['verified'], undefined); assert.equal((d as Record<string, unknown>)['check'], undefined); }
    for (const family of CLASS_FAMILIES) assert.deepEqual(classChartDraft(seeded(7), 'medium', family), classChartDraft(seeded(7), 'medium', family));
  });
  it('dens_densest: the tallest bar is never the class with the most (the lesson\'s point), and that class is the first distractor', () => {
    for (const { family, d } of CASES) {
      if (family !== 'dens_densest') continue;
      const f = d.visual as Dens;
      const freq = f.densities.map((v, i) => v * (f.edges[i + 1]! - f.edges[i]!));
      const most = freq.indexOf(Math.max(...freq));
      assert.equal(d.wrongs[0], `${f.edges[most]}–${f.edges[most + 1]}`);
    }
  });
  it('ogive_class asks for a class that is not the first (the student must subtract two points)', () => {
    for (const { family, d } of CASES) if (family === 'ogive_class') assert.notEqual(digitRuns(d.en)[0], (d.visual as Ogive).from);
  });
});

describe('the hooks', () => {
  const find = (id: string) => [...STATS_TOPICS, ...LESSON_FIT_TOPICS].find(t => t.id === id)!;
  const make = (id: string, grade: number, s: number, figures: boolean) => find(id).make({ rng: seeded(s * 7919 + 11), diff: TIERS[s % 3]!, grade, ...(figures ? { figures: true } : {}) });
  const families = (id: string, grade: number) => { const seen = new Set<string>(); for (let s = 0; s < 1500; s++) { const d = make(id, grade, s, true); if (d.visual?.kind === 'chart') seen.add(d.eq.split(' ')[1]!); } return [...seen].sort(); };

  it('the real titles reach the hooked templates', () => {
    assert.equal(topicFor('الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ', 6)?.id, 'grouped_g6');
    assert.equal(topicFor('الجداول والمخططات التكرارية ذات الفئات', 6)?.id, 'grouped_g6');
    assert.equal(topicFor('المنحنى التكراري التراكمي', 10)?.id, 'cumulative');
    assert.equal(topicFor('المدرجات التكرارية', 9)?.id, 'histogram_g9');
  });
  it('with figures on, every family of each lesson turns up', () => {
    assert.deepEqual(families('grouped_g6', 6), ['g6hist_from', 'g6hist_tallest', 'g6hist_total']);
    assert.deepEqual(families('cumulative', 10), ['ogive_at', 'ogive_class', 'ogive_total']);
    assert.deepEqual(families('histogram_g9', 9).filter(f => f.startsWith('dens_')), ['dens_densest', 'dens_freq', 'dens_total']);
  });
  it('Grade 9\'s grouped tables never draw (the grade guard), and the words kinds stay words', () => {
    for (let s = 0; s < 600; s++) assert.equal(make('grouped_g9', 9, s, true).visual, undefined);
    assert.deepEqual(groupedClassFamilies(0), []);
    assert.deepEqual(groupedClassFamilies(3), []);
    for (let s = 0; s < 1500; s++) {
      const d = make('cumulative', 10, s, true);
      // the median class, the quartile positions, the IQR and the percentile rank stay words (R-O)
      if (/^(?!chart )/.test(d.eq)) assert.equal(d.visual, undefined, d.eq);
      const h = make('histogram_g9', 9, s, true);
      if (/^width /.test(h.eq)) assert.equal(h.visual, undefined);
    }
  });
  it('the share of drawn questions is about the constant times the hooked kinds\' weight', () => {
    const share = (id: string, grade: number) => { let n = 0; for (let s = 0; s < 1000; s++) if (make(id, grade, s, true).visual?.kind === 'chart') n++; return n; };
    // grouped_g6: kinds 1 and 2 are 2 of 4 → ~200; cumulative: kind 0 is 1 of 5 → ~80
    const g6 = share('grouped_g6', 6); assert.ok(g6 > 140 && g6 < 260, String(g6));
    const g10 = share('cumulative', 10); assert.ok(g10 > 40 && g10 < 130, String(g10));
  });
  it('with figures off nothing is drawn (the goldens prove the stream is byte for byte)', () => {
    for (const [id, g] of [['grouped_g6', 6], ['grouped_g9', 9], ['cumulative', 10], ['histogram_g9', 9]] as const) for (let s = 0; s < 100; s++) assert.equal(make(id, g, s, false).visual, undefined);
  });
});
```

- [ ] **Step 3: Run it and see it fail**: `cd lib/math-practice && node --experimental-strip-types --test src/__tests__/chartFigureClasses.test.ts 2>&1 | head -5`. Expected: FAIL, with `Cannot find module '../chartFigureClasses.ts'`.

- [ ] **Step 4: Implement `lib/math-practice/src/chartFigureClasses.ts`**:

```ts
/**
 * Figure-bearing questions for three class-interval lessons (question figures slice 4c, spec 2026-12-11):
 *  - G6 «الجداول والمخططات التكرارية ذات الفئات» (`grouped_g6`): a histogram of equal classes, the existing `histogram` mode (R-N);
 *  - G10 «المنحنى التكراري التراكمي» (`cumulative`): a cumulative frequency curve, mode `ogive` (R-O);
 *  - G9 «المدرجات التكرارية» (`histogram_g9` kind 4): a histogram of unequal classes, mode `density-histogram` (R-P).
 * The rules of `chartFigure.ts` and `chartFigureMore.ts`: one parameter set per draft, the figure draws it, the answer is worked out
 * from the figure's own numbers, the stem states no datum (only class boundaries, which the drawing prints), and a numeric key is
 * never a printed boundary, the step, or a number the alt text states. Never `verified`, never a `check`: nothing has checked it.
 *
 * R-O: an ogive question asks only the total, a cumulative frequency at a printed boundary, or one class's frequency. The median,
 * quartiles and percentiles of `cumulative` stay words. R-P: a density question asks a class's frequency, the total, or the densest
 * class, never a density on its own.
 *
 * Imports are leaves only (`chartFigure.ts`, `topicKit.ts`, `@workspace/figure` types): `stats.ts` and `lessonFits.ts` import this file.
 */
import type { ChartFigure } from '@workspace/figure';
import { AS_DRAWN, byNearness, ints, sum } from './chartFigure.ts';
import { int, pick, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const CLASS_FAMILIES = [
  'g6hist_total', 'g6hist_tallest', 'g6hist_from',
  'ogive_total', 'ogive_at', 'ogive_class',
  'dens_freq', 'dens_total', 'dens_densest',
] as const;
export type ClassFamily = (typeof CLASS_FAMILIES)[number];
export const OGIVE_FAMILIES = ['ogive_total', 'ogive_at', 'ogive_class'] as const satisfies readonly ClassFamily[];
export const DENSITY_FAMILIES = ['dens_freq', 'dens_total', 'dens_densest'] as const satisfies readonly ClassFamily[];

/**
 * The families the `grouped` factory (`stats.ts`) may turn a Grade 6 kind into: kind 1 (how many from / below a mark) and kind 2
 * (a histogram's total, its tallest bar). A pure lookup, asked AFTER the kind is chosen; the caller also requires `grade === 6`.
 */
export function groupedClassFamilies(kind: number): readonly ClassFamily[] {
  return kind === 1 ? ['g6hist_from'] : kind === 2 ? ['g6hist_total', 'g6hist_tallest'] : [];
}

const eqOf = (family: ClassFamily, ...parts: Array<number | string | number[]>) => `chart ${family} ${parts.map(p => (Array.isArray(p) ? p.join(',') : String(p))).join(' ')}`;
const BOUNDS_EN = ' (answer with the class\'s two boundaries, as drawn)';

// ─── Grade 6: a histogram of equal classes (mode `histogram`) ───────────────

/** The two things the template's own stems count (`grouped`: «علامات طلاب صف في اختبار», «أطوال نباتات بالسنتيمتر»). */
const G6_CTX = [
  { what: 'علامات طلاب صف في اختبار', noun: 'الطلاب', whatEn: "a class's test marks" },
  { what: 'أطوال نباتات بالسنتيمتر', noun: 'النباتات', whatEn: 'plant heights in cm' },
];

function g6HistDraft(rng: Rng, diff: D, family: 'g6hist_total' | 'g6hist_tallest' | 'g6hist_from'): Draft {
  const ctx = pick(rng, G6_CTX);
  const w = pick(rng, [5, 10]);
  const s0 = w * int(rng, 0, 3);
  const n = diff === 'easy' ? 4 : 5; // the template's sizes (`grouped`: span(diff, 4, 5, 5))
  const step = diff === 'easy' ? 1 : 2; // counts 1..8 on a scale of one, or 2..16 on a scale of two (the bank draws 1..12)
  const starts = Array.from({ length: n }, (_, i) => s0 + i * w);
  const stated = [s0, s0 + n * w - 1, step]; // the histogram alt text states its span and step
  let counts: number[] = [];
  let ask: { i: number; up: boolean; key: number } | undefined;
  for (let tries = 0; tries < 5000 && counts.length === 0; tries++) {
    const c = Array.from({ length: n }, () => int(rng, 1, 8) * step);
    const top = Math.max(...c);
    if (c.filter(x => x === top).length !== 1) continue;
    if (family === 'g6hist_total' && (stated.includes(sum(c)) || starts.includes(sum(c)))) continue;
    if (family === 'g6hist_from') {
      const options = starts.flatMap((m, i) => (i === 0 ? [] : ([true, false] as const).flatMap(up => {
        const key = up ? sum(c.slice(i)) : sum(c.slice(0, i));
        return stated.includes(key) || starts.includes(key) ? [] : [{ i, up, key }];
      })));
      if (options.length === 0) continue;
      ask = options[int(rng, 0, options.length - 1)];
    }
    counts = c;
  }
  if (counts.length === 0) throw new Error('g6HistDraft: no counts found');
  const visual: ChartFigure = { kind: 'chart', mode: 'histogram', step, from: s0, width: w, counts };
  const label = (a: number) => `${a}–${a + w - 1}`;
  const total = sum(counts);
  const top = Math.max(...counts);
  const head = { ar: `يبيّن المدرج التكراري المجاور ${ctx.what}.`, en: `The histogram shows ${ctx.whatEn}.` };
  if (family === 'g6hist_total') {
    return { eq: eqOf(family, step, w, s0, counts), answer: String(total), wrongs: ints(total, [total - counts[0]!, top, total + w, n * top, total + step]), ar: `${head.ar} ما عدد ${ctx.noun} الكلي؟`, en: `${head.en} How many are there in all?`, visual };
  }
  if (family === 'g6hist_tallest') {
    const at = counts.indexOf(top);
    return { eq: eqOf(family, step, w, s0, counts), answer: label(starts[at]!), wrongs: byNearness(counts, at).slice(0, 3).map(j => label(starts[j]!)), ar: `${head.ar} ما الفئة التي يمثلها أطول عمود؟`, en: `${head.en} Which class has the tallest bar?${AS_DRAWN}`, visual };
  }
  const { i, up, key } = ask!;
  return {
    eq: eqOf(family, step, w, s0, counts, i, up ? 'up' : 'below'),
    answer: String(key),
    wrongs: ints(key, [total - key, key + counts[i]!, key - counts[i - 1]!, total, key + step]),
    ar: up ? `${head.ar} ما عدد ${ctx.noun} في الفئات من ${starts[i]} فأكثر؟` : `${head.ar} ما عدد ${ctx.noun} في الفئات الأقل من ${starts[i]}؟`,
    en: `${head.en} How many are in the classes ${up ? `from ${starts[i]} up` : `below ${starts[i]}`}?`,
    visual,
  };
}

// ─── Grade 10: the cumulative frequency curve (mode `ogive`) ─────────────────

const OGIVE_CTX = [
  { what: 'علامات طلبة صف في اختبار', noun: 'الطلبة', whatEn: "a class's test marks" },
  { what: 'أزمنة انتظار زبائن بالدقيقة', noun: 'الزبائن', whatEn: "customers' waiting times in minutes" },
];

function ogiveDraft(rng: Rng, diff: D, family: (typeof OGIVE_FAMILIES)[number]): Draft {
  const ctx = pick(rng, OGIVE_CTX);
  const w = pick(rng, [10, 20]); // the template's widths (`cumulative`)
  const s0 = w * int(rng, 0, 2);
  const n = diff === 'easy' ? 4 : diff === 'medium' ? 5 : 6; // the template's sizes
  const step = diff === 'hard' ? 10 : 5; // every point on a gridline (finding F4)
  const edges = Array.from({ length: n + 1 }, (_, i) => s0 + i * w);
  const printed = [...edges, step]; // the boundaries are printed; the alt text states the first, the last and the step
  const free = (k: number) => k > 0 && !printed.includes(k);
  for (let tries = 0; tries < 5000; tries++) {
    const f = Array.from({ length: n }, () => int(rng, 0, 3) * step);
    const total = sum(f);
    if (total === 0 || total / step > 9) continue;
    const cum = f.map((_, i) => sum(f.slice(0, i + 1)));
    const visual: ChartFigure = { kind: 'chart', mode: 'ogive', step, from: s0, width: w, cum };
    const head = { ar: `يبيّن المنحنى التكراري التراكمي المجاور ${ctx.what}.`, en: `The cumulative frequency curve shows ${ctx.whatEn}.` };
    if (family === 'ogive_total') {
      if (!free(total)) continue;
      return { eq: eqOf(family, step, w, s0, cum), answer: String(total), wrongs: ints(total, [cum[n - 2]!, total + step, total - step, total + f[n - 1]!, n * step]), ar: `${head.ar} ما عدد ${ctx.noun} الكلي؟`, en: `${head.en} How many are there in all?`, visual };
    }
    if (family === 'ogive_at') {
      // an interior upper boundary: edges[i] for i in 1..n-1, whose point is cum[i - 1]
      const options = Array.from({ length: n - 1 }, (_, k) => k + 1).filter(i => free(cum[i - 1]!) && cum[i - 1] !== total);
      if (options.length === 0) continue;
      const i = options[int(rng, 0, options.length - 1)]!;
      const key = cum[i - 1]!;
      return { eq: eqOf(family, step, w, s0, cum, i), answer: String(key), wrongs: ints(key, [cum[i]!, i >= 2 ? cum[i - 2]! : key + step, f[i - 1]!, key + step, key - step]), ar: `${head.ar} ما التكرار التراكمي المقابل للحد الأعلى ${edges[i]}؟`, en: `${head.en} What is the cumulative frequency at the upper boundary ${edges[i]}?`, visual };
    }
    // ogive_class: a class that is not the first, so the frequency is the difference of two points
    const options = Array.from({ length: n - 1 }, (_, k) => k + 1).filter(j => free(f[j]!) && cum[j - 1]! > 0);
    if (options.length === 0) continue;
    const j = options[int(rng, 0, options.length - 1)]!;
    const key = f[j]!;
    return { eq: eqOf(family, step, w, s0, cum, j), answer: String(key), wrongs: ints(key, [cum[j]!, cum[j - 1]!, key + step, key - step, total - key]), ar: `${head.ar} ما تكرار الفئة من ${edges[j]} إلى أقل من ${edges[j + 1]}؟`, en: `${head.en} What is the frequency of the class from ${edges[j]} to under ${edges[j + 1]}?`, visual };
  }
  throw new Error('ogiveDraft: no curve found');
}

// ─── Grade 9: a histogram of unequal classes (mode `density-histogram`) ─────

const DENS_CTX = [
  { what: 'أزمنة مشاهدة التلفاز بالدقيقة', noun: 'الأشخاص', whatEn: 'television viewing times in minutes' },
  { what: 'أعمار المشاركين في مسح بالسنة', noun: 'المشاركين', whatEn: 'the ages of people in a survey, in years' },
  { what: 'كتل طرود بالكيلوغرام', noun: 'الطرود', whatEn: 'parcel masses in kg' },
];

function densityDraft(rng: Rng, diff: D, family: (typeof DENSITY_FAMILIES)[number]): Draft {
  const ctx = pick(rng, DENS_CTX);
  const unit = pick(rng, [5, 10]); // widths unit, 2·unit, 4·unit: the bank's 5, 10, 20 and the gate's ratio 4
  const n = diff === 'easy' ? 3 : diff === 'medium' ? 4 : 5;
  const step = diff === 'hard' ? 2 : 1;
  for (let tries = 0; tries < 5000; tries++) {
    const mult = Array.from({ length: n }, () => pick(rng, [1, 2, 4]));
    if (mult.every(m => m === mult[0])) continue;
    const edges = [unit * int(rng, 0, 4)];
    for (const m of mult) edges.push(edges[edges.length - 1]! + m * unit);
    const widths = mult.map(m => m * unit);
    const dens = Array.from({ length: n }, () => int(rng, 1, 8) * step);
    const freq = dens.map((v, i) => v * widths[i]!);
    const total = sum(freq);
    if (total > 999) continue;
    const top = Math.max(...dens);
    const densest = dens.indexOf(top);
    if (dens.lastIndexOf(top) !== densest) continue; // one tallest bar
    const most = freq.indexOf(Math.max(...freq));
    const printed = [...edges, step];
    const visual: ChartFigure = { kind: 'chart', mode: 'density-histogram', step, edges, densities: dens };
    const head = { ar: `يبيّن المدرج التكراري المجاور ${ctx.what}، وارتفاع كل عمود فيه هو الكثافة التكرارية للفئة.`, en: `The histogram shows ${ctx.whatEn}; the height of each bar is the class's frequency density.` };
    const label = (i: number) => `${edges[i]}–${edges[i + 1]}`;
    if (family === 'dens_densest') {
      if (most === densest || freq.filter(x => x === freq[most]).length !== 1) continue; // the tallest bar is NOT the class with the most
      const wrongs = [label(most), ...byNearness(dens, densest).filter(j => j !== most).map(label)].slice(0, 3);
      return { eq: eqOf(family, step, edges, dens), answer: label(densest), wrongs, ar: `${head.ar} ما الفئة التي لها أكبر كثافة تكرارية؟`, en: `${head.en} Which class has the greatest frequency density?${BOUNDS_EN}`, visual };
    }
    if (family === 'dens_total') {
      if (printed.includes(total)) continue;
      return { eq: eqOf(family, step, edges, dens), answer: String(total), wrongs: ints(total, [sum(dens), total - freq[0]!, total + freq[n - 1]!, sum(dens) * unit]), ar: `${head.ar} ما عدد ${ctx.noun} الكلي؟`, en: `${head.en} How many are there in all?`, visual };
    }
    const options = freq.map((_, i) => i).filter(i => !printed.includes(freq[i]!));
    if (options.length === 0) continue;
    const i = options[int(rng, 0, options.length - 1)]!;
    const key = freq[i]!;
    // slips: the height read as the frequency, a density one step off, the width added instead of multiplied
    return { eq: eqOf(family, step, edges, dens, i), answer: String(key), wrongs: ints(key, [dens[i]!, (dens[i]! + step) * widths[i]!, (dens[i]! - step) * widths[i]!, dens[i]! + widths[i]!]), ar: `${head.ar} ما تكرار الفئة من ${edges[i]} إلى أقل من ${edges[i + 1]}؟`, en: `${head.en} What is the frequency of the class from ${edges[i]} to under ${edges[i + 1]}?`, visual };
  }
  throw new Error('densityDraft: no histogram found');
}

/** A figure question for `family`, from one parameter set; `diff` varies sizes inside the gate's limits. */
export function classChartDraft(rng: Rng, diff: D, family: ClassFamily): Draft {
  switch (family) {
    case 'g6hist_total': case 'g6hist_tallest': case 'g6hist_from': return g6HistDraft(rng, diff, family);
    case 'ogive_total': case 'ogive_at': case 'ogive_class': return ogiveDraft(rng, diff, family);
    case 'dens_freq': case 'dens_total': case 'dens_densest': return densityDraft(rng, diff, family);
  }
}
```

A test then shows where the drafts need tightening. In particular, check the "key is not in the alt" test against the **real** alt strings from Tasks 1–2. The histogram alt states `from` and the last upper bound (`s0 + n·w − 1`), the ogive alt states `from` and `end`, and the density alt states the first edge, the last edge and the step. Adjust the `stated` / `printed` lists, never the test.

- [ ] **Step 5: The hooks.** In `stats.ts`, add `import { classChartDraft, groupedClassFamilies, OGIVE_FAMILIES } from './chartFigureClasses.ts';`.
  - In `grouped`, change the destructuring to `({ rng, diff, grade, figures })` and insert directly after `const kind = pick(…);`:

    ```ts
      // Grade 6 only (slice 4c, R-N): kinds 1 (from / below a mark) and 2 (a histogram's total, its tallest bar) may become a histogram
      // drawing. `figures &&` and `grade === 6` short-circuit first, so a draw without figures, and EVERY Grade 9 draw, consume exactly the
      // random numbers they always did (`chartClassesGolden.ts` pins `grouped_g6` and `grouped_g9`).
      const g6 = figures && grade === 6 ? groupedClassFamilies(kind) : [];
      if (g6.length > 0 && rng() < CHART_FIGURE_P) return classChartDraft(rng, diff, pick(rng, g6));
    ```

  - In `cumulative`, change the destructuring to `({ rng, diff, figures })` and insert directly after `const k = pick(rng, [0, 1, 2, 3, 4]);`:

    ```ts
      // Kind 0 (a cumulative frequency at a class's end) may become the curve itself (slice 4c, R-O). The median class, a quartile's
      // position, the IQR and the percentile rank stay words: read off the curve they are estimates no gate can judge.
      if (k === 0 && figures && rng() < CHART_FIGURE_P) return classChartDraft(rng, diff, pick(rng, OGIVE_FAMILIES));
    ```

  - In `lessonFits.ts`, add `import { classChartDraft, DENSITY_FAMILIES } from './chartFigureClasses.ts';`. In `histogramG9`, directly after the existing `if (k < 3 && figures && …)` line, insert the code below, and correct the comment above it ("kind 4 … stay words") to say that kind 4 is now hooked:

    ```ts
      // Kind 4 (frequency density, unequal classes) may become a density histogram (slice 4c, R-P); kind 3 (the class width) stays words.
      if (k === 4 && figures && rng() < CHART_FIGURE_P) return classChartDraft(rng, diff, pick(rng, DENSITY_FAMILIES));
    ```

- [ ] **Step 6: Update the 4 and 4b tests that pin today's behaviour (F6).**
  - `__tests__/chartFigure.test.ts:449`: add `'grouped_g6'` and `'cumulative'` to `hooked`, with the comment "(slice 4c, `chartFigureClasses.test.ts`)".
  - `__tests__/chartFigureMore.test.ts:688`: change the `histogram_g9` expectation to `['dens_densest', 'dens_freq', 'dens_total', 'hist_from', 'hist_tallest', 'hist_total']`.
  - `:723`: retitle it "the histogram hooks kinds 0 to 2 and (slice 4c) kind 4; the class-width kind (3) stays words". Inside the loop add `if (d.visual?.kind === 'chart' && /^chart dens_/.test(d.eq)) assert.equal((d.visual as ChartFigure).mode, 'density-histogram');`. The `density > 200` words count still holds (≈ 257 expected); keep it.
  - `:737–750`: for `histogram_g9`, change the window to `[270, 420]` (kinds 0–2 and 4 are 6 of 7 draws × 0.4 ≈ 343), and inside the loop add `if (family.startsWith('dens_')) continue;` before the `MORE_FAMILIES.includes` assertion. Those draws are recomputed in `chartFigureClasses.test.ts`.

- [ ] **Step 7: Run** `cd lib/math-practice && pnpm test 2>&1 | grep -E "^# (pass|fail)|^not ok"`. Report the count against the baseline. These must pass: `chartClassesGolden.test.ts` and `chartMoreGolden.test.ts` (both goldens unchanged), `devLoadOrder.test.ts` (no cycle: `chartFigureClasses.ts` imports only leaves), and `stats.test.ts`. Then run root `pnpm run typecheck`.
- [ ] **Step 8: Commit** with the named paths: `src/chartFigureClasses.ts`, `src/stats.ts`, `src/lessonFits.ts`, `src/__tests__/chartFigureClasses.test.ts`, `src/__tests__/chartFigure.test.ts`, `src/__tests__/chartFigureMore.test.ts`. Message: `math-practice: class-interval histogram, cumulative frequency curve and frequency-density figures for Grades 6, 9 and 10`, with the trailers.

---

### Task 4: API — the live path for the two new modes and the G6 histogram

**Files:**
- Create: `artifacts/api-server/src/lib/__tests__/chartClassesFlagOffPins.test.ts` (**first, captured at the base**), `artifacts/api-server/src/lib/__tests__/chartClassesFigurePrompt.test.ts`
- Modify: `artifacts/api-server/src/lib/chartMorePrompt.ts`, `figurePrompt.ts` (comments), `generationKey.ts` (comment at `:308–311`)
- Modify tests (F6): `__tests__/chartMoreFigurePrompt.test.ts`, `__tests__/chartFigurePrompt.test.ts:401`, `__tests__/figuresKey.test.ts:111,162`, `__tests__/figureTopicHarakat.test.ts:65`, `__tests__/fixtures/figureTopicKinds.json`, `__tests__/fixtures/figureTopicKindsEn.json`

**Interfaces:**
- Consumes: Tasks 1–2 (`FIGURE_LIMITS.chartOgive*` / `chartDensity*`, `resolveFigure`); `moreChartModesIn`, `chartMoreFormatAr/En`, `MORE_CHART_EXAMPLES`; `sanitizeWorksheetExtras` and `gatedVisual`, which dispatch through `figureAnswerAgrees` / `figureLeaksAnswer` with no change.
- Produces:
  - `MoreChartMode` gains `"density-histogram" | "ogive"`. `MORE_CHART_MODES` appends them (clause order: `…, "box", "density-histogram", "ogive"`).
  - `chartModesFor` gives:
    - G6 «الجداول والمخططات التكرارية ذات الفئات» / "Frequency Tables and Diagrams with Class Intervals" → `["histogram"]`
    - G9 «المدرجات التكرارية» / "Histograms" → `["histogram", "density-histogram"]`
    - G10 «المنحنى التكراري التراكمي» / "Cumulative Frequency Curves" → `["ogive"]`
  - `figureKindsFor` → `["chart"]` for those three, vowelled or plain.

- [ ] **Step 1: Capture flag-off pins for the two lessons that had none, at the base, in their own commit.** Create `chartClassesFlagOffPins.test.ts` by copying `chartFlagOffPins.test.ts` with these changes:
  - `LESSONS = [[6, "الجداول والمخططات التكرارية ذات الفئات"], [10, "المنحنى التكراري التراكمي"]]`.
  - `english(g, plain)` returns `"Cumulative Frequency Curves"` when the curriculum's `title_en` is empty. G10 has none, and an English paper needs a topic.
  - The header names this plan's commit as the base.
  - `PINS` starts as `{}`.

  Capture **in a scratch worktree at the plan commit**, never from the tree under test:

```bash
BASE=$(git log --format=%H -1 -- docs/superpowers/plans/2026-12-11-question-figures-slice-4c.md)
git worktree add /tmp/claude-0/s/089702024803/scratchpad/wt-pins "$BASE"
cp artifacts/api-server/src/lib/__tests__/chartClassesFlagOffPins.test.ts /tmp/claude-0/s/089702024803/scratchpad/wt-pins/artifacts/api-server/src/lib/__tests__/
cd /tmp/claude-0/s/089702024803/scratchpad/wt-pins && pnpm install --frozen-lockfile && npx tsc --build
cd artifacts/api-server && CAPTURE_PINS=1 node --experimental-strip-types --test src/lib/__tests__/chartClassesFlagOffPins.test.ts 2>&1 | grep -o '@@PINS@@.*@@END@@'
```

Paste the printed JSON into `PINS` (20 entries: 2 lessons × 10), then remove the scratch worktree (`git worktree remove …`). Run the file in the real tree. Expected: PASS, because nothing in the API has changed yet. Commit only this file: `api: flag-off pins for the G6 class-interval and G10 cumulative-frequency lessons, from the base`, with the trailers.

- [ ] **Step 2: Write the failing prompt tests** in `chartClassesFigurePrompt.test.ts`. Use the helpers of `chartMoreFigurePrompt.test.ts` (`withFlag`, `body`, `lesson`, `ar`, `en`); copy them in rather than importing from a test file.

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import { chartModesFor, chartClauseFor, figureKindsFor } from "../figurePrompt.ts";
import { MORE_CHART_EXAMPLES, MORE_CHART_MODES, chartMoreFormatAr, chartMoreFormatEn } from "../chartMorePrompt.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";
import { worksheetPromptAr, quizPromptAr } from "../prompts.ts";

const withFlag = <T>(fn: () => T): T => { const b = process.env["QUESTION_FIGURES_LIVE"]; process.env["QUESTION_FIGURES_LIVE"] = "true"; try { return fn(); } finally { if (b === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = b; } };
const body = (g: number, topic: string) => ({ subject: "الرياضيات", grade: `Grade ${g}`, topic, figures: true });

const SERVED: [number, string[], string[]][] = [
  [6, ["الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ", "الجداول والمخططات التكرارية ذات الفئات", "Frequency Tables and Diagrams with Class Intervals"], ["histogram"]],
  [9, ["المدرجات التكرارية", "Histograms"], ["histogram", "density-histogram"]],
  [10, ["المنحنى التكراري التراكمي", "Cumulative Frequency Curves"], ["ogive"]],
];

describe("slice 4c: which topics get which modes", () => {
  it("the three lessons, vowelled, plain and English, get a chart and exactly their modes", () => withFlag(() => {
    for (const [g, titles, modes] of SERVED) for (const t of titles) {
      assert.deepEqual(figureKindsFor(body(g, t)), ["chart"], t);
      assert.deepEqual(chartModesFor(t), modes, t);
    }
  }));
  it("the neighbours stay words", () => withFlag(() => {
    for (const [g, t] of [[6, "الجَداوِلُ التَّكْرارِيَّةُ"], [9, "الجداول التكرارية ذات الفئات"], [10, "مقاييس التشتت للجداول التكرارية ذات الفئات"], [9, "الكثافة التكرارية"], [10, "أشكال الانتشار"]] as const) {
      assert.ok(!figureKindsFor(body(g, t)).includes("chart"), t);
      assert.deepEqual(chartModesFor(t), [], t);
    }
  }));
  it("flag off: nothing", () => { for (const [g, titles] of SERVED) for (const t of titles) assert.deepEqual(figureKindsFor(body(g, t)), [], t); });
});

describe("slice 4c: the clauses", () => {
  it("every example passes the gate unchanged", () => {
    for (const m of ["ogive", "density-histogram"] as const) { const f = JSON.parse(MORE_CHART_EXAMPLES[m]); assert.deepEqual(resolveFigure(f), f, m); }
  });
  it("the ogive clause states R-O in both languages: what is judged, and that median / quartiles / percentiles are not", () => {
    const en = chartMoreFormatEn(["ogive"]), ar = chartMoreFormatAr(["ogive"]);
    for (const s of ["the total", "cumulative frequency at a class boundary", "difference between two neighbouring points", "median", "quartile", "percentile", "never states a cumulative frequency"]) assert.ok(en.includes(s), s);
    for (const s of ["المجموع", "التكرار التراكمي عند حد", "الفرق بين نقطتين متجاورتين", "الوسيط", "الربيع", "المئين", "لا يذكر نص السؤال"]) assert.ok(ar.includes(s), s);
  });
  it("the density clause states R-P: frequency = density × width, the densest class as «lo-hi», never a fraction, never a density alone", () => {
    const en = chartMoreFormatEn(["density-histogram"]);
    for (const s of ["density times its width", "greatest density", "never a fraction such as 6.5", `at most ${L.chartDensityWidthRatio} times`, `at most ${L.chartDensityTotalMax}`]) assert.ok(en.includes(s), s);
  });
  it("G9's clause lists both its modes, histogram first; G6's lists only the histogram", () => withFlag(() => {
    const g9 = chartClauseFor("المدرجات التكرارية", "en");
    assert.ok(g9.indexOf('"mode":"histogram"') < g9.indexOf('"mode":"density-histogram"'));
    assert.ok(!chartClauseFor("الجداول والمخططات التكرارية ذات الفئات", "en").includes("density-histogram"));
    assert.ok(!chartClauseFor("الجداول والمخططات التكرارية ذات الفئات", "en").includes("ogive"));
  }));
  it("the real prompt carries the clause once, and removing it gives the flag-off prompt", () => withFlag(() => {
    const ar = { subject: "الرياضيات", grade: "الصف العاشر", topic: "المنحنى التكراري التراكمي", numQuestions: 8 };
    for (const f of [worksheetPromptAr, quizPromptAr]) {
      const p = f({ ...ar, figures: true });
      assert.equal(p.split(chartMoreFormatAr(["ogive"])).length - 1, 1);
      assert.equal(p.replace(`\n${chartMoreFormatAr(["ogive"])}`, ""), f(ar));
    }
  }));
});

describe("slice 4c: sanitize", () => {
  const kept = (visual: unknown, answer: unknown, chartModes: readonly string[]) => {
    const out: any = sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual }] }], answerKey: [{ num: 1, answer }] }, { figures: true, chartModes });
    return out.sections[0].questions[0].visual;
  };
  const OG = () => JSON.parse(MORE_CHART_EXAMPLES.ogive);      // cum 5,10,20,30,40
  const DH = () => JSON.parse(MORE_CHART_EXAMPLES["density-histogram"]); // freq 20,50,80,20; densest 10–20
  it("keeps a figure whose key it determines (JSON numbers coerce)", () => {
    for (const a of ["40", 40, "20", "10"]) assert.ok(kept(OG(), a, ["ogive"]), String(a));
    for (const a of ["170", 80, "10–20"]) assert.ok(kept(DH(), a, ["histogram", "density-histogram"]), String(a));
  });
  it("drops the DRAWING (question and key stay) for an interpolated reading, a density alone, the wrong class", () => {
    assert.equal(kept(OG(), "25", ["ogive"]), undefined);   // a median read between points
    assert.equal(kept(DH(), "5", ["histogram", "density-histogram"]), undefined);  // a density, not a frequency
    assert.equal(kept(DH(), "20–40", ["histogram", "density-histogram"]), undefined);
  });
  it("drops a mode the topic does not draw, and a hostile payload", () => {
    assert.equal(kept(OG(), "40", ["histogram"]), undefined);
    assert.equal(kept(JSON.parse('{"kind":"chart","mode":"ogive","step":5,"from":20,"width":10,"cum":[5,10,20,30,40],"__proto__":{}}'), "40", ["ogive"]), undefined);
  });
  it("the exam generator still drops any chart with its existing reason", () => {
    // read the slice-4 test that pins the reason string (`chartFigurePrompt.test.ts`, «exam») and assert the same for an ogive
  });
});
```

Fill in the last `it` by copying the slice-4 exam-drop assertion (search `chartFigurePrompt.test.ts` for `exam`) and passing the ogive example. Then update the F6 tests:
  - `chartMoreFigurePrompt.test.ts:66`: set G9 to `["histogram", "density-histogram"]`.
  - `:74`: set `"Histograms"` to `["histogram", "density-histogram"]`.
  - `:109–124`: remove `[10, "المنحنى التكراري التراكمي"]` and `[6, "الجداول والمخططات التكرارية ذات الفئات"]` from `NONE`, and `"Cumulative Frequency Curves"` and `"Frequency Tables and Diagrams with Class Intervals"` from the English list. Keep `[9, "الكثافة التكرارية"]` and the rest. Retitle the test without "cumulative frequency … class intervals".
  - `:143`: the expected value becomes `["histogram", "box", "density-histogram"]`.
  - `:204–219` `PRINTED_BY`:
    - `chartValueMax` and `chartSteps` gain `"density-histogram"` and `"ogive"`.
    - `chartMaxIntervals` gains both.
    - Every `chartOgive*` → `["ogive"]`.
    - Every `chartDensity*` → `["density-histogram"]`.
  - Add the two modes' phrases to the "prints each limit" tables at `:248–262`.
  - `:489–496`: replace `[10, "المنحنى التكراري التراكمي"]` with `[10, "أشكال الانتشار"]`, and the same in the array at `:496`.
  - `:520`: use `"أشكال الانتشار"` for `cum`.
  - `chartFigurePrompt.test.ts:401`: replace «المنحنى التكراري التراكمي» with «أشكال الانتشار».
  - `figuresKey.test.ts:111`: rename the variable to `dispersion` and set its topic to «مقاييس التشتت للجداول التكرارية ذات الفئات».
  - `figuresKey.test.ts:162`: set `bits.topic` to «مقاييس التشتت للجداول التكرارية ذات الفئات».
  - `figureTopicHarakat.test.ts:65`: the G10 cumulative entry becomes `["chart"]`. Add `[6, "الصف السادس", "الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ", ["chart"]]`.
  - `fixtures/figureTopicKinds.json`: add `"6|الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ": ["chart"]` and `"10|المنحنى التكراري التراكمي": ["chart"]`.
  - `fixtures/figureTopicKindsEn.json`: add the G6 English title with `["chart"]`. Read its key format first.

- [ ] **Step 3: Run** `cd artifacts/api-server && pnpm build && node --experimental-strip-types --test src/lib/__tests__/chartClassesFigurePrompt.test.ts 2>&1 | grep -c "^not ok"`. Expected: a count above 0.

- [ ] **Step 4: Implement** in `chartMorePrompt.ts`. Change the header comment so it no longer says the cumulative curve, class-interval tables and density histogram are "not here". The constants:

```ts
export type MoreChartMode = "tally" | "line" | "double-bar" | "pie" | "histogram" | "box" | "density-histogram" | "ogive";
export const MORE_CHART_MODES: readonly MoreChartMode[] = ["tally", "line", "double-bar", "pie", "histogram", "box", "density-histogram", "ogive"];

const MODE_TOPIC: readonly [MoreChartMode, RegExp][] = [
  // … the four unchanged entries …
  // G9 «المدرجات التكرارية» and (slice 4c) G6 «الجداول والمخططات التكرارية ذات الفئات», whose histogram is of equal classes. Not G9's
  // «الجداول التكرارية ذات الفئات» or G6's «الجداول التكرارية» (tables): the G6 pattern requires «المخططات».
  ["histogram", /المدرجات التكرارية|المدرج التكراري|المخططات التكرارية ذات الفئات|\bhistograms?\b|\bfrequency tables and diagrams with class intervals\b/i],
  ["box", /الربيعيات|\bquartiles?\b|\bbox plots?\b|\bbox.and.whisker\b/i],
  // slice 4c: the G9 histogram lesson teaches unequal classes too (frequency density); the G10 cumulative frequency curve.
  ["density-histogram", /المدرجات التكرارية|\bhistograms?\b/i],
  ["ogive", /المنحنى التكراري التراكمي|المنحني التكراري التراكمي|\bcumulative frequency\b|\bogives?\b/i],
];

// examples (each passes the gate unchanged: `chartClassesFigurePrompt.test.ts`)
  "density-histogram": '{"kind":"chart","mode":"density-histogram","step":1,"edges":[0,10,20,40,60],"densities":[2,5,4,1]}',
  ogive: '{"kind":"chart","mode":"ogive","step":5,"from":20,"width":10,"cum":[5,10,20,30,40]}',
```

`nounsEn` adds `"density-histogram": "a histogram of unequal classes (frequency density)"` and `ogive: "a cumulative frequency curve"`. `nounsAr` adds `"density-histogram": "مدرجًا تكراريًا لفئات غير متساوية الطول (الكثافة التكرارية)"` and `ogive: "منحنى تكراريًا تراكميًا"`. `NAME_LIMITS_EN/AR` get `null` for both.

```ts
// MODE_LINES_EN
  "density-histogram": () => `- {"kind":"chart","mode":"density-histogram","step","edges","densities"}: ${L.chartDensityMin} to ${L.chartDensityMax} classes of DIFFERENT widths; "edges" is the class boundaries in increasing order, one more than the classes, whole numbers from 0 to ${L.chartDensityEnd} (class i runs from edges[i] up to, not including, edges[i + 1]); the widths are not all equal and the widest is at most ${L.chartDensityWidthRatio} times the narrowest; "densities" has one number for each class, in order: the bar's height, the frequency density (the class's frequency divided by its width); "step" (the gridline spacing) is one of ${steps()}; every density is a whole number from 0 to ${L.chartValueMax} and a multiple of "step", never a fraction such as 6.5; the tallest bar is at most ${high()} steps high (the scale always has one gridline above it) and the densities are not all 0; the total frequency (the sum of density times width) is at most ${L.chartDensityTotalMax}. The drawing prints the density scale, the caption "Frequency density" and every boundary, and no density or frequency on any bar.`,
  ogive: () => `- {"kind":"chart","mode":"ogive","step","from","width","cum"}: ${L.chartOgiveMin} to ${L.chartOgiveMax} classes of the same "width" (a whole number from 1 to ${L.chartOgiveWidthMax}), the first starting at "from" (a whole number from 0 to ${L.chartOgiveFromMax}), and from + classes * width is at most ${L.chartOgiveEnd}; "cum" has one number for each class, in order: the cumulative frequency at that class's upper boundary, from + (i + 1) * width, so the curve starts at (from, 0); "step" (the gridline spacing) is one of ${steps()}; every value is a whole number from 0 to ${L.chartOgiveValueMax}, a multiple of "step" and never smaller than the one before it, and the last (the total) is at least one step and at most ${high()} steps high (the scale always has one gridline above it). The drawing prints the scale's numbers, the caption "Cumulative frequency" and every class boundary, and no cumulative value: the student reads each point against the scale.`,

// MODE_LINES_AR
  "density-histogram": () => `- {"kind":"chart","mode":"density-histogram","step","edges","densities"}: من ${L.chartDensityMin} إلى ${L.chartDensityMax} فئات أطوالها مختلفة؛ و"edges" حدود الفئات بترتيب تصاعدي، عددها أكثر من عدد الفئات بواحد، أعداد صحيحة من 0 إلى ${L.chartDensityEnd} (تبدأ الفئة ذات الرقم i عند «edges[i]» وتمتد إلى أقل من «edges[i + 1]»)؛ ولا تكون الأطوال كلها متساوية، وأطول فئة ${L.chartDensityWidthRatio} أمثال أقصرها على الأكثر؛ و"densities" فيها عدد لكل فئة بالترتيب: ارتفاع العمود، وهو الكثافة التكرارية (تكرار الفئة مقسومًا على طولها)؛ و"step" (المسافة بين خطوط الشبكة) واحدة من ${steps()}؛ وكل كثافة عدد صحيح من 0 إلى ${L.chartValueMax} ومن مضاعفات "step"، ولا تكون كسرًا مثل 6.5 أبدًا؛ وأطول عمود ارتفاعه ${high()} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقه) ولا تكون الكثافات كلها 0؛ ومجموع التكرارات (مجموع الكثافة في الطول) ${L.chartDensityTotalMax} على الأكثر. يكتب الرسم تدريج الكثافة وعنوان المحور «الكثافة التكرارية» وكل الحدود، ولا يكتب كثافةً ولا تكرارًا على أي عمود.`,
  ogive: () => `- {"kind":"chart","mode":"ogive","step","from","width","cum"}: من ${L.chartOgiveMin} إلى ${L.chartOgiveMax} فئات لها "width" نفسه (عدد صحيح من 1 إلى ${L.chartOgiveWidthMax}) وتبدأ الأولى عند "from" (عدد صحيح من 0 إلى ${L.chartOgiveFromMax})، ويكون «from + classes * width» ${L.chartOgiveEnd} على الأكثر؛ و"cum" فيها عدد لكل فئة بالترتيب: التكرار التراكمي عند الحد الأعلى لتلك الفئة «from + (i + 1) * width»، فيبدأ المنحنى من النقطة (from, 0)؛ و"step" (المسافة بين خطوط الشبكة) واحدة من ${steps()}؛ وكل قيمة عدد صحيح من 0 إلى ${L.chartOgiveValueMax} ومن مضاعفات "step" ولا تقل عن التي قبلها، وآخرها (المجموع) خطوة واحدة على الأقل و${high()} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقه). يكتب الرسم أعداد التدريج وعنوان المحور «التكرار التراكمي» وكل حدود الفئات، ولا يكتب أي تكرار تراكمي: الطالب يقرأ كل نقطة على التدريج.`,

// KEY_EN
  "density-histogram": () => "A histogram of unequal classes determines ONLY: the frequency of a class (its density times its width), the total frequency (the sum of those), and which class has the greatest density. A question about WHICH class is answered with the class's two boundaries as the drawing prints them, \"lo-hi\" with lo and hi two neighbouring edges (for example \"10-20\", a hyphen or an en dash, nothing else); it agrees only for the class with the greatest density. A density on its own is not a key the drawing keeps.",
  ogive: () => "A cumulative frequency curve determines ONLY: the total (the last point), the cumulative frequency at a class boundary the drawing prints (a point of the curve), and the frequency of one class (the difference between two neighbouring points). A median, a quartile, a percentile or any value read between the points is an estimate the drawing does not determine: ask it in words without the drawing, never with it.",

// KEY_AR
  "density-histogram": () => "ويحدد المدرج التكراري ذو الفئات غير المتساوية فقط: تكرار فئة (كثافتها في طولها)، ومجموع التكرارات (مجموع ذلك)، وأي فئة لها أكبر كثافة. والسؤال عن أي فئة جوابه حدّا الفئة كما يكتبهما الرسم: «lo-hi» حيث lo وhi حدّان متجاوران (مثل «10-20»، بشرطة أو شرطة قصيرة ولا شيء غير ذلك)، ولا يُقبل إلا للفئة ذات أكبر كثافة. والكثافة وحدها ليست مفتاحًا يبقى معه الرسم.",
  ogive: () => "ويحدد المنحنى التكراري التراكمي فقط: المجموع (آخر نقطة)، والتكرار التراكمي عند حد فئة يكتبه الرسم (نقطة على المنحنى)، وتكرار فئة واحدة (الفرق بين نقطتين متجاورتين). أما الوسيط أو الربيع أو المئين أو أي قيمة تُقرأ بين النقاط فتقدير لا يحدده الرسم: اسأل عنه بالكلمات دون رسم، لا معه.",
```

Add two rules, printed when their mode is listed, after `BOX_RULE`:

```ts
const OGIVE_RULE_EN = "A cumulative frequency curve prints no cumulative value, so the question text never states a cumulative frequency, a class frequency or the total; it may name a class boundary (a number printed on the axis).";
const OGIVE_RULE_AR = "والمنحنى التكراري التراكمي لا يكتب أي تكرار تراكمي، فلا يذكر نص السؤال تكرارًا تراكميًا ولا تكرار فئة ولا المجموع؛ ويجوز أن يذكر حدّ فئة (عددًا مكتوبًا على المحور).";
const DENSITY_RULE_EN = "In a histogram of unequal classes the heights are densities, not frequencies: the question text never states a density, a frequency or the total; it may name a class by its two boundaries (printed on the axis).";
const DENSITY_RULE_AR = "وفي المدرج التكراري ذي الفئات غير المتساوية تكون الارتفاعات كثافات لا تكرارات: فلا يذكر نص السؤال كثافةً ولا تكرارًا ولا المجموع؛ ويجوز أن يذكر الفئة بحدّيها (المكتوبين على المحور).";
// in chartMoreFormatEn / Ar, after the box rule:
    ...(modes.includes("density-histogram") ? [DENSITY_RULE_EN] : []),
    ...(modes.includes("ogive") ? [OGIVE_RULE_EN] : []),
```

Check every phrase that `chartClassesFigurePrompt.test.ts` looks for against these strings, and adjust the **test** only where it misquotes the code, never the reverse. Two must already be present verbatim: «لا يذكر نص السؤال» and "never states a cumulative frequency". In `figurePrompt.ts`, update the doc comments at `:79–87` and `:105–107` so they no longer list the cumulative curve and class-interval tables as never drawn. Add that G6 class-interval, G9 density and G10 ogive are served by `chartMorePrompt.ts`. No code changes. In `generationKey.ts:308–311`, add those three lessons to the comment's list.

- [ ] **Step 5: Run** `cd artifacts/api-server && pnpm build && pnpm test 2>&1 | grep -E "^# (pass|fail)|^not ok"` and report the count against the baseline. Check particularly that these pass: `chartFlagOffPins.test.ts` **with the file unchanged** (`git diff --stat` shows it untouched), the new `chartClassesFlagOffPins.test.ts`, `figureTopicKinds.test.ts`, `mountOrder.test.ts`, and `slideFigures.test.ts`. If a slide test names these titles, update the expectation the same way and say so in the report. Then run root `pnpm run typecheck`.
- [ ] **Step 6: Commit** with the named paths. Message: `api: live drawings for the class-interval, cumulative-frequency and frequency-density lessons, behind QUESTION_FIGURES_LIVE`, with the trailers.

---

### Task 5: Mobile — every consumer draws, prints and edits the two new modes; «ما الجديد»

**Files:**
- Create: `artifacts/mobile/services/__tests__/chartClassesConsumers.test.ts`, modelled on `chartMoreConsumers.test.ts`. Read all 700 lines first: reuse its helpers by copying, and import fixtures from `lib/figure/src/__tests__/chartGen.ts`.
- Modify: `artifacts/mobile/services/whatsNew.ts`, `services/locales/en.ts`, `services/locales/ar.ts`
- Modify only if a test fails: the consumer file that owns the failing behaviour. Expected: none, because consumers do not depend on the kind.

**Interfaces:**
- Consumes: `OGIVE_MARKS`, `OGIVE_FLAT`, `randomOgive`, `DENSITY_TV`, `DENSITY_WIDE`, `randomDensity`; the consumers named in `chartMoreConsumers.test.ts`; `studentVisual` from `artifacts/api-server/src/modules/assessment/questionVisual.ts`.
- Produces: proof that `buildWorksheetHTML`, `buildQuizHTML`, both slide builders, `planQuestionSlides`, `formatWorksheetText` / `formatQuizText`, the class decks, `worksheetSendPayload` and the edits treat the new modes like every chart. It also adds a «ما الجديد» entry.

- [ ] **Step 1: Write the tests.** The structure follows `chartMoreConsumers.test.ts` block for block, and the mode-specific parts are these:

```ts
import { OGIVE_MARKS, OGIVE_FLAT, randomOgive, DENSITY_TV, DENSITY_WIDE, randomDensity } from '../../../../lib/figure/src/__tests__/chartGen.ts';

/** The gridline numbers: 0 up to one step above the top, at most ten intervals (`edgeFrame`). */
const scaleOf = (top: number, step: number): number[] => Array.from({ length: Math.min(10, Math.ceil(top / step) + 1) + 1 }, (_, k) => k * step);
const edgesOf = (raw: Raw): number[] => raw.mode === 'ogive' ? Array.from({ length: raw.cum.length + 1 }, (_, i) => raw.from + i * raw.width) : raw.edges;
const topOf = (raw: Raw): number => raw.mode === 'ogive' ? raw.cum[raw.cum.length - 1] : Math.max(...raw.densities);
/** EXACTLY what each new mode may print: its scale and its boundaries. Never a cumulative value, a density or a frequency. */
const allowedNumbers = (raw: Raw) => new Set([...scaleOf(topOf(raw), raw.step), ...edgesOf(raw)]);
const FIXTURES = [
  { name: 'OGIVE_MARKS', raw: OGIVE_MARKS }, { name: 'OGIVE_FLAT', raw: OGIVE_FLAT },
  { name: 'DENSITY_TV', raw: DENSITY_TV }, { name: 'DENSITY_WIDE', raw: DENSITY_WIDE },
];
```

  1. For every fixture, worksheet and quiz, ar and en, answers on and off:
     - The page holds exactly one `.q-visual` svg, whose `aria-label` equals `figureAltText`.
     - Arabic svg text nodes have Arabic-Indic digits and **no Latin digit**; English is the reverse.
     - Every number in a text node is in `allowedNumbers(raw)`, and every boundary is printed.
     - The caption («التكرار التراكمي» / «الكثافة التكرارية», or the English caption) is in the svg.
     - The svg root carries `direction="ltr"`.
  2. 100 seeds each of `randomOgive` / `randomDensity` print exactly their modes' numbers.
  3. A density histogram's option «10–20» (the key of `dens_densest`) prints as a plain range in both languages. Copy `chartMoreConsumers.test.ts:341`'s block, which isolates «a–b» in `exportHtml.ts` and `quizDocx.ts`.
  4. The text export prints the alt line and never a cumulative value, density or frequency.
  5. An edit to the text, an option or the answer drops `visual`; a points-only edit keeps it.
  6. `worksheetSendPayload` carries the drawing and `studentVisual` keeps it. A corrupted copy → `null`.
  7. Class-deck slides carry the stem plus the alt line.
  8. The slide planner counts each new figure like an angles drawing.
  9. Corrupted figures render nothing and throw nowhere: `{mode:'ogive', cum:[5,3]}`, a `__proto__` ogive, `{mode:'density-histogram', densities:[6.5,…]}`, and equal edges.
  10. Source scan: no consumer file (the same `CONSUMERS` list) contains `'ogive'` or `'density-histogram'` in quotes.

- [ ] **Step 2: Run the new file**: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/chartClassesConsumers.test.ts 2>&1 | grep -E "^# (pass|fail)"`. An all-green first run proves little, so **mutate once per leak class in a scratch copy**:
  - make `ogiveAttempt` print each cumulative value as a text prim;
  - make `densityAttempt` print each density over its bar;
  - drop the caption;
  - put a boundary list in `alt.ts`.

  Confirm that a test fails each time, then discard the mutation with `git checkout -- <file>` on the lib file you mutated. Use the Edit tool for the mutation, never `sed`.
- [ ] **Step 3: Fix** only what fails, in the file that owns it, with a test that pins the fix.
- [ ] **Step 4: «ما الجديد».** In `services/whatsNew.ts`, insert directly above the `question-figures-charts-more` entry:

```ts
  {
    id: 'question-figures-charts-classes',
    date: '2026-12-11', // re-dated to the merge day at merge (a later day stays hidden until it comes)
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresChartsClassesTitle',
    bodyKey: 'whatsNewFiguresChartsClassesBody',
    route: '/ai-tools/worksheet',
  },
```

In `services/locales/en.ts`, next to `whatsNewFiguresChartsMoreBody`:

```ts
  whatsNewFiguresChartsClassesTitle: 'Histograms and cumulative frequency curves',
  whatsNewFiguresChartsClassesBody: 'Questions in the grouped-data lessons now come in worksheets and short quizzes with a drawing of the question\'s own data: a histogram in Grade 6, a histogram of unequal classes drawn as frequency density in Grade 9, and a cumulative frequency curve in Grade 10. The question text no longer lists the table. The drawing is built by the computer, and the answer key is calculated from it.',
```

In `services/locales/ar.ts`, next to `whatsNewFiguresChartsMoreBody`:

```ts
  whatsNewFiguresChartsClassesTitle: 'المدرجات التكرارية والمنحنى التكراري التراكمي',
  whatsNewFiguresChartsClassesBody: 'صارت أسئلة دروس الجداول التكرارية ذات الفئات مرفقةً برسمٍ يعرض بيانات السؤال نفسها في أوراق العمل والاختبارات القصيرة: مدرج تكراري في الصف السادس، ومدرج تكراري بالكثافة التكرارية لفئات غير متساوية الطول في الصف التاسع، ومنحنى تكراري تراكمي في الصف العاشر، فلم يعد نصّ السؤال يسرد الجدول. والرسم مبنيّ بالحاسوب، ومفتاح الإجابة محسوب منه.',
```

Read the Arabic aloud before committing (gender, «مرفقةً», no «اقرأ» brand spelling). Then run `whatsNew.test.ts`.
- [ ] **Step 5: Run** the full mobile suite (`cd artifacts/mobile && pnpm test`; it prints nothing for minutes, which is not a hang) and report pass and skipped counts against the baseline. Run root typecheck. A non-test file changes (`whatsNew.ts`, the locales), so also run `cd artifacts/mobile && EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web` and `node ../../scripts/check-web-bundle-size.mjs`. Report the entry size against the baseline.
- [ ] **Step 6: Commit** with the named paths. Message: `mobile: the class-interval drawings reach every consumer a drawing already reaches; «ما الجديد»`, with the trailers.

---

### Task 6: Look, write-up, verification

**Files:** `docs/status-log.md` (TOP), `docs/question-figures-live-checklist.md`, the PR body; test files only if a defect is found.

- [ ] **Step 1: Look**, as a teacher, in the running web app. Follow slice 4b's Task 7:
  - Run `pnpm run dev:mobile:web`, never with `CI=1`.
  - Mock the API at the network layer.
  - Use Playwright with `deviceScaleFactor: 2`.

  Generate at least 60 worksheets and quizzes across the three lessons, in Arabic and English, light and dark, phone and desktop. **View the screenshots yourself**: at least one per family, per theme, per language, plus every extreme:
  - an 8-class ogive with an empty first and last class (`OGIVE_FLAT`);
  - an ogive whose boundaries are 3-digit;
  - a 6-class density histogram with a 4× width ratio;
  - a density histogram whose narrow class puts two edge labels within 20 px (they must stagger into two rows, not overlap).

  Check each of these:
  - The stem states no datum.
  - No value is printed on a point or bar.
  - The axis caption reads correctly in Arabic and **sits at the left top of the plot, not end-anchored at the right** (the print defect slice 4 found).
  - The curve rises left to right in Arabic too.
  - Bars touch, and their widths are visibly unequal.
  - The density «10–20» option reads left to right.
  - Print/PDF: the figure sits beside the stem, before the options, and no question is split across a page.

  Check **each answer key yourself** with an independent checker that reads the figure, never the library's helpers: 0 mismatches over at least 150 papers. Then run it on a corrupted-keys copy and confirm it flags every one. A real defect → fix it minimally, with a test, in its own commit. Subjective polish → describe it and leave it.
- [ ] **Step 2: Checklist.** In `docs/question-figures-live-checklist.md`:
  - "What to generate" gains the row `| Charts, slice 4c | G6 «الجداول والمخططات التكرارية ذات الفئات», G9 «المدرجات التكرارية» (both its modes), G10 «المنحنى التكراري التراكمي» | an ogive key must be a point, the total or one class (never a median read off the curve); a density key must be a frequency (density × width) or the densest class, never a density |`.
  - "Sign-off" gains the row `| Charts (slice 4c) |  |  |  |  |  |  |  |`.
  - In "Not covered", remove "the Grade 10 cumulative curve, histograms of unequal classes and the Grade 6 class-interval lesson (none has a drawing)". Replace it with "interpolated readings off the cumulative curve (median, quartiles, percentiles: words only), densities that are not whole numbers (refused)".
- [ ] **Step 3: Write-up** at the **TOP** of `docs/status-log.md`, directly under the header block, as `## Question figures, slice 4c — class-interval histograms, the cumulative frequency curve, frequency density — <merge date>`. It says:
  - **What was built:** two modes; the families; hooks in `grouped` (G6 only), `cumulative` kind 0 and `histogram_g9` kind 4; per-topic modes; the clause.
  - **What was verified:** the counts from Step 4; the goldens; the flag-off pins (the old file untouched, the new file captured at the base); the look; the independent key check.
  - **What was not verified:** Android rendering; a real-model sample.
  - **Pre-ship note:** `QUESTION_FIGURES_LIVE` now also covers these three lessons, so the real-model read before the flag goes on must include papers for each of them. Offline drawings are live in production today; live ones are not.
  - **Limits:**
    - Interpolated ogive readings stay words.
    - Densities are whole numbers (F2).
    - The total is ≤ 999 (F3).
    - Ogive points sit on gridlines (F4), so the families redraw the template's tables on a scale of 5 or 10.
    - The alt text omits data.
    - Values are drawn to scale and readable with a ruler.
    - The payload holds the data.
    - Live stems rest on the prompt alone.
    - The limits of 1a–4b carry over.
  - **The rulings and findings:** R-N…R-Q and F1–F6, each in one line.

  Edit `STATUS.md` only if one of its lines stopped being true (none is expected).
- [ ] **Step 4: Full verification** on the final tree. Report each count and check the `not ok` lines:
  - root `pnpm run typecheck`
  - `lib/figure` `pnpm test`
  - `lib/math-practice` `pnpm test`
  - `lib/curriculum` `pnpm test` + `pnpm run verify`
  - `artifacts/api-server` `pnpm build` then `pnpm test`
  - `artifacts/mobile` `pnpm test`
  - `cd artifacts/math-verifier && python -X utf8 test_equations.py`
  - `build:web` + `scripts/check-web-bundle-size.mjs`
- [ ] **Step 5: Commit** `docs/status-log.md` and `docs/question-figures-live-checklist.md` (named paths). Message: `Class-interval drawings: checklist and write-up`, with the trailers. Open the PR as a **draft**, with the title `Question figures, slice 4c: histograms of classes, the cumulative frequency curve, frequency density`. The body says:
  - the three lessons, and that lesson 3 is kept, with the grep evidence (from this plan's "Scope");
  - F1–F6;
  - the baseline and final counts;
  - that `chartFlagOffPins.test.ts` is unchanged, and how the new pins were captured;
  - the «ما الجديد» id;
  - "Behind `QUESTION_FIGURES_LIVE` (off in production); offline drawings follow the request-level `figures` opt-in".

  End the body with:

  ```
  🤖 Generated with [Claude Code](https://claude.com/claude-code)

  https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb
  ```

---

## Self-review

- **Spec coverage.**
  - R-N (G6 reuses `histogram`, `chartModesFor` gives G6 only `histogram`): Task 3 (`g6hist_*`, the `grouped` hook) and Task 4 (`MODE_TOPIC` histogram pattern, G6 test). The "lessonFits.ts entry" is replaced by the `grouped` hook (F1).
  - R-O (the ogive judges only the total, a point and one class; interpolations stay words; values not printed, scale and boundaries printed): Task 1 (`ogiveDetermined`, layout and alt tests, the "25 refused" test), Task 3 (only `cumulative` kind 0 is hooked; kinds 1–4 stay words, with a test), and Task 4 (key text and rule).
  - R-P (unequal classes, density heights, frequency / total / densest only, widths and scale printed, whole frequencies): Task 2 (with F2's integer densities), Task 3 (`dens_*`, `histogram_g9` kind 4) and Task 4.
  - R-Q (per-topic modes; `figureKindsFor` offers `chart`; the exam drop is unchanged): Task 4.
  - Spec work item 1 (hostile inputs `__proto__`, `-0`, non-monotone, fractional density): Tasks 1–2.
  - Spec item 2 (golden first, `lessonFits`): Task 3, Step 1.
  - Spec item 3 (real titles vowelled and plain, clause from `FIGURE_LIMITS` with every limit mutated, one example per mode, flag-off pins unchanged): Task 4.
  - Spec item 4 (consumers, «ما الجديد», status-log TOP, checklist): Tasks 5–6.
- **Placeholder scan.** One test body is left for the executor: the exam-drop `it` in Task 4, Step 2. Its content is named precisely: copy the slice-4 assertion that pins the reason string and pass the ogive example. The reason string lives in a file this plan does not reproduce, and copying it by hand risks a mismatch. The baselines are measured in Task 1, Step 0, not invented. Nothing else is deferred.
- **Type consistency.**
  - `OgiveChart` / `DensityChart` are the `Extract<ChartFigure, …>` of the two shapes, declared locally in `chart.ts`, `chartLayout.ts` and `chartLayout3.ts`.
  - `edgeFrame`, `CLASS_CAPTION`, `layoutOgive` and `layoutDensity` are defined in Tasks 1–2 and used nowhere else. `scaleNumbers` is defined in Task 1 and used by `scaleFrame` and `edgeFrame`.
  - `CLASS_FAMILIES`, `ClassFamily`, `classChartDraft`, `groupedClassFamilies`, `OGIVE_FAMILIES` and `DENSITY_FAMILIES` are defined in Task 3 and used by `stats.ts`, `lessonFits.ts` and the tests.
  - `MoreChartMode` gains exactly `"density-histogram"` and `"ogive"`, the same strings as the figure modes. The fixtures `OGIVE_MARKS`, `OGIVE_FLAT`, `DENSITY_TV`, `DENSITY_WIDE`, `randomOgive` and `randomDensity` live in `chartGen.ts`, and every later task imports them from there, never from a `*.test.ts`.
