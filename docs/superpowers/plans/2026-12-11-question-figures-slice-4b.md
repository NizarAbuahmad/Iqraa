# Question figures, slice 4b — the rest of the data charts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Worksheet and quiz questions about a tally chart, a line graph, a double bar graph, a pie chart, a histogram or a box plot carry a drawing built from the question's own data, so the stem no longer lists the data in a sentence («السبت: ٢٠°، الأحد: ٢٣°…»).

**Architecture:** Six new modes of the existing `chart` kind from slice 4 (`lib/figure`: gate, layout to the existing `Prim`s, SVG, alt text, answer-agreement guard), then offline families hooked into the existing Grade 2 / 5 / 6 / 8 / 9 templates behind the slice-1a request-level `figures` opt-in, and the live path extended so the chart topic regex also admits these lessons, behind the same `QUESTION_FIGURES_LIVE` flag. Storage, edits, exports, deck, send payload and the student re-gate are kind-generic and are reused (slice 4's `chartConsumers.test.ts` proved it).

**Tech Stack:** TypeScript; `lib/figure`, `lib/math-practice`, `artifacts/api-server`, `artifacts/mobile`.

**Spec:** `docs/superpowers/specs/2026-12-06-question-figures-design.md` (§1 kinds, §3 generators, Risks). Base: slices 1a–4 on branch `claude/busy-shannon-bm62hn`, draft PR #1629. Slice 4's plan (`docs/superpowers/plans/2026-12-10-question-figures-slice-4.md`) is the model for every task here: read it and `lib/figure/src/chart.ts`, `chartLayout.ts`, `lib/math-practice/src/chartFigure.ts` first.

## What this plan decides that the spec left open

- **Six modes, nothing else:** `tally`, `line`, `double-bar`, `pie`, `histogram`, `box`. **Scatter is out** (ruling R-I): there is no scatter lesson in the Grade 1–10 maths curriculum (checked against all 475 premade sheets and the lesson list), so nothing would serve it. Also not in this slice: a cumulative-frequency curve (G10), a histogram with unequal classes (the G9 «الكثافة التكرارية» kind stays words), the G6 class-interval frequency lesson (no template draws a chart for it today; Task 4 reports whether `grep` finds one), a pie of sectors with no label at all.
- **Lessons served** (template found by reading `lib/math-practice/src`, the bank maps by lesson TITLE):
  - Grade 2 «تفسير البيانات الممثلة بجدول الإشارات» → `readData` kind `q === 11` (compare two tally rows, `stats.ts`); kind 10 (how many bundles a count takes) stays words.
  - Grade 5 «التمثيل بالخطوط» → `line_graph_g5` (`g5.ts`), all three kinds.
  - Grade 5 «التمثيل بالأعمدة المزدوجة» → `double_bar_g5` (`g5.ts`), all four kinds.
  - Grade 6 «القطاعات الدائرية» → `sector_fraction` (`geometry.ts`), kinds 2 (count from an angle) and 4 (the missing sector); the angle→fraction kinds stay words.
  - Grade 8 «الربيعيات» → `g8_quartiles` (`g8.ts`), kind 4 (a five-number summary: range, IQR); the Q1/Q3/outlier/spread kinds keep their typed lists.
  - Grade 9 «المدرجات التكرارية» → `histogram_g9` (`lessonFits.ts`), kinds 0, 1, 2, 3 (total, tallest class, from/below a mark, class width); kind 4 (density) stays words.
- **Same giveaway rule as slice 4:** a chart prints the scale and never a datum as a label, **except** where the textbook's own drawing is the labels. So: `tally` prints the marks and no number; `line` and `histogram` and `double-bar` print gridline numbers and **no value on a point or bar**; `box` prints the axis and **no value on the five-number marks**; **`pie` prints the share on every sector but at most one**, which carries «؟» (the missing-sector question and the count-from-a-share question are the pie lessons; a pie without labels cannot be read to a number). A pie key that equals a printed share is a leak and drops the drawing (as slice 3's unknown).
- **A pie's unit and total.** `unit: 'percent' | 'degree'` (Grade 6 uses degrees, G8/live may use percent); shares are integers that sum to 100 (percent) or 360 (degree); sectors are drawn to scale. An optional `total` (a printed caption «المجموع: N», integer 1..1000) is a given, not a read value; when present and `value × total / unit-whole` is an integer the count is a determined quantity.
- **Category names** (the only free text): the slice-4 rules unchanged (1–14 letters and single spaces, no digit, operator, punctuation or vowel mark, distinct, no standalone Latin x), with: `tally`, `line`, `double-bar` category names ≤ 8 chars; the two series names of a `double-bar` ≤ 10 chars and distinct from each other (a legend); `pie` names ≤ 10 chars.
- **Limits** (all in `FIGURE_LIMITS.chart*`, extending slice 4's): `tally` 2–6 rows, `n` 0..25 per row, total 1..80; `line` 3–6 points, values 0..100 multiples of `step` (1, 2, 5, 10, 20, 25, 50), max ÷ step ≤ 9, not all equal; `double-bar` 2–4 categories × 2 series, values 0..100 multiples of `step`, max ÷ step ≤ 9, not all zero, **no category where both series are equal in every category**; `pie` 2–6 sectors, `unit` percent (shares 1..99 sum 100) or degree (shares 5..355 multiples of 5 sum 360), at most one `unknown` index; `histogram` 2–8 classes, `from` 0..900, `width` 1..100, `from + classes × width ≤ 1000`, counts 0..100 multiples of `step`, max ÷ step ≤ 9, not all zero; `box` axis `from..to` integers 0..200 with `tick` ∈ {1, 2, 5, 10}, `(to − from) / tick ≤ 12`, `min ≤ q1 ≤ median ≤ q3 ≤ max` integers inside the axis **and each a multiple of `tick`**, `min < max`.
- **Answers are checked against what the figure determines, fail-closed** (as slice 4: a bare-number key must be one of the quantities below or the live path drops the **drawing**, question and key stay). Every list includes the number of categories / sectors / classes / points and pairwise differences and sums of the values the figure shows.
- **Offline stems:** a figure question's stem contains **no number equal to a plotted value** (a threshold that is an axis value, or a given such as a pie's `total`, is the exception, named per family), tested over seeded draws as in slice 4.
- **Alt text never states data**: it names the kind, the categories, the scale, axis range or legend; never a value, count, share or five-number mark. A pie's alt names the sectors and **not** the printed shares.
- **The clause lists only the modes a topic's lesson needs** (R-J): slice 4's four-mode clause stays byte-identical for its own topics; the new topics get a clause with the relevant modes plus the shared rules, built from `FIGURE_LIMITS`.

## Global Constraints

- Everything in slice 4's Global Constraints applies unchanged: Latin maths in data and Arabic digits only at draw time (`mathText`); `verified` / `check` / `verificationSource` are **never** set; the gate **fails whole and never repairs** (hostile payloads, `-0`, own `__proto__`, extra keys, wrong types, duplicate or digit-bearing names → `null`; `maxBytes` 1500 holds for the largest legal figure of every mode); offline opt-in per request with **byte-identical** figure-off draws pinned by a golden **recorded from the unmodified templates in its own first commit before any hook is edited**; live behind `QUESTION_FIGURES_LIVE` with the flag off byte-identical to today; a figure kind is never special-cased by name outside `lib/figure`; `lib/figure` stays a leaf and nothing imports `react-native`.
- No `sed -i` / `perl -pi`; named-path `git add`; explicit `.ts` import extensions in `lib/*` tests; mobile tests cannot import `react-native` / `expo-*`; no import cycles (`devLoadOrder.test.ts` stays green); the web entry bundle stays under 23 MiB (baseline 15.09 MiB).
- A user-visible change adds a «ما الجديد» entry (new id `question-figures-charts-more`, dated the day it merges); the write-up goes at the TOP of `docs/status-log.md`.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb`. PR stays a draft; push only to `claude/busy-shannon-bm62hn`.
- Baselines (slice 4 head): `lib/figure` 1045, `lib/math-practice` 1670, `lib/curriculum` 955 + verify, api-server 3318, mobile 10382 pass / 10 skipped, math-verifier 124, web entry 15.09 MiB.

## The parameter shapes (used by every task)

```ts
// added to ChartFigure (slice 4: bar | picto | dot | stem-leaf)
  | { kind: 'chart'; mode: 'tally';
      items: { name: ChartName; n: number }[] }                 // 2–6 rows (names ≤ 8); n integer 0..25; total 1..80; groups of five drawn as four strokes and a slash
  | { kind: 'chart'; mode: 'line';
      step: number;                                             // 1, 2, 5, 10, 20, 25 or 50
      items: { name: ChartName; value: number }[] }             // 3–6 points (names ≤ 8); value 0..100 a multiple of step; max ÷ step ≤ 9; not all equal
  | { kind: 'chart'; mode: 'double-bar';
      step: number;
      series: [ChartName, ChartName];                           // legend, each ≤ 10, distinct
      items: { name: ChartName; a: number; b: number }[] }      // 2–4 categories (names ≤ 8); a, b 0..100 multiples of step; max ÷ step ≤ 9; not all zero
  | { kind: 'chart'; mode: 'pie';
      unit: 'percent' | 'degree';
      items: { name: ChartName; value: number }[];              // 2–6 sectors (names ≤ 10); percent: 1..99 summing to 100; degree: multiples of 5 in 5..355 summing to 360
      unknown?: number;                                         // index of the one sector whose label is drawn «؟» (its value is still in the payload)
      total?: number }                                          // optional caption «المجموع: N», integer 1..1000
  | { kind: 'chart'; mode: 'histogram';
      step: number;                                             // y gridline spacing
      from: number; width: number;                              // class i is [from + i·width, from + (i+1)·width − 1]
      counts: number[] }                                        // 2–8 classes; 0..100 multiples of step; max ÷ step ≤ 9; not all zero
  | { kind: 'chart'; mode: 'box';
      from: number; to: number; tick: number;                   // the axis; every tick labelled
      min: number; q1: number; median: number; q3: number; max: number }
```

What each new mode *determines* (bare-number keys it can agree with):
- `tally`: each `n`, Σ `n`, max / min / range of `n`, the number of rows, the number of full groups of five in a row (`⌊n/5⌋`), the left-over strokes (`n mod 5`).
- `line`: each `value`, max, min, max − min, the difference between any two points, the largest rise between consecutive points (a number), the number of points, `step`.
- `double-bar`: each `a`, `b`, `a + b` and `|a − b|` of a category, Σ of a series, the largest `|a − b|`, max / min of all, the number of categories, `step`.
- `pie`: the unknown sector's value (`whole − Σ shown`), the number of sectors, a sector's fraction as a decimal never; with `total`: a sector's count `value × total / whole` when integral. **Leak:** a key equal to any printed share ⇒ `chartLeaksAnswer` is true.
- `histogram`: each count, Σ counts, max / min count, differences and sums of counts, the number of classes, `width`, a running sum of counts from the first class up to class *i* and from class *i* up.
- `box`: each of the five marks, range `max − min`, IQR `q3 − q1`, `median − min`, `max − median`, `q1 − min`, `max − q3`, the number of axis ticks.
A key spelled in words, with more than one «=», or not a number is not judged and keeps the drawing; `-0` and non-finite never agree; **a key made of digits and number symbols the reader cannot parse as a plain decimal fails closed** (slice 4's `readNumber`).

## File Structure

- `lib/figure/src/types.ts`, `limits.ts`, `chart.ts`, `chartLayout.ts` (+ new `chartLayout2.ts` if the file passes ~900 lines: one file per concern), `alt.ts`, `svg.ts`, `angles.ts` (dispatch, already kind-generic), `index.ts`; tests; fixtures in `lib/figure/src/__tests__/chartGen.ts`.
- `lib/math-practice/src/chartFigure.ts` (+ `chartFigureMore.ts` if it passes ~900 lines), hooks in `stats.ts` (`readData` q 11), `g5.ts` (`lineGraph`, `doubleBar`), `geometry.ts` (`sector`), `g8.ts` (`quartilesTopic` kind 4), `lessonFits.ts` (`histogramG9`), `__tests__/chartMoreGolden.ts`, `fixtures/chartMoreGolden.json`, tests.
- `artifacts/api-server/src/lib/figurePrompt.ts` (+ tests), `generationKey.ts` (comment only expected).
- `artifacts/mobile` — a `chartMoreConsumers.test.ts` on the `chartConsumers.test.ts` pattern; `whatsNew.ts`, `i18n.ts`; `docs/status-log.md`.

---

### Task 1: `lib/figure` — modes `tally`, `line`, `double-bar`

**Files:**
- Modify: `lib/figure/src/types.ts`, `limits.ts` (`FIGURE_LIMITS.chart*` for the three modes), `chart.ts` (`resolveChart` branches, `chartAnswerAgrees` per mode, the shared name/step/headroom helpers reused, not copied), `chartLayout.ts` (`layoutTally`, `layoutLine`, `layoutDoubleBar`; the bar machinery — scale, gridlines, hatch, name fitting — is shared with `layoutBar`), `alt.ts`, `svg.ts` if a prim needs it, `index.ts`; tests `chart.test.ts`, `chartLayout.test.ts`, `alt.test.ts`; fixtures in `__tests__/chartGen.ts` (`TALLY_CARS`, `TALLY_SPARSE`, `LINE_TEMP`, `LINE_FLAT_EDGE`, `DBAR_SPORTS`, `DBAR_TIGHT`, `randomTally(seed)`, `randomLine(seed)`, `randomDbar(seed)`)

**Interfaces:**
- Consumes: slice 4's `resolveChart`, `readNumber`, `ChartName` rules, `layoutBar` scale helpers and fixtures.
- Produces: the same functions now covering `tally`, `line`, `double-bar` (nothing renamed); `FIGURE_LIMITS.chart*` constants for them; fixtures for later tasks.

- [ ] **Step 1: Write the failing tests.** Gate, per mode: every fixture resolves unchanged; each limit boundary (1 / 7 tally rows, `n` 26, total 81 / 0; 2 / 7 line points, a value off the step, all equal, 10 steps; 1 / 5 double-bar categories, a series name 11 chars, equal series names, a value off the step, all zero) refused; hostile payloads (wrong types, `NaN`, `-0`, `1.5`, extra keys at every level including inside `series`, own `__proto__` via `JSON.parse`, arrays-as-objects) → `null`; names: digit / operator / vowel mark / duplicate / standalone Latin x / over-length → `null`; fresh object; under `maxBytes`. Agreement per mode: a key from every determined quantity passes, a near-miss («+1») fails, a fraction / percent / hex / exponent key fails closed, words are not judged (slice 4's rules). Layout: no throw for 200 seeded figures per mode, in both languages; every prim inside the box; no two text prims overlap (also with **the app's real font widths**: reuse slice 4's real-font measuring script idea — the layout test uses the layout's own width model, so the look in Task 7 is where real fonts are checked); `tally`: a row has exactly `n` stroke prims (groups of five = four verticals + one diagonal), **no text prim holds any `n`**, names only; `line`: a dot per point at height `value / (step × intervals)` within 1 px, a polyline through them in `items` order, gridline labels are the scale and no point carries a value label, x names under the points; `double-bar`: two columns per category, the **second series is hatched** so a greyscale print still tells them apart, a legend with both series names, heights proportional, the set of printed numbers is exactly the scale; nothing mirrored in Arabic (left-to-right order of `items` in both languages); Arabic digits in Arabic svg, Latin in English; `direction="ltr"` on the svg root (slice 4's rule). Alt: kind, categories, scale and legend, **no value or count** (try every value as digits and Arabic number words 0–10).
- [ ] **Step 2: Run** `cd lib/figure && pnpm test` — FAIL (look for `not ok`).
- [ ] **Step 3: Implement** gate, layout, alt, dispatch, exports. The tally slash is a `line` prim; groups are spaced; a row longer than the box scales its stroke gap, never its name.
- [ ] **Step 4: Run** `lib/figure` tests (baseline **1045**) and root `pnpm run typecheck`.
- [ ] **Step 5: Commit** `lib/figure: the chart kind — tally charts, line graphs and double bar graphs`.

---

### Task 2: `lib/figure` — modes `pie`, `histogram`, `box`

**Files:**
- Modify: `types.ts`, `limits.ts`, `chart.ts` (`resolveChart`, `chartAnswerAgrees`, and a **real** `chartLeaksAnswer` for `pie`: true when the key equals any printed share; false for every other mode, comment kept), `chartLayout.ts` / `chartLayout2.ts` (`layoutPie`, `layoutHistogram`, `layoutBox`), `alt.ts`, `index.ts`; tests; fixtures (`PIE_SPORTS`, `PIE_DEGREES`, `PIE_TWO`, `HIST_HEIGHTS`, `HIST_EDGE`, `BOX_MARKS`, `BOX_NARROW`, `randomPie(seed)`, `randomHist(seed)`, `randomBox(seed)`)

**Interfaces:**
- Consumes: Task 1's structure, helpers and fixtures; `mathText` and its handling of a range label (see Step 3).
- Produces: all ten modes covered by `resolveChart` / `layoutChart` / `chartAnswerAgrees`; `chartLeaksAnswer` true only for a pie key equal to a printed share.

- [ ] **Step 1: Write the failing tests.** Gate: `pie` — 1 / 7 sectors, percent not summing to 100, degree not a multiple of 5 or not summing to 360, `unknown` out of range or not an integer, two unknowns, `total` 0 / 1001 / non-integer; `histogram` — 1 / 9 classes, `width` 0 / 101, `from + classes × width > 1000`, counts off the step, all zero, 10 steps; `box` — `min > q1`, `q3 > max`, a mark outside the axis or off the tick, `min == max`, `tick` 3, 13 ticks; plus slice 4's hostile-payload and name cases. Agreement per mode from the lists above; a pie key equal to a printed share → `chartLeaksAnswer` true and the answer guard still accepts the unknown's true value; a pie with `total` agrees with a count only when integral. Layout: pie sectors start at 12 o'clock and run clockwise in both languages, **each sector's angle equals `value / whole × 360°` within 0.5°**, labels sit inside or beside their sector and never overlap (also for a 1 % sector and a 6-sector pie), the unknown sector prints «؟» and **no text prim holds the unknown's value**, names legible; histogram: bars touch (a histogram has no gaps), heights proportional, class labels under the bars, scale numbers on the y axis, no count printed; box: whiskers and box at the right axis positions (within 1 px), the median line inside the box, axis labelled at every tick, **no text prim holds any of the five marks unless it is also an axis label** (a mark on a tick is read against the axis, which is the skill); no overlap; fits 262 px; direction ltr; Arabic / Latin digits as in Task 1. Alt: the pie's alt names the sectors, says one is unknown, and **never prints a share**; histogram and box alts state the axis and classes, never a count or a mark.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** A histogram class label is "a–b": check how `mathText` renders an en-dash range next to Arabic-Indic digits (CLAUDE.md: digits next to an operator scramble on web). If a single text prim cannot be made to read left to right, draw the lower bound and upper bound as two stacked text prims and say so in the report; do not ship a scrambled label.
- [ ] **Step 4: Run** `lib/figure` tests (report the count) and root typecheck.
- [ ] **Step 5: Commit** `lib/figure: the chart kind — pie charts, histograms and box plots`.

---

### Task 3: `lib/math-practice` — families for Grades 2 and 5 (tally, line graph, double bar)

**Files:**
- Create: `lib/math-practice/src/chartFigureMore.ts` (`chartMoreDraft(rng, diff, family, ctx)`), `__tests__/chartMoreGolden.ts` + `fixtures/chartMoreGolden.json` (**recorded in its own first commit from the unmodified templates**), `__tests__/chartFigureMore.test.ts`
- Modify: `stats.ts` (`readData` q 11 hook), `g5.ts` (`lineGraph`, `doubleBar`)

**Interfaces:**
- Consumes: Task 1 fixtures and `resolveFigure`; slice 4's `chartFigure.ts` (read it: the `{ figure, stem, answer, options }` draft, `CHART_FIGURE_P`, how options and distractors are built, the rule that a hook is the first draw of a template and, for the multi-kind factory `readData`, a pure lookup after the kind is chosen).
- Produces: families `tally_count`, `tally_diff`, `tally_most` (G2); `line_value`, `line_extreme` (answer a category name), `line_rise` (answer a «من X إلى Y» option), `line_diff` (G5); `dbar_total`, `dbar_gap`, `dbar_widest` (answer a name), `dbar_lead` (answer a name) (G5). Each builds from one parameter set; the answer is computed from the figure's own numbers; **exactly one option equals the key**; distractors come from the figure's own neighbours.

- [ ] **Step 1: Record the golden first (own commit, no behaviour change):** a hash of `[item, next rng()]` over 200 seeds × each template to be hooked (`read_data_g12` (G2 tally lesson), `line_graph_g5`, `double_bar_g5`) × tiers × (word, non-word), generated twice and diffed byte-identical; commit as `math-practice: golden draw for the tally, line graph and double bar templates`.
- [ ] **Step 2: Write the failing tests.** As slice 4's Task 3: per family 200 seeded draws → `resolveFigure` unchanged; the answer **recomputed independently by arithmetic in the test** (not through `chartAnswerAgrees`) from the figure; exactly one option equals the key; **the stem contains no number equal to any plotted value** (the day/month names and the series names are text, allowed); no typed marks («●», «|||», «★») in stem or options; English variant likewise; `figures` off → byte-identical (the golden); never `verified`, no `check`; every family appears at least once over 200 seeds for its grade; `line_extreme` has a **unique** maximum or minimum and `dbar_widest` / `dbar_lead` a unique answer (the existing templates already ensure it from the numbers: keep that property); a `line_rise` pair is unique; difficulty only changes sizes within the limits.
- [ ] **Step 3: Implement** families and hooks (`figures && rng() < CHART_FIGURE_P`, the same constant as slice 4, as the first statement of `lineGraph` and `doubleBar` and, after the kind is chosen and pure, in `readData` q 11). Category names from the templates' own lists, shortened to ≤ 8 letters where they are longer (`SPORTS` «كرة القدم» is 8; «التربية الفنية» is not: pick names that fit or drop the category from the drawing pool and say which).
- [ ] **Step 4: Run** `lib/math-practice` tests (baseline **1670**) including `devLoadOrder`, root typecheck.
- [ ] **Step 5: Commit** `math-practice: tally, line graph and double bar figures for Grades 2 and 5`.

---

### Task 4: `lib/math-practice` — families for Grades 6, 8 and 9 (pie, box plot, histogram)

**Files:**
- Modify: `chartFigureMore.ts`, `geometry.ts` (`sector` kinds 2 and 4), `g8.ts` (`quartilesTopic` kind 4), `lessonFits.ts` (`histogramG9` kinds 0–3), `__tests__/chartMoreGolden.ts` + fixture (extend: **its own first commit again** for these three templates before any hook), `chartFigureMore.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `pie_missing` (the missing sector's angle, G6; answer `N°` as the template writes it), `pie_count` (a sector's count from its label and a printed `total`, G6), `box_range`, `box_iqr`, `box_median` (G8), `hist_total`, `hist_tallest` (answer an interval option), `hist_from` (counts from/below a class), `hist_width` (G9).

- [ ] **Step 1: Record the golden first** for `sector_fraction` (grade 6), `g8_quartiles` (grade 8), `histogram_g9` (grade 9) × 200 seeds × tiers, own commit `math-practice: golden draw for the pie, box plot and histogram templates`.
- [ ] **Step 2: Failing tests** as Task 3, plus: a pie's labelled shares plus the unknown sum to the whole; `pie_count`'s printed `total` makes `value × total / whole` an integer (use the templates' own `SURVEY_TOTALS`); **a pie question's key never equals a printed share** (the leak guard); `box_*` figures satisfy the tick rule and the stem states **no mark**; `hist_tallest` options are intervals written exactly as the drawing labels them; `hist_from` counts match the drawn counts; `hist_width` is not printable as a count.
- [ ] **Step 3: Implement** families and hooks. `g8_quartiles` kinds 0–3 and 5 keep their typed lists; histogram kind 4 (density) and the G6 angle→fraction kinds stay words. Report whether any template draws a chart for the G6 class-interval frequency lesson (`grep`); if none, say so and leave it.
- [ ] **Step 4: Run** `lib/math-practice` tests (report the count), `devLoadOrder`, root typecheck, goldens.
- [ ] **Step 5: Commit** `math-practice: pie, box plot and histogram figures for Grades 6, 8 and 9`.

---

### Task 5: API — the live path for the six new modes

**Files:**
- Modify: `artifacts/api-server/src/lib/figurePrompt.ts` (`CHART_TOPIC` / `NOT_CHART_TOPIC`, the per-topic mode choice, `chartFormatAr/En` built from `FIGURE_LIMITS`, one worked example per mode from the Task 1–2 fixtures), `generationKey.ts` (comment only expected), tests
- Test: new `chartMoreFigurePrompt.test.ts`; additions to `figuresKey.test.ts`, `figureTopicKinds.test.ts` fixture (regenerated: the title→kinds map **will** change for the real titles of these lessons and nothing else), `llmGeneratorVisual.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2, slice 4's clause builders, the harakat fold (`figureKindsFor` folds first; keep it).
- Produces: `figureKindsFor(b)` returns `"chart"` for the six new lesson topics (Arabic, vowelled or plain, and English) with no grade gate; the old `NOT_CHART_TOPIC` exclusions that named these lessons are removed, and a topic for a lesson **not** served (cumulative frequency, scatter, «الكثافة التكرارية») still gets no chart. `chartClauseFor(topic)` picks the modes by topic (R-J); slice 4's four topics get today's clause byte for byte.

- [ ] **Step 1: Write the failing tests.** Flag off → every prompt and the pool key byte-identical to the slice-4 head (existing pins pass unchanged); flag on, maths, `figures: true`: G2 «تفسير البيانات الممثلة بجدول الإشارات» / "Interpreting Data Represented in a Tally Chart", G5 «التمثيل بالخطوط» / "Line Graphs", G5 «التمثيل بالأعمدة المزدوجة» / "Double Bar Graphs", G6 «القطاعات الدائرية» / "Pie Charts", G8 «الربيعيات», G9 «المدرجات التكرارية» / "Histograms" → `chart` with the right mode set and **not** the others' modes; slice 4's five lessons unchanged; G10 «المنحنى التكراري التراكمي», «معادلة الدائرة», «الأقواس والقطاعات الدائرية» (a circle-geometry lesson), «بالصورة القياسية» → no chart; vowelled and plain spellings give identical kinds (the real titles from `lib/curriculum`, as `figureTopicKinds.test.ts`); each clause is generated from `FIGURE_LIMITS` (**loop over every limit it prints; changing one changes the clause**), carries a worked example that passes `resolveFigure` for each mode it offers, and states in both languages: one drawing per question as `visual`; names without digits or vowel marks; the stem must not state the data or any number read from the drawing; the determined-quantity rule; the pie rule (every sector labelled but one «؟», key never equals a label); the box rule (no marks printed); sanitize: a valid figure of each new mode passes and is kept, a bare-number key the figure does not determine drops the drawing and keeps question and key, a pie key equal to a printed share drops the drawing, JSON-number keys coerce with `String()`, hostile `__proto__` via `JSON.parse`; the exam generator still drops a chart with the existing reason string.
- [ ] **Step 2: Run** `cd artifacts/api-server && pnpm build && pnpm test` — FAIL.
- [ ] **Step 3: Implement.** Verify `gatedVisual` dispatches through `figureAnswerAgrees` / `figureLeaksAnswer` with no change.
- [ ] **Step 4: Run** build + full test (baseline **3318**), root typecheck.
- [ ] **Step 5: Commit** `api: live drawings for the remaining data lessons, behind QUESTION_FIGURES_LIVE`.

---

### Task 6: Mobile — every consumer draws, prints and edits the new modes

**Files:**
- Test: new `artifacts/mobile/services/__tests__/chartMoreConsumers.test.ts`, modelled on `chartConsumers.test.ts` (read it; import fixtures from `chartGen.ts`)
- Modify only if a test fails: the consumer file that owns the failing behaviour; `DrawingView.tsx` / `FigureView.tsx` only if a mode needs routing (expected: none; slice 4 routed the whole kind)

- [ ] **Step 1: Write the tests** for every fixture of every new mode, worksheet and quiz, ar/en, answers on/off: exactly one `.q-visual` svg with `aria-label` equal to `figureAltText`; Arabic svg text nodes carry Arabic-Indic digits and **no Latin digit**, English the reverse; **the set of printed numbers is exactly the scale / axis / legend / class labels / pie shares (all but the unknown) for the mode** and never a plotted value that is not part of them; the text export prints the alt line and never a value, share or mark; an edit to the text, an option or the answer drops `visual`, a points-only edit keeps it; `worksheetSendPayload` carries it and the real `studentVisual` keeps it (corrupted → `null`); class-deck slides carry stem plus alt line; a corrupted figure of each mode renders nothing and throws nowhere; the handout planner counts it as a drawing like angles. Print: the svg root carries `direction="ltr"` for every new mode.
- [ ] **Step 2: Run** the new file; because an all-green first run proves little, **mutate once per leak class in a scratch copy** (a value printed on a line point or histogram bar; a box mark printed as a label; a pie's unknown share printed; a digit in a name) and confirm a test fails each time, then discard.
- [ ] **Step 3: Fix** only what fails, in the file that owns it.
- [ ] **Step 4: Run** the full mobile suite (baseline **10382** pass, 10 skipped), root typecheck, and — only if a non-test file changed — `build:web` and the bundle-size check (baseline **15.09 MiB**).
- [ ] **Step 5: Commit** `mobile: the remaining chart drawings reach every consumer a drawing already reaches`.

---

### Task 7: Entry, look, write-up, verification

**Files:** `artifacts/mobile/services/whatsNew.ts` + `i18n.ts`, `docs/status-log.md` (TOP), tests as needed.

- [ ] **Step 1: «ما الجديد».** A new entry `question-figures-charts-more` (never change an id), dated 2026-12-08 (re-dated at merge), teacher role, route `/ai-tools/worksheet`, no `toolId`, copy in the register of the earlier chart entry: the questions about tally charts, line graphs, double bars, pie charts, box plots and histograms in the statistics lessons now carry a drawing built from the question's own data, so the question no longer types the numbers out; code draws it and the answer key is computed from it. Arabic read aloud before committing; English alongside. `whatsNew.test.ts` passes.
- [ ] **Step 2: Look**, as a teacher, in the running web app (as slice 4's Task 6: `pnpm run dev:mobile:web`, never `CI=1`; the API mocked at the network layer; Playwright `deviceScaleFactor: 2`): ≥ 80 worksheets and quizzes across the six lessons, Arabic and English, light and dark, phone and desktop. **View the screenshots yourself**, at least one per family per theme per language and every extreme: 6 tally rows of 25, a 6-point line at the step limit, 4 double-bar categories with 8-letter names, a 6-sector pie with a 1 % sector, an 8-class histogram with 3-digit class bounds, a box plot at 12 ticks. Check: the stem states no datum; no value printed on a point, bar or mark; the double-bar series are distinguishable in a **greyscale** print; a histogram's class labels read left to right in Arabic; pie labels do not overlap and the unknown sector reads «؟»; a tally group of five is countable; nothing mirrored; print/PDF: figure beside the stem, before the options, no question split across a page (and Arabic print **end-anchored labels on the right side**, the defect slice 4 found). Check **each answer key yourself** with an independent checker that reads the figure and never the library's helpers (slice 4's approach: 0 mismatches over ≥ 150 papers, and a corrupted-keys run that flags them all). A real defect → fix minimally with a test and its own commit; subjective polish → describe and leave.
- [ ] **Step 3: Write-up** at the TOP of `docs/status-log.md`: what was built; what was and was not verified; the pre-ship note (`QUESTION_FIGURES_LIVE` now also covers these lessons, so the real-model sample read before the flag is turned on must include **papers for each of the six new lessons** next to slice 4's five and the earlier kinds' Grade 1–6 papers; offline drawings are live in production today, live ones are not); the limits (alt text omits data; a pie prints shares by design; values drawn to scale and readable by ruler; payload holds the data; the sanitizer is not per kind; live stems rest on the prompt alone; scatter, cumulative frequency, unequal-class histograms and the G6 class-interval lesson are not covered; carried-over limits of 1a–4); and the rulings R-I (scatter dropped) and R-J (per-topic modes).
- [ ] **Step 4: Full verification** on the final tree, each count reported: root typecheck; `lib/figure`; `lib/math-practice`; `lib/curriculum` test + `verify`; `api-server` build then test; `mobile` test; `python -X utf8 test_equations.py` in `artifacts/math-verifier` (124); `build:web` + the bundle-size check; `not ok` lines checked.
- [ ] **Step 5: Commit** `More chart drawings: entry and write-up`.

---

## Self-review

- **Spec coverage:** the spec lists charts as «bar chart, pictograph, dot plot, stem-and-leaf» (done in slice 4); this slice adds the curriculum's other data drawings where a lesson and a template exist (T3–T4 name each), with gate, layout, alt and answer agreement (T1–2), live prompt (T5), consumers (T6), entry, look, write-up (T7). The spec's giveaway risk is handled per mode: no printed datum except the pie's shares by design (leak guard) and the histogram's class labels (scale). Scatter has no lesson, so it is dropped with a ruling, not silently.
- **Placeholder scan:** none; the one structural unknown (how a range label renders next to Arabic-Indic digits) is named in T2 Step 3 with its fallback, and the G6 class-interval template is a reported finding in T4.
- **Type consistency:** the new mode shapes extend slice 4's `ChartFigure` (`step`, `items`, `name`, `value`); `chartAnswerAgrees` / `chartLeaksAnswer` stay behind `figureAnswerAgrees` / `figureLeaksAnswer`; fixtures live in `chartGen.ts` (import from there, never from a `*.test.ts`); family names are the ones T3–T4 produce and T7 reports.
