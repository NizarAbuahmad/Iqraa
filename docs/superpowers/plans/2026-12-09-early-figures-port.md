# Early-grade figures, ported onto the question-figures pipeline

> Replaces the plan `2026-12-05-early-grade-figures.md` (PR #1616, never merged).
> #1629 (question figures, slices 1a–4b) landed on `main` first and already
> carries number lines, counters (incl. the ten frame) and charts through one
> pipeline. This plan keeps that pipeline and ports only what #1616 adds.

## What #1629 already gives us (keep, do not redo)

- `lib/figure`: kinds `number-line`, `counters` (`base-ten`, `ten-frame`,
  `groups`), `chart`; one gate (`resolveFigure`), `figureSvg`, `figureAltText`.
- Flag `QUESTION_FIGURES_LIVE` (off by default), `figureKindsFor(body)` choosing
  kinds per request (subject, topic regex, grade), the prompt clauses, the pool
  key, `sanitizeWorksheetExtras`, and the offline bank hooks (`Ctx.figures`).
- Questions only: worksheet, homework, quiz, exam. The figure IS the question's
  data (the stem holds no digit); there is no separate answer view.

## What #1616 adds that `main` does not have

| # | Piece | In #1616 | On `main` |
| --- | --- | --- | --- |
| A1 | Hundred chart (`hundred-chart`: rows, hidden cells, shaded cells, jump arrows) | yes | no |
| A2 | Fact triangle (`fact-triangle`: top, two sides, op, hidden corner) | yes | no |
| B | Figures on slides (prompt-slides) and in the lesson explanation (concepts, worked example) | yes | no |
| C | A *question view* and an *answer view* of one figure; the key redraws it with the answer | yes | no (counters print nothing; the key shows no figure) |
| D | Word/plain-text description line, PPTX native shapes for the new kinds | yes | for the existing kinds only |

## Scope and order

Each phase is its own PR off `main`, flag-gated by the existing
`QUESTION_FIGURES_LIVE`, so merging changes nothing in production until that is set.

1. **Phase 1 — `hundred-chart`** as a new kind on the existing pipeline. Files a
   new kind touches (read off how `counters` is wired): `lib/figure/src/types.ts`,
   a `hundredChart.ts` resolver and layout, `gate.ts` dispatcher, `svg.ts`,
   `alt.ts`, `index.ts`; `lib/math-practice/src/early.ts` hook plus a
   `hundredChartFigure.ts` bank file; `figurePrompt.ts` (`FigureKind`,
   `figureKindsFor`, examples, format text, clause); `generationKey.ts`;
   `FigureView.tsx` / `DrawingView.tsx`. Grades 1–2, lesson «لوحة المئة / العد
   بالقفز». Unknown keys refused (`onlyKeys`), as in #1616.
2. **Phase 2 — `fact-triangle`**, same touchpoints. Grades 2–3, fact families and
   multiplication / division. A question figure must hide exactly one corner.
3. **Phase 3 — slides and lesson explanation** (B): `{kind:'figure', figure}` on a
   slide, `gateTeachingVisuals`, `polishDeck` keeping a gated figure, the admin
   review (`pregenerate.ts`). Uses whichever kinds phases 1–2 and `main` provide.
4. **Phase 4 — answer view** (C) and export lines (D): decide with the
   owner whether the key should redraw a figure at all, because `main` chose
   "the figure carries the data and prints nothing". Do not build C until decided.
5. **Phase 5 — close #1616 and #1626** once each piece is on `main`.

## Open decisions (need the owner)

- **C: answer view.** Keep `main`'s "prints nothing" rule for number lines and
  counters, and give the two new kinds a question/answer pair only? Or none?
- **Ten frame.** `main` has one (`counters` / `ten-frame`); #1616's had an
  `added` field. Plan: use `main`'s, drop mine.
- **Number line.** `main`'s (`points` + `jumps`, unknown printed «؟») replaces
  mine (`start` + `jumps`). Plan: use `main`'s everywhere, including slides.
- **Grade rule.** `main` limits number lines / counters to Grades 1–2; #1616 went
  to Grade 3. Plan: follow `main` for the existing kinds; the fact triangle is
  Grades 2–3 on its own rule.

## Verification (every phase)

`pnpm run typecheck`; api-server `pnpm build` then `pnpm test`; mobile `pnpm test`;
`lib/figure` and `lib/math-practice` tests; curriculum `test` and `verify`; verifier
tests. Not checked until a key is available: what a real model writes into `visual`.
