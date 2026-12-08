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
