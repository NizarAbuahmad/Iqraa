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
