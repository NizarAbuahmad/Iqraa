# Assessment methods («طرق التقويم») — design

Date: 2026-12-25. Status: design approved section by section by the owner; spec awaiting review.
Origin: teacher workshop feedback, request 4 — "several assessment methods matched to the lesson topic and skill, which the teacher can choose, export and use".

## Goal

A new teacher tool that turns one lesson objective plus one assessment method into a single printable sheet: a short **task** (what to ask or watch for) and the **instrument** used to score it. It follows the Activity tool's architecture, except that offline and live generation read one shared method table instead of two hand-synchronised files.

## Scope

In: five methods, one sheet per generation, PDF and Word export, black-and-white print, «ما الجديد» entry, help entry, status-log entry.

Out (decided with the owner): portfolio, learning log, concept map; combined multi-method packs; saving results per student; any marks-book link; per-lesson verification claims. A teacher fills the printed instrument by hand.

## The five methods

| id (append only, never insert) | Task generated | Instrument |
| --- | --- | --- |
| `observation` | What to watch for during the lesson | Checklist, «ظهر / لم يظهر» ticks |
| `oral` | 5–8 probing questions with model answers | Rating scale (سلم تقدير), four levels |
| `performance` | A short task or mini-project for the skill | Analytic rubric (سلم تقدير لفظي), four levels |
| `self-peer` | A reflection card for students | Simple criteria grid, four levels |
| `exit-ticket` | 2–3 quick closing questions | Answer key plus a «ما الذي أعيد تدريسه» line |

Levels, used by every instrument except the checklist and the answer key: «متقن»، «جيد»، «يحتاج تدريبًا»، «لم يبدأ بعد», each with a short descriptor per criterion. The labels are editable after Word export.

## Data model

`artifacts/mobile/services/assessmentMethods.ts` (leaf module, imports nothing from the app):

- `METHODS`: ordered table; each row has `id`, Arabic and English label, one-line picker description, `taskShape` (item kind and min/max item count), `instrumentKind` (`checklist | rating-scale | rubric | criteria-grid | answer-key`), `criteria` (min/max count), and the export heading text.
- `AssessmentSheet`: lesson title, chosen objective(s), method id, `task` (title, teacher note, items) and `instrument` (kind, criteria, per-level descriptors where the kind uses levels).
- `validateSheet(sheet)`: the one validator used by the offline generator's tests, the route and the client. It checks the row's counts, the kind, and that every level has a descriptor for every criterion.

Because the API cannot import the mobile package, the table lives in a shared lib the app and the API both import (`lib/assessment-methods`, same shape as `lib/exam-paper`). Pin tests assert both sides re-export the package's own array by reference.

## Generation

- **Offline:** a generator in `artifacts/mobile/services/ai/` builds task and criteria from the objective text and the method's row, with one plain-language variant for grades 1–3. No separate first-grade file.
- **Live:** `artifacts/api-server/src/lib/prompts.ts` builds the prompt from the same row (shape, counts, instrument kind). The route (`routes/generate.ts`, new `POST /generate/assessment-method`) validates the reply with `validateSheet`; a short or malformed reply falls back to the offline sheet and the response says which path made it. Grades 1–3 get the existing first-grade speaking line.
- **Cache key** (`generationKey.ts`) includes method id, so one method is never served as another. Nothing is stored in the shared artifact pool in the first version.
- Subject name is the lesson's own; nothing branches on it except language level. `contextSource: 'curriculum'` is declared.

## Screen

`artifacts/mobile/app/ai-tools/assessment-methods.tsx`, built from `components/generator/`:

- `ToolHeader` (new concept colour), one `LessonCard` using `usePickedLesson`, grounding with `{ lessonId, scope }` and `groundingRequestFields`.
- Method: `ChipGroup` in `single` mode (five labels exceed `SegmentedControl`'s four).
- Objectives: `ChipGroup` multi-select over the lesson's curriculum objectives (cap two) plus a free-text box. A lesson with no objectives shows only the box. Both empty disables Generate with a short hint.
- Optional grade level: `Stepper` over the existing grade list (append only).
- `DockedAction` to generate; `PaperPreview` on desktop.
- Result: task first, instrument below, editable in place; edits stay local and are not written back to any pool. «بلّغ عن مشكلة» via the existing result-actions component; provenance badge via `aiProvenance`.

## Export

PDF and Word through `docxBuild.ts`, `exportHtml.ts`, `formatPrintHtml.ts`. The instrument is a real table so Word keeps it editable. Black-and-white print uses `printStyle.ts`; level columns must read without colour.

## Catalog and rollout

- New `CONCEPTS` entry in `constants/icons.ts` (own colour and glyph, white at 4.5:1, not amber), `toolCatalog.ts` card for teachers, never in the chat «+» menu.
- «ما الجديد» entry in `whatsNew.ts` with `toolId`, `route`, roles including `teacher`, dated the merge day.
- `appHelp.ts` entry; help text says the sheets are drafts for the teacher to review and nothing is verified or Ministry-aligned.
- Status-log entry at the top of `docs/status-log.md`; `STATUS.md` only if a line there stops being true.
- No feature flag. Live generation uses the existing `AI_LIVE_MODE` and budget cap.

## Copy rules

`i18nTerminology` applies (no «طلاب», no bare «اقرأ», no "roster", no «رمز الصف», etc.). Nothing says «تم التحقق». The curriculum link is worded as "from this lesson's objective". Brand stays «إقرأ» / Iqrra.

## Tests

All inside the existing globs.

- `assessmentMethods.test.ts`: every row has every field; labels in both languages; counts sane; ids in pinned order.
- Parity pins (mobile and api-server): the live prompt for each method names the row's shape, kind and counts; the offline sheet for each method passes `validateSheet`; a method without a row fails.
- Generator tests: instrument kind matches the row; every level has a descriptor per criterion; checklist uses ticks, never the four levels.
- Cache-key test: two methods for one lesson never share a key.
- Route tests: valid reply passes; short or malformed reply falls back; response names the path.
- `toolCatalog.test.ts`, `whatsNew.test.ts`, `appHelp` tests, terminology ban list over the new Arabic.
- Export tests: Word output has a real table; print HTML carries the black-and-white styles.
- Before the PR: root typecheck, api-server `pnpm build && pnpm test`, mobile `pnpm test`, a browser check (phone and desktop, light and dark, RTL), and one generated sheet per method read in Arabic by me for fluency and answer sense.

## Risks and open points

- Lesson objectives exist in `lib/curriculum` (`objectives.test.ts`), but coverage per subject and grade is unchecked; the plan's first task measures it and the free-text fallback covers gaps.
- Live quality can only be judged with a real key; the owner decides whether to run any live sample, and no run happens without their go-ahead and a cost cap.
- A sixth method later is one row plus its tests; a new instrument kind also needs a renderer and an export branch.

## Amendments after reading the code (2026-12-25)

These replace the matching lines above where they differ.

- **Fallback lives in the app, not the route.** The API cannot import the mobile package, so it has no offline generator. `POST /generate/assessment-method` validates the reply with `validateSheet` and answers 502 on a bad one; `RemoteAIService` catches that through `generateWithProvenance` and builds the offline sheet. `AiGenerationKind` gains `'assessment-method'`.
- **No pool, no «بلّغ عن مشكلة» in v1.** The request is always sent `contextSource: 'teacher'` (fail-closed, so `generateContent` never pools it). The report button needs a pooled `variantId`, so the screen has no report button and no `GeneratorResultActions`; it gets its own small row (export, regenerate). The shared pool and reporting can come later.
- **No Save in v1.** No `MaterialType`, no `GeneratorSaveBar`, no `useFavorite`. Edits stay on the open sheet.
- **No glyph.** `glyphs.test.ts` and `toolCatalog.test.ts` reject a catalog tool that reuses a glyph, and adding one means editing several pins. The concept `assessment-methods` uses an Ionicons icon only, like `teaching-methods`. Its colour is chosen by running `iconSystem.test.ts`.
- **Objectives come from `curriculumObjectivesFor(grounding.lesson)`** (`services/kbContext.ts`), the same source the other generator screens feed their prompts. Measured on the catalog: grades 1–6 Arabic, social studies, science and PE, and several creative-arts books, have no objectives at all, so the free-text box is the main path there, not an edge case.
- **Word output needs its own builder** (`assessmentDocx.ts`, like `quizDocx.ts`); `docxBuild.ts` has no table. The print HTML takes a `PrintStyle` like the quiz, and the screen exposes the black-and-white choice through `usePrintStyle`.
- **Terminology.** `i18nTerminology.test.ts` only scans the locale tables, so Arabic in the new lib and prompt files is not covered. The lib carries its own test applying the same ban list to its labels and level names; visible UI labels go in `locales/ar.ts` and `en.ts`.
- **Registration list** for the new lib: root `tsconfig.json` reference, a dependency line in the mobile and api-server `package.json`, a regenerated `pnpm-lock.yaml`, and a step in `.github/workflows/ci.yml`. `pnpm-workspace.yaml`, the Dockerfile, `build.mjs` and Metro need nothing.
