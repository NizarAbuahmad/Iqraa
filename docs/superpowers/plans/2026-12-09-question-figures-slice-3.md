# Question figures, slice 3 — number lines and counters (Grades 1–2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Grade 1–2 worksheet and quiz questions about jumps on a number line, a number's place on a line, tens-and-ones models and counting objects carry a drawing whose count *is* the question's data: the stem never also states the number the student is asked to read or count.

**Architecture:** Two new kinds in the `Figure` union (`lib/figure`: gate, layout to the existing `Prim`s, SVG, alt text, answer-agreement and giveaway guards) — `number-line` and `counters` — then offline families hooked into existing Grade 1–2 lessons behind the slice-1a request-level `figures` opt-in, and the live path generalised from "angles / shape" to "figure kinds for this topic and grade" behind the same `QUESTION_FIGURES_LIVE` flag. Everything slices 1a/2 built for `visual` (storage, edits, exports, deck, send payload, student re-gate) is kind-generic and is reused, not rebuilt.

**Tech Stack:** TypeScript; `lib/figure`, `lib/math-practice`, `artifacts/api-server`, `artifacts/mobile`.

**Spec:** `docs/superpowers/specs/2026-12-06-question-figures-design.md` (§1 kinds, §3 generators, Risks — especially «Grade 1–2 counters must not be mistaken for decoration»). Slices 1a, 1b, 2 (`docs/superpowers/plans/2026-12-06-…-slice-1a.md`, `2026-12-07-…-slice-1b.md`, `2026-12-08-…-slice-2.md`) are the base, on branch `claude/busy-shannon-bm62hn`, draft PR #1629.

## What this plan decides that the spec left open

- **Lessons served** (read from `lib/curriculum/src/data/iqra_curriculum_g1_math_sem1/2.json` and the bank in `lib/math-practice/src/early.ts`; bank ids in brackets): Grade 1 «الجمع باستعمال خط الأعداد» [`line_add`] and «الطرح باستعمال خط الأعداد» [`line_sub`] (both are `numberLineAdd`), «العد القفزي» [`skip_g1`]; Grade 2 «تمثيل الأعداد على خط الأعداد» [`number_line_g2`] and «العد بالواحدات والعشرات والمئات»'s jumps; Grade 1 place value «الآحاد والعشرات» [`tens_ones_b`] and «تمثيل الأعداد ضمن منزلتين» [`tens_ones_c`]; Grade 1 «مكونات العدد 10» [`make_ten`] (ten-frame); Grade 1 «الطرح بإيجاد عشرة» [`sub_make_ten_g1`] (crossed-out objects). No other lesson is touched.
- **Counters print nothing.** A `counters` figure contains no text primitive at all (no digits, no letters). Its alt text names what is drawn («أعمدة عشرات ومكعبات آحاد») and **never how many** — the count is the question's data. The cost, stated in the write-up: a student who cannot see the figure needs the question read aloud.
- **A `number-line` prints tick labels only at its ends** (or nowhere), plus the value of each *given* point. An unknown point never prints its value, **and a line that labels every tick may not carry an unknown point** (the neighbours would give it away).
- **Answers are checked against what the figure determines, fail-closed:** a bare-number key must be one of the quantities the figure's own numbers determine (listed per kind below); if not, the drawing is dropped (the question and its key stay). A key equal to a number the figure *prints* with nothing producing it is a leak and also drops the drawing.
- **Unknown mark in Grades 1–2 is «؟» (`?`) only** — never a letter.
- **Limits are integers**; Grade 1 works within 20 (and 100 for tens), Grade 2 within 1000; the gate allows 0–1000.

## Global Constraints

- Maths stays Latin in data; Arabic digits are produced only at draw time by `mathText` (`drawing.ts`). A printed value goes through `mathText`.
- **`verified` / `check` / `verificationSource` are never set** on a figure question or its key (spec §3, CLAUDE.md).
- **The giveaway rule is the central risk (spec):** the unknown's value is never printed; the stem never states a number the figure draws as the thing to read/count. A test per kind must *try* to print an unknown / state the count.
- The gate **fails whole and never repairs.** Hostile payloads (wrong types, NaN, non-integers, huge numbers, extra keys, `__proto__`) return `null`. Figures stay under `FIGURE_LIMITS.maxBytes` (1500) and nothing imports `react-native`.
- Offline: opt-in per request (`AIRequest.figures`, set only by the worksheet and quiz screens); a default draw is **byte-identical** to today (`rng` untouched when `figures` is off — pinned by a golden recorded *before* any hook is edited, as slice 2's R1). Live: behind `QUESTION_FIGURES_LIVE`; with it off every prompt, pool key and stored output is byte-identical to today (the existing pin tests pass unchanged).
- No `sed -i` / `perl -pi`; named-path `git add`; explicit `.ts` import extensions in `lib/*` tests; mobile tests cannot import `react-native`/`expo-*`; no import cycles (`lib/math-practice` `devLoadOrder.test.ts` stays green).
- A user-visible change adds a «ما الجديد» entry (new id, dated the day it merges); the write-up goes at the TOP of `docs/status-log.md`; web entry bundle ceiling 23 MiB.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb`. PR stays a draft; push only to `claude/busy-shannon-bm62hn`.

## The parameter shapes (used by every task)

```ts
/** A marked point. `given` prints its value under the tick; `unknown` prints only «؟» above the dot and its tick label is never printed. */
export type LinePoint = { at: number; show: 'given' | 'unknown'; letter?: string /* '?' only, and only when unknown */ };
export type NumberLineFigure = {
  kind: 'number-line';
  from: number; to: number;     // integers, 0 <= from < to <= 1000
  step: number;                 // one of 1, 2, 5, 10, 20, 50, 100; (to - from) % step === 0; at most 20 intervals
  labels: 'ends' | 'every' | 'none';   // which ticks print their value (never an unknown point's tick)
  points?: LinePoint[];         // 0–3, distinct `at`, each on a tick; at most one unknown
  jumps?: { from: number; to: number }[];  // 0–10 arcs above the line, each endpoint on a tick, from !== to, chained (jump[i].to === jump[i+1].from), all one direction
};
export type CountersFigure =
  | { kind: 'counters'; mode: 'base-ten'; tens: number; ones: number }            // tens 0–9 rods, ones 0–9 cubes, tens + ones >= 1
  | { kind: 'counters'; mode: 'ten-frame'; filled: number; frames?: 1 | 2 }       // frames default 1; filled 0..10*frames
  | { kind: 'counters'; mode: 'groups'; shape: 'circle' | 'square' | 'star'; groups: { n: number; crossed?: number }[] }; // 1–4 groups, n 1–20, crossed 0..n, total n <= 20
```
Gate rules (all constants in `FIGURE_LIMITS`): everything above, plus: `show:'unknown'` ⇒ `letter === '?'`, any other `show` has no `letter`; `labels:'every'` forbids an unknown point; with no `points` and no `jumps` a line is refused (nothing to ask about); jumps need `labels !== 'every'` unless there is no unknown; unknown keys on any object ⇒ `null`; `step`/`mode`/`shape` from their sets.

What each figure *determines* (the keys it can agree with, bare numbers only):
- `number-line`: each unknown point's `at`; `jumps.length`; each jump's length `|to − from|` **in units** (not in ticks); the chain's net `|last.to − first.from|`; the `at` of every point.
- `counters`: base-ten `{10·tens+ones, tens, ones}`; ten-frame `{filled, 10·frames − filled}`; groups `{each n, each crossed, each n−crossed, Σn, Σcrossed, Σ(n−crossed)}`.
Leak (printed numbers): `number-line` prints end labels (`from`, `to`; every tick when `labels:'every'`) and each given point's `at`; a key equal to a printed number with no unknown/determined quantity producing it is a leak. `counters` prints nothing, so it has no leak.

## File Structure

- `lib/figure/src/types.ts`, `limits.ts`, `gate.ts`, `index.ts`, `alt.ts`, `svg.ts` (dispatch); new `numberLine.ts` + `numberLineLayout.ts`, `counters.ts` + `countersLayout.ts`; `angles.ts` `figureAnswerAgrees`/`figureLeaksAnswer` delegate; tests; shared fixtures in `lib/figure/src/__tests__/lineGen.ts` and `countersGen.ts` (seeded generators, as `shapeGen.ts`).
- `lib/math-practice/src/numberLineFigure.ts`, `countersFigure.ts` (new), `early.ts` (hooks), tests, golden fixture.
- `artifacts/api-server/src/lib/figurePrompt.ts`, `prompts.ts`, `generationKey.ts`, `routes/generate.ts` + tests.
- `artifacts/mobile` — `shapeConsumers.test.ts` pattern for the two kinds; `whatsNew.ts`, `i18n.ts`; `docs/status-log.md`.

---

### Task 1: `lib/figure` — the `number-line` kind

**Files:**
- Create: `lib/figure/src/numberLine.ts` (`resolveNumberLine`, `lineAnswerAgrees`, `lineLeaksAnswer`), `lib/figure/src/numberLineLayout.ts` (`layoutNumberLine`), `lib/figure/src/__tests__/lineGen.ts` (exported fixtures `LINE_JUMP_ADD`, `LINE_JUMP_SUB`, `LINE_POINT`, `LINE_COUNT_JUMPS` and a seeded `randomLine(seed)` generator), `lib/figure/src/__tests__/numberLine.test.ts`, `numberLineLayout.test.ts`
- Modify: `types.ts` (add `LinePoint`, `NumberLineFigure`; add to `Figure`), `limits.ts` (line limits), `gate.ts` (`resolveFigure` dispatches `kind:'number-line'`), `angles.ts` (`figureAnswerAgrees`/`figureLeaksAnswer` delegate for `number-line` before their angle-only early return, behaviour for angles/shape byte-for-byte), `alt.ts`, `svg.ts`, `index.ts`; plus any consumer file that fails to typecheck now that `Figure` gained a member (`artifacts/mobile/components/ui/FigureView.tsx` / `DrawingView.tsx` route it to `layoutNumberLine` — the smallest change that compiles, as slice 2's did for `shape`).
- Test: additions to `alt.test.ts`, `svg.test.ts`, `adversarial.test.ts`.

**Interfaces:**
- Consumes: `Drawing`, `Prim`, `mathText`, `isRec`, `isNum`, `numberIn` (leaf), `FIGURE_LIMITS`, `resolveFigure`.
- Produces: `resolveNumberLine(raw: Rec): NumberLineFigure | null`; `lineAnswerAgrees(f, answer: string): boolean`; `lineLeaksAnswer(f, answer: string): boolean`; `layoutNumberLine(f, box: { w: number; h: number }, lang: 'ar' | 'en'): Drawing`; `resolveFigure` returns it; `figureSvg` and `figureAltText` handle it. Fixtures exported from `lineGen.ts`: `LINE_JUMP_ADD = {kind:'number-line',from:0,to:20,step:1,labels:'ends',points:[{at:6,show:'given'},{at:11,show:'unknown',letter:'?'}],jumps:[6→7,7→8,8→9,9→10,10→11 as {from,to}]}`, `LINE_JUMP_SUB` (right-to-left, start 15 given, land 11 unknown), `LINE_POINT = {from:200,to:300,step:10,labels:'ends',points:[{at:240,show:'unknown',letter:'?'}]}`, `LINE_COUNT_JUMPS` (both ends of a 5-jump chain given, no unknown).

- [ ] **Step 1: Write the failing tests.**
  - Gate accepts each fixture and a 2-jump-by-5 line (`from:0,to:50,step:5`); refuses: non-integers, negatives, `to <= from`, `to > 1000`, `step` outside the set, `(to-from)%step`, more than 20 intervals, a point or jump endpoint off a tick or outside the range, duplicate point `at`, two unknown points, an unknown with letter other than `'?'`, a given with a letter, `labels:'every'` with an unknown point, a line with no `points` and no `jumps`, jumps not chained, jumps in mixed directions, a zero-length jump, 11 jumps, 4 points, an extra key, `__proto__`, a body over `maxBytes`.
  - **Giveaway test:** over 300 random valid lines containing an unknown point, `layoutNumberLine(f, {w:320,h:140}, lang)` in both languages has **no text primitive** whose digit run (bidi isolates stripped, Arabic-Indic folded to Latin) equals the unknown's `at`, **except** where that same number is also an end label or a given point (excluded explicitly; assert the excluded share is < 25 %); `figureAltText` never contains the unknown's `at` as a digit run (same exclusion).
  - Agreement/leak per the "What each figure determines" list: `LINE_JUMP_ADD` agrees with `'11'` (unknown), `'5'` (jump count and net displacement), `'٥'`, `'11 '`; disagrees with `'7'`; `LINE_POINT` agrees with `'240'`, disagrees with `'250'`; a line with no unknown agrees with anything. Leak: for `LINE_COUNT_JUMPS` with ends 0 and 20 and given points 4 and 9, key `'20'`, `'4'`, `'9'`, `'0'` leak; `'5'` does not; words never leak. Keys with `=`/units follow slice 2's `answerNumber` convention (judge the right-hand side of a single `=`; strip a trailing unit `سم|م|cm|m` is irrelevant here — a bare number or `x = n` only).
  - Layout: every coordinate finite and inside the box for 4 box sizes × both languages × 200 random lines; the line is to scale (a point at 25 % of the range sits at 25 % of the line within 2 %); ticks are evenly spaced; labels at the ends only when `labels:'ends'`, at every tick when `'every'` (and never at an unknown point's tick), none when `'none'`; each jump draws one arc `path` (+ arrowhead) above the line, in the right direction (arrowhead at `to`); text labels do not overlap (reuse the `widthOf`/placement helpers shapes used); a RTL (`ar`) line still increases left to right (numbers are not mirrored — assert it).
  - Alt text, both languages: «خط أعداد من ٠ إلى ٢٠، عليه نقطة معلومة عند ٦، وقفزات … ونقطة مجهولة» — names the range and given points, states the number of jumps and their direction, and says an unknown point exists without its value.
  - Adversarial property (200 mutated near-valid objects never throw; `resolveFigure(x)` non-null ⇒ re-resolving its output is `deepEqual`).
  - Regression: all existing figure tests unchanged and passing (baseline `lib/figure` **305**).
- [ ] **Step 2: Run** `cd lib/figure && pnpm test` — FAIL.
- [ ] **Step 3: Implement.** Draw to scale on a margin-padded line; ticks short, every `step`; arcs as quadratic `path`s above the line, arrowheads as a small path at `to`; unknown dot drawn with «؟» above it (via `mathText('?', lang)`); given dot labelled under its tick with `mathText(String(at))`. Reuse `Prim`; add no primitive type. Keep `numberIn` in its leaf; no new cycles.
- [ ] **Step 4: Run** `pnpm test` in `lib/figure` (report before/after), then the root `pnpm run typecheck`.
- [ ] **Step 5: Commit** `lib/figure: the number-line kind — ticks, points, jump arcs`.

---

### Task 2: `lib/figure` — the `counters` kind

**Files:**
- Create: `lib/figure/src/counters.ts` (`resolveCounters`, `countersAnswerAgrees`), `lib/figure/src/countersLayout.ts` (`layoutCounters`), `lib/figure/src/__tests__/countersGen.ts` (fixtures `COUNTERS_TENS = {mode:'base-ten',tens:3,ones:4}`, `COUNTERS_FRAME = {mode:'ten-frame',filled:6}`, `COUNTERS_TAKEN = {mode:'groups',shape:'circle',groups:[{n:15,crossed:6}]}`, `COUNTERS_TWO = {mode:'groups',shape:'square',groups:[{n:7},{n:5}]}`, seeded `randomCounters(seed)`), `__tests__/counters.test.ts`, `countersLayout.test.ts`
- Modify: `types.ts`, `limits.ts`, `gate.ts`, `angles.ts` (`figureAnswerAgrees` delegates for `counters`; `figureLeaksAnswer` returns `false` for it), `alt.ts`, `svg.ts`, `index.ts`, plus the minimal consumer routing (`FigureView.tsx` / `DrawingView.tsx`) so the monorepo typechecks.
- Test: additions to `alt.test.ts`, `svg.test.ts`, `adversarial.test.ts`.

**Interfaces:**
- Consumes: as Task 1 (`Drawing`, `Prim`, `isRec`, `isNum`, `numberIn`, `FIGURE_LIMITS`).
- Produces: `resolveCounters(raw: Rec): CountersFigure | null`; `countersAnswerAgrees(f, answer: string): boolean`; `layoutCounters(f, box, lang): Drawing`; exports `COUNTERS_*` fixtures from `countersGen.ts`.

- [ ] **Step 1: Write the failing tests.**
  - Gate accepts every fixture; refuses: tens or ones > 9 or negative or non-integer, `tens + ones === 0`, `filled` > capacity or negative, `frames` not 1|2, 0 or > 4 groups, `n` outside 1–20, `crossed` > `n` or negative or non-integer, total `n` > 20, `shape` outside the set, mixed-mode keys (e.g. `tens` on a `groups` figure), an extra key, `__proto__`, over `maxBytes`.
  - **Nothing-printed test:** over 300 random valid figures × both languages × 4 box sizes, `layoutCounters` has **zero** `text` primitives, and `figureAltText` contains **no digit** (Latin or Arabic-Indic) and no number word (٠–١٠ in Arabic words, zero–twenty in English). The alt names the kind («أعمدة عشرات ومكعبات آحاد», «إطار عشرة», «مجموعة من الدوائر بعضها مشطوب») and never a count.
  - Agreement per the list above: `COUNTERS_TENS` agrees with `'34'`, `'3'`, `'4'`, `'٣٤'`; disagrees with `'43'`, `'7'`; `COUNTERS_FRAME` agrees with `'6'` and `'4'`, disagrees with `'5'`; `COUNTERS_TAKEN` agrees with `'15'`, `'6'`, `'9'`, disagrees with `'10'`; `COUNTERS_TWO` agrees with `'7'`, `'5'`, `'12'`; words agree (cannot be judged); `leaks` is `false` for every counters figure and every key.
  - Layout: every coordinate finite and inside the box for 4 box sizes × 2 languages × 200 random figures; the count of drawn units equals the parameters — base-ten draws `tens` rod `path`s each divided into ten cells and `ones` cube `path`s; a ten-frame draws `10·frames` empty cells and `filled` solid dots; groups draw exactly `n` objects per group and, for each crossed one, an X made of two `line` primitives (count X marks = Σcrossed); objects never overlap (bounding boxes); the figure is **not mirrored** in Arabic (tens rods on the left, ones cubes on the right in both languages, as a number line increases left to right) — assert it.
  - Adversarial property as Task 1.
  - Regression: all existing figure tests unchanged and passing.
- [ ] **Step 2: Run** `cd lib/figure && pnpm test` — FAIL.
- [ ] **Step 3: Implement.** Counters are drawn with `path` (rods, cubes, cells, stars), `dot` (circle objects, filled ten-frame cells) and `line` (X marks, frame grid). No `text` primitive anywhere. Layout scales objects to the box (smaller objects for 20).
- [ ] **Step 4: Run** `pnpm test` in `lib/figure` and the root `pnpm run typecheck`.
- [ ] **Step 5: Commit** `lib/figure: the counters kind — tens and ones, ten-frame, crossed-out groups`.

---

### Task 3: `lib/math-practice` — the Grade 1–2 families

**Files:**
- Create: `lib/math-practice/src/numberLineFigure.ts`, `lib/math-practice/src/countersFigure.ts`, `lib/math-practice/src/__tests__/numberLineFigure.test.ts`, `countersFigure.test.ts`, `__tests__/earlyGolden.ts` + `__tests__/fixtures/earlyGolden.json`
- Modify: `lib/math-practice/src/early.ts` (nine hooks, each `figures && rng() < p` placed before any other `rng` use, as slice 1a/2)

**Interfaces:**
- Consumes: `LinePoint`/`NumberLineFigure`/`CountersFigure`, `resolveFigure`, `lineAnswerAgrees`, `lineLeaksAnswer`, `countersAnswerAgrees` (Tasks 1–2); `Draft`, `Ctx`, `int`, `pick`, `ints`, `wrongsFrom`, `g1`.
- Produces: `lineFigureDraft(rng, diff, family: LineFamily): Draft` with `LineFamily = 'jump_land_add' | 'jump_land_sub' | 'jump_start_add' | 'jump_start_sub' | 'jump_count' | 'point_mid' | 'point_tens' | 'skip_land'`; `countersFigureDraft(rng, diff, family: CountersFamily): Draft` with `CountersFamily = 'tens_ones_value' | 'ten_frame_rest' | 'crossed_left' | 'two_groups_total'`.

**Families (exact):**
- `jump_land_add` / `jump_land_sub` (hooked into `numberLineAdd` `line_add` / `line_sub`, Grade 1): line `from:0,to:20,step:1,labels:'ends'`, given point at `a`, `b` unit jumps drawn from `a` (right for add, left for sub), unknown `?` at the landing `r`; stem ar «ابدأ من النقطة المعلومة على خط الأعداد. قفزاتك مرسومة. عند أي عدد انتهت القفزات؟» / en «Start at the marked point on the number line. The jumps are drawn. Which number do the jumps end at?»; answer `a±b`, with `a` (6–12 add / 8–19 sub), `b` 3–8 as the template, chosen so **neither `r` nor `b` equals an end label (0, 20) or `a`**.
- `jump_start_add` / `jump_start_sub`: given point at the landing, unknown `?` at the start; stem «على خط الأعداد قفزات انتهت عند النقطة المعلومة. من أي عدد بدأت؟»; answer the start.
- `jump_count`: given points at start and landing, jump arcs drawn; stem «كم قفزة (قفزة واحدة لكل وحدة) بين النقطتين المعلومتين؟»; answer `b`; **`b` equals no printed number** (end labels, `a`, `r`).
- `point_mid` (hooked into `numberLineG2` `k === 0`): line `from:a,to:a+gap`, `step:10` (`gap` is a multiple of 20, so the midpoint is a tick), labels `'ends'`, unknown at `a+gap/2`; stem «ما العدد الذي تدل عليه النقطة المعلومة بـ «؟» على خط الأعداد؟» — **the stem states no number**; answer the midpoint.
- `point_tens` (`k === 2`): line `from:a,to:a+100,step:10`, unknown at `a+10j`, stem as above; answer `a+10j`.
- `skip_land` (`k === 4` of `numberLineG2`, and `skipCount` `k === 3` for grades 1–2 only): given start, `j` jumps of size `s` drawn, unknown landing; stem «ابدأ من النقطة المعلومة. قفزاتك مرسومة (طول كل قفزة مكتوب في السؤال: ٥). عند أي عدد وصلت؟» — here the **jump size may be stated** in the stem (it is the rule, not what is counted); the number of jumps is in the drawing and the stem does not say it.
- `tens_ones_value` (`tens_ones_b` `k === 2`, `tens_ones_c` `km === 0`, Grade 1): `base-ten` figure; stem «ما العدد الذي يمثله الشكل؟» / "What number does the picture show?"; answer `10t+o`, `t,o ≥ 1`, `t ≠ o` (the swapped-digits slip is the classic distractor, the bank keeps it).
- `ten_frame_rest` (`make_ten` `k === 3`, Grade 1): `ten-frame` with `filled = m` (3–9); stem «في إطار العشرة المرسوم، كم خانةً فارغةً؟» ; answer `10 − m`.
- `crossed_left` (`sub_make_ten_g1` `k === 3` word problem, Grade 1): one `groups` figure `{n: x (11–18), crossed: y}` of circles; stem «في الشكل مجموعة من الدوائر، وضعنا علامة × على الدوائر التي أُخذت. كم دائرة بقيت؟»; answer `x − y`.
- `two_groups_total` (`add_make_ten_g1` `k === 4` word problem, Grade 1): two groups `{n:a}`,`{n:b}` of squares with `a+b <= 20`; stem «في الشكل مجموعتان من المربعات. كم مربعًا في المجموعتين معًا؟»; answer `a + b`.
- Distractors: reuse each template's own builders (`ints`, `g1`) fed the family's values; never equal the answer; the classic slips (count jumps from the wrong end, add instead of subtract, swap tens and ones).
- Items carry no `check`, no `verified`; `eq` is unique per parameter set.

- [ ] **Step 1: Write the failing tests.** **R1 first (golden):** *before editing `early.ts`*, write `earlyGolden.ts` which, with `figures` off, serialises `[item, next rng()]` for 200 seeds × each hooked template × each grade/tier it serves, hashes each, and writes `fixtures/earlyGolden.json`; generate the fixture from the unmodified `early.ts` (twice, and confirm the two runs are byte-identical) and commit it with the test; the test asserts figure-off draws still match the golden. Then, over 300 seeds × every family × difficulties × both languages: (1) `resolveFigure(draft.visual)` deep-equals `draft.visual`; (2) the answer is recomputed **from the figure's own numbers** (a switch on `family`) and equals the draft's answer; (3) for bare-number answers `lineAnswerAgrees` / `countersAnswerAgrees` is true and the leak guard is false; (4) the correct answer is among the options once and no distractor equals it; (5) **the stem contains no digit at all** for the counters families and for `point_mid`, `point_tens` (the data is in the picture), and for the other line families contains none of the numbers the figure draws as the thing to read — assert it by scanning the stem's digit runs against the figure's `from`, `to`, jump count, unknown value and given points (only `skip_land`'s step size may appear); (6) the unknown mark is `?` in every line family; (7) with `figures: true`, 30–50 % of draws of each hooked template carry a `visual` over 400 seeds, and with it off none do; (8) `eq` unique per parameter set (each `eq` maps to exactly one figure); (9) no item carries `check` or `verified`; (10) the Arabic stems read naturally and use «؟»-free wording (read each aloud; the sample of two items per family is printed in the report).
- [ ] **Step 2: Run** `cd lib/math-practice && pnpm test` — FAIL (new tests).
- [ ] **Step 3: Implement** the two modules and the nine hooks. `devLoadOrder.test.ts` must still pass (leaf imports only).
- [ ] **Step 4: Run** `pnpm test` in `lib/math-practice` (baseline **1599**) and the root `pnpm run typecheck`.
- [ ] **Step 5: Commit** `math-practice: number-line and counters figures for the Grade 1–2 lessons`.

---

### Task 4: API — the live path for number lines and counters

**Files:**
- Modify: `artifacts/api-server/src/lib/figurePrompt.ts` (extend `FigureKind` with `"number-line" | "counters"`, `figureKindsFor`, add `lineFormatAr/En`, `countersFormatAr/En`, examples from the Task 1–2 fixtures), `prompts.ts` (only if the clause sites need the new kinds; they already call `figureClausesAr/En`), `generationKey.ts`, `routes/generate.ts` (predicate use is already `wantsFigures`; verify), tests
- Test: new `shapeFigurePrompt`-style `earlyFigurePrompt.test.ts`; additions to `figuresKey.test.ts`, `visualSanitize.test.ts`

**Interfaces:**
- Consumes: `FIGURE_LIMITS`, `resolveFigure`, `figureAnswerAgrees`, `figureLeaksAnswer` (Tasks 1–2); `isQuestionFiguresLiveOn`, `wantsFigures`.
- Produces: `figureKindsFor(b)` also returns `"number-line"` / `"counters"` when: maths + `figures === true` + flag on **+ the request's grade is 1 or 2** (the implementer finds how the grade reaches `body` — `gradeId`/grade name — reading `routes/generate.ts` and the worksheet/quiz request types; a request with no readable grade gets neither kind) **+ a topic match**: line — `/خط الأعداد|خط الاعداد|القفز|number line|skip count|jump/i`; counters — `/العشرات|الآحاد|الاحاد|القيمة المنزلية|مكونات العدد|الطرح|الجمع|tens|ones|place value|ten frame|take away|add/i` (Grades 1–2 only keeps this broad regex harmless); `figureClausesAr/En` appends their clauses in the fixed order angles, shape, number-line, counters.

- [ ] **Step 1: Write the failing tests.** (1) flag off → `figureKindsFor` is `[]` for every body and all four prompts (worksheet/quiz × ar/en) and the pool key are byte-identical to the slice-2 head (the 1a/2 pin tests pass unchanged); (2) flag on, maths, `figures:true`: Grade 1 «الجمع باستعمال خط الأعداد» → `['number-line']`, Grade 1 «الآحاد والعشرات» → `['counters']`, Grade 2 «تمثيل الأعداد على خط الأعداد» → `['number-line']`, **Grade 7 / Grade 3 / no grade** with the same topics → neither, and a Grade 7 shape or angles topic still gets exactly what slice 2 gave; (3) each clause is generated from `FIGURE_LIMITS` (changing a limit changes the clause), carries one worked example per mode/shape that passes `resolveFigure`, tells the model: one drawing per question as `visual`, never inside its text, never naming a book figure; the unknown point has `show:"unknown"` and `"letter":"?"`; **counters print no number, so the question stem must not state the number to count or read**; and the key must be one the figure determines; (4) the pool key has `figures: true` iff `wantsFigures` (flag-off and non-figure requests keep their exact key); (5) sanitize: a valid line/counters `visual` passes the gate and is kept; a figure whose bare-number key is not one it determines, or that leaks a printed number, is dropped while the question stays; flag off / non-maths / `figures !== true` → every `visual` stripped (as 1a); JSON-number keys coerced with `String()` — each for both new kinds; (6) the exam generator (`llmGenerator.ts`) still accepts only `function-graph` and `vectors` (a counters or number-line `visual` is dropped there, with the existing reason string).
- [ ] **Step 2: Run** `cd artifacts/api-server && pnpm build && pnpm test` — FAIL.
- [ ] **Step 3: Implement.** `generationShape.ts`'s `gatedVisual` dispatches through `figureAnswerAgrees`/`figureLeaksAnswer`; verify it needs no change.
- [ ] **Step 4: Run** the api-server build + full test (baseline **3233**) and the root `pnpm run typecheck`.
- [ ] **Step 5: Commit** `api: live number-line and counters drawings for Grades 1–2, behind QUESTION_FIGURES_LIVE`.

---

### Task 5: Mobile — every consumer draws, prints and edits the two kinds

**Files:**
- Test: new `artifacts/mobile/services/__tests__/earlyConsumers.test.ts`, modelled on `shapeConsumers.test.ts` (read it first, reuse its helpers, and keep the same import conventions for the `lib/figure` fixtures `lineGen.ts` / `countersGen.ts` and the api-server `studentVisual`)
- Modify only if a test fails: the consumer file that owns the failing behaviour (`visualAlt.ts`, `exportHtml.ts`, `exportText.ts`, `worksheetEdits.ts`, `quizEdits.ts`, `classDeck.ts`, `worksheetAssignment.ts`, `QuestionVisual.tsx`, `DrawingView.tsx`, `FigureView.tsx`)

**Interfaces:** Consumes the kind-generic `visual` plumbing and Task 1–2 fixtures; produces nothing new.

- [ ] **Step 1: Write the tests** for every fixture of both kinds, worksheet **and** quiz, ar/en, answers on/off: (a) `buildWorksheetHTML`/`buildQuizHTML` print exactly one `.q-visual` svg whose `aria-label` equals `figureAltText`; **the Arabic svg text of a number line contains Arabic-Indic digits for its given labels and no Latin digit; the English one Latin digits and no Arabic; a counters svg contains no `<text>` at all**; the unknown prints «؟» / `?` and never its value; (b) text export prints the alt line under the stem, never a counters count nor an unknown's value, answers on and off; (c) a text/option/answer edit drops `visual`, a points-only edit keeps it, a draw-format question next to one is unchanged; (d) `worksheetSendPayload` carries the figure and the real `studentVisual` keeps it (corrupted → `null`); (e) the class-deck question slide and `buildGameDeckFromQuiz` carry the stem plus the alt line; (f) a corrupted figure of each kind (a jump off its tick, a non-integer count, an extra key) renders nothing and does not throw in HTML, text and both slide builders; (g) `planQuestionSlides` / the handout planner counts both kinds as a drawing exactly like angles (no clipped question over 20 seeded random papers mixing angles, shape, number-line, counters and none; the planner page sizes equal those of the angles-only twin).
- [ ] **Step 2: Run** the new file — note which fail (expected: none; if a consumer is kind-specific, fix it).
- [ ] **Step 3: Fix** only what fails, in the file that owns it; a figure kind must never be special-cased by name outside `lib/figure` (grep `'angles'`/`'shape'` before and after; the non-test count must not grow).
- [ ] **Step 4: Run** the full mobile suite (baseline **10198** pass, 10 skipped), the root typecheck, `build:web` and the bundle-size check (baseline entry **15.04 MiB**).
- [ ] **Step 5: Commit** `mobile: number-line and counters drawings reach every consumer a drawing already reaches`.

---

### Task 6: Entry, look, write-up, verification

**Files:** `artifacts/mobile/services/whatsNew.ts` + `i18n.ts`, `docs/status-log.md` (TOP), tests as needed.

- [ ] **Step 1: «ما الجديد».** A new entry `question-figures-early` (never change the id), dated the day it merges (re-dated at merge), roles/route as the 1a/2 entries, no `toolId`. Arabic (natural, a teacher's register, read aloud before committing): title «رسومات خط الأعداد والعدّ للصفين الأول والثاني»; body «صارت أسئلة القفز على خط الأعداد والعشرات والآحاد وإطار العشرة والطرح بالشطب في أوراق العمل والاختبارات القصيرة مرفقةً برسم يحمل المعطيات نفسها، فلا يذكر نص السؤال العدد الذي يُطلب من الطالب عدّه أو قراءته. والرسم مبنيّ بالحاسوب ومفتاح الإجابة محسوب منه.» English alongside. `whatsNew.test.ts` passes.
- [ ] **Step 2: Look**, as a teacher, in the running web app (`pnpm run dev:mobile:web`, never with `CI=1`; API with `AI_LIVE_MODE=false`; Playwright, `deviceScaleFactor: 2`, screenshots into the scratchpad with full paths in the report): ≥ 60 worksheets and quizzes across the Grade 1 and Grade 2 lessons above, Arabic and English, light and dark, phone and desktop. For each family read the stem against the figure and **check each answer key yourself** (jump landings, start points, the point's value, tens-and-ones value, empty ten-frame cells, crossed-out remainder, group totals). Check: the stem never states the number being read or counted; the unknown is «؟» and its value is nowhere; arcs point the right way and land on ticks; labels do not overlap; counters are countable (not crowded at 20), crossed objects are clearly crossed; nothing is mirrored in Arabic (numbers and rods increase left to right); print/PDF: figure beside the stem, before the options, no question split across a page. A real defect → fix minimally with a test and its own commit; subjective polish → describe and leave.
- [ ] **Step 3: Write-up** at the TOP of `docs/status-log.md` (style of the slice 2 entry): what was built; what was and was not verified (name the checks that ran); the pre-ship note — `QUESTION_FIGURES_LIVE` now also covers these two kinds, so the real-model sample read before the flag is turned on must include Grade 1–2 papers (offline drawings are live in production today, live ones are not); and the limits: alt text deliberately omits counts (a student who cannot see the figure needs the question read aloud); drawn to scale, so a ruler or a tap of the finger counts; the figure payload holds the value (as 1a/2); key spellings the guard does not read keep the drawing; live stems rest on the prompt alone; Grade 1–2 only, nine hooks; «ارسم» on a number line is not part of this slice; carried-over limits from 1a/1b/2.
- [ ] **Step 4: Full verification** on the final tree, each count reported: root typecheck; `lib/figure` (305), `lib/math-practice` (1599), `lib/curriculum` test + `verify`; `api-server` `pnpm build` then `pnpm test` (3233); `mobile` `pnpm test` (10198 pass); `python -X utf8 test_equations.py` in `artifacts/math-verifier`; `build:web` + the bundle-size check.
- [ ] **Step 5: Commit** `Number-line and counters drawings: entry and write-up`.

---

## Self-review

- **Spec coverage:** `number-line` and `counters` kinds with gate, layout, SVG, alt (T1–2); offline families for Grade 1–2 place value, addition and subtraction with answers computed from the figure's own numbers, `computed` not `verified` (T3); live prompt from `FIGURE_LIMITS`, one `visual` per question, key agreement (T4); screens, print, exports, edits (T5, generic); «ما الجديد», teacher-style look, write-up (T6). The spec's Grade 1–2 risk («the stem never also states the number the student is asked to count») is a gate-adjacent test in T2 (nothing printed), T3 (stem has no digit; stem never states the read/counted number) and T4 (clause says so).
- **Placeholder scan:** none; Task 4's grade lookup names what to read and the failure mode (no readable grade ⇒ neither kind).
- **Type consistency:** `LinePoint`, `NumberLineFigure`, `CountersFigure` fields are the ones every task reads (`from,to,step,labels,points,jumps,mode,tens,ones,filled,frames,shape,groups,n,crossed`); `lineAnswerAgrees`/`lineLeaksAnswer`/`countersAnswerAgrees` are reached through `figureAnswerAgrees`/`figureLeaksAnswer` by Task 4; fixtures live in `lineGen.ts`/`countersGen.ts` (import from there, not from a `*.test.ts`).
