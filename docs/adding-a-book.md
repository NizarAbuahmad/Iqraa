# Adding a book (or any PDF) to Iqraa

There is no single "add a book" script. A book is up to five independent
artefacts with five id spaces, and nothing joins them automatically. This page
lists every step in order. Read the headers of `lib/curriculum/src/sources.ts`
and `lib/curriculum/src/curriculumIds.ts` for the reasoning behind the ids.

## The five tracks

| Track | What | Where | Committed? |
| --- | --- | --- | --- |
| A. Manifest | one row per PDF: kind, authority, status, extraction | `lib/curriculum/src/data/g10_sources.json` | yes |
| B. Page text | extracted text per page, used for grounding passages | `lib/curriculum/src/data/extracted/<sourceId>.json` | yes |
| C. Catalog | units / lessons / objectives | `lib/curriculum/src/data/iqra_curriculum_*.json` + `lib/curriculum/src/catalogs/*.ts` | yes |
| D. Figures | PNG crops + index + lesson map | `knowledge-base/<grade>-<subject>/figures/<sourceId>/`, `knowledge-base/figure-lesson-map.json` | PNGs and index yes, PDF no |
| E. Exercises | real «تمارين ص ٧٢» references | `knowledge-base/grade-10-math/exercises/<sourceId>/index.json` | yes |
| E2. Items | real exercise and unit-test questions, keys computed by SymPy (a key is `verified` only where the book prints the same answer) | `lib/curriculum/src/data/book-items/<sourceId>.json` | yes |

Source PDFs are gitignored (`knowledge-base/**/support-pdfs/`,
`knowledge-base/**/*.pdf`, and since 2026-09-16 `attached_assets/**/*.pdf` too —
the 62 PDFs that used to be committed there stay on the machines that had them
and are otherwise fetched from R2). A PDF's home is the `iqraa-media` bucket;
git only ever holds what was extracted from it.

## The two buckets

There are two Cloudflare R2 buckets and they do completely different jobs.
Putting a book in one does nothing for the other.

| | `iqraa-media` | `iqraa-public` |
| --- | --- | --- |
| Purpose | what the **AI reads** | what the **teacher taps** |
| Who reads it | `extract-text.ts`, server-side, once | a teacher's browser, on every download |
| Access | private, needs `R2_*` credentials (anonymous reads answer 401, verified 2026-09-03) | anonymous, via `https://pub-d9ddd8f7….r2.dev/<filename>` |
| Key naming | **must** be `<sourceId>.pdf` — `ensureLocal()` fetches exactly that | any filename; the URL is pasted into the catalog verbatim |
| Where it is referenced | nowhere in code; the sourceId is the contract | a literal URL string on a `Book` row in `catalog.ts` |
| Produces | `extracted/<sourceId>.json` → passages → grounding in every generator and chat | a download chip in `app/curriculum/subjects.tsx` |
| Skip it when | never — it is the only copy a fresh clone can reach (nothing under `attached_assets/` is committed any more) | NCCD already hosts the book — 12 of the 16 download URLs in `catalog.ts` point at `nccd.gov.jo`, only 4 at `r2.dev` |

**The distinction that matters:** `iqraa-public` is a file-hosting convenience,
nothing more. A PDF there is a link on a card. The model never opens it, no text
is extracted from it, and it grounds nothing. If you upload a book only to
`iqraa-public`, the app will offer teachers a download and will still know
nothing about the book's content.

**`iqraa-public` gained its first runtime writer, 2026-09-09.** Every book PDF
in it so far arrived by hand through the Cloudflare dashboard — nothing in the
API server wrote there. `POST /auth/users/avatar` (`routes/auth.ts`) is the
first exception: a teacher's own profile picture goes in under `avatars/`,
written by `lib/r2.ts`'s `putPublicObject`/`newAvatarKey`, gated on
`R2_PUBLIC_BUCKET`/`R2_PUBLIC_BASE_URL` being set (see `LOCAL_SETUP.md`). Same
account and credentials as `iqraa-media`, just a different `Bucket` name — no
new secret to rotate, only the token's scope needs to cover both buckets.
**No longer true since 2026-12-27:** new profile pictures go to the private
`iqraa-media` under `user-avatars/` and are served by a 7-day signed URL
(`lib/avatarStorage.ts`) — any account may set one, a student's included, and
a minor's face has no business at a permanent public URL. Photos already under
`avatars/` in `iqraa-public` stay there, still public, until they are moved.

**`iqraa-public` also holds every book figure, from 2026-09-22.** Under
`figures/<sourceId>/<file>`, uploaded by `lib/curriculum/scripts/upload-figures-r2.ts` and
read by the app as a plain URL (`bookFigureUri`'s `FIGURE_BASE_URL`). They used
to be `require()`d into the binary, which is what made the store build 267 MB
and got Play installs killed on launch. **Extracting new figures is therefore a
two-step job now:** regenerate the key list with
`node scripts/gen_book_figure_assets.mjs`, then upload with
`pnpm --filter @workspace/curriculum run upload-figures-r2`. Do the second one — the drift test checks
the list, nothing checks the bucket, so a skipped upload shows up as a figure
silently missing from a slide.

**`iqraa-public` also holds each lesson's book pages, from 2026-09-30.** Under
`book-pages/<kbLessonId>/<n>.jpg`, shown by the lesson screen's «صفحة الكتاب»
(`bookPagesForLesson` in `services/bookFigures.ts`). Also two steps:
`python scripts/verify_book_pages.py <dir>` downloads each live book, checks its
pagination against our copy by finding our figure crops on their recorded pages,
renders the lesson pages into `<dir>` and lists them in
`knowledge-base/book-page-links.json`; then
`pnpm --filter @workspace/curriculum run upload-book-pages-r2 -- <dir>`. A book
gets pages only if it has figures (they carry the lesson start pages and are
what the check compares) and a catalog `pdfUrl`, and only if the check passes —
so re-run it when NCCD re-issues a book. It once compared page text instead,
and failed grade 10 geography and history whose pages were identical: NCCD's
text layer is scrambled Arabic and our copies are OCR. The uploader got through with the local `.env` token on
2026-09-30, so its scope covers `iqraa-public` now.

Note the scope caveat above is not hypothetical: the token in the local `.env`
reads `iqraa-media` fine and answers **403 AccessDenied** on `iqraa-public`
(checked 2026-09-22), so the uploader needs a token with Object Read & Write on
the public bucket.

For a book to influence what the AI writes, its text must go through
`iqraa-media` (or a committed local copy) and out the other side as
`extracted/<sourceId>.json`. Tracks A–C below are that path.

A book can legitimately need both: `iqraa-media` so generation is grounded in
it, and `iqraa-public` so teachers can download it when NCCD does not host it.
The two are independent — same PDF, two uploads, two different names.

## Vocabulary

- **Source**: one PDF. `kind` (student-book, teacher-guide, activity-book, ministry-support, worksheet, answer-key, summary, study-pack, question-bank, exam), `authority` (`nccd` is quotable; `teacher` and `third-party` are reference-only and never reproduced verbatim), `status` (`pending`, `ingested`, `duplicate`, `conflict`).
- **Lesson id**: `kbl-{subject}-s{n}-nccd-u{k}_l{m}` for Grade 10 (no grade segment, frozen because these strings sit in Postgres), `kbl-g9-math-s1-nccd-u2_l1` for any other grade. Mint only through `lessonKbId()`, `unitKbId()` and `objectiveId()` in `curriculumIds.ts`.
- **Passage**: one page of one source, ranked by term overlap against the unit. Only `nccd` sources are retrievable (`quotableOnly`).
- **unitTags**: the bank namespace (`s1-u2`, `chem-s1-u2`), not catalog ids. Derived by `bankTagsForParsedUnit()`.

## A. Register the PDF

1. Mint the `sourceId`. NCCD: `{subj}-s{n}-{kind}` (`chem-s1-student-book`). Teacher material: `{subj}-{topic}-{author}` (`math-ws-chords-1-alhindi`). Grade 9 and above: prefix `g9-`.
2. Put the PDF where extraction can see it: R2 as `<sourceId>.pdf` (set `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` in `.env`). A local copy at `attached_assets/knowledge-base-pending/<sourceId>.pdf` also works for your own machine, but it is gitignored, so `upload-r2 <sourceId>` (step 8) is what makes it reachable anywhere else.
3. Add the row to `lib/curriculum/src/data/g10_sources.json`: `id`, `driveId`, `title` (verbatim filename), `bytes`, `filename`, `authorAr` (`null` for NCCD), `unitTags` (from `BANK_UNIT_TAGS` in `bank.ts`), `objectiveIds: []`, `keywords`, `subject`, `semester`, `kind`, `authority`, `status: "pending"`.
4. Add `'<sourceId>': '<repo-relative path>'` to `LOCAL_FILES` in `lib/curriculum/scripts/localSources.ts`. Extraction iterates this map and falls back to R2 for anything missing on disk.
5. A new **subject** also needs: `CurriculumSource['subject']` in `sources.ts`, `BANK_SUBJECT_IDS` and `SUBJECT_LABEL_AR/EN` in `bank.ts`, `SubjectSlug` and `UNIT_ID_RE` in `curriculumIds.ts`.

## B. Extract page text

6. `pnpm --filter @workspace/curriculum run extract-text` writes `src/data/extracted/<sourceId>.json`. It refuses, with a reason, PDFs with no text layer, a broken font cmap, reversed presentation-form Arabic, or Arabic whose letters are transposed past a threshold — either around the definite article (`الحركة` → `احلركة`) or inside common words (`في` → `يف`). A refusal falls back to rasterize-and-OCR automatically; if that is rejected too, leave `status: "pending"`.
   - Those thresholds decide *automatic* rejection and sit where the evidence is unambiguous, so a file can be poor without tripping one. When you have read it and judged it too poor to quote, `run extract-text --force --ocr <sourceId>` skips pdf-parse and rasterizes. It requires explicit sourceIds — it will not OCR the corpus — and its output is held to the same gates, so a bad OCR pass cannot overwrite what is on disk. Record the judgement in the manifest row's `notes`; the two Islamic teacher guides were done this way on 2026-09-05 at ~42% transposition.
7. By hand, flip the manifest row to `status: "ingested"` and paste the `extraction` block the script prints (`tool`, `extractedAt`, `pages`, `chars`, `localPath`, `sha256`). Nothing automates this; `extraction.test.ts` fails if the manifest and the file disagree.
8. Optional: `pnpm --filter @workspace/curriculum run upload-r2 <sourceId>` to back a local file up to R2.
9. `pnpm --filter @workspace/curriculum test`.

Stop here for support material (worksheets, exams, packs). The rest is for a
curriculum book with its own units and lessons.

## C. Catalog structure

10. Author `lib/curriculum/src/data/iqra_curriculum_<grade>_<subject>_sem<n>.json`. `validateCurriculum.ts` requires `meta.{grade,subject,curriculum_authority,schema_version}`; also fill `meta.semester_covered`, `meta.source_books`, `meta.known_gaps`. Units: `{id, number, title_ar, title_en, data_tier, total_periods, prior_knowledge, lessons[]}`. Lessons: `{id, order, title_ar, periods, objectives[], vocabulary[]}`.
11. Copy `lib/curriculum/src/catalogs/g9MathSem1.ts` to a new builder. Set `SCOPE: CurriculumIdScope`, export the book-id constants and both `build…Catalog()` (KB) and `build…BrowserCatalog()` (browser). Never interpolate an id prefix inline.
12. Add the subpath export in `lib/curriculum/package.json` `exports`. Do not star-export from `index.ts`.
13. Wire into `lib/curriculum/src/catalog.ts`: import the browser builder, add a `_xxxBrowser` const next to the others, spread into `UNITS` and `LESSONS`, add the `Book` row to `BOOKS` with `pdfUrl`, `guidePdfUrl` and `activityPdfUrl`.
14. **Append** (never insert) to `MVP_BOOK_IDS`, and to `MVP_GRADE_IDS` and `MVP_SUBJECT_IDS` for a new grade or subject. Picker indices are persisted as bare integers; `pickerOrder.test.ts` pins math / grade-10 at index 0.
15. Wire the KB builder into `artifacts/mobile/services/knowledgeBase.ts`: import, `const _xxx = build…Catalog()`, and a `KB_BOOKS` row.
16. `pnpm --filter @workspace/curriculum run verify` must report 0 errors (`--gaps` lists content debt). Then `pnpm --filter @workspace/curriculum test` and `pnpm run typecheck`. `objectives.test.ts` fails if a new objective-id shape is not matched by `DERIVED_OUTCOME_ID` in `objectives.ts`.

## D. Figures (student books)

17. Add the book to `BOOKS` and a unit range to `EXPECTED_UNITS` in `scripts/extract_book_figures.py`. Four existing entries point at absolute paths on the original machine; use a repo-relative or R2-fetched path for new ones.
18. `pip install pymupdf pillow`, then `python scripts/extract_book_figures.py`. Writes `p###.png`, `index.json`, and a `_review.png` contact sheet.
19. Open `_review.png` and delete bad crops. Delete **both** the PNG and its `index.json` entry.
20. Add entries to `knowledge-base/figure-lesson-map.json` joining `{sourceId, unit, lesson}` as the book prints them to a `kbLessonId`. Hand-check every one; `null` means the figures go unused. Never auto-fill from `candidates`.
21. Add the new `index.json` path to `scripts/gen_book_figure_assets.mjs` and the matching import in `artifacts/mobile/services/bookFigures.ts`. Both are hardcoded lists.
22. `node scripts/gen_book_figure_assets.mjs`. Commit the PNGs, `index.json`, the map, and the regenerated `artifacts/mobile/services/bookFigureAssets.ts`. `bookFigureAssets.test.ts` fails if it is stale.
23. Audit the crops a lesson can reach: `IQRAA_PDF_ROOT=<main checkout> python scripts/audit_book_figures.py <out> [sourceId…]`. It rebuilds each figure from the page's own visible graphics, labels and caption, seeded on the committed rect, and sorts it `ok` / `recrop` / `drop` / `manual`, with before/after contact sheets in `<out>/sheets/`. The sheets are the review: write the verdicts you accept as `[{key, action: "recrop"|"drop", rect?}]` and run it again with `--apply <decisions.json>`. A re-crop is saved under a NEW name (`p011.png` → `p011-v2.png`) so the R2 upload in step 22's note only adds keys and installed builds keep their old image until an update ships; a drop deletes the PNG and its index entry. Then regenerate (step 22) and upload. The 2026-10-20 audit found roughly 40% of deck figures cut badly — labels or captions sliced, half a diagram, a body-text column, a lone sub-image — so do not skip it for a new book.

## E. Exercises (exercise books)

23. Add to `BOOKS` in `scripts/extract_book_exercises.py`, run it, commit `index.json`, add the import in `artifacts/mobile/services/bookExercises.ts`.

## E2. Items (exercise and unit-test questions)

Only Grade 10 maths so far. Everything is in `scripts/extract_book_items.py`;
read its header before adding to it.

- Add a row to `TABLE`: the source, the book's unit and lesson, the item range,
    a `family` (`system`, `derivative`, `derivative_at`, `mcq_pair`, `reading` or
    `unit_open`) and **your own** Arabic `instruction_ar`. The book's scrambled instruction line is never
    parsed. A row must join to a curriculum lesson or the script stops.
- A new kind of question needs a solver, a `MAX_EXP` entry and a test in
    `scripts/test_extract_book_items.py`. Reject on ambiguity with a reason; never
    choose a reading.
- `reading` is a multiple-choice item whose exponents and fractions no rule can
    recover (guide S1 p.47 items 3-5). You write its structure into `READINGS`
    (stem and options, with `^`, brackets and `/` added) and name its `check`
    (`points`, `root` or `box`). The reading is never trusted: `solve_reading`
    refuses it unless it has exactly the page's characters (whitespace and
    `^ ( ) /` removed from both sides must be identical, so an operator such as
    `×` cannot be swapped for a `/`), with each of the page's own bracket pairs
    in the same two places and matched to each other, and exactly one option is
    correct under it.
    It is `computed`, never `verified`, and a person compares it with the printed
    page. Before adding one, extend `RivalReadings` in the test file: every other
    placement of exponents that still leaves one correct option must leave the
    same one, or the item is a guess about layout and stays quarantined.
- `unit_open` is the open questions of a guide's end-of-unit test (kind
    `unit-test`, cited as the test, drawn wherever a short answer is wanted).
    Only guide S1 p.47 (items 6-11) has it. The page's text layer is not
    regular enough for a generic splitter, so `split_unit_open` finds each item
    by hand-written anchors for that page (items 6-9 by `N ` followed by a
    space, the `c` items by the one Arabic header line naming `c`); an anchor not
    found exactly once leaves the item out and `build()` quarantines it as
    `item_not_found`. A row whose items are not a contiguous range lists them in `numbers`
    (`numbers=(6, 10)` is items 6 and 10 only, not 6 to 10), and `allow_none=True` serves «لا يوجد حل» as an answer (the exercise-book rule that quarantines
    `no_real_solution` stays for exercises); `params={'param': 'c'}` asks for the
    values of `c` with no solution. A new page needs its own anchors and tests.
    The answer block is read by `printed_entries`: from item 12's number line
    to the single line `الوحدة`, NFKC-normalised, an entry starting at a line
    that begins `(` or `c ` or at «لا يوجد حل»; any other line continues the
    previous entry (a split fraction); «أنظر ملحق الإجابات» is counted and
    dropped. No block found means every item stays `computed`, never `verified`.
    Pairing is by VALUE (`pair_printed` / `same_answer`): the block's order is not
    the item order, so a printed entry is attached to an item only when it equals
    what SymPy computed, each entry once; points compare as a multiset, a split
    fraction keeps its bar as a separator. A match makes the item `verified`
    (`sympy+book`); no match leaves it `computed` and the entry in `report.json`'s
    `unmatchedPrinted` with the item's reason under `notes`. A near miss such as
    `(2. 1)` is not tolerated: it needs a person with the PDF page, then a
    reviewed correction in the script and a test. What `verified` cannot detect
    is the book pairing answers with the wrong items.
- `python scripts/extract_book_items.py`, then commit the three JSON files and
    `report.json`. CI re-runs the script and fails if the committed files differ.
- Read the new items against the printed book. No page image is reachable from a
    fresh checkout, so this is the only check on the stem.

## F. Public download link (only when NCCD does not host the book)

No credentials and no extraction. This is pure file hosting.

24. Upload the PDF to the `iqraa-public` bucket through the Cloudflare
    dashboard. Any filename works; the Arabic title is fine.
25. Copy its public URL: `https://pub-d9ddd8f74e734a21824518b812652124.r2.dev/<filename>`,
    URL-encoded. Confirm it serves before wiring it: `curl -sS -o /dev/null -w '%{http_code}' '<url>'`
    must print 200 (or 206 for a ranged request).
26. Put it on the book's row in `lib/curriculum/src/catalog.ts` as `pdfUrl`
    (student book), `guidePdfUrl` (teacher guide) or `activityPdfUrl`
    (activity book), and set `downloadNote` / `downloadNoteAr` to say where
    the copy came from. `book-english-10-s1` is the worked example.
27. Nothing else. `subjects.tsx` renders a chip per field that is present.

## G. Book QR codes (student books)

The ministry prints QR codes in a student book's margins — a video, a recording,
a supporting page. They are drawn into the page, so only rendering it and running
a detector finds them. A new student book gets no codes in the library until it
has been scanned:

```bash
pip install pymupdf opencv-python-headless numpy
python scripts/scan_book_qr.py --grade 4 --dry-run     # look first
python scripts/scan_book_qr.py --grade 4               # PDFs already in knowledge-base/
python scripts/scan_book_qr.py --fetch --grade 4       # or: download them first
pnpm --filter @workspace/curriculum run verify-qr-links
pnpm --filter @workspace/mobile test
```

`--fetch` downloads each student book from the link the catalog already holds
(`Book.pdfUrl`, read through `pnpm --filter @workspace/curriculum run
list-book-urls`) into the usual gitignored `support-pdfs/` folders, then scans
them. It must run where `nccd.gov.jo` answers — a cloud sandbox or CI runner may
be refused. A book that fails to download is listed and is not recorded as
scanned. Without `--fetch`, run it where the PDFs already are. New rows are written as `httpStatus: "unchecked"` and
stay hidden until `verify-qr-links` has seen them answer. Every book scanned is
recorded under `scannedBooks`, with its code count — a book with `codes: 0` was
looked at and has none, which is different from a book that is not listed.

Then open each reachable link and add a `title` to its row in
`knowledge-base/book-qr-links.json` (the page's title, the video's title, the
file's name). A row without one shows the book's name, and every code in that
book then reads the same. A subject id the app does not know fails the mobile
test; add it to `SUBJECT_ALIASES` in `artifacts/mobile/services/bookQrLinks.ts`.

## Where each track shows up in the app

| Track | Consumed by |
| --- | --- |
| Manifest | bank search in chat and lesson context (titles only), exam papers, `/api/bank/*` |
| Page text | every server generator and chat, via `grounding.ts` appending up to 3 NCCD passages with page numbers to `additionalContext` |
| Catalog | curriculum browser, every picker, evaluations, objectives |
| Catalog (Islamic Education) | the Quran Corner: a lesson whose `title_ar` names a surah («سورة X» with an optional `(a-b)`) puts those ayahs in the corner. After adding or retitling one, run `pnpm --filter @workspace/curriculum run build-quran-corner` and have a person re-check the changed ayahs in `lib/curriculum/sources/quran-ws/VERIFY.md` against a printed mushaf; `quranCorner.test.ts` fails until the generated data matches. A lesson that quotes Quran but does not name a surah in its title is not covered. |
| Figures | slides deck and Start Class (2 slides), lesson plan / worksheet / quiz / activity panel and export appendix (up to 6, lesson-level, cited by page) |
| Exercises | practice references in lesson plans and decks |
| Items | maths evaluations (API generator only), at most half a paper |
| Public download link | a download chip on the book card in `app/curriculum/subjects.tsx`, and nothing else |
