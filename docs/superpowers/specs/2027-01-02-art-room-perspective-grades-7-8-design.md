# The art room, slice 5: linear perspective, Grades 7–8 — design

2027-01-02. **Status: design approved in chat by the owner (activities only, both grades); this file is for review before a
plan is written. No code yet.**

## Why

The art room covers Grades 1–5 (slices 1–3) with a Make shelf for every one of those grades (slices 2 and 4). Grades 6–10
have nothing. Grade 6's art book is title-only in our data. Grades 7–10 are mostly art history and crafts, which need reviewed
reproductions and the book's own wording. Two lessons are different: Grade 7's «المنظور الخطّي الداخلي / رسم قاعة من متحف»
and Grade 8's «المنظور الخطّي الخارجي» teach linear perspective, whose rules are geometry that holds in any book. Grade 4's
«فن المنظور» already introduced depth (a road whose lines converge; a row of shapes getting smaller), so these two lessons
are a natural next step and a safe first opening of the room for Grades 7 and 8.

## What the repo holds, and what it does not

Each of the two lessons has, in `lib/curriculum/src/data/iqra_curriculum_g{7,8}_creative_arts.json`, a title, a main idea and
one outcome (`أُنفِّذُ رسمًا يُمثِّلُ منظورًا داخليًّا/خارجيًّا خطّيًّا بصورةٍ صحيحةٍ`). It does not hold the book's pages or its
step-by-step method. So, as in slice 3:

- **Accuracy rule:** use only facts that hold everywhere. In one-point linear perspective, lines that are parallel in the scene
  and go away from the viewer are drawn meeting at a single vanishing point; that point lies on the horizon line, which is at
  the viewer's eye level; nearer things are drawn larger and farther things smaller. **Nothing in a key depends on the book's
  own wording**, its order of drawing steps, or two-point perspective.
- The status log says the keys are «consistent with the drawing», not «checked against the book's exercises».

## Decisions taken with the owner

- **Scope: activities only.** Five look-and-answer activities for each of the two lessons, 10 in all. No Make toy.
- The art room opens for **Grades 7 and 8** (a chip each). The Make shelf stays hidden for them (`toysForGrade` already
  returns `[]` for any grade but 1–5).
- **Pictures** are drawn in code from a figure value on the fixed light paper panel, as slices 1–4. No bundled images.
- **Progress** is on the device only, in the existing store, with the existing 3/2/1 star rule. No schema, API, migration
  or native module, so no `app.json` `version` bump.

## Out of scope

- Make toys for Grades 7–8; two-point perspective; shading or measuring lines to scale; drawing with the finger.
- Every other Grade 6–10 lesson (art history, printing, poster, mosaic, logo, …).
- Anything that depends on the book's wording or pages.

## Design

### 1. One new figure, `persp`

```ts
| { kind: 'persp'; horizon: number; vp: Point; edges: readonly (readonly [Point, Point])[] }
```

A perspective drawing is a **horizon line** at height `horizon` (in [-1, 1], y down, like `Point`), a **vanishing point** `vp`
(the point the drawing means its receding edges to meet) and a list of **receding edges**, each a segment from one point to
another. The picture draws the horizon as a light line, each edge as a dark line, and does not draw the vanishing point (the
child is asked where it is). The key is computed from the segments, so a drawing can be correct or wrong in the way the
figure says, not in the way a table says:

- `edgesMeet(fig)`: extend every edge to a line; the edges **converge** when every pair of non-parallel edges meets within a
  small tolerance of one common point (the least-squares meeting point of the lines, with each line within 0.04 of it), and at
  least three edges are not parallel to one another. Parallel edges, or edges aimed at different points, do not converge.
- `meetingPoint(fig)`: that common point, or `null` when they do not converge.
- `onHorizon(fig)`: `edgesMeet` and the meeting point's y is within 0.04 of `horizon`.
- `vpSide(fig)`: `'left' | 'centre' | 'right'` from the meeting point's x (centre when |x| ≤ 0.15), or `null` when the edges do
  not converge.

`vp` in the figure is the drawing's intent, used only by builders and tests; **no rule reads it** (the rules read the edges),
so a correct drawing and the edges that a wrong one really has can never disagree with a stored answer.

### 2. The builders

Pure functions in `lib/curriculum/src/art/perspective.ts`, each returning a `persp` figure:

- `room(vp, horizon, fault?)`: an interior, seen from the front. A back wall (a small rectangle near `vp`) and four edges from
  the corners of a larger front frame to the back wall's matching corners: floor, ceiling and the two wall/ceiling lines, as a
  hall would be drawn. `fault` changes exactly one thing: `'skew'` aims one edge at a different point; `'parallel'` draws
  the floor and ceiling edges parallel to each other; `'high'` puts the back wall's centre (the meeting point) off the
  horizon.
- `street(vp, horizon, fault?)`: an exterior. The kerb and the tops and bottoms of the buildings on both sides as edges
  running to `vp`, with the same three faults.
- `receding row` questions reuse the existing `scene`/`row` figures and the `receding` rule from slice 3.

### 3. The asks (new `Ask` members; rules, layout and `askText` change together)

| Ask | Key, derived from the figure |
| --- | --- |
| `converge` value true/false | which picture's edges converge at one point (`edgesMeet`) |
| `vp-on-horizon` | which picture has the meeting point on the horizon (`onHorizon`) |
| `vp-side` side `left`/`centre`/`right` | which picture has its vanishing point on that side (`vpSide`); the choices are pictures (as every `pick-figure`), dealt so exactly one has its meeting point on the asked side |

Each is answered by exactly one choice (`answerIndex` returns -1 otherwise), as in slice 3.
Reused asks: `receding`, `depth` (Grade 4's).

### 4. The lessons and their five activities

Both lessons use the existing `pick-figure` kind (the room's other kinds, `colour-mix` and `sort`, do not fit).

| Lesson | Activities |
| --- | --- |
| Grade 7 «المنظور الخطّي الداخلي» (`kbl-g7-arts-s1-nccd-u1_l7`) | 1. Which hall's lines meet at one point? 2. Which hall has its vanishing point on the horizon? 3. Which hall has its vanishing point on the left (or the right, or in the middle)? 4. Which hall is wrong (one edge aimed elsewhere)? 5. Which row gets smaller as it goes away (`receding`)? |
| Grade 8 «المنظور الخطّي الخارجي» (`kbl-g8-arts-s1-nccd-u1_l7`) | the same five, with streets |

Every activity stores **no answer**: the right choice is the one the figure gives. Each activity has a never-reused id
`g7-l7-pick-figure-<i>` / `g8-l7-pick-figure-<i>`. A near-duplicate guard: the five activities of a lesson differ by ask or by
figure, and the tests fail two that are identical.

### 5. The room, the card and the rest

- `ArtLesson.gradeId` widens to include `'grade-7' | 'grade-8'` (`art/activities.ts`), and the aggregator appends the new file
  `art/activitiesG78.ts`. The hub's grade chips are derived from `ART_LESSONS`, so Grades 7 and 8 appear; their names come from
  `getVisibleGrades()`, whose MVP list already holds both.
- The hub note (`artGradesNote`) and the room's tests change from «1–5» to say Grades 1–5 and 7–8.
- `PickFigureView` draws `persp` through `ArtFigure` / `figureLayout.ts` (the exhaustive `switch` over `Figure` forces rules,
  layout and `askText` to change in one task). The «عن الدرس» card (slice 3's `LessonAbout`) shows each lesson's book position
  and its one outcome, read from the KB record.
- Strings in both languages, a «ما الجديد» entry, a status-log section.

### 6. Testing and verification

- **Curriculum** (`src/art/__tests__/`): the geometry helpers against hand-built drawings (a true hall converges, a skewed one
  does not, parallel edges do not, a high meeting point is off the horizon, left/centre/right at known points, tolerance
  boundaries); every builder × fault yields the fault it says and only that one; every activity has exactly one right choice
  (`answerIndex`) and no two activities of a lesson are identical; lesson/activity counts (31 lessons, 155 activities).
- **Mobile** (`services/__tests__/`): every new ask has words in both languages; the layout draws a `persp` without throwing at
  the extreme points; the hub lists Grades 1–5 and 7–8 and shows the Make shelf for 1–5 only.
- **Browser** (Playwright, as slices 2–4): every new activity, wrong first and first try, in 390 light English, 390 dark
  Arabic and 1280 light Arabic; a 320 px overflow check; the hub chips for Grades 7 and 8; the lesson card on both lessons;
  zero console errors.

## Risks and what is not claimed

- **Whether the KB serves the Grade 7–8 lessons.** `getLessonById` hides a lesson when the MVP picker hides its book
  (`isKbLessonVisible`). Slice 3's lessons were served; Grades 7–8's must be proven. The plan's first task reads both lessons
  through `getLessonById` (title, outcome, book position) **before anything is built on it**. If either returns nothing, the
  plan stops and reports; the fallback is to read the lesson record directly for the room's title and card, decided then.
- **Tolerance of the geometry.** A drawing on a 390 px screen is read by eye, not by measurement; the wrong drawings differ
  from the right ones by a visible margin (an edge aimed at least 0.25 away). The tests pin that margin.
- These are practice on the idea of perspective, not the book's exercises; the status log says so.
- Not verified before merge: a real phone, a screen reader, and a native Arabic read of the new strings.
