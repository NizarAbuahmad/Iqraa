# Question figures, slice 4c — the three chart lessons slice 4b left out

2026-12-11. A scoping spec, written by Claude and approved by the user on 2026-12-11 ("go"); rulings R-N..R-Q stand.
The plan's findings F2 (densities are whole numbers on the scale), F3 (the density total is at most 999) and F4 (ogive points sit on gridlines) refine R-O and R-P.
The rulings below were mine and are listed so each could be overturned. It extends `2026-12-06-question-figures-design.md` and follows slice 4b
(`docs/superpowers/plans/2026-12-11-question-figures-slice-4b.md`), whose «Not covered» list named these:

| # | Lesson | Today | This slice |
| --- | --- | --- | --- |
| 1 | G6 «الجداول والمخططات التكرارية ذات الفئات» (`grouped_g6`, `lib/math-practice/src/stats.ts`) | words only; no template draws a chart | histogram drawing, **existing `histogram` mode** |
| 2 | G10 «المنحنى التكراري التراكمي» (`cumulative`, same file) | words only (the table is in the stem) | new mode `ogive` |
| 3 | G9 frequency density, histograms of unequal classes | stays words | new mode `density-histogram` |

Nothing else changes. The flag stays `QUESTION_FIGURES_LIVE` (off in production); offline drawings follow the
rule of every kind: request-level `figures` opt-in, `figures && rng() < 0.4`, an item is `computed`, never
`verified`, and a figure is dropped, not the question, when the key disagrees with it or the stem leaks it.

## Rulings (each costs rework if wrong; none is irreversible)

- **R-N. Lesson 1 reuses `histogram`.** The G6 lesson's classes are equal width, which is exactly what the mode
  draws. No new figure kind and no new gate: a new family in `chartFigureMore.ts` with G6-sized numbers (counts
  up to the G6 bank's range) and a `lessonFits.ts` entry, plus `chartModesFor` so a G6 class-interval topic is
  offered only `histogram`. The G9 histogram lesson keeps its families.
- **R-O. The ogive judges only what a printed point fixes.** The curve is a polyline through
  (upper class boundary, cumulative frequency), the scale and boundaries printed, the cumulative values **not**
  printed on the drawing. A key is judged right only when it is: the total (last point), the cumulative
  frequency at a printed boundary, or the frequency of one class (difference of two neighbouring points).
  **Median, quartiles and percentiles read off the curve are interpolations and are out of this slice**: their
  key would be an approximation that no gate can call wrong, which the repo's rule («Fail closed, or label
  honestly») forbids us to badge. The existing offline `cumulative` templates that ask for them stay words.
- **R-P. Unequal classes draw frequency density, not frequency.** Mode `density-histogram`: classes with their
  own widths, bar height = density, area = frequency. The determined quantities are a class's frequency
  (density × width), the total (sum of areas) and which class has the greatest density; a key is judged right
  only for those. Class widths and the density scale are printed; frequencies are not. A figure whose
  densities do not give whole frequencies is refused by `resolveChart` (fail closed).
- **R-Q. Per-topic modes.** `chartModesFor(topic)` gains the two new modes for their own lessons only
  (the rule of 4b's R-J); `figureKindsFor` offers `chart` for the two topics; the exam generator still drops any
  chart (unchanged, with its existing reason string).

## Work, in the order of the slice-4b plan

1. `lib/figure`: `ogive` and `density-histogram` in `ChartFigure`, `resolveChart` (bounds, whole numbers, widths,
   monotone cumulative values), layout and svg (`chartLayout*.ts`), alt text, `chartAnswerAgrees` /
   `chartLeaksAnswer` per R-O and R-P, golden and hostile-input tests (`__proto__` by `JSON.parse`, `-0`,
   non-monotone, a density that gives a fraction).
2. `lib/math-practice`: families for the three lessons, golden draw committed **first** so the figures-off
   stream is provably unchanged, `lessonFits.ts` entries.
3. `artifacts/api-server`: `figureKindsFor` / `chartModesFor` for the three topics (real titles from
   `lib/curriculum`, vowelled and plain), clause from `FIGURE_LIMITS` with one worked example per mode (a test
   that mutates every limit), flag-off sha256 pins unchanged.
4. `artifacts/mobile`: consumers (print, key, Word, deck alt lines, `DrawingView`), `whatsNew.ts` entry dated the
   merge day, the status-log entry at the TOP of `docs/status-log.md`, and the three lessons added to
   `docs/question-figures-live-checklist.md` (scope and sign-off tables).

## Not in this slice

Interpolated readings off the ogive (R-O); a scatter plot (no lesson); a pie of more than 6 sectors; a tally of
more than 6 rows; a stem-and-leaf with more than the existing limits.

## Open questions for the teacher, answered by nothing in the repo

Whether a G10 class sees the ogive's «number of students below a mark» as a reading question or an
interpretation one; whether G9 «الكثافة التكرارية» is taught with equal or unequal classes in the Jordanian
guide (the extracted teacher guide for the G9 semester 2 book is `lib/curriculum/src/data/extracted/g9-math-s2-teacher-guide.json`).
If it is taught only with equal classes, R-P is dropped and lesson 3 leaves this slice.
