/**
 * Slice 5 of question figures: the coordinate plane for the lessons about lines. A Grade 8 teacher who asks for «حلّ نظام من معادلتين خطّيتين
 * بيانيًّا» got no plane and no lines, so the student had to draw elsewhere (auditor, 2026-12-20). These pin which lessons take the
 * `function-graph` drawing, what the model is told, and that the server refuses a drawing that prints the answer.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveFigure } from "@workspace/figure";
import { figureKindsFor, GRAPH_EXAMPLES, graphFormatAr, graphFormatEn } from "../figurePrompt.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};
const body = (topic: string, extra: Record<string, unknown> = {}) => ({ subject: "الرياضيات", grade: "الثامن", topic, figures: true, ...extra });

describe("the function-graph format the model is told", () => {
  it("every worked example passes the gate unchanged, and one is a system of two lines", () => {
    assert.ok(GRAPH_EXAMPLES.length >= 2);
    for (const ex of GRAPH_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
      assert.equal(raw.kind, "function-graph");
    }
    assert.ok(GRAPH_EXAMPLES.some(ex => JSON.parse(ex).functions.length === 2));
  });

  it("tells the model: Latin x and y, equations written in the stem, and never the intersection", () => {
    const en = graphFormatEn();
    const ar = graphFormatAr();
    assert.match(en, /"function-graph"/);
    assert.match(en, /Latin/);
    assert.match(en, /never mark the point where the lines meet|never mark the intersection/i);
    assert.match(en, /write each equation in the question/i);
    assert.match(ar, /"function-graph"/);
    assert.match(ar, /نقطة التقاطع/);
    assert.match(ar, /x و y/);
  });
});

describe("which lessons take the coordinate plane", () => {
  const takes = [
    "حلّ نظام من معادلتين خطّيّتين بيانيًّا",
    "ميل المستقيم",
    "معادلة المستقيم بصيغة الميل والمقطع",
    "معادلة المستقيم بصيغة الميل ونقطة",
    "المستقيمات المتوازية والمتعامدة",
  ];
  const skips = [
    "حلّ نظام من معادلتين خطّيّتين بالتعويض",
    "حلّ نظام من معادلتين خطّيّتين بالحذف",
    "حل نظام مكوَّن من معادلة خطية ومعادلة تربيعية",
    "تقدير ميل المنحنى",
    "المستقيمات المتوازية والقاطع",
    "إثبات توازي المستقيمات وتعامدها",
    "حل المعادلات",
  ];

  it("takes the graphing, slope and line-equation lessons, vowelled or not", () => {
    withFlag("true", () => {
      for (const topic of takes) assert.ok(figureKindsFor(body(topic)).includes("function-graph"), topic);
      for (const topic of takes) assert.ok(figureKindsFor(body(topic.replace(/[\u064B-\u065F\u0670\u0640]/g, ""))).includes("function-graph"), topic);
    });
  });

  it("takes the English titles too", () => {
    withFlag("true", () => {
      for (const topic of ["Solving a System of Two Linear Equations by Graphing", "Slope of a Line", "Equation of a Line in Slope-Intercept Form", "Parallel and Perpendicular Lines"]) {
        assert.ok(figureKindsFor({ subject: "Mathematics", grade: "Grade 8", topic, figures: true }).includes("function-graph"), topic);
      }
    });
  });

  it("leaves substitution, elimination, the line-and-parabola system and every other lesson alone", () => {
    withFlag("true", () => {
      for (const topic of skips) assert.ok(!figureKindsFor(body(topic)).includes("function-graph"), topic);
    });
  });

  it("needs the flag, a maths subject and figures: true, as every other drawing does", () => {
    withFlag(undefined, () => assert.deepEqual(figureKindsFor(body(takes[0]!)), []));
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body(takes[0]!, { subject: "العلوم" })), []);
      assert.deepEqual(figureKindsFor(body(takes[0]!, { figures: undefined })), []);
    });
  });

  it("puts the clause in the worksheet and quiz prompts for such a lesson only, and nothing when the flag is off", () => {
    withFlag("true", () => {
      const t = takes[0]!;
      assert.ok(worksheetPromptAr(body(t, { questionCount: 5 })).includes('"kind":"function-graph"'));
      assert.ok(worksheetPromptEn(body(t, { questionCount: 5 })).includes('"kind":"function-graph"'));
      assert.ok(quizPromptAr(body(t, { questionCount: 5 })).includes('"kind":"function-graph"'));
      assert.ok(quizPromptEn(body(t, { questionCount: 5 })).includes('"kind":"function-graph"'));
      assert.ok(!worksheetPromptAr(body("حل المعادلات", { questionCount: 5 })).includes('"kind":"function-graph"'));
    });
    withFlag(undefined, () => assert.ok(!worksheetPromptAr(body(takes[0]!, { questionCount: 5 })).includes('"kind":"function-graph"')));
  });
});

describe("a coordinate-plane drawing on a stored question", () => {
  const worksheet = (visual: unknown, answer: string) => ({
    sections: [{ title: "s", questions: [{ text: "حل النظام y = x - 1 ، y = -2x + 5 بيانيًا", points: 2, visual }] }],
    answerKey: [{ num: 1, answer }],
  });
  const lines = (points?: unknown) => ({
    kind: "function-graph",
    functions: [{ expr: "x - 1", label: "f" }, { expr: "-2*x + 5", label: "g" }],
    x: [-2, 6],
    ...(points ? { points } : {}),
  });
  const kept = (visual: unknown, figures = true) =>
    (sanitizeWorksheetExtras("worksheet", worksheet(visual, "(2, 1)"), { figures }) as ReturnType<typeof worksheet>).sections[0]!.questions[0] as Record<string, unknown>;

  it("keeps two lines with no marked point, and keeps a given point that is not where they meet", () => {
    assert.ok("visual" in kept(lines()));
    assert.ok("visual" in kept(lines([{ at: 0, label: "A" }])));
  });

  it("drops the drawing, never the question, when it marks the intersection", () => {
    const q = kept(lines([{ at: 2, label: "P" }]));
    assert.equal("visual" in q, false);
    assert.match(String(q["text"]), /بيانيًا/);
  });

  it("drops the drawing when the request asked for no figures", () => {
    assert.equal("visual" in kept(lines(), false), false);
  });
});
