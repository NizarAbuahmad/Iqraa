# Question figures, slice 1b — «ارسم» as draw-on-paper — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The worksheet «ارسم» chip works for the Grade 7 lesson «العلاقات بين الزوايا»: the paper gives the student a blank (a ray, or a partly drawn angle figure) and a stem to complete **on paper**; the teacher's key prints the finished figure.

**Architecture:** A new worksheet format `draw` (`{ kind, stem, blank: Figure, finished: Figure }`) built from the offline bank by code, like `match`/`order`/`spot_error`/`graph`. The chip id stays `graph` (formats are persisted as strings in `questionTypes`; never rename) and `pickForFormat('graph')` returns either the existing coordinate pick or a new draw pick. `lib/figure` learns one new, opt-in shape: a **blank** angles figure (one ray, no arc). Draw questions are paper-only: they are not sent to students.

**Tech Stack:** TypeScript; `lib/figure`, `lib/math-practice`, `artifacts/mobile` (Expo/RN + web), `artifacts/api-server` (one answer-field list).

**Spec:** `docs/superpowers/specs/2026-12-06-question-figures-design.md`, sections *4. «ارسم» becomes real* and *Delivery 1b*. Slice 1a (`docs/superpowers/plans/2026-12-06-question-figures-slice-1a.md`, branch `claude/busy-shannon-bm62hn`, draft PR #1629) is the base: `Figure`, `resolveFigure`, `figureSvg`, `questionVisualHTML`, `figureAltText` already exist there.

## What the spec says that this plan corrects

The spec says 1b "touches the format machinery on both sides (offline blueprint and live prompt)". Checked 2026-12-07: **formats are bank-only and never asked of the model** (`worksheetFormatPrompt.test.ts` pins that no format token reaches the live prompt; `appendFormats` builds them on the client after either path). So 1b has **no live prompt, no `QUESTION_FIGURES_LIVE` dependency and no pre-ship flag**: a draw question is code-built whether live AI is on or off. Ruling recorded here; if wrong, cost is none (nothing to add on the live side).

## Global Constraints

- Maths stays Latin in data (`x`, Latin digits); Arabic digits and `س` only at display time (CLAUDE.md *Conventions*).
- **`verified` / `verificationSource` / `check` are never set** on a draw question or its key: nothing auto-checks a drawing; marking stays with the teacher (spec §4).
- The `graph` chip id and `FORMAT_KINDS` order are persisted: **append, never insert or rename** (CLAUDE.md, *Picker order is persisted state*). This plan adds no `FormatKind`.
- The live prompt must stay byte-identical (`worksheetFormatPrompt.test.ts`, `llmGeneratorPromptPin.test.ts` must pass unchanged).
- A drawing is gated by `resolveFigure` wherever it is read; the gate **fails whole and never repairs**. The blank shape is accepted only through an explicit opt-in (`allowBlank`), never by default.
- **The finished figure is an answer.** Any path that hands a worksheet to a student (homework material copy, send-to-class) must not carry it.
- No `sed -i` / `perl -pi` on source; named-path `git add`; explicit `.ts` import extensions in `lib/*` tests; mobile tests cannot import `react-native`/`expo-*`; no import cycles (put shared helpers in a leaf).
- A change users can see adds a «ما الجديد» entry (`artifacts/mobile/services/whatsNew.ts`), dated the day it merges; the write-up goes at the TOP of `docs/status-log.md`.
- Web entry bundle ceiling 23 MiB (`scripts/check-web-bundle-size.mjs`).
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb`. PR stays a draft. Push only to `claude/busy-shannon-bm62hn`.

## Design decisions (rulings, in advance)

1. **Draw families in 1b** — all for «العلاقات بين الزوايا» (Grade 7), the lesson 1a built figures for; each from one parameter set, so stem, blank, finished figure and key text cannot disagree:
   - `angle`: «ارسم الزاوية AOB التي قياسها θ°، ورأسها O وأحد ضلعيها OA». Blank: one ray OA. Finished: OA and OB at θ°, arc given θ.
   - `supplement`: «A و O و C على استقامة واحدة والزاوية AOB = θ°. ارسم الشعاع OC ثم أوجد قياس الزاوية BOC». Blank: rays OA, OB, arc given θ. Finished: adds OC at 180°, arc BOC given 180 − θ.
   - `vertical`: «ارسم OC امتدادًا للشعاع AO وOD امتدادًا للشعاع BO، ثم أوجد قياس الزاوية COD». Blank: rays OA, OB, arc given θ. Finished: adds OC, OD, arc COD given θ.
   The existing coordinate `graph` family stays and wins whenever the lesson has a graph item (the two are disjoint in practice).
2. **Blank = a single-ray angles figure, opt-in.** `resolveFigure(raw, { allowBlank: true })` accepts `{ kind:'angles', rays:[one], arcs:[] }`; without the option such a figure is refused, exactly as today. Only the draw format's print path passes the option.
3. **A draw question keeps the blank and the finished figure in `format`, not in `question.visual`.** `question.visual` stays unset, so every 1a consumer of `visual` (edits, send payload, slides, text export) sees nothing new, and `resolveFigure(q.visual)` is never asked to accept a blank.
4. **Edits.** Any edit to a draw question's text, options or answer drops its `format` (and so its two figures), as `applyWorksheetAnswerEdit` already does for every non-`graph` format. The question stays, as plain text. (The edit-drops-drawing rule of spec §2, unchanged.)
5. **Paper-only.** A draw question is omitted from the send-to-class payload and the answer key is renumbered; the send sheet says how many were left out. (A digital exam cannot take a drawing, and a `short_answer` that says «ارسم…» is unanswerable.)
6. **Homework material copy** strips `finished` by field name (`ANSWER_FIELDS` in `materialCopy.ts`) — found while planning: `studentCopy` strips answers by name at any depth, so a new answer-bearing field is served until it is listed.

## File Structure

- `lib/figure/src/angles.ts`, `gate.ts`, `drawing.ts`, `alt.ts` (+ tests): the blank shape.
- `lib/math-practice/src/drawBank.ts` (new), `formatsBank.ts`, `index.ts` (+ tests): the draw pick and chip availability.
- `artifacts/mobile/services/ai/AIService.ts`, `ai/worksheetFormats.ts`, `formatPrintHtml.ts`, `exportHtml.ts`, `exportText.ts`/`share` path, `classDeck.ts`, `worksheetAssignment.ts`, `components/ui/SendWorksheetSheet.tsx`, `whatsNew.ts`, `i18n.ts` (+ tests).
- `artifacts/api-server/src/modules/homework/materialCopy.ts` (+ test).
- `docs/status-log.md`.

---

### Task 1: `lib/figure` — the blank angles figure (opt-in)

**Files:**
- Modify: `lib/figure/src/angles.ts` (`resolveAngles`), `lib/figure/src/gate.ts` (`resolveFigure`), `lib/figure/src/drawing.ts` (`layoutAngles`), `lib/figure/src/alt.ts`
- Test: `lib/figure/src/__tests__/angles.test.ts`, `drawing.test.ts`, `alt.test.ts`, `adversarial.test.ts`

**Interfaces:**
- Consumes: `AnglesFigure`, `resolveFigure`, `layoutAngles(figure, {w,h}, lang)`, `figureSvg`, `figureAltText` (slice 1a).
- Produces: `resolveFigure(raw: unknown, opts?: { allowBlank?: boolean }): Figure | null`; `resolveAngles(raw, opts?)` likewise; `isBlankAngles(f: Figure): boolean` (true for an angles figure with exactly one ray and no arc), exported from the package index. `layoutAngles` and `figureSvg` draw a blank (vertex dot, the ray, its label, no arc); `figureAltText` describes it.

- [ ] **Step 1: Write the failing tests** (add to `angles.test.ts`)

```ts
const BLANK = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] } as const;

describe('blank angles figure (opt-in)', () => {
  it('is refused by default and accepted with allowBlank', () => {
    assert.equal(resolveFigure(BLANK), null);
    assert.deepEqual(resolveFigure(BLANK, { allowBlank: true }), BLANK);
  });
  it('accepts only the exact blank shape under the option', () => {
    const o = { allowBlank: true };
    assert.equal(resolveFigure({ ...BLANK, rays: [] }, o), null);                       // no ray
    assert.equal(resolveFigure({ ...BLANK, rays: [{ deg: 0 }, { deg: 90 }] }, o), null);  // two rays, no arc: not a blank
    assert.equal(resolveFigure({ ...BLANK, arcs: [{ from: 0, to: 0, given: 30 }] }, o), null);
    assert.equal(resolveFigure({ ...BLANK, rays: [{ deg: 360 }] }, o), null);
    assert.equal(resolveFigure({ ...BLANK, rays: [{ deg: 0, label: 'AB' }] }, o), null);
  });
  it('does not loosen a normal figure: zero arcs with two rays stays refused under the option', () => {
    assert.equal(resolveFigure({ ...STRAIGHT, arcs: [] }, { allowBlank: true }), null);
  });
  it('isBlankAngles tells them apart', () => {
    assert.equal(isBlankAngles(resolveFigure(BLANK, { allowBlank: true })!), true);
    assert.equal(isBlankAngles(resolveFigure(STRAIGHT)!), false);
  });
});
```
Add to `drawing.test.ts` / `alt.test.ts` (use that file's helpers): a blank lays out one ray primitive with its label and no arc primitive, every coordinate finite and inside the viewport; `figureAltText(blank, 'ar'|'en')` names the vertex and the ray and says nothing about a measure. Add to `adversarial.test.ts`: 200 random objects near the blank shape, none resolves without the option (property: `resolveFigure(x) === null` for every blank-shaped `x`).

- [ ] **Step 2: Run to confirm failure.** `cd lib/figure && pnpm test` — FAIL (`isBlankAngles` not exported; `resolveFigure` ignores the option).

- [ ] **Step 3: Implement.** In `resolveAngles`, take `opts?: { allowBlank?: boolean }`. Before the `minRays`/arc-count checks: if `opts?.allowBlank && rays.length === 1 && arcs array is empty`, validate that one ray exactly as a normal ray (integer `deg` 0–359, optional label per `isLabel`, no clash with the vertex name) and return it with `arcs: []`. Everything else is the existing path, unchanged. `resolveFigure(raw, opts?)` passes `opts` to `resolveAngles` only. `isBlankAngles` = `kind === 'angles' && rays.length === 1 && arcs.length === 0`. `layoutAngles` and `figureAltText` must not assume an arc exists.
- [ ] **Step 4: Run** `pnpm test` in `lib/figure` — all pass; run `pnpm run typecheck` at the root.
- [ ] **Step 5: Commit** `lib/figure: a blank angles figure, accepted only with allowBlank` (named paths, trailers).

---

### Task 2: `lib/math-practice` — the draw bank and chip availability

**Files:**
- Create: `lib/math-practice/src/drawBank.ts`
- Modify: `lib/math-practice/src/formatsBank.ts` (`formatSupported`, `pickForFormat`, `GraphPick` union), `lib/math-practice/src/index.ts` (export `DrawPick`, `drawAnglesLesson`)
- Test: `lib/math-practice/src/__tests__/drawBank.test.ts`

**Interfaces:**
- Consumes: `AnglesFigure`, `resolveFigure` from `@workspace/figure`; `int`, `pick`, `Rng` from `topicKit.ts`; `KBLesson`.
- Produces:
  ```ts
  export interface DrawPick {
    problem: string;            // the stem, in the requested language (Latin digits)
    blank: AnglesFigure;        // what the student is given
    finished: AnglesFigure;     // what the key shows
    answer: string;             // the key's text, in the requested language
    draw: 'angle' | 'supplement' | 'vertical';
  }
  export function drawAnglesLesson(topic: string, kb: KBLesson | null): boolean;
  export function pickDraw(topic: string, kb: KBLesson | null, lang: 'ar' | 'en', session: Set<string>, rng?: Rng): DrawPick | null;
  ```
  `FormatKind` is unchanged. `formatSupported('graph', …)` is true when the lesson has a graph item **or** `drawAnglesLesson(...)`. `pickForFormat('graph', …)` returns the existing `GraphPick` when a graph item exists, else `pickDraw(...)` (adding `DrawPick` to its return union).

**Content (exact):**
- `drawAnglesLesson`: true when any of `[topic, kb?.titleAr, kb?.titleEn]` matches `/العلاقات\s*بين\s*الزوايا|relationships?\s*between\s*angles|angle\s*relations/i`, and the lesson is not chemistry (`isChemContext`). Use the **same normalisation** `geometry.ts:709`'s `T('angle_relations', /^العلاقات بين الزوايا$/ …)` is matched with — read how `T` normalises titles and reuse it, so the chip and the bank agree on which lessons are this lesson.
- θ is a multiple of 5 in `[30, 150]` for all three draws. Rays are labelled A, B, C, D with vertex `O`.
- `angle`: `blank` = rays `[{deg:0,label:'A'}]`, arcs `[]`. `finished` = rays `[{0,A},{θ,B}]`, arcs `[{from:0,to:1,given:θ}]`. ar: `ارسم الزاوية AOB التي قياسها ${θ}°، رأسها O وأحد ضلعيها OA المرسوم.` en: `Draw angle AOB measuring ${θ}°, with vertex O and one arm OA (already drawn).` answer ar: `الضلع OB يصنع ${θ}° مع OA (تُقاس بالمنقلة من OA).` en: `Arm OB makes ${θ}° with OA (measured with a protractor from OA).`
- `supplement`: `blank` = rays `[{0,A},{θ,B}]`, arcs `[{from:0,to:1,given:θ}]`. `finished` = rays `[{0,A},{θ,B},{180,C}]`, arcs `[{0,1,given:θ},{1,2,given:180−θ}]`. ar: `النقاط A و O و C على استقامة واحدة، والزاوية AOB = ${θ}°. ارسم الشعاع OC على امتداد AO، ثم أوجد قياس الزاوية BOC.` answer ar: `BOC = 180° − ${θ}° = ${180−θ}°` (en analogous).
- `vertical`: α = `10 * int(rng, 0, 17)`. `blank` = rays `[{α,A},{α+θ,B}]`, arc `{0,1,given:θ}`. `finished` = rays `[{α,A},{α+θ,B},{α+180,C},{(α+θ+180)%360,D}]`, arcs `[{0,1,given:θ},{2,3,given:θ}]`. ar: `ارسم الشعاع OC امتدادًا للشعاع AO، والشعاع OD امتدادًا للشعاع BO، ثم أوجد قياس الزاوية COD.` answer ar: `COD = ${θ}° لأن الزاويتين المتقابلتين بالرأس متساويتان.`
- `session` ids: `draw:${draw}:${θ}` — a pick already in the session is re-rolled (up to 20 tries, then `null`); a successful pick adds its id.

- [ ] **Step 1: Write the failing tests** (`drawBank.test.ts`; a seeded `rng` helper if `topicKit.ts` exports one — otherwise a small LCG):
  1. Over 300 seeds × 3 draws: `resolveFigure(finished)` is non-null; `resolveFigure(blank, {allowBlank:true})` is non-null; for `supplement`/`vertical`, `resolveFigure(blank)` is non-null **without** the option (a normal figure), for `angle` it is null.
  2. Every ray of `blank` appears in `finished` with the same `deg` and label (the finished figure *contains* the blank).
  3. The numbers: the θ in the stem (`/(\d+)°/`) equals the given arc of `blank` (supplement/vertical) or of `finished` (angle); the number in `answer` equals the key computed independently: `angle` → θ, `supplement` → 180 − θ, `vertical` → θ. (Recompute from the figure's rays with `arcSpan`, not from the draft's own variables.)
  4. **No giveaway on the paper:** for `supplement` and `vertical`, the printed given arcs of `blank` do not include the answer number unless it equals θ by the lesson's own rule (`vertical`: the answer *is* θ, so a `vertical` blank may show θ — assert instead that `blank` has no arc between C and D, i.e. the unknown arc is absent).
  5. `answer` and `problem` contain no Arabic digits and, in `en`, no Arabic script.
  6. `formatSupported('graph', 'العلاقات بين الزوايا', kb7)` is true for the Grade 7 lesson and still false for a lesson with no graph item and no draw (e.g. another Grade 7 geometry lesson); a Grade 10 lesson with a graph item still gets a `GraphPick`.
  7. `pickForFormat('graph', …)` for the angles lesson returns a `DrawPick` (`'finished' in pick`), adds to the session, and never returns the same id twice within one session until the pool is exhausted.
  8. A chemistry topic that mentions «زوايا» (e.g. «زوايا الروابط») is **not** a draw lesson.
- [ ] **Step 2: Run** `cd lib/math-practice && pnpm test` — FAIL.
- [ ] **Step 3: Implement** `drawBank.ts` and the two `formatsBank.ts` changes. `drawBank.ts` imports only from `@workspace/figure`, `topicKit.ts` and types (no import from `formatsBank.ts`: avoid a cycle; `formatsBank.ts` imports `drawBank.ts`).
- [ ] **Step 4: Run** `pnpm test` in `lib/math-practice` (all pass, incl. `devLoadOrder.test.ts`) and the root typecheck.
- [ ] **Step 5: Commit** `math-practice: the draw bank for «العلاقات بين الزوايا» and the ارسم chip's availability`.

---

### Task 3: Mobile — the `draw` format, the paper and the key

**Files:**
- Modify: `artifacts/mobile/services/ai/AIService.ts` (`WorksheetQuestionFormat`), `services/ai/worksheetFormats.ts` (`buildFormatQuestion`), `services/formatPrintHtml.ts` (`formatBodyHTML`, `formatKeyExtraHTML`), `services/exportHtml.ts` (the key-slide sizing at the `graph` check near line 1401; the card cost near 1372), the text-export path (`formatWorksheetText` in `services/share`/`exportText.ts`)
- Test: `services/__tests__/worksheetFormats.test.ts`, `formatPrintHtml.test.ts`, `exportHtml.test.ts` (or a new `drawFormat.test.ts` inside `services/__tests__/`), `exportVisualConsumers.test.ts`

**Interfaces:**
- Consumes: `DrawPick`, `pickForFormat` (Task 2); `resolveFigure(raw, {allowBlank})`, `figureSvg`, `figureAltText` (Task 1); `questionVisualHTML` and the SVG sizing helper 1a added in `exportHtml.ts`.
- Produces: `WorksheetQuestionFormat` gains `| { kind: 'draw'; stem: string; blank: Figure; finished: Figure }`; `buildFormatQuestion('graph', ctx)` returns, for a draw pick, a section `{ type: 'graph', title: 'ارسم'/'Draw the graph' (unchanged), questions: [{ text: stem, points, fromBank: true, format: {kind:'draw', …} }] }` and `key: { answer: pick.answer }` (no `solution`, no `check`, no `verified`).

- [ ] **Step 1: Write the failing tests.**
  - *Builder:* for the Grade 7 lesson, `buildFormatQuestion('graph', ctx)` yields `format.kind === 'draw'`; `format.stem === question.text`; both figures pass `resolveFigure` (blank with `allowBlank`); the key has no `verified`/`check`; Grade 10 graph lesson still yields `kind: 'graph'` (regression).
  - *Paper (student):* `formatBodyHTML(draw, isAr)` contains an `<svg` for the blank and a labelled answer line, and **does not contain** any text of the finished figure's extra labels: build a draw where the finished figure has a ray label `Z` the blank lacks and assert `Z` is absent from the student HTML (the student paper must never carry the finished figure). A blank that fails the gate renders no `<svg` and no throw.
  - *Key:* `formatKeyExtraHTML(draw, isAr)` contains an `<svg` for the finished figure (the label `Z` is present); for any other non-graph kind it is still `''`.
  - *Worksheet HTML:* `buildWorksheetHTML` with answers off has the blank and not the finished figure; with answers on, the key row for that question contains the finished figure and carries `ak-graph` (unbreakable row).
  - *Key slides:* the handout key-slide planner gives a draw row the wide-row cost of a graph row (no clipped row across 20 random worksheets — mirror 1a's paging test).
  - *Text export:* `formatWorksheetText` prints the stem and, with the key, the answer text; it prints the blank's alt line (`figureAltText`) under the stem, like 1a's `visual` alt line, and nothing for the finished figure on the student copy.
  - *Edit:* `applyWorksheetAnswerEdit` and the text/option edits on a draw question drop `format` (assert `format` is `undefined` after), leaving `text`.
- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test` (focused: `node --experimental-strip-types --test services/__tests__/<file>`) — FAIL.
- [ ] **Step 3: Implement.** Let the typechecker find every `switch (f.kind)` / `format.kind` site (`pnpm run typecheck` at the root after adding the union member); the known ones are listed under Files. Print sizing: reuse 1a's SVG helper at the worksheet figure size; the blank sits under the stem, before the answer line. Keep Latin letters for ray labels in both languages (labels are not maths text; `figureSvg` already handles `lang`).
- [ ] **Step 4: Run** the full mobile suite, the `api-server` build+test (unchanged expected), root typecheck, `pnpm --filter ... build:web` entry size.
- [ ] **Step 5: Commit** `mobile: the draw format — blank on the paper, finished figure in the key`.

---

### Task 4: Paper-only — the other consumers

**Files:**
- Modify: `artifacts/mobile/services/worksheetAssignment.ts`, `components/ui/SendWorksheetSheet.tsx`, `services/classDeck.ts` (the format switch near lines 312 and 386), `services/i18n.ts`; `artifacts/api-server/src/modules/homework/materialCopy.ts`
- Test: `services/__tests__/worksheetAssignment*.test.ts`, `classDeck.test.ts`, `artifacts/api-server/src/modules/homework/__tests__/materialCopy.test.ts`

**Interfaces:**
- Consumes: `WorksheetQuestionFormat` with `draw` (Task 3).
- Produces: `worksheetSendPayload(ws)` omits every question whose `format.kind === 'draw'` and renumbers `answerKey[].num` so each remaining item still points at its question (the key maps by flat position); `paperOnlyCount(ws): number` (exported) for the sheet's note. `studentCopy` drops `finished`.

- [ ] **Step 1: Write the failing tests.**
  - *Send payload:* a worksheet with questions [plain, draw, plain] and key nums 1,2,3 → payload has two questions and key nums 1,2 whose answers are the first and third originals; section order kept; an all-draw section disappears (no empty section); `paperOnlyCount` = 1; a worksheet without draw is byte-identical to before (deep-equal against the old output for 20 fixtures including every existing format kind).
  - *Send sheet:* when `paperOnlyCount > 0` it shows a one-line note (Arabic + English in `i18n.ts`, plural-safe: «سؤال واحد للرسم» / «سؤالان» / «N أسئلة»; en `1 drawing question stays on paper`); when 0, nothing changes. (If the sheet is a component the node runner cannot load, put the sentence builder in a pure helper next to `worksheetAssignment.ts` and test that.)
  - *Deck:* `buildDeckFromWorksheet` on a worksheet with a draw question gives a question slide (stem) and a reveal slide with the key text, and no `visual` that carries the finished figure; no exception.
  - *Material copy (API):* `studentCopy({ format: { kind:'draw', stem:'s', blank:{…}, finished:{…} } })` has `blank` and `stem` but no `finished`; a worksheet with `answerKey` and a draw question loses both.
- [ ] **Step 2: Run** each package's tests — FAIL.
- [ ] **Step 3: Implement.** Add `"finished"` to `ANSWER_FIELDS` (with a comment: `// WorksheetQuestionFormat draw → the finished figure`). **Do not** add `blank`. The API's `fromWorksheet.ts` / `worksheetRequest.ts` need no change (a `draw` format reaching them is ignored as an unknown kind and the question goes through as text) — add one test in `worksheetRequest.test.ts` pinning that a `draw` format is dropped, not refused.
- [ ] **Step 4: Run** mobile + api-server (`pnpm build` first) + root typecheck.
- [ ] **Step 5: Commit** `draw questions are paper-only: not sent to a class, never in a homework copy`.

---

### Task 5: Entry, look, write-up, verification

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (+ i18n if it holds strings), `docs/status-log.md` (top), `STATUS.md` only if a line there stops being true
- Test: existing `whatsNew.test.ts`; a full-run verification

- [ ] **Step 1: «ما الجديد».** Add one entry, dated 2026-12-07 or the merge day (a later date stays hidden until it comes), `id` new and never changed after, no `toolId` (not a new tool). Arabic copy, to be read before shipping: title «ارسم: رسم على الورقة»; body «صار خيار «ارسم» في ورقة العمل يعمل لدرس «العلاقات بين الزوايا»: يرسم الطالب زاوية أو يكمل شكلًا على الورقة، وتجد الشكل مرسومًا كاملًا في مفتاح الإجابة.» Route: the worksheet screen. `whatsNew.test.ts` must pass.
- [ ] **Step 2: Look.** `pnpm run dev:mobile:web` (do not start Expo with `CI=1`), Grade 7 «العلاقات بين الزوايا», tick «ارسم»: (a) the chip is enabled and, for a lesson with no draw family, still reads «غير متاح لهذا الدرس»; (b) generate 30 worksheets (all three draws, both languages) and read every stem against its blank and finished figure — check each key yourself (CLAUDE.md: read the questions and check each answer key); (c) print preview: blank under the stem, nothing of the finished figure on the student copy, finished figure in the key, no row split across a page; (d) the on-screen worksheet shows the blank where the question is shown — if an on-screen viewer ignores `format` bodies today (as it does for `graph`), say so and record it as a limit rather than inventing a renderer; (e) send to a class: the note appears and the draw question is absent. Screenshots at `deviceScaleFactor: 2` into the scratchpad.
- [ ] **Step 3: Write-up** at the TOP of `docs/status-log.md`: what was built, what was and was not verified (state which checks ran), known limits (paper-only; one lesson; the on-screen caveat from Step 2; `ارسم` still only coordinate graphs for Grade 10), and that 1b has **no live path and no flag**.
- [ ] **Step 4: Full verification**, on the final tree: root typecheck; `lib/figure`, `lib/math-practice`, `lib/curriculum` (test + verify) tests; `api-server` `pnpm build` then `pnpm test`; mobile `pnpm test`; `python -X utf8 test_equations.py` in `artifacts/math-verifier`; `build:web` and `scripts/check-web-bundle-size.mjs`. Report each count.
- [ ] **Step 5: Commit** `Draw questions: entry and write-up`.

---

## Self-review

- **Spec coverage (§4 and 1b):** `draw` format with a blank and a finished figure → Tasks 1–3; chip enabled by a draw-capable family, `graph` kept as one draw family → Task 2 (`formatSupported`, `pickForFormat`); finished figure printed in the key → Task 3; marking stays with the teacher, nothing verified → Global Constraints and Task 3 tests; «ما الجديد» → Task 5. The spec's «live prompt» half is explicitly corrected above.
- **Placeholder scan:** none; the integration tasks name their sites and tests, and defer only to the typechecker for the enumerated switch sites.
- **Type consistency:** `DrawPick` fields (`problem`, `blank`, `finished`, `answer`, `draw`) are the ones Task 3 reads; `resolveFigure(raw, { allowBlank })` is the one Task 3's print path calls; `finished` is the name Task 4 adds to `ANSWER_FIELDS`.
