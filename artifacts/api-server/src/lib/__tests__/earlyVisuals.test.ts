import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { gateQuestionVisuals, gateTeachingVisuals, pointsAtFigure } from "../earlyVisuals.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";
import { sanitizeDeckStructure } from "../promptSlidesPrompt.ts";
import { usesEarlyFigures } from "../firstGrade.ts";

const LINE = { kind: "number-line", from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };
const BAD = { ...LINE, to: 400 };

const quiz = (qs: Record<string, unknown>[]) => ({ title: "q", duration: 5, totalPoints: qs.length, questions: qs });
const q = (text: string, visual?: unknown): Record<string, unknown> => ({ type: "short_answer", text, correctAnswer: "8", points: 1, explanation: "e", ...(visual !== undefined ? { visual } : {}) });

describe("pointsAtFigure", () => {
  it("catches a question that leans on a picture it does not carry", () => {
    for (const t of ["انظر إلى الشكل الآتي", "في الرسم الظاهر أمامك", "على خط الأعداد الآتي", "Look at the figure below", "In the diagram shown"]) assert.equal(pointsAtFigure(t), true, t);
  });
  it("leaves a self-contained question alone", () => {
    for (const t of ["ابدأ من 5 على خط الأعداد واقفز 3 قفزات", "Start at 5 and jump 3 times"]) assert.equal(pointsAtFigure(t), false, t);
  });
});

describe("gateQuestionVisuals: quiz", () => {
  it("keeps a good figure, normalised", () => {
    const parsed = quiz([q("ابدأ من 5 واقفز 3", LINE)]);
    gateQuestionVisuals("quiz", parsed, true);
    assert.equal((parsed.questions[0] as { visual: { kind: string } }).visual.kind, "number-line");
  });
  it("drops a bad figure and keeps the question", () => {
    const parsed = quiz([q("ابدأ من 5 واقفز 3", BAD)]);
    const { removed } = gateQuestionVisuals("quiz", parsed, true);
    assert.equal(removed, 0);
    assert.equal("visual" in parsed.questions[0]!, false);
  });
  it("removes a question that points at the figure it lost", () => {
    const parsed = quiz([q("انظر إلى الشكل الآتي", BAD), q("سؤال آخر")]);
    const { removed } = gateQuestionVisuals("quiz", parsed, true);
    assert.equal(removed, 1);
    assert.equal(parsed.questions.length, 1);
  });
  it("strips every visual when the request is not an early-maths one", () => {
    const parsed = quiz([q("ابدأ", LINE)]);
    gateQuestionVisuals("quiz", parsed, false);
    assert.equal("visual" in parsed.questions[0]!, false);
  });
});

describe("gateQuestionVisuals: worksheet keeps the answer key in step", () => {
  it("removing a question removes and renumbers its key row", () => {
    const parsed = {
      sections: [{ title: "s", questions: [{ text: "أ", points: 1 }, { text: "انظر إلى الشكل الآتي", points: 1, visual: BAD }, { text: "ج", points: 1 }] }],
      answerKey: [{ num: 1, answer: "a" }, { num: 2, answer: "b" }, { num: 3, answer: "c" }],
    };
    const { removed } = gateQuestionVisuals("worksheet", parsed, true);
    assert.equal(removed, 1);
    assert.deepEqual(parsed.answerKey, [{ num: 1, answer: "a" }, { num: 2, answer: "c" }]);
    assert.equal(parsed.sections[0]!.questions.length, 2);
  });
});

describe("sanitizeWorksheetExtras", () => {
  it("runs the gate with the flag it is given, and not at all for another kind", () => {
    const parsed = quiz([q("ابدأ", LINE)]);
    const out = sanitizeWorksheetExtras("quiz", parsed, { earlyFigures: true }) as typeof parsed;
    assert.ok("visual" in out.questions[0]!);
    const off = sanitizeWorksheetExtras("quiz", quiz([q("ابدأ", LINE)]), {}) as typeof parsed;
    assert.equal("visual" in off.questions[0]!, false);
  });
});

describe("sanitizeDeckStructure: figures", () => {
  const deck = (slide: Record<string, unknown>) => ({ slides: [{ title: "t", content: "c", type: "content", ...slide }] });
  it("keeps a gated figure when early, and drops it when not", () => {
    const kept = sanitizeDeckStructure(deck({ visual: LINE }), { earlyFigures: true }) as { slides: { visual?: { kind: string; figure?: { kind: string } } }[] };
    // Stored the way the app draws it: wrapped, not bare.
    assert.equal(kept.slides[0]!.visual?.kind, "figure");
    assert.equal(kept.slides[0]!.visual?.figure?.kind, "number-line");
    const dropped = sanitizeDeckStructure(deck({ visual: LINE }), {}) as { slides: { visual?: unknown }[] };
    assert.equal(dropped.slides[0]!.visual, undefined);
  });
  it("a question slide's triangle must hide a corner", () => {
    const tri = { kind: "fact-triangle", top: 9, left: 4, right: 5, op: "add" };
    const asks = sanitizeDeckStructure(deck({ type: "question", visual: tri }), { earlyFigures: true }) as { slides: { visual?: unknown }[] };
    assert.equal(asks.slides[0]!.visual, undefined);
    const teaches = sanitizeDeckStructure(deck({ type: "content", visual: tri }), { earlyFigures: true }) as { slides: { visual?: unknown }[] };
    assert.ok(teaches.slides[0]!.visual);
  });
  it("still keeps a chart exactly as before", () => {
    const chart = { kind: "chart", chartType: "bar", categories: ["أ", "ب"], values: [1, 2] };
    const out = sanitizeDeckStructure(deck({ visual: chart }), {}) as { slides: { visual?: { kind: string } }[] };
    assert.equal(out.slides[0]!.visual?.kind, "chart");
  });
});

describe("usesEarlyFigures", () => {
  it("is Grade 1–3 maths in a kind whose prompt offers figures", () => {
    assert.equal(usesEarlyFigures("worksheet", { gradeId: "grade-1", subjectId: "mathematics" }), true);
    assert.equal(usesEarlyFigures("quiz", { grade: "الصف الثالث", subject: "الرياضيات" }), true);
    assert.equal(usesEarlyFigures("prompt-slides", { lessonId: "kbl-g2-1", subjectId: "mathematics" }), true);
  });
  it("is false for another subject, another grade or another kind", () => {
    assert.equal(usesEarlyFigures("worksheet", { gradeId: "grade-1", subjectId: "arabic" }), false);
    assert.equal(usesEarlyFigures("worksheet", { gradeId: "grade-5", subjectId: "mathematics" }), false);
    assert.equal(usesEarlyFigures("lesson-plan", { gradeId: "grade-1", subjectId: "mathematics" }), false);
    assert.equal(usesEarlyFigures("worksheet", {}), false);
  });
});

describe("sanitizeDeckStructure: more figure rules", () => {
  const deck = (slides: Record<string, unknown>[]) => ({ slides: slides.map(s => ({ title: "t", content: "c", type: "content", ...s })) });
  it("never keeps a figure under a layout, and never keeps visualOnReveal with one", () => {
    const out = sanitizeDeckStructure(deck([{ type: "intro", layout: "statement", visual: LINE }, { visual: LINE, visualOnReveal: true }]), { earlyFigures: true }) as { slides: { visual?: unknown; visualOnReveal?: unknown }[] };
    assert.equal(out.slides[0]!.visual, undefined);
    assert.ok(out.slides[1]!.visual);
    assert.equal(out.slides[1]!.visualOnReveal, undefined);
  });
  it("keeps at most four figures in a deck", () => {
    const out = sanitizeDeckStructure(deck(Array.from({ length: 6 }, () => ({ visual: LINE }))), { earlyFigures: true }) as { slides: { visual?: unknown }[] };
    assert.equal(out.slides.filter(s => s.visual).length, 4);
  });
  it("a figure the gate refuses is removed and the slide stays", () => {
    const out = sanitizeDeckStructure(deck([{ visual: BAD }]), { earlyFigures: true }) as { slides: { visual?: unknown; content: string }[] };
    assert.equal(out.slides[0]!.visual, undefined);
    assert.equal(out.slides[0]!.content, "c");
  });
});

describe("sanitizeWorksheetExtras: does not mutate its input", () => {
  it("leaves the caller's object as it was", () => {
    const parsed = quiz([q("انظر إلى الشكل الآتي", BAD), q("ب")]);
    sanitizeWorksheetExtras("quiz", parsed, { earlyFigures: true });
    assert.equal(parsed.questions.length, 2);
    assert.ok("visual" in parsed.questions[0]!);
  });
});

describe("gateTeachingVisuals", () => {
  const lesson = (v: unknown, w?: unknown) => ({ concepts: [{ title: "c", visual: v }], workedExample: { problem: "p", ...(w !== undefined ? { visual: w } : {}) } });
  it("keeps a gated drawing, wrapped the way the app stores it, when early", () => {
    const out = gateTeachingVisuals(lesson(LINE, LINE), true) as { concepts: { visual: { kind: string } }[]; workedExample: { visual: { kind: string } } };
    assert.equal(out.concepts[0]!.visual.kind, "figure");
    assert.equal(out.workedExample.visual.kind, "figure");
  });
  it("strips a built-in drawing on a request that was not offered them, and one that fails the gate", () => {
    const off = gateTeachingVisuals(lesson(LINE), false) as { concepts: Record<string, unknown>[] };
    assert.equal("visual" in off.concepts[0]!, false);
    const bad = gateTeachingVisuals(lesson({ ...LINE, to: 400 }), true) as { concepts: Record<string, unknown>[] };
    assert.equal("visual" in bad.concepts[0]!, false);
  });
  it("a worked example's fact triangle must hide a corner (it is attempt-then-reveal)", () => {
    const tri = { kind: "fact-triangle", top: 9, left: 4, right: 5, op: "add" };
    const out = gateTeachingVisuals(lesson(undefined, tri), true) as { workedExample: Record<string, unknown> };
    assert.equal("visual" in out.workedExample, false);
  });
  it("leaves a graph alone and does not mutate its input", () => {
    const graph = { kind: "function-graph", functions: [{ expr: "x" }] };
    const input = lesson(graph, LINE);
    const out = gateTeachingVisuals(input, false) as { concepts: { visual: unknown }[] };
    assert.deepEqual(out.concepts[0]!.visual, graph);
    assert.ok((input.workedExample as Record<string, unknown>).visual);
  });
});
