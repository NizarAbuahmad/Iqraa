# Send a quiz to a class (PR 1 of the quiz → remedial loop) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher can send a generated quiz to a class as a draft exam, so students answer digitally and the existing results, gaps and answer-diagnosis screens fill in.

**Architecture:** The quiz travels in its own shape (`POST /evaluations/from-quiz`). On the server a pure adapter turns it into the worksheet shape and the *existing* `convertWorksheet` decides what is auto-marked, so there is one set of rules. The route body shared with `from-worksheet` is extracted into one helper. On the app, the send sheet becomes one generic component with two thin wrappers (worksheet, quiz).

**Tech Stack:** TypeScript, Express + Drizzle (api-server, `node --test` with `--experimental-strip-types`), Expo / React Native (mobile, bare `node --test`), pnpm monorepo.

**Spec:** `docs/superpowers/specs/2026-12-08-quiz-to-remedial-loop-design.md` (this plan is PR 1: «Link 1»). PR 2 (the remedial worksheet) gets its own plan after PR 1 is in use.

## Deviations from the spec (decided while reading the code; the spec is amended in Task 8)

1. **The adapter lives on the server, not the app.** The spec put bare-letter key resolution in `services/quizAssignment.ts`. Nothing the phone sends is trusted (CLAUDE.md, and `worksheetRequest.ts`'s own header), so the quiz travels in quiz shape and `modules/assessment/fromQuiz.ts` adapts it. The app only trims the quiz to what the server reads.
2. **No `canSendQuiz`.** A wide-scope quiz is excluded the way a worksheet with no lesson is: the caller passes no `lessonId`, and the sheet already shows its "no lesson" note. The quiz screen passes `undefined` when `wideFrozen` is set; the viewer already computes `sendLessonId` as `undefined` for wide material.
3. **The send sheet is generalised** instead of copied (`SendToClassSheet`), because the two sheets differ only in title, notes and the send call.

## Global Constraints

- Arabic is the product language; RTL-first. Use the existing i18n keys and style; the Latin product name is "Iqrra", never "Iqraa" (CLAUDE.md).
- **`verified` means the verifier confirmed it.** Nothing from the phone may become `verified`. The converter never sets it; `source: "teacher"`, `verification` left empty, as `from-worksheet` does.
- **No `sed -i` / `perl -pi` on source.** Use the Edit tool. Check `git diff --stat` for `Bin N -> M bytes` after every commit.
- **Extensionless relative imports only work through esbuild.** Anything loaded directly by `node --test` needs an explicit `.ts` extension (mobile `services/*` and api-server `modules/assessment/*` test imports).
- Mobile tests live only in `artifacts/mobile/services/__tests__/`; a test elsewhere never runs. Anything importing `react-native` / `expo-*` at module scope cannot be loaded there.
- api-server tests live in `src/**/__tests__/**/*.test.ts`; run `pnpm build` before `pnpm test` there.
- A change users can see adds a «ما الجديد» entry to `WHATS_NEW` (`services/whatsNew.ts`), dated the day it merges. Never change a shipped entry's `id`.
- No schema migration: `generator` is a text column typed only in TypeScript. `pnpm --filter @workspace/db run generate` must print no change.
- One worktree per task if sessions run in parallel; `git add` named paths only, never `-A` or `.`.
- Commit messages end with the repo's attribution lines (see Task 9).
- Never push to `main`.

## File Structure

| File | Responsibility |
| --- | --- |
| `artifacts/api-server/src/modules/assessment/fromWorksheet.ts` (modify) | gains the optional per-question `teacherMarked` flag |
| `artifacts/api-server/src/modules/assessment/fromQuiz.ts` (create) | `QuizInput`, `resolveLetterKey`, `quizToWorksheet`, `convertQuiz` — pure |
| `artifacts/api-server/src/modules/assessment/quizRequest.ts` (create) | `parseQuizRequest` — rebuilds the HTTP body field by field |
| `artifacts/api-server/src/routes/evaluations.ts` (modify) | `sendPaperToClass` helper extracted; new `POST /evaluations/from-quiz` |
| `lib/db/src/schema/evaluations.ts` (modify) | `"quiz"` joins the `generator` union (type only) |
| `artifacts/mobile/services/quizAssignment.ts` (create) | `QuizSendBody`, `quizSendPayload` — pure |
| `artifacts/mobile/services/evaluations.ts` (modify) | `createEvaluationFromQuiz`; shared send helper |
| `artifacts/mobile/components/ui/SendToClassSheet.tsx` (create, from `SendWorksheetSheet.tsx`) | the generic sheet |
| `artifacts/mobile/components/ui/SendWorksheetSheet.tsx`, `SendQuizSheet.tsx` | thin wrappers |
| `artifacts/mobile/app/ai-tools/quiz.tsx`, `app/workspace/view.tsx` (modify) | the «أرسل للصف» button + sheet |
| `artifacts/mobile/services/i18n.ts`, `whatsNew.ts` (modify) | strings (ar + en), the entry |
| tests | listed per task |

---

### Task 1: `teacherMarked` flag on the shared converter

**Files:**
- Modify: `artifacts/api-server/src/modules/assessment/fromWorksheet.ts` (`WorksheetInput` ~line 49, `convertWorksheet` ~line 242)
- Test: `artifacts/api-server/src/modules/assessment/__tests__/fromWorksheet.test.ts`
- Test: `artifacts/api-server/src/modules/assessment/__tests__/worksheetRequest.test.ts`

**Interfaces:**
- Produces: `WorksheetInput["sections"][number]["questions"][number]` gains `teacherMarked?: true`. When set, `convertWorksheet` emits a `short_answer` (key as model answer) — or, for `firstGrade`, a practical task — whatever the key looks like. `parseWorksheetRequest` must keep dropping it (a worksheet from the phone can never set it).

- [ ] **Step 1: Write the failing tests** — append inside the existing `describe("convertWorksheet", …)` in `fromWorksheet.test.ts`:

```ts
  it("teacherMarked forces a short answer even when the key is a plain number", () => {
    const q = only(one({ text: "س + 3 = ____", points: 1, teacherMarked: true }, "5"));
    assert.equal(q.type, "short_answer");
    assert.equal(q.body["prompt"], "س + 3 = ____");
    assert.deepEqual(q.expectedAnswer, { modelAnswer: "5", keyConcepts: ["5"] });
  });

  it("without teacherMarked the same numeric question is still auto-marked", () => {
    const q = only(one({ text: "احسب ٢ + ٣", points: 1 }, "5"));
    assert.equal(q.type, "fill_blank");
  });

  it("teacherMarked in Grade 1 becomes a practical task", () => {
    const r = convertWorksheet(
      { sections: [{ questions: [{ text: "٢ + ٣ = ____", points: 1, teacherMarked: true }] }], answerKey: [{ num: 1, answer: "5" }] },
      "ar",
      { firstGrade: true },
    );
    assert.ok(r.ok);
    assert.equal(r.questions[0]!.type, "practical_task");
    assert.equal(r.teacherMarked, 1);
    assert.equal(r.autoMarked, 0);
  });
```

and in `worksheetRequest.test.ts`, inside `describe("parseWorksheetRequest", …)`:

```ts
  it("never carries a client's teacherMarked flag into a worksheet", () => {
    const body = valid();
    (body.worksheet.sections[0]!.questions[0] as Record<string, unknown>)["teacherMarked"] = true;
    const r = parseWorksheetRequest(body);
    assert.ok(r.ok, JSON.stringify(r));
    assert.equal("teacherMarked" in r.value.worksheet.sections[0]!.questions[0]!, false);
  });
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/assessment/__tests__/fromWorksheet.test.ts src/modules/assessment/__tests__/worksheetRequest.test.ts`
Expected: the three new `fromWorksheet` tests FAIL (type is `fill_blank` / a TypeScript-free run reports the wrong type); the `worksheetRequest` test already PASSES (the parser rebuilds fields) — that is its purpose, a pin.

- [ ] **Step 3: Implement** — in `fromWorksheet.ts`, add the field to the question type:

```ts
      format?: WorksheetFormatInput;
      /**
       * Set only by the quiz adapter (`fromQuiz.ts`): this question must reach the
       * teacher whatever its key looks like. A worksheet from the phone never
       * carries it — `parseWorksheetRequest` rebuilds every field.
       */
      teacherMarked?: true;
```

and in `convertWorksheet`, replace the `built` line and add the early branch **after** `withFigure` is defined and **before** `const built = fromFormat(...)`:

```ts
    const modelAnswer = [answer, ...(entry.solution ?? [])].join("\n");
    if (sheet.teacherMarked) {
      return {
        type: "short_answer",
        body: withFigure({ prompt: q.text }),
        expectedAnswer: { modelAnswer, keyConcepts: [answer] },
        marks,
      };
    }

    const built = fromFormat(sheet.format, answer, entry, lang);
```

and reuse it at the bottom (replace the `expectedAnswer: { modelAnswer: [answer, ...(entry.solution ?? [])].join("\n"), keyConcepts: [answer] },` line):

```ts
      expectedAnswer: { modelAnswer, keyConcepts: [answer] },
```

- [ ] **Step 4: Run to verify they pass**

Run: same command as Step 2. Expected: PASS, including every pre-existing `fromWorksheet` test (worksheets are unchanged).

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/modules/assessment/fromWorksheet.ts artifacts/api-server/src/modules/assessment/__tests__/fromWorksheet.test.ts artifacts/api-server/src/modules/assessment/__tests__/worksheetRequest.test.ts
git diff --cached --stat
git commit -m "Converter: an optional teacherMarked flag per question

The quiz adapter needs to send a question to the teacher whatever its key
looks like. Worksheets never set it; the request parser still drops it."
```

---

### Task 2: the quiz adapter (`fromQuiz.ts`)

**Files:**
- Create: `artifacts/api-server/src/modules/assessment/fromQuiz.ts`
- Test: `artifacts/api-server/src/modules/assessment/__tests__/fromQuiz.test.ts`

**Interfaces:**
- Consumes: `convertWorksheet(ws, lang, opts)`, `WorksheetInput`, `ConvertResult` from `./fromWorksheet.ts`.
- Produces:
  - `export interface QuizQuestionInput { type: "multiple_choice" | "true_false" | "fill_blank" | "short_answer"; text: string; options?: string[]; correctAnswer: string; points: number; explanation?: string }`
  - `export interface QuizInput { questions: QuizQuestionInput[] }`
  - `export function resolveLetterKey(options: string[], key: string): string`
  - `export function quizToWorksheet(quiz: QuizInput): WorksheetInput`
  - `export function convertQuiz(quiz: QuizInput, lang: "ar" | "en", opts?: { firstGrade?: boolean }): ConvertResult`

- [ ] **Step 1: Write the failing test** — create `fromQuiz.test.ts`:

```ts
/**
 * A generated quiz turned into evaluation questions a class can take.
 *
 * The quiz shape is adapted to the worksheet shape and `convertWorksheet`
 * decides what is marked automatically, so these tests pin only what the adapter
 * adds: a bare-letter key resolved to its option, an inline blank sent to the
 * teacher, the explanation kept on the teacher's side. The converter's own rules
 * are `fromWorksheet.test.ts`.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { convertQuiz, quizToWorksheet, resolveLetterKey, type QuizInput } from "../fromQuiz.ts";
import { QUESTION_TYPES } from "../questionTypes.ts";

const quiz = (...questions: QuizInput["questions"]): QuizInput => ({ questions });

const converted = (q: QuizInput, lang: "ar" | "en" = "ar") => {
  const r = convertQuiz(q, lang);
  assert.ok(r.ok, JSON.stringify(r));
  for (const c of r.questions) {
    assert.deepEqual(QUESTION_TYPES[c.type].validate({ ...c, rubric: null }), [], `${c.type} does not validate`);
  }
  return r;
};

describe("resolveLetterKey", () => {
  const options = ["٢", "٣", "٤", "٥"];
  it("maps an Arabic letter, with or without its bracket, to that option's text", () => {
    assert.equal(resolveLetterKey(options, "ب"), "٣");
    assert.equal(resolveLetterKey(options, "د)"), "٥");
    assert.equal(resolveLetterKey(options, " أ. "), "٢");
  });
  it("maps a Latin letter in either case", () => {
    assert.equal(resolveLetterKey(options, "c"), "٤");
    assert.equal(resolveLetterKey(options, "B)"), "٣");
  });
  it("leaves a key that already matches an option's text alone, even if it looks like a letter", () => {
    assert.equal(resolveLetterKey(["أ", "ب", "ج"], "ب"), "ب");
  });
  it("leaves a letter past the last option alone", () => {
    assert.equal(resolveLetterKey(["١", "٢", "٣"], "د"), "د");
  });
  it("leaves any other key alone", () => {
    assert.equal(resolveLetterKey(options, "٣"), "٣");
    assert.equal(resolveLetterKey(options, "الجواب الثالث"), "الجواب الثالث");
  });
});

describe("convertQuiz", () => {
  it("multiple choice with the key as option text → auto-marked by option id", () => {
    const r = converted(quiz({ type: "multiple_choice", text: "ما ناتج 2 + 3؟", options: ["4", "5", "6", "7"], correctAnswer: "5", points: 1 }));
    assert.equal(r.questions[0]!.type, "multiple_choice");
    assert.deepEqual(r.questions[0]!.expectedAnswer, { optionIds: ["b"] });
    assert.equal(r.autoMarked, 1);
  });

  it("multiple choice with a bare-letter key is resolved to its option", () => {
    const r = converted(quiz({ type: "multiple_choice", text: "ما ناتج 2 + 3؟", options: ["4", "5", "6", "7"], correctAnswer: "ب", points: 1 }));
    assert.equal(r.questions[0]!.type, "multiple_choice");
    assert.deepEqual(r.questions[0]!.expectedAnswer, { optionIds: ["b"] });
  });

  it("true/false in Arabic and in English", () => {
    const ar = converted(quiz({ type: "true_false", text: "العدد 5 أولي", options: ["صح", "خطأ"], correctAnswer: "صح", points: 1 }));
    assert.equal(ar.questions[0]!.type, "true_false");
    assert.deepEqual(ar.questions[0]!.expectedAnswer, { value: true });
    const en = converted(quiz({ type: "true_false", text: "5 is prime", options: ["True", "False"], correctAnswer: "False", points: 1 }), "en");
    assert.deepEqual(en.questions[0]!.expectedAnswer, { value: false });
  });

  it("a fill-in with an inline blank goes to the teacher and shows one blank, not two", () => {
    const r = converted(quiz({ type: "fill_blank", text: "س + 3 = ____", correctAnswer: "5", points: 1 }));
    const q = r.questions[0]!;
    assert.equal(q.type, "short_answer");
    assert.equal(q.body["prompt"], "س + 3 = ____");
    assert.doesNotMatch(JSON.stringify(q.body), /\{\{1\}\}/);
    assert.equal(r.teacherMarked, 1);
  });

  it("a fill-in with no blank marker and a plain-number key is auto-marked", () => {
    const r = converted(quiz({ type: "fill_blank", text: "احسب قيمة س إذا كان س + 3 = 8", correctAnswer: "5", points: 1 }));
    assert.equal(r.questions[0]!.type, "fill_blank");
  });

  it("a fill-in whose key is a word goes to the teacher", () => {
    const r = converted(quiz({ type: "fill_blank", text: "عاصمة الأردن هي ____", correctAnswer: "عمّان", points: 1 }));
    assert.equal(r.questions[0]!.type, "short_answer");
  });

  it("a short answer is the teacher's, and the explanation reaches the model answer only", () => {
    const r = converted(quiz({
      type: "short_answer", text: "اشرح لماذا يتفاعل الصوديوم مع الماء", correctAnswer: "لأنه عنصر نشط", points: 2,
      explanation: "الصوديوم من عناصر المجموعة الأولى",
    }));
    const q = r.questions[0]!;
    assert.equal(q.type, "short_answer");
    assert.match(String(q.expectedAnswer["modelAnswer"]), /الصوديوم من عناصر المجموعة الأولى/);
    assert.doesNotMatch(JSON.stringify(q.body), /الصوديوم من عناصر المجموعة الأولى/);
  });

  it("keeps each question's points as its marks", () => {
    const r = converted(quiz(
      { type: "multiple_choice", text: "س", options: ["1", "2", "3"], correctAnswer: "2", points: 3 },
      { type: "short_answer", text: "اشرح", correctAnswer: "شرح", points: 4 },
    ));
    assert.deepEqual(r.questions.map(q => q.marks), [3, 4]);
  });

  it("a question with no key stops the whole send and names its number", () => {
    const r = convertQuiz(quiz(
      { type: "short_answer", text: "أ", correctAnswer: "نعم", points: 1 },
      { type: "short_answer", text: "ب", correctAnswer: "   ", points: 1 },
    ), "ar");
    assert.deepEqual(r, { ok: false, missingKey: [2] });
  });

  it("Grade 1 keeps a teacher-marked quiz question as a practical task", () => {
    const r = convertQuiz(quiz({ type: "fill_blank", text: "٢ + ٣ = ____", correctAnswer: "5", points: 1 }), "ar", { firstGrade: true });
    assert.ok(r.ok);
    assert.equal(r.questions[0]!.type, "practical_task");
  });
});

describe("quizToWorksheet", () => {
  it("numbers the questions straight through and keys them by that number", () => {
    const ws = quizToWorksheet(quiz(
      { type: "short_answer", text: "أ", correctAnswer: "ك1", points: 1, explanation: "ش1" },
      { type: "short_answer", text: "ب", correctAnswer: "ك2", points: 1 },
    ));
    assert.deepEqual(ws.answerKey, [{ num: 1, answer: "ك1", solution: ["ش1"] }, { num: 2, answer: "ك2" }]);
    assert.equal(ws.sections.length, 1);
    assert.equal(ws.sections[0]!.questions.length, 2);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/assessment/__tests__/fromQuiz.test.ts`
Expected: FAIL — `Cannot find module '../fromQuiz.ts'`.

- [ ] **Step 3: Implement** — create `fromQuiz.ts`:

```ts
/**
 * A quiz, as the app generates it, adapted to a worksheet and converted by
 * `convertWorksheet` — one set of rules for what is marked automatically, two
 * front doors. The adapter adds only what the quiz shape needs:
 *
 *  - a multiple-choice key that is a bare letter («ب», «b)») is resolved to
 *    that option's text, but only when no option's text already matches it
 *    (a quiz whose options ARE «أ», «ب», «ج» keeps its key);
 *  - a fill-in whose text carries its own blank (a run of three underscores)
 *    is sent to the teacher: the converter appends a «الإجابة: {{1}}» box of
 *    its own, and an inline blank would show the student two. The converter's
 *    own `BLANK_LINE` rule only catches a line that is *only* a blank;
 *  - the explanation travels as the answer key's working, so it lands in the
 *    teacher's model answer and never in a field a student is shown.
 *
 * Nothing here marks a question verified. A question with no key stops the
 * whole conversion, as for a worksheet.
 */
import { convertWorksheet, type ConvertResult, type WorksheetInput } from "./fromWorksheet.ts";

export interface QuizQuestionInput {
  type: "multiple_choice" | "true_false" | "fill_blank" | "short_answer";
  text: string;
  options?: string[];
  correctAnswer: string;
  points: number;
  explanation?: string;
}

export interface QuizInput {
  questions: QuizQuestionInput[];
}

/** «أ» «ا» «ب» «ج» «د», or a–d, optionally closed by `)` `.` `:` or `-`. */
const LETTER_KEY = /^\s*([أاإبجد]|[a-dA-D])\s*[).:\-]?\s*$/u;
const LETTER_INDEX: Record<string, number> = { أ: 0, ا: 0, إ: 0, ب: 1, ج: 2, د: 3, a: 0, b: 1, c: 2, d: 3 };

const sameText = (a: string, b: string) => a.trim() === b.trim();

export function resolveLetterKey(options: string[], key: string): string {
  if (options.some(o => sameText(o, key))) return key;
  const hit = LETTER_KEY.exec(key);
  if (!hit) return key;
  const index = LETTER_INDEX[hit[1]!.toLowerCase()];
  return index !== undefined && index < options.length ? options[index]! : key;
}

const INLINE_BLANK = /_{3,}/;

export function quizToWorksheet(quiz: QuizInput): WorksheetInput {
  return {
    sections: [{
      questions: quiz.questions.map(q => ({
        text: q.text,
        points: q.points,
        ...(q.options?.length ? { options: q.options } : {}),
        ...(q.type === "fill_blank" && INLINE_BLANK.test(q.text) ? { teacherMarked: true as const } : {}),
      })),
    }],
    answerKey: quiz.questions.map((q, i) => ({
      num: i + 1,
      answer: q.type === "multiple_choice" && q.options?.length ? resolveLetterKey(q.options, q.correctAnswer) : q.correctAnswer,
      ...(q.explanation?.trim() ? { solution: [q.explanation.trim()] } : {}),
    })),
  };
}

export function convertQuiz(quiz: QuizInput, lang: "ar" | "en" = "ar", opts: { firstGrade?: boolean } = {}): ConvertResult {
  return convertWorksheet(quizToWorksheet(quiz), lang, opts);
}
```

- [ ] **Step 4: Run to verify it passes**

Run: same command as Step 2. Expected: PASS. If the Arabic-letter test for `" أ. "` fails, the regex's trailing class is wrong: it must accept `.` — fix the class, do not loosen the key match.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/modules/assessment/fromQuiz.ts artifacts/api-server/src/modules/assessment/__tests__/fromQuiz.test.ts
git diff --cached --stat
git commit -m "Quiz adapter: convert a quiz through the worksheet converter

Resolves a bare-letter key to its option, sends an inline-blank fill-in to the
teacher, and keeps the explanation on the teacher's side."
```

---

### Task 3: the request parser (`quizRequest.ts`)

**Files:**
- Create: `artifacts/api-server/src/modules/assessment/quizRequest.ts`
- Test: `artifacts/api-server/src/modules/assessment/__tests__/quizRequest.test.ts`

**Interfaces:**
- Consumes: `QuizInput`, `QuizQuestionInput` from `./fromQuiz.ts`.
- Produces: `export interface QuizRequest { quiz: QuizInput; objectiveId: string; classGroupId: string; title: string; language: "ar" | "en" }` and `export function parseQuizRequest(body: unknown): { ok: true; value: QuizRequest } | { ok: false; error: string }`. Body shape: `{ quiz: { title?: string; questions: [...] }, objectiveId, classGroupId, language }`; the title is `quiz.title`, as `worksheet.title` is for worksheets.

- [ ] **Step 1: Write the failing test** — create `quizRequest.test.ts`:

```ts
/**
 * The body of `POST /evaluations/from-quiz`, checked before anything is looked
 * up or stored. The quiz arrives as JSON the teacher may have edited, so its
 * shape is not trusted: every field is rebuilt, which also drops whatever else
 * the client sent along.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseQuizRequest } from "../quizRequest.ts";

const valid = () => ({
  quiz: {
    title: "  اختبار قصير  ",
    questions: [
      { type: "multiple_choice", text: "ما ناتج 2 + 3؟", options: ["4", "5", "6", "7"], correctAnswer: "5", points: 1, explanation: "2 + 3 = 5" },
      { type: "true_false", text: "العدد 5 أولي", options: ["صح", "خطأ"], correctAnswer: "صح", points: 1 },
      { type: "short_answer", text: "اشرح", correctAnswer: "شرح", points: 2 },
    ],
  },
  objectiveId: " o-nccd-s1-u3_l1-0 ",
  classGroupId: " c1 ",
  language: "ar",
});

describe("parseQuizRequest", () => {
  it("accepts a well-formed body and trims its ids and title", () => {
    const r = parseQuizRequest(valid());
    assert.ok(r.ok, JSON.stringify(r));
    assert.equal(r.value.objectiveId, "o-nccd-s1-u3_l1-0");
    assert.equal(r.value.classGroupId, "c1");
    assert.equal(r.value.title, "اختبار قصير");
    assert.equal(r.value.language, "ar");
    assert.equal(r.value.quiz.questions.length, 3);
    assert.equal(r.value.quiz.questions[0]!.explanation, "2 + 3 = 5");
  });

  it("treats any language but en as ar", () => {
    const fr = parseQuizRequest({ ...valid(), language: "fr" });
    assert.ok(fr.ok);
    assert.equal(fr.value.language, "ar");
    const en = parseQuizRequest({ ...valid(), language: "en" });
    assert.ok(en.ok);
    assert.equal(en.value.language, "en");
  });

  it("drops fields it does not read, including a client's verified claim and teacherMarked", () => {
    const body = valid();
    Object.assign(body.quiz.questions[0]!, { verified: true, teacherMarked: true, figure: { uri: "x" } });
    const r = parseQuizRequest(body);
    assert.ok(r.ok);
    assert.deepEqual(Object.keys(r.value.quiz.questions[0]!).sort(), ["correctAnswer", "explanation", "options", "points", "text", "type"]);
  });

  it("refuses a body with no quiz, an empty quiz, or too many questions", () => {
    assert.equal(parseQuizRequest(null).ok, false);
    assert.equal(parseQuizRequest({ ...valid(), quiz: undefined }).ok, false);
    assert.equal(parseQuizRequest({ ...valid(), quiz: { questions: [] } }).ok, false);
    const many = { ...valid(), quiz: { questions: Array.from({ length: 51 }, () => ({ type: "short_answer", text: "س", correctAnswer: "ج", points: 1 })) } };
    assert.equal(parseQuizRequest(many).ok, false);
  });

  it("refuses an unknown type, empty text, non-numeric points or non-text options", () => {
    const bad = (patch: Record<string, unknown>) => {
      const body = valid();
      Object.assign(body.quiz.questions[0]!, patch);
      return parseQuizRequest(body).ok;
    };
    assert.equal(bad({ type: "essay" }), false);
    assert.equal(bad({ text: "   " }), false);
    assert.equal(bad({ points: "x" }), false);
    assert.equal(bad({ options: [1, 2, 3] }), false);
    assert.equal(bad({ options: Array.from({ length: 11 }, (_, i) => String(i)) }), false);
  });

  it("keeps an empty or missing correctAnswer as an empty string, so the converter can name the question", () => {
    const body = valid();
    delete (body.quiz.questions[2] as Record<string, unknown>)["correctAnswer"];
    const r = parseQuizRequest(body);
    assert.ok(r.ok);
    assert.equal(r.value.quiz.questions[2]!.correctAnswer, "");
  });

  it("requires a class and an objective", () => {
    assert.equal(parseQuizRequest({ ...valid(), objectiveId: " " }).ok, false);
    assert.equal(parseQuizRequest({ ...valid(), classGroupId: "" }).ok, false);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/assessment/__tests__/quizRequest.test.ts`
Expected: FAIL — `Cannot find module '../quizRequest.ts'`.

- [ ] **Step 3: Implement** — create `quizRequest.ts`:

```ts
/**
 * The body of `POST /evaluations/from-quiz`, checked before anything is looked
 * up or stored. The quiz comes from the app as JSON a teacher may have edited,
 * so nothing in it is trusted: each question is rebuilt field by field, which
 * also drops whatever else the client sent along (a `verified` claim, a
 * `teacherMarked` flag — only the adapter in `fromQuiz.ts` may set that).
 */
import type { QuizInput, QuizQuestionInput } from "./fromQuiz.ts";

/** The same ceiling every other evaluation route holds. */
const MAX_QUESTIONS = 50;
const MAX_OPTIONS = 10;
const MAX_EXPLANATION_CHARS = 1500;
const TYPES: readonly QuizQuestionInput["type"][] = ["multiple_choice", "true_false", "fill_blank", "short_answer"];

export interface QuizRequest {
  quiz: QuizInput;
  objectiveId: string;
  classGroupId: string;
  title: string;
  language: "ar" | "en";
}

type Parsed = { ok: true; value: QuizRequest } | { ok: false; error: string };

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function parseQuizRequest(body: unknown): Parsed {
  if (!isObject(body) || !isObject(body["quiz"])) return { ok: false, error: "A quiz is required" };
  const quiz = body["quiz"];
  const raw = Array.isArray(quiz["questions"]) ? quiz["questions"] : [];
  if (raw.length === 0) return { ok: false, error: "The quiz has no questions" };
  if (raw.length > MAX_QUESTIONS) return { ok: false, error: `An evaluation may hold ${MAX_QUESTIONS} questions` };

  const questions: QuizQuestionInput[] = [];
  for (const q of raw) {
    if (!isObject(q)) return { ok: false, error: "A question is not an object" };
    const type = TYPES.find(t => t === q["type"]);
    if (!type) return { ok: false, error: "A question has an unknown type" };
    if (!text(q["text"])) return { ok: false, error: "A question has no text" };
    const points = Number(q["points"]);
    if (!Number.isFinite(points)) return { ok: false, error: "A question's points are not a number" };
    const options = q["options"];
    if (options !== undefined && (!Array.isArray(options) || options.length > MAX_OPTIONS || options.some(o => typeof o !== "string"))) {
      return { ok: false, error: "A question's options are not a short list of text" };
    }
    const explanation = text(q["explanation"]).slice(0, MAX_EXPLANATION_CHARS);
    questions.push({
      type,
      text: text(q["text"]),
      ...(Array.isArray(options) && options.length ? { options: options as string[] } : {}),
      correctAnswer: text(q["correctAnswer"]),
      points,
      ...(explanation ? { explanation } : {}),
    });
  }

  const objectiveId = text(body["objectiveId"]);
  if (!objectiveId) return { ok: false, error: "Pick the objective this quiz covers" };
  const classGroupId = text(body["classGroupId"]);
  if (!classGroupId) return { ok: false, error: "Pick a class" };

  return {
    ok: true,
    value: {
      quiz: { questions },
      objectiveId,
      classGroupId,
      title: text(quiz["title"]),
      language: body["language"] === "en" ? "en" : "ar",
    },
  };
}
```

- [ ] **Step 4: Run to verify it passes**

Run: same command as Step 2. Expected: PASS. (The test "drops fields it does not read" checks the key set of a question that has an explanation and options: `["correctAnswer","explanation","options","points","text","type"]`.)

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/modules/assessment/quizRequest.ts artifacts/api-server/src/modules/assessment/__tests__/quizRequest.test.ts
git diff --cached --stat
git commit -m "from-quiz: a request parser that rebuilds the quiz field by field"
```

---

### Task 4: the route — extract the shared helper, add `POST /evaluations/from-quiz`

**Files:**
- Modify: `lib/db/src/schema/evaluations.ts:208`
- Modify: `artifacts/api-server/src/routes/evaluations.ts` (imports ~lines 93–94; the `from-worksheet` route ~lines 479–578)
- Test (existing, must stay green): `src/routes/__tests__/evaluationFromWorksheetGrade1.db.test.ts`
- Test: `artifacts/api-server/src/routes/__tests__/evaluationFromQuiz.db.test.ts`

**Interfaces:**
- Consumes: `convertQuiz`, `parseQuizRequest`, `ConvertResult` (type from `fromWorksheet.ts`).
- Produces: `POST /evaluations/from-quiz`, body `{ quiz: { title?, questions: [...] }, objectiveId, classGroupId, language }`; replies `201 { evaluation, autoMarked, teacherMarked }`, `400 { error, missingKey? }`, `404 { error: "Class not found" }`. Stored: `generator: "quiz"`, `generationParams: { fromQuiz: true }`, draft, `instantFeedback: true`.

- [ ] **Step 1: Write the failing DB test** — create `evaluationFromQuiz.db.test.ts` (modelled on the Grade 1 test; it skips without a database, like it):

```ts
/**
 * What this guards: `POST /evaluations/from-quiz` stores a draft evaluation from a
 * generated quiz — auto-marked where the converter can judge, teacher-marked where
 * it cannot — and never puts an answer, an explanation or a «verified» claim in
 * front of a student.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { seedLevelScale } from "../../test-support/seedExams.ts";

const QUIZ = {
  title: "اختبار قصير",
  questions: [
    { type: "multiple_choice", text: "ما ناتج 2 + 3؟", options: ["4", "5", "6", "7"], correctAnswer: "ب", points: 1, explanation: "السبب السري للمعلم" },
    { type: "true_false", text: "العدد 5 أولي", options: ["صح", "خطأ"], correctAnswer: "صح", points: 1 },
    { type: "fill_blank", text: "س + 3 = ____", correctAnswer: "5", points: 1 },
    { type: "short_answer", text: "اشرح كيف جمعت", correctAnswer: "جمعت العددين", points: 2, explanation: "مثال: عددت إلى الأمام" },
  ],
};

describeDb("a quiz sent as an evaluation, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let w: FamilyWorld;
  let objectiveId = "";

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    await seedLevelScale(db.pool);
    server = await startServer({ databaseUrl: db.url, env: { AI_LIVE_MODE: undefined } });
    const meta = await call(server, "GET", "/evaluations/meta/evaluable", w.users.t1);
    assert.equal(meta.status, 200, meta.text);
    const book = (meta.json.books as { bookId: string }[]).find(b => /^book-math-2-s1$/.test(b.bookId));
    assert.ok(book, "grade 2 maths takes evaluations");
    const objectives = await call(server, "GET", `/curriculum/objectives?bookId=${encodeURIComponent(book.bookId)}`, w.users.t1);
    assert.equal(objectives.status, 200, objectives.text);
    objectiveId = objectives.json.objectives[0].id;
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  const send = (over: Record<string, unknown> = {}, user = w.users.t1) =>
    call(server, "POST", "/evaluations/from-quiz", user, {
      quiz: QUIZ,
      objectiveId,
      classGroupId: w.classes.c1,
      language: "ar",
      ...over,
    });

  it("stores a draft quiz exam with the split the converter decided", async () => {
    const r = await send();
    assert.equal(r.status, 201, r.text);
    // multiple choice (key «ب» resolved) + true/false are automatic; the inline-blank fill-in and the short answer are the teacher's
    assert.deepEqual([r.json.autoMarked, r.json.teacherMarked], [2, 2]);

    const e = await db.pool.query<{ status: string; generator: string; instant_feedback: boolean; generation_params: Record<string, unknown>; class_group_id: string }>(
      `SELECT status, generator, instant_feedback, generation_params, class_group_id FROM evaluations WHERE id = $1`, [r.json.evaluation.id]);
    assert.equal(e.rows[0]!.status, "draft");
    assert.equal(e.rows[0]!.generator, "quiz");
    assert.equal(e.rows[0]!.instant_feedback, true);
    assert.deepEqual(e.rows[0]!.generation_params, { fromQuiz: true });
    assert.equal(e.rows[0]!.class_group_id, w.classes.c1);

    const q = await db.pool.query<{ type: string; grading_mode: string; body: unknown; expected_answer: Record<string, unknown>; verification: unknown }>(
      `SELECT type, grading_mode, body, expected_answer, verification FROM evaluation_questions
        WHERE evaluation_id = $1 AND deleted_at IS NULL ORDER BY order_index`, [r.json.evaluation.id]);
    assert.deepEqual(q.rows.map(x => x.type), ["multiple_choice", "true_false", "short_answer", "short_answer"]);
    assert.deepEqual(q.rows[0]!.expected_answer, { optionIds: ["b"] });
    // nothing here was checked by the verifier, and nothing may claim it was
    assert.doesNotMatch(JSON.stringify(q.rows.map(x => x.verification)), /verified"\s*:\s*true/);
    // the teacher's explanation is in the model answer, never in what a student is shown
    assert.match(JSON.stringify(q.rows[3]!.expected_answer), /عددت إلى الأمام/);
    assert.doesNotMatch(JSON.stringify(q.rows.map(x => x.body)), /السبب السري للمعلم|عددت إلى الأمام/);
  });

  it("refuses the whole send when a question has no key, naming its number", async () => {
    const quiz = { ...QUIZ, questions: [QUIZ.questions[0]!, { ...QUIZ.questions[3]!, correctAnswer: "" }] };
    const r = await send({ quiz });
    assert.equal(r.status, 400, r.text);
    assert.deepEqual(r.json.missingKey, [2]);
  });

  it("refuses a malformed body, an unknown objective and a class that is not the caller's", async () => {
    assert.equal((await send({ quiz: undefined })).status, 400);
    assert.equal((await send({ objectiveId: "o-nope" })).status, 400);
    // c1 belongs to t1; t2 must not be able to attach a paper to it
    assert.equal((await send({}, w.users.t2)).status, 404);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/api-server && pnpm build && node --experimental-strip-types --test src/routes/__tests__/evaluationFromQuiz.db.test.ts`
Expected: with a test database configured, FAIL (404 on `/evaluations/from-quiz`). Without one the suite SKIPS (`describeDb`) — then the DB tests cannot prove anything: set up a throwaway Postgres as CLAUDE.md describes (`E2E_DATABASE_URL`-style, see `src/test-support/gate.ts` for the variable it reads) before trusting a green run, and write the exact skip/pass counts in the PR body.

- [ ] **Step 3: Implement**

(a) `lib/db/src/schema/evaluations.ts:208` — extend the union:

```ts
    generator: text("generator").$type<"mock" | "llm" | "worksheet" | "quiz">().notNull().default("mock"),
```

(b) `routes/evaluations.ts` imports (next to lines 93–94):

```ts
import { convertWorksheet, type ConvertResult } from "../modules/assessment/fromWorksheet.ts";
import { convertQuiz } from "../modules/assessment/fromQuiz.ts";
import { parseWorksheetRequest } from "../modules/assessment/worksheetRequest.ts";
import { parseQuizRequest } from "../modules/assessment/quizRequest.ts";
```

(c) Replace the whole `router.post("/evaluations/from-worksheet", …)` handler (the doc comment above it stays) with the shared helper plus two thin routes. The helper body is the existing handler's body from `const objective = getObjectiveById(objectiveId)` through the `res.status(201).json(...)`, with `worksheet`-specific names parametrised:

```ts
/** What a paper sent to a class needs beyond its converted questions. */
interface PaperToSend {
  objectiveId: string;
  classGroupId: string;
  title: string;
  language: "ar" | "en";
  /** Which generator the evaluation row records, and the params that make it reproducible. */
  generator: "worksheet" | "quiz";
  generationParams: Record<string, unknown>;
  /** The converter, run once the book's grade is known (Grade 1 keeps to its own types). */
  convert: (opts: { firstGrade: boolean }) => ConvertResult;
}

/**
 * Shared by `from-worksheet` and `from-quiz`: check the objective and the class,
 * convert, validate every question against the type registry, and store a draft
 * evaluation and its questions in one transaction. Writes the response itself.
 */
async function sendPaperToClass(req: AuthenticatedRequest, res: Response, p: PaperToSend): Promise<void> {
  const objective = getObjectiveById(p.objectiveId);
  const book = objective ? getBookById(objective.bookId) : undefined;
  if (!objective || !book || !getEvaluableBookIds().includes(book.id)) {
    res.status(400).json({ error: "Unknown objective" });
    return;
  }
  if (!(await findLiveClass(p.classGroupId, req.user!.id))) {
    res.status(404).json({ error: "Class not found" });
    return;
  }

  // A Grade 1 paper holds only the types a six-year-old can answer (`fromWorksheet.ts`).
  const converted = p.convert({ firstGrade: book.gradeId === "grade-1" });
  if (!converted.ok) {
    res.status(400).json({ error: "Some questions have no answer in the key", missingKey: converted.missingKey });
    return;
  }
  // The converter's tests prove this; the route still does not store what
  // the registry would refuse to put in front of a student.
  const problems = converted.questions.flatMap((q, i) =>
    QUESTION_TYPES[q.type].validate({ ...q, rubric: null }).map(pr => `Q${i + 1}: ${pr}`),
  );
  if (problems.length > 0) {
    res.status(400).json({ error: problems.join("; ") });
    return;
  }

  const [defaultScale] = await db
    .select({ id: levelScales.id })
    .from(levelScales)
    .where(and(eq(levelScales.scope, "system"), eq(levelScales.isDefault, true)))
    .limit(1);
  if (!defaultScale) {
    res.status(409).json({
      error:
        "No level scale is configured. Seed the assessment configuration before creating evaluations.",
      code: "no_level_scale",
    });
    return;
  }

  const competencyKey = competencyForBlooms(objective.effectiveBloomsLevel);
  const total = converted.questions.reduce((sum, q) => sum + q.marks, 0);

  const evaluation = await db.transaction(async tx => {
    const [row] = await tx
      .insert(evaluations)
      .values({
        teacherId: req.user!.id,
        title: p.title,
        titleAr: p.title,
        gradeId: book.gradeId,
        subjectId: book.subjectId,
        bookId: book.id,
        unitId: objective.unitId,
        lessonId: objective.lessonId,
        objectiveIds: [p.objectiveId],
        difficulty: "standard",
        targetQuestionCount: converted.questions.length,
        // The converter already keeps a Grade 1 paper to its types; this is the backstop.
        assessmentTypes: evaluationTypesForGrade(book.gradeId, [...new Set(converted.questions.map(q => q.type))]),
        language: book.subjectId === "english" ? "en" : p.language,
        levelScaleId: defaultScale.id,
        classGroupId: p.classGroupId,
        generator: p.generator,
        generationParams: p.generationParams,
        totalMarks: total.toFixed(2),
        // A paper sent to the class is practice: students see where they
        // went wrong the moment they hand it in (the teacher can turn it off).
        instantFeedback: true,
      })
      .returning();
    await tx.insert(evaluationQuestions).values(
      converted.questions.map((q, i) => ({
        evaluationId: row!.id,
        orderIndex: i,
        type: q.type,
        body: q.body,
        expectedAnswer: q.expectedAnswer,
        rubric: null,
        objectiveId: p.objectiveId,
        competencyKey,
        marks: q.marks.toFixed(2),
        difficulty: "standard" as const,
        gradingMode: QUESTION_TYPES[q.type].defaultGradingMode,
        source: "teacher" as const,
      })),
    );
    return row!;
  });

  res.status(201).json({
    evaluation,
    autoMarked: converted.autoMarked,
    teacherMarked: converted.teacherMarked,
  });
}

router.post("/evaluations/from-worksheet", async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseWorksheetRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { worksheet, objectiveId, classGroupId, title, language } = parsed.value;
    await sendPaperToClass(req, res, {
      objectiveId,
      classGroupId,
      title,
      language,
      generator: "worksheet",
      generationParams: { fromWorksheet: true },
      convert: opts => convertWorksheet(worksheet, language, opts),
    });
  } catch (err) {
    logger.error({ err }, "evaluation from worksheet failed");
    res.status(500).json({ error: "Failed to send the worksheet" });
  }
});

/**
 * A generated quiz sent to one of the teacher's classes as a draft evaluation —
 * the quiz twin of `from-worksheet`. The quiz is adapted to the worksheet shape
 * (`fromQuiz.ts`) and the same converter decides what is marked automatically.
 * Nothing the phone sends can mark a question verified.
 */
router.post("/evaluations/from-quiz", async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseQuizRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { quiz, objectiveId, classGroupId, title, language } = parsed.value;
    await sendPaperToClass(req, res, {
      objectiveId,
      classGroupId,
      title,
      language,
      generator: "quiz",
      generationParams: { fromQuiz: true },
      convert: opts => convertQuiz(quiz, language, opts),
    });
  } catch (err) {
    logger.error({ err }, "evaluation from quiz failed");
    res.status(500).json({ error: "Failed to send the quiz" });
  }
});
```

Before pasting, read the current handler (`sed -n 479,578p src/routes/evaluations.ts` via the Read tool) and diff it against the helper: nothing but the parametrisation may differ. If the live handler has gained a line since this plan was written, carry it into the helper.

- [ ] **Step 4: Run to verify**

Run: `pnpm --filter @workspace/db run generate` — expected: no migration is produced (a type-only change). Then `cd artifacts/api-server && pnpm build && pnpm test`. Expected: the new route's DB tests PASS **against a real database**, `evaluationFromWorksheetGrade1.db.test.ts` still PASSES (the refactor), and the full suite is green. A run where the DB suites show as skipped does not verify this task.

- [ ] **Step 5: Commit**

```bash
git add lib/db/src/schema/evaluations.ts artifacts/api-server/src/routes/evaluations.ts artifacts/api-server/src/routes/__tests__/evaluationFromQuiz.db.test.ts
git diff --cached --stat
git commit -m "POST /evaluations/from-quiz, sharing the from-worksheet route body

The route's checks and transaction move into sendPaperToClass; both routes are
thin callers. A quiz is stored as a draft exam with generator \"quiz\"."
```

---

### Task 5: the app's payload and service call

**Files:**
- Create: `artifacts/mobile/services/quizAssignment.ts`
- Modify: `artifacts/mobile/services/evaluations.ts` (~lines 244–270)
- Test: `artifacts/mobile/services/__tests__/quizAssignment.test.ts`

**Interfaces:**
- Consumes: `QuizOutput`, `QuizQuestion` from `services/ai/AIService.ts`; `EvaluationError`, `readJson`, `apiFetch` already in `evaluations.ts`.
- Produces:
  - `export interface QuizSendBody { title: string; questions: { type: QuizQuestion['type']; text: string; options?: string[]; correctAnswer: string; points: number; explanation?: string }[] }`
  - `export function quizSendPayload(quiz: QuizOutput): QuizSendBody`
  - `createEvaluationFromQuiz(input: { quiz: QuizSendBody; objectiveId: string; classGroupId: string; language: 'ar' | 'en' }): Promise<{ evaluation: Evaluation; autoMarked: number; teacherMarked: number }>`, throwing `EvaluationError` with code `'missing_key'` and `details` exactly like `createEvaluationFromWorksheet`.

- [ ] **Step 1: Write the failing test** — create `services/__tests__/quizAssignment.test.ts`:

```ts
/**
 * Sending a quiz to a class: what leaves the phone. The server rebuilds every
 * field and decides what is marked, so this pins only that the body carries what
 * the server reads and nothing it must not trust or need: no verified badge, no
 * pooling ids, no provenance, no lesson codes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { quizSendPayload } from '../quizAssignment.ts';
import type { QuizOutput } from '../ai/AIService.ts';

const quiz = (): QuizOutput => ({
  title: 'اختبار الجذور',
  duration: 10,
  totalPoints: 4,
  variantId: 'v-1',
  sources: [],
  questions: [
    { id: 'q1', type: 'multiple_choice', text: 'ما ناتج 2 + 3؟', options: ['4', '5', '6', '7'], correctAnswer: '5', points: 1, explanation: '2 + 3 = 5', fromBank: true, lessonId: 'kbl-x', lesson: 'L1' },
    { id: 'q2', type: 'short_answer', text: 'اشرح', correctAnswer: 'شرح', points: 3, explanation: '' },
  ],
});

describe('quizSendPayload', () => {
  it('carries the title and each question as the server reads it', () => {
    const body = quizSendPayload(quiz());
    assert.equal(body.title, 'اختبار الجذور');
    assert.deepEqual(body.questions[0], {
      type: 'multiple_choice', text: 'ما ناتج 2 + 3؟', options: ['4', '5', '6', '7'], correctAnswer: '5', points: 1, explanation: '2 + 3 = 5',
    });
  });

  it('leaves out ids, bank flags, lesson codes and the pooling and provenance fields', () => {
    const json = JSON.stringify(quizSendPayload(quiz()));
    assert.doesNotMatch(json, /q1|fromBank|kbl-x|"lesson"|variantId|sources|duration|totalPoints|verified/);
  });

  it('omits an empty explanation and an absent options list', () => {
    const q = quizSendPayload(quiz()).questions[1]!;
    assert.equal('explanation' in q, false);
    assert.equal('options' in q, false);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/quizAssignment.test.ts`
Expected: FAIL — `Cannot find module '../quizAssignment.ts'`.

- [ ] **Step 3: Implement** — create `services/quizAssignment.ts`:

```ts
/**
 * Sending a quiz to a class as a digital exam: what leaves the phone.
 *
 * The server rebuilds every field (`parseQuizRequest`) and decides what is marked
 * automatically (`fromQuiz.ts`), so nothing smart is done here. The class and
 * objective pickers are the worksheet's — `classesForSend` and
 * `lessonObjectivesForSend` in `worksheetAssignment.ts` — and are not copied.
 * Left behind on purpose: the question ids, the «from the bank» flag, lesson
 * codes, the pooling id and the provenance. No verified badge travels: an
 * exam's keys are checked by the exam, never by what the quiz screen showed.
 *
 * Pure: loaded by `node --test`.
 */
import type { QuizOutput, QuizQuestion } from './ai/AIService.ts';

export interface QuizSendBody {
  title: string;
  questions: {
    type: QuizQuestion['type'];
    text: string;
    options?: string[];
    correctAnswer: string;
    points: number;
    explanation?: string;
  }[];
}

export function quizSendPayload(quiz: QuizOutput): QuizSendBody {
  return {
    title: quiz.title,
    questions: quiz.questions.map(q => ({
      type: q.type,
      text: q.text,
      ...(q.options?.length ? { options: q.options } : {}),
      correctAnswer: q.correctAnswer,
      points: q.points,
      ...(q.explanation?.trim() ? { explanation: q.explanation } : {}),
    })),
  };
}
```

In `services/evaluations.ts`, replace `createEvaluationFromWorksheet` with a shared private helper plus two exports:

```ts
/**
 * `POST` a paper to one of the teacher's classes as a draft evaluation. The
 * server decides what is marked automatically and reports the split; a question
 * with no answer in the key stops the send, and its paper numbers come back as
 * `code: 'missing_key'` with the numbers in `details`.
 */
async function sendPaperToClass(
  path: '/evaluations/from-worksheet' | '/evaluations/from-quiz',
  input: object,
  what: 'worksheet' | 'quiz',
): Promise<{ evaluation: Evaluation; autoMarked: number; teacherMarked: number }> {
  const res = await apiFetch(path, { method: 'POST', body: JSON.stringify(input) });
  if (res.status === 400) {
    let body: { error?: string; missingKey?: unknown } = {};
    try { body = await res.json(); } catch { /* not JSON — fall through to the status */ }
    if (Array.isArray(body.missingKey)) {
      throw new EvaluationError(body.error ?? 'Missing answers', 400, 'missing_key', body.missingKey.map(String));
    }
    throw new EvaluationError(body.error ?? `Sending the ${what} failed (400)`, 400, '');
  }
  return readJson(res, `Sending the ${what}`);
}

export async function createEvaluationFromWorksheet(input: {
  worksheet: import('./worksheetAssignment.ts').WorksheetSendBody;
  objectiveId: string;
  classGroupId: string;
  language: 'ar' | 'en';
}): Promise<{ evaluation: Evaluation; autoMarked: number; teacherMarked: number }> {
  return sendPaperToClass('/evaluations/from-worksheet', input, 'worksheet');
}

/** The quiz twin of `createEvaluationFromWorksheet` (`POST /evaluations/from-quiz`). */
export async function createEvaluationFromQuiz(input: {
  quiz: import('./quizAssignment.ts').QuizSendBody;
  objectiveId: string;
  classGroupId: string;
  language: 'ar' | 'en';
}): Promise<{ evaluation: Evaluation; autoMarked: number; teacherMarked: number }> {
  return sendPaperToClass('/evaluations/from-quiz', input, 'quiz');
}
```

(Keep the existing doc comment above `createEvaluationFromWorksheet` short: «See `sendPaperToClass`.»)

- [ ] **Step 4: Run to verify it passes**

Run: the Step 2 command, then `pnpm run typecheck` from the repo root. Expected: PASS and a clean typecheck.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/quizAssignment.ts artifacts/mobile/services/evaluations.ts artifacts/mobile/services/__tests__/quizAssignment.test.ts
git diff --cached --stat
git commit -m "App: the quiz payload and createEvaluationFromQuiz"
```

---

### Task 6: strings and the generic send sheet

**Files:**
- Modify: `artifacts/mobile/services/i18n.ts` (Arabic block ~line 1068, English block ~line 5142)
- Create: `artifacts/mobile/components/ui/SendToClassSheet.tsx` (by `git mv` from `SendWorksheetSheet.tsx`)
- Modify (re-create as wrapper): `artifacts/mobile/components/ui/SendWorksheetSheet.tsx`
- Create: `artifacts/mobile/components/ui/SendQuizSheet.tsx`

**Interfaces:**
- Consumes: `createEvaluationFromQuiz` (Task 5), `worksheetSendPayload`, `quizSendPayload`, `classesForSend`, `lessonObjectivesForSend`.
- Produces: `SendToClassSheet` props:

```ts
type SendResult = { evaluation: { id: string }; autoMarked: number; teacherMarked: number };
type Props = {
  visible: boolean;
  lessonId?: string;
  title: string;            // sheet heading
  noLessonText: string;     // shown when there is no lesson or objective
  failedText: string;       // shown on a send failure other than a missing key / no scale
  note?: string;            // optional line under the pickers (the worksheet's worked-example note)
  accent: string;
  colors: { card: string; border: string; controlBorder: string; muted: string; foreground: string; mutedForeground: string; destructive?: string };
  send: (target: { objectiveId: string; classGroupId: string }) => Promise<SendResult>;
  onClose: () => void;
  onSent: (evaluationId: string, autoMarked: number, teacherMarked: number) => void;
};
```

  `SendWorksheetSheet` keeps its **exact existing public props** (`worksheet`, `lessonId`, `language`, `accent`, `colors`, `onClose`, `onSent`). `SendQuizSheet` has the same with `quiz: QuizOutput` in place of `worksheet`.

No component tests are possible here (no React Native transform in the mobile runner); `pnpm run typecheck` and the Task 9 browser check cover it.

- [ ] **Step 1: Add the strings** — Arabic block, after `sendToClassLoadFailed`:

```ts
    sendQuizToClass: 'أرسل للصف كاختبار رقمي',
    sendQuizTitle: 'أرسل الاختبار إلى صف',
    sendQuizNoLesson: 'لا يُرسَل إلى صف إلا اختبار عن درس واحد من المنهاج. اختر درسًا واحدًا وأعد توليد الاختبار.',
    sendQuizFailed: 'تعذّر إرسال الاختبار. حاول مرة أخرى.',
```

English block, after its `sendToClassLoadFailed`:

```ts
    sendQuizToClass: 'Send to a class as a digital quiz',
    sendQuizTitle: 'Send this quiz to a class',
    sendQuizNoLesson: 'Only a quiz on a single curriculum lesson can be sent to a class. Pick one lesson and generate the quiz again.',
    sendQuizFailed: 'Could not send the quiz. Try again.',
```

Run `node --test` for i18n: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/i18n.test.ts services/__tests__/i18nTerminology.test.ts`. Expected: PASS (both languages carry the same keys).

- [ ] **Step 2: Move the sheet and generalise it**

```bash
git mv artifacts/mobile/components/ui/SendWorksheetSheet.tsx artifacts/mobile/components/ui/SendToClassSheet.tsx
```

Then edit `SendToClassSheet.tsx` with the Edit tool (no `sed`):

1. Replace the file header comment's first line with: ` * Send a generated paper (a worksheet or a quiz) to one of the teacher's classes as a digital assignment.` (keep the rest of the comment).
2. Replace the imports and Props with the interface above. Remove the `WorksheetOutput`, `createEvaluationFromWorksheet` and `worksheetSendPayload` imports; keep `EvaluationError` and the others:

```ts
import { EvaluationError } from '@/services/evaluations';
import { listClasses, type ClassGroup } from '@/services/roster';
import { classesForSend, lessonObjectivesForSend } from '@/services/worksheetAssignment';
```

3. Rename the component to `SendToClassSheet` and its destructured props to `{ visible, lessonId, title, noLessonText, failedText, note, accent, colors, send: sendPaper, onClose, onSent }`.
4. In the old `send` function, replace the `createEvaluationFromWorksheet({...})` call with:

```ts
      const out = await sendPaper({ objectiveId, classGroupId: classId });
      onSent(out.evaluation.id, out.autoMarked, out.teacherMarked);
```

   and the fallback `else setError(t('sendToClassFailed'));` with `else setError(failedText);`.
5. Replace `{t('sendToClassTitle')}` with `{title}`, `{t('sendToClassNoLesson')}` with `{noLessonText}`, and the worked-example block

```tsx
                {worksheet.workedExample ? (
                  <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('sendToClassWorkedExampleNote')}</Text>
                ) : null}
```

   with

```tsx
                {note ? (
                  <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{note}</Text>
                ) : null}
```

6. Leave the `useEffect` that loads classes, the pickers and the styles exactly as they are.

- [ ] **Step 3: Re-create `SendWorksheetSheet.tsx` as a wrapper** (same public props as before):

```tsx
/**
 * The worksheet's send sheet: `SendToClassSheet` with the worksheet's wording and
 * its send call. The public props are what they were before the sheet was shared
 * with the quiz, so `worksheet.tsx` and `workspace/view.tsx` are unchanged.
 */
import React from 'react';

import { useLanguage } from '@/context/LanguageContext';
import type { WorksheetOutput } from '@/services/ai/AIService';
import { createEvaluationFromWorksheet } from '@/services/evaluations';
import { worksheetSendPayload } from '@/services/worksheetAssignment';
import { SendToClassSheet } from './SendToClassSheet';

type SheetProps = React.ComponentProps<typeof SendToClassSheet>;

type Props = {
  visible: boolean;
  worksheet: WorksheetOutput;
  /** The KB lesson the sheet was made for; without one there is nothing to file it under. */
  lessonId?: string;
  language: 'ar' | 'en';
  accent: string;
  colors: SheetProps['colors'];
  onClose: () => void;
  onSent: SheetProps['onSent'];
};

export function SendWorksheetSheet({ visible, worksheet, lessonId, language, accent, colors, onClose, onSent }: Props) {
  const { t } = useLanguage();
  return (
    <SendToClassSheet
      visible={visible}
      lessonId={lessonId}
      title={t('sendToClassTitle')}
      noLessonText={t('sendToClassNoLesson')}
      failedText={t('sendToClassFailed')}
      note={worksheet.workedExample ? t('sendToClassWorkedExampleNote') : undefined}
      accent={accent}
      colors={colors}
      send={target => createEvaluationFromWorksheet({ worksheet: worksheetSendPayload(worksheet), objectiveId: target.objectiveId, classGroupId: target.classGroupId, language })}
      onClose={onClose}
      onSent={onSent}
    />
  );
}
```

- [ ] **Step 4: Create `SendQuizSheet.tsx`**

```tsx
/**
 * The quiz's send sheet: `SendToClassSheet` with the quiz's wording and its send
 * call. A quiz on several lessons has no single objective to file it under, so
 * the caller passes no `lessonId` for one and the sheet says why.
 */
import React from 'react';

import { useLanguage } from '@/context/LanguageContext';
import type { QuizOutput } from '@/services/ai/AIService';
import { createEvaluationFromQuiz } from '@/services/evaluations';
import { quizSendPayload } from '@/services/quizAssignment';
import { SendToClassSheet } from './SendToClassSheet';

type SheetProps = React.ComponentProps<typeof SendToClassSheet>;

type Props = {
  visible: boolean;
  quiz: QuizOutput;
  /** The one KB lesson the quiz was made for; undefined for a wide-scope quiz. */
  lessonId?: string;
  language: 'ar' | 'en';
  accent: string;
  colors: SheetProps['colors'];
  onClose: () => void;
  onSent: SheetProps['onSent'];
};

export function SendQuizSheet({ visible, quiz, lessonId, language, accent, colors, onClose, onSent }: Props) {
  const { t } = useLanguage();
  return (
    <SendToClassSheet
      visible={visible}
      lessonId={lessonId}
      title={t('sendQuizTitle')}
      noLessonText={t('sendQuizNoLesson')}
      failedText={t('sendQuizFailed')}
      accent={accent}
      colors={colors}
      send={target => createEvaluationFromQuiz({ quiz: quizSendPayload(quiz), objectiveId: target.objectiveId, classGroupId: target.classGroupId, language })}
      onClose={onClose}
      onSent={onSent}
    />
  );
}
```

- [ ] **Step 5: Verify and commit**

Run: `pnpm run typecheck` from the repo root. Expected: clean — in particular `worksheet.tsx` and `workspace/view.tsx` still compile with no edits, which proves the wrapper kept the public props.

```bash
git add artifacts/mobile/services/i18n.ts artifacts/mobile/components/ui/SendToClassSheet.tsx artifacts/mobile/components/ui/SendWorksheetSheet.tsx artifacts/mobile/components/ui/SendQuizSheet.tsx
git diff --cached --stat
git commit -m "Send sheet: one generic component, a worksheet wrapper and a quiz wrapper"
```

(`git diff --cached --stat` should show `SendToClassSheet.tsx` as a rename of the old file with a small change, not a delete + large add.)

---

### Task 7: wire the button into the quiz screen and the saved-material viewer

**Files:**
- Modify: `artifacts/mobile/app/ai-tools/quiz.tsx` (imports; state ~line 264; the results actions block ~line 844–880; sheet at the end of the returned tree before `<Toast`)
- Modify: `artifacts/mobile/app/workspace/view.tsx` (the `kind === 'worksheet'` button ~line 411, the sheet ~line 557)

**Interfaces:**
- Consumes: `SendQuizSheet`, `t('sendQuizToClass')`, `t('sendToClassShort')`, `t('sendToClassSent', auto, teacher)`, `showToast`.

- [ ] **Step 1: `quiz.tsx`** — add the import next to the other `@/components/ui` imports:

```ts
import { SendQuizSheet } from '@/components/ui/SendQuizSheet';
```

add state beside `exportCopy` (~line 276):

```ts
  const [showSend, setShowSend] = useState(false);
```

add the button directly after the «presentOnScreen» `<Pressable>` (the one ending `{t('presentOnScreen')}</Text></Pressable>`, ~line 880), copying the worksheet screen's styling (`styles.toggleBtn` does not exist on the quiz screen — use the same style the quiz uses for its other secondary buttons; read the file near the `GeneratorSaveBar` and `styles.presentBtn` and reuse `styles.presentBtn` with `backgroundColor: 'transparent'` and an `accentInk` border if there is no outline style):

```tsx
          {/* A digital copy for the class — the server builds a draft exam the
              teacher reviews and publishes on the ordinary exam screen. A quiz
              on several lessons has no one objective to file under; the sheet
              says so rather than hiding the button. */}
          <Pressable
            onPress={() => setShowSend(true)}
            style={({ pressed }) => [
              styles.presentBtn,
              {
                backgroundColor: 'transparent',
                borderWidth: 1,
                borderColor: accentInk,
                borderRadius: colors.radius,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                opacity: pressed ? 0.88 : 1,
              },
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="phone-portrait-outline" size={18} color={accentInk} />
            <Text style={{ color: accentInk, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>{t('sendQuizToClass')}</Text>
          </Pressable>
```

and the sheet, just before `<Toast …/>`:

```tsx
    {result ? (
      <SendQuizSheet
        visible={showSend}
        quiz={result}
        // A wide-scope quiz spans several lessons: no single lesson, so the sheet explains.
        lessonId={wideFrozen ? undefined : scope.lesson?.id}
        language={outLang === 'en' ? 'en' : 'ar'}
        accent={accentInk}
        colors={colors}
        onClose={() => setShowSend(false)}
        onSent={(id, auto, teacher) => {
          setShowSend(false);
          showToast(t('sendToClassSent', auto, teacher));
          router.push({ pathname: '/evaluations/[id]', params: { id } } as any);
        }}
      />
    ) : null}
```

Confirm the names this relies on exist in `quiz.tsx` before editing: `accentInk`, `outLang`, `showToast`, `router`, `colors`, `isRTL`, `wideFrozen`, `scope.lesson`. Run `grep -n -E "accentInk|const outLang|showToast|const router" app/ai-tools/quiz.tsx | head`; if the quiz screen names one differently (it uses `ACCENT` and `outRTL` in places), use the screen's own name — the worksheet screen's usage is the template, not a literal.

- [ ] **Step 2: `view.tsx`** — import `SendQuizSheet` beside `SendWorksheetSheet`; widen the button condition at ~line 411:

```tsx
        {(kind === 'worksheet' || kind === 'quiz') && content && !guest && (
```

with its `accessibilityLabel` as `kind === 'quiz' ? t('sendQuizToClass') : t('sendToClass')`; and add, after the worksheet sheet block (~line 571):

```tsx
    {kind === 'quiz' && content ? (
      <SendQuizSheet
        visible={showSend}
        quiz={content as QuizOutput}
        lessonId={sendLessonId}
        language={docLang === 'en' ? 'en' : 'ar'}
        accent={accent}
        colors={colors}
        onClose={() => setShowSend(false)}
        onSent={(id, auto, teacher) => {
          setShowSend(false);
          showToast(t('sendToClassSent', auto, teacher));
          router.push({ pathname: '/evaluations/[id]', params: { id } } as any);
        }}
      />
    ) : null}
```

(`sendLessonId` is already `undefined` for wide material.) `QuizOutput` is already imported in `view.tsx` (the viewer casts to it).

- [ ] **Step 3: Verify and commit**

Run: `pnpm run typecheck` (root), then `cd artifacts/mobile && pnpm test` (suite prints nothing until it finishes — that is not a hang). Expected: clean typecheck and a green suite.

```bash
git add artifacts/mobile/app/ai-tools/quiz.tsx artifacts/mobile/app/workspace/view.tsx
git diff --cached --stat
git commit -m "Quiz: «أرسل للصف كاختبار رقمي» on the generator and the saved viewer"
```

---

### Task 8: «ما الجديد», the spec amendments and the status-log entry

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (top of `WHATS_NEW`)
- Modify: `artifacts/mobile/services/i18n.ts` (Arabic ~line 3512, English ~line 7506)
- Modify: `docs/superpowers/specs/2026-12-08-quiz-to-remedial-loop-design.md`
- Modify: `docs/status-log.md` (top)
- Test (existing): `artifacts/mobile/services/__tests__/whatsNew.test.ts`

- [ ] **Step 1: The entry** — in `WHATS_NEW`, above `answer-diagnosis`:

```ts
  {
    id: 'quiz-to-class',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewQuizToClassTitle',
    bodyKey: 'whatsNewQuizToClassBody',
    route: '/ai-tools/quiz',
  },
```

Strings (Arabic block, after `whatsNewDiagnoseBody`):

```ts
    whatsNewQuizToClassTitle: 'أرسل الاختبار إلى صفك',
    whatsNewQuizToClassBody: 'بعد توليد اختبار عن درس واحد، اضغط «أرسل للصف كاختبار رقمي»: يجيب طلبتك من هواتفهم وتظهر لك النتائج والأخطاء الشائعة.',
```

English block, after its `whatsNewDiagnoseBody`:

```ts
    whatsNewQuizToClassTitle: 'Send a quiz to your class',
    whatsNewQuizToClassBody: 'After generating a quiz on one lesson, tap «Send to a class as a digital quiz»: your students answer on their phones and you see the results and the common mistakes.',
```

- [ ] **Step 2: Run** `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/whatsNew.test.ts services/__tests__/i18n.test.ts`. Expected: PASS (keys exist in both languages, the date is valid, `/ai-tools/quiz` is openable by `teacher`).

- [ ] **Step 3: Amend the spec** — in the spec's «Link 1 → App» bullet list, replace the `services/quizAssignment.ts` bullet with: «`services/quizAssignment.ts` (pure): `quizSendPayload(quiz)` trims the quiz to what the server reads. The adapter (bare-letter key resolution, the inline-blank rule) is on the server in `modules/assessment/fromQuiz.ts`, because nothing the phone sends is trusted. There is no `canSendQuiz`: a wide-scope quiz is excluded the way a worksheet with no lesson is — the caller passes no `lessonId` and the sheet says why.» And in the sheet bullet: «`SendToClassSheet` is the one generic sheet; `SendWorksheetSheet` and `SendQuizSheet` are thin wrappers.»

- [ ] **Step 4: The log entry** — add at the top of `docs/status-log.md` (above the first `##` entry), in the log's established shape: title «A generated quiz can be sent to a class as an exam — 2026-12-08», what changed (the route, the adapter, `teacherMarked`, the shared helper and the generic sheet), **Verified** (list the exact commands and counts from Task 9), **Not verified** (a phone; a real published quiz taken by a student; the Arabic copy read by a native speaker), and **Known limits** (single-lesson quizzes only; fill-ins with an inline blank are teacher-marked; written answers are not in the answer tally).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/i18n.ts docs/superpowers/specs/2026-12-08-quiz-to-remedial-loop-design.md docs/status-log.md
git diff --cached --stat
git commit -m "What's new for quiz-to-class; amend the spec; log entry"
```

---

### Task 9: verify as CI does, check it in a browser, open the PR

**Files:** none changed (fixes found here go into the task they belong to).

- [ ] **Step 1: Run what CI runs** (CLAUDE.md «PRs and shipping»):

```bash
pnpm run typecheck
pnpm --filter @workspace/db run generate   # must print no change
cd artifacts/api-server && pnpm build && pnpm test
cd ../mobile && pnpm test
cd ../../lib/curriculum && pnpm test && pnpm run verify
cd ../../artifacts/math-verifier && python -X utf8 test_equations.py
```

Expected: every command exits 0; no migration produced. Record the pass/fail/skip counts. **A DB suite that prints as skipped is not a pass** — run the api-server tests against a throwaway Postgres (never production; CLAUDE.md warns the db scripts read the repo-root `.env`), or say in the PR body that the route's DB tests were not run and CI's `typecheck + tests` job is the only run of them.

- [ ] **Step 2: Look at it in a browser** — start the stack (`pnpm run dev:api`, `pnpm run dev:mobile:web`, `AI_LIVE_MODE=false`), sign up a throwaway teacher (the API logs the 6-digit code when there is no `RESEND_API_KEY`), make a Grade 10 maths class, generate a one-lesson quiz, tap «أرسل للصف كاختبار رقمي», pick the class and the objective, send, and confirm you land on the draft exam screen with the split toast. Then generate a **wide-scope** quiz and confirm the sheet shows the «اختبار عن درس واحد» note and no pickers. Check RTL and dark mode. Use Playwright for the modal, not the Claude desktop Browser pane (CLAUDE.md: it never fires `animationend`). If this cannot be done in this environment, say so in the PR body; do not claim it.

- [ ] **Step 3: Read what was stored** — publish the draft, open `/take/CODE` as a student, and confirm: the bare-letter-key question's right option is marked right, the inline-blank question shows one blank and is waiting for the teacher, and no explanation text is on the student's screen. (CLAUDE.md: read the questions and check each key yourself before handing back a generated paper.)

- [ ] **Step 4: Push and open the PR as a draft**, mirroring the repo's PR layout; the body names what was and was not verified (Steps 1–3 results verbatim) and says why a «ما الجديد» entry is included. End the PR description with the attribution lines the session provides. Subscribe to the PR's activity.

```bash
git push -u origin claude/ecstatic-hopper-iv2wz4
```

---

## Self-review

**Spec coverage** (Link 1 section of `2026-12-08-quiz-to-remedial-loop-design.md`):
- One converter, two front doors → Tasks 1–2. The type table: true/false, multiple choice, inline-blank fill-in, plain-number fill-in, short answer, no key → Task 2 tests, one per row. `teacherMarked` additive flag → Task 1. Bare-letter key → Task 2 (`resolveLetterKey`).
- Server route, field-by-field rebuild, shared route checks and transaction, `generator: "quiz"`, `generationParams: { fromQuiz: true }`, `instantFeedback`, reply shape → Tasks 3–4. No migration → Task 4 Step 4 and Task 9 Step 1.
- Verification honesty → Task 2 (the adapter never sets it), Task 3 (drops a client claim), Task 4 DB test (no `verified` on stored questions), Task 5 test (no badge in the payload).
- App: payload, sheet, buttons on the quiz screen and the viewer, wide-scope and no-lesson handling → Tasks 5–7. `createEvaluationFromQuiz` → Task 5.
- «ما الجديد» entry, status-log write-up → Task 8. Verification as CI does → Task 9.
- Delivery as a separate PR 1 → the plan's scope. PR 2 is deliberately out; it needs its own plan after PR 1 has run.
- Deviations from the spec are listed at the top and the spec is amended in Task 8.

**Placeholder scan:** none of the forbidden patterns. Two steps tell the engineer to *read the current file before pasting* (Task 4 Step 3's helper against the live handler; Task 7 Step 1's local variable names) — each names the exact thing to compare and the fallback, because those two files are large and may have moved; that is a check, not a deferral.

**Type consistency:** `QuizQuestionInput` / `QuizInput` (Task 2) are the types `parseQuizRequest` builds (Task 3) and `convertQuiz` takes (Task 4). `WorksheetInput…teacherMarked?: true` (Task 1) is what `quizToWorksheet` sets (Task 2). `QuizSendBody` (Task 5) matches the fields `parseQuizRequest` reads: `title`, and per question `type`, `text`, `options`, `correctAnswer`, `points`, `explanation`; the request wraps it as `{ quiz, objectiveId, classGroupId, language }`, and `createEvaluationFromQuiz`'s `input.quiz` is that `quiz`. `SendToClassSheet`'s `send(target: { objectiveId; classGroupId })` is what both wrappers supply. `sendPaperToClass` exists twice with different signatures — one on the server (route helper), one in the app (`evaluations.ts`, module-private); they never meet, but a reviewer should know the names are deliberately parallel.
