# Adding a maths grade (book packs)

Every maths output of the five tools (lesson plan, worksheet and homework, quiz,
slides, activity) is built **book first**: the lesson's *book pack* goes in, and
whatever a generator or model wrote itself is labelled «مصدر خارجي — ليس من الكتاب».
The one place that does this is `artifacts/mobile/services/ai/bookFirst.ts`.
A grade task writes packs; it does not change that file.

Worked example: `lib/curriculum/src/data/book-lessons/g1MathS1.ts`, lesson
`kbl-g1-math-s1-nccd-u1_l6` (student book pp. 38–39, exercise book p. 20).

## 1. Read the pages

Books: the student book, exercise book and teacher guide of the grade
(Grade 10 semester 2 is under `knowledge-base/grade-10-math/support-pdfs/`).

**Read page images, not the text layer.** The text layer of the lower grades is
scrambled, and it flattens fractions and exponents in the upper ones. Render the
lesson's pages and read them:

```python
import fitz  # pip install pymupdf
doc = fitz.open(r"<path to the book>.pdf")
for i in range(first, last + 1):        # PDF page index, not the printed number
    doc[i].get_pixmap(dpi=110).save(f"p{i}.png")
```

`lib/curriculum/src/data/extracted*/` helps you find pages where it exists, but
the image is the authority. Keep the book's PDF and rendered pages out of the repo.

## 2. Write the pack

One file per book and semester: `lib/curriculum/src/data/book-lessons/g<N>MathS<n>.ts`,
exporting a `BookPackFile` (types in `lib/curriculum/src/bookLessons.ts`).
For each lesson:

- `lessonId` — the catalog id (`services/knowledgeBase.ts` resolves it). **Never
  match by title**: titles repeat across grades.
- `definitions`, `examples`, `activities` — as the page words them.
- `questions` — every «أتحقق من فهمي», «أتحدث», «أحل المسألة» and «نشاط منزلي»
  item and the exercise-book items for the lesson. Each has a complete `stem`,
  the right `answer`, `goals` (indices into the lesson's `objectives`), the
  **printed** `page`, `part`, and `book: 'exercise'` for exercise-book pages.
- `multiple_choice` / `true_false`: `answer` is one of `options`.

The pages rarely print keys. **Work every answer out yourself and check it
twice**; nothing verifies it.

Skip an item you cannot state exactly (an unreadable count, a picture that
carries information no drawing kind holds). List what you skipped in the PR.

## 3. Draw the pictures

`visual` is a `lib/figure` spec. It is redrawn, not a crop of the book's photo:
the count, length, time or shape on the page must be exactly the same. The gate
(`resolveFigure`) never repairs a spec; a bad one fails the test.

| The page shows | `kind` |
| --- | --- |
| number line with jumps or arrows | `number-line` |
| ten frame, counters, cubes (tens, ones, hundreds), groups, pairs for even/odd | `counters` (`mode: 'ten-frame'`, `'base-ten'` with `hundreds`, `'groups'` with `paired`) |
| number chart | `hundred-chart` |
| number-relationship triangle | `fact-triangle` |
| bar, line, pictograph, tally, pie, histogram, stem-and-leaf, box | `chart` |
| frequency or place-value table | `table` |
| fractions | `fraction` |
| clock | `clock` |
| coins and notes | `money` |
| flat shapes, squares | `shapes` |
| 3-D solids / nets | `solids` / `net` |
| Venn diagram | `venn` |
| coordinate plane, points, polygons | `plane` |
| function graphs, vectors | `function-graph`, `vectors` |
| angles, lines and rays at a point | `angles` |
| triangles with Arabic vertex letters | `triangles` |
| a measured rectangle or other shape | `shape` |

Field rules are in `lib/figure/src/` (`gate.ts`, `pictures.ts`). A new kind goes
there, with its layout, alt text and a test — ask the foundation owner first.

## 4. Wire it

Add one line to `PACKS` in `lib/curriculum/src/bookLessons.ts`:

```ts
'g2-math-s1': () => import('./data/book-lessons/g2MathS1.ts'),
```

Keep it a dynamic `import()`: the web entry bundle has a hard size ceiling.
Grade 10 ids have no grade segment (`kbl-math-s1-…` → `g10-math-s1`). A Grade 10
lesson with no authored pack already gets its `bookItems.ts` items; an authored
pack **replaces** them, so carry over the ones you want.

## 5. Check

```bash
cd artifacts/mobile
node --experimental-strip-types --test services/__tests__/bookFirst.test.ts
```

It fails on a lesson id that does not exist, a figure the gate refuses, a choice
key that is not an option, or a lesson goal no question practises.

Then verify **each lesson goal by goal** in the app (`pnpm run dev:mobile:web`),
all five tools, with the lesson picked from the list:

1. Each goal has at least one book question in the quiz or worksheet.
2. Definitions and examples read as the book words them, with the right page.
3. Each drawing shows the same numbers as the page (screen and PDF export).
4. Everything not from the book carries the external note.
5. Read every question and key yourself before reporting the grade done.

## What this does not do

- A wide-scope paper (a unit, a semester) gets labels only, no book questions.
- The server's exam generator (`/evaluations`) does not read packs.
- Word export prints a figure's text description, not the drawing.
- Book photographs are not used; that would need an upload to R2.
