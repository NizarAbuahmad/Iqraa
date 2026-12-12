# Question figures — slice 1a (angles in worksheets and quizzes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Grade 7 «العلاقات بين الزوايا» worksheet or quiz carries a drawn angle figure (two crossing lines, a line with a ray, a right angle split in two) whose given measures print in the drawing, whose unknown prints only as a letter, and whose answer key is computed from the same numbers — on screen, in print/PDF, offline and live.

**Architecture:** A new `angles` kind joins the `Figure` union in `lib/figure` with its own gate (`resolveFigure` refuses it whole), a pure layout into generic drawing primitives (`Drawing`), an SVG string for exports and a react-native-svg view for screens. The offline bank's `angle_relations` generator builds `{ figure, stem, answer }` from one parameter set; worksheet and quiz questions gain `visual?: Figure`; an edit to a question's text, options or key drops it; the live prompt describes the kind from `FIGURE_LIMITS`, and the server gates every `visual` before anything is stored or pooled.

**Tech Stack:** TypeScript (`node --test` with `--experimental-strip-types`, explicit `.ts` import extensions), react-native-svg (app + web), Express API, pnpm monorepo.

**Spec:** `docs/superpowers/specs/2026-12-06-question-figures-design.md` (slice 1). This plan covers **slice 1a**; **slice 1b** (the `draw` worksheet format and the enabled «ارسم» chip) is planned separately once 1a is reviewed. The spec's Delivery section already carries the 1a/1b split.

## Global Constraints

Copied from the spec and `CLAUDE.md`; every task includes them.

- **Never repaired.** A figure outside the limits is refused whole (`resolveFigure` returns `null`); the question then shows words alone.
- **Givens and unknowns.** A given (a value the student needs) may be printed in the figure. An unknown is printed **only as a letter or «؟»**; the gate refuses a figure that prints an unknown's value. The label rule (1–3 letters, optionally one digit or a prime) still applies to every label.
- **Latin maths, Arabic display.** Parameters are numbers and Latin letters; Arabic digits and `س` are produced at draw time only. Digits next to operators go through a left-to-right isolate (see `mathText` in Task 2).
- **Code-computed answers are never `verified`.** Bank items from the new generators are `computed`: no `check`, no «تم التحقق» badge, no `verificationSource`.
- **A text, option or answer edit drops the question's `visual`.**
- **A shared artifact makes every generator bug everybody's bug:** every `visual` is gated before storing (`sanitizeWorksheetExtras`), and re-gated on read by students (`studentVisual`).
- **Bounded size.** A figure stays under `FIGURE_LIMITS.maxBytes`.
- **Tests:** `lib/*` and api-server run under `node --test`; the mobile runner is bare `node --test` over `services/__tests__/**/*.test.ts` only, so nothing a mobile test imports may reach `react-native` or `expo-*` at module scope.
- **No `sed -i` / `perl -pi` on source** (UTF-8 Arabic and `${…}`); use the Edit tool. A `git diff --stat` line reading `Bin N -> M bytes` for a text file means corruption.
- **Working copy:** work on branch `claude/busy-shannon-bm62hn`, commit named paths only (`git add <path>`, never `-A`), check `git diff --cached --stat` before each commit. Commit messages end with the session's attribution trailer (see the system reminder in the session).
- **A user-visible change adds a «ما الجديد» entry** (Task 9), and the PR write-up goes at the TOP of `docs/status-log.md`.
- **Product wording:** the Latin name is **Iqrra**; the Arabic brand «إقرأ».
- **Before handing back regenerated questions,** read the new questions and check each answer key yourself (Task 9, Step 5).

## Known limits (state them in the PR body)

- A figure is **drawn to scale**, so an unknown angle can be approximated by measuring with a protractor; that is a property of the drawing, not a leak the gate can close.
- The figure payload holds ray directions in degrees, so a student whose device reads the stored exam JSON can read the unknown. The gate stops the *printed* giveaway; it does not hide the number from someone who inspects the payload. (Exams already carry `body.visual` with the same property for function graphs.)
- The answer key (page 2 of the print) does **not** repeat the figure in 1a; the spec's "key prints the same figure" lands with `draw` in 1b, where it matters.
- `figureAnswerAgrees` is a narrow guard (an answer that is a bare number unrelated to the figure), not a proof the live model's drawing is right.

## File structure

| File | Responsibility |
|---|---|
| `lib/figure/src/limits.ts` (new) | `FIGURE_LIMITS`, moved out of `gate.ts` so kinds can import it without a cycle |
| `lib/figure/src/labels.ts` (new) | `LABEL`, `isLabel`, `isNum`, `isRec`, `Rec` — the label rule, shared by every kind |
| `lib/figure/src/angles.ts` (new) | `resolveAngles`, `parseLinear`, `arcSpan`, `figureAnswerAgrees` |
| `lib/figure/src/drawing.ts` (new) | `Drawing`/`Prim` types, `layoutAngles`, `drawingSvg`, `mathText` |
| `lib/figure/src/types.ts` | `AnglesFigure`, `CoordinateFigure`, widened `Figure` |
| `lib/figure/src/gate.ts` | dispatch to `resolveAngles`; re-export `FIGURE_LIMITS` |
| `lib/figure/src/geometry.ts` | `layoutFigure` narrowed to `CoordinateFigure`; export `distToLines` |
| `lib/figure/src/alt.ts`, `svg.ts` | angles branches |
| `artifacts/mobile/components/ui/DrawingView.tsx` (new) | react-native-svg renderer of a `Drawing` |
| `artifacts/mobile/components/ui/FigureView.tsx`, `QuestionVisual.tsx` | route `angles` to `DrawingView`; `DrawnFigure` gate-then-draw helper |
| `lib/math-practice/src/{index,topicKit,topics,geometry}.ts`, `anglesFigure.ts` (new) | `visual` on bank items; the new `angle_relations` kinds |
| `artifacts/mobile/services/ai/{AIService,generators}.ts` | `visual?` on `WorksheetQuestion`/`QuizQuestion`/`WQ`; carried by `bankMark` |
| `artifacts/mobile/services/{worksheetEdits,quizEdits,exportHtml,exportText,whatsNew,i18n}.ts` | drop-on-edit, print, text, entry |
| `artifacts/mobile/app/ai-tools/{worksheet,quiz}.tsx` | draw the figure on screen |
| `artifacts/api-server/src/lib/{figurePrompt,prompts,generationShape}.ts` | prompt clause, gating |
| `artifacts/api-server/src/modules/assessment/{fromWorksheet,worksheetRequest}.ts` | carry `visual` into an assigned exam's question body |

---

### Task 1: The `angles` figure type and its gate

**Files:**
- Create: `lib/figure/src/limits.ts`, `lib/figure/src/labels.ts`, `lib/figure/src/angles.ts`
- Modify: `lib/figure/src/types.ts`, `lib/figure/src/gate.ts`, `lib/figure/src/index.ts`
- Test: `lib/figure/src/__tests__/angles.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces (all exported from `@workspace/figure`):
  - `type AngleArc = { from: number; to: number; given?: number; expr?: string; unknown?: string; right?: true }`
  - `type AnglesFigure = { kind: 'angles'; vertex?: string; rays: { deg: number; label?: string }[]; arcs: AngleArc[] }`
  - `type CoordinateFigure = FunctionGraph | VectorsFigure`; `type Figure = CoordinateFigure | AnglesFigure`
  - `resolveFigure(raw: unknown): Figure | null` (now accepts `kind: 'angles'`)
  - `parseLinear(src: string): { a: number; b: number } | null`
  - `arcSpan(degs: number[], arc: { from: number; to: number }): number`
  - `figureAnswerAgrees(figure: Figure, answer: string): boolean`

Rules the gate enforces for `angles` (each has a test below):
- 2–4 rays; `deg` an integer 0–359; every pair at least `minRaySep` (15°) apart round the circle; labels unique, and not equal to the vertex label.
- 1–4 arcs, each between two **adjacent** rays counter-clockwise from `from` to `to`, spanning `minRaySep`–180°. (A `right` arc may enclose other rays: it is the square at the vertex, e.g. a right angle split in two.)
- Each arc carries **exactly one** of `given`, `expr`, `unknown`, `right`.
- `given` is an integer 1–179 **equal to the arc's span** (the drawing is to scale, so a printed measure that disagrees with the geometry is refused). `right` needs span 90.
- `expr` is linear in `x` (`3x+5`, `x-10`, `2x`; coefficient 1–9, constant at most 180), and every `expr` arc must solve to the **same positive integer `x`**.
- `unknown` is `isLabel` or `?` (also accepted as «؟»), never a digit, never a ray/vertex label. **It carries no value field, and a payload that tries to put one in (`unknown: "50°"`, `given` beside `unknown`) is refused.**

- [ ] **Step 1: Write the failing tests**

Create `lib/figure/src/__tests__/angles.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FIGURE_LIMITS, arcSpan, figureAnswerAgrees, parseLinear, resolveFigure, type AnglesFigure } from '../index.ts';

/** Two lines crossing: A–C and B–D. Spans: A→B 100, B→C 80 (unknown), C→D 100, D→A 80. */
export const CROSS = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 30, label: 'A' }, { deg: 130, label: 'B' }, { deg: 210, label: 'C' }, { deg: 310, label: 'D' }],
  arcs: [{ from: 0, to: 1, given: 100 }, { from: 1, to: 2, unknown: 'x' }],
} as const;
/** A line A–O–C with ray OB. */
export const STRAIGHT = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
} as const;
/** A right angle split by OB: 35 + 55. */
export const RIGHT = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 35, label: 'B' }, { deg: 90, label: 'C' }],
  arcs: [{ from: 0, to: 2, right: true }, { from: 0, to: 1, given: 35 }, { from: 1, to: 2, unknown: 'x' }],
} as const;
/** (3x+5)° and (x+115)° on a line: x = 15, spans 50 and 130. */
export const EXPR = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, expr: '3x+5' }, { from: 1, to: 2, expr: 'x+115' }],
} as const;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const with_ = (base: object, patch: object) => ({ ...clone(base), ...patch });

describe('angles gate: accepts', () => {
  for (const [name, fig] of Object.entries({ CROSS, STRAIGHT, RIGHT, EXPR })) {
    it(`${name}`, () => {
      const out = resolveFigure(fig) as AnglesFigure | null;
      assert.ok(out, name);
      assert.equal(out.kind, 'angles');
      assert.deepEqual(out.arcs.length, fig.arcs.length);
    });
  }
  it('accepts «؟» and "?" as the unknown, and stores "?"', () => {
    for (const u of ['?', '؟']) {
      const f = clone(STRAIGHT) as unknown as { arcs: { unknown?: string }[] };
      f.arcs[1]!.unknown = u;
      const out = resolveFigure(f) as AnglesFigure;
      assert.equal(out.arcs[1]!.unknown, '?');
    }
  });
  it('drops fields it does not know instead of carrying them', () => {
    const out = resolveFigure({ ...clone(STRAIGHT), note: 'x = 130', rays: STRAIGHT.rays.map(r => ({ ...r, value: 130 })) }) as AnglesFigure;
    assert.ok(!('note' in out));
    assert.ok(out.rays.every(r => !('value' in r)));
  });
});

describe('angles gate: the unknown never prints its value', () => {
  const bad = (label: string, mutate: (f: any) => void) =>
    it(`refuses ${label}`, () => {
      const f = clone(STRAIGHT) as any;
      mutate(f);
      assert.equal(resolveFigure(f), null);
    });
  bad('an unknown named «130»', f => { f.arcs[1].unknown = '130'; });
  bad('an unknown named «130°»', f => { f.arcs[1].unknown = '130°'; });
  bad('an unknown named by a number word', f => { f.arcs[1].unknown = 'ten'; });
  bad('an unknown that also carries a given', f => { f.arcs[1].given = 130; });
  bad('an unknown that also carries an expr', f => { f.arcs[1].expr = 'x+80'; });
  bad('an unknown named like a ray', f => { f.arcs[1].unknown = 'A'; });
  bad('an unknown named like the vertex', f => { f.arcs[1].unknown = 'O'; });
  bad('an arc with no mark at all', f => { delete f.arcs[1].unknown; });
});

describe('angles gate: refuses whole', () => {
  const bad = (label: string, mutate: (f: any) => void, base: object = STRAIGHT) =>
    it(label, () => {
      const f = clone(base) as any;
      mutate(f);
      assert.equal(resolveFigure(f), null);
    });
  bad('a given that disagrees with the drawn angle', f => { f.arcs[0].given = 60; });
  bad('a given of 0 or 180', f => { f.arcs[0].given = 180; });
  bad('a non-integer ray direction', f => { f.rays[1].deg = 50.5; });
  bad('a ray direction of 360', f => { f.rays[1].deg = 360; });
  bad('two rays closer than the minimum', f => { f.rays[1].deg = 10; f.arcs[0].given = 10; });
  bad('one ray', f => { f.rays = [f.rays[0]]; f.arcs = []; });
  bad('five rays', f => {
    f.rays = [0, 40, 80, 120, 160].map((deg, i) => ({ deg, label: 'ABCDE'[i] }));
    f.arcs = [{ from: 0, to: 1, given: 40 }];
  });
  bad('no arcs', f => { f.arcs = []; });
  bad('an arc to itself', f => { f.arcs[0].to = 0; });
  bad('an arc to a ray that does not exist', f => { f.arcs[0].to = 7; });
  bad('a reflex arc', f => { f.arcs[1] = { from: 2, to: 1, unknown: 'x' }; });
  bad('an arc with a ray strictly inside it', f => { f.arcs[1] = { from: 0, to: 2, unknown: 'x' }; });
  bad('the same arc twice', f => { f.arcs[1] = { from: 0, to: 1, unknown: 'x' }; });
  bad('a repeated ray label', f => { f.rays[1].label = 'A'; });
  bad('a ray label equal to the vertex', f => { f.rays[1].label = 'O'; });
  bad('a ray label that is a value', f => { f.rays[1].label = '50'; });
  bad('a right mark on a 50° arc', f => { f.arcs[0] = { from: 0, to: 1, right: true }; });
  bad('an expr that does not solve to a whole x', f => { f.arcs[0] = { from: 0, to: 1, expr: '3x+6' }; }, EXPR);
  bad('two exprs that disagree about x', f => { f.arcs[1] = { from: 1, to: 2, expr: 'x+110' }; }, EXPR);
  bad('an expr that is not linear', f => { f.arcs[0] = { from: 0, to: 1, expr: 'x^2' }; }, EXPR);
  bad('an expr with a coefficient above the limit', f => { f.arcs[0] = { from: 0, to: 1, expr: '10x' }; }, EXPR);
  bad('a label longer than three letters', f => { f.rays[1].label = 'ABCD'; });
});

describe('angles helpers', () => {
  it('arcSpan runs counter-clockwise and wraps', () => {
    assert.equal(arcSpan([350, 20], { from: 0, to: 1 }), 30);
    assert.equal(arcSpan([30, 130, 210, 310], { from: 3, to: 0 }), 80);
  });
  it('parseLinear', () => {
    assert.deepEqual(parseLinear('3x+5'), { a: 3, b: 5 });
    assert.deepEqual(parseLinear('x-10'), { a: 1, b: -10 });
    assert.deepEqual(parseLinear('2x'), { a: 2, b: 0 });
    for (const s of ['x^2', '10x', '3x+', '3 x + 5', '5', '3x+999', 'y+1']) assert.equal(parseLinear(s), null, s);
  });
});

describe('figureAnswerAgrees', () => {
  const fig = (f: object) => resolveFigure(f)!;
  it('the unknown angle’s measure agrees, in Latin or Arabic digits, with or without °', () => {
    for (const a of ['130', '130°', '١٣٠', '١٣٠°', ' 130 ']) assert.equal(figureAnswerAgrees(fig(STRAIGHT), a), true, a);
  });
  it('x agrees for an expr figure', () => {
    assert.equal(figureAnswerAgrees(fig(EXPR), '15'), true);
    assert.equal(figureAnswerAgrees(fig(EXPR), 'x = 15'), true);
  });
  it('a bare number unrelated to the figure does not', () => {
    assert.equal(figureAnswerAgrees(fig(STRAIGHT), '77'), false);
    assert.equal(figureAnswerAgrees(fig(EXPR), '16'), false);
  });
  it('an answer in words cannot be judged, so it passes', () => {
    assert.equal(figureAnswerAgrees(fig(STRAIGHT), 'زاويتان متكاملتان'), true);
  });
  it('other kinds always pass', () => {
    assert.equal(figureAnswerAgrees(fig({ kind: 'vectors', vectors: [{ from: [0, 0], to: [1, 1] }] }), '999'), true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd lib/figure && pnpm test 2>&1 | tail -20`
Expected: FAIL — `arcSpan`/`parseLinear`/`figureAnswerAgrees` not exported (SyntaxError or `is not a function`).

- [ ] **Step 3: Move the shared pieces out of `gate.ts` (no behaviour change)**

Create `lib/figure/src/limits.ts` with the current `FIGURE_LIMITS` object moved verbatim from `gate.ts` (including its comments), plus the new fields before `} as const;`:

```ts
  /** Angles: rays from one vertex. */
  minRays: 2,
  maxRays: 4,
  maxArcs: 4,
  /** Closer than this two rays and the arc between them have no readable room for a letter. */
  minRaySep: 15,
  /** An expression `ax+b`: the coefficient and the constant. */
  maxCoefficient: 9,
  maxConstant: 180,
```

Create `lib/figure/src/labels.ts` with the label rule moved verbatim from `gate.ts` — `LABEL`, `NUMBER_WORDS`, `isNumberWord`, `Rec`, `isRec`, `isNum`, `isLabel` — all `export`ed:

```ts
// U+0640 (tatweel) sits inside ء-ي; it is a stretch mark, not a letter, so it is left out.
export const LABEL = /^[A-Za-zء-غف-ي]{1,3}[0-9]?['′]?$/u;
// Short number words: a label of one would hand the answer over. Longer ones
// already fail the three-letter cap.
const NUMBER_WORDS = new Set([
  'one', 'two', 'six', 'ten',
  'صفر', 'ستة', 'سبع', 'تسع', 'عشر', 'خمس', 'ثمن', 'ثلث', 'ربع', 'نصف', 'مئة', 'ألف', 'الف',
]);
const isNumberWord = (label: string): boolean => NUMBER_WORDS.has(label.replace(/[0-9'′]+$/u, '').toLowerCase());

export type Rec = Record<string, unknown>;
export const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isLabel = (v: unknown): v is string => typeof v === 'string' && LABEL.test(v) && !isNumberWord(v);
```

In `gate.ts`: delete those definitions and `FIGURE_LIMITS`, and add at the top

```ts
import { FIGURE_LIMITS } from './limits.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
export { FIGURE_LIMITS };
```
(keep `const L = FIGURE_LIMITS;`, `isPair`, `half`, `onHalfGrid` where they are).

Run: `cd lib/figure && pnpm test 2>&1 | tail -8`
Expected: the pre-existing suites still PASS (only `angles.test.ts` fails).

- [ ] **Step 4: Types**

In `lib/figure/src/types.ts` replace the last two lines with:

```ts
/** A figure drawn on the coordinate plane — the ones `layoutFigure` lays out. */
export type CoordinateFigure = FunctionGraph | VectorsFigure;

/**
 * An arc between two adjacent rays, counter-clockwise from `from` to `to` (indices into `rays`).
 * Exactly one mark: a given measure («٣٠°»), a linear expression in x («(3x+5)°»),
 * an unknown (printed only as its letter or «؟») or the right-angle square.
 */
export type AngleArc = { from: number; to: number; given?: number; expr?: string; unknown?: string; right?: true };

/**
 * Rays from one vertex, drawn to scale. `deg` is a direction in whole degrees counter-clockwise from the
 * right (0–359); two opposite rays are a straight line. The picture is to scale, so a measure can be
 * approximated by eye or protractor — the gate stops it being *printed*, not being measured.
 */
export type AnglesFigure = {
  kind: 'angles';
  vertex?: string;
  rays: { deg: number; label?: string }[];
  arcs: AngleArc[];
};

/** Open on purpose: `resolveFigure` returns null for a kind this build does not know. */
export type Figure = CoordinateFigure | AnglesFigure;
```

- [ ] **Step 5: Write `angles.ts`**

```ts
/**
 * The `angles` figure: its gate and the one consistency check the live path can make.
 * Never repairs; every rule that fails returns null and the caller shows words.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
import type { AngleArc, AnglesFigure, Figure } from './types.ts';

const LINEAR = /^([1-9])?x(?:([+-])([0-9]{1,3}))?$/;

/** `3x+5` → { a: 3, b: 5 }. Only the forms a Grade 7 book prints: `x`, `2x`, `x-10`, `3x+5`. */
export function parseLinear(src: string): { a: number; b: number } | null {
  const m = LINEAR.exec(src);
  if (!m) return null;
  const a = m[1] ? Number(m[1]) : 1;
  const b = m[3] ? (m[2] === '-' ? -1 : 1) * Number(m[3]) : 0;
  return a <= L.maxCoefficient && Math.abs(b) <= L.maxConstant ? { a, b } : null;
}

/** Degrees from ray `from` counter-clockwise to ray `to`, 0 ≤ span < 360. */
export const arcSpan = (degs: number[], arc: { from: number; to: number }): number =>
  (((degs[arc.to]! - degs[arc.from]!) % 360) + 360) % 360;

const isIndex = (v: unknown, n: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n;

export function resolveAngles(raw: Rec): AnglesFigure | null {
  const vertex = raw['vertex'];
  if (vertex !== undefined && !isLabel(vertex)) return null;
  const names = new Set<string>(typeof vertex === 'string' ? [vertex] : []);

  const rl = raw['rays'];
  if (!Array.isArray(rl) || rl.length < L.minRays || rl.length > L.maxRays) return null;
  const rays: AnglesFigure['rays'] = [];
  for (const r of rl) {
    if (!isRec(r)) return null;
    const deg = r['deg'];
    if (!isNum(deg) || !Number.isInteger(deg) || deg < 0 || deg > 359) return null;
    const label = r['label'];
    if (label === undefined) {
      rays.push({ deg });
    } else {
      if (!isLabel(label) || names.has(label)) return null;
      names.add(label);
      rays.push({ deg, label });
    }
  }
  const degs = rays.map(r => r.deg);
  for (let i = 0; i < degs.length; i++) {
    for (let j = i + 1; j < degs.length; j++) {
      const d = Math.abs(degs[i]! - degs[j]!);
      if (Math.min(d, 360 - d) < L.minRaySep) return null;
    }
  }

  const al = raw['arcs'];
  if (!Array.isArray(al) || al.length < 1 || al.length > L.maxArcs) return null;
  const arcs: AngleArc[] = [];
  const seen = new Set<string>();
  const solved = new Set<number>();
  for (const a of al) {
    if (!isRec(a)) return null;
    const from = a['from'];
    const to = a['to'];
    if (!isIndex(from, rays.length) || !isIndex(to, rays.length) || from === to) return null;
    const span = arcSpan(degs, { from, to });
    if (span < L.minRaySep || span > 180) return null;
    const key = `${from}>${to}`;
    if (seen.has(key)) return null;
    seen.add(key);

    const marks = ['given', 'expr', 'unknown', 'right'].filter(k => a[k] !== undefined);
    if (marks.length !== 1) return null;

    if (a['right'] !== undefined) {
      // The square sits at the vertex, so it may enclose other rays (a right angle split in two).
      if (a['right'] !== true || span !== 90) return null;
      arcs.push({ from, to, right: true });
      continue;
    }
    // Any other arc is the sector between two adjacent rays.
    for (let k = 0; k < rays.length; k++) {
      if (k === from || k === to) continue;
      const inside = (((degs[k]! - degs[from]!) % 360) + 360) % 360;
      if (inside > 0 && inside < span) return null;
    }

    if (a['given'] !== undefined) {
      const g = a['given'];
      // To scale: a printed measure that is not the drawn one would be a lie in the figure.
      if (!isNum(g) || !Number.isInteger(g) || g < 1 || g > 179 || g !== span) return null;
      arcs.push({ from, to, given: g });
    } else if (a['expr'] !== undefined) {
      const e = a['expr'];
      if (typeof e !== 'string') return null;
      const expr = e.replace(/\s+/g, '');
      const lin = parseLinear(expr);
      if (!lin || (span - lin.b) % lin.a !== 0) return null;
      const x = (span - lin.b) / lin.a;
      if (x < 1 || x > 180) return null;
      solved.add(x);
      arcs.push({ from, to, expr });
    } else {
      const u = a['unknown'];
      const unknown = u === '؟' ? '?' : u;
      // A letter or a question mark — never a digit, never a name another part of the figure carries.
      if (unknown !== '?' && (!isLabel(unknown) || names.has(unknown))) return null;
      arcs.push({ from, to, unknown: unknown as string });
    }
  }
  // Every expression is the same unknown x, so they must all solve to the same one.
  if (solved.size > 1) return null;

  return {
    kind: 'angles',
    ...(typeof vertex === 'string' ? { vertex } : {}),
    rays,
    arcs,
  };
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));

/** «١٣٠°», «x = 15», «130» → the one number the answer is, or null when it is words. */
function numberIn(answer: string): number | null {
  const t = latinDigits(answer).replace(/[°\s]/g, '').replace(/^[xXس]=/, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged
 * and passes. A number must be one the figure can produce — an unknown arc's measure, the x its
 * expressions solve to, a measure printed on it, or the sum of the arcs.
 */
export function figureAnswerAgrees(figure: Figure, answer: string): boolean {
  if (figure.kind !== 'angles') return true;
  const n = numberIn(answer);
  if (n === null) return true;
  const degs = figure.rays.map(r => r.deg);
  const spans = figure.arcs.map(a => arcSpan(degs, a));
  const ok = new Set<number>(spans);
  ok.add(spans.reduce((s, v) => s + v, 0));
  for (const a of figure.arcs) {
    const lin = a.expr ? parseLinear(a.expr) : null;
    if (lin) ok.add((arcSpan(degs, a) - lin.b) / lin.a);
  }
  return ok.has(n);
}
```

- [ ] **Step 6: Dispatch in `gate.ts` and export**

In `gate.ts` add `import { resolveAngles } from './angles.ts';` and in `resolveFigure` replace the `out` expression with

```ts
    const out = raw['kind'] === 'function-graph' ? resolveGraph(raw)
      : raw['kind'] === 'vectors' ? resolveVectors(raw)
        : raw['kind'] === 'angles' ? resolveAngles(raw)
          : null;
```
In `figureConsistentWith`, the first line `if (figure.kind !== 'function-graph' ...) return true;` already returns true for any other kind — leave it.
In `index.ts` add `export * from './angles.ts';` and `export * from './labels.ts';` and `export * from './limits.ts';` — **then remove the duplicate**: `gate.ts` re-exports `FIGURE_LIMITS`, and `export *` of the same binding from two modules is an error, so export `limits.ts` from `index.ts` **only if** you drop the re-export line in `gate.ts`. Keep the re-export in `gate.ts` (existing tests import `FIGURE_LIMITS` from `'../gate.ts'`) and do **not** add `limits.ts` to `index.ts`.

- [ ] **Step 7: Run the tests and typecheck**

Run: `cd lib/figure && pnpm test 2>&1 | tail -15 && pnpm typecheck`
Expected: PASS (all suites, including the new angles ones); typecheck clean. If typecheck now fails in `geometry.ts` (`layoutFigure`'s else-branch sees `AnglesFigure`), fix it in Task 2 Step 3 — do not widen the branch; continue to Task 2 and typecheck again at its end.

- [ ] **Step 8: Commit**

```bash
git add lib/figure/src/limits.ts lib/figure/src/labels.ts lib/figure/src/angles.ts lib/figure/src/types.ts lib/figure/src/gate.ts lib/figure/src/index.ts lib/figure/src/__tests__/angles.test.ts
git diff --cached --stat
git commit -m "figure: the angles kind and its gate"
```

---

### Task 2: Layout, SVG and alt text for `angles`

**Files:**
- Create: `lib/figure/src/drawing.ts`
- Modify: `lib/figure/src/geometry.ts` (export `distToLines`/`distToSegment`; narrow `layoutFigure`), `lib/figure/src/alt.ts`, `lib/figure/src/svg.ts`, `lib/figure/src/index.ts`
- Test: `lib/figure/src/__tests__/drawing.test.ts`

**Interfaces:**
- Consumes: `AnglesFigure`, `arcSpan`, `parseLinear`, `CROSS`/`STRAIGHT`/`RIGHT`/`EXPR` fixtures (re-declare them in the new test file — do not import across test files).
- Produces:
  - `type Tone = 'ink' | 'accent' | 'muted' | 'mark'`
  - `type Prim = { t: 'line'; a: Pt; b: Pt; tone: Tone; dash?: boolean } | { t: 'path'; d: string; tone: Tone } | { t: 'text'; at: Pt; s: string; tone: Tone; anchor?: 'start' | 'middle' | 'end'; size?: number; bold?: boolean } | { t: 'dot'; at: Pt; r: number; tone: Tone }`
  - `type Drawing = { w: number; h: number; prims: Prim[] }`
  - `layoutAngles(fig: AnglesFigure, box: Box, lang: 'ar' | 'en'): Drawing`
  - `drawingSvg(d: Drawing, alt: string): string`
  - `mathText(s: string, lang: 'ar' | 'en'): string` — the one place digits-near-operators get their isolate
  - `figureAltText(figure: Figure, lang)` handles `angles`; `figureSvg(figure, opts)` handles `angles`.

- [ ] **Step 1: Write the failing tests**

Create `lib/figure/src/__tests__/drawing.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { arcSpan, figureAltText, figureSvg, layoutAngles, mathText, resolveFigure, type AnglesFigure, type Drawing } from '../index.ts';
import { distToLines } from '../geometry.ts';

const mk = (f: object) => resolveFigure(f) as AnglesFigure;
const CROSS = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 30, label: 'A' }, { deg: 130, label: 'B' }, { deg: 210, label: 'C' }, { deg: 310, label: 'D' }], arcs: [{ from: 0, to: 1, given: 100 }, { from: 1, to: 2, unknown: 'x' }] });
const STRAIGHT = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] });
const RIGHT = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 35, label: 'B' }, { deg: 90, label: 'C' }], arcs: [{ from: 0, to: 2, right: true }, { from: 0, to: 1, given: 35 }, { from: 1, to: 2, unknown: 'x' }] });
const EXPR = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, expr: '3x+5' }, { from: 1, to: 2, expr: 'x+115' }] });
const ALL = { CROSS, STRAIGHT, RIGHT, EXPR };
const BOXES = [{ w: 480, h: 320 }, { w: 300, h: 200 }, { w: 220, h: 220 }, { w: 360, h: 240 }];

const texts = (d: Drawing) => d.prims.flatMap(p => (p.t === 'text' ? [p] : []));
const rayLines = (d: Drawing) => d.prims.flatMap(p => (p.t === 'line' ? [[p.a, p.b]] : []));
const half = (s: string) => Math.max(10, s.replace(/[⁦⁩]/g, '').length * 8 + 4) / 2;

describe('layoutAngles', () => {
  for (const [name, fig] of Object.entries(ALL)) {
    for (const lang of ['ar', 'en'] as const) {
      for (const box of BOXES) {
        it(`${name} ${lang} ${box.w}×${box.h}: every letter inside the box and clear of the rays`, () => {
          const d = layoutAngles(fig, box, lang);
          for (const t of texts(d)) {
            const w = half(t.s);
            assert.ok(t.at.x - w >= 0 && t.at.x + w <= box.w, `${t.s} x ${t.at.x}`);
            assert.ok(t.at.y - 12 >= 0 && t.at.y + 4 <= box.h, `${t.s} y ${t.at.y}`);
          }
          // Measures and the unknown's letter (not the ray-end letters, which sit past the line end on purpose).
          const measures = texts(d).filter(t => t.bold !== true);
          for (const t of measures) {
            const c = { x: t.at.x, y: t.at.y - 4 };
            assert.ok(distToLines(c, rayLines(d)) >= 8, `${t.s} sits on a ray`);
          }
        });
      }
    }
  }

  it('draws one line per ray, from the vertex, at the ray’s own direction', () => {
    const d = layoutAngles(STRAIGHT, { w: 480, h: 320 }, 'en');
    const lines = d.prims.filter(p => p.t === 'line');
    assert.equal(lines.length, STRAIGHT.rays.length);
    const [o, end] = [lines[1]!.a, lines[1]!.b];
    assert.equal(Math.round((Math.atan2(o.y - end.y, end.x - o.x) * 180) / Math.PI), 50);
  });

  it('an arc ends on the two rays it names', () => {
    const d = layoutAngles(CROSS, { w: 480, h: 320 }, 'en');
    const arcs = d.prims.filter(p => p.t === 'path');
    assert.equal(arcs.length, CROSS.arcs.length);
    for (const a of arcs) assert.match((a as { d: string }).d, /^M [\d.]+ [\d.]+ A [\d.]+ [\d.]+ 0 0 0 [\d.]+ [\d.]+$/);
  });

  it('the right-angle mark is drawn as a square path, with no text', () => {
    const d = layoutAngles(RIGHT, { w: 480, h: 320 }, 'en');
    assert.ok(d.prims.some(p => p.t === 'path' && /^M [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+$/.test(p.d)));
    assert.ok(!texts(d).some(t => t.s.includes('90')));
  });

  it('prints a given with its degree sign, digits Arabic in Arabic, and the unknown as a bare letter', () => {
    const ar = texts(layoutAngles(STRAIGHT, { w: 480, h: 320 }, 'ar')).map(t => t.s);
    assert.ok(ar.some(s => s.includes('٥٠°')), ar.join('|'));
    assert.ok(ar.includes('س'), ar.join('|'));
    const en = texts(layoutAngles(STRAIGHT, { w: 480, h: 320 }, 'en')).map(t => t.s);
    assert.ok(en.includes('50°') && en.includes('x'), en.join('|'));
  });

  it('prints an expression as (3x+5)° — x becomes س in Arabic, nothing is evaluated', () => {
    const ar = texts(layoutAngles(EXPR, { w: 480, h: 320 }, 'ar')).map(t => t.s.replace(/[⁦⁩]/g, ''));
    assert.ok(ar.includes('(٣س+٥)°'), ar.join('|'));
    const en = texts(layoutAngles(EXPR, { w: 480, h: 320 }, 'en')).map(t => t.s);
    assert.ok(en.includes('(3x+5)°'), en.join('|'));
  });

  it('GIVEAWAY: no text in the drawing carries an unknown arc’s measure (Latin or Arabic digits)', () => {
    for (const fig of [CROSS, STRAIGHT, RIGHT]) {
      const degs = fig.rays.map(r => r.deg);
      const unknownSpans = fig.arcs.filter(a => a.unknown !== undefined).map(a => arcSpan(degs, a));
      const givenSpans = new Set(fig.arcs.filter(a => a.given !== undefined).map(a => arcSpan(degs, a)));
      for (const lang of ['ar', 'en'] as const) {
        const all = texts(layoutAngles(fig, { w: 480, h: 320 }, lang)).map(t => t.s).join(' ');
        for (const s of unknownSpans) {
          if (givenSpans.has(s)) continue; // a vertical pair prints the equal given; that is the question
          assert.ok(!all.includes(String(s)) && !all.includes(mathText(`${s}`, 'ar').replace(/[⁦⁩]/g, '')), `${lang}: ${s} in «${all}»`);
        }
      }
    }
  });

  it('mathText isolates Arabic digits left-to-right, and leaves English alone', () => {
    assert.equal(mathText('50°', 'en'), '50°');
    assert.equal(mathText('50°', 'ar'), '⁦٥٠°⁩');
    assert.equal(mathText('(3x+5)°', 'ar'), '⁦(٣س+٥)°⁩');
  });
});

describe('figureAltText for angles', () => {
  it('names the given and calls the unknown by its letter only', () => {
    const ar = figureAltText(STRAIGHT, 'ar');
    const en = figureAltText(STRAIGHT, 'en');
    assert.match(ar, /50/);
    assert.match(en, /50°/);
    assert.match(ar, /مجهولة/);
    assert.match(en, /unknown/);
  });
  it('GIVEAWAY: never states the unknown arc’s measure or any ray direction', () => {
    for (const fig of [CROSS, STRAIGHT, RIGHT]) {
      const degs = fig.rays.map(r => r.deg);
      const given = new Set(fig.arcs.filter(a => a.given !== undefined).map(a => arcSpan(degs, a)));
      for (const lang of ['ar', 'en'] as const) {
        const alt = figureAltText(fig, lang);
        for (const a of fig.arcs.filter(x => x.unknown !== undefined)) {
          const s = arcSpan(degs, a);
          if (!given.has(s)) assert.ok(!alt.includes(String(s)), `${lang}: ${s} in «${alt}»`);
        }
      }
    }
  });
  it('reads an expression and a right angle', () => {
    assert.match(figureAltText(EXPR, 'en'), /\(3x\+5\)°/);
    assert.match(figureAltText(EXPR, 'ar'), /\(3س\+5\)/);
    assert.match(figureAltText(RIGHT, 'en'), /right angle/);
    assert.match(figureAltText(RIGHT, 'ar'), /قائمة/);
  });
});

describe('figureSvg for angles', () => {
  it('is one standalone svg with the alt text as its label and no script', () => {
    const svg = figureSvg(STRAIGHT, { lang: 'ar', width: 300, height: 200 });
    assert.match(svg, /^<svg [^>]*role="img"[^>]*aria-label="[^"]+"/);
    assert.ok(svg.endsWith('</svg>'));
    assert.ok(!/<script|onload|javascript:/i.test(svg));
    assert.equal((svg.match(/<line /g) ?? []).length, STRAIGHT.rays.length);
  });
  it('escapes the labels', () => {
    const svg = figureSvg(STRAIGHT, { lang: 'en' });
    assert.ok(!/<text[^>]*>[^<]*[<>&"][^<]*<\/text>/.test(svg.replace(/&amp;|&lt;|&gt;|&quot;/g, '')));
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `cd lib/figure && pnpm test 2>&1 | tail -15`
Expected: FAIL — `layoutAngles`/`mathText` are not exported.

- [ ] **Step 3: Narrow `layoutFigure`, export the distance helpers**

In `lib/figure/src/geometry.ts`:
- change the import to `import type { CoordinateFigure, FunctionGraph, VectorsFigure } from './types.ts';` (remove `Figure`);
- `function distToSegment` → `export function distToSegment`, `function distToLines` → `export function distToLines`;
- change the last function to

```ts
export function layoutFigure(figure: CoordinateFigure, box: Box): FigureLayout {
  return figure.kind === 'function-graph' ? layoutGraph(figure, box) : layoutVectors(figure, box);
}
```
Find other callers: `grep -rn "layoutFigure" --include=*.ts --include=*.tsx artifacts lib | grep -v __tests__` — `svg.ts` and `FigureView.tsx` are the ones to change in Steps 6 and (Task 3).

- [ ] **Step 4: Write `drawing.ts`**

```ts
/**
 * Figures that are not on the coordinate plane are laid out as generic drawing primitives (lines, arcs
 * as SVG path strings, text, dots). Pure: a figure and a box in, primitives out, so the app
 * (react-native-svg, `DrawingView`) and the exports (`drawingSvg`) draw the same picture. A new kind
 * (shape, number line, counters, chart) writes only its own `layout*` and reuses both renderers.
 */
import { distToLines, type Box, type Pt } from './geometry.ts';
import { arcSpan } from './angles.ts';
import type { AngleArc, AnglesFigure } from './types.ts';

export type Tone = 'ink' | 'accent' | 'muted' | 'mark';
export type Prim =
  | { t: 'line'; a: Pt; b: Pt; tone: Tone; dash?: boolean }
  | { t: 'path'; d: string; tone: Tone }
  | { t: 'text'; at: Pt; s: string; tone: Tone; anchor?: 'start' | 'middle' | 'end'; size?: number; bold?: boolean }
  | { t: 'dot'; at: Pt; r: number; tone: Tone };
export type Drawing = { w: number; h: number; prims: Prim[] };

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/**
 * A value printed in a drawing. In Arabic: `x` → «س», digits Arabic-Indic, and the whole run wrapped in a
 * left-to-right isolate, because «٥٠°» next to an operator otherwise scrambles (see CLAUDE.md,
 * *Arabic-Indic digits next to operators*). This is the only place that decides it. If the isolate
 * characters show as boxes on a device, change them here and nowhere else.
 */
export function mathText(s: string, lang: 'ar' | 'en'): string {
  if (lang !== 'ar') return s;
  const t = s.replace(/(?<![A-Za-z])x(?![A-Za-z])/g, 'س').replace(/[0-9]/g, d => ARABIC_DIGITS[Number(d)]!);
  return `⁦${t}⁩`;
}

const rad = (d: number) => (d * Math.PI) / 180;
const f1 = (v: number) => Math.round(v * 10) / 10;
const widthOf = (s: string) => Math.max(10, s.replace(/[⁦⁩]/g, '').length * 8 + 4);

type Placed = { c: Pt; w: number };

/**
 * The first candidate centre whose text box is inside the box, at least 9 px from every ray and not
 * on top of a letter already placed; failing that the roomiest inside one; never outside the box.
 */
function placeText(cands: Pt[], w: number, avoid: Pt[][], box: Box, placed: Placed[]): Pt {
  let best: Pt | null = null;
  let bestScore = -Infinity;
  for (const c of cands) {
    if (!(c.x - w / 2 >= 2 && c.x + w / 2 <= box.w - 2 && c.y - 12 >= 2 && c.y + 4 <= box.h - 2)) continue;
    const d = Math.min(...[-w / 2, 0, w / 2].map(dx => distToLines({ x: c.x + dx, y: c.y - 4 }, avoid)));
    const apart = placed.every(o => Math.abs(o.c.x - c.x) >= (o.w + w) / 2 + 2 || Math.abs(o.c.y - c.y) >= 16);
    if (d >= 9 && apart) return c;
    const score = apart ? d : d - 100;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  const first = cands[0] ?? { x: box.w / 2, y: box.h / 2 };
  return best ?? { x: Math.min(Math.max(first.x, w / 2 + 2), box.w - w / 2 - 2), y: Math.min(Math.max(first.y, 14), box.h - 6) };
}

/** What an arc prints: a given, an expression, or the unknown's letter — never a value for the unknown. */
function arcText(a: AngleArc, lang: 'ar' | 'en'): string | null {
  if (a.given !== undefined) return mathText(`${a.given}°`, lang);
  if (a.expr !== undefined) return mathText(`(${a.expr})°`, lang);
  if (a.unknown !== undefined) return a.unknown === '?' ? (lang === 'ar' ? '؟' : '?') : lang === 'ar' ? a.unknown.replace(/^x$/, 'س') : a.unknown;
  return null;
}

export function layoutAngles(fig: AnglesFigure, box: Box, lang: 'ar' | 'en'): Drawing {
  const cx = box.w / 2;
  const cy = box.h / 2;
  const R = Math.max(30, Math.min(box.w, box.h) / 2 - 24);
  const r = Math.max(22, R * 0.32);
  const at = (deg: number, rr: number): Pt => ({ x: cx + rr * Math.cos(rad(deg)), y: cy - rr * Math.sin(rad(deg)) });
  const o: Pt = { x: cx, y: cy };
  const degs = fig.rays.map(x => x.deg);
  const prims: Prim[] = [];
  const lines: Pt[][] = [];

  for (const ray of fig.rays) {
    const end = at(ray.deg, R);
    prims.push({ t: 'line', a: o, b: end, tone: 'ink' });
    lines.push([o, end]);
  }
  for (const ray of fig.rays) {
    if (!ray.label) continue;
    const p = at(ray.deg, R + 13);
    prims.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y + 5) }, s: ray.label, tone: 'ink', anchor: 'middle', bold: true });
  }

  const placed: Placed[] = [];
  if (fig.vertex) {
    const w = widthOf(fig.vertex);
    const ring = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => ({ x: cx + dx! * 16, y: cy + dy! * 16 + 4 }));
    const p = placeText(ring, w, lines, box, placed);
    prims.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y) }, s: fig.vertex, tone: 'ink', anchor: 'middle', bold: true });
    placed.push({ c: p, w });
  }

  for (const arc of fig.arcs) {
    const span = arcSpan(degs, arc);
    const from = degs[arc.from]!;
    const to = degs[arc.to]!;
    if (arc.right) {
      const s = 14;
      const u = { x: Math.cos(rad(from)), y: -Math.sin(rad(from)) };
      const v = { x: Math.cos(rad(to)), y: -Math.sin(rad(to)) };
      const p1 = { x: cx + s * u.x, y: cy + s * u.y };
      const p2 = { x: cx + s * (u.x + v.x), y: cy + s * (u.y + v.y) };
      const p3 = { x: cx + s * v.x, y: cy + s * v.y };
      prims.push({ t: 'path', d: `M ${f1(p1.x)} ${f1(p1.y)} L ${f1(p2.x)} ${f1(p2.y)} L ${f1(p3.x)} ${f1(p3.y)}`, tone: 'ink' });
      continue;
    }
    const a = at(from, r);
    const b = at(to, r);
    // Counter-clockwise on screen is sweep 0; an arc is never more than 180°, so large-arc is 0.
    prims.push({ t: 'path', d: `M ${f1(a.x)} ${f1(a.y)} A ${f1(r)} ${f1(r)} 0 0 0 ${f1(b.x)} ${f1(b.y)}`, tone: arc.unknown !== undefined ? 'accent' : 'ink' });
    const text = arcText(arc, lang);
    if (!text) continue;
    const mid = from + span / 2;
    const radii = span < 35 ? [r + 24, r + 38, R * 0.8] : [r + 18, r + 30, R * 0.78, R * 0.9];
    const w = widthOf(text);
    const p = placeText(radii.map(rr => at(mid, rr)), w, lines, box, placed);
    prims.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y + 4) }, s: text, tone: arc.unknown !== undefined ? 'accent' : 'ink', anchor: 'middle' });
    placed.push({ c: { x: p.x, y: p.y + 4 }, w });
  }
  return { w: box.w, h: box.h, prims };
}

const TONE: Record<Tone, string> = { ink: '#1f2937', accent: '#DC2626', muted: '#6b7280', mark: '#2563EB' };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A `Drawing` as one standalone SVG string, for the exports (no React). */
export function drawingSvg(d: Drawing, alt: string): string {
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.w} ${d.h}" width="${d.w}" height="${d.h}" role="img" aria-label="${esc(alt)}">`);
  out.push(`<rect width="${d.w}" height="${d.h}" fill="#ffffff"/>`);
  for (const p of d.prims) {
    if (p.t === 'line') {
      out.push(`<line x1="${f1(p.a.x)}" y1="${f1(p.a.y)}" x2="${f1(p.b.x)}" y2="${f1(p.b.y)}" stroke="${TONE[p.tone]}" stroke-width="2"${p.dash ? ' stroke-dasharray="4 3"' : ''}/>`);
    } else if (p.t === 'path') {
      out.push(`<path d="${esc(p.d)}" fill="none" stroke="${TONE[p.tone]}" stroke-width="1.8"/>`);
    } else if (p.t === 'dot') {
      out.push(`<circle cx="${f1(p.at.x)}" cy="${f1(p.at.y)}" r="${p.r}" fill="${TONE[p.tone]}"/>`);
    } else {
      out.push(`<text x="${f1(p.at.x)}" y="${f1(p.at.y)}" fill="${TONE[p.tone]}" font-size="${p.size ?? 14}" font-family="sans-serif" text-anchor="${p.anchor ?? 'start'}"${p.bold ? ' font-weight="700"' : ''}>${esc(p.s)}</text>`);
    }
  }
  out.push('</svg>');
  return out.join('');
}
```

- [ ] **Step 5: Alt text**

In `lib/figure/src/alt.ts`, add the import `import { arcSpan, parseLinear } from './angles.ts';` is **not** needed; add this branch at the top of `figureAltText`, before the `function-graph` branch:

```ts
  if (figure.kind === 'angles') {
    const name = (i: number) => {
      const l = figure.rays[i]?.label;
      return lang === 'ar' ? (l ? `الشعاع ${l}` : `الشعاع ${i + 1}`) : l ? `ray ${l}` : `ray ${i + 1}`;
    };
    const where = figure.vertex ?? (lang === 'ar' ? 'نقطة' : 'a point');
    const parts = figure.arcs.map(a => {
      const between = lang === 'ar' ? `الزاوية بين ${name(a.from)} و${name(a.to)}` : `the angle between ${name(a.from)} and ${name(a.to)}`;
      if (a.right) return lang === 'ar' ? `${between} قائمة` : `${between} is a right angle`;
      if (a.given !== undefined) return lang === 'ar' ? `${between} قياسها ${a.given}°` : `${between} measures ${a.given}°`;
      if (a.expr !== undefined) {
        const e = show(a.expr, lang);
        return lang === 'ar' ? `${between} قياسها (${e})°` : `${between} measures (${e})°`;
      }
      const u = a.unknown === '?' ? (lang === 'ar' ? '؟' : '?') : show(a.unknown ?? '?', lang);
      return lang === 'ar' ? `${between} مجهولة ويُرمز لها بـ ${u}` : `${between} is unknown and marked ${u}`;
    });
    return lang === 'ar'
      ? `رسم زوايا عند ${where}: ${parts.join('؛ ')}`
      : `Angles at ${where}: ${parts.join('; ')}`;
  }
```
(The `show` helper already exists in that file and maps `x`→`س` in Arabic. The alt text names no ray direction and never an unknown's measure.)

- [ ] **Step 6: `figureSvg` and exports**

In `lib/figure/src/svg.ts` add `import { drawingSvg, layoutAngles } from './drawing.ts';` and, as the first statements of `figureSvg` (right after `const lang = …`):

```ts
  if (figure.kind === 'angles') return drawingSvg(layoutAngles(figure, { w, h }, lang), figureAltText(figure, lang));
```
Then `const lay = layoutFigure(figure, { w, h });` typechecks because `figure` is narrowed to `CoordinateFigure` after the early return.
In `index.ts` add `export * from './drawing.ts';`.

- [ ] **Step 7: Run tests and typecheck**

Run: `cd lib/figure && pnpm test 2>&1 | tail -20 && pnpm typecheck`
Expected: PASS and clean. If a placement assertion fails (a letter on a ray), do not loosen the test: add candidate radii or a ±12° bisector offset in `layoutAngles` and re-run — the test is the readability contract.

- [ ] **Step 8: Look at it (the spec's acceptance needs eyes, not only tests)**

Write a scratch script `/tmp/claude-0/s/089702024803/scratchpad/gallery.mjs`:

```js
import { writeFileSync } from 'node:fs';
import { figureSvg } from '/home/user/Iqraa/lib/figure/src/index.ts';
const figs = {
  cross: { kind: 'angles', vertex: 'O', rays: [{ deg: 30, label: 'A' }, { deg: 130, label: 'B' }, { deg: 210, label: 'C' }, { deg: 310, label: 'D' }], arcs: [{ from: 0, to: 1, given: 100 }, { from: 1, to: 2, unknown: 'x' }] },
  straight: { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] },
  right: { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 20, label: 'B' }, { deg: 90, label: 'C' }], arcs: [{ from: 0, to: 2, right: true }, { from: 0, to: 1, given: 20 }, { from: 1, to: 2, unknown: 'x' }] },
  expr: { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, expr: '3x+5' }, { from: 1, to: 2, expr: 'x+115' }] },
};
const cells = Object.values(figs).flatMap(f => ['ar', 'en'].map(lang => `<div dir="${lang === 'ar' ? 'rtl' : 'ltr'}" style="display:inline-block;margin:6px;border:1px solid #ccc">${figureSvg(f, { lang, width: 300, height: 200 })}</div>`));
writeFileSync('/tmp/claude-0/s/089702024803/scratchpad/gallery.html', `<!doctype html><meta charset=utf-8><body style="background:#fff">${cells.join('')}`);
```
Run: `node --experimental-strip-types /tmp/claude-0/s/089702024803/scratchpad/gallery.mjs`, then screenshot with Playwright (`require('playwright')`, `chromium.launch()`, `page.goto('file:///tmp/claude-0/s/089702024803/scratchpad/gallery.html')`, `page.screenshot({ path: '/tmp/claude-0/s/089702024803/scratchpad/gallery.png', fullPage: true, deviceScaleFactor: 2 })`) and open the PNG with the Read tool. Check: arcs sit on the right sides, the 20° arc's letter is outside the arc and off the rays, the Arabic measures read «٥٠°» not «°٥٠», the right-angle square is at the vertex. Fix `layoutAngles` for anything that does not read well, then re-run Step 7.

- [ ] **Step 9: Commit**

```bash
git add lib/figure/src/drawing.ts lib/figure/src/geometry.ts lib/figure/src/alt.ts lib/figure/src/svg.ts lib/figure/src/index.ts lib/figure/src/__tests__/drawing.test.ts
git diff --cached --stat
git commit -m "figure: lay out, draw and describe angles"
```

---

### Task 3: Draw it on screens (`DrawingView`)

**Files:**
- Create: `artifacts/mobile/components/ui/DrawingView.tsx`
- Modify: `artifacts/mobile/components/ui/FigureView.tsx`, `artifacts/mobile/components/ui/QuestionVisual.tsx`

**Interfaces:**
- Consumes: `layoutAngles`, `figureAltText`, `AnglesFigure`, `Drawing`, `resolveFigure` from `@workspace/figure`; `useColors()`, `readableOn`.
- Produces: `<FigureView figure lang />` draws **any** `Figure` (unchanged signature); `<DrawnFigure figure={unknown} lang />` — gates `unknown` with `resolveFigure` and draws it, or renders nothing. Tasks 7 uses `DrawnFigure`.

No pure logic is added here (the geometry is tested in Task 2), so this task is verified by typecheck and a browser look.

- [ ] **Step 1: Write `DrawingView.tsx`**

```tsx
/**
 * A figure that is not on the coordinate plane, drawn from the primitives `layoutAngles` (and later
 * kinds) produce. Same geometry as `figureSvg`, so the screen and the printout agree.
 */
import React, { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { figureAltText, layoutAngles, type AnglesFigure, type Tone } from '@workspace/figure';
import { useColors } from '@/hooks/useColors';
import { readableOn } from '@/services/readableColor';

const HEIGHT = 240;
const BORDER = 1;
const MAX_WIDTH = 520;

export function DrawingView({ figure, lang }: { figure: AnglesFigure; lang: 'ar' | 'en' }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const W = Math.max(0, width - 2 * BORDER);
  const H = HEIGHT - 2 * BORDER;
  const drawing = useMemo(() => (W > 0 ? layoutAngles(figure, { w: W, h: H }, lang) : null), [figure, W, H, lang]);
  const tone = useMemo<Record<Tone, string>>(() => ({
    ink: colors.foreground,
    muted: colors.mutedForeground,
    accent: readableOn('#DC2626', colors.card, 4.5),
    mark: readableOn('#2563EB', colors.card, 4.5),
  }), [colors.foreground, colors.mutedForeground, colors.card]);

  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={figureAltText(figure, lang)}
      style={{ marginTop: 12, height: HEIGHT, width: '100%', maxWidth: MAX_WIDTH, alignSelf: lang === 'ar' ? 'flex-end' : 'flex-start', borderWidth: BORDER, borderColor: colors.border, borderRadius: colors.radius, overflow: 'hidden', backgroundColor: colors.card }}
    >
      {drawing ? (
        <Svg width={W} height={H}>
          {drawing.prims.map((p, i) => {
            if (p.t === 'line') {
              return <Line key={i} x1={p.a.x} y1={p.a.y} x2={p.b.x} y2={p.b.y} stroke={tone[p.tone]} strokeWidth={2} strokeDasharray={p.dash ? '4 3' : undefined} />;
            }
            if (p.t === 'path') return <Path key={i} d={p.d} fill="none" stroke={tone[p.tone]} strokeWidth={1.8} />;
            if (p.t === 'dot') return <Circle key={i} cx={p.at.x} cy={p.at.y} r={p.r} fill={tone[p.tone]} />;
            return (
              <SvgText key={i} x={p.at.x} y={p.at.y} fill={tone[p.tone]} fontSize={p.size ?? 14} fontFamily={p.bold ? 'ReadexPro_600SemiBold' : 'ReadexPro_500Medium'} textAnchor={p.anchor ?? 'start'}>
                {p.s}
              </SvgText>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
```

- [ ] **Step 2: Route by kind in `FigureView.tsx`**

Rename the existing exported component to `CoordinateFigureView` and narrow its prop type (`figure: CoordinateFigure` — import the type), then add at the bottom of the file:

```tsx
export function FigureView({ figure, lang }: { figure: Figure; lang: 'ar' | 'en' }) {
  return figure.kind === 'angles' ? <DrawingView figure={figure} lang={lang} /> : <CoordinateFigureView figure={figure} lang={lang} />;
}
```
with `import { DrawingView } from './DrawingView';` and `CoordinateFigure` added to the `@workspace/figure` import. (Two components, not an early return inside one, so the hooks inside each stay unconditional.)

- [ ] **Step 3: `DrawnFigure` in `QuestionVisual.tsx`**

Append:

```tsx
/** A drawing carried by a worksheet or quiz question: gated here again, because the stored paper is read directly. */
export function DrawnFigure({ figure, lang }: { figure: unknown; lang: 'ar' | 'en' }) {
  const gated = resolveFigure(figure);
  return gated ? <FigureView figure={gated} lang={lang} /> : null;
}
```

- [ ] **Step 4: Typecheck**

Run: `pnpm run typecheck 2>&1 | tail -20`
Expected: clean for `artifacts/mobile` (other packages may already be clean). If `DrawingView`'s `useColors()` field names differ (`radius`, `card`, `foreground`, `mutedForeground`, `border`), copy the names `FigureView.tsx` uses.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/ui/DrawingView.tsx artifacts/mobile/components/ui/FigureView.tsx artifacts/mobile/components/ui/QuestionVisual.tsx
git diff --cached --stat
git commit -m "mobile: draw angle figures on screens"
```
(The in-browser look at this component happens in Task 9, Step 4, once a worksheet can carry a figure.)

---

### Task 4: Bank items can carry a figure

**Files:**
- Modify: `lib/math-practice/package.json`, `lib/math-practice/tsconfig.json`, `lib/math-practice/src/topicKit.ts`, `lib/math-practice/src/topics.ts` (`makeTopicItem`), `lib/math-practice/src/index.ts` (`ConcreteItem`, `PracticeWQ`, `takeFromBank`)
- Test: `lib/math-practice/src/__tests__/visualPlumbing.test.ts`

**Interfaces:**
- Consumes: `Figure` from `@workspace/figure`.
- Produces: `Draft.visual?: Figure`, `ConcreteItem.visual?: Figure`, `PracticeWQ.visual?: Figure`; a bank item's `visual` reaches the `PracticeWQ` `takeConcreteMath` returns; `makeTopicItem`'s dedupe key includes the figure, so two draws with one sentence and different figures are two questions.

- [ ] **Step 1: Add the dependency**

In `lib/math-practice/package.json` add

```json
  "dependencies": {
    "@workspace/figure": "workspace:*"
  },
```
before `devDependencies`. Open `lib/curriculum/tsconfig.json` (or any lib that references another lib) and copy how it lists `references`; add `{ "path": "../figure" }` to `lib/math-practice/tsconfig.json` the same way. Then:

Run: `pnpm install 2>&1 | tail -5 && git status --short | head`
Expected: `pnpm-lock.yaml` changes (one new workspace link). **Check `git diff pnpm-lock.yaml`: only the `lib/math-practice` importer gains `'@workspace/figure'`.**
Check the leaf rule: `grep -rn "math-practice" lib/figure/package.json lib/figure/src | head` must print nothing (no cycle).

- [ ] **Step 2: Write the failing test**

Create `lib/math-practice/src/__tests__/visualPlumbing.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure, type Figure } from '@workspace/figure';
import { makeTopicItem, type Topic } from '../topics.ts';
import type { Draft } from '../topicKit.ts';

const FIG: Figure = resolveFigure({
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
})!;

const topic = (draft: () => Draft): Topic => ({ id: 'test_fig', match: /./, grades: [7, 7], make: draft });

describe('a bank item carries its figure', () => {
  it('makeTopicItem copies the draft’s visual onto the item', () => {
    const item = makeTopicItem(topic(() => ({ eq: 'f', answer: '130°', wrongs: ['50°', '40°', '90°'], ar: 'ما قياس الزاوية BOC؟', en: 'What is angle BOC?', visual: FIG })), 7, 'easy', new Set());
    assert.deepEqual(item.visual, FIG);
  });
  it('an item with no figure has no visual key at all', () => {
    const item = makeTopicItem(topic(() => ({ eq: 'f', answer: '1', wrongs: ['2', '3', '4'], ar: 'سؤال', en: 'q' })), 7, 'easy', new Set());
    assert.ok(!('visual' in item));
  });
  it('one sentence with two different figures is two questions, one sentence with the same figure is one', () => {
    const other = { ...FIG, rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, unknown: 'x' }] } as Figure;
    const used = new Set<string>();
    const draws = [FIG, other];
    let i = 0;
    const t = topic(() => ({ eq: 'f', answer: '1', wrongs: ['2', '3', '4'], ar: 'في الشكل المجاور، ما قياس الزاوية BOC؟', en: 'q', visual: draws[i++ % 2]! }));
    const a = makeTopicItem(t, 7, 'easy', used);
    const b = makeTopicItem(t, 7, 'easy', used);
    assert.notDeepEqual(a.visual, b.visual, 'the second draw must not be thrown away as a repeat of the first');
  });
});
```

- [ ] **Step 3: Run to verify failure**

Run: `cd lib/math-practice && pnpm test 2>&1 | tail -15`
Expected: FAIL (`item.visual` undefined / typecheck of `visual` on `Draft` — the runner strips types, so the failure is the assertion).

- [ ] **Step 4: Implement**

`topicKit.ts` line 13: add the field and the import.

```ts
import type { Figure } from '@workspace/figure';
export interface Draft { eq: string; answer: string; wrongs: string[]; ar: string; en: string; word?: boolean; /** A drawing the question is about; the stem says «في الشكل المجاور» and the numbers live in it. */ visual?: Figure }
```
(`topicKit.ts` is imported everywhere; keep the import `import type` so it vanishes at runtime.)

`index.ts`: add `import type { Figure } from '@workspace/figure';`, and `visual?: Figure;` to **`PracticeWQ`** (after `steps?`) with the doc comment «A drawing the question is about (`@workspace/figure`); present only where the bank built it from the same numbers as the answer», and to **`ConcreteItem`** (after `promptEn?`). In `takeFromBank`, change the final return to

```ts
  return { ...formatted, ...(working ? { steps: [...working[lang]] } : {}), ...(item.visual ? { visual: item.visual } : {}), points };
```

`topics.ts` `makeTopicItem`: the dedupe keys use the sentence only. Add a helper above the function

```ts
/** A figure is part of the question: one sentence over two figures is two questions. */
const figureKey = (d: Draft): string => (d.visual ? `|${JSON.stringify(d.visual)}` : '');
```
and replace `if (used.has(\`stem:${d.ar}\`)) continue;` with `if (used.has(\`stem:${d.ar}${figureKey(d)}\`)) continue;`, `used.add(\`stem:${d!.ar}\`);` with `used.add(\`stem:${d!.ar}${figureKey(d!)}\`);` (leave `ask:` as it is — it is read by `takeFromBank`'s `used.add(\`ask:${askOf(item, lang)}\`)` pairing and is the *sentence* by design). Add to the returned object: `...(d!.visual ? { visual: d!.visual } : {}),`.

- [ ] **Step 5: Run the tests and typecheck the lib and its dependants**

Run: `cd lib/math-practice && pnpm test 2>&1 | tail -15 && pnpm typecheck && cd ../.. && pnpm run typecheck 2>&1 | tail -10`
Expected: PASS and clean.

- [ ] **Step 6: Commit**

```bash
git add lib/math-practice/package.json lib/math-practice/tsconfig.json pnpm-lock.yaml lib/math-practice/src/topicKit.ts lib/math-practice/src/topics.ts lib/math-practice/src/index.ts lib/math-practice/src/__tests__/visualPlumbing.test.ts
git diff --cached --stat
git commit -m "math-practice: a bank item can carry a figure"
```

---

### Task 5: Figure-bearing questions for «العلاقات بين الزوايا»

**Files:**
- Create: `lib/math-practice/src/anglesFigure.ts`
- Modify: `lib/math-practice/src/geometry.ts` (the `complement` generator, ~line 708)
- Test: `lib/math-practice/src/__tests__/anglesFigure.test.ts`; modify `lib/math-practice/src/__tests__/geometry.test.ts` (the `angle_relations` loop, ~lines 349–366, and the `want` table, ~line 413)

**Interfaces:**
- Consumes: `Draft` (with `visual`), `Rng`, `int`, `pick`, `wrongsFrom` from `./topicKit.ts`; `resolveFigure`, `arcSpan`, `figureAnswerAgrees` from `@workspace/figure`.
- Produces: `anglesFigureDraft(rng: Rng, diff: 'easy' | 'medium' | 'hard'): Draft` — a draft whose `visual` passes the gate, whose answer is computed from the same numbers, with kind in `{ 'line', 'vertical', 'adjacent', 'right', 'x-line', 'x-vertical' }`.

Five figure kinds, tiers: easy → `line`, `vertical`, `adjacent`, `right`; medium adds `x-line`; hard adds `x-vertical`. Every stem says «في الشكل المجاور» and names points with Latin letters (`A`, `O`, `B`, `C`, `D`) as the lesson's other stems do; **no stem prints the given measure** (it lives in the figure) and **none prints the answer**.

- [ ] **Step 1: Write the failing tests**

Create `lib/math-practice/src/__tests__/anglesFigure.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { arcSpan, figureAnswerAgrees, parseLinear, resolveFigure, type AnglesFigure } from '@workspace/figure';
import { anglesFigureDraft } from '../anglesFigure.ts';

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const TIERS = ['easy', 'medium', 'hard'] as const;
const drafts = Array.from({ length: 900 }, (_, i) => anglesFigureDraft(seeded(i * 7919 + 3), TIERS[i % 3]!));

describe('anglesFigureDraft', () => {
  it('every figure passes the gate unchanged', () => {
    for (const d of drafts) assert.deepEqual(resolveFigure(d.visual), d.visual, d.ar);
  });

  it('every stem points at the figure and prints neither the answer nor a given measure', () => {
    for (const d of drafts) {
      assert.match(d.ar, /في الشكل المجاور/, d.ar);
      assert.doesNotMatch(d.ar, /\d/, `no number in the stem: ${d.ar}`);
      assert.match(d.en, /figure/i, d.en);
    }
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const d of drafts) {
      const fig = d.visual as AnglesFigure;
      const degs = fig.rays.map(r => r.deg);
      const unknown = fig.arcs.find(a => a.unknown !== undefined);
      const exprs = fig.arcs.filter(a => a.expr !== undefined);
      if (unknown) {
        assert.equal(d.answer, `${arcSpan(degs, unknown)}°`, d.ar);
      } else {
        // an «x» question: the answer is the x both expressions solve to
        const lins = exprs.map(a => ({ lin: parseLinear(a.expr!)!, span: arcSpan(degs, a) }));
        const xs = lins.map(({ lin, span }) => (span - lin.b) / lin.a);
        assert.ok(xs.every(x => x === xs[0]), d.ar);
        assert.equal(d.answer, String(xs[0]), d.ar);
      }
      assert.equal(figureAnswerAgrees(fig, d.answer), true, d.ar);
    }
  });

  it('the answer is never among the numbers printed in the figure’s givens, and never a wrong option', () => {
    for (const d of drafts) {
      assert.ok(!d.wrongs.includes(d.answer), d.ar);
      assert.equal(new Set(d.wrongs).size, d.wrongs.length, d.ar);
    }
  });

  it('draws every kind, and tiers keep their kinds', () => {
    const seen = (tier: string, pred: (f: AnglesFigure) => boolean) =>
      drafts.some((d, i) => TIERS[i % 3] === tier && pred(d.visual as AnglesFigure));
    const cross = (f: AnglesFigure) => f.rays.length === 4;
    const right = (f: AnglesFigure) => f.arcs.some(a => a.right);
    const line = (f: AnglesFigure) => f.rays.length === 3 && !right(f);
    const expr = (f: AnglesFigure) => f.arcs.some(a => a.expr !== undefined);
    for (const p of [cross, right, line]) assert.ok(seen('easy', p));
    assert.ok(!seen('easy', expr), 'no algebra on an easy paper');
    assert.ok(seen('medium', expr));
    assert.ok(seen('hard', f => cross(f) && expr(f)), 'x from two vertical angles is hard-tier');
  });

  it('is never labelled verified: a draft has no check and no verification fields', () => {
    for (const d of drafts) {
      assert.ok(!('check' in d) && !('verified' in d) && !('verificationSource' in d));
    }
  });

  it('is deterministic for a seed, varied across seeds', () => {
    const a = anglesFigureDraft(seeded(1), 'medium');
    const b = anglesFigureDraft(seeded(1), 'medium');
    assert.deepEqual(a, b);
    assert.ok(new Set(drafts.map(d => JSON.stringify(d.visual))).size > 100);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `cd lib/math-practice && pnpm test 2>&1 | grep -E "anglesFigure|FAIL|Cannot find" | head`
Expected: FAIL — `anglesFigure.ts` does not exist.

- [ ] **Step 3: Write `anglesFigure.ts`**

```ts
/**
 * Figure-bearing questions for Grade 7 «العلاقات بين الزوايا» (spec 2026-12-06). Each draft is built
 * from ONE parameter set: the figure draws it, the answer is computed from it, and the stem prints
 * none of it — the givens are in the picture, the unknown is a letter on an arc.
 *
 * The answer is never `verified`: nothing has checked it (CLAUDE.md, *Things that have bitten before*).
 */
import type { AnglesFigure } from '@workspace/figure';
import { int, pick, wrongsFrom, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';
type Kind = 'line' | 'vertical' | 'adjacent' | 'right' | 'x-line' | 'x-vertical';

const KINDS: Record<D, Kind[]> = {
  easy: ['line', 'vertical', 'adjacent', 'right'],
  medium: ['line', 'vertical', 'adjacent', 'right', 'x-line', 'x-line'],
  hard: ['line', 'vertical', 'adjacent', 'right', 'x-line', 'x-vertical', 'x-vertical'],
};

const deg = (ans: number, cands: number[]) =>
  wrongsFrom(`${ans}°`, cands.filter(c => Number.isInteger(c) && c > 0 && c !== ans).map(c => `${c}°`), k => `${ans + Math.abs(k)}°`);
const num = (ans: number, cands: number[]) =>
  wrongsFrom(String(ans), cands.filter(c => Number.isInteger(c) && c > 0 && c !== ans).map(String), k => String(ans + Math.abs(k)));
const lin = (a: number, b: number) => `${a === 1 ? '' : a}x+${b}`;

/** Two lines A–C and B–D crossing at O; rays go A, B, C, D counter-clockwise, so A→B = θ, B→C = 180−θ. */
const crossing = (alpha: number, theta: number, arcs: AnglesFigure['arcs']): AnglesFigure => ({
  kind: 'angles',
  vertex: 'O',
  rays: [
    { deg: alpha, label: 'A' },
    { deg: alpha + theta, label: 'B' },
    { deg: alpha + 180, label: 'C' },
    { deg: (alpha + theta + 180) % 360, label: 'D' },
  ],
  arcs,
});

/** A line A–O–C with a ray OB at θ above it. */
const onLine = (theta: number, arcs: AnglesFigure['arcs']): AnglesFigure => ({
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: theta, label: 'B' }, { deg: 180, label: 'C' }],
  arcs,
});

export function anglesFigureDraft(rng: Rng, diff: D): Draft {
  const kind = pick(rng, KINDS[diff]);

  if (kind === 'line') {
    // Angles on a straight line: AOB is given, find BOC.
    const t = int(rng, 25, 155);
    const ans = 180 - t;
    return {
      eq: `line ${t}`,
      answer: `${ans}°`,
      wrongs: deg(ans, [t, 90 - t > 0 ? 90 - t : 0, 360 - t, ans + 10, ans - 10]),
      ar: 'في الشكل المجاور، النقاط A و O و C على استقامة واحدة. ما قياس الزاوية BOC؟',
      en: 'In the figure, points A, O and C lie on one straight line. What is the measure of angle BOC?',
      visual: onLine(t, [{ from: 0, to: 1, given: t }, { from: 1, to: 2, unknown: 'x' }]),
    };
  }

  if (kind === 'right') {
    // A right angle split by OB: AOB is given, find BOC.
    const t = int(rng, 20, 70);
    const ans = 90 - t;
    return {
      eq: `right ${t}`,
      answer: `${ans}°`,
      wrongs: deg(ans, [t, 180 - t, 90 + t, ans + 10, ans - 10]),
      ar: 'في الشكل المجاور، الزاوية AOC قائمة. ما قياس الزاوية BOC؟',
      en: 'In the figure, angle AOC is a right angle. What is the measure of angle BOC?',
      visual: {
        kind: 'angles',
        vertex: 'O',
        rays: [{ deg: 0, label: 'A' }, { deg: t, label: 'B' }, { deg: 90, label: 'C' }],
        arcs: [{ from: 0, to: 2, right: true }, { from: 0, to: 1, given: t }, { from: 1, to: 2, unknown: 'x' }],
      },
    };
  }

  if (kind === 'vertical' || kind === 'adjacent') {
    // Two crossing lines: AOB is given. Vertical → COD (equal); adjacent → BOC (supplementary).
    const t = int(rng, 25, 155);
    const alpha = int(rng, 8, 40);
    if (kind === 'vertical') {
      return {
        eq: `vertical ${t}`,
        answer: `${t}°`,
        wrongs: deg(t, [180 - t, 90 - t > 0 ? 90 - t : 0, 360 - t, 2 * t]),
        ar: 'في الشكل المجاور، المستقيمان AC و BD يتقاطعان في النقطة O. ما قياس الزاوية COD؟',
        en: 'In the figure, lines AC and BD cross at O. What is the measure of angle COD?',
        visual: crossing(alpha, t, [{ from: 0, to: 1, given: t }, { from: 2, to: 3, unknown: 'x' }]),
      };
    }
    const ans = 180 - t;
    return {
      eq: `adjacent ${t}`,
      answer: `${ans}°`,
      wrongs: deg(ans, [t, 90 - t > 0 ? 90 - t : 0, 360 - t, 2 * t, ans + 10]),
      ar: 'في الشكل المجاور، المستقيمان AC و BD يتقاطعان في النقطة O. ما قياس الزاوية BOC؟',
      en: 'In the figure, lines AC and BD cross at O. What is the measure of angle BOC?',
      visual: crossing(alpha, t, [{ from: 0, to: 1, given: t }, { from: 1, to: 2, unknown: 'x' }]),
    };
  }

  if (kind === 'x-line') {
    // (a·x + b1)° and (c·x + b2)° on a straight line: find x.
    for (let tries = 0; tries < 40; tries++) {
      const x = int(rng, 10, 30);
      const a = int(rng, 1, 4);
      const c = int(rng, 1, 3);
      const b1 = int(rng, 5, 20);
      const s1 = a * x + b1;
      const b2 = 180 - s1 - c * x;
      if (b2 < 1 || b2 > 60 || s1 < 25 || 180 - s1 < 25) continue;
      return {
        eq: `xline ${a},${b1},${c},${b2}`,
        answer: String(x),
        wrongs: num(x, [x + 5, x - 5, Math.round(180 / (a + c)), 180 - b1 - b2, x + 10]),
        ar: 'في الشكل المجاور، النقاط A و O و C على استقامة واحدة. ما قيمة x؟',
        en: 'In the figure, points A, O and C lie on one straight line. What is the value of x?',
        visual: onLine(s1, [{ from: 0, to: 1, expr: lin(a, b1) }, { from: 1, to: 2, expr: lin(c, b2) }]),
      };
    }
    return anglesFigureDraft(rng, 'easy');
  }

  // x-vertical: vertical angles (a·x + b1)° and (c·x + b2)° are equal; find x.
  for (let tries = 0; tries < 40; tries++) {
    const x = int(rng, 8, 25);
    const a = int(rng, 2, 4);
    const c = int(rng, 1, a - 1);
    const b1 = int(rng, 1, 15);
    const s = a * x + b1;
    const b2 = s - c * x;
    if (b2 < 1 || b2 > 90 || s < 25 || s > 155) continue;
    return {
      eq: `xvert ${a},${b1},${c},${b2}`,
      answer: String(x),
      wrongs: num(x, [x + 4, x - 4, s - b1, Math.round((s + b2) / (a + c)), x + 10]),
      ar: 'في الشكل المجاور، المستقيمان AC و BD يتقاطعان في النقطة O. ما قيمة x؟',
      en: 'In the figure, lines AC and BD cross at O. What is the value of x?',
      visual: crossing(int(rng, 8, 40), s, [{ from: 0, to: 1, expr: lin(a, b1) }, { from: 2, to: 3, expr: lin(c, b2) }]),
    };
  }
  return anglesFigureDraft(rng, 'easy');
}
```

- [ ] **Step 4: Run the new test**

Run: `cd lib/math-practice && node --experimental-strip-types --test src/__tests__/anglesFigure.test.ts 2>&1 | tail -25`
Expected: PASS. Typical failures and what they mean: a figure the gate refuses (usually a ray pair closer than 15°, or `alpha + theta + 180` wrapping past 360 — `crossing` already takes `% 360` for D only; if A→B→C wrap fails, take `% 360` on `alpha + 180` too), `wrongs` containing the answer (`wrongsFrom` filter), or `\d` in a stem (the stems above carry none).

- [ ] **Step 5: Wire it into the lesson's generator**

In `lib/math-practice/src/geometry.ts` add `import { anglesFigureDraft } from './anglesFigure.ts';` and, as the first statement of the `complement` generator body (before `const k = pick(rng, …)`):

```ts
  // Half the draws are about a figure: the givens are in the drawing and the unknown is a letter on it.
  if (rng() < (diff === 'easy' ? 0.4 : 0.5)) return anglesFigureDraft(rng, diff);
```
Note the generator's fallback calls (`complement.make({ rng, diff, grade: 7 })`) re-enter it; that is fine — they draw again.

- [ ] **Step 6: Update the existing lesson test**

In `lib/math-practice/src/__tests__/geometry.test.ts`, the loop `for (const item of draws('angle_relations')) {` (≈ line 349) reads stems with `nums(...)`; a figure item has no numbers. Add as the first statement of that loop body:

```ts
      if (item.visual) { saw('angle_relations', 'figure'); continue; }
```
and in the `want` table (≈ line 413) change `angle_relations: 4` to `angle_relations: 5` (difference, supplement of complement, x, other angle — plus `figure`).
Also add to the same file one test beside it:

```ts
  it('«العلاقات بين الزوايا» draws figure questions, every figure gated and its key matching it', () => {
    const figs = draws('angle_relations').filter(i => i.visual);
    assert.ok(figs.length > 60, `figure items: ${figs.length}`);
    for (const item of figs) {
      assert.deepEqual(resolveFigure(item.visual), item.visual, item.promptAr);
      assert.equal(figureAnswerAgrees(item.visual!, item.answer), true, item.promptAr);
      assert.ok(!('check' in item), 'a computed item never carries a check');
    }
  });
```
with `import { figureAnswerAgrees, resolveFigure } from '@workspace/figure';` at the top.

- [ ] **Step 7: Run the whole package and the lesson's repeat-rate tests**

Run: `cd lib/math-practice && pnpm test 2>&1 | tail -25 && pnpm typecheck`
Expected: PASS. If a test about stem variety / "same sentence, different numbers" (`stemFrame`) now flags the angles lesson, read it before touching it: the stem is deliberately constant and the figure carries the numbers (Task 4's `figureKey` is the dedupe). A test that reads `item.promptAr` for numbers (`nums(...)`) on an item with `visual` is the same case as Step 6.

- [ ] **Step 8: Commit**

```bash
git add lib/math-practice/src/anglesFigure.ts lib/math-practice/src/geometry.ts lib/math-practice/src/__tests__/anglesFigure.test.ts lib/math-practice/src/__tests__/geometry.test.ts
git diff --cached --stat
git commit -m "math-practice: figure questions for «العلاقات بين الزوايا»"
```

---

### Task 6: A worksheet or quiz question carries `visual`; edits drop it

**Files:**
- Modify: `artifacts/mobile/services/ai/AIService.ts` (`WorksheetQuestion` ~line 297, `QuizQuestion` ~line 360), `artifacts/mobile/services/ai/generators.ts` (`WQ` ~line 80, `bankMark` ~line 90), `artifacts/mobile/services/worksheetEdits.ts`, `artifacts/mobile/services/quizEdits.ts`
- Test: `artifacts/mobile/services/__tests__/questionVisual.test.ts`

**Interfaces:**
- Consumes: `Figure`, `resolveFigure`, `figureAnswerAgrees`; `PracticeWQ.visual` (Task 4); the existing `generateWorksheet`/`generateQuiz` entry points and `applyWorksheetQuestionEdit` / `applyWorksheetOptionEdit` / `applyWorksheetAnswerEdit` / the quiz equivalents in `quizEdits.ts`.
- Produces: `WorksheetQuestion.visual?: Figure`, `QuizQuestion.visual?: Figure`; a bank question taken for a worksheet or quiz keeps its `visual`; any edit to text, options or answer removes it; a points-only edit keeps it.

- [ ] **Step 1: Read the three places this touches**

Run: `grep -n "fromBank" artifacts/mobile/services/ai/generators.ts` and read each site that builds a `WorksheetQuestion`/`QuizQuestion` from a `WQ`. `withoutSteps` spreads (`{ steps, ...rest }`), so a worksheet question already keeps unknown `WQ` fields once `WQ` declares `visual`; the quiz factories copy field by field and spread `...bankMark(q)`, so `bankMark` is the one place to extend. Then read `artifacts/mobile/services/quizEdits.ts` in full (it is short) and note its three edit functions (text / option / answer), which this task changes.

- [ ] **Step 2: Write the failing tests**

Create `artifacts/mobile/services/__tests__/questionVisual.test.ts`. Copy the **request object and call pattern from `services/__tests__/worksheetCount.test.ts`** (the existing worksheet-generation test; use its helper for building a `WorksheetRequest`, for the Grade 7 lesson set the `topic` to «العلاقات بين الزوايا», `subject` to the maths subject name the other tests use, and `grade` to the Grade 7 label) and the quiz equivalent from `quizCount.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAnswerAgrees, resolveFigure, type Figure } from '@workspace/figure';
// …the generation imports and request builders copied from worksheetCount.test.ts / quizCount.test.ts…
import { applyWorksheetAnswerEdit, applyWorksheetOptionEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import { applyAnswerEdit, applyOptionEdit, applyTextEdit } from '../quizEdits.ts'; // names as exported there; adjust to the real ones read in Step 1

const FIG = resolveFigure({
  kind: 'angles', vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
})!;

describe('a generated worksheet on «العلاقات بين الزوايا»', () => {
  it('carries figures, each gated and agreeing with the key', async () => {
    // generate 5 papers of 12 questions so a half-figure bank must show some
    const figured: { q: any; key: string }[] = [];
    for (let i = 0; i < 5; i++) {
      const ws = await generateAnglesWorksheet(12); // = the call pattern from worksheetCount.test.ts
      let n = 1;
      for (const sec of ws.sections) for (const q of sec.questions) {
        const key = ws.answerKey.find(k => k.num === n)?.answer ?? '';
        if (q.visual) figured.push({ q, key });
        n++;
      }
    }
    assert.ok(figured.length >= 10, `figured questions: ${figured.length}`);
    for (const { q, key } of figured) {
      assert.deepEqual(resolveFigure(q.visual), q.visual);
      assert.equal(figureAnswerAgrees(q.visual as Figure, key), true, `${q.text} → ${key}`);
      assert.equal(q.fromBank, true);
    }
  });
});

describe('a generated quiz on «العلاقات بين الزوايا»', () => {
  it('carries figures through the quiz factories', async () => {
    let figured = 0;
    for (let i = 0; i < 5; i++) {
      const quiz = await generateAnglesQuiz(10); // = the call pattern from quizCount.test.ts
      for (const q of quiz.questions) {
        if (!q.visual) continue;
        figured++;
        assert.deepEqual(resolveFigure(q.visual), q.visual);
        assert.equal(figureAnswerAgrees(q.visual as Figure, q.correctAnswer), true, `${q.text} → ${q.correctAnswer}`);
      }
    }
    assert.ok(figured >= 8, `figured quiz questions: ${figured}`);
  });
});

describe('an edit drops the drawing', () => {
  const ws = () => ({
    title: 't', instructions: '',
    sections: [{ title: 's', questions: [{ text: 'في الشكل المجاور، ما قياس BOC؟', options: ['130°', '50°', '40°'], points: 1, visual: FIG }] }],
    answerKey: [{ num: 1, answer: '130°' }],
  }) as any;
  const visualOf = (w: any) => w.sections[0].questions[0].visual;

  it('worksheet: new text, a changed option and a changed answer each remove it', () => {
    assert.equal(visualOf(applyWorksheetQuestionEdit(ws(), 0, 0, { text: 'سؤال آخر' })), undefined);
    assert.equal(visualOf(applyWorksheetOptionEdit(ws(), 0, 0, 1, '60°')), undefined);
    assert.equal(visualOf(applyWorksheetAnswerEdit(ws(), 0, 0, '40°')), undefined);
  });
  it('worksheet: a points-only edit keeps it', () => {
    assert.deepEqual(visualOf(applyWorksheetQuestionEdit(ws(), 0, 0, { points: 3 })), FIG);
  });
  it('quiz: text, option and answer edits remove it; points keep it', () => {
    // build a one-question quiz with `visual` and run each of the three quizEdits functions as read in Step 1
  });
});
```
Fill the quiz-edit test and the two `generateAngles…` helpers with the real function names and signatures you read in Step 1 — **the test must exercise the real generators, not a stub**.

- [ ] **Step 3: Run to verify failure**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/questionVisual.test.ts 2>&1 | tail -20`
Expected: FAIL (figured questions 0; edits keep `visual`).

- [ ] **Step 4: Implement**

`AIService.ts`: add `import type { Figure } from '@workspace/figure';` near the other imports and a field to both interfaces:

```ts
  /**
   * A drawing the question is about (angles today). Not the book picture a teacher attaches
   * (`figure`): this one is built from the same numbers as the answer, gated by `resolveFigure`
   * wherever it is stored or read, and dropped when the question's text, options or key is edited.
   */
  visual?: Figure;
```

`generators.ts`: add `visual?: Figure;` to `WQ` (import `Figure` type) and replace `bankMark` with

```ts
/** Carries a bank item's mark — and its drawing — onto a quiz question, which copies fields one by one. */
const bankMark = (q: WQ): { fromBank?: true; visual?: Figure } => ({
  ...(q.fromBank ? { fromBank: true as const } : {}),
  ...(q.visual ? { visual: q.visual } : {}),
});
```
Then walk every site from Step 1 that builds a worksheet question from a `WQ` **field by field** (not by spread) and add `...(q.visual ? { visual: q.visual } : {})` beside its `fromBank`; sites that spread need no change.

`worksheetEdits.ts`: add beside `withoutFormat`

```ts
/** The same question without its drawing: a drawing made for one wording and one key may not fit an edited one. */
const withoutVisual = ({ visual: _visual, ...rest }: WorksheetQuestion): WorksheetQuestion => rest;
```
then: in `applyWorksheetQuestionEdit`, `'text' in patch ? withoutVisual(withoutFormat(f.question)) : f.question`; in `applyWorksheetOptionEdit`, `question: { ...withoutVisual(f.question), options }`; in `applyWorksheetAnswerEdit`, `question: withoutVisual(f.question.format?.kind === 'graph' ? f.question : withoutFormat(f.question))`.

`quizEdits.ts`: the same helper typed for `QuizQuestion`, applied in the text, option and answer edit functions, leaving a points-only edit untouched.

- [ ] **Step 5: Run the tests**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/questionVisual.test.ts 2>&1 | tail -20 && pnpm run typecheck 2>&1 | tail -10`
Expected: PASS and clean. If `figured` is below the threshold, the bank draw is not reaching the lesson: check `isMathContext` for the topic and that `tryMathPractice` returns `{ ...item, fromBank: true }` with `visual` (Task 4).

- [ ] **Step 6: Run the whole mobile suite (minutes, silent until done)**

Run: `cd artifacts/mobile && pnpm test 2>&1 | tail -30`
Expected: PASS. A failure in a test that counts or compares stems on this lesson is expected only if it reads figure items as ordinary ones — fix the test the way Task 5 Step 6 did, with a one-line reason; do not weaken it for other lessons.

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/services/ai/AIService.ts artifacts/mobile/services/ai/generators.ts artifacts/mobile/services/worksheetEdits.ts artifacts/mobile/services/quizEdits.ts artifacts/mobile/services/__tests__/questionVisual.test.ts
git diff --cached --stat
git commit -m "mobile: worksheet and quiz questions carry a drawing; an edit drops it"
```

---

### Task 7: Print, text export and the two screens

**Files:**
- Modify: `artifacts/mobile/services/exportHtml.ts` (`buildWorksheetHTML` card ~line 612; `buildQuizHTML` card ~line 735; the `<style>` block), `artifacts/mobile/services/exportText.ts` (~line 123 and the quiz equivalent), `artifacts/mobile/app/ai-tools/worksheet.tsx` (~line 1243), `artifacts/mobile/app/ai-tools/quiz.tsx`
- Test: `artifacts/mobile/services/__tests__/exportVisual.test.ts`

**Interfaces:**
- Consumes: `figureSvg`, `figureAltText`, `resolveFigure` from `@workspace/figure`; `DrawnFigure` (Task 3).
- Produces: `questionVisualHTML(visual: unknown, isAr: boolean): string` exported from `exportHtml.ts`, an empty string when there is no gated figure.

- [ ] **Step 1: Write the failing test**

`exportHtml.ts` is imported by tests already (find one: `grep -ln "exportHtml" artifacts/mobile/services/__tests__/*.ts | head -3` and copy its import style and how it builds a `WorksheetOutput`/`QuizOutput`).

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure } from '@workspace/figure';
import { buildQuizHTML, buildWorksheetHTML, questionVisualHTML } from '../exportHtml.ts';
import { buildWorksheetText } from '../exportText.ts'; // the real export names, as the other export tests import them

const FIG = resolveFigure({
  kind: 'angles', vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
})!;

describe('questionVisualHTML', () => {
  it('is an inline svg inside a .q-visual wrapper', () => {
    const html = questionVisualHTML(FIG, true);
    assert.match(html, /^<div class="q-visual">\s*<svg /);
    assert.match(html, /<\/svg>\s*<\/div>$/);
  });
  it('re-gates: an invalid figure prints nothing, not a broken picture', () => {
    assert.equal(questionVisualHTML({ kind: 'angles', rays: [], arcs: [] }, true), '');
    assert.equal(questionVisualHTML(undefined, true), '');
    assert.equal(questionVisualHTML('<script>alert(1)</script>', true), '');
  });
});

describe('a worksheet and a quiz with a drawing', () => {
  it('worksheet print puts the drawing between the question and its options', () => {
    // build a one-question worksheet with options and `visual: FIG` (shape as in the existing export tests)
    // assert html.indexOf('class="q-text') < html.indexOf('class="q-visual"') < html.indexOf(first option)
  });
  it('quiz print puts the drawing between the question and its options', () => { /* same for buildQuizHTML */ });
  it('the text export names the drawing in words and never states the unknown', () => {
    // buildWorksheetText(...) contains figureAltText(FIG,'ar') once and not "130"
  });
});
```
Flesh the three `it` bodies out against the real builders' signatures (read `buildWorksheetHTML(ws, title, meta, isAr, figures, includeAnswers, style)`'s call in an existing test); they must assert the ordering by `indexOf`, as stated.

- [ ] **Step 2: Run to verify failure**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/exportVisual.test.ts 2>&1 | tail -15`
Expected: FAIL — `questionVisualHTML` is not exported.

- [ ] **Step 3: Implement the export**

In `exportHtml.ts` import `figureSvg`, `resolveFigure` from `@workspace/figure` and add next to `questionFigureHTML`:

```ts
/**
 * A drawing a question carries, as a standalone SVG: gated again here, because a saved paper is read
 * directly. The size is a print size; the SVG scales with its box (`.q-visual svg`).
 */
export function questionVisualHTML(visual: unknown, isAr: boolean): string {
  const figure = resolveFigure(visual);
  return figure ? `<div class="q-visual">${figureSvg(figure, { lang: isAr ? 'ar' : 'en', width: 300, height: 200 })}</div>` : '';
}
```
Worksheet card: change `` `${questionFigureHTML(q.figure)}${fmt ? formatBodyHTML(fmt, isAr) : options}${room}` `` to `` `${questionFigureHTML(q.figure)}${questionVisualHTML(q.visual, isAr)}${fmt ? formatBodyHTML(fmt, isAr) : options}${room}` ``. Quiz card: put `${questionVisualHTML(q.visual, isAr)}` on the line before `${options}${room}`. Find the stylesheet (`grep -n "\.q-card" artifacts/mobile/services/exportHtml.ts | head -3`) and add beside `.q-card` rules:

```css
.q-visual{margin:8px 0;text-align:center;break-inside:avoid}
.q-visual svg{max-width:100%;height:auto}
```
(match the quoting/escaping of the surrounding CSS string).

`exportText.ts`: import `figureAltText`, `resolveFigure` and after the `if (q.figure) …` line add

```ts
      const drawn = resolveFigure(q.visual);
      if (drawn) lines.push(`   [${isAr ? 'رسم' : 'Drawing'}: ${figureAltText(drawn, isAr ? 'ar' : 'en')}]`);
```
and the equivalent for the quiz text export.

- [ ] **Step 4: Screens**

`worksheet.tsx`: import `{ DrawnFigure } from '@/components/ui/QuestionVisual'` and, directly above `{q.figure ? (` at ~line 1243, add

```tsx
                    {q.visual ? <DrawnFigure figure={q.visual} lang={outLang} /> : null}
```
where `outLang` is whatever `'ar' | 'en'` variable the screen already passes to its export (`isAr ? 'ar' : 'en'` — `grep -n "buildWorksheetHTML" artifacts/mobile/app/ai-tools/worksheet.tsx` shows the argument; reuse it, do not invent a new language state). `quiz.tsx`: the same, between the question text editor and the options list.

- [ ] **Step 5: Run the tests, typecheck, and the bundle-size ceiling**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/exportVisual.test.ts 2>&1 | tail -15 && pnpm run typecheck 2>&1 | tail -10`
Expected: PASS and clean. (`check-web-bundle-size.mjs` runs in Task 9 with the web build; the new code is a few KB.)

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/exportHtml.ts artifacts/mobile/services/exportText.ts artifacts/mobile/app/ai-tools/worksheet.tsx artifacts/mobile/app/ai-tools/quiz.tsx artifacts/mobile/services/__tests__/exportVisual.test.ts
git diff --cached --stat
git commit -m "mobile: print and show a question's drawing"
```

---

### Task 8: The live path — prompt, gating, and the exam a worksheet becomes

**Files:**
- Modify: `artifacts/api-server/src/lib/figurePrompt.ts`, `artifacts/api-server/src/lib/prompts.ts` (`worksheetPromptAr/En` ~466/512, `quizPromptAr/En` ~612/648), `artifacts/api-server/src/lib/generationShape.ts` (`sanitizeWorksheetExtras` ~615), `artifacts/api-server/src/modules/assessment/fromWorksheet.ts` (`WorksheetInput`, `convertWorksheet`), `artifacts/api-server/src/modules/assessment/worksheetRequest.ts` (~line 104)
- Test: `artifacts/api-server/src/lib/__tests__/anglesFigurePrompt.test.ts`, `artifacts/api-server/src/lib/__tests__/visualSanitize.test.ts`, `artifacts/api-server/src/modules/assessment/__tests__/fromWorksheetVisual.test.ts`

**Interfaces:**
- Consumes: `FIGURE_LIMITS`, `resolveFigure`, `figureAnswerAgrees`, `Figure` from `@workspace/figure`; `sanitizeWorksheetExtras(kind, parsed)` as it is.
- Produces: `anglesFormatEn(): string`, `anglesFormatAr(): string` (exported from `figurePrompt.ts`); worksheet/quiz prompts for a maths request include the clause; `sanitizeWorksheetExtras` returns questions whose `visual` is the gated figure or absent; `convertWorksheet` puts a gated `visual` on the exam question `body`.

- [ ] **Step 1: Write the failing tests**

`anglesFigurePrompt.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import { anglesFormatAr, anglesFormatEn, ANGLES_EXAMPLES } from "../figurePrompt.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";

describe("the angles format the model is told", () => {
  it("every example passes the gate unchanged", () => {
    for (const ex of ANGLES_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
    }
  });
  it("its numbers come from FIGURE_LIMITS, in both languages", () => {
    for (const text of [anglesFormatAr(), anglesFormatEn()]) {
      for (const n of [L.minRays, L.maxRays, L.maxArcs, L.minRaySep, L.maxCoefficient, L.maxConstant]) assert.ok(text.includes(String(n)), `${n} in «${text.slice(0, 60)}…»`);
    }
  });
  it("tells the model the unknown carries no value and the figure is to scale", () => {
    assert.match(anglesFormatEn(), /no value|never a value/i);
    assert.match(anglesFormatAr(), /لا قيمة|ليس لها قيمة|دون قيمة/);
  });
  it("is in a maths worksheet and quiz prompt, and not in another subject's", () => {
    const maths = { subject: "الرياضيات", grade: "السابع", topic: "العلاقات بين الزوايا", numQuestions: 8 };
    const arabicLang = { subject: "اللغة العربية", grade: "السابع", topic: "الإملاء", numQuestions: 8 };
    for (const f of [worksheetPromptAr, quizPromptAr]) {
      assert.ok(f(maths).includes('"angles"'), f.name);
      assert.ok(!f(arabicLang).includes('"angles"'), f.name);
    }
    const mathsEn = { subject: "Mathematics", grade: "Grade 7", topic: "Angle relations", numQuestions: 8 };
    for (const f of [worksheetPromptEn, quizPromptEn]) assert.ok(f(mathsEn).includes('"angles"'), f.name);
  });
});
```

`visualSanitize.test.ts` (use the real shapes; a worksheet is `{ sections: [{ questions: [...] }], answerKey: [{ num, answer }] }`, a quiz `{ questions: [...] }` with `correctAnswer`):

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sanitizeWorksheetExtras } from "../generationShape.ts";

const GOOD = { kind: "angles", vertex: "O", rays: [{ deg: 0, label: "A" }, { deg: 50, label: "B" }, { deg: 180, label: "C" }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: "x" }] };
const ws = (visual: unknown, answer = "130°") => ({
  title: "t", instructions: "",
  sections: [{ questions: [{ text: "ما قياس BOC؟", points: 1, visual }, { text: "سؤال بلا رسم", points: 1 }] }],
  answerKey: [{ num: 1, answer }, { num: 2, answer: "5" }],
});

describe("sanitizeWorksheetExtras and a question's drawing", () => {
  it("keeps a gated figure, as the gate rebuilt it (unknown fields are dropped)", () => {
    const out: any = sanitizeWorksheetExtras("worksheet", ws({ ...GOOD, note: "x = 130" }));
    assert.deepEqual(out.sections[0].questions[0].visual, GOOD);
  });
  it("removes a figure outside the gate and keeps the question", () => {
    for (const bad of [{ ...GOOD, arcs: [{ from: 1, to: 2, unknown: "130" }] }, { kind: "svg", markup: "<svg/>" }, "rays", 5, []]) {
      const out: any = sanitizeWorksheetExtras("worksheet", ws(bad));
      assert.equal(out.sections[0].questions[0].text, "ما قياس BOC؟");
      assert.ok(!("visual" in out.sections[0].questions[0]), JSON.stringify(bad));
    }
  });
  it("removes a figure whose answer is a number the figure cannot produce, keeps it when the key is words", () => {
    const wrong: any = sanitizeWorksheetExtras("worksheet", ws(GOOD, "77"));
    assert.ok(!("visual" in wrong.sections[0].questions[0]));
    const words: any = sanitizeWorksheetExtras("worksheet", ws(GOOD, "زاويتان متكاملتان"));
    assert.deepEqual(words.sections[0].questions[0].visual, GOOD);
  });
  it("homework and quiz are gated the same way", () => {
    const hw: any = sanitizeWorksheetExtras("homework", ws({ kind: "nope" }));
    assert.ok(!("visual" in hw.sections[0].questions[0]));
    const quiz: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "130°", points: 1, visual: GOOD }, { id: "2", type: "short_answer", text: "q", correctAnswer: "77", points: 1, visual: GOOD }] });
    assert.deepEqual(quiz.questions[0].visual, GOOD);
    assert.ok(!("visual" in quiz.questions[1]));
  });
  it("is a no-op for other kinds", () => {
    const lessonPlan = { visual: GOOD };
    assert.equal(sanitizeWorksheetExtras("lesson-plan" as any, lessonPlan), lessonPlan);
  });
});
```

`fromWorksheetVisual.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { convertWorksheet } from "../fromWorksheet.ts";

const GOOD = { kind: "angles", vertex: "O", rays: [{ deg: 0, label: "A" }, { deg: 50, label: "B" }, { deg: 180, label: "C" }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: "x" }] };
const sheet = (visual: unknown) => ({
  sections: [{ questions: [{ text: "ما قياس BOC؟", points: 2, options: ["130°", "50°", "40°"], visual }] }],
  answerKey: [{ num: 1, answer: "130°" }],
});

describe("an assigned worksheet's drawing", () => {
  it("rides on the exam question's body.visual, gated", () => {
    const r = convertWorksheet(sheet(GOOD) as any, "ar");
    assert.ok(r.ok);
    assert.deepEqual((r as any).questions[0].body.visual, GOOD);
  });
  it("is dropped, with the question kept, when it fails the gate", () => {
    const r = convertWorksheet(sheet({ kind: "angles", rays: [], arcs: [] }) as any, "ar");
    assert.ok(r.ok);
    assert.ok(!("visual" in (r as any).questions[0].body));
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `cd artifacts/api-server && pnpm build 2>&1 | tail -3 && node --experimental-strip-types --test src/lib/__tests__/anglesFigurePrompt.test.ts src/lib/__tests__/visualSanitize.test.ts src/modules/assessment/__tests__/fromWorksheetVisual.test.ts 2>&1 | tail -20`
(Match the package's own test command in `artifacts/api-server/package.json` if it needs flags.)
Expected: FAIL.

- [ ] **Step 3: The prompt format**

In `figurePrompt.ts` add (leave `figureFormatEn/Ar` and its examples exactly as they are — lesson prompts pin them):

```ts
export const ANGLES_EXAMPLES = [
  '{"kind":"angles","vertex":"O","rays":[{"deg":0,"label":"A"},{"deg":50,"label":"B"},{"deg":180,"label":"C"}],"arcs":[{"from":0,"to":1,"given":50},{"from":1,"to":2,"unknown":"x"}]}',
  '{"kind":"angles","vertex":"O","rays":[{"deg":20,"label":"A"},{"deg":130,"label":"B"},{"deg":200,"label":"C"},{"deg":310,"label":"D"}],"arcs":[{"from":0,"to":1,"given":110},{"from":1,"to":2,"unknown":"x"}]}',
  '{"kind":"angles","vertex":"O","rays":[{"deg":0,"label":"A"},{"deg":50,"label":"B"},{"deg":180,"label":"C"}],"arcs":[{"from":0,"to":1,"expr":"3x+5"},{"from":1,"to":2,"expr":"x+115"}]}',
];

export function anglesFormatEn(): string {
  return [
    'A question about angles at one point may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"angles","vertex":"O" (optional label),"rays":[{"deg","label"}] (${L.minRays} to ${L.maxRays} rays from the vertex; deg is a whole number 0-359, counter-clockwise from the right; two rays 180 apart make a straight line; any two rays at least ${L.minRaySep} apart),"arcs":[{"from","to", ONE mark}] (1 to ${L.maxArcs} arcs; from and to are ray indices; the arc runs counter-clockwise from the first ray to the second, spans ${L.minRaySep} to 180 and has no other ray inside it — except a right-angle mark)}.`,
    'The ONE mark of an arc is exactly one of: "given": the measure in whole degrees (it MUST equal the drawn angle: the drawing is to scale), "expr": a linear expression in x such as "3x+5" or "x-10" (coefficient 1 to ' + L.maxCoefficient + ', constant at most ' + L.maxConstant + '; every expression must solve to the same whole x), "unknown": a letter or "?" the student solves for, or "right": true (a 90 degree arc).',
    'An unknown has no value: never put a number, a measure or an expression in "unknown", and never give the unknown arc "given" or "expr". The drawing is shown to the student and must not give the answer away; the number you want them to find is the arc you mark "unknown" (or the x of the expressions), and your answer key must be that number.',
    'A label is 1 to 3 letters, optionally followed by one digit or a prime (A, B, O, C1). Never reuse a label.',
    'Examples:',
    ...ANGLES_EXAMPLES,
  ].join('\n');
}

export function anglesFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن زوايا عند نقطة واحدة رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"angles","vertex":"O" (وسم اختياري),"rays":[{"deg","label"}] (من ${L.minRays} إلى ${L.maxRays} أشعة من الرأس؛ deg عدد صحيح من 0 إلى 359 عكس اتجاه عقارب الساعة ابتداءً من اليمين؛ شعاعان بينهما 180 يكوّنان مستقيمًا؛ وبين كل شعاعين ${L.minRaySep} على الأقل),"arcs":[{"from","to", علامة واحدة}] (من 1 إلى ${L.maxArcs} أقواس؛ from و to رقما شعاعين؛ يمتد القوس عكس عقارب الساعة من الشعاع الأول إلى الثاني ومقداره من ${L.minRaySep} إلى 180 ولا يقع بينهما شعاع آخر، إلا علامة الزاوية القائمة)}.`,
    `علامة القوس الواحدة هي واحدة بالضبط من: "given" قياس الزاوية بدرجات صحيحة (ويجب أن يساوي الزاوية المرسومة لأن الرسم بمقياس)، أو "expr" مقدار خطي بدلالة x مثل "3x+5" أو "x-10" (المعامل من 1 إلى ${L.maxCoefficient} والثابت ${L.maxConstant} على الأكثر؛ ويجب أن تعطي كل المقادير قيمة x صحيحة واحدة)، أو "unknown" حرف أو "?" يطلب السؤال إيجاده، أو "right": true (قوس قياسه 90).`,
    'لا قيمة للمجهول: لا تكتب في "unknown" رقمًا أو قياسًا أو مقدارًا، ولا تعطِ القوس المجهول "given" أو "expr". الرسم يُعرض على الطالب ويجب ألّا يكشف الإجابة؛ والعدد المطلوب هو قياس القوس المعلَّم "unknown" (أو قيمة x في المقادير)، ويجب أن يكون مفتاح الإجابة هذا العدد نفسه.',
    'الوسم من 1 إلى 3 أحرف ويجوز أن يليها رقم واحد أو شرطة عليا (A، B، O، C1)، ولا يُستعمل وسم مرتين.',
    'أمثلة:',
    ...ANGLES_EXAMPLES,
  ].join('\n');
}
```

In `prompts.ts` add near the worksheet prompts (and import `anglesFormatAr`/`anglesFormatEn`):

```ts
/** Maths requests only: the drawing clause is for questions about a figure, so no other subject is told of it. */
const isMathsRequest = (b: { subject?: unknown }): boolean => /math|رياضيات/i.test(String(b.subject ?? ""));
```
and in each of the four builders append the clause after the existing `firstGradeClause…` call, inside the template literal:
`${isMathsRequest(b) ? `\n${anglesFormatAr()}` : ""}` (and `anglesFormatEn()` for the English builders). Place it before the line that starts `أعد JSON بالشكل الآتي` / `Return JSON in this exact shape`.

- [ ] **Step 4: Gate in `sanitizeWorksheetExtras`**

In `generationShape.ts` add `import { figureAnswerAgrees, resolveFigure } from "@workspace/figure";` and a helper above the function:

```ts
/**
 * A question's drawing is kept only as the gate rebuilds it, and only if a bare-number key fits it.
 * A refused drawing removes the drawing, never the question; the model's other fields are untouched.
 * This runs before anything is stored or pooled, so a bad figure never reaches another teacher.
 */
function gatedVisual(q: unknown, answer: unknown): unknown {
  if (q === null || typeof q !== "object" || Array.isArray(q) || !("visual" in q)) return q;
  const { visual, ...rest } = q as Record<string, unknown>;
  const figure = resolveFigure(visual);
  if (!figure) return rest;
  if (typeof answer === "string" && !figureAnswerAgrees(figure, answer)) return rest;
  return { ...rest, visual: figure };
}
```
In the quiz branch: `out.questions = (unmarked(out.questions) as unknown[]).map(q => gatedVisual(q, (q as Record<string, unknown> | null)?.correctAnswer))` (guard `Array.isArray`). In the worksheet branch, after `unmarked(...)`, number the questions across sections and look up `answerKey`:

```ts
  const key = Array.isArray(out.answerKey) ? (out.answerKey as { num?: unknown; answer?: unknown }[]) : [];
  let num = 0;
  const withKey = (qs: unknown): unknown =>
    Array.isArray(qs) ? qs.map(q => { num += 1; return gatedVisual(q, key.find(k => k.num === num)?.answer); }) : qs;
```
and use `withKey(unmarked(...))` for each section's `questions`. (A model that numbers the key differently from reading order simply gets the answer check skipped for a mismatching row — the gate still runs.)

- [ ] **Step 5: `fromWorksheet` and `worksheetRequest`**

`fromWorksheet.ts`: add `visual?: unknown;` to the `WorksheetInput` question type (beside `figure?`), import `resolveFigure`, and extend `withFigure`:

```ts
    const visual = resolveFigure((q as { visual?: unknown }).visual);
    const withFigure = (body: Record<string, unknown>) => ({ ...body, ...(figure ? { figure } : {}), ...(visual ? { visual } : {}) });
```
`worksheetRequest.ts` (~line 104, where `figure` is parsed from the request): carry the raw `visual` through — `...(isObject(q["visual"]) ? { visual: q["visual"] } : {})` — the gate in `convertWorksheet` is the check; the parser never trusts it.

- [ ] **Step 6: Run the tests, the full api-server suite, typecheck**

Run: `cd artifacts/api-server && pnpm build 2>&1 | tail -3 && pnpm test 2>&1 | tail -30 && cd ../.. && pnpm run typecheck 2>&1 | tail -10`
Expected: PASS. Prompt-pin tests (`llmGeneratorPromptPin`, `difficultyPrompts`, `firstGrade…`) must be unchanged; if a worksheet/quiz prompt pin fails, the pin is the contract for a **non-maths** request or for a request without `subject`: confirm the clause is conditional on `isMathsRequest` and re-run before touching a pin.

- [ ] **Step 7: Commit**

```bash
git add artifacts/api-server/src/lib/figurePrompt.ts artifacts/api-server/src/lib/prompts.ts artifacts/api-server/src/lib/generationShape.ts artifacts/api-server/src/modules/assessment/fromWorksheet.ts artifacts/api-server/src/modules/assessment/worksheetRequest.ts artifacts/api-server/src/lib/__tests__/anglesFigurePrompt.test.ts artifacts/api-server/src/lib/__tests__/visualSanitize.test.ts artifacts/api-server/src/modules/assessment/__tests__/fromWorksheetVisual.test.ts
git diff --cached --stat
git commit -m "api: describe, gate and carry a question's angle drawing"
```

---

### Task 9: «ما الجديد», write-up, verification

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/i18n.ts`, `docs/status-log.md` (top)
- Test: `artifacts/mobile/services/__tests__/whatsNew.test.ts` (existing — it checks keys, date and route; no new test file)

**Interfaces:**
- Consumes: everything above.
- Produces: the shipped entry `question-figures-angles`; the PR write-up.

- [ ] **Step 1: The entry**

Read the top entry of `WHATS_NEW` and the matching `titleKey`/`bodyKey` pair in `i18n.ts` (`grep -n "tour-replay" artifacts/mobile/services/whatsNew.ts` and open both) and copy its shape exactly. Add above it, dated the day the PR merges (today's date if it merges today; **a future date stays hidden until it comes, so set it to the merge day**):

```ts
  {
    id: 'question-figures-angles',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresAnglesTitle',
    bodyKey: 'whatsNewFiguresAnglesBody',
    route: '/ai-tools/worksheet',
  },
```
and in `i18n.ts`, in both the Arabic and English tables (the keys must exist in both — `i18n.ts`'s own test fails a missing one):

- ar title: «رسومات الزوايا في أوراق العمل والاختبارات»
- ar body: «أوراق العمل والاختبارات في درس «العلاقات بين الزوايا» تحمل الآن رسمًا للزوايا بقياساتها المعطاة، ويظهر الرسم على الشاشة وفي الطباعة. القياس المجهول يُرمز له بحرف فقط. وإذا عدّلت نص السؤال أو خياراته أو إجابته فسيُحذف رسمه.»
- en title: «Angle drawings in worksheets and quizzes»
- en body: «Worksheets and quizzes for «Angle relations» now carry a drawing of the angles with their given measures, on screen and in print. The unknown angle is marked with a letter only. If you edit a question's text, options or answer, its drawing is removed.»

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/whatsNew.test.ts services/__tests__/i18n*.test.ts 2>&1 | tail -15`
Expected: PASS. Then invoke the `arabic-copy-reviewer` skill on the two Arabic strings and apply its corrections with the Edit tool.

- [ ] **Step 2: Whole-repo checks, the ones CI runs**

```bash
pnpm run typecheck
cd lib/figure && pnpm test && cd ../math-practice && pnpm test
cd ../../artifacts/api-server && pnpm build && pnpm test
cd ../mobile && pnpm test        # silent for minutes; that is not a hang
cd ../../lib/curriculum && pnpm test && pnpm run verify
cd ../../artifacts/math-verifier && python -X utf8 test_equations.py
```
Expected: all PASS. (The verifier and curriculum are untouched, but CI runs them.) Record any failure with its output; do not claim green without having seen it.

- [ ] **Step 3: Web build and bundle ceiling**

Run: `cd artifacts/mobile && EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web 2>&1 | tail -5 && node ../../scripts/check-web-bundle-size.mjs 2>&1 | tail -5`
Expected: under 23 MiB, no `\u06xx` escape failure. (Match the invocation in `.github/workflows/e2e.yml` if the script takes arguments.)

- [ ] **Step 4: Look at it in the app (the spec says tests cannot judge a drawing)**

Run `pnpm run dev:mobile:web` (do **not** use `CI=1`), open the worksheet tool, pick Grade 7 → «العلاقات بين الزوايا», generate with 8 questions (DEMO mode serves the offline bank, which is the path Task 5 changed). With Playwright (`require('playwright')`, `deviceScaleFactor: 2`) screenshot: Arabic/RTL, English/LTR, light and dark, phone width (390) and desktop (1280). Read each PNG with the Read tool and check: the drawing sits under its question and above the options; the Arabic measure reads «٥٠°» (not «°٥٠»); no letter sits on a ray; the dark card still shows the rays and arcs. Then use the screen's export to PDF/print preview and check the same drawing prints. Record what you saw (and any fix) in the PR body. If the isolate characters render as boxes on web, fix `mathText` in `lib/figure/src/drawing.ts` only, with its test.

- [ ] **Step 5: Read the questions (CLAUDE.md: «a model's Arabic reads fluently either way»)**

Generate three worksheets and one quiz on the lesson and write down, for **each figured question**, the figure's given, what you measure as the unknown, and the key. Every key must equal the unknown's measure (or x). Include in the PR body a table of ten of them. A mismatch is a bug in Task 5, never something to explain away.

- [ ] **Step 6: The write-up and the spec**

Add an entry at the **TOP** of `docs/status-log.md` (copy the heading style of the first entry): what was built; what was verified (the commands above, with results) and what was not (live-model figures were not exercised against a real model; the `draw` format is 1b); the Known limits from this plan's header, verbatim. `STATUS.md` needs a line only if its «open» list names figures — check with `grep -n -i "figure\|رسم" STATUS.md`.


- [ ] **Step 7: Commit, push, PR**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/i18n.ts docs/status-log.md
git diff --cached --stat
git commit -m "Angle drawings in worksheets and quizzes: entry and write-up"
git push -u origin claude/busy-shannon-bm62hn
```
The branch's draft PR (#1629) already exists: update its body (`gh api -X PATCH repos/nizarabuahmad/iqraa/pulls/1629 -f body=…`) to describe slice 1a, the verification above and the Known limits, ending with the session's PR attribution line. It stays a draft: nothing here is irreversible, but the teacher should look at the rendered worksheet before merge (spec: «a teacher-style look at the rendered worksheet, not only green tests»).

---

## Self-review

**Spec coverage** (slice 1, as split):
- *angles kind, gate, layout, SVG, alt* → Tasks 1–2. *Givens/unknowns, giveaway rule with a test that tries to print one* → Task 1 («the unknown never prints its value»), Task 2 (GIVEAWAY tests on text and alt). *Latin maths, Arabic display; digits next to operators* → `mathText` + Task 2 test + Task 9 Step 4 browser check. *Bounded size* → the existing `maxBytes` check in `resolveFigure` (unchanged, applies to the new kind). *Alt text* → Task 2.
- *`visual` on worksheet and quiz questions, `FigureView`, print via `figureSvg`* → Tasks 3, 6, 7. *Key prints the figure* → **deliberately deferred to 1b**, recorded in Known limits and the spec amendment.
- *An edit drops the drawing* → Task 6. *Stored/shared papers gate on store, re-gate on read* → Task 8 (`sanitizeWorksheetExtras` before pooling; `DrawnFigure`/`questionVisualHTML` re-gate; `fromWorksheet` → `body.visual` → existing `studentVisual`). The pool's variant key is untouched.
- *Exam questions ride the same door* → `studentVisual`/`bodyAfterEdit` already call `resolveFigure`, which now accepts `angles`; Task 8's `fromWorksheet` test covers assignment.
- *Offline family: angle relations, `computed` not `verified`* → Task 5 (`no check/verified` assertion). *Live: prompt from `FIGURE_LIMITS`, `figureConsistentWith` extended where checkable* → Task 8 (`anglesFormat*`, `figureAnswerAgrees` in `sanitizeWorksheetExtras`). *A figure never counts as an extra question* → nothing in the count paths changed.
- *«ارسم»/`draw`* → 1b. *Shapes, number line, counters, charts* → slices 2–4.
- *«ما الجديد»* → Task 9. *Teacher-style look at the rendered worksheet* → Task 9 Step 4.

**Placeholder scan:** two spots intentionally say "read X and use its real names" (Task 6 Steps 1–2, Task 7 Step 1) because those test bodies must call existing generator/export functions whose signatures were not re-read while writing the plan; each states exactly what to read and what the assertion must be. No "TBD"/"similar to Task N".

**Type consistency:** `AnglesFigure`/`AngleArc` fields (`from`, `to`, `given`, `expr`, `unknown`, `right`) match across `angles.ts`, `drawing.ts`, `alt.ts`, `anglesFigure.ts` and the tests; `arcSpan(degs, arc)` is used with the same signature in the gate, answer check, layout and tests; `layoutAngles(fig, box, lang)` (three arguments) is called that way in `svg.ts` and `DrawingView`; `DrawnFigure` (Task 3) is the name Task 7 imports; `questionVisualHTML(visual, isAr)` is the name in the test and both builders; `anglesFormatEn/Ar` and `ANGLES_EXAMPLES` match between `figurePrompt.ts` and its test.
