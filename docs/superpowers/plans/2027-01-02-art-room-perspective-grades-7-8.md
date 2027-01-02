# Art Room Linear Perspective, Grades 7–8 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the art room for Grades 7 and 8 with two lessons on one-point linear perspective (Grade 7 interior, Grade 8 exterior), five look-and-answer activities each, whose keys are computed from the drawn lines.

**Architecture:** A new figure `persp` (a horizon, a list of receding edges, some outline) is read by three new geometry rules (`edgesMeet`, `onHorizon`, `vpSide`) that compute the answer from the segments; pure builders (`room`, `street`) make correct and deliberately faulty drawings; the mobile layout paints the figure as SVG primitives. The ten activities go in `activitiesG78.ts` behind the existing aggregator, and the hub's grade chips come from `ART_LESSONS`.

**Tech Stack:** TypeScript, React Native / Expo (and its web build), `react-native-svg`, `node --test`.

**Spec:** `docs/superpowers/specs/2027-01-02-art-room-perspective-grades-7-8-design.md`

## Global Constraints

- Never `sed -i` / `perl -pi` on source (UTF-8 Arabic, `${}`); use the Edit/Write tools. A `git diff --stat` line reading `Bin N -> M bytes` for a text file means corruption.
- Explicit `.ts` extensions on relative imports in `lib/curriculum` and in any mobile file loaded by `node --test`.
- Mobile tests only in `artifacts/mobile/services/__tests__/`; curriculum tests in `lib/curriculum/src/art/__tests__/`. Mobile test command (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/<file>`. Curriculum (from `lib/curriculum`): `node --experimental-strip-types --test src/art/__tests__/<file>`.
- **No stored answers.** A key is what the figure's lines give (`answerIndex` over `matches`), never a field. No rule reads `persp.vp`; it is the builder's intent, used only by builders and tests.
- **Accuracy rule:** only geometry that holds in any book: receding parallel lines are drawn meeting at one point; that point lies on the horizon; nearer is larger. No two-point perspective, no book wording, no step order. The status log says keys are «consistent with the drawing», not «checked against the book's exercises».
- Corner code takes colours only from `useColors()` or the curriculum package (`INK`, `PAPER`, …), never `palette`; only TYPE/SPACE/RADIUS tokens; touch targets at least 44 pt.
- The Grade 7 and Grade 8 art books are single books with no semesters (the catalogs set `semester: 1` only as an id-namespace placeholder), so a card for them must not say «الفصل الأول».
- Lesson ids: `kbl-g7-arts-s1-nccd-u1_l7` (interior perspective) and `kbl-g8-arts-s1-nccd-u1_l7` (exterior perspective); both resolve in `findG7CreativeArtsLessonByKbId` / `findG8CreativeArtsLessonByKbId`. Activity ids follow the existing builder: `g7-l7-pick-1` … `g7-l7-pick-5`, `g8-l7-pick-1` … `g8-l7-pick-5`.
- No schema, API, migration or native module, so no `app.json` `version` bump. The toys' `toysForGrade` already returns `[]` for Grades 7–8, so no Make shelf appears.
- Commit trailer exactly: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` then `Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv`. `git add` named paths only; check `git diff --cached --stat` for files you did not touch. No model names elsewhere.
- Rulings made in this plan: the Arabic asks describe the point («النقطة التي تلتقي عندها الخطوط») instead of using the book's term for the vanishing point, because the repo does not hold the book's term (a native-read item); the skew fault rotates one edge by 25° about its start and the parallel fault is an oblique box, so every wrong drawing is visibly wrong and the tests pin the margin; the KB proof (Task 1) comes first.

---

### Task 1: Prove the KB serves the Grade 7–8 lessons, and make the card fit them

**Files:**
- Modify: `artifacts/mobile/services/art/lessonAbout.ts`
- Test: `artifacts/mobile/services/__tests__/artG78Lessons.test.ts`

**Interfaces:**
- Consumes: `getLessonById`, `getBookForLesson`, `getUnitForLesson` from `services/knowledgeBase` (as `lessonAbout` does).
- Produces: `lessonAbout(lessonId, lang)` that works for Grades 7–8: it names the grade in Arabic («الصف السابع», «الصف الثامن») and omits the term for the two single-book grades. Proves that `getLessonById` serves both lessons.

- [ ] **Step 1: Write the failing test** `artifacts/mobile/services/__tests__/artG78Lessons.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLessonById } from '../knowledgeBase.ts';
import { lessonAbout } from '../art/lessonAbout.ts';

const G7 = 'kbl-g7-arts-s1-nccd-u1_l7';
const G8 = 'kbl-g8-arts-s1-nccd-u1_l7';

test('the knowledge base serves both perspective lessons, with a title and the book\'s outcome', () => {
  for (const id of [G7, G8]) {
    const k = getLessonById(id);
    assert.ok(k, `${id} is not served: the art room cannot show its title or card`);
    assert.ok(k.titleAr.trim().length > 0, `${id}: no Arabic title`);
    assert.ok(k.objectives.length >= 1, `${id}: no outcome`);
  }
  assert.match(getLessonById(G7)!.titleAr, /المنظور/);
  assert.match(getLessonById(G8)!.titleAr, /المنظور/);
});

test('the card names the grade and the unit and lesson, and never a term, for the single-book Grades 7 and 8', () => {
  const g7 = lessonAbout(G7, 'ar')!;
  assert.ok(g7, 'no card for Grade 7');
  assert.match(g7.position, /الصف السابع/);
  assert.match(g7.position, /الوحدة 1/);
  assert.match(g7.position, /الدرس 7/);
  assert.doesNotMatch(g7.position, /الفصل/);
  const g8 = lessonAbout(G8, 'en')!;
  assert.match(g8.position, /Grade 8/);
  assert.doesNotMatch(g8.position, /Term/);
  assert.match(lessonAbout(G8, 'ar')!.position, /الصف الثامن/);
  assert.equal(g7.outcomes.length >= 1, true);
});

test('Grades 1 to 5 still say their term', () => {
  assert.match(lessonAbout('kbl-g5-arts-s1-nccd-u1_l2', 'ar')!.position, /الفصل الأول/);
  assert.match(lessonAbout('kbl-g5-arts-s1-nccd-u1_l2', 'en')!.position, /Term 1/);
});
```

- [ ] **Step 2: Run it.** Expected: the first test **may fail** (`… is not served`) if the MVP picker hides the Grade 7/8 arts book; the second fails at `الصف السابع` (the grade list ends at Grade 5). **If the first test fails, STOP and report BLOCKED with the output**: the fallback (reading the lesson record directly for the room) is a design decision for the controller, and nothing else in the plan can proceed.

- [ ] **Step 3: Implement.** In `artifacts/mobile/services/art/lessonAbout.ts` replace the grade and term tables and the position building:

```ts
const GRADE_AR = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const TERM_AR = ['', 'الأول', 'الثاني'];
/** Single books with no semesters: the catalogs give them `semester: 1` only as an id placeholder, so the card names no term. */
const NO_TERM_GRADES: ReadonlySet<number> = new Set([7, 8]);
```

and, in `lessonAbout`, change the term line to:

```ts
  if (book && !NO_TERM_GRADES.has(grade)) parts.push(lang === 'ar' ? `الفصل ${TERM_AR[book.semester]}` : `Term ${book.semester}`);
```

(keep the rest, including the grade part that reads `GRADE_AR[grade] ?? grade`). Update the file's doc comment to say Grades 7–8 are single books and show no term.

- [ ] **Step 4: Run the tests** (`artG78Lessons.test.ts` and the existing `artLessonAbout.test.ts`). Expected: pass. Run `pnpm --filter @workspace/mobile run typecheck`. Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/art/lessonAbout.ts artifacts/mobile/services/__tests__/artG78Lessons.test.ts
git commit -m "Art room: the lesson card fits the single-book Grades 7 and 8"
```

---

### Task 2: The `persp` figure, its geometry, the builders, and everything that must change with it

This is one task because `Figure` and `Ask` are exhaustive switches: the rules, the layout and the ask text must change together (as in slice 3).

**Files:**
- Modify: `lib/curriculum/src/art/figure.ts` (the `persp` kind)
- Modify: `lib/curriculum/src/art/rules.ts` (`Seg`, `lineDistance`, `meetingPoint`, `edgesMeet`, `onHorizon`, `vpSide`, three `Ask` members, three `matches` cases)
- Create: `lib/curriculum/src/art/perspective.ts` (`room`, `street`, `PerspFault`)
- Modify: `lib/curriculum/src/art/index.ts` (export `perspective.ts`)
- Modify: `artifacts/mobile/services/art/figureLayout.ts` (a `persp` case)
- Modify: `artifacts/mobile/services/art/askText.ts` (three asks)
- Modify: `artifacts/mobile/services/locales/en.ts`, `ar.ts` (three ask strings + one more, below)
- Test: `lib/curriculum/src/art/__tests__/artPerspective.test.ts`
- Test: modify `artifacts/mobile/services/__tests__/artFigureLayout.test.ts`, `artAskText.test.ts`

**Interfaces:**
- Consumes: `Point` (`figure.ts`), `matches`/`answerIndex` (`rules.ts`), `layoutFigure` (`figureLayout.ts`).
- Produces (package exports):
  - `Figure` gains `{ kind: 'persp'; horizon: number; vp: Point; edges: readonly Seg[]; outline: readonly Seg[] }` where `type Seg = readonly [Point, Point]` (declared in `figure.ts` and re-used by `rules.ts`).
  - `lineDistance(edge: Seg, p: Point): number`, `meetingPoint(edges: readonly Seg[]): Point | null`, `edgesMeet(edges: readonly Seg[]): boolean`, `onHorizon(fig: { horizon: number; edges: readonly Seg[] }): boolean`, `vpSide(edges: readonly Seg[]): 'left' | 'centre' | 'right' | null`.
  - `Ask` gains `{ type: 'converge'; value: boolean }`, `{ type: 'vp-on-horizon' }`, `{ type: 'vp-side'; side: 'left' | 'centre' | 'right' }`.
  - `type PerspFault = 'skew' | 'parallel' | 'high'`, `room(vp: Point, fault?: PerspFault): Figure` and `street(vp: Point, fault?: PerspFault): Figure`.

- [ ] **Step 1: Write the failing curriculum test** `lib/curriculum/src/art/__tests__/artPerspective.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerIndex, edgesMeet, lineDistance, matches, meetingPoint, onHorizon, vpSide, type Figure, type Point, type Seg } from '../index.ts';
import { room, street, type PerspFault } from '../perspective.ts';

const VPS: Point[] = [[-0.5, -0.1], [0, -0.1], [0.5, -0.1], [-0.45, 0.2], [0.05, 0.2], [0.45, 0.2]];
const BUILDERS = { room, street } as const;

const through = (vp: Point, from: Point, t = 0.6): Seg => [from, [from[0] + t * (vp[0] - from[0]), from[1] + t * (vp[1] - from[1])]];
const fan = (vp: Point): Seg[] => [[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]].map((c) => through(vp, c as Point));

test('lines through one point meet there, and the meeting point is that point', () => {
  const vp: Point = [0.2, -0.1];
  const p = meetingPoint(fan(vp))!;
  assert.ok(p && Math.hypot(p[0] - vp[0], p[1] - vp[1]) < 1e-6);
  assert.equal(edgesMeet(fan(vp)), true);
});

test('parallel edges do not meet, and there is no meeting point', () => {
  const a: Seg = [[-0.6, -0.5], [-0.3, -0.7]], b: Seg = [[0.6, -0.5], [0.9, -0.7]], c: Seg = [[-0.6, 0.5], [-0.3, 0.3]];
  assert.equal(meetingPoint([a, b]), null);
  assert.equal(meetingPoint([a, b, c]), null);
  assert.equal(edgesMeet([a, b, c]), false);
});

test('fewer than three edges never count as meeting', () => {
  const two = fan([0, 0]).slice(0, 2);
  assert.equal(edgesMeet(two), false);
  assert.equal(edgesMeet([]), false);
});

test('an edge that misses the others by a small margin still meets; one that misses by a visible margin does not', () => {
  const vp: Point = [0, 0];
  const good = fan(vp);
  const nudge = (d: number): Seg[] => [through([0.0, d], [-0.9, -0.8]), ...good.slice(1)];
  assert.equal(edgesMeet(nudge(0.01)), true, 'a 0.01 miss is within tolerance');
  assert.equal(edgesMeet(nudge(0.4)), false, 'a 0.4 miss must not meet');
});

test('lineDistance is the distance from a point to the whole line, not the segment', () => {
  assert.ok(Math.abs(lineDistance([[0, 0], [1, 0]], [5, 2]) - 2) < 1e-9);
  assert.ok(Math.abs(lineDistance([[0, 0], [1, 1]], [2, 2])) < 1e-9);
});

test('a correct drawing meets at its own vanishing point on its horizon, and vpSide reads left, centre or right', () => {
  for (const [name, build] of Object.entries(BUILDERS)) for (const vp of VPS) {
    const f = build(vp) as Extract<Figure, { kind: 'persp' }>;
    assert.equal(f.kind, 'persp');
    assert.equal(edgesMeet(f.edges), true, `${name} ${vp}`);
    const p = meetingPoint(f.edges)!;
    assert.ok(Math.hypot(p[0] - vp[0], p[1] - vp[1]) < 1e-6, `${name} ${vp}: meets at ${p}`);
    assert.equal(onHorizon(f), true, `${name} ${vp}`);
    assert.equal(vpSide(f.edges), vp[0] < -0.15 ? 'left' : vp[0] > 0.15 ? 'right' : 'centre', `${name} ${vp}`);
  }
});

test('the «high» fault keeps the lines meeting but lifts the horizon off that point by a visible margin', () => {
  for (const build of [room, street]) for (const vp of VPS) {
    const f = build(vp, 'high') as Extract<Figure, { kind: 'persp' }>;
    assert.equal(edgesMeet(f.edges), true);
    assert.equal(onHorizon(f), false);
    assert.ok(Math.abs(f.horizon - vp[1]) >= 0.45);
  }
});

test('the «skew» fault aims one edge elsewhere, by a visible margin, and nothing else changes', () => {
  for (const build of [room, street]) for (const vp of VPS) {
    const ok = build(vp) as Extract<Figure, { kind: 'persp' }>;
    const f = build(vp, 'skew') as Extract<Figure, { kind: 'persp' }>;
    assert.equal(edgesMeet(f.edges), false, `${vp}`);
    assert.equal(onHorizon(f), false);
    assert.equal(vpSide(f.edges), null);
    assert.ok(lineDistance(f.edges[0]!, vp) >= 0.15, `the skewed edge misses the vanishing point by only ${lineDistance(f.edges[0]!, vp)}`);
    assert.deepEqual(f.edges.slice(1), ok.edges.slice(1), 'only the first edge changes');
    assert.equal(f.horizon, ok.horizon);
  }
});

test('the «parallel» fault draws every receding edge in one direction, so there is no meeting point', () => {
  for (const build of [room, street]) for (const vp of VPS) {
    const f = build(vp, 'parallel') as Extract<Figure, { kind: 'persp' }>;
    assert.equal(edgesMeet(f.edges), false);
    assert.equal(meetingPoint(f.edges), null);
    const dirs = f.edges.map(([a, b]) => [b[0] - a[0], b[1] - a[1]]);
    for (const d of dirs) assert.ok(Math.abs(d[0]! - dirs[0]![0]!) < 1e-9 && Math.abs(d[1]! - dirs[0]![1]!) < 1e-9);
  }
});

test('every point of every drawing stays inside [-1, 1], so the layout stays in its box', () => {
  for (const build of [room, street]) for (const vp of VPS) for (const fault of [undefined, 'skew', 'parallel', 'high'] as Array<PerspFault | undefined>) {
    const f = build(vp, fault) as Extract<Figure, { kind: 'persp' }>;
    for (const [a, b] of [...f.edges, ...f.outline]) for (const v of [...a, ...b]) assert.ok(Math.abs(v) <= 1, `${build.name} ${vp} ${fault}: ${v}`);
    assert.ok(Math.abs(f.horizon) <= 1);
  }
});

test('the asks pick out exactly the right picture', () => {
  const a = room([-0.5, -0.1], 'skew'), b = room([0, -0.1]), c = room([0.5, -0.1], 'parallel');
  assert.equal(answerIndex({ type: 'converge', value: true }, [a, b, c]), 1);
  assert.equal(answerIndex({ type: 'converge', value: false }, [a, b, c]), -1, 'two pictures do not converge: no single answer');
  assert.equal(answerIndex({ type: 'converge', value: false }, [b, c, street([0, 0])]), 1);
  assert.equal(answerIndex({ type: 'vp-on-horizon' }, [room([0, 0.2], 'high'), room([0.4, -0.1])]), 1);
  assert.equal(answerIndex({ type: 'vp-side', side: 'left' }, [room([0.5, -0.1]), room([-0.5, -0.1]), room([0, -0.1])]), 1);
  assert.equal(answerIndex({ type: 'vp-side', side: 'centre' }, [room([0.5, -0.1]), room([-0.5, -0.1]), room([0, -0.1])]), 2);
  assert.equal(matches({ type: 'converge', value: true }, { kind: 'shape', token: { shape: 'circle', size: 2, colour: 'red' } }, []), false, 'a non-perspective figure never matches');
});
```

(In the `parallel edges` test the first assertion builds `Seg`s by casting; if the cast reads badly, replace the test body with two explicit parallel segments, `meetingPoint` of two parallel segments → `null`. Keep the assertions.)

- [ ] **Step 2: Run to verify it fails.** `node --experimental-strip-types --test src/art/__tests__/artPerspective.test.ts` from `lib/curriculum`. Expected: FAIL (`Cannot find module '../perspective.ts'`).

- [ ] **Step 3: `figure.ts`** — add, near the other `Point` types: `export type Seg = readonly [Point, Point];` and the union member

```ts
  /**
   * A one-point perspective drawing: a horizon line at height `horizon`, the receding `edges` (read by the rules, which extend
   * them and look for where they meet), and `outline` (drawn, never read). `vp` is the builder's intent, for builders and tests
   * only: no rule reads it, so a key can never disagree with the lines on the page.
   */
  | { kind: 'persp'; horizon: number; vp: Point; edges: readonly Seg[]; outline: readonly Seg[] }
```

- [ ] **Step 4: `rules.ts`** — import `Seg` from `./figure.ts` and add (above `matches`):

```ts
const PERSP_TOL = 0.04;
/** Below this the edges are (nearly) parallel: the sum of the squared sines of the angles between every pair. */
const PERSP_SPREAD = 0.05;

/** Distance from `p` to the whole line through an edge (not the segment). */
export function lineDistance(edge: Seg, p: Point): number {
  const [a, b] = edge;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs((-dy / len) * (p[0] - a[0]) + (dx / len) * (p[1] - a[1]));
}

/**
 * The point the lines through the edges come closest to (least squares), or null when fewer than two edges have a length or
 * they are all (nearly) parallel.
 */
export function meetingPoint(edges: readonly Seg[]): Point | null {
  let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0, used = 0;
  for (const [p, q] of edges) {
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const nx = -dy / len, ny = dx / len;
    const c = nx * p[0] + ny * p[1];
    a11 += nx * nx; a12 += nx * ny; a22 += ny * ny; b1 += nx * c; b2 += ny * c;
    used++;
  }
  if (used < 2) return null;
  const det = a11 * a22 - a12 * a12;
  if (det < PERSP_SPREAD) return null;
  return [(a22 * b1 - a12 * b2) / det, (a11 * b2 - a12 * b1) / det];
}

/** At least three edges, not all parallel, whose lines all pass within a small margin of one common point. */
export function edgesMeet(edges: readonly Seg[]): boolean {
  if (edges.length < 3) return false;
  const p = meetingPoint(edges);
  return p !== null && edges.every((e) => lineDistance(e, p) <= PERSP_TOL);
}

/** The edges meet, and the meeting point is on the horizon line. */
export function onHorizon(fig: { horizon: number; edges: readonly Seg[] }): boolean {
  const p = edgesMeet(fig.edges) ? meetingPoint(fig.edges) : null;
  return p !== null && Math.abs(p[1] - fig.horizon) <= PERSP_TOL;
}

/** Where the meeting point sits across the picture, or null when the edges do not meet. The middle is |x| <= 0.15. */
export function vpSide(edges: readonly Seg[]): 'left' | 'centre' | 'right' | null {
  const p = edgesMeet(edges) ? meetingPoint(edges) : null;
  return p === null ? null : p[0] < -0.15 ? 'left' : p[0] > 0.15 ? 'right' : 'centre';
}
```

Add to the `Ask` union: `| { type: 'converge'; value: boolean } | { type: 'vp-on-horizon' } | { type: 'vp-side'; side: 'left' | 'centre' | 'right' }` and to `matches`:

```ts
    case 'converge': return figure.kind === 'persp' && edgesMeet(figure.edges) === ask.value;
    case 'vp-on-horizon': return figure.kind === 'persp' && onHorizon(figure);
    case 'vp-side': return figure.kind === 'persp' && vpSide(figure.edges) === ask.side;
```

- [ ] **Step 5: `perspective.ts`**

```ts
/**
 * Builders for one-point perspective drawings, correct and deliberately faulty. Every wrong drawing is wrong in one named way
 * and by a visible margin (`artPerspective.test.ts` pins the margin), and the answer to any question about it is computed from
 * the lines (`rules.ts`), never from the fault name.
 */
import type { Figure, Point, Seg } from './figure.ts';

/** `skew`: one edge aimed at another point. `parallel`: an oblique box, every receding edge in one direction. `high`: the lines meet, but not on the horizon. */
export type PerspFault = 'skew' | 'parallel' | 'high';

/** How far along its line to the vanishing point each edge is drawn. */
const REACH = 0.62;
/** The first edge of a `skew` drawing turns this far about its start. */
const SKEW = (25 * Math.PI) / 180;
/** The direction every edge takes in a `parallel` drawing, and how much the frame shrinks to leave room for it. */
const OBLIQUE: Point = [0.3, -0.25];
const SHRINK = 0.7;

const toward = (from: Point, to: Point, t: number): Point => [from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1])];
const rotated = (from: Point, to: Point, a: number, t: number): Point => {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const c = Math.cos(a), s = Math.sin(a);
  return [from[0] + t * (dx * c - dy * s), from[1] + t * (dx * s + dy * c)];
};

function build(corners: readonly Point[], outlineOf: (ends: readonly Point[]) => Seg[], vp: Point, fault?: PerspFault): Figure {
  const start = fault === 'parallel' ? corners.map((c): Point => [c[0] * SHRINK, c[1] * SHRINK]) : corners;
  const ends = start.map((c, i): Point => {
    if (fault === 'parallel') return [c[0] + OBLIQUE[0], c[1] + OBLIQUE[1]];
    if (fault === 'skew' && i === 0) return rotated(c, vp, SKEW, REACH);
    return toward(c, vp, REACH);
  });
  const horizon = fault === 'high' ? (vp[1] <= 0 ? vp[1] + 0.5 : vp[1] - 0.5) : vp[1];
  return { kind: 'persp', horizon, vp, edges: start.map((c, i): Seg => [c, ends[i]!]), outline: outlineOf(ends) };
}

/** An interior seen from the front: four corners of the near opening run back to the back wall. Corners: top-left, top-right, bottom-left, bottom-right. */
export function room(vp: Point, fault?: PerspFault): Figure {
  return build(
    [[-0.95, -0.9], [0.95, -0.9], [-0.95, 0.9], [0.95, 0.9]],
    (e) => [[e[0]!, e[1]!], [e[1]!, e[3]!], [e[3]!, e[2]!], [e[2]!, e[0]!]],
    vp, fault,
  );
}

/** An exterior, a street between two rows of buildings: the roof lines and the kerbs run away; each side ends in the edge of a building. Corners: left roof, right roof, left kerb, right kerb. */
export function street(vp: Point, fault?: PerspFault): Figure {
  return build(
    [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.9], [0.95, 0.9]],
    (e) => [[e[0]!, e[2]!], [e[1]!, e[3]!]],
    vp, fault,
  );
}
```

`index.ts`: add `export * from './perspective.ts';`.

- [ ] **Step 6: Run the curriculum test and suite.** `artPerspective.test.ts` Expected: all pass. If a margin assertion fails (a fault is too subtle), **do not loosen the test**: raise `SKEW` or the `high` offset in `perspective.ts` and say so in your report. Then `pnpm test` in `lib/curriculum`. Expected: no regressions.

- [ ] **Step 7: The mobile side.**
  - `figureLayout.ts`: add the case (before `strip` or with the others):

```ts
    case 'persp': {
      // Points are in [-1, 1]; the drawing uses the middle 88 of a 100-unit box. The horizon is a dashed line, the meeting point is not drawn.
      const X = (v: number): number => 50 + 44 * v;
      const at = (p: readonly [number, number]): [number, number] => [X(p[0]), X(p[1])];
      const horizon: Prim = {
        d: `M${f1(X(-1))} ${f1(X(f.horizon))} L${f1(X(1))} ${f1(X(f.horizon))}`, fill: 'none', stroke: INK, strokeWidth: 2, dash: [6, 4],
        bbox: [X(-1) - 1, X(f.horizon) - 1, X(1) + 1, X(f.horizon) + 1],
      };
      const seg = (s: readonly [readonly [number, number], readonly [number, number]]): Prim => {
        const p = [at(s[0]), at(s[1])];
        return { d: pts(p, false), fill: 'none', stroke: INK, strokeWidth: 3, bbox: boxOf(p, 1.5) };
      };
      return { w: 100, h: 100, prims: [horizon, ...f.outline.map(seg), ...f.edges.map(seg)] };
    }
```

  - `askText.ts` (in the switch, beside the other asks):

```ts
    case 'converge': return { key: ask.value ? 'artAskConverge' : 'artAskNotConverge' };
    case 'vp-on-horizon': return { key: 'artAskVpHorizon' };
    case 'vp-side': return { key: { left: 'artAskVpLeft', centre: 'artAskVpCentre', right: 'artAskVpRight' }[ask.side] };
```

  - Locale strings, each after the existing `artAskProportion` line (Edit tool; anchor on it), English:

```ts
  artAskConverge: 'Which picture has all its lines meeting at one point?',
  artAskNotConverge: 'Which picture has lines that do not meet at one point?',
  artAskVpHorizon: 'Which picture has its vanishing point on the horizon line?',
  artAskVpLeft: 'Which picture has its vanishing point on the left?',
  artAskVpCentre: 'Which picture has its vanishing point in the middle?',
  artAskVpRight: 'Which picture has its vanishing point on the right?',
```

  and Arabic (the book's own term for the vanishing point is not in the repo, so the asks describe the point):

```ts
  artAskConverge: 'في أيّ الصور تلتقي كل الخطوط عند نقطة واحدة؟',
  artAskNotConverge: 'في أيّ الصور لا تلتقي الخطوط عند نقطة واحدة؟',
  artAskVpHorizon: 'في أيّ الصور تقع النقطة التي تلتقي عندها الخطوط على خط الأفق؟',
  artAskVpLeft: 'في أيّ الصور تقع النقطة التي تلتقي عندها الخطوط إلى اليسار؟',
  artAskVpCentre: 'في أيّ الصور تقع النقطة التي تلتقي عندها الخطوط في الوسط؟',
  artAskVpRight: 'في أيّ الصور تقع النقطة التي تلتقي عندها الخطوط إلى اليمين؟',
```

  After inserting, `git diff` both locale files and read the Arabic for mangling.
  - `artFigureLayout.test.ts`: add to the list of extra figures (the array that holds the `radial`/`road`/`strip`… entries, whose bboxes are checked inside the box) six `persp` figures: `room([0,-0.1])`, `room([-0.5,-0.1],'skew')`, `room([0.5,0.2],'parallel')`, `street([0.45,0.2],'high')`, `street([-0.5,-0.1])`, `street([0,0.2],'parallel')` (import `room`, `street` from `@workspace/curriculum/art`). Add a test: a `persp` figure draws one horizon prim plus one prim per outline segment and per edge (`1 + outline.length + edges.length`), the horizon prim has a dash and is thinner than the edges, and it is drawn at `50 + 44 * horizon` (read its `bbox`).
  - `artAskText.test.ts`: add the three asks (`converge` true and false, `vp-on-horizon`, `vp-side` for all three sides) to the list of new asks whose keys must exist in both locales.

- [ ] **Step 8: Run** the three mobile tests, then `pnpm run typecheck` at the root. Expected: all pass, clean.

- [ ] **Step 9: Commit**

```bash
git add lib/curriculum/src/art/figure.ts lib/curriculum/src/art/rules.ts lib/curriculum/src/art/perspective.ts lib/curriculum/src/art/index.ts lib/curriculum/src/art/__tests__/artPerspective.test.ts artifacts/mobile/services/art/figureLayout.ts artifacts/mobile/services/art/askText.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/__tests__/artFigureLayout.test.ts artifacts/mobile/services/__tests__/artAskText.test.ts
git commit -m "Art room: the perspective figure, its geometry and drawing, and three new asks"
```

---

### Task 3: The ten activities and the lessons' place in the room

**Files:**
- Modify: `lib/curriculum/src/art/activityKit.ts` (`Grade` widens to include 7 and 8)
- Create: `lib/curriculum/src/art/activitiesG78.ts`
- Modify: `lib/curriculum/src/art/activities.ts` (aggregate the new file; widen `ArtLesson['gradeId']`)
- Modify: `lib/curriculum/src/art/__tests__/art.test.ts`
- Modify: `artifacts/mobile/services/locales/en.ts`, `ar.ts` (`artGradesNote`)
- Modify: `artifacts/mobile/services/__tests__/artRouteKinds.test.ts`

**Interfaces:**
- Consumes: `room`, `street`, the asks, `pick`, `row`, `tk` from Task 2 and `activityKit.ts`.
- Produces: `ART_ACTIVITIES_G78: readonly ArtActivity[]` (10 activities); `ART_ACTIVITIES` now holds 155 and `ART_LESSONS` 31 (two new lessons with `gradeId` `'grade-7'` / `'grade-8'`).

- [ ] **Step 1: Update the tests first** (they fail until the file exists).
  - `art.test.ts`: import `findG7CreativeArtsLessonByKbId` and `findG8CreativeArtsLessonByKbId` (from `../../catalogs/g7CreativeArts.ts` and `g8CreativeArts.ts`) and add `'grade-7'` and `'grade-8'` to the `FIND` map; change `EXPECTED` to `{ lessons: 31, activities: 155 }`. The existing tests then cover: ids unique and carrying their grade/lesson, a real unit-1 lesson of the right grade, five activities per lesson, and exactly one right answer for each pick. Add two tests:

```ts
test('Grades 7 and 8 each have one perspective lesson, with five different pick-figure activities', () => {
  for (const [lessonId, grade] of [['kbl-g7-arts-s1-nccd-u1_l7', 7], ['kbl-g8-arts-s1-nccd-u1_l7', 8]] as const) {
    const acts = activitiesForLesson(lessonId);
    assert.equal(acts.length, 5, lessonId);
    assert.deepEqual(acts.map(a => a.id), [1, 2, 3, 4, 5].map(i => `g${grade}-l7-pick-${i}`));
    for (const a of acts) assert.equal(a.kind, 'pick-figure');
    const keys = acts.map(a => JSON.stringify([a.kind === 'pick-figure' ? a.ask : null, a.kind === 'pick-figure' ? a.choices : null]));
    assert.equal(new Set(keys).size, 5, `${lessonId}: two activities are the same ask on the same pictures`);
  }
});

test('the perspective activities use the new asks and figures, and the right answer is never the same place twice in a row', () => {
  const seen = new Set<string>();
  for (const lessonId of ['kbl-g7-arts-s1-nccd-u1_l7', 'kbl-g8-arts-s1-nccd-u1_l7']) {
    let last = -2;
    for (const a of activitiesForLesson(lessonId)) {
      if (a.kind !== 'pick-figure') continue;
      seen.add(a.ask.type);
      if (a.ask.type !== 'receding') assert.ok(a.choices.every(c => c.kind === 'persp'), `${a.id}: a perspective ask needs perspective pictures`);
      const at = answerIndex(a.ask, a.choices);
      assert.notEqual(at, last, `${a.id}: the right answer sits where the last one did`);
      last = at;
    }
  }
  for (const t of ['converge', 'vp-on-horizon', 'vp-side', 'receding']) assert.ok(seen.has(t), `no perspective activity asks «${t}»`);
});
```

  - `artRouteKinds.test.ts`: the test `the art room lists lessons for Grades 1 to 5` currently `deepEqual`s the grade list to `['grade-1', …, 'grade-5']`; rename it to `… Grades 1 to 5 and 7 to 8` and expect `['grade-1', 'grade-2', 'grade-3', 'grade-4', 'grade-5', 'grade-7', 'grade-8']`. The Make-shelf gate test (`toysForGrade` for 0..10 gives a shelf for exactly Grades 1–5) must still pass unchanged: it proves Grades 7–8 have no shelf.

- [ ] **Step 2: Run** `art.test.ts` and `artRouteKinds.test.ts`. Expected: FAIL (counts 29/145, grade list).

- [ ] **Step 3: `activityKit.ts`:** change `export type Grade = 1 | 2 | 3 | 4 | 5;` to `export type Grade = 1 | 2 | 3 | 4 | 5 | 7 | 8;`. `activities.ts`: import and spread `ART_ACTIVITIES_G78` after the Grade 4–5 list, update the doc comment (Grades 1–5 and 7–8), and widen `ArtLesson['gradeId']` with `| 'grade-7' | 'grade-8'` (the derivation `grade-${…}` is unchanged).

- [ ] **Step 4: `activitiesG78.ts`:**

```ts
/**
 * The art room's Grades 7–8 activities (docs/superpowers/specs/2027-01-02-art-room-perspective-grades-7-8-design.md): one lesson each
 * on one-point linear perspective, Grade 7's interior (a hall) and Grade 8's exterior (a street). Hand-written from what the
 * lessons' outcomes say, using only geometry that holds in any book; a key here means "consistent with the drawing" (it is
 * computed from the lines), not "checked against the book's own exercises".
 */
import type { Point } from './figure.ts';
import { pick, row, tk, type ArtActivity } from './activityKit.ts';
import { room, street } from './perspective.ts';
import type { Ask } from './rules.ts';

const CONVERGE: Ask = { type: 'converge', value: true };
const NOT_CONVERGE: Ask = { type: 'converge', value: false };
const VP_HORIZON: Ask = { type: 'vp-on-horizon' };
const vpSide = (side: 'left' | 'centre' | 'right'): Ask => ({ type: 'vp-side', side });
const RECEDING: Ask = { type: 'receding' };

// Vanishing points: left, centre and right, high (y < 0) and low (y > 0) on the page.
const LEFT: Point = [-0.5, -0.1], CENTRE: Point = [0, -0.1], RIGHT: Point = [0.5, -0.1];
const LEFT_LOW: Point = [-0.45, 0.2], CENTRE_LOW: Point = [0.05, 0.2], RIGHT_LOW: Point = [0.45, 0.2];

export const ART_ACTIVITIES_G78: readonly ArtActivity[] = [
  // Grade 7 — «المنظور الخطي الداخلي»: a hall.
  pick(7, 7, 1, CONVERGE, room(LEFT, 'skew'), room(CENTRE), room(RIGHT, 'parallel')),
  pick(7, 7, 2, VP_HORIZON, room(LEFT, 'high'), room(RIGHT_LOW, 'high'), room(CENTRE_LOW)),
  pick(7, 7, 3, vpSide('left'), room(RIGHT_LOW), room(LEFT), room(CENTRE_LOW)),
  pick(7, 7, 4, NOT_CONVERGE, room(CENTRE_LOW), room(RIGHT), room(LEFT_LOW, 'skew')),
  pick(7, 7, 5, RECEDING,
    row(tk('square', 3, 'red'), tk('square', 3, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 1, 'red'), tk('square', 1, 'red')),
    row(tk('square', 1, 'red'), tk('square', 2, 'red'), tk('square', 3, 'red'), tk('square', 3, 'red'), tk('square', 2, 'red'), tk('square', 1, 'red')),
    row(tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'))),
  // Grade 8 — «المنظور الخطي الخارجي»: a street.
  pick(8, 7, 1, CONVERGE, street(RIGHT_LOW), street(CENTRE_LOW, 'parallel'), street(LEFT_LOW, 'skew')),
  pick(8, 7, 2, VP_HORIZON, street(CENTRE, 'high'), street(LEFT_LOW), street(RIGHT, 'high')),
  pick(8, 7, 3, vpSide('right'), street(LEFT), street(CENTRE), street(RIGHT)),
  pick(8, 7, 4, NOT_CONVERGE, street(LEFT_LOW, 'skew'), street(RIGHT), street(CENTRE)),
  pick(8, 7, 5, RECEDING,
    row(tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green')),
    row(tk('triangle', 1, 'green'), tk('triangle', 1, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 3, 'green'), tk('triangle', 3, 'green')),
    row(tk('triangle', 1, 'green'), tk('triangle', 3, 'green'), tk('triangle', 1, 'green'), tk('triangle', 3, 'green'), tk('triangle', 1, 'green'), tk('triangle', 3, 'green'))),
];
```

If the existing art tests reject a choice set (for example a repeated answer position, or a near-duplicate check), fix the activity's choices, not the test: reorder choices or change a vanishing point. The five answers per lesson must not sit in the same place twice in a row (the new test).

- [ ] **Step 5: `artGradesNote`** in both locales (Edit tool, the existing lines): English `'Lessons are available for Grades 1 to 5 and 7 and 8 for now; more grades are coming.'`; Arabic `'الدروس متاحة الآن للصفوف من الأول إلى الخامس والسابع والثامن، وستُضاف بقية الصفوف تباعًا.'` Read the Arabic in `git diff` for mangling.

- [ ] **Step 6: Run** `art.test.ts` and `artRouteKinds.test.ts`, the whole `lib/curriculum` suite (`pnpm test` and `pnpm run verify` if present), the mobile tests `artLessonAbout.test.ts artG78Lessons.test.ts artFigureLayout.test.ts artAskText.test.ts cornerTheme.test.ts`, and the root `pnpm run typecheck`. Expected: all pass. The existing `artLessonAbout.test.ts` now also covers the two new lessons through `ART_LESSONS` (title, position, summary non-empty in both languages).

- [ ] **Step 7: Commit**

```bash
git add lib/curriculum/src/art/activityKit.ts lib/curriculum/src/art/activitiesG78.ts lib/curriculum/src/art/activities.ts lib/curriculum/src/art/__tests__/art.test.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/__tests__/artRouteKinds.test.ts
git commit -m "Art room: two perspective lessons for Grades 7 and 8, ten activities"
```

---

### Task 4: Browser check, «ما الجديد», status log

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/locales/en.ts`, `ar.ts`
- Modify: `docs/status-log.md` (a new section at the top)
- Scratch (not committed): a Playwright script in the scratchpad directory

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: the «ما الجديد» entry `art-perspective-g7-8`, the status-log section, and the browser evidence for both.

- [ ] **Step 1: Run the app and drive every new activity in a real browser.** Start `MOBILE_PORT=8399 pnpm run dev:mobile:web` from the worktree (not `CI=1`); wait for `http://localhost:8399/` to answer 200; record the pid and stop only that process when done. Use Playwright with `seedDemoSession`, `installDemoApi`, `launchChromium` from `e2e/fixtures/demoApi.mjs` (worked examples in `/tmp/claude-0/s/494028165279/scratchpad/driver2/play.mjs`; adapt its paths to this worktree). Put scripts and screenshots in `/tmp/claude-0/s/494028165279/scratchpad/persp/`, never in the repo. Never read or print a `.env` file. The driver may import `answerIndex` and the activities from `lib/curriculum/src/art/index.ts` to know which choice is right (as the earlier driver did). For 390 light English, 390 dark Arabic and 1280 light Arabic:
  - The hub: the chips show Grades 1, 2, 3, 4, 5, 7 and 8 with their names; the Grade 7 and Grade 8 chips each open one lesson tile (five activities); the Make shelf is absent for Grades 7 and 8 and present for 1–5.
  - Each of the ten activities: a wrong choice first («Try again» appears), then the right one («Well done!»/«أحسنت!»), and a separate first-try pass; the «Next» button; the lesson-done screen.
  - The lesson screen's «عن الدرس» card on both lessons: the grade, «Unit 1 · Lesson 7», **no term**, the book's one outcome.
  - 320 px: no horizontal overflow; zero console errors.
  - **Look at the screenshots** (read the PNGs) of each activity's choices, for every fault kind (skew, parallel, high) and the correct drawings, and judge by eye: does the wrong drawing *look* wrong, and is the right one clearly right at the choice size (132 pt)? Are the lines, the dashed horizon and the outline legible on the paper in dark mode? If a fault is hard to tell from the correct drawing, adjust the constant in `perspective.ts` (for example `SKEW`, or the `high` offset), keep `artPerspective.test.ts` passing, re-run it, and re-check the screenshots.

- [ ] **Step 2: Fix what the browser shows** (follow-up commit in this task), re-running only the failing scenario and the affected tests.

- [ ] **Step 3: The «ما الجديد» entry.** `date` is the Amman day this will merge: run `TZ=Asia/Amman date +%F` and use that (re-date if the merge is a later day). At the top of `WHATS_NEW` in `whatsNew.ts`:

```ts
  {
    id: 'art-perspective-g7-8',
    // The day it merges: re-date it if the merge is another day (a later day stays hidden until it comes).
    date: '<the Amman day>',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtPerspTitle',
    bodyKey: 'whatsNewArtPerspBody',
    route: '/curriculum/arts',
  },
```

and, above `whatsNewArtMake45Title` in the locale files (Edit tool, anchored on that line):

```ts
  // en.ts
  whatsNewArtPerspTitle: 'The Art Room now opens for Grades 7 and 8',
  whatsNewArtPerspBody: 'Two new lessons on linear perspective: the interior view in Grade 7 and the exterior view, a street, in Grade 8, with five activities each.',
  // ar.ts
  whatsNewArtPerspTitle: 'غرفة الفن تفتح الآن للصفين السابع والثامن',
  whatsNewArtPerspBody: 'درسان جديدان عن المنظور الخطي: المنظور الداخلي للصف السابع، والمنظور الخارجي (شارع) للصف الثامن، بخمسة أنشطة لكل منهما.',
```

Read the Arabic in `git diff` for mangling. `whatsNew.test.ts` checks the keys, the date and the route.

- [ ] **Step 4: The status-log section** at the TOP of `docs/status-log.md` (directly under the header): «Art Room: linear perspective for Grades 7–8, <date>». Say what was built (the `persp` figure and three rules computing the key from the lines; the builders and their three faults; the ten activities; the room now lists Grades 1–5 and 7–8; the card for the two single-book grades names no term), what was verified (the real counts from Step 1 and the suites, and what the screenshots showed), and what was **not**: a real phone, a screen reader, a native Arabic read of the new strings (in particular the Arabic asks describe the point where the lines meet instead of using the book's term for the vanishing point, which the repo does not hold, so the wording may need to match the book), and that the keys are consistent with the drawing, not checked against the book's exercises. Note the plan's rulings (descriptive Arabic asks; the 25° skew and the oblique-box parallel fault).

- [ ] **Step 5: The full checks:** root `pnpm run typecheck`; `lib/curriculum` `pnpm test` and `pnpm run verify` (must not regress); `artifacts/mobile` `pnpm test` (prints nothing for minutes). Expected: green; report the summary counts (tests, pass, fail, skipped).

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts docs/status-log.md
git commit -m "Art room perspective lessons: what's new and the status log"
```
