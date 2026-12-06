# Built-in diagrams for Grade 1–3 maths — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Grade 1–3 maths worksheet, homework, quiz, slide deck and lesson explanation can carry a number line, ten frame, hundred chart or fact triangle that the model emits as gated data and the app draws, without ever showing a question's answer.

**Architecture:** `lib/figure` gains four `EarlyFigure` kinds, one gate (`resolveFigure(raw, { early })`), one layout function that returns pixel primitives for a `question` or `answer` view, and an SVG/alt-text painter. The app, the HTML/PDF/PPTX exports and the server all read that one package. Nothing is emitted until the last code task (prompts + cache keys) switches it on.

**Tech Stack:** TypeScript, `node:test` (`--experimental-strip-types`), react-native-svg, pptxgenjs, docx, Express. No new dependency, so `pnpm-lock.yaml` does not change.

**Spec:** `docs/superpowers/specs/2026-12-05-early-grade-figures-design.md`

## Prerequisites

- **PR NizarAbuahmad/Iqraa#1616 must be merged to `main` first.** Task 12 uses `hasEarlyMathWording` and `EARLY_MATH_WORDING_VERSION`, which exist only there. Check: `git grep -n hasEarlyMathWording origin/main -- artifacts/api-server/src/lib/firstGrade.ts` must print a line. If it prints nothing, stop and ask.
- Work in a worktree off the then-current `main`: `git worktree add ../wt-early-figures-impl -b claude/early-figures origin/main`, then a **full** `pnpm install` and `pnpm exec tsc --build` at the root (CLAUDE.md: a filtered install leaves phantom typecheck errors).

## Deviations from the approved spec (the owner is told in the handoff)

1. **Ten frame, question view:** `added` dots are drawn as *empty cells*, not as coloured dots. "Dots exactly as given" would show the answer to «كم نقطة ناقصة؟» (the missing dots are the `added` ones). The answer view draws them coloured.
2. **Fact triangle gets `op: 'add' | 'mul'`** (default `add`). Grade 3's «الحقائق المترابطة» is multiplication and division; the spec's rule `top = left + right` would exclude it. For `mul` the gate requires `top = left × right`.
3. **Word export, v1:** the Word builder (`docxBuild.ts`) turns a plain-text string into paragraphs and has no per-question structure to hang an image on. v1 prints the question-view description as a labelled line («الشكل: …») in the text, which works in every Word version. Embedding the SVG (+PNG fallback) needs a structured Word builder and is a separate follow-up.
4. **Offline bank, v1:** five families, covering all four kinds and the flagged «التقدير» lesson: `line_add`/`line_sub`, `make_ten`, `number_chart`, `related_g1`/`related_g3`, `nearest_ten_g1`. `number_line_g2`, `skip_g1`, `before_after_g1`, `tens_add_g1`, `addMakeTen`/`subMakeTen` and `count_*` follow the same recipe afterwards (Task 8 ends with the recipe table).
5. A figure the gate drops **and** whose question text points at it («الشكل الآتي») removes the question; the existing top-up call replaces it.

## Global Constraints

- Latin digits in data; Arabic-Indic digits only when drawn (`showNum`). The number line runs left to right in both languages.
- `resolveFigure` refuses a figure whole and never repairs it. A refused figure leaves the question text alone (except deviation 5).
- Exams keep accepting only graphs and vectors: `resolveFigure(raw)` without `{ early }` must still return `null` for the four new kinds.
- Never `sed -i` / `perl -pi` on source; use the Edit tool. `git add` named paths only, never `-A` or `.`; check `git diff --cached --stat` before each commit.
- Product name in copy is **Iqrra**; the Arabic brand is **«إقرأ»**. No model identifier in commits, code comments or PR text.
- A user-visible change adds a `WHATS_NEW` entry (Task 14). The PR adds its write-up at the **top** of `docs/status-log.md`.
- Create the PR as a **draft**. Add tests inside the existing globs: api-server `src/**/__tests__/**/*.test.ts`; mobile **only** `services/__tests__/**/*.test.ts`; `lib/*/src/__tests__`.
- Mobile test files must import with explicit `.ts` extensions and must not import `react-native` / `expo-*` at module scope.
- Commit trailers (end every commit message with):
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01Vikuhb6bq2tKHUGudPAWhj`

## File structure

| File | Responsibility |
|---|---|
| `lib/figure/src/types.ts` (modify) | the four new types, `PlaneFigure`, widened `Figure` |
| `lib/figure/src/gate.ts` (modify) | limits and `resolveFigure(raw, { early })` |
| `lib/figure/src/early.ts` (create) | `FigureMode`, `isEarlyFigure`, `layoutEarly`, `earlySize`, `earlyAltText`, `showNum` |
| `lib/figure/src/svg.ts`, `alt.ts`, `geometry.ts`, `index.ts` (modify) | dispatch early kinds; `layoutFigure` takes `PlaneFigure` |
| `artifacts/api-server/src/lib/figurePrompt.ts` (modify) | `earlyFigureFormatAr/En`, `EARLY_EXAMPLES` |
| `artifacts/api-server/src/lib/earlyVisuals.ts` (create) | server gate for model-emitted figures on questions and slides |
| `artifacts/api-server/src/lib/firstGrade.ts`, `generationKey.ts`, `lessonTeachingPrompt.ts`, `promptSlidesPrompt.ts`, `prompts.ts`, `routes/generate.ts` (modify) | prompt wiring, key version |
| `lib/math-practice/src/earlyVisuals.ts` (create) | plain-object builders for bank figures (no `@workspace/figure` dependency) |
| `lib/math-practice/src/{topicKit,topics,index,early}.ts` (modify) | `visual` on `Draft` → `ConcreteItem` → `PracticeWQ`; five families |
| `artifacts/mobile/services/questionFigure.ts` (create) | `questionFigureOf`, `figureViewFor` |
| `artifacts/mobile/components/ui/EarlyFigureView.tsx` (create), `FigureView.tsx` (modify) | on-screen drawing |
| `artifacts/mobile/services/{deckVisuals,exportHtml,deckSlidesHtml,exportPptx,exportText,worksheetEdits,quizEdits,lessonSlides,lessonExplanationCards,whatsNew}.ts`, `ai/{AIService,generators}.ts` (modify) | carry, edit, draw, export |

---

## Phase 1 — `lib/figure`

### Task 1: Types and the union split

**Files:**
- Modify: `lib/figure/src/types.ts`
- Modify: `lib/figure/src/geometry.ts:290` (`layoutFigure` signature)
- Modify: `lib/figure/src/svg.ts`, `lib/figure/src/alt.ts` (accept the wider union; real drawing comes in Task 4)

**Interfaces:**
- Produces: `NumberLine`, `TenFrame`, `HundredChart`, `FactTriangle`, `EarlyFigure`, `PlaneFigure`, `Figure = PlaneFigure | EarlyFigure`.

- [ ] **Step 1: Write the failing test** — create `lib/figure/src/__tests__/earlyTypes.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isEarlyFigure } from '../early.ts';
import type { Figure } from '../types.ts';

describe('isEarlyFigure', () => {
  it('tells the four new kinds from graphs and vectors', () => {
    const line: Figure = { kind: 'number-line', from: 0, to: 10, step: 1 };
    const graph: Figure = { kind: 'function-graph', functions: [{ expr: 'x' }], x: [-1, 1] };
    assert.equal(isEarlyFigure(line), true);
    assert.equal(isEarlyFigure(graph), false);
  });
});
```

- [ ] **Step 2: Run it, expect FAIL** — `cd lib/figure && pnpm test`. Expected: cannot find module `../early.ts`.

- [ ] **Step 3: Add the types.** In `lib/figure/src/types.ts` replace the last two lines (`/** Open on purpose … */ export type Figure = FunctionGraph | VectorsFigure;`) with:

```ts
export type NumberLine = {
  kind: 'number-line';
  from: number;
  to: number;
  /** 1, 2, 5 or 10. */
  step: number;
  /** A tick the child starts on; drawn as a dot. */
  start?: number;
  /** Chained: each jump starts where the previous one landed. */
  jumps?: { from: number; by: number }[];
};

export type TenFrame = {
  kind: 'ten-frame';
  /** 1 or 2 frames; `filled + added <= 10` in each. `added` is drawn only in the answer view. */
  frames: { filled: number; added: number }[];
};

export type HundredChart = {
  kind: 'hundred-chart';
  /** 0-based first row of the window shown (row 0 holds 1–10). */
  startRow: number;
  rows: number;
  /** Cells drawn blank in a question. */
  hidden: number[];
  shaded: number[];
  /** `by` is ±1 or ±10; the landing cell is blank in a question. */
  arrows: { from: number; by: number }[];
};

export type FactTriangle = {
  kind: 'fact-triangle';
  top: number;
  left: number;
  right: number;
  /** `add`: top = left + right. `mul`: top = left × right. */
  op: 'add' | 'mul';
  /** The corner drawn empty in a question. */
  hidden?: 'top' | 'left' | 'right';
};

export type EarlyFigure = NumberLine | TenFrame | HundredChart | FactTriangle;

/** The two kinds drawn on a coordinate plane. */
export type PlaneFigure = FunctionGraph | VectorsFigure;

/** Open on purpose: `resolveFigure` returns null for a kind this build does not know. */
export type Figure = PlaneFigure | EarlyFigure;
```

- [ ] **Step 4: Create `lib/figure/src/early.ts`** with only the guard for now:

```ts
import type { EarlyFigure, Figure } from './types.ts';

export type FigureMode = 'question' | 'answer';

export const EARLY_KINDS = ['number-line', 'ten-frame', 'hundred-chart', 'fact-triangle'] as const;

export const isEarlyFigure = (f: Figure): f is EarlyFigure => (EARLY_KINDS as readonly string[]).includes(f.kind);
```

Add `export * from './early.ts';` to `lib/figure/src/index.ts`.

- [ ] **Step 5: Keep the package compiling.** In `geometry.ts` change the signature to `export function layoutFigure(figure: PlaneFigure, box: Box): FigureLayout` and the import to `import type { Figure, FunctionGraph, PlaneFigure, VectorsFigure } from './types.ts';` (drop `Figure` if now unused). In `alt.ts` change the top of `figureAltText` to:

```ts
export function figureAltText(figure: Figure, lang: 'ar' | 'en'): string {
  if (figure.kind !== 'function-graph' && figure.kind !== 'vectors') return ''; // early kinds: Task 4
```

In `svg.ts` add at the top of `figureSvg`: `if (figure.kind !== 'function-graph' && figure.kind !== 'vectors') return ''; // early kinds: Task 4`.

- [ ] **Step 6: Run** `cd lib/figure && pnpm run typecheck && pnpm test`. Expected: PASS. Then `cd ../.. && pnpm run typecheck`; fix any consumer that assumed `Figure` is only graph/vectors by narrowing with `isEarlyFigure` (expected hits: `artifacts/mobile/components/ui/FigureView.tsx`, handled in Task 9 — for now give `FigureView`'s prop the type `PlaneFigure` and import it).

- [ ] **Step 7: Commit**

```bash
git add lib/figure/src/types.ts lib/figure/src/early.ts lib/figure/src/index.ts lib/figure/src/geometry.ts lib/figure/src/svg.ts lib/figure/src/alt.ts lib/figure/src/__tests__/earlyTypes.test.ts artifacts/mobile/components/ui/FigureView.tsx
git diff --cached --stat
git commit -m "figure: add the four early-grade figure types to the union"
```

---

### Task 2: The gate

**Files:**
- Modify: `lib/figure/src/gate.ts`
- Test: `lib/figure/src/__tests__/earlyGate.test.ts`

**Interfaces:**
- Produces: `FIGURE_LIMITS` gains `lineSteps`, `lineMinTicks`, `lineMaxTicks`, `lineMaxJumps`, `lineMaxValue`, `frameMaxFrames`, `chartMaxRows`, `chartMaxHidden`, `chartMaxShaded`, `chartMaxArrows`, `triangleMax`.
  `export type EarlyRole = 'question' | 'teaching'`.
  `resolveFigure(raw: unknown): PlaneFigure | null` and `resolveFigure(raw: unknown, opts: { early: EarlyRole }): Figure | null`.

- [ ] **Step 1: Write the failing tests** — create `lib/figure/src/__tests__/earlyGate.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure } from '../gate.ts';

const Q = { early: 'question' } as const;
const T = { early: 'teaching' } as const;

describe('resolveFigure: early kinds are opt-in', () => {
  it('refuses all four without { early } (exams stay graphs and vectors)', () => {
    for (const raw of [
      { kind: 'number-line', from: 0, to: 10, step: 1 },
      { kind: 'ten-frame', frames: [{ filled: 3, added: 0 }] },
      { kind: 'hundred-chart', startRow: 0, rows: 1, hidden: [], shaded: [], arrows: [] },
      { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' },
    ]) assert.equal(resolveFigure(raw), null, String((raw as { kind: string }).kind));
  });
});

describe('resolveFigure: number-line', () => {
  const line = (over: Record<string, unknown> = {}) => ({ kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }], ...over });
  it('accepts a chained line', () => {
    assert.deepEqual(resolveFigure(line({ jumps: [{ from: 5, by: 3 }, { from: 8, by: 4 }] }), Q), {
      kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }, { from: 8, by: 4 }],
    });
  });
  it('takes the first jump as the start when none is given', () => {
    assert.equal((resolveFigure(line({ start: undefined }), Q) as { start: number }).start, 5);
  });
  it('refuses a bad span, step, tick or jump', () => {
    for (const bad of [
      line({ to: 4 }), line({ to: 30 }), line({ step: 3 }), line({ to: 25, step: 2 }), line({ from: -1 }), line({ to: 120, from: 0, step: 10 }),
      line({ start: 25 }), line({ start: 2.5 }),
      line({ jumps: [{ from: 5, by: 20 }] }), line({ jumps: [{ from: 5, by: 0 }] }),
      line({ jumps: [{ from: 6, by: 3 }] }), // does not start at `start`
      line({ jumps: [{ from: 5, by: 3 }, { from: 9, by: 1 }] }), // not chained
      line({ jumps: Array.from({ length: 11 }, () => ({ from: 5, by: 0 })) }),
      line({ from: Number.NaN }), line({ to: Infinity }),
    ]) assert.equal(resolveFigure(bad, Q), null, JSON.stringify(bad));
  });
  it('accepts step 10 up to 100', () => {
    assert.notEqual(resolveFigure({ kind: 'number-line', from: 0, to: 100, step: 10, start: 30, jumps: [{ from: 30, by: 20 }] }, Q), null);
  });
});

describe('resolveFigure: ten-frame', () => {
  it('accepts one or two frames', () => {
    assert.deepEqual(resolveFigure({ kind: 'ten-frame', frames: [{ filled: 6, added: 0 }] }, Q), { kind: 'ten-frame', frames: [{ filled: 6, added: 0 }] });
    assert.notEqual(resolveFigure({ kind: 'ten-frame', frames: [{ filled: 10, added: 0 }, { filled: 3, added: 4 }] }, Q), null);
  });
  it('refuses 0 or 3 frames, an overfull frame, negatives and fractions', () => {
    for (const frames of [[], [1, 2, 3].map(() => ({ filled: 1, added: 0 })), [{ filled: 6, added: 5 }], [{ filled: -1, added: 0 }], [{ filled: 2.5, added: 0 }], [{ filled: 1 }]]) {
      assert.equal(resolveFigure({ kind: 'ten-frame', frames }, Q), null, JSON.stringify(frames));
    }
  });
});

describe('resolveFigure: hundred-chart', () => {
  const chart = (over: Record<string, unknown> = {}) => ({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [], shaded: [], arrows: [{ from: 23, by: 10 }], ...over });
  it('accepts a window with an arrow', () => {
    assert.notEqual(resolveFigure(chart(), Q), null);
  });
  it('defaults the lists to empty', () => {
    const f = resolveFigure({ kind: 'hundred-chart', startRow: 0, rows: 1 }, Q) as { hidden: number[]; shaded: number[]; arrows: unknown[] };
    assert.deepEqual([f.hidden, f.shaded, f.arrows], [[], [], []]);
  });
  it('refuses a cell or arrow outside the window, a bad move, duplicates and too many', () => {
    for (const bad of [
      chart({ startRow: 9, rows: 2 }), chart({ rows: 0 }), chart({ hidden: [5] }), chart({ shaded: [41] }),
      chart({ hidden: [25, 25] }), chart({ arrows: [{ from: 23, by: 5 }] }), chart({ arrows: [{ from: 33, by: 10 }] }),
      chart({ hidden: Array.from({ length: 11 }, (_, i) => 21 + i) }), chart({ shaded: Array.from({ length: 21 }, (_, i) => 21 + (i % 20)).concat([99]) }),
      chart({ arrows: Array.from({ length: 7 }, () => ({ from: 23, by: 1 })) }),
    ]) assert.equal(resolveFigure(bad, Q), null, JSON.stringify(bad));
  });
});

describe('resolveFigure: fact-triangle', () => {
  it('accepts a sum and a product', () => {
    assert.notEqual(resolveFigure({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' }, Q), null);
    assert.notEqual(resolveFigure({ kind: 'fact-triangle', top: 12, left: 3, right: 4, op: 'mul', hidden: 'left' }, Q), null);
  });
  it('defaults op to add', () => {
    assert.equal((resolveFigure({ kind: 'fact-triangle', top: 9, left: 4, right: 5, hidden: 'top' }, Q) as { op: string }).op, 'add');
  });
  it('refuses a triangle that does not add up, a bad corner, and a negative', () => {
    for (const bad of [
      { top: 10, left: 4, right: 5, op: 'add' }, { top: 12, left: 3, right: 5, op: 'mul' },
      { top: 9, left: 4, right: 5, op: 'add', hidden: 'middle' }, { top: -1, left: -3, right: 2, op: 'add' },
      { top: 9, left: 4, right: 5, op: 'div' }, { top: 0, left: 0, right: 0, op: 'mul' },
    ]) assert.equal(resolveFigure({ kind: 'fact-triangle', ...bad }, T), null, JSON.stringify(bad));
  });
  it('a question needs exactly one hidden corner; a teaching figure may have none', () => {
    const open = { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' };
    assert.equal(resolveFigure(open, Q), null);
    assert.notEqual(resolveFigure(open, T), null);
  });
});
```

- [ ] **Step 2: Run** `cd lib/figure && pnpm test`. Expected: FAIL (the new kinds resolve to `null`/the overload does not exist).

- [ ] **Step 3: Implement.** In `gate.ts` add to `FIGURE_LIMITS` (before `} as const;`):

```ts
  /** Early grades. A line shows 6–21 ticks at a step of 1, 2, 5 or 10, up to 100. */
  lineSteps: [1, 2, 5, 10],
  lineMinTicks: 6,
  lineMaxTicks: 21,
  lineMaxJumps: 10,
  lineMaxValue: 100,
  frameMaxFrames: 2,
  chartMaxRows: 10,
  chartMaxHidden: 10,
  chartMaxShaded: 20,
  chartMaxArrows: 6,
  triangleMax: 144,
```

Change the import to `import type { Figure, FunctionGraph, HundredChart, NumberLine, PlaneFigure, FactTriangle, TenFrame, VectorsFigure } from './types.ts';`. Add above `resolveFigure`:

```ts
export type EarlyRole = 'question' | 'teaching';

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** An optional list of distinct integers that each pass `ok`; null when anything is off. */
function intList(v: unknown, max: number, ok: (n: number) => boolean): number[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max) return null;
  const out: number[] = [];
  for (const x of v) {
    if (!isInt(x) || !ok(x) || out.includes(x)) return null;
    out.push(x);
  }
  return out;
}

function resolveNumberLine(raw: Rec): NumberLine | null {
  const { from, to, step } = raw;
  if (!isInt(from) || !isInt(to) || !isInt(step)) return null;
  if (!(L.lineSteps as readonly number[]).includes(step)) return null;
  if (from < 0 || to > L.lineMaxValue || to <= from || (to - from) % step !== 0) return null;
  const ticks = (to - from) / step + 1;
  if (ticks < L.lineMinTicks || ticks > L.lineMaxTicks) return null;
  const onLine = (v: number) => v >= from && v <= to && (v - from) % step === 0;
  let start: number | undefined;
  if (raw['start'] !== undefined) {
    if (!isInt(raw['start']) || !onLine(raw['start'])) return null;
    start = raw['start'];
  }
  const jumps: { from: number; by: number }[] = [];
  if (raw['jumps'] !== undefined) {
    const list = raw['jumps'];
    if (!Array.isArray(list) || list.length > L.lineMaxJumps) return null;
    let at = start;
    for (const j of list) {
      if (!isRec(j) || !isInt(j['from']) || !isInt(j['by']) || j['by'] === 0) return null;
      const land = j['from'] + j['by'];
      if (!onLine(j['from']) || !onLine(land)) return null;
      if (at !== undefined && j['from'] !== at) return null;
      jumps.push({ from: j['from'], by: j['by'] });
      at = land;
    }
  }
  if (start === undefined && jumps.length > 0) start = jumps[0]!.from;
  return { kind: 'number-line', from, to, step, ...(start !== undefined ? { start } : {}), ...(jumps.length > 0 ? { jumps } : {}) };
}

function resolveTenFrame(raw: Rec): TenFrame | null {
  const list = raw['frames'];
  if (!Array.isArray(list) || list.length < 1 || list.length > L.frameMaxFrames) return null;
  const frames: TenFrame['frames'] = [];
  for (const f of list) {
    if (!isRec(f) || !isInt(f['filled']) || !isInt(f['added'])) return null;
    if (f['filled'] < 0 || f['added'] < 0 || f['filled'] + f['added'] > 10) return null;
    frames.push({ filled: f['filled'], added: f['added'] });
  }
  return { kind: 'ten-frame', frames };
}

function resolveHundredChart(raw: Rec): HundredChart | null {
  const { startRow, rows } = raw;
  if (!isInt(startRow) || !isInt(rows) || startRow < 0 || rows < 1 || startRow + rows > L.chartMaxRows) return null;
  const lo = startRow * 10 + 1;
  const hi = (startRow + rows) * 10;
  const inWindow = (n: number) => n >= lo && n <= hi;
  const hidden = intList(raw['hidden'], L.chartMaxHidden, inWindow);
  const shaded = intList(raw['shaded'], L.chartMaxShaded, inWindow);
  if (!hidden || !shaded) return null;
  const arrows: HundredChart['arrows'] = [];
  if (raw['arrows'] !== undefined) {
    const list = raw['arrows'];
    if (!Array.isArray(list) || list.length > L.chartMaxArrows) return null;
    for (const a of list) {
      if (!isRec(a) || !isInt(a['from']) || !isInt(a['by'])) return null;
      if (![1, -1, 10, -10].includes(a['by']) || !inWindow(a['from']) || !inWindow(a['from'] + a['by'])) return null;
      arrows.push({ from: a['from'], by: a['by'] });
    }
  }
  return { kind: 'hundred-chart', startRow, rows, hidden, shaded, arrows };
}

function resolveFactTriangle(raw: Rec, role: EarlyRole): FactTriangle | null {
  const { top, left, right } = raw;
  if (![top, left, right].every(isInt)) return null;
  const [t, l, r] = [top, left, right] as number[];
  if ([t!, l!, r!].some(v => v < 0 || v > L.triangleMax)) return null;
  const op = raw['op'] === undefined || raw['op'] === 'add' ? 'add' : raw['op'] === 'mul' ? 'mul' : null;
  if (!op) return null;
  if (op === 'add' ? t !== l! + r! : l! < 1 || r! < 1 || t !== l! * r!) return null;
  const hidden = raw['hidden'];
  if (hidden !== undefined && hidden !== 'top' && hidden !== 'left' && hidden !== 'right') return null;
  if (role === 'question' && hidden === undefined) return null;
  return { kind: 'fact-triangle', top: t!, left: l!, right: r!, op, ...(hidden ? { hidden } : {}) };
}
```

Replace the existing `resolveFigure` with:

```ts
export function resolveFigure(raw: unknown): PlaneFigure | null;
export function resolveFigure(raw: unknown, opts: { early: EarlyRole }): Figure | null;
export function resolveFigure(raw: unknown, opts?: { early?: EarlyRole }): Figure | null {
  try {
    if (!isRec(raw)) return null;
    const kind = raw['kind'];
    const early = opts?.early;
    const out: Figure | null = kind === 'function-graph' ? resolveGraph(raw)
      : kind === 'vectors' ? resolveVectors(raw)
        : !early ? null
          : kind === 'number-line' ? resolveNumberLine(raw)
            : kind === 'ten-frame' ? resolveTenFrame(raw)
              : kind === 'hundred-chart' ? resolveHundredChart(raw)
                : kind === 'fact-triangle' ? resolveFactTriangle(raw, early)
                  : null;
    if (!out) return null;
    return JSON.stringify(out).length <= L.maxBytes ? out : null;
  } catch {
    return null;
  }
}
```

(`figureConsistentWith(figure: Figure, …)` keeps working: it returns `true` for any kind that is not `function-graph`.)

- [ ] **Step 4: Run** `cd lib/figure && pnpm run typecheck && pnpm test`. Expected: PASS, including the old `gate.test.ts` and `adversarial.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add lib/figure/src/gate.ts lib/figure/src/__tests__/earlyGate.test.ts
git diff --cached --stat
git commit -m "figure: gate number line, ten frame, hundred chart and fact triangle"
```

---

### Task 3: Layout with the question / answer view

**Files:**
- Modify: `lib/figure/src/early.ts`
- Test: `lib/figure/src/__tests__/earlyLayout.test.ts`

**Interfaces:**
- Produces:
  `type Role = 'ink' | 'muted' | 'grid' | 'accent' | 'answer' | 'tint' | 'dot' | 'added' | 'empty'`
  `type Prim` (line | rect | circle | path | text, below)
  `layoutEarly(figure: EarlyFigure, box: { w: number; h: number }, mode: FigureMode, lang: 'ar' | 'en'): Prim[]`
  `earlySize(figure: EarlyFigure, width: number): { w: number; h: number }`
  `showNum(n: number, lang: 'ar' | 'en'): string`
  `lineLanding(f: NumberLine): number | null`

- [ ] **Step 1: Write the failing tests** — create `lib/figure/src/__tests__/earlyLayout.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { layoutEarly, earlySize, showNum, lineLanding, type Prim } from '../early.ts';
import { resolveFigure } from '../gate.ts';
import type { EarlyFigure } from '../types.ts';

const fig = (raw: unknown): EarlyFigure => resolveFigure(raw, { early: 'teaching' }) as EarlyFigure;
const texts = (p: Prim[]) => p.flatMap(x => (x.t === 'text' ? [x.s] : []));
const boxOf = (f: EarlyFigure) => earlySize(f, 420);

const LINE = fig({ kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] });
const FRAME = fig({ kind: 'ten-frame', frames: [{ filled: 6, added: 4 }] });
const CHART = fig({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [27], shaded: [38], arrows: [{ from: 23, by: 10 }] });
const TRI = fig({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' });

describe('layoutEarly: the question view never prints the answer', () => {
  it('number line: the landing tick has no number in a question, and has it in the answer', () => {
    assert.equal(lineLanding(LINE as never), 8);
    const q = texts(layoutEarly(LINE, boxOf(LINE), 'question', 'en'));
    const a = texts(layoutEarly(LINE, boxOf(LINE), 'answer', 'en'));
    assert.ok(!q.includes('8'), 'question view must not print 8');
    assert.ok(a.includes('8'));
    assert.ok(q.includes('5') && q.includes('7') && q.includes('9'), 'the other ticks stay numbered');
    assert.ok(q.includes('+3'), 'the jump is labelled in a question');
  });
  it('ten frame: added dots are empty cells in a question and no total is printed', () => {
    const q = layoutEarly(FRAME, boxOf(FRAME), 'question', 'en');
    const a = layoutEarly(FRAME, boxOf(FRAME), 'answer', 'en');
    const dots = (p: Prim[], role: string) => p.filter(x => x.t === 'circle' && x.fill === role).length;
    assert.equal(dots(q, 'dot'), 6);
    assert.equal(dots(q, 'added'), 0);
    assert.equal(dots(a, 'added'), 4);
    assert.deepEqual(texts(q), []);
    assert.deepEqual(texts(a), ['10']);
  });
  it('hundred chart: hidden cells and the arrow landing are blank in a question', () => {
    const q = texts(layoutEarly(CHART, boxOf(CHART), 'question', 'en'));
    const a = texts(layoutEarly(CHART, boxOf(CHART), 'answer', 'en'));
    for (const hidden of ['27', '33']) {
      assert.ok(!q.includes(hidden), `question view must not print ${hidden}`);
      assert.ok(a.includes(hidden));
    }
    assert.ok(q.includes('23'), 'the arrow start stays numbered');
  });
  it('hundred chart: an arrow landing on a shaded cell is still blank', () => {
    const f = fig({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [], shaded: [33], arrows: [{ from: 23, by: 10 }] });
    assert.ok(!texts(layoutEarly(f, boxOf(f), 'question', 'en')).includes('33'));
  });
  it('fact triangle: the hidden corner is empty in a question', () => {
    const q = texts(layoutEarly(TRI, boxOf(TRI), 'question', 'en'));
    const a = texts(layoutEarly(TRI, boxOf(TRI), 'answer', 'en'));
    assert.ok(!q.includes('9') && q.includes('4') && q.includes('5'));
    assert.ok(a.includes('9'));
  });
});

describe('layoutEarly: geometry and digits', () => {
  it('draws Arabic-Indic digits only at display time', () => {
    assert.equal(showNum(205, 'ar'), '٢٠٥');
    assert.equal(showNum(205, 'en'), '205');
    assert.ok(texts(layoutEarly(LINE, boxOf(LINE), 'answer', 'ar')).includes('٨'));
  });
  it('the jump label uses a real minus for a backwards jump', () => {
    const f = fig({ kind: 'number-line', from: 0, to: 20, step: 1, start: 9, jumps: [{ from: 9, by: -4 }] });
    assert.ok(texts(layoutEarly(f, boxOf(f), 'question', 'en')).includes('−4'));
  });
  it('every primitive stays inside the box, for every kind', () => {
    for (const f of [LINE, FRAME, CHART, TRI]) {
      const box = boxOf(f);
      for (const p of layoutEarly(f, box, 'answer', 'en')) {
        const xs = p.t === 'line' ? [p.x1, p.x2] : p.t === 'rect' ? [p.x, p.x + p.w] : p.t === 'circle' ? [p.cx - p.r, p.cx + p.r] : p.t === 'text' ? [p.x] : [];
        const ys = p.t === 'line' ? [p.y1, p.y2] : p.t === 'rect' ? [p.y, p.y + p.h] : p.t === 'circle' ? [p.cy - p.r, p.cy + p.r] : p.t === 'text' ? [p.y] : [];
        for (const x of xs) assert.ok(x >= -0.5 && x <= box.w + 0.5, `${f.kind} x=${x}`);
        for (const y of ys) assert.ok(y >= -0.5 && y <= box.h + 0.5, `${f.kind} y=${y}`);
      }
    }
  });
  it('is deterministic', () => {
    assert.deepEqual(layoutEarly(CHART, boxOf(CHART), 'question', 'ar'), layoutEarly(CHART, boxOf(CHART), 'question', 'ar'));
  });
});
```

- [ ] **Step 2: Run** `cd lib/figure && pnpm test`. Expected: FAIL (`layoutEarly` not exported).

- [ ] **Step 3: Implement.** Replace `lib/figure/src/early.ts` with:

```ts
/**
 * The four early-grade figures: where everything goes. Pure — a figure, a box,
 * a view and a language in, drawing primitives out — so the app, the SVG export
 * and the PowerPoint/Word exports paint one picture.
 *
 * The view is what keeps an answer off a student's page. A `question` view never
 * prints the number a child is asked for; an `answer` view prints it in the
 * answer colour. The blanking lives here, at draw time, so a figure that holds
 * the answer cannot show it in a question however the model wrote it.
 */
import type { EarlyFigure, FactTriangle, Figure, HundredChart, NumberLine, TenFrame } from './types.ts';

export type FigureMode = 'question' | 'answer';
type Lang = 'ar' | 'en';
type Box = { w: number; h: number };

export const EARLY_KINDS = ['number-line', 'ten-frame', 'hundred-chart', 'fact-triangle'] as const;

export const isEarlyFigure = (f: Figure): f is EarlyFigure => (EARLY_KINDS as readonly string[]).includes(f.kind);

export type Role = 'ink' | 'muted' | 'grid' | 'accent' | 'answer' | 'tint' | 'dot' | 'added' | 'empty';

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; role: Role }
  | { t: 'rect'; x: number; y: number; w: number; h: number; stroke?: Role; fill?: Role; dashed?: boolean }
  | { t: 'circle'; cx: number; cy: number; r: number; stroke?: Role; fill?: Role }
  | { t: 'path'; d: string; stroke?: Role; fill?: Role }
  | { t: 'text'; x: number; y: number; s: string; size: number; anchor: 'start' | 'middle' | 'end'; role: Role };

/** Latin in the data; Arabic-Indic only when drawn in Arabic. */
export function showNum(n: number, lang: Lang): string {
  const s = String(n);
  return lang === 'ar' ? s.replace(/[0-9]/g, d => String.fromCharCode(0x0660 + Number(d))) : s;
}

const MINUS = '−';
const f1 = (v: number) => v.toFixed(1);

/** Where the last jump lands: the number a question blanks. */
export function lineLanding(f: NumberLine): number | null {
  const last = f.jumps?.[f.jumps.length - 1];
  return last ? last.from + last.by : null;
}

/** A filled arrowhead whose tip is `tip`, pointing away from `from`. */
function head(tip: { x: number; y: number }, from: { x: number; y: number }, len = 8, half = 4): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const bx = tip.x - ux * len;
  const by = tip.y - uy * len;
  return `M ${f1(tip.x)} ${f1(tip.y)} L ${f1(bx - uy * half)} ${f1(by + ux * half)} L ${f1(bx + uy * half)} ${f1(by - ux * half)} Z`;
}

function numberLine(fig: NumberLine, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const m = 28;
  const y = box.h * 0.66;
  const px = (v: number) => m + ((v - fig.from) / (fig.to - fig.from)) * (box.w - 2 * m);
  const landing = lineLanding(fig);
  const ticks = (fig.to - fig.from) / fig.step + 1;
  const size = ticks > 14 ? 10 : 12;
  const out: Prim[] = [{ t: 'line', x1: m - 10, y1: y, x2: box.w - m + 10, y2: y, role: 'ink' }];
  for (let v = fig.from; v <= fig.to; v += fig.step) {
    out.push({ t: 'line', x1: px(v), y1: y - 5, x2: px(v), y2: y + 5, role: 'ink' });
    if (landing === v && mode === 'question') {
      out.push({ t: 'rect', x: px(v) - 10, y: y + 9, w: 20, h: 18, stroke: 'accent' });
    } else {
      out.push({ t: 'text', x: px(v), y: y + 22, s: showNum(v, lang), size, anchor: 'middle', role: landing === v ? 'answer' : 'ink' });
    }
  }
  if (fig.start !== undefined) out.push({ t: 'circle', cx: px(fig.start), cy: y, r: 6, fill: 'dot' });
  for (const j of fig.jumps ?? []) {
    const a = px(j.from);
    const b = px(j.from + j.by);
    const span = Math.abs(b - a);
    const peak = Math.min(box.h * 0.4, 12 + span * 0.3);
    const cx = (a + b) / 2;
    const top = y - 8;
    out.push({ t: 'path', d: `M ${f1(a)} ${f1(top)} Q ${f1(cx)} ${f1(top - 2 * peak)} ${f1(b)} ${f1(top)}`, stroke: 'accent' });
    out.push({ t: 'path', d: head({ x: b, y: top }, { x: cx, y: top - 2 * peak }), fill: 'accent' });
    out.push({ t: 'text', x: cx, y: top - peak - 4, s: `${j.by > 0 ? '+' : MINUS}${showNum(Math.abs(j.by), lang)}`, size: 12, anchor: 'middle', role: 'accent' });
  }
  return out;
}

function tenFrame(fig: TenFrame, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const n = fig.frames.length;
  const gap = 24;
  const m = 16;
  const label = mode === 'answer' ? 22 : 0;
  const cell = Math.max(8, Math.min((box.w - 2 * m - gap * (n - 1)) / (5 * n), (box.h - 2 * m - label) / 2, 48));
  const fw = 5 * cell;
  const x0 = (box.w - (n * fw + (n - 1) * gap)) / 2;
  const y0 = (box.h - 2 * cell - label) / 2;
  const out: Prim[] = [];
  fig.frames.forEach((fr, k) => {
    const x = x0 + k * (fw + gap);
    out.push({ t: 'rect', x, y: y0, w: fw, h: 2 * cell, stroke: 'ink' });
    for (let c = 1; c < 5; c++) out.push({ t: 'line', x1: x + c * cell, y1: y0, x2: x + c * cell, y2: y0 + 2 * cell, role: 'grid' });
    out.push({ t: 'line', x1: x, y1: y0 + cell, x2: x + fw, y2: y0 + cell, role: 'grid' });
    for (let i = 0; i < 10; i++) {
      const cx = x + (i % 5) * cell + cell / 2;
      const cy = y0 + Math.floor(i / 5) * cell + cell / 2;
      if (i < fr.filled) out.push({ t: 'circle', cx, cy, r: cell * 0.34, fill: 'dot' });
      else if (i < fr.filled + fr.added && mode === 'answer') out.push({ t: 'circle', cx, cy, r: cell * 0.34, fill: 'added' });
    }
    if (mode === 'answer') out.push({ t: 'text', x: x + fw / 2, y: y0 + 2 * cell + 16, s: showNum(fr.filled + fr.added, lang), size: 14, anchor: 'middle', role: 'answer' });
  });
  return out;
}

function hundredChart(fig: HundredChart, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const m = 10;
  const cw = (box.w - 2 * m) / 10;
  const ch = Math.min(cw * 0.8, (box.h - 2 * m) / fig.rows);
  const x0 = (box.w - 10 * cw) / 2;
  const y0 = (box.h - fig.rows * ch) / 2;
  const blank = new Set<number>([...fig.hidden, ...fig.arrows.map(a => a.from + a.by)]);
  const shaded = new Set(fig.shaded);
  const size = Math.max(8, Math.min(14, ch * 0.5));
  const centre = (n: number) => ({ x: x0 + ((n - 1) % 10) * cw + cw / 2, y: y0 + (Math.floor((n - 1) / 10) - fig.startRow) * ch + ch / 2 });
  const out: Prim[] = [];
  for (let r = 0; r < fig.rows; r++) {
    for (let c = 0; c < 10; c++) {
      const n = (fig.startRow + r) * 10 + c + 1;
      out.push({ t: 'rect', x: x0 + c * cw, y: y0 + r * ch, w: cw, h: ch, stroke: 'grid', ...(shaded.has(n) ? { fill: 'tint' as const } : {}) });
      if (!blank.has(n)) out.push({ t: 'text', x: x0 + c * cw + cw / 2, y: y0 + r * ch + ch / 2 + size * 0.35, s: showNum(n, lang), size, anchor: 'middle', role: 'ink' });
      else if (mode === 'answer') out.push({ t: 'text', x: x0 + c * cw + cw / 2, y: y0 + r * ch + ch / 2 + size * 0.35, s: showNum(n, lang), size, anchor: 'middle', role: 'answer' });
    }
  }
  for (const a of fig.arrows) {
    const p0 = centre(a.from);
    const p1 = centre(a.from + a.by);
    const d = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
    const ux = (p1.x - p0.x) / d;
    const uy = (p1.y - p0.y) / d;
    const inset = 0.32 * Math.min(cw, ch);
    const s = { x: p0.x + ux * inset, y: p0.y + uy * inset };
    const e = { x: p1.x - ux * inset, y: p1.y - uy * inset };
    out.push({ t: 'line', x1: s.x, y1: s.y, x2: e.x, y2: e.y, role: 'accent' });
    out.push({ t: 'path', d: head(e, s, 6, 3), fill: 'accent' });
  }
  return out;
}

function factTriangle(fig: FactTriangle, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const bw = 52;
  const bh = 36;
  const top = { x: box.w / 2, y: bh / 2 + 6 };
  const left = { x: bw / 2 + 10, y: box.h - bh / 2 - 6 };
  const right = { x: box.w - bw / 2 - 10, y: box.h - bh / 2 - 6 };
  const out: Prim[] = [{ t: 'path', d: `M ${f1(top.x)} ${f1(top.y)} L ${f1(left.x)} ${f1(left.y)} L ${f1(right.x)} ${f1(right.y)} Z`, stroke: 'ink' }];
  const corners = [['top', top, fig.top], ['left', left, fig.left], ['right', right, fig.right]] as const;
  for (const [name, p, value] of corners) {
    const hide = fig.hidden === name;
    out.push({ t: 'rect', x: p.x - bw / 2, y: p.y - bh / 2, w: bw, h: bh, stroke: hide && mode === 'question' ? 'accent' : 'ink', fill: 'empty' });
    if (!hide || mode === 'answer') {
      out.push({ t: 'text', x: p.x, y: p.y + 6, s: showNum(value, lang), size: 18, anchor: 'middle', role: hide ? 'answer' : 'ink' });
    }
  }
  out.push({ t: 'text', x: box.w / 2, y: left.y + 7, s: fig.op === 'mul' ? '×' : '+', size: 22, anchor: 'middle', role: 'muted' });
  return out;
}

export function layoutEarly(figure: EarlyFigure, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  switch (figure.kind) {
    case 'number-line': return numberLine(figure, box, mode, lang);
    case 'ten-frame': return tenFrame(figure, box, mode, lang);
    case 'hundred-chart': return hundredChart(figure, box, mode, lang);
    case 'fact-triangle': return factTriangle(figure, box, mode, lang);
  }
}

/** The box a figure wants at a given available width. */
export function earlySize(figure: EarlyFigure, width: number): Box {
  const w = Math.max(160, Math.min(width, 420));
  switch (figure.kind) {
    case 'number-line': return { w, h: Math.max(110, Math.min(170, w * 0.3)) };
    case 'ten-frame': return { w, h: Math.max(90, w * (figure.frames.length === 1 ? 0.42 : 0.26)) };
    case 'hundred-chart': return { w, h: figure.rows * ((w - 20) / 10) * 0.8 + 20 };
    case 'fact-triangle': return { w, h: Math.max(150, w * 0.62) };
  }
}
```

- [ ] **Step 4: Run** `cd lib/figure && pnpm run typecheck && pnpm test`. Expected: PASS. If a geometry bound fails, fix the layout, never the test's bound.

- [ ] **Step 5: Commit**

```bash
git add lib/figure/src/early.ts lib/figure/src/__tests__/earlyLayout.test.ts
git diff --cached --stat
git commit -m "figure: lay out the four early figures with a question and an answer view"
```

---

### Task 4: Alt text and the SVG painter

**Files:**
- Modify: `lib/figure/src/alt.ts`, `lib/figure/src/svg.ts`, `lib/figure/src/early.ts` (add `earlyAltText`)
- Test: `lib/figure/src/__tests__/earlySvg.test.ts`

**Interfaces:**
- Consumes: `layoutEarly`, `earlySize`, `showNum`, `lineLanding` (Task 3).
- Produces: `earlyAltText(f: EarlyFigure, lang, mode): string`; `figureAltText(figure, lang, mode?: FigureMode = 'question')`; `figureSvg(figure, { lang?, width?, height?, mode? })` where `mode` defaults to **`'question'`** (the safe default: a caller that forgets the view cannot leak).

- [ ] **Step 1: Write the failing tests** — create `lib/figure/src/__tests__/earlySvg.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureSvg } from '../svg.ts';
import { figureAltText } from '../alt.ts';
import { resolveFigure } from '../gate.ts';

const F = (raw: unknown) => resolveFigure(raw, { early: 'teaching' })!;
const LINE = F({ kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] });
const FRAME = F({ kind: 'ten-frame', frames: [{ filled: 6, added: 4 }] });
const CHART = F({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [27], shaded: [38], arrows: [{ from: 23, by: 10 }] });
const TRI = F({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' });
const textNodes = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]);

describe('figureSvg: early kinds', () => {
  it('draws each as a clean standalone svg', () => {
    for (const f of [LINE, FRAME, CHART, TRI]) {
      const svg = figureSvg(f, { mode: 'answer' });
      assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), f.kind);
      assert.ok(!svg.includes('<script'));
    }
  });
  it('defaults to the question view', () => {
    assert.ok(!textNodes(figureSvg(LINE)).includes('8'));
    assert.ok(textNodes(figureSvg(LINE, { mode: 'answer' })).includes('8'));
  });
  it('the question view never prints the answer, for every kind', () => {
    const leaks: [typeof LINE, string][] = [[LINE, '8'], [CHART, '27'], [CHART, '33'], [TRI, '9']];
    for (const [f, answer] of leaks) {
      assert.ok(!textNodes(figureSvg(f, { mode: 'question', lang: 'en' })).includes(answer), `${f.kind} leaks ${answer}`);
    }
    assert.ok(!textNodes(figureSvg(FRAME, { mode: 'question' })).includes('10'));
  });
  it('prints Arabic-Indic digits in Arabic', () => {
    assert.ok(textNodes(figureSvg(LINE, { mode: 'answer', lang: 'ar' })).includes('٨'));
  });
});

describe('figureAltText: early kinds', () => {
  it('the question text never names the blanked number, in either language', () => {
    for (const lang of ['ar', 'en'] as const) {
      const q = figureAltText(LINE, lang, 'question');
      assert.ok(!/[8٨]/.test(q), q);
      assert.ok(/[5٥]/.test(q) && /[3٣]/.test(q), q);
      assert.ok(!/[9٩]/.test(figureAltText(TRI, lang, 'question').replace(/[45٤٥]/g, '')), 'triangle names its hidden corner');
      assert.ok(!/(27|٢٧|33|٣٣)/.test(figureAltText(CHART, lang, 'question')));
    }
  });
  it('the answer text does', () => {
    assert.ok(/[8٨]/.test(figureAltText(LINE, 'en', 'answer')));
    assert.ok(/[9٩]/.test(figureAltText(TRI, 'ar', 'answer')));
  });
  it('is never empty', () => {
    for (const f of [LINE, FRAME, CHART, TRI]) for (const lang of ['ar', 'en'] as const) assert.ok(figureAltText(f, lang, 'question').length > 10);
  });
  it('graphs and vectors are unchanged by the new parameter', () => {
    const g = resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x^2', label: 'f' }], x: [-2, 2] })!;
    assert.equal(figureAltText(g, 'en'), figureAltText(g, 'en', 'answer'));
  });
});
```

- [ ] **Step 2: Run** `cd lib/figure && pnpm test`. Expected: FAIL (the painter returns `''`).

- [ ] **Step 3: Alt text.** Append to `early.ts`:

```ts
const jumpsAr = (n: number) => (n === 1 ? 'قفزة واحدة' : n === 2 ? 'قفزتان' : n <= 10 ? `${showNum(n, 'ar')} قفزات` : `${showNum(n, 'ar')} قفزة`);

/**
 * The text alternative, for screen readers and for the Word/PDF fallback line.
 * Per view, like the drawing: the question text never names a blanked number.
 */
export function earlyAltText(f: EarlyFigure, lang: Lang, mode: FigureMode): string {
  const ar = lang === 'ar';
  const n = (v: number) => showNum(v, lang);
  const sep = ar ? '، ' : ', ';
  if (f.kind === 'number-line') {
    const landing = lineLanding(f);
    const parts = [ar ? `خط أعداد من ${n(f.from)} إلى ${n(f.to)}` : `Number line from ${n(f.from)} to ${n(f.to)}`];
    if (f.step !== 1) parts.push(ar ? `بخطوة ${n(f.step)}` : `in steps of ${n(f.step)}`);
    if (f.start !== undefined) parts.push(ar ? `يبدأ عند ${n(f.start)}` : `starting at ${n(f.start)}`);
    if (f.jumps?.length) {
      const list = f.jumps.map(j => `${j.by > 0 ? '+' : MINUS}${n(Math.abs(j.by))}`).join(' ');
      parts.push(ar ? `وعليه ${jumpsAr(f.jumps.length)} (${list})` : `with ${f.jumps.length} jump${f.jumps.length === 1 ? '' : 's'} (${list})`);
      if (mode === 'answer' && landing !== null) parts.push(ar ? `وتنتهي عند ${n(landing)}` : `landing on ${n(landing)}`);
    }
    return parts.join(sep);
  }
  if (f.kind === 'ten-frame') {
    const each = f.frames.map(fr => (mode === 'answer' ? fr.filled + fr.added : fr.filled));
    const head = ar ? 'إطار العشرة' : 'Ten frame';
    const body = each.map(c => (ar ? `${n(c)} نقاط ملوّنة من 10 خانات`.replace('10', n(10)) : `${n(c)} of ${n(10)} cells filled`)).join(sep);
    return `${head}: ${body}`;
  }
  if (f.kind === 'hundred-chart') {
    const lo = f.startRow * 10 + 1;
    const hi = (f.startRow + f.rows) * 10;
    const blanks = [...new Set([...f.hidden, ...f.arrows.map(a => a.from + a.by)])].sort((a, b) => a - b);
    const head = ar ? `لوحة أعداد من ${n(lo)} إلى ${n(hi)}` : `Number chart from ${n(lo)} to ${n(hi)}`;
    if (blanks.length === 0) return head;
    return mode === 'answer'
      ? `${head}${sep}${ar ? 'الخانات الناقصة' : 'missing cells'}: ${blanks.map(n).join(sep)}`
      : `${head}${sep}${ar ? `فيها ${n(blanks.length)} من الخانات الفارغة` : `with ${n(blanks.length)} blank cell${blanks.length === 1 ? '' : 's'}`}`;
  }
  const names = ar ? { top: 'العليا', left: 'اليسرى', right: 'اليمنى' } : { top: 'top', left: 'left', right: 'right' };
  const shown = (['top', 'left', 'right'] as const).filter(c => f.hidden !== c || mode === 'answer');
  const list = shown.map(c => `${n(f[c])} ${ar ? `في الزاوية ${names[c]}` : `in the ${names[c]} corner`}`).join(sep);
  const empty = f.hidden && mode === 'question' ? (ar ? `${sep}والزاوية ${names[f.hidden]} فارغة` : `${sep}the ${names[f.hidden]} corner is empty`) : '';
  return `${ar ? 'مثلث العلاقات' : 'Fact triangle'}: ${list}${empty}`;
}
```

In `alt.ts` replace the two lines added in Task 1 and the signature:

```ts
import { earlyAltText, isEarlyFigure, type FigureMode } from './early.ts';
...
export function figureAltText(figure: Figure, lang: 'ar' | 'en', mode: FigureMode = 'question'): string {
  if (isEarlyFigure(figure)) return earlyAltText(figure, lang, mode);
```

- [ ] **Step 4: The SVG painter.** In `svg.ts` add the imports `import { earlySize, isEarlyFigure, layoutEarly, type FigureMode, type Prim, type Role } from './early.ts';`, then above `figureSvg`:

```ts
const EARLY_COLORS: Record<Role, string> = {
  ink: '#111827', muted: '#6b7280', grid: '#d1d5db', accent: '#2563EB', answer: '#15803D',
  tint: '#dbeafe', dot: '#2563EB', added: '#DC2626', empty: '#f9fafb',
};

function earlySvg(figure: Parameters<typeof layoutEarly>[0], opts: { lang?: 'ar' | 'en'; width?: number; height?: number; mode?: FigureMode }): string {
  const lang = opts.lang ?? 'en';
  const mode = opts.mode ?? 'question';
  const auto = earlySize(figure, opts.width ?? 420);
  const w = opts.width ?? auto.w;
  const h = opts.height ?? auto.h;
  const c = (r: Role | undefined, none = 'none') => (r ? EARLY_COLORS[r] : none);
  const body = layoutEarly(figure, { w, h }, mode, lang).map((p: Prim) => {
    if (p.t === 'line') return `<line x1="${n(p.x1)}" y1="${n(p.y1)}" x2="${n(p.x2)}" y2="${n(p.y2)}" stroke="${c(p.role)}" stroke-width="1.5"/>`;
    if (p.t === 'rect') return `<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" fill="${c(p.fill)}" stroke="${c(p.stroke)}" stroke-width="1.5"${p.dashed ? ' stroke-dasharray="4 3"' : ''}/>`;
    if (p.t === 'circle') return `<circle cx="${n(p.cx)}" cy="${n(p.cy)}" r="${n(p.r)}" fill="${c(p.fill)}" stroke="${c(p.stroke)}" stroke-width="1.5"/>`;
    if (p.t === 'path') return `<path d="${p.d}" fill="${c(p.fill)}" stroke="${c(p.stroke)}" stroke-width="2"/>`;
    return `<text x="${n(p.x)}" y="${n(p.y)}" fill="${c(p.role)}" font-size="${p.size}" font-family="sans-serif" text-anchor="${p.anchor}">${esc(p.s)}</text>`;
  });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" overflow="hidden" role="img" aria-label="${esc(figureAltText(figure, lang, mode))}">`,
    `<rect width="${w}" height="${h}" fill="#ffffff"/>`,
    ...body,
    '</svg>',
  ].join('');
}
```

Change the `figureSvg` signature to `opts: { lang?: 'ar' | 'en'; width?: number; height?: number; mode?: FigureMode } = {}` and replace the Task 1 stub line with `if (isEarlyFigure(figure)) return earlySvg(figure, opts);`. In the same function, the existing `figureAltText(figure, lang)` call stays valid.

- [ ] **Step 5: Run** `cd lib/figure && pnpm run typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/figure/src/early.ts lib/figure/src/alt.ts lib/figure/src/svg.ts lib/figure/src/__tests__/earlySvg.test.ts
git diff --cached --stat
git commit -m "figure: alt text and SVG for the early figures, per view"
```

---

## Phase 2 — The app draws and carries figures

### Task 5: Types, the question helper, and edits that drop a figure

**Files:**
- Create: `artifacts/mobile/services/questionFigure.ts`
- Modify: `artifacts/mobile/services/ai/AIService.ts` (`WorksheetQuestion` ~line 300, `QuizQuestion` line 360)
- Modify: `artifacts/mobile/services/worksheetEdits.ts` (`applyWorksheetQuestionEdit`, `applyWorksheetAnswerEdit`, `applyWorksheetOptionEdit`), `artifacts/mobile/services/quizEdits.ts` (`applyOptionEdit`, `applyQuestionEdit`)
- Test: `artifacts/mobile/services/__tests__/questionFigure.test.ts`

**Interfaces:**
- Produces: `questionFigureOf(raw: unknown): Figure | null` (gates with `{ early: 'question' }`); `figureMode(opts: { isKey?: boolean; revealed?: boolean }): FigureMode`; `WorksheetQuestion.visual?: Figure`; `QuizQuestion.visual?: Figure`.

- [ ] **Step 1: Write the failing test** — `artifacts/mobile/services/__tests__/questionFigure.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { questionFigureOf, figureMode } from '../questionFigure.ts';
import { applyWorksheetQuestionEdit, applyWorksheetAnswerEdit } from '../worksheetEdits.ts';
import { applyQuestionEdit } from '../quizEdits.ts';
import type { QuizOutput, WorksheetOutput } from '../ai/AIService.ts';

const LINE = { kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };

describe('questionFigureOf', () => {
  it('re-gates what is stored', () => {
    assert.equal(questionFigureOf(LINE)?.kind, 'number-line');
    assert.equal(questionFigureOf({ ...LINE, to: 400 }), null);
    assert.equal(questionFigureOf(undefined), null);
    // a question's triangle must hide a corner
    assert.equal(questionFigureOf({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' }), null);
  });
});

describe('figureMode', () => {
  it('is the question view unless this is the key or an answer was revealed', () => {
    assert.equal(figureMode({}), 'question');
    assert.equal(figureMode({ isKey: true }), 'answer');
    assert.equal(figureMode({ revealed: true }), 'answer');
  });
});

const ws = (): WorksheetOutput => ({
  title: 't', instructions: '', sections: [{ title: 's', type: 'short_answer', questions: [{ text: 'q', points: 1, visual: LINE as never }] }],
  answerKey: [{ num: 1, answer: '8' }],
} as unknown as WorksheetOutput);

describe('editing drops the figure', () => {
  it('worksheet: reworded text or a changed answer drops it; a points edit keeps it', () => {
    assert.equal(applyWorksheetQuestionEdit(ws(), 0, 0, { text: 'new' }).sections[0]!.questions[0]!.visual, undefined);
    assert.equal(applyWorksheetAnswerEdit(ws(), 0, 0, '9').sections[0]!.questions[0]!.visual, undefined);
    assert.ok(applyWorksheetQuestionEdit(ws(), 0, 0, { points: 3 }).sections[0]!.questions[0]!.visual);
  });
  it('quiz: reworded text drops it; points keep it', () => {
    const quiz = { questions: [{ id: 'a', type: 'short_answer', text: 'q', correctAnswer: '8', points: 1, explanation: '', visual: LINE }], totalPoints: 1, duration: 5 } as unknown as QuizOutput;
    assert.equal(applyQuestionEdit(quiz, 0, { text: 'new' }).questions[0]!.visual, undefined);
    assert.ok(applyQuestionEdit(quiz, 0, { points: 2 }).questions[0]!.visual);
  });
});
```

- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement.**

`artifacts/mobile/services/questionFigure.ts`:

```ts
/**
 * The drawing a worksheet or quiz question carries (`visual`). The server gates
 * it before it is stored; this gates again, because the teacher's screen and
 * the exports read the stored question directly.
 */
import { resolveFigure, type Figure, type FigureMode } from '@workspace/figure';

export function questionFigureOf(raw: unknown): Figure | null {
  return resolveFigure(raw, { early: 'question' });
}

/**
 * The view to draw: the student's paper shows the question view; the answer
 * key, and a slide once its answer is revealed, show the answer view.
 */
export function figureMode(opts: { isKey?: boolean; revealed?: boolean }): FigureMode {
  return opts.isKey || opts.revealed ? 'answer' : 'question';
}
```

`AIService.ts`: add `import type { Figure } from '@workspace/figure';` with the other imports, and in `WorksheetQuestion` (after `format?`):

```ts
  /**
   * A built-in drawing (number line, ten frame, hundred chart, fact triangle)
   * the model or the offline bank wrote for this question. Gated on arrival and
   * again where it is drawn; dropped when the question is edited.
   */
  visual?: Figure;
```

and the same field (same comment) in `QuizQuestion` after `lesson?`.

`worksheetEdits.ts`: add after `withoutFormat` is defined (find it with `grep -n "withoutFormat" services/worksheetEdits.ts`):

```ts
/** A drawing that no longer matches the question or its key is worse than none. */
const withoutVisual = (q: WorksheetQuestion): WorksheetQuestion => {
  const { visual: _visual, ...rest } = q;
  return rest;
};
```

Then in `applyWorksheetQuestionEdit` change `withoutFormat(f.question)` to `withoutVisual(withoutFormat(f.question))`; in `applyWorksheetAnswerEdit` change the `question:` expression to `question: withoutVisual(f.question.format?.kind === 'graph' ? f.question : withoutFormat(f.question))`; in `applyWorksheetOptionEdit` change `question: { ...f.question, options }` to `question: { ...withoutVisual(f.question), options }`.

`quizEdits.ts`: in `applyOptionEdit` change the returned object to drop `visual` (`const { visual: _visual, ...base } = question;` then `return { ...base, options, correctAnswer: … }`); in `applyQuestionEdit` change the map to `i === index ? { ...('text' in patch ? dropVisual(q) : q), ...patch } : q` with

```ts
const dropVisual = (q: QuizQuestion): QuizQuestion => {
  const { visual: _visual, ...rest } = q;
  return rest;
};
```

- [ ] **Step 4: Run** `cd artifacts/mobile && pnpm test` (the suite prints nothing until it ends; that is not a hang) and `pnpm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/questionFigure.ts artifacts/mobile/services/ai/AIService.ts artifacts/mobile/services/worksheetEdits.ts artifacts/mobile/services/quizEdits.ts artifacts/mobile/services/__tests__/questionFigure.test.ts
git diff --cached --stat
git commit -m "mobile: questions can carry a built-in drawing; editing drops it"
```

---

### Task 6: Draw it on screen

**Files:**
- Create: `artifacts/mobile/components/ui/EarlyFigureView.tsx`
- Modify: `artifacts/mobile/components/ui/FigureView.tsx` (rename the body, add a dispatching export)
- Modify: `artifacts/mobile/app/ai-tools/worksheet.tsx` (~line 1236, under the question's `EditableText`), `artifacts/mobile/app/ai-tools/quiz.tsx` (~line 948), `artifacts/mobile/app/curriculum/lesson-explanation.tsx`, `artifacts/mobile/services/lessonExplanationCards.ts:68`
- Test: `artifacts/mobile/services/__tests__/earlyFigureView.test.ts` (source-reading test, like `figureView.test.ts`)

**Interfaces:**
- Consumes: `layoutEarly`, `earlySize`, `earlyAltText`, `isEarlyFigure`, `Role`, `FigureMode` (Tasks 3–4); `questionFigureOf`, `figureMode` (Task 5).
- Produces: `<EarlyFigureView figure lang mode />`; `<FigureView figure lang mode? />` (mode ignored for graph/vectors).

- [ ] **Step 1: Look at the existing source test first.** `sed -n 1,40p artifacts/mobile/services/__tests__/figureView.test.ts` — copy its way of reading the component source. Write `earlyFigureView.test.ts` asserting (a) `EarlyFigureView.tsx` imports `layoutEarly` from `@workspace/figure` and does not import `palette`; (b) it does not hold a hand-written hex colour except in the `ANSWER`/`ADDED` constants it reads through `readableOn`; (c) every `Role` of `@workspace/figure` is a key of its colour table (read the `Role` union by importing the type-free list: add `export const ROLES: readonly Role[] = [...]` to `early.ts` in this task and assert the component source mentions each role string).

- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test`. Expected: FAIL (file missing).

- [ ] **Step 3: Implement `EarlyFigureView.tsx`:**

```tsx
/**
 * An early-grade figure on a card: number line, ten frame, hundred chart or
 * fact triangle. The geometry is `layoutEarly` in lib/figure, the same
 * primitives the SVG export paints; this only maps roles to the theme.
 * Colour is never the only cue: the answer view prints the number as well.
 */
import React, { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { earlyAltText, earlySize, layoutEarly, type EarlyFigure, type FigureMode, type Role } from '@workspace/figure';
import { useColors } from '@/hooks/useColors';
import { readableOn } from '@/services/readableColor';

const ACCENT = '#2563EB';
const ANSWER = '#15803D';
const ADDED = '#DC2626';

export function EarlyFigureView({ figure, lang, mode }: { figure: EarlyFigure; lang: 'ar' | 'en'; mode: FigureMode }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const box = useMemo(() => earlySize(figure, width), [figure, width]);
  const prims = useMemo(() => (width > 0 ? layoutEarly(figure, box, mode, lang) : []), [figure, box, mode, lang, width]);
  const paint = useMemo<Record<Role, string>>(() => ({
    ink: colors.foreground,
    muted: colors.mutedForeground,
    grid: colors.border,
    accent: readableOn(ACCENT, colors.card, 3),
    answer: readableOn(ANSWER, colors.card, 4.5),
    tint: readableOn(ACCENT, colors.card, 1.2),
    dot: readableOn(ACCENT, colors.card, 3),
    added: readableOn(ADDED, colors.card, 3),
    empty: colors.card,
  }), [colors]);
  const c = (r: Role | undefined) => (r ? paint[r] : 'none');

  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={earlyAltText(figure, lang, mode)}
      style={{ marginTop: 12, width: '100%', maxWidth: 420, alignSelf: lang === 'ar' ? 'flex-end' : 'flex-start', borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, overflow: 'hidden', backgroundColor: colors.card }}
    >
      {width > 0 ? (
        <Svg width={box.w} height={box.h}>
          <G>
            {prims.map((p, i) => {
              if (p.t === 'line') return <Line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={c(p.role)} strokeWidth={1.5} />;
              if (p.t === 'rect') return <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={c(p.fill)} fillOpacity={p.fill === 'tint' ? 0.35 : 1} stroke={c(p.stroke)} strokeWidth={1.5} strokeDasharray={p.dashed ? '4 3' : undefined} />;
              if (p.t === 'circle') return <Circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={c(p.fill)} stroke={c(p.stroke)} strokeWidth={1.5} />;
              if (p.t === 'path') return <Path key={i} d={p.d} fill={c(p.fill)} stroke={c(p.stroke)} strokeWidth={2} />;
              return <SvgText key={i} x={p.x} y={p.y} fill={c(p.role)} fontSize={p.size} fontFamily="ReadexPro_600SemiBold" textAnchor={p.anchor}>{p.s}</SvgText>;
            })}
          </G>
        </Svg>
      ) : null}
    </View>
  );
}
```

Add to `early.ts`: `export const ROLES: readonly Role[] = ['ink', 'muted', 'grid', 'accent', 'answer', 'tint', 'dot', 'added', 'empty'];`

In `FigureView.tsx`: rename the existing `export function FigureView({ figure, lang }: { figure: Figure; lang: 'ar' | 'en' })` to `function PlaneFigureView({ figure, lang }: { figure: PlaneFigure; lang: 'ar' | 'en' })` (hooks unchanged) and append:

```tsx
export function FigureView({ figure, lang, mode = 'question' }: { figure: Figure; lang: 'ar' | 'en'; mode?: FigureMode }) {
  return isEarlyFigure(figure) ? <EarlyFigureView figure={figure} lang={lang} mode={mode} /> : <PlaneFigureView figure={figure} lang={lang} />;
}
```

with imports `import { isEarlyFigure, type Figure, type FigureMode, type PlaneFigure } from '@workspace/figure';` and `import { EarlyFigureView } from './EarlyFigureView';`. Remove the now-unused `Figure` import from the old line.

- [ ] **Step 4: Use it where a question shows.**
  - `worksheet.tsx`: directly after the `<EditableText … />` of the question (the block ending `edited={editedFlatIndexes.has(flatIndex)} />`) add `{questionFigureOf(q.visual) ? <FigureView figure={questionFigureOf(q.visual)!} lang={outRTL ? 'ar' : 'en'} mode={figureMode({ isKey: showAnswers })} /> : null}` (use the screen's own answer-visibility flag name — `grep -n "showAnswers" app/ai-tools/worksheet.tsx`; if the worksheet screen has none, mode is `'question'`). Import `FigureView` from `@/components/ui/FigureView` and the two helpers from `@/services/questionFigure`.
  - `quiz.tsx`: after the `EditableText` at ~line 948 add the same with `q.visual` and `mode={figureMode({ isKey: showAnswers })}` (`showAnswers` is already used at ~line 940).
  - `lessonExplanationCards.ts`: in `drawing()` (line 68) change `resolveFigure(raw)` to `resolveFigure(raw, { early: 'teaching' })`; the cards already render `visual` through `FigureView`; in `lesson-explanation.tsx` pass `mode="answer"` to those `FigureView`s (an explanation shows the worked figure complete). Find them with `grep -n "FigureView" app/curriculum/lesson-explanation.tsx`.

- [ ] **Step 5: Run** `cd artifacts/mobile && pnpm test && pnpm run typecheck`. Expected: PASS. Then **look at it**: `pnpm run dev:mobile:web`, and with a temporary hard-coded question `visual` check phone and desktop widths, light and dark, RTL and LTR, for all four kinds in both views. Take screenshots with Playwright (`deviceScaleFactor: 2`) and view them. Remove the temporary data before committing.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/components/ui/EarlyFigureView.tsx artifacts/mobile/components/ui/FigureView.tsx artifacts/mobile/app/ai-tools/worksheet.tsx artifacts/mobile/app/ai-tools/quiz.tsx artifacts/mobile/app/curriculum/lesson-explanation.tsx artifacts/mobile/services/lessonExplanationCards.ts lib/figure/src/early.ts artifacts/mobile/services/__tests__/earlyFigureView.test.ts
git diff --cached --stat
git commit -m "mobile: draw the early figures on the worksheet, quiz and explanation screens"
```

---

### Task 7: Print, slides and PowerPoint

**Files:**
- Modify: `artifacts/mobile/services/deckVisuals.ts` (`VisualBlock`, `KNOWN_VISUAL_KINDS`, `visualToSvg`)
- Modify: `artifacts/mobile/services/exportHtml.ts` (`buildWorksheetHTML` ~line 596, `buildQuizHTML` ~line 735; CSS near `.q-fig` ~line 214)
- Modify: `artifacts/mobile/services/deckSlidesHtml.ts` (`slidePlot`, ~line 292)
- Modify: `artifacts/mobile/services/exportPptx.ts` (question and content branches, ~lines 654–830)
- Modify: `artifacts/mobile/services/exportText.ts` (the Word/plain-text export, deviation 3)
- Test: `artifacts/mobile/services/__tests__/earlyFigureExports.test.ts`

**Interfaces:**
- Consumes: `figureSvg(figure, { mode, lang, width, height })`, `figureAltText` (Task 4), `questionFigureOf` (Task 5).
- Produces: `VisualBlock` gains `{ kind: 'figure'; figure: Figure; caption?: string }`; `visualToSvg(block, width?, height?, opts?: { mode?: FigureMode; lang?: 'ar' | 'en' })`; `questionFigureHTML(visual: unknown, mode: FigureMode, isAr: boolean): string` in `exportHtml.ts`.

- [ ] **Step 1: Write the failing tests** — `earlyFigureExports.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuizHTML, buildWorksheetHTML } from '../exportHtml.ts';
import { isRenderableVisual, visualToSvg, KNOWN_VISUAL_KINDS } from '../deckVisuals.ts';
import { resolveFigure } from '@workspace/figure';

const LINE = { kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };
const text = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]);
const sheet = () => ({
  title: 't', instructions: '',
  sections: [{ title: 's', type: 'short_answer', questions: [{ text: 'ابدأ من 5 واقفز 3 قفزات', points: 1, visual: LINE }] }],
  answerKey: [{ num: 1, answer: '8' }],
}) as never;
const quiz = () => ({
  title: 'q', duration: 5, totalPoints: 1,
  questions: [{ id: 'a', type: 'short_answer', text: 'ابدأ من 5 واقفز 3 قفزات', correctAnswer: '8', points: 1, explanation: '', visual: LINE }],
}) as never;
const meta = { subject: 'الرياضيات', grade: 'الصف الأول' };

describe('printed worksheet', () => {
  it('the student copy draws the question view, the key draws the answer view', () => {
    const student = buildWorksheetHTML(sheet(), 't', meta, true, [], false);
    const teacher = buildWorksheetHTML(sheet(), 't', meta, true, [], true);
    assert.ok(student.includes('<svg') && !text(student).includes('٨'));
    const svgs = teacher.match(/<svg[\s\S]*?<\/svg>/g) ?? [];
    assert.equal(svgs.length, 2, 'one in the question, one in the key');
    assert.ok(!text(svgs[0]!).includes('٨'));
    assert.ok(text(svgs[1]!).includes('٨'));
  });
  it('a figure that no longer passes the gate prints nothing and leaves the question', () => {
    const bad = sheet();
    (bad as { sections: { questions: { visual: unknown }[] }[] }).sections[0]!.questions[0]!.visual = { ...LINE, to: 400 };
    const html = buildWorksheetHTML(bad, 't', meta, true, [], true);
    assert.ok(!html.includes('<svg') && html.includes('ابدأ من 5'));
  });
});

describe('printed quiz', () => {
  it('draws the question view in the paper and the answer view in the key', () => {
    const teacher = buildQuizHTML(quiz(), 'q', meta, true, [], true);
    const svgs = teacher.match(/<svg[\s\S]*?<\/svg>/g) ?? [];
    assert.equal(svgs.length, 2);
    assert.ok(!text(svgs[0]!).includes('٨') && text(svgs[1]!).includes('٨'));
    assert.equal((buildQuizHTML(quiz(), 'q', meta, true, [], false).match(/<svg/g) ?? []).length, 1);
  });
});

describe('slide visual block', () => {
  it('figure is a known, renderable kind and draws per view', () => {
    assert.ok((KNOWN_VISUAL_KINDS as readonly string[]).includes('figure'));
    const block = { kind: 'figure' as const, figure: resolveFigure(LINE, { early: 'question' })! };
    assert.ok(isRenderableVisual(block));
    assert.ok(!text(visualToSvg(block, 640, 320, { mode: 'question', lang: 'ar' })).includes('٨'));
    assert.ok(text(visualToSvg(block, 640, 320, { mode: 'answer', lang: 'ar' })).includes('٨'));
  });
  it('an unknown kind is still skipped, not thrown on', () => {
    assert.equal(isRenderableVisual({ kind: 'hologram' } as never), false);
  });
});
```

- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test`. Expected: FAIL.

- [ ] **Step 3: `deckVisuals.ts`.** Add to the `VisualBlock` union (after the `chart` member):

```ts
  | {
      kind: 'figure';
      /** A built-in drawing; drawn in the question or the answer view by the renderer. */
      figure: import('@workspace/figure').Figure;
      caption?: string;
    };
```

change `KNOWN_VISUAL_KINDS` to `['plot', 'chart', 'figure'] as const`. In `visualToSvg` change the signature to `(block: VisualBlock, width = 640, height = 340, opts: { mode?: FigureMode; lang?: 'ar' | 'en' } = {})` and add as the first statement after the `isRenderableVisual` guard:

```ts
  if (block.kind === 'figure') {
    return figureSvg(block.figure, { mode: opts.mode ?? 'question', lang: opts.lang ?? 'ar', width, height });
  }
```

(import `figureSvg` and `type FigureMode` from `@workspace/figure` at the top, beside the existing `compileExpression` import). Every other `block.kind` switch in the file (`grep -n "block.kind\|visual.kind" services/deckVisuals.ts`) must treat `'figure'` as "not a plot, not a chart": typecheck will flag each; return `null`/`''` for them.

- [ ] **Step 4: `exportHtml.ts`.** Add near `questionFigureHTML` (the book-figure helper, `grep -n "function questionFigureHTML" services/exportHtml.ts`):

```ts
/**
 * A built-in drawing (number line, ten frame, …) as inline SVG, vector-sharp in
 * print. Re-gated here: the export reads the stored question. '' when it no
 * longer passes, so the question prints alone.
 */
export function questionVisualHTML(visual: unknown, mode: FigureMode, isAr: boolean): string {
  const figure = questionFigureOf(visual);
  return figure ? `<div class="q-vis">${figureSvg(figure, { mode, lang: isAr ? 'ar' : 'en', width: 360 })}</div>` : '';
}
```

with imports `import { figureSvg, type FigureMode } from '@workspace/figure';` and `import { questionFigureOf } from './questionFigure.ts';`; CSS beside `.q-fig`: `.q-vis { margin: 6px 0 4px; text-align: center; break-inside: avoid; } .q-vis svg { max-width: 75%; height: auto; }`.

Worksheet: in the question card, after `${questionFigureHTML(q.figure)}` add `${questionVisualHTML(q.visual, 'question', isAr)}`. In the key rows (`akRows`, the three template branches that print `escLines(item.answer)`), build `const vis = questionVisualHTML(flat[item.num - 1]?.visual, 'answer', isAr);` next to `const extra = …` and append `${vis}` inside each branch's `answer-body` (for the last branch, which has no `answer-body`, wrap: `<div class="answer-row"><span class="answer-num">…</span><div class="answer-body"><span>…</span>${vis}</div></div>` only when `vis` is non-empty).

Quiz: in the card add `${questionVisualHTML(q.visual, 'question', isAr)}` after the `q-head` div; in `akRows` append `${questionVisualHTML(q.visual, 'answer', isAr)}` inside the row (wrap as above).

- [ ] **Step 5: Slides (`deckSlidesHtml.ts`).** Replace the body of `slidePlot` so a figure is drawn in the right view:

```ts
  const slidePlot = (slide: ActivitySlide, answerShown = false) => {
    if (slide.visualOnReveal && !answerShown) return '';
    const visual = visualForSlide(slide);
    // A question or challenge slide shows the question view until its answer is
    // on the page; every other slide teaches, so it shows the whole figure.
    const asks = slide.type === 'question' || slide.type === 'challenge';
    const svg = visual ? visualToSvg(visual, 640, 320, { mode: asks && !answerShown ? 'question' : 'answer', lang: isRTL ? 'ar' : 'en' }) : '';
    return svg ? `<div class="deck-plot">${svg}</div>` : '';
  };
```

(use the file's existing direction variable; `grep -n "isRTL\|isAr" services/deckSlidesHtml.ts | head -3` and use that name.) The second `visualToSvg(visual, 640, 320)` call (~line 310, the graph slide) is for `plot` blocks only and stays.

- [ ] **Step 6: PowerPoint (`exportPptx.ts`).** The deck's own images use `s.addImage({ data: dataUrl, … })`. Add a helper next to `addSideImage`:

```ts
/** A built-in drawing as an SVG image. Question view until the slide's answer is shown. */
function addFigure(s: PptxSlide, block: Extract<VisualBlock, { kind: 'figure' }>, mode: FigureMode, box: { x: number; y: number; w: number; h: number }): void {
  const svg = figureSvg(block.figure, { mode, lang: 'ar', width: 640, height: Math.round((640 * box.h) / box.w) });
  s.addImage({ data: `image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`, ...box, altText: figureAltText(block.figure, 'ar', mode) });
}
```

(`Buffer` is available where `exportPptx.ts` runs on web through its existing `fetchAsDataUrl`; if the file avoids `Buffer`, use `btoa(unescape(encodeURIComponent(svg)))` — check with `grep -n "btoa\|Buffer" services/exportPptx.ts` and match.) In the branches that call `addPlotChart(s, slidePlot, …)` (question at ~line 824 and challenge at ~885) add, before them: `if (slideVisual?.kind === 'figure') { addFigure(s, slideVisual, 'question', { x: 2.4, y: 1.85, w: 5.2, h: 1.7 }); }` and, where the answer is printed on the same slide, the answer-view figure replaces it: use `'answer'` at the position where `slide.answer` is added (`answerTop`). For a non-check slide (content/example) draw `addFigure(s, slideVisual, 'answer', { x: 5.2, y: 1.4, w: 4.2, h: 2.8 })` and narrow the text box to `w: 4.4`. Extend the `slidePlot`/`isCheck` conditions so a `figure` block is not treated as a plot (typecheck will point at them).

- [ ] **Step 7: Word / plain text (`exportText.ts`).** Find where a worksheet question and a quiz question are turned into lines (`grep -n "q.text\|figure" services/exportText.ts`). After a question's text line push `isAr ? 'الشكل: ' : 'Figure: '` + `figureAltText(figure, lang, 'question')` when `questionFigureOf(q.visual)` is non-null; in the answer-key lines push the answer view's description. Add a test line to `earlyFigureExports.test.ts` that the exported text contains «الشكل:» and the question description, and does not contain the landing number's description in the question part.

- [ ] **Step 8: Run** `cd artifacts/mobile && pnpm test && pnpm run typecheck`. Expected: PASS. Then build the web bundle once (`pnpm run build:web` with the env from `CLAUDE.md`) to prove the presenter/export code compiles under Metro.

- [ ] **Step 9: Commit**

```bash
git add artifacts/mobile/services/deckVisuals.ts artifacts/mobile/services/exportHtml.ts artifacts/mobile/services/deckSlidesHtml.ts artifacts/mobile/services/exportPptx.ts artifacts/mobile/services/exportText.ts artifacts/mobile/services/__tests__/earlyFigureExports.test.ts
git diff --cached --stat
git commit -m "mobile: print, project and export the early figures in the right view"
```

---

## Phase 3 — The server gate

### Task 8: Gate model-emitted figures before they are stored

**Files:**
- Create: `artifacts/api-server/src/lib/earlyVisuals.ts`
- Modify: `artifacts/api-server/src/lib/firstGrade.ts` (add `usesEarlyFigures`)
- Modify: `artifacts/api-server/src/lib/generationShape.ts:615` (`sanitizeWorksheetExtras` takes the flag)
- Modify: `artifacts/api-server/src/lib/promptSlidesPrompt.ts:~131` (`sanitizeDeckStructure` takes the flag)
- Modify: `artifacts/api-server/src/routes/generate.ts:290` and the prompt-slides call site
- Test: `artifacts/api-server/src/lib/__tests__/earlyVisuals.test.ts`

**Interfaces:**
- Consumes: `resolveFigure(raw, { early })` (Task 2); `hasEarlyMathWording(b)` (PR #1616).
- Produces:
  `EARLY_FIGURE_KINDS: ReadonlySet<string>` = worksheet, homework, quiz, prompt-slides, lesson-teaching
  `usesEarlyFigures(kind: string, b: GradeFields): boolean` (firstGrade.ts)
  `gateQuestionVisuals(kind: "worksheet" | "homework" | "quiz", parsed: unknown, early: boolean): { removed: number }` (mutates `parsed`)
  `pointsAtFigure(text: string): boolean`
  `sanitizeWorksheetExtras(kind, parsed, opts?: { earlyFigures?: boolean })`
  `sanitizeDeckStructure(activity, opts?: { earlyFigures?: boolean })`

- [ ] **Step 1: Write the failing tests** — `earlyVisuals.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { gateQuestionVisuals, pointsAtFigure } from "../earlyVisuals.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";
import { sanitizeDeckStructure } from "../promptSlidesPrompt.ts";

const LINE = { kind: "number-line", from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };
const BAD = { ...LINE, to: 400 };

const quiz = (qs: unknown[]) => ({ title: "q", duration: 5, totalPoints: qs.length, questions: qs });
const q = (text: string, visual?: unknown) => ({ type: "short_answer", text, correctAnswer: "8", points: 1, explanation: "e", ...(visual !== undefined ? { visual } : {}) });

describe("pointsAtFigure", () => {
  it("catches a question that leans on a picture it does not carry", () => {
    for (const t of ["انظر إلى الشكل الآتي", "في الرسم الظاهر أمامك", "على خط الأعداد الآتي", "Look at the figure below", "In the diagram shown"]) assert.equal(pointsAtFigure(t), true, t);
  });
  it("leaves a self-contained question alone", () => {
    for (const t of ["ابدأ من 5 على خط الأعداد واقفز 3 قفزات", "Start at 5 and jump 3 times"]) assert.equal(pointsAtFigure(t), false, t);
  });
});

describe("gateQuestionVisuals: quiz", () => {
  it("keeps a good figure, normalised", () => {
    const parsed = quiz([q("ابدأ من 5 واقفز 3", LINE)]);
    gateQuestionVisuals("quiz", parsed, true);
    assert.equal((parsed.questions[0] as { visual: { kind: string } }).visual.kind, "number-line");
  });
  it("drops a bad figure and keeps the question", () => {
    const parsed = quiz([q("ابدأ من 5 واقفز 3", BAD)]);
    const { removed } = gateQuestionVisuals("quiz", parsed, true);
    assert.equal(removed, 0);
    assert.equal("visual" in parsed.questions[0]!, false);
  });
  it("removes a question that points at the figure it lost", () => {
    const parsed = quiz([q("انظر إلى الشكل الآتي", BAD), q("سؤال آخر")]);
    const { removed } = gateQuestionVisuals("quiz", parsed, true);
    assert.equal(removed, 1);
    assert.equal(parsed.questions.length, 1);
  });
  it("strips every visual when the request is not an early-maths one", () => {
    const parsed = quiz([q("ابدأ", LINE)]);
    gateQuestionVisuals("quiz", parsed, false);
    assert.equal("visual" in parsed.questions[0]!, false);
  });
});

describe("gateQuestionVisuals: worksheet keeps the answer key in step", () => {
  it("removing a question removes and renumbers its key row", () => {
    const parsed = {
      sections: [{ title: "s", questions: [{ text: "أ", points: 1 }, { text: "انظر إلى الشكل الآتي", points: 1, visual: BAD }, { text: "ج", points: 1 }] }],
      answerKey: [{ num: 1, answer: "a" }, { num: 2, answer: "b" }, { num: 3, answer: "c" }],
    };
    const { removed } = gateQuestionVisuals("worksheet", parsed, true);
    assert.equal(removed, 1);
    assert.deepEqual(parsed.answerKey, [{ num: 1, answer: "a" }, { num: 2, answer: "c" }]);
    assert.equal(parsed.sections[0]!.questions.length, 2);
  });
});

describe("sanitizeWorksheetExtras", () => {
  it("runs the gate with the flag it is given, and not at all for another kind", () => {
    const parsed = quiz([q("ابدأ", LINE)]);
    const out = sanitizeWorksheetExtras("quiz", parsed, { earlyFigures: true }) as typeof parsed;
    assert.ok("visual" in out.questions[0]!);
    const off = sanitizeWorksheetExtras("quiz", quiz([q("ابدأ", LINE)]), {}) as typeof parsed;
    assert.equal("visual" in off.questions[0]!, false);
  });
});

describe("sanitizeDeckStructure: figures", () => {
  const deck = (slide: Record<string, unknown>) => ({ slides: [{ title: "t", content: "c", type: "content", ...slide }] });
  it("keeps a gated figure when early, and drops it when not", () => {
    const kept = sanitizeDeckStructure(deck({ visual: LINE }), { earlyFigures: true }) as { slides: { visual?: { kind: string } }[] };
    assert.equal(kept.slides[0]!.visual?.kind, "number-line");
    const dropped = sanitizeDeckStructure(deck({ visual: LINE }), {}) as { slides: { visual?: unknown }[] };
    assert.equal(dropped.slides[0]!.visual, undefined);
  });
  it("a question slide's triangle must hide a corner", () => {
    const tri = { kind: "fact-triangle", top: 9, left: 4, right: 5, op: "add" };
    const asks = sanitizeDeckStructure(deck({ type: "question", visual: tri }), { earlyFigures: true }) as { slides: { visual?: unknown }[] };
    assert.equal(asks.slides[0]!.visual, undefined);
    const teaches = sanitizeDeckStructure(deck({ type: "content", visual: tri }), { earlyFigures: true }) as { slides: { visual?: unknown }[] };
    assert.ok(teaches.slides[0]!.visual);
  });
  it("still keeps a chart exactly as before", () => {
    const chart = { kind: "chart", chartType: "bar", categories: ["أ", "ب"], values: [1, 2] };
    const out = sanitizeDeckStructure(deck({ visual: chart }), {}) as { slides: { visual?: { kind: string } }[] };
    assert.equal(out.slides[0]!.visual?.kind, "chart");
  });
});
```

- [ ] **Step 2: Run** `cd artifacts/api-server && pnpm build && pnpm test`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement `earlyVisuals.ts`:**

```ts
/**
 * The server's half of the built-in drawings: a figure the model wrote on a
 * question or a slide is kept only if the shared gate accepts it, and only on a
 * request whose prompt asked for figures (Grade 1–3 maths). Everything else is
 * stripped, so a pooled artifact never carries a drawing nobody checked.
 *
 * A figure that fails is dropped alone and the question stays — unless the
 * question's own words lean on it («الشكل الآتي»), in which case the question
 * is removed and the route's existing top-up call asks for a replacement.
 */
import { resolveFigure } from "@workspace/figure";

const POINTS_AR = /(الشكل|الرسم|الصورة|خط الأعداد|لوحة الأعداد|إطار العشرة|مثلث الحقائق|مثلث العلاقات)\s*(الآتي|الآتية|التالي|التالية|الظاهر|الظاهرة|أدناه|المرسوم|المجاور|أمامك)/u;
const POINTS_EN = /\b(the\s+(following|shown|given)\s+(figure|picture|diagram|number line|chart|ten frame|triangle)|in\s+the\s+(figure|picture|diagram)|(figure|picture|diagram)\s+(below|above|shown))\b/i;

export function pointsAtFigure(text: string): boolean {
  return POINTS_AR.test(text) || POINTS_EN.test(text);
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);

/** Gate one question's `visual`. Returns true when the question must go. */
function gateOne(q: Rec, early: boolean): boolean {
  if (!("visual" in q)) return false;
  const raw = q.visual;
  delete q.visual;
  if (!early) return false;
  const figure = resolveFigure(raw, { early: "question" });
  if (figure) {
    q.visual = figure;
    return false;
  }
  return pointsAtFigure(String(q.text ?? ""));
}

export function gateQuestionVisuals(kind: "worksheet" | "homework" | "quiz", parsed: unknown, early: boolean): { removed: number } {
  if (!isRec(parsed)) return { removed: 0 };
  let removed = 0;
  if (kind === "quiz") {
    if (!Array.isArray(parsed.questions)) return { removed: 0 };
    const kept = parsed.questions.filter(q => {
      if (!isRec(q)) return true;
      const drop = gateOne(q, early);
      if (drop) removed += 1;
      return !drop;
    });
    parsed.questions = kept;
    return { removed };
  }
  // A worksheet's key is by flat position across sections, so a removed question
  // takes its key row with it and everything after is renumbered.
  if (!Array.isArray(parsed.sections)) return { removed: 0 };
  const gone = new Set<number>();
  let pos = 0;
  for (const sec of parsed.sections) {
    if (!isRec(sec) || !Array.isArray(sec.questions)) continue;
    sec.questions = sec.questions.filter(q => {
      pos += 1;
      if (!isRec(q)) return true;
      const drop = gateOne(q, early);
      if (drop) gone.add(pos);
      return !drop;
    });
  }
  removed = gone.size;
  if (removed > 0) {
    parsed.sections = parsed.sections.filter(s => !isRec(s) || !Array.isArray(s.questions) || s.questions.length > 0);
    if (Array.isArray(parsed.answerKey)) {
      parsed.answerKey = parsed.answerKey
        .filter(k => !isRec(k) || !gone.has(Number(k.num)))
        .map((k, i) => (isRec(k) ? { ...k, num: i + 1 } : k));
    }
  }
  return { removed };
}

/** A slide's `visual` that is one of the four early kinds: gated, or undefined. */
export function gateSlideFigure(raw: unknown, slideType: unknown): unknown {
  const role = slideType === "question" || slideType === "challenge" ? "question" : "teaching";
  return resolveFigure(raw, { early: role }) ?? undefined;
}

export const EARLY_FIGURE_KIND_NAMES = ["number-line", "ten-frame", "hundred-chart", "fact-triangle"] as const;
export const isEarlyVisualKind = (raw: unknown): boolean => isRec(raw) && (EARLY_FIGURE_KIND_NAMES as readonly string[]).includes(String(raw.kind));
```

`firstGrade.ts` (after `hasEarlyMathWording`):

```ts
/** The kinds whose prompt may ask the model for a built-in drawing. */
export const EARLY_FIGURE_KINDS: ReadonlySet<string> = new Set(["worksheet", "homework", "quiz", "prompt-slides", "lesson-teaching"]);

/** Grade 1–3 maths, in a kind whose prompt offers the four built-in drawings. */
export function usesEarlyFigures(kind: string, b: GradeFields): boolean {
  return EARLY_FIGURE_KINDS.has(kind) && hasEarlyMathWording(b);
}
```

`generationShape.ts`: import `gateQuestionVisuals` from `./earlyVisuals.ts`; change the signature to `sanitizeWorksheetExtras<T>(kind: GenerationKind, parsed: T, opts: { earlyFigures?: boolean } = {}): T`; right after the `if (parsed === null || …) return parsed;` guard and the `const out = { ...parsed }` line, add `gateQuestionVisuals(kind, out, opts.earlyFigures === true);` — but `out` is a shallow copy and the gate mutates nested arrays, so first deep-copy the parts it touches: `if (kind === "quiz" && Array.isArray(out.questions)) out.questions = out.questions.map(q => (q !== null && typeof q === "object" ? { ...(q as object) } : q));` and for worksheets `out.sections = out.sections.map(s => isObj(s) ? { ...s, questions: Array.isArray(s.questions) ? s.questions.map(q => (q !== null && typeof q === "object" ? { ...(q as object) } : q)) : s.questions } : s)` plus `if (Array.isArray(out.answerKey)) out.answerKey = out.answerKey.map(k => (k !== null && typeof k === "object" ? { ...(k as object) } : k));` (put these copies before the gate call, `isObj` = the same record check the file already uses).

`promptSlidesPrompt.ts`: `sanitizeDeckStructure(activity: unknown, opts: { earlyFigures?: boolean } = {})`. In the `if (slide.visual !== undefined)` block, handle the early kinds first:

```ts
    if (slide.visual !== undefined && isEarlyVisualKind(slide.visual)) {
      const figure = opts.earlyFigures === true && !slide.layout && figures < MAX_FIGURES_KEPT ? gateSlideFigure(slide.visual, slide.type) : undefined;
      if (figure) {
        slide.visual = figure;
        figures += 1;
      } else {
        delete slide.visual;
        delete slide.visualOnReveal;
      }
    } else if (slide.visual !== undefined) {
      …the existing chart branch, unchanged…
    }
```

with `let figures = 0;` beside `let charts = 0;`, `const MAX_FIGURES_KEPT = 4;` beside `MAX_CHARTS_KEPT`, and the imports from `./earlyVisuals.ts`.

`routes/generate.ts`: import `usesEarlyFigures` (from `../lib/firstGrade.ts`); at line 290 change to `return { parsed: sanitizeWorksheetExtras(args.kind, parsed, { earlyFigures: usesEarlyFigures(args.kind, args.body ?? {}) }), usage: completion.usage, durationMs };`; and find the prompt-slides call with `grep -n "sanitizeDeckStructure(" src/routes/generate.ts` and pass `{ earlyFigures: usesEarlyFigures("prompt-slides", body) }` (use the request-body variable in scope there).

- [ ] **Step 4: Run** `cd artifacts/api-server && pnpm build && pnpm test`, then `cd ../.. && pnpm run typecheck`. Expected: PASS — including `mountOrder`, `llmGeneratorPromptPin` and `systemDbFiles` unchanged.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/earlyVisuals.ts artifacts/api-server/src/lib/firstGrade.ts artifacts/api-server/src/lib/generationShape.ts artifacts/api-server/src/lib/promptSlidesPrompt.ts artifacts/api-server/src/routes/generate.ts artifacts/api-server/src/lib/__tests__/earlyVisuals.test.ts
git diff --cached --stat
git commit -m "api: gate model-written figures on questions and slides before they are stored"
```

---

### Task 9: A deck and an explanation that carry a figure

**Files:**
- Modify: `artifacts/mobile/services/lessonSlides.ts` (`conceptExtras` ~line 177, `UsableTeaching`/`usableTeaching`, and the worked-example slide)
- Test: `artifacts/mobile/services/__tests__/lessonSlidesFigure.test.ts`

**Interfaces:**
- Consumes: `resolveFigure(raw, { early: 'teaching' })`, `VisualBlock` `figure` kind (Task 7).
- Produces: a concept's `visual` becomes `out.visual = { kind: 'figure', figure }` (when neither a layout nor a chart is on the slide), so the teacher's explanation deck draws it in the answer view.

- [ ] **Step 1: Test first.** Read how `lessonSlides.test.ts` builds a deck from `teaching` (`grep -ln "buildLessonDeck" services/__tests__`), then write `lessonSlidesFigure.test.ts` that builds a deck from a `teaching` whose first concept has `visual: { kind: 'number-line', … }` and asserts (a) the matching slide's `visual?.kind === 'figure'`; (b) a concept with `visual` that fails the gate (`to: 400`) has no visual and keeps its points; (c) a graph `visual` (`function-graph`) on a concept now also becomes a `figure` block (the accepted side effect in the spec); (d) a slide that already has a chart keeps the chart.

- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test`. Expected: FAIL on (a)/(c).

- [ ] **Step 3: Implement.** In `conceptExtras`, after the chart branch:

```ts
  if (!out.layout && !out.visual) {
    const figure = resolveFigure(c.visual, { early: 'teaching' });
    if (figure) out.visual = { kind: 'figure', figure };
  }
```

(import `resolveFigure` from `@workspace/figure`; the `photo` line below it already checks `!out.visual`, so a figure suppresses a photo query.) For the worked-example slide, find where `workedExample` becomes a slide (`grep -n "workedExample" services/lessonSlides.ts`) and attach `visual: { kind: 'figure', figure }` the same way from `teaching.workedExample.visual` (extend `UsableTeaching.workedExample` with `visual?: Figure` and have `usableTeaching` run the same gate).

- [ ] **Step 4: Run** `cd artifacts/mobile && pnpm test && pnpm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/lessonSlides.ts artifacts/mobile/services/__tests__/lessonSlidesFigure.test.ts
git diff --cached --stat
git commit -m "mobile: an explanation deck draws a concept's and a worked example's figure"
```

---

## Phase 4 — The offline bank

### Task 10: Plain-data builders and the plumbing

**Files:**
- Create: `lib/math-practice/src/earlyVisuals.ts`
- Modify: `lib/math-practice/src/topicKit.ts:13` (`Draft`), `lib/math-practice/src/index.ts` (`ConcreteItem` ~line 112, `PracticeWQ` ~line 67, the topic path ~line 896), `lib/math-practice/src/topics.ts:2762` (`makeTopicItem`)
- Test: `artifacts/mobile/services/__tests__/earlyBankPlumbing.test.ts` (mobile has both `@workspace/math-practice` and `@workspace/figure`; `lib/math-practice` has no dependency on `lib/figure` and must not gain one — a new dependency would change `pnpm-lock.yaml` and redeploy the API)

**Interfaces:**
- Produces (all in `earlyVisuals.ts`, all returning plain objects):
  `type RawVisual = { kind: string; [k: string]: unknown }`
  `lineVisual(start: number, by: number, step?: number): RawVisual` — window `0..10` when both ends are ≤ 10, else `0..20`; `jumps: [{ from: start, by }]`
  `plainLineVisual(from: number, to: number, mark: number): RawVisual` — step 1, a start dot, no jumps
  `frameVisual(filled: number): RawVisual` — one frame, `added: 0`
  `chartMoveVisual(n: number, by: 1 | -1 | 10 | -10): RawVisual` — arrow from `n`, window = the rows holding `n` and `n + by`
  `triangleVisual(top: number, left: number, right: number, hidden: 'top' | 'left' | 'right', op?: 'add' | 'mul'): RawVisual`
  `Draft.visual?: RawVisual`; `ConcreteItem.visual?: RawVisual`; `PracticeWQ.visual?: RawVisual`.

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure } from '@workspace/figure';
import { lineVisual, plainLineVisual, frameVisual, chartMoveVisual, triangleVisual } from '../../../../lib/math-practice/src/earlyVisuals.ts';

const ok = (raw: unknown) => resolveFigure(raw, { early: 'question' });

describe('bank figure builders all pass the gate', () => {
  it('number line: window 0..10 or 0..20, forwards and backwards', () => {
    assert.deepEqual(lineVisual(2, 3), { kind: 'number-line', from: 0, to: 10, step: 1, start: 2, jumps: [{ from: 2, by: 3 }] });
    assert.equal((lineVisual(12, 5) as { to: number }).to, 20);
    for (const [s, b] of [[2, 3], [7, 3], [12, 8], [19, -8], [6, -3], [10, -5]] as const) assert.ok(ok(lineVisual(s, b)), `${s}${b}`);
  });
  it('plain line marks a point with no jump', () => {
    const f = ok(plainLineVisual(30, 40, 34))!;
    assert.equal(f.kind, 'number-line');
    assert.equal('jumps' in f, false);
  });
  it('ten frame, chart move and triangle', () => {
    for (let n = 0; n <= 10; n++) assert.ok(ok(frameVisual(n)), String(n));
    for (const [n, by] of [[23, 10], [88, -10], [41, 1], [57, -1], [95, 1], [11, -1]] as const) assert.ok(ok(chartMoveVisual(n, by)), `${n}${by}`);
    assert.ok(ok(triangleVisual(9, 4, 5, 'top')));
    assert.ok(ok(triangleVisual(12, 3, 4, 'left', 'mul')));
  });
});
```

(Adjust the relative import to the repo's alias if the mobile test runner resolves `@workspace/math-practice/…` subpaths; if not, import the builders through a re-export added to `lib/math-practice/src/index.ts`: `export * from './earlyVisuals.ts';`, and import from `@workspace/math-practice`.)

- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test`. Expected: FAIL.

- [ ] **Step 3: Implement.** `lib/math-practice/src/earlyVisuals.ts`:

```ts
/**
 * Plain-data figures for the offline bank. No dependency on lib/figure on
 * purpose: these are the same JSON a model would write, and the app gates them
 * with `resolveFigure` before anything is drawn.
 */
export type RawVisual = { kind: string; [k: string]: unknown };

/** A line a child can read: 0–10 when everything fits, else 0–20. */
const windowFor = (...vals: number[]) => (Math.max(...vals) <= 10 ? 10 : 20);

export const lineVisual = (start: number, by: number, step = 1): RawVisual => ({
  kind: 'number-line', from: 0, to: windowFor(start, start + by), step, start, jumps: [{ from: start, by }],
});

export const plainLineVisual = (from: number, to: number, mark: number): RawVisual => ({
  kind: 'number-line', from, to, step: 1, start: mark,
});

export const frameVisual = (filled: number): RawVisual => ({ kind: 'ten-frame', frames: [{ filled, added: 0 }] });

export const chartMoveVisual = (n: number, by: 1 | -1 | 10 | -10): RawVisual => {
  const rowOf = (v: number) => Math.floor((v - 1) / 10);
  const a = Math.min(rowOf(n), rowOf(n + by));
  const b = Math.max(rowOf(n), rowOf(n + by));
  return { kind: 'hundred-chart', startRow: a, rows: b - a + 1, hidden: [], shaded: [], arrows: [{ from: n, by }] };
};

export const triangleVisual = (top: number, left: number, right: number, hidden: 'top' | 'left' | 'right', op: 'add' | 'mul' = 'add'): RawVisual => ({
  kind: 'fact-triangle', top, left, right, op, hidden,
});
```

Plumbing: in `topicKit.ts` add `visual?: Record<string, unknown>` to `Draft` (with a one-line comment: a built-in drawing, plain data, gated by the app). In `index.ts` add `visual?: Record<string, unknown>;` to `ConcreteItem` and to `PracticeWQ`. In `topics.ts` `makeTopicItem` return object add `...(d!.visual ? { visual: d!.visual } : {}),`. In `index.ts` at the topic path (`return { ...formatItem(item, lang, type), points };` after `makeTopicItem`) change it to:

```ts
  // A drawing belongs to a question that is still about its own numbers: a true/false
  // rewrite of the stem states the answer, so it takes no picture.
  return { ...formatItem(item, lang, type), points, ...(item.visual && type !== 'true_false' ? { visual: item.visual } : {}) };
```

Export the builders: `export * from './earlyVisuals.ts';` in `index.ts` (re-export, no cycle: `earlyVisuals.ts` imports nothing).

- [ ] **Step 4: Run** `cd lib/math-practice && pnpm run typecheck && pnpm test`, then `cd ../../artifacts/mobile && pnpm test`. Expected: PASS, including `devLoadOrder.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add lib/math-practice/src/earlyVisuals.ts lib/math-practice/src/topicKit.ts lib/math-practice/src/topics.ts lib/math-practice/src/index.ts artifacts/mobile/services/__tests__/earlyBankPlumbing.test.ts
git diff --cached --stat
git commit -m "math-practice: a bank item can carry a built-in drawing"
```

---

### Task 11: Five families draw, and the offline paper carries it

**Files:**
- Modify: `lib/math-practice/src/early.ts` (`numberLineAdd` ~331, `makeTen` ~367, `numberChart` ~233, `relatedFacts` ~394, `nearestTen` ~308)
- Modify: `artifacts/mobile/services/ai/generators.ts` (where a bank question becomes a `WorksheetQuestion` / `QuizQuestion`; `grep -n "fromBank" services/ai/generators.ts` → the sites at ~249, ~1782, ~1887) and `lessonTeaching` mock (`grep -n "workedExample" services/ai/generators.ts`)
- Test: `artifacts/mobile/services/__tests__/earlyBankFamilies.test.ts`

**Interfaces:**
- Consumes: Task 10's builders; `resolveFigure`, `figureSvg` (to prove no leak).
- Produces: the five families return a `visual` in the variants listed below; the offline worksheet and quiz copy `visual` onto the question; the answer text still comes from `answer`, unchanged.

- [ ] **Step 1: Write the failing test.** A table-driven test over many seeds. It must call the Topic's `make` directly with a seeded `rng` (see how `lib/math-practice/src/__tests__/early.test.ts` seeds — copy its `rng` helper) rather than going through random sampling:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EARLY_TOPICS } from '../../../../lib/math-practice/src/early.ts';
import { resolveFigure, figureSvg, figureAltText } from '@workspace/figure';

// copy the seeded rng used by lib/math-practice/src/__tests__/early.test.ts
function mulberry(seed: number) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const text = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]);
const FAMILIES: Record<string, { grade: number; kinds: string[] }> = {
  line_add: { grade: 1, kinds: ['number-line'] },
  line_sub: { grade: 1, kinds: ['number-line'] },
  make_ten: { grade: 1, kinds: ['ten-frame'] },
  number_chart: { grade: 1, kinds: ['hundred-chart'] },
  related_g1: { grade: 1, kinds: ['fact-triangle'] },
  related_g3: { grade: 3, kinds: ['fact-triangle'] },
  nearest_ten_g1: { grade: 1, kinds: ['number-line'] },
};

describe('the five early families draw, and never print their own answer', () => {
  for (const [id, { grade, kinds }] of Object.entries(FAMILIES)) {
    it(id, () => {
      const topic = EARLY_TOPICS.find(t => t.id === id)!;
      let seen = 0;
      for (let seed = 1; seed <= 300; seed++) {
        for (const diff of ['easy', 'medium', 'hard'] as const) {
          const d = topic.make({ rng: mulberry(seed), diff, grade });
          if (!d.visual) continue;
          seen++;
          const fig = resolveFigure(d.visual, { early: 'question' });
          assert.ok(fig, `${id} seed ${seed}: the gate refused ${JSON.stringify(d.visual)}`);
          assert.ok(kinds.includes(fig!.kind));
          const q = text(figureSvg(fig!, { mode: 'question', lang: 'en' }));
          assert.ok(!q.includes(d.answer) || fig!.kind === 'number-line' && id === 'nearest_ten_g1',
            `${id} seed ${seed}: the question view printed the answer ${d.answer}`);
          assert.ok(!new RegExp(`(^|\\D)${d.answer}(\\D|$)`).test(figureAltText(fig!, 'en', 'question')) || id === 'nearest_ten_g1',
            `${id} seed ${seed}: the alt text names the answer ${d.answer}`);
        }
      }
      assert.ok(seen > 20, `${id} drew only ${seen} times in 900 draws`);
    });
  }
});

describe('a text-only variant stays text-only', () => {
  it('number line: "which number did she start from" carries no figure', () => {
    const topic = EARLY_TOPICS.find(t => t.id === 'line_add')!;
    for (let seed = 1; seed <= 300; seed++) {
      const d = topic.make({ rng: mulberry(seed), diff: 'medium', grade: 1 });
      if (d.ar.startsWith('قفزت')) assert.equal(d.visual, undefined);
    }
  });
});
```

(The `nearest_ten_g1` exception exists because its answer is a *tick of the line the child is looking at* — the line shows the two tens and the dot; the answer is read off the line by design. Keep that exception only for that family.)

- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test`. Expected: FAIL (no visuals yet).

- [ ] **Step 3: Implement the five families in `early.ts`.** Add `import { chartMoveVisual, frameVisual, lineVisual, plainLineVisual, triangleVisual } from './earlyVisuals.ts';` and edit each with the Edit tool (these are multi-byte Arabic lines; no `sed`):

  - `numberLineAdd`: the `k === 1` return (`استعمل خط الأعداد لإيجاد …`) and the final default return (`ابدأ من العدد …`) gain `visual: lineVisual(a, add ? b : -b),`. `k === 2` and `k === 3` stay text-only (the question view blanks the landing, not the start).
  - `makeTen`: change `pick(rng, [0, 1, 2, 3, 4])` to `[0, 1, 2, 3, 4, 5]` and, before `if (k === 3)`, add:

    ```ts
    if (k === 5) {
      const m = int(rng, 1, 9);
      return { eq: `${m}`, answer: String(10 - m), wrongs: ints(10 - m, [m, 10, 10 - m + 1, 10 - m - 1]), ar: `في إطار العشرة 10 خانات، ملأنا ${m} منها بنقاط. كم نقطة تلزم لنملأ الإطار كله؟`, en: `A ten frame has 10 cells and ${m} of them are filled with dots. How many more dots fill the frame?`, visual: frameVisual(m) };
    }
    ```
  - `numberChart`: the `k === 0` (below) return gains `visual: chartMoveVisual(n, 10)`, `k === 1` (above) `visual: chartMoveVisual(n, -10)`, `k === 2` (1 more) `visual: chartMoveVisual(n, 1)`, and the last return (1 less) `visual: chartMoveVisual(n, -1)`.
  - `relatedFacts`: change both `pick(rng, [0, 1, 2, 3])` to `[0, 1, 2, 3, 4]` and add, in each grade branch, before its `if (k === 2)`:

    ```ts
    // grade 1
    if (k === 4) {
      const hide = pick(rng, ['top', 'left'] as const);
      return hide === 'top'
        ? { eq: `${a}, ${b}, ${s}`, answer: String(s), wrongs: ints(s, [a, b, s + 1, s - 1]), ar: `في مثلث الحقائق، العددان في الزاويتين السفليتين ${a} و ${b}. ما العدد في الزاوية العليا؟`, en: `In a fact triangle the two bottom corners hold ${a} and ${b}. What number is in the top corner?`, visual: triangleVisual(s, a, b, 'top') }
        : { eq: `${s}, ${b}`, answer: String(a), wrongs: ints(a, [b, s, a + 1, a - 1]), ar: `في مثلث الحقائق، العدد في الزاوية العليا ${s} وفي إحدى الزاويتين السفليتين ${b}. ما العدد في الزاوية الأخرى؟`, en: `In a fact triangle the top corner holds ${s} and one bottom corner holds ${b}. What number is in the other bottom corner?`, visual: triangleVisual(s, a, b, 'left') };
    }
    // grade 3 (multiplication), same shape with p = a × b
    if (k === 4) {
      const hide = pick(rng, ['top', 'left'] as const);
      return hide === 'top'
        ? { eq: `${a}, ${b}, ${p}`, answer: String(p), wrongs: ints(p, [a + b, a, b, p + a]), ar: `في مثلث الحقائق للضرب، العددان في الزاويتين السفليتين ${a} و ${b}. ما العدد في الزاوية العليا؟`, en: `In a multiplication fact triangle the bottom corners hold ${a} and ${b}. What number is in the top corner?`, visual: triangleVisual(p, a, b, 'top', 'mul') }
        : { eq: `${p}, ${b}`, answer: String(a), wrongs: ints(a, [b, p, a + 1, p - b]), ar: `في مثلث الحقائق للضرب، العدد في الزاوية العليا ${p} وفي إحدى الزاويتين السفليتين ${b}. ما العدد في الزاوية الأخرى؟`, en: `In a multiplication fact triangle the top corner holds ${p} and one bottom corner holds ${b}. What number is in the other bottom corner?`, visual: triangleVisual(p, a, b, 'left', 'mul') };
    }
    ```
  - `nearestTen`: change `pick(rng, [0, 1, 2])` to `[0, 1, 2, 3]` and add before `if (k === 1)`:

    ```ts
    if (k === 3) {
      // a dot on a 0-to-10 line between two tens: which ten is it nearer to?
      let n = int(rng, 11, 49); if (n % 10 === 0 || n % 10 === 5) n += 1;
      const t = Math.floor(n / 10) * 10, near = Math.round(n / 10) * 10;
      return { eq: `${n}`, answer: String(near), wrongs: ints(near, [near === t ? t + 10 : t, t - 10, t + 20]), ar: `العدد ${n} يقع بين ${t} و ${t + 10}. إلى أيّ منهما هو أقرب؟`, en: `${n} lies between ${t} and ${t + 10}. Which one is it nearer to?`, visual: plainLineVisual(t, t + 10, n) };
    }
    ```

  Because the dot sits at `n`, the line shows its position; the answer is still a judgement the child makes (this is why `nearest_ten_g1` is the one family exempt from the "answer not on the line" check in the test).

- [ ] **Step 4: Carry it onto the paper.** In `generators.ts`, at each site that builds a `WorksheetQuestion` or `QuizQuestion` from a bank `WQ` (`grep -n "fromBank: true\|bankMark(" services/ai/generators.ts` — three sites), add `...(q.visual ? { visual: q.visual as Figure } : {})` next to `bankMark(q)` (with `import type { Figure } from '@workspace/figure'`). The line-249 site spreads the whole item already, so it carries `visual` through the widened `PracticeWQ`/`WQ` type. Add a test in `earlyBankFamilies.test.ts` that `generateQuiz`/`generateWorksheet` (offline, via the exported builders used by `quizCount.test.ts` — copy its call) for the lesson «الجمع باستعمال خط الاعداد» at grade 1 returns at least one question with a `visual` that passes `questionFigureOf`, and that a Grade 10 lesson returns none.

- [ ] **Step 5: Offline explanation.** In the mock `lesson-teaching` generator (`grep -n "workedExample" services/ai/generators.ts`), when the lesson's bank family is one of the five and the grade is 1–3, set `workedExample.visual` from the same `visual` the worked example's source item carries (`SolvedItem` has no visual today: add `visual?: Record<string, unknown>` to `SolvedItem` in `lib/math-practice/src/index.ts` and fill it in `takeSolvedFromBank` from the matching `ConcreteItem` — only if the item has one). If the worked example comes from a different path (steps tables in `steps-*.ts` carry no drawings), leave it text-only and say so in the status-log entry.

- [ ] **Step 6: Run** `cd lib/math-practice && pnpm test && cd ../../artifacts/mobile && pnpm test && pnpm run typecheck`. Expected: PASS. If an existing seeded test in `early.test.ts` / `earlyDifficulty.test.ts` changes because a `pick` list grew, update only the expectation whose *draw* moved, and read that diff: the question text for an unchanged variant must be byte-identical for a given seed.

- [ ] **Step 7: Commit**

```bash
git add lib/math-practice/src/early.ts lib/math-practice/src/index.ts artifacts/mobile/services/ai/generators.ts artifacts/mobile/services/__tests__/earlyBankFamilies.test.ts
git diff --cached --stat
git commit -m "math-practice: number line, ten frame, hundred chart, fact triangle and estimation draw offline"
```

---

## Phase 5 — Switch it on

### Task 12: Prompts and cache keys

**Files:**
- Modify: `artifacts/api-server/src/lib/figurePrompt.ts` (add `EARLY_EXAMPLES`, `earlyFigureFormatAr/En`)
- Modify: `artifacts/api-server/src/lib/firstGrade.ts` (the Grade 1–3 maths ★ line; PR #1616's `MATH_WORDING_AR/EN` neighbourhood)
- Modify: `artifacts/api-server/src/lib/prompts.ts` (`worksheetPromptAr/En`, `quizPromptAr/En`, `homework`), `artifacts/api-server/src/lib/promptSlidesPrompt.ts`, `artifacts/api-server/src/lib/lessonTeachingPrompt.ts` (rule 16, lines ~109 and ~179)
- Modify: `artifacts/api-server/src/lib/generationKey.ts`
- Test: `artifacts/api-server/src/lib/__tests__/earlyFigurePrompt.test.ts`

**Interfaces:**
- Consumes: `FIGURE_LIMITS` (Task 2), `usesEarlyFigures` (Task 8), `hasEarlyMathWording` / `EARLY_MATH_WORDING_VERSION` (PR #1616).
- Produces: `EARLY_EXAMPLES: readonly string[]` (JSON strings); `earlyFigureFormatEn(): string`, `earlyFigureFormatAr(): string`; `EARLY_FIGURE_VERSION = "2026-12-06"`; a key field `earlyFigures`.

- [ ] **Step 1: Write the failing tests** — `earlyFigurePrompt.test.ts`. Model it on `firstGradePrompts.test.ts` (read it first for how it builds a request body and computes keys: `grep -n "generationKeys\|worksheetPromptAr" src/lib/__tests__/firstGradePrompts.test.ts | head`):

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import { EARLY_EXAMPLES, earlyFigureFormatAr, earlyFigureFormatEn } from "../figurePrompt.ts";

describe("early figure format", () => {
  it("every example passes the gate as a question figure", () => {
    for (const raw of EARLY_EXAMPLES) assert.ok(resolveFigure(JSON.parse(raw), { early: "question" }), raw);
  });
  it("the prose quotes the gate's own limits, in both languages", () => {
    for (const text of [earlyFigureFormatAr(), earlyFigureFormatEn()]) {
      for (const v of [L.lineMinTicks, L.lineMaxTicks, L.lineMaxJumps, L.chartMaxHidden, L.chartMaxShaded, L.chartMaxArrows, L.triangleMax]) {
        assert.ok(text.includes(String(v)), `${v} missing`);
      }
      for (const kind of ["number-line", "ten-frame", "hundred-chart", "fact-triangle"]) assert.ok(text.includes(kind), kind);
    }
  });
  it("tells the model to give the whole figure and that the app hides the answer", () => {
    assert.match(earlyFigureFormatEn(), /app hides/i);
    assert.match(earlyFigureFormatAr(), /التطبيق/);
  });
});
```

and, in the same file, the prompt-wiring and key tests (use the real builders, with a Grade 1 maths body and the five kinds):

```ts
// For each of worksheet, homework, quiz, prompt-slides, lesson-teaching, with a Grade 1/2/3 maths body:
//   - the prompt (Ar and En) contains the early figure format and the string "visual"
//   - the Grade 1–3 clause for maths no longer says "never refer to the picture" but does say the
//     question must still work without the drawing
// For Arabic, science, English, Grade 4, Grade 10, and for lesson-plan, activity, infographic, exam:
//   - the prompt does NOT contain "number-line"
//   - the ★ line is byte-identical to origin/main's (assert the exact existing sentence is still present)
// Keys: generationKeys(...) strictKey and coarseKey MOVE for the five kinds at Grade 1–3 maths and are
// EQUAL to pinned values captured on this branch BEFORE Step 3 for Arabic G1, English G1, G4 maths,
// G10 maths and for lesson-plan G1 maths (capture them first: run once, paste the 16-hex values).
```

Write those assertions out in full using the helper functions that file already uses; the pinned values are captured by running the test once before Step 3 and pasting what `generationKeys` printed for the unchanged cases (the same method `firstGradePrompts.test.ts` used for `17f8c407ba951bf6` etc.).

- [ ] **Step 2: Run** `cd artifacts/api-server && pnpm build && pnpm test`. Expected: FAIL.

- [ ] **Step 3: Implement.** `figurePrompt.ts`:

```ts
export const EARLY_EXAMPLES = [
  '{"kind":"number-line","from":0,"to":20,"step":1,"start":5,"jumps":[{"from":5,"by":3}]}',
  '{"kind":"ten-frame","frames":[{"filled":6,"added":0}]}',
  '{"kind":"hundred-chart","startRow":2,"rows":2,"hidden":[],"shaded":[],"arrows":[{"from":23,"by":10}]}',
  '{"kind":"fact-triangle","top":9,"left":4,"right":5,"op":"add","hidden":"top"}',
] as const;

export function earlyFigureFormatEn(): string {
  return [
    "A drawing may be one of four kinds. Give the WHOLE figure, including the answer: the app hides the answer from the student, so never hide it yourself. A drawing outside these limits is dropped whole and the question is kept as text, so write every question so that it still works without the drawing.",
    `- "number-line": {"kind","from","to","step" (1, 2, 5 or 10; from and to are whole numbers from 0 to ${L.lineMaxValue} and (to - from) / step + 1 is ${L.lineMinTicks} to ${L.lineMaxTicks} ticks), optional "start" (a tick), optional "jumps":[{"from","by"}] (at most ${L.lineMaxJumps}; each starts where the previous one landed, "by" is not 0 and every jump lands on a tick)}.`,
    `- "ten-frame": {"kind","frames":[{"filled","added"}]} (1 to ${L.frameMaxFrames} frames; filled + added at most 10 in each; "added" is shown only in the answer).`,
    `- "hundred-chart": {"kind","startRow","rows"} (rows are 0-based and hold 10 numbers each, so startRow 0 holds 1–10; startRow + rows at most ${L.chartMaxRows}), optional "hidden":[numbers] (at most ${L.chartMaxHidden}), "shaded":[numbers] (at most ${L.chartMaxShaded}), "arrows":[{"from","by"}] (at most ${L.chartMaxArrows}; "by" is 1, -1, 10 or -10; every number lies inside the rows shown).`,
    `- "fact-triangle": {"kind","top","left","right","op" ("add": top = left + right, or "mul": top = left × right; numbers 0 to ${L.triangleMax}),"hidden" ("top", "left" or "right")}. A question's triangle must name the hidden corner.`,
    "All numbers are plain Latin digits. Examples:",
    ...EARLY_EXAMPLES,
  ].join("\n");
}

export function earlyFigureFormatAr(): string {
  return [
    "يجوز أن يكون الرسم من أربعة أنواع. اكتب الرسم كاملًا بما فيه الإجابة: التطبيق يُخفي الإجابة عن الطالب، فلا تُخفِها أنت. والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا ويبقى السؤال نصًّا، فاكتب كل سؤال بحيث يصحّ حتى دون الرسم.",
    `- "number-line": {"kind","from","to","step" (1 أو 2 أو 5 أو 10؛ from و to عددان صحيحان من 0 إلى ${L.lineMaxValue}، وعدد العلامات (to - from) / step + 1 بين ${L.lineMinTicks} و ${L.lineMaxTicks})، و"start" اختياري (علامة على الخط)، و"jumps":[{"from","by"}] اختياري (حتى ${L.lineMaxJumps}؛ تبدأ كل قفزة من حيث انتهت السابقة، و"by" لا يساوي 0، وتقع كل قفزة على علامة)}.`,
    `- "ten-frame": {"kind","frames":[{"filled","added"}]} (من 1 إلى ${L.frameMaxFrames} إطارًا؛ filled + added لا يزيد على 10 في الإطار؛ لا يظهر "added" إلا في الإجابة).`,
    `- "hundred-chart": {"kind","startRow","rows"} (الصفوف تبدأ من 0 وفي كل صف 10 أعداد، فالصف 0 فيه 1–10؛ وstartRow + rows لا يزيد على ${L.chartMaxRows})، و"hidden":[أعداد] اختياري (حتى ${L.chartMaxHidden})، و"shaded":[أعداد] (حتى ${L.chartMaxShaded})، و"arrows":[{"from","by"}] (حتى ${L.chartMaxArrows}؛ "by" يساوي 1 أو -1 أو 10 أو -10؛ وكل عدد داخل الصفوف المعروضة).`,
    `- "fact-triangle": {"kind","top","left","right","op" ("add": top = left + right، أو "mul": top = left × right؛ الأعداد من 0 إلى ${L.triangleMax}),"hidden" ("top" أو "left" أو "right")}. ومثلث السؤال يجب أن يحدّد الزاوية المخفية.`,
    "الأعداد كلها بالأرقام اللاتينية. أمثلة:",
    ...EARLY_EXAMPLES,
  ].join("\n");
}
```

The ★ rule (`firstGrade.ts`): in `firstGradeClauseAr/En`, the maths-only block added by PR #1616 (`const wording = subject === "mathematics" ? … : ""`) is where the replacement lives. Add a constant `MATH_FIGURE_AR` / `MATH_FIGURE_EN` next to `MATH_WORDING_AR/EN`:

```ts
const MATH_FIGURE_AR = `- الرسم: إن كان في السؤال خط أعداد أو إطار عشرة أو لوحة أعداد أو مثلث حقائق فضعه في الحقل "visual" ولا ترسمه بالنجوم؛ واكتب السؤال بحيث يصحّ دون الرسم («على خط الأعداد، ابدأ من 5 واقفز 3 قفزات»). وما سوى ذلك يُرسم برموز (★ ★ ★) أو يُوصف بالكلمات.`;
const MATH_FIGURE_EN = `- Drawings: if a question uses a number line, a ten frame, a number chart or a fact triangle, put it in the "visual" field instead of drawing it with stars, and write the question so it still works without the drawing («on the number line, start at 5 and jump 3 times»). Anything else is drawn with symbols (★ ★ ★) or described in words.`;
```

and, **only for the kinds that carry `visual`** (the clause builders take a `use`: `plan | paper | activity | classroom | explain | visual`; `paper` and `explain` and `visual` are the ones the five kinds use — read `firstGradeClauseAr` and apply to those uses), append `\n${MATH_FIGURE_AR}` after `wording` when `subject === "mathematics"`. The existing ★ sentence in `base[use]` stays for every other subject; for maths in those uses, drop the clause "ولا تشر إلى «الصورة» أو «الشكل»" by building the maths base from a variant string (edit the three `paper`/`explain`/`visual` base lines for Grades 1, 2, 3 into a function of `subject`), so the model is not told both things.

Prompts: in `prompts.ts` the worksheet, homework and quiz builders append `\n${usesEarlyFigures(kind, b) ? earlyFigureFormatAr() : ""}` (and En) to the paragraph that describes each question object, and add `"visual"` to the sentence listing a question's optional fields; `promptSlidesPrompt.ts` appends the same under its chart `"visual"` description (only `question`, `challenge` and teaching slides, `visualOnReveal` unused); `lessonTeachingPrompt.ts` rule 16 (lines ~109/~179) appends the early format after `figureFormatAr()/En()` when `usesEarlyFigures("lesson-teaching", b)` and still mentions graphs/vectors for Grade 10. Each addition is a no-op string when the flag is false, which keeps every other prompt byte-identical (`llmGeneratorPromptPin.test.ts` pins the exam prompt).

Keys (`generationKey.ts`): beside `EARLY_MATH_WORDING_VERSION` add `export const EARLY_FIGURE_VERSION = "2026-12-06";` and in `shared`: `earlyFigures: usesEarlyFigures(kind, body) ? EARLY_FIGURE_VERSION : undefined,` (import `usesEarlyFigures`).

- [ ] **Step 4: Run** `cd artifacts/api-server && pnpm build && pnpm test && cd ../.. && pnpm run typecheck`. Expected: PASS. Read the diff of every pinned key: only Grade 1–3 maths in the five kinds may differ from `main`.

- [ ] **Step 5: Verify against the real model, by reading.** With `AI_LIVE_MODE` available and a throwaway key in **your own shell** (never printed, never in a file), generate a Grade 1 «الجمع باستعمال خط الأعداد» quiz, a Grade 1 «مكونات العدد 10» worksheet and a Grade 3 «الحقائق المترابطة» quiz. For each: read every question, check every answer key, and check the figure's question view does not show the answer (render with `figureSvg(…, { mode: 'question' })` and open it). Record what you saw, including failures, in the status-log entry. If no key is available, say so in the entry and in the PR body — do not claim the live path works.

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/lib/figurePrompt.ts artifacts/api-server/src/lib/firstGrade.ts artifacts/api-server/src/lib/prompts.ts artifacts/api-server/src/lib/promptSlidesPrompt.ts artifacts/api-server/src/lib/lessonTeachingPrompt.ts artifacts/api-server/src/lib/generationKey.ts artifacts/api-server/src/lib/__tests__/earlyFigurePrompt.test.ts
git diff --cached --stat
git commit -m "api: offer the four built-in drawings to Grade 1-3 maths prompts and re-key their pools"
```

---

## Phase 6 — Ship

### Task 13: «ما الجديد», the log, the spec, the PR

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (top of `WHATS_NEW`), `artifacts/mobile/services/i18n.ts` (the two keys, both languages)
- Modify: `docs/status-log.md` (new top entry)
- Modify: `docs/superpowers/specs/2026-12-05-early-grade-figures-design.md` (record the five deviations)
- Test: the existing `whatsNew.test.ts`

- [ ] **Step 1:** Add to the top of `WHATS_NEW` (date = the Amman day it merges; use today's date and edit it if the merge is on another day):

```ts
  {
    id: 'early-grade-figures',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewEarlyFiguresTitle',
    bodyKey: 'whatsNewEarlyFiguresBody',
    route: '/ai-tools/quiz',
  },
```

and the strings in `i18n.ts`, next to `whatsNewGalleryWalkTitle` (`grep -n "whatsNewGalleryWalkTitle" services/i18n.ts` and mirror its shape): Arabic title «رسومات جاهزة لدروس الصفوف الأولى»; body «أوراق العمل والاختبارات والشرائح لدروس الرياضيات للصفوف الأول والثاني والثالث صارت تتضمن خط الأعداد وإطار العشرة ولوحة الأعداد ومثلث الحقائق. لا تظهر الإجابة للطالب، وتظهر في مفتاح الإجابات.»; English title "Ready-made drawings for early-grade maths"; body "Grade 1–3 maths worksheets, quizzes and slides now include number lines, ten frames, number charts and fact triangles. The student never sees the answer; the answer key does." (Check the Arabic copy with the `arabic-copy-reviewer` skill; the Latin product name is never written here.)

- [ ] **Step 2:** Run `cd artifacts/mobile && pnpm test` (`whatsNew.test.ts` checks keys, date, role/route).

- [ ] **Step 3:** Write the status-log entry at the **top** of `docs/status-log.md` under a title «Built-in diagrams for Grade 1–3 maths — 2026-12-06»: what was built; the five spec deviations; what was verified (commands and counts run in Tasks 1–12, the screenshots, the real-model reading from Task 12 Step 5 with its failures); what was **not** verified (real Word/PowerPoint/LibreOffice opening, Android devices, the live model if no key); known limits (Word prints a description, not an image; seven bank families still text-only; a question whose text states its own answer cannot be caught by the figure code; a pooled artifact regenerates once per lesson). Update the spec file's sections 1–5 with the deviations in the same commit.

- [ ] **Step 4: Run what CI runs** (CLAUDE.md): `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test`; `cd ../mobile && pnpm test`; `cd ../../lib/figure && pnpm test`; `cd ../math-practice && pnpm test`; `cd ../curriculum && pnpm test && pnpm run verify`; `cd ../../artifacts/math-verifier && python -X utf8 test_equations.py`. Record each count. `git diff origin/main --stat` must show no `Bin N -> M bytes` line for a text file and no change to `pnpm-lock.yaml`.

- [ ] **Step 5: Review.** Invoke the `code-reviewer` agent on the diff (`git diff origin/main`), then the `verification-before-completion` skill. Fix what is real.

- [ ] **Step 6: Commit and open the draft PR.**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/i18n.ts docs/status-log.md docs/superpowers/specs/2026-12-05-early-grade-figures-design.md
git diff --cached --stat
git commit -m "Early-grade figures: what's new, status log, spec deviations"
git push -u origin claude/early-figures
gh api -X POST repos/NizarAbuahmad/Iqraa/pulls -f title='Built-in diagrams for Grade 1-3 maths' -f head=claude/early-figures -f base=main -F draft=true -f body="$(cat <<'EOF'
## What
Number line, ten frame, hundred chart and fact triangle as gated data the model emits and the app draws, for Grade 1–3 maths worksheets, homework, quizzes, slides and lesson explanations. The student's view never shows the answer; the key and the explanation do.

## Notes for the reviewer
- Spec: docs/superpowers/specs/2026-12-05-early-grade-figures-design.md; five deviations are listed in the status-log entry.
- Pooled Grade 1–3 maths artifacts of those five kinds regenerate once (new key field).
- Word prints a description line, not an image (follow-up).
- Not verified here: real Word/PowerPoint/LibreOffice, Android devices (see the status-log entry).
- «ما الجديد» entry added.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01Vikuhb6bq2tKHUGudPAWhj
EOF
)"
```

Then `subscribe_pr_activity` on the new PR and finish.

---

## Self-review (run against the spec)

| Spec section | Task |
|---|---|
| 1. Four kinds as data; one gate; layout returns primitives; digits; refused whole | 1, 2, 3 |
| 2. One figure, two views; alt text per view; gate checks hold in every view | 3, 4 (reveal tests) |
| 3. Worksheet / quiz / slide carriage; editing drops it; print, presenter, PPTX, explanation deck; Word | 5, 6, 7, 9 (Word v1 = description, deviation 3) |
| 4. Which requests; prompt format; ★ rule; dangling-reference removal; key version | 8, 12 |
| 5. Offline bank | 10, 11 (five families; rest listed as a follow-up, deviation 4) |
| 6. Testing, incl. reveal test, key pins, manual checks | every task; Task 6 Step 5, Task 12 Step 5, Task 13 Step 4 |

Type consistency: `FigureMode` / `layoutEarly(figure, box, mode, lang)` / `figureSvg(figure, { mode, lang, width, height })` / `figureAltText(figure, lang, mode)` / `questionFigureOf` / `figureMode({ isKey, revealed })` / `gateQuestionVisuals(kind, parsed, early)` / `usesEarlyFigures(kind, body)` are spelled the same in every task that uses them. `resolveFigure(raw, { early: 'question' | 'teaching' })`: questions and question-type slides use `'question'`; everything that teaches uses `'teaching'`.

Known soft spots an implementer must read before editing: Task 7 Steps 6–7 (the PPTX and plain-text export code were read only in part — follow the `grep` anchors and let the typechecker find every `VisualBlock` switch); Task 11 Step 5 (the offline explanation's worked example may have no drawable source); Task 12 Step 3 (the Grade 1–3 clause is edited from #1616's merged text — read it first).
