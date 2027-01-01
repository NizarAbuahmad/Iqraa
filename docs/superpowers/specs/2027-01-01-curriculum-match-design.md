# Curriculum match card for quizzes and worksheets — design

Workshop item 11 («نتحقق من المحتوى مع المنهاج قبل التفعيل»). Status: draft for the owner's review, 2027-01-01.

## 1. What and why

A teacher generating a quiz or a worksheet today sees a grounding notice and an answer-key check, and nothing that says
what the item was actually made from. The workshop asked for the content to be checked against the curriculum before it
is used. Three ways to do that were weighed:

- a **facts card**: a deterministic summary of what the app can know (chosen);
- a lexical score: unreliable for maths (Latin symbols against Arabic objectives) and for lessons with no objectives;
- an AI judge on the server: meaningful but costs budget on every generation and is a model's opinion, not a check.

This spec is the facts card, for the **quiz and worksheet only**. Lesson plans, slides, homework and activities are a
later change. An AI or admin-reviewed layer is also later, and is out of scope here.

**Hard rule: the card never says «تم التحقق» / "verified", shows no score, percentage or pass/fail.** It reports
facts and says what it did not check. (CLAUDE.md: "`verified` means the verifier confirmed it.")

## 2. What the teacher sees

One quiet card («مطابقة المنهج») under the existing grounding notice on the quiz and worksheet result screens. Lines,
each shown only when it can be stated truthfully:

| Line | Source | Shown when |
| --- | --- | --- |
| «أُعدّ لدرس: {lesson} ({grade}، {subject})» | the frozen generation scope's lesson id | a single lesson was picked |
| «عدة دروس: {n}» | the per-question `lessonId`s of a wide (unit/semester/book) paper | a wide scope |
| «لم يُربط بدرس محدد» | scope has no lesson | no lesson (warning tone) |
| «نسخة تجريبية بلا ذكاء اصطناعي» | `aiProvenance` source = mock/none | offline output (warning tone) |
| «مصطلحات الدرس المذكورة: {a} من {b}» | key terms of the KB lesson matched in the item's text | the lesson has ≥ 1 key term |
| footer «فحص شكلي: لا يقيّم صحة المعنى، راجع الأسئلة قبل الاستخدام» | constant | always |

The book/bank line («من الكتاب أو بنك الأسئلة: {k} من {n}») was removed on 2027-01-01 because book questions carry no marker. A `fromBook` marker through the client and the API is a follow-up; it must NOT reuse `fromBank`, which drives the reviewed-bank badge.

English equivalents for every line (the UI has both languages). Copy rules: «طلبة» not «طلاب»; no «تم التحقق»; the
Latin product name, where it appears, is "Iqrra".

Tone: neutral card (`useSurface`/colors from `useColors`); only the offline and no-lesson lines use the warning colour,
through `readableOn`. The card is collapsed to its first two lines on a phone and expands on tap (`aria-expanded`).

## 3. How it is built

- **`artifacts/mobile/services/curriculumMatch.ts`** — pure, no `react-native`/`expo-*` import (so `node --test`
  loads it). `buildCurriculumMatch(input): CurriculumMatch` where the input is a normalised question list
  (`{ text, options?, fromBank?, lessonId? }[]`), the frozen `GenerationScope` (or its lesson id), the provenance
  source, and the lesson's key-term list (passed in, so the module does no lookups). Output: plain counts and flags
  (`lesson`, `wide`, `bankCount`, `total`, `offline`, `termsTouched`, `termsTotal | null`). No number is a score.
- **Term matching** uses `glossaryKey`/`bareWords` from `@workspace/curriculum` (Arabic normalisation: harakat,
  hamza, ى/ي, ة/ه, ال) on whole terms. The source is the KB lesson's `keyTerms` (and `keyConceptsAr`); the lookup is
  **by lesson id** through the existing `getLessonById`, never by title (CLAUDE.md, "A lesson title does not identify
  a lesson"). A lesson with no key terms gives `termsTotal = null` and the line is omitted, never "0 of 0".
- **`artifacts/mobile/components/ui/CurriculumMatchCard.tsx`** — the card. Mounted in `app/ai-tools/quiz.tsx` and
  `app/ai-tools/worksheet.tsx` right after `GroundingNotice`. Props are the pure module's output only.
- **Reopened saved material** re-derives the scope with `reopenedGenerationScope` (already done for the grounding
  notice); the card is computed at display time from the stored result, so it needs no stored field and no migration.
- **No API change, no schema, no migration.**
- **Maths:** stems are mostly Latin symbols; term matching is skipped when the lesson has no Arabic key terms, and the
  footer already says meaning is not checked. Nothing here claims a maths item matches a lesson by wording.
- **Chemistry passed as maths** (generators branch on the subject NAME): not detected by text; the card shows the lesson
  the scope carries, and the existing `groundedSubjectConflict` refusal stays the guard. Out of scope.

## 4. Testing

- `services/__tests__/curriculumMatch.test.ts` (pure): counts of bank vs model questions; offline flag; wide scope
  counting distinct lesson ids; term matching with Arabic variants (harakat, ال, ة/ه) and no false match on a substring;
  `termsTotal = null` when a lesson has no terms; an empty result; the module never emits a score-like field and the
  rendered strings never contain «تم التحقق»/"verified" (a source scan of the component and locale keys).
- `services/__tests__/curriculumMatchScreens.test.ts` (source scan, like `generatorScreens.test.ts`): both screens mount
  the card after `GroundingNotice`; colours only from `useColors`; `aria-expanded`; no `palette`; banned wording absent.
- Locale keys in `ar.ts`/`en.ts`; `i18nTerminology` must pass.
- **Not testable here:** how the card looks (RTL, dark mode, phone vs desktop); say so in the PR.

## 5. Product rules

- A «ما الجديد» entry for teachers, dated the merge day, route the quiz tool (`/ai-tools/quiz`), no `toolId`.
- Status-log write-up at the top of `docs/status-log.md`: what it checks, what it does not (meaning, correctness of
  answers, whether the wording matches the book), and that lesson plans, slides, homework and activities have no card yet.

## 6. Out of scope, for later

- Cards for the other generators; an admin-reviewed stamp using CQV scores; a server AI judge against the book text;
  a school-level report of generated items with no lesson.

## 7. Open points for the owner

- The wording of the card lines is a draft (Arabic copy to be read by the owner before production).
- Whether the card should also be shown to students (it is not: teacher tools only).
