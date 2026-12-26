# Question figures: the real-model read before `QUESTION_FIGURES_LIVE` goes on

**Status (2026-12-10):** the figures work (slices 1a–4b, PR #1629) is merged and
deployed. Production runs the live-model path (`AI_LIVE_MODE=true`) with
`QUESTION_FIGURES_LIVE` **off**, so today:

- **offline drawings are live** — they show whenever generation falls back to the
  offline bank, and in DEMO;
- **live-model drawings are not** — a live worksheet or quiz is words only.

Nothing in the figures work has ever been run against a real model. This page is the
sample that must be generated and **read by a person** before the flag is set. It is
a checklist, not a test: the code already pins every prompt, gate and key by test,
and none of that says what a model does with them.

## Why this read is not optional

- A figure-bearing paper **enters the shared pool** (`ai_artifacts`) and is served to
  every teacher who asks for that lesson. One bad paper is everybody's bad paper.
- `assertUsableGeneration` and the visual gate catch a *malformed* drawing or a key
  that disagrees with it. They cannot catch a stem that states the datum the drawing
  is supposed to hide, a question the drawing does not help with, or Arabic that
  reads badly.
- The way out of a bad pooled paper is a report that a `system_admin` approves
  (see «A shared artifact makes every generator bug everybody's bug» in `CLAUDE.md`),
  so catching it before the flag is cheaper than after.

## Do not sample against production's pool

The flag is read per request, and a figure-bearing artifact is stored under a pool
key that says `figures: true`, so a flag-off request is never served one. But a
sample made against production **stores** those artifacts there. Sample on a local
API with a throwaway database (`LOCAL_SETUP.md`), with:

```bash
AI_LIVE_MODE=true QUESTION_FIGURES_LIVE=true pnpm run dev:api
```

plus your own model key in the repo-root `.env` (never in a command line, a PR or a
log), and the app built with `EXPO_PUBLIC_DEMO_MODE=false` pointing at it. Check the
header badge says the paper was made live (`services/ai/aiProvenance.ts`): DEMO and
the offline fallback look identical to a live paper.

## What to generate

Per row, generate a **worksheet and a quiz**, in **Arabic and English**, on the lesson
picked from the lesson picker (not typed as a bare topic). Ten questions is enough.
Read all of them; the figure may be on only some.

| Kind | Grade · lesson (as the picker shows it) | Why it is in the sample |
| --- | --- | --- |
| Angles | G7 «العلاقات بين الزوايا» | the first live figure; the original review target |
| Shapes | G3 perimeter, G3–G4 area of a rectangle, G6 area of a triangle, G7 circle circumference and area, G8 Pythagoras | six lessons; the unknown is a letter and its value must be in no stem |
| Number line | G1 «الجمع / الطرح باستعمال خط الأعداد», G2 «تمثيل الأعداد على خط الأعداد» | grade is read from the request; a request with no readable grade gets no drawing (check this too) |
| Counters | G1–G2 «الآحاد والعشرات», «تمثيل الأعداد ضمن منزلتين», «مكونات العدد 10», «الطرح بإيجاد عشرة», «الجمع بالإكمال إلى العشرة» | a counters drawing has **no text at all**: the count is the question |
| Hundred chart | G1–G2 «لوحة الأعداد» | the empty cell is the answer and is printed nowhere; the stem names no digit; a window never shows a number past 90 |
| Fact triangle | G1 addition and G3 multiplication «الحقائق المترابطة» | one corner is empty and is the answer; the two bottom numbers differ; the stem states no digit; the slide path never carries a triangle (it always has an empty corner) |
| Charts, slice 4 | G1–G2 pictographs, G3–G4 bar graphs, G4 dot plots, G7 stem-and-leaf | no value on a bar, no count under a row, no worked value on a leaf |
| Charts, slice 4b | G2 tally, G5 line graph, G5 double bar, G6 pie chart, G8 box plot, G9 histogram | the six new modes; each lesson is offered only its own mode |
| Charts, slice 4c | G6 «الجداول والمخططات التكرارية ذات الفئات», G9 «المدرجات التكرارية» (both its modes), G10 «المنحنى التكراري التراكمي» | an ogive key must be a point, the total or one class (never a median read off the curve); a density key must be a frequency (density × width) or the densest class, never a density |
| Triangles | G8 «تطابق المثلثات (SSS, SAS, HL)» and «تطابق المثلثات (ASA, AAS)» | the lesson a teacher showed with no figure (2026-12-20): check a drawing appears at all, that vertices are Latin A B C, and that marks agree with the key |
| Function graph (slice 5) | G8 «حلّ نظام من معادلتين خطّيّتين بيانيًّا», «ميل المستقيم», «معادلة المستقيم بصيغة الميل والمقطع», «معادلة المستقيم بصيغة الميل ونقطة», «المستقيمات المتوازية والمتعامدة» | equations are in the stem in Latin x and y; the intersection, an intercept or an asked value is never marked; each drawn line is the stem's own equation; no vertical line |

**Arguable titles** — the harakat fold draws a figure for these, and whether a figure
*suits* the lesson is a judgement only a person can make. Generate one paper each and
say yes or no: G1 «الجمع الذهني», «الطرح الذهني», «خصائص عملية الجمع», «الطرح باستعمال
الضعف»; G2 «الجمع», «الطرح», «خصائص الجمع»; G5 «تصنيف المثلثات حسب قياسات زواياها»;
G7 «مساحة سطح الهرم والمخروط»; G9 «حل المعادلات التربيعية بإكمال المربع»; G10 «تمثيل
الاقترانات المثلثية», «حل المعادلات المثلثية», «النسب المثلثية», «معادلة الدائرة». Also
the G2 English title «Adding Multiples of Ten and a Hundred Mentally», which matches the
counters topic on the word "tens" (it predates the figures work).

**Also generate, with the flag on, one paper in a lesson that should get no drawing**
(a Grade 10 algebra lesson, a chemistry lesson). It must be words only and unchanged.

**Two newer kinds on `main` are not in the table.** After PR #1629 `main` gained
`hundred-chart` (the number chart) and `fact-triangle` (Grades 1–3), both offered by the
same flag (`figureKindsFor` in `artifacts/api-server/src/lib/figurePrompt.ts` now
returns seven kinds). This page was written from slices 1a–4b; whoever turns the flag
on must add a row, with its lessons, for each of those two, or the flag turns on kinds
nobody read.

## What to check on every question that has a drawing

1. **The stem does not state the datum.** Not the unknown's value, not a bar's height,
   not a count of strokes, not a sector's share, not a class's frequency. This is the
   one thing nothing checks on the live path: the model is told, and that is all.
2. **The key agrees with the drawing.** Recompute it from the figure by hand. Pay most
   attention to: a pie key (a percent must be a bare number), a histogram key (a class
   is written «a–b» exactly as the label under the bar), a line graph's «rise» and
   «difference», a double bar's «gap».
3. **The drawing helps with the question.** A figure beside a stem that never mentions
   it, or one that shows a different quantity from the one asked, is a failure even if
   the key is right.
4. **A question that lost its drawing still reads whole.** When the gate drops a
   drawing the stem and key stay. If the stem says «في الشكل» / "in the figure" with
   nothing there, note it (`visualsDropped` records it).
5. **Arabic reads like a teacher wrote it,** and the English paper keeps Arabic
   category names inside the figure (known limit, ruling R-G): note anything worse.
6. **Print.** Export one Arabic paper to PDF: a histogram class label reads «15–19»
   left to right, a figure is on the same page as its question, no option or key
   reads reversed.
7. **The second paper is not the first.** Generate two papers on one lesson; they
   should differ, and neither should repeat one stem reworded.

## Stop rules

- **Any** stem that states a hidden datum, or **any** key that disagrees with its
  drawing, on a lesson: leave the flag off, record the lesson and the paper, and fix
  the prompt clause for that kind before resampling. Do not turn the flag on for the
  kinds that passed and leave one out: the flag is one switch.
- A figure on a lesson it does not suit: note the title; the fix is a regex in
  `figureKindsFor`, not the flag.
- If more than a few questions per lesson lose their drawing to the gate, the clause
  is not teaching the model the format: that is a prompt fix too.

## Turning it on, and off again

- **On:** add `QUESTION_FIGURES_LIVE=true` to the Cloud Run service environment as a
  plain env var, through the usual process in `docs/deploying.md` (a new revision, no
  secret). The flag is read per request, so no rebuild of the app is needed, and it is
  not an `EXPO_PUBLIC_*` variable.
- **Off:** remove it. Requests stop asking for figures; figure-bearing pool entries
  stop being served (their key says `figures`), they are not deleted. A bad paper that
  was already served is retired the usual way: «بلّغ عن مشكلة», approved by an admin.
- **After turning it on:** generate one paper per kind in production and read it. The
  «ما الجديد» entries for the figures say the drawings exist; before the flag they were true
  only when the app fell back to the offline bank, because production worksheets and quizzes
  go through `/generate/*` and the live model's drawings need `QUESTION_FIGURES_LIVE`. From
  this moment they are true for live papers too. (The entries `question-figures-` `triangle`,
  `hundred`, `charts`, `charts-more`, `early`, `shapes`, `angles` carried a closing sentence
  saying so between 2026-12-12 and the PR that turned the flag on; that PR removed it, in
  both languages, and added the slice-4c entry.) **Merge that PR only after the flag is on.**
- **Watch for answer keys written in words (flag on).** The live guard judges a bare number,
  a class label, and (final fix round of slice 4c, for the histogram, the frequency-density
  histogram and the cumulative curve) a class range or an approximate or unit-carrying number
  wrapped in words («الفئة 20-40», «≈35», «35 students»). It still **does not judge a key with
  words BEFORE its number** («الإجابة 35», "total 35") on any mode, nor a words key with a
  number in it on the earlier modes: such a key keeps the drawing. While reading the first live papers, check the answer key of every figured
  question against its drawing, not only the stem.
- **The slice-4c «ما الجديد» entry** `question-figures-charts-classes` (the class-interval
  histogram, the cumulative frequency curve and the frequency-density histogram) is added by
  the PR that turns the flag on, dated the day it merges; its copy comes from commit
  `0920d4aa`. A native Arabic read of it is still owed.

## Sign-off

Record the result here, in the PR that turns the flag on, not in chat.

| Kind | Lessons read | Papers read | Stem leaks | Key mismatches | Unsuitable drawings | Arabic read by | OK to enable |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Angles |  |  |  |  |  |  |  |
| Shapes |  |  |  |  |  |  |  |
| Number line and counters |  |  |  |  |  |  |  |
| Hundred chart and fact triangle |  |  |  |  |  |  |  |
| Charts (slice 4) |  |  |  |  |  |  |  |
| Charts (slice 4b) |  |  |  |  |  |  |  |
| Charts (slice 4c) |  |  |  |  |  |  |  |
| Triangles |  |  |  |  |  |  |  |
| Function graph (slice 5) |  |  |  |  |  |  |  |
| Arguable titles |  |  |  |  |  |  |  |

## Not covered by this read (still true after it)

Android rendering and the native drawing path; the Word and class-deck alt lines for a
chart; the app's own «Export PDF» button (the same HTML builders were printed in the
sweeps instead); a pie of more than 6 sectors, a tally of more than 6 rows, interpolated
readings off the cumulative curve (median, quartiles, percentiles: words only), and
densities that are not whole numbers (refused). The full per-slice limits are in
`docs/status-log.md`.
