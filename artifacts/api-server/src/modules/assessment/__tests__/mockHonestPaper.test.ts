/**
 * The offline exam generator labels a question by what it asks, and a
 * chemistry paper keeps to its own lesson.
 *
 * Found in the 2026-11-13 exam review, on 144 offline papers:
 *
 * - A bank or book question took the competency of whatever slot it filled.
 *   «ما حالات المادة الثلاث الشائعة؟» went out as critical thinking for 4
 *   marks, a law-of-sines calculation as knowledge for 1. Competency scores are
 *   marks-weighted, so a student's level was computed from labels nothing had
 *   checked.
 * - The chemistry bank chose its topic from each objective's own wording. 24 of
 *   the 77 chemistry objectives name no topic the bank knows («أوضح المقصود
 *   بالطيف الكهرمغناطيسي»), fell to the catch-all `general_chem` family, and a
 *   paper on Bohr's model got 9 of 14 questions on mixtures, density and states
 *   of matter. A spent family then fell to any unused item in the whole bank.
 *
 * Measured over the lesson as a whole, no chemistry lesson is catch-all; the
 * draw now asks the lesson, and stops at the lesson's own items.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAllObjectives, getLessonById, type CurriculumObjective } from "@workspace/curriculum";
import { CHEM_BANK, detectChemFamily } from "@workspace/math-practice";
import { generateMockEvaluation, type GeneratedQuestion } from "../mockGenerator.ts";
import { MARKS_BY_COMPETENCY } from "../competency.ts";
import { liveSlot } from "../bookQuestions.ts";
import { validateGenerated } from "../validator.ts";

function lessonsOf(subjectId: string, gradeId: string): CurriculumObjective[][] {
  const by = new Map<string, CurriculumObjective[]>();
  for (const o of getAllObjectives()) {
    if (o.subjectId !== subjectId || o.gradeId !== gradeId) continue;
    by.set(o.lessonId, [...(by.get(o.lessonId) ?? []), o]);
  }
  return [...by.values()];
}

const isBank = (q: GeneratedQuestion) => String(q.aiMetadata["note"] ?? "").startsWith("drawn from the curated");
const isBook = (q: GeneratedQuestion) => q.aiMetadata["generator"] === "book";
const stemOf = (q: GeneratedQuestion) => String(q.body["stem"] ?? "");
const keyText = (q: GeneratedQuestion) => {
  const options = q.body["options"] as Array<{ id: string; text: string }>;
  const id = (q.expectedAnswer["optionIds"] as string[])[0];
  return options.find(o => o.id === id)?.text ?? "";
};

function paper(objectives: CurriculumObjective[], seed: number, types: GeneratedQuestion["type"][] = ["multiple_choice", "short_answer"]) {
  return generateMockEvaluation({
    objectives,
    assessmentTypes: types,
    count: 15,
    difficulty: "standard",
    seed,
    subjectId: objectives[0]!.subjectId,
    gradeId: objectives[0]!.gradeId,
  });
}

describe("a chemistry paper's bank questions", () => {
  it("come from the lesson's own family, never the catch-all or another lesson's", () => {
    for (const objectives of [...lessonsOf("chemistry", "grade-10"), ...lessonsOf("chemistry", "grade-9")]) {
      const lesson = getLessonById(objectives[0]!.lessonId);
      const family = detectChemFamily(
        [lesson?.titleAr ?? "", ...(lesson?.keywordsAr ?? []), ...objectives.map(o => o.descriptionAr || o.description)].join(" "),
      );
      const own = CHEM_BANK.filter(i => i.family === family);
      for (const seed of [1, 2, 3]) {
        for (const q of paper(objectives, seed, ["multiple_choice"]).questions.filter(isBank)) {
          const stem = stemOf(q);
          const key = keyText(q);
          const fromOwn = own.some(i =>
            stem.includes(i.eq) || stem === i.promptAr || stem === i.wordAr || key === i.answer);
          assert.ok(fromOwn, `${objectives[0]!.lessonId} (${family}) served «${stem}» → «${key}»`);
        }
      }
    }
  });
});

describe("a bank question's competency", () => {
  it("is what it asks: a calculation is application, anything else knowledge, at that competency's marks", () => {
    const lessons = [
      ...lessonsOf("chemistry", "grade-10"),
      ...lessonsOf("mathematics", "grade-10").slice(0, 20),
    ];
    let seen = 0;
    for (const objectives of lessons) {
      for (const q of paper(objectives, 5).questions.filter(isBank)) {
        seen += 1;
        const text = [stemOf(q), ...(q.body["options"] as Array<{ text: string }>).map(o => o.text)].join(" ");
        const expected = /[0-9\u0660-\u0669]/.test(text) ? "application" : "knowledge";
        assert.equal(q.competencyKey, expected, `«${stemOf(q)}» labelled ${q.competencyKey}`);
        assert.equal(q.marks, MARKS_BY_COMPETENCY[q.competencyKey]);
      }
    }
    assert.ok(seen > 50, `only ${seen} bank questions drawn — the case under test barely arose`);
  });
});

describe("a book question's competency", () => {
  it("is its kind's, as on the live path, whatever slot it filled", () => {
    let seen = 0;
    for (const objectives of lessonsOf("mathematics", "grade-10")) {
      for (const seed of [1, 2]) {
        for (const q of paper(objectives, seed).questions.filter(isBook)) {
          seen += 1;
          const kind = q.type === "multiple_choice" ? "unit-test-mcq" : "exercise";
          assert.equal(q.competencyKey, liveSlot(kind).competency, `book ${String(q.aiMetadata["bookItemId"])}`);
          assert.equal(q.marks, liveSlot(kind).marks);
        }
      }
    }
    assert.ok(seen > 0, "no book questions drawn — the case under test never arose");
  });
});

describe("an honestly labelled paper", () => {
  // Labelling by the item rather than the slot set aside every bank item drawn
  // for a slot of the other demand, and papers fell from 13.9 to 12.2 questions
  // of 15 on average over these lessons (147 papers, measured 2026-12-18). A
  // short paper is topped up from those items, each still labelled for what it
  // asks, before it is served short.
  it("is about as long as before: 13.5 questions of 15 or more on average", () => {
    const types: GeneratedQuestion["type"][] = ["multiple_choice", "true_false", "fill_blank", "matching", "short_answer", "problem_solving"];
    let papers = 0;
    let questions = 0;
    const lessons = [...lessonsOf("mathematics", "grade-10"), ...lessonsOf("chemistry", "grade-10")];
    lessons.forEach((objectives, i) => {
      for (const difficulty of ["basic", "standard", "advanced"] as const) {
        const r = generateMockEvaluation({
          objectives, assessmentTypes: types, count: 15, difficulty, seed: 1000 + i,
          subjectId: objectives[0]!.subjectId, gradeId: "grade-10",
        });
        const v = validateGenerated(r.questions, { allowedObjectiveIds: objectives.map(o => o.id), allowedTypes: types });
        papers += 1;
        questions += v.accepted.length;
      }
    });
    assert.ok(questions / papers >= 13.5, `${(questions / papers).toFixed(1)} questions a paper on average`);
  });
});
