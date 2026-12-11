/**
 * Slice 4c, the live path: the class-interval histogram (G6), the unequal-class histogram (G9, frequency density) and the cumulative
 * frequency curve (G10) are offered per topic behind `QUESTION_FIGURES_LIVE`, with a clause built from `FIGURE_LIMITS` at call time
 * and one worked example per mode that the gate returns unchanged. The neighbouring lessons stay words.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import { chartModesFor, chartClauseFor, figureKindsFor } from "../figurePrompt.ts";
import { MORE_CHART_EXAMPLES, MORE_CHART_MODES, chartMoreFormatAr, chartMoreFormatEn } from "../chartMorePrompt.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";
import { worksheetPromptAr, quizPromptAr } from "../prompts.ts";
import { parseGeneratedQuestions, type LlmGenerationRequest } from "../../modules/assessment/llmGenerator.ts";
import type { CurriculumObjective } from "@workspace/curriculum";

const withFlag = <T>(fn: () => T): T => { const b = process.env["QUESTION_FIGURES_LIVE"]; process.env["QUESTION_FIGURES_LIVE"] = "true"; try { return fn(); } finally { if (b === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = b; } };
const body = (g: number, topic: string) => ({ subject: "الرياضيات", grade: `Grade ${g}`, topic, figures: true });

const SERVED: [number, string[], string[]][] = [
  [6, ["الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ", "الجداول والمخططات التكرارية ذات الفئات", "Frequency Tables and Diagrams with Class Intervals"], ["histogram"]],
  [9, ["المدرجات التكرارية", "Histograms"], ["histogram", "density-histogram"]],
  [10, ["المنحنى التكراري التراكمي", "Cumulative Frequency Curves"], ["ogive"]],
];

describe("slice 4c: which topics get which modes", () => {
  it("the three lessons, vowelled, plain and English, get a chart and exactly their modes", () => withFlag(() => {
    for (const [g, titles, modes] of SERVED) for (const t of titles) {
      assert.deepEqual(figureKindsFor(body(g, t)), ["chart"], t);
      assert.deepEqual(chartModesFor(t), modes, t);
    }
  }));
  it("the neighbours stay words", () => withFlag(() => {
    for (const [g, t] of [[6, "الجَداوِلُ التَّكْرارِيَّةُ"], [9, "الجداول التكرارية ذات الفئات"], [10, "مقاييس التشتت للجداول التكرارية ذات الفئات"], [9, "الكثافة التكرارية"], [10, "أشكال الانتشار"]] as const) {
      assert.ok(!figureKindsFor(body(g, t)).includes("chart"), t);
      assert.deepEqual(chartModesFor(t), [], t);
    }
  }));
  it("flag off: nothing", () => { for (const [g, titles] of SERVED) for (const t of titles) assert.deepEqual(figureKindsFor(body(g, t)), [], t); });
  it("the two new modes are last in the clause order", () => {
    assert.deepEqual(MORE_CHART_MODES.slice(-3), ["box", "density-histogram", "ogive"]);
  });
});

describe("slice 4c: the clauses", () => {
  it("every example passes the gate unchanged", () => {
    for (const m of ["ogive", "density-histogram"] as const) { const f = JSON.parse(MORE_CHART_EXAMPLES[m]); assert.deepEqual(resolveFigure(f), f, m); }
  });
  it("the ogive worked example's cumulative values are not numbers printed on its axis: not a class boundary, not the step (final review M3)", () => {
    const og = JSON.parse(MORE_CHART_EXAMPLES.ogive);
    const edges = Array.from({ length: og.cum.length + 1 }, (_, i) => og.from + i * og.width);
    for (const v of og.cum) assert.ok(!edges.includes(v) && v !== og.step, `ogive example: ${v} is printed on the axis (${edges})`);
    assert.deepEqual(resolveFigure(og), og);
  });
  it("the ogive clause states R-O in both languages: what is judged, and that median / quartiles / percentiles are not", () => {
    const en = chartMoreFormatEn(["ogive"]), ar = chartMoreFormatAr(["ogive"]);
    for (const s of ["the total", "cumulative frequency at a class boundary", "difference between two neighbouring points", "median", "quartile", "percentile", "never states a cumulative frequency"]) assert.ok(en.includes(s), s);
    for (const s of ["المجموع", "التكرار التراكمي عند حد", "الفرق بين نقطتين متجاورتين", "الوسيط", "الربيع", "المئين", "لا يذكر نص السؤال"]) assert.ok(ar.includes(s), s);
  });
  it("the density clause states R-P: frequency = density × width, the densest class as «lo-hi», never a fraction, never a density alone", () => {
    const en = chartMoreFormatEn(["density-histogram"]);
    for (const s of ["density times its width", "greatest density", "never a fraction such as 6.5", `at most ${L.chartDensityWidthRatio} times`, `at most ${L.chartDensityTotalMax}`]) assert.ok(en.includes(s), s);
  });
  it("G9's clause lists both its modes, histogram first; G6's lists only the histogram", () => withFlag(() => {
    const g9 = chartClauseFor("المدرجات التكرارية", "en");
    assert.ok(g9.indexOf('"mode":"histogram"') < g9.indexOf('"mode":"density-histogram"'));
    assert.ok(!chartClauseFor("الجداول والمخططات التكرارية ذات الفئات", "en").includes("density-histogram"));
    assert.ok(!chartClauseFor("الجداول والمخططات التكرارية ذات الفئات", "en").includes("ogive"));
  }));
  it("the real prompt carries the clause once, and removing it gives the flag-off prompt", () => withFlag(() => {
    const ar = { subject: "الرياضيات", grade: "الصف العاشر", topic: "المنحنى التكراري التراكمي", numQuestions: 8 };
    for (const f of [worksheetPromptAr, quizPromptAr]) {
      const p = f({ ...ar, figures: true });
      assert.equal(p.split(chartMoreFormatAr(["ogive"])).length - 1, 1);
      assert.equal(p.replace(`\n${chartMoreFormatAr(["ogive"])}`, ""), f(ar));
    }
  }));
});

describe("slice 4c: sanitize", () => {
  const kept = (visual: unknown, answer: unknown, chartModes: readonly string[]) => {
    const out: any = sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual }] }], answerKey: [{ num: 1, answer }] }, { figures: true, chartModes });
    return out.sections[0].questions[0].visual;
  };
  const OG = () => JSON.parse(MORE_CHART_EXAMPLES.ogive);      // from 15, width 10, step 10, cum 20,30,40,60,80: classes 20,10,10,20,20
  const DH = () => JSON.parse(MORE_CHART_EXAMPLES["density-histogram"]); // freq 20,50,80,20; densest 10–20
  it("keeps a figure whose key it determines (JSON numbers coerce)", () => {
    for (const a of ["80", 60, "30", "10"]) assert.ok(kept(OG(), a, ["ogive"]), String(a)); // the total, a point, a point, a class frequency
    for (const a of ["170", 80, "10–20"]) assert.ok(kept(DH(), a, ["histogram", "density-histogram"]), String(a));
  });
  it("drops the DRAWING (question and key stay) for an interpolated reading, a density alone, the wrong class", () => {
    assert.equal(kept(OG(), "50", ["ogive"]), undefined);   // a median read between points
    assert.equal(kept(DH(), "5", ["histogram", "density-histogram"]), undefined);  // a density, not a frequency
    assert.equal(kept(DH(), "20–40", ["histogram", "density-histogram"]), undefined);
  });
  it("drops a mode the topic does not draw, and a hostile payload", () => {
    assert.equal(kept(OG(), "80", ["histogram"]), undefined);
    assert.equal(kept(JSON.parse('{"kind":"chart","mode":"ogive","step":10,"from":15,"width":10,"cum":[20,30,40,60,80],"__proto__":{}}'), "80", ["ogive"]), undefined);
  });
});

describe("slice 4c: the exam generator", () => {
  const objective = { id: "obj-1", description: "Objective obj-1", descriptionAr: "نتاج obj-1", effectiveBloomsLevel: "Apply", inferredBloomsLevel: null, bloomsSource: "authored", lessonTitle: "Lesson", lessonTitleAr: "الدرس", subjectId: "mathematics" } as unknown as CurriculumObjective;
  const req: LlmGenerationRequest = { objectives: [objective], assessmentTypes: ["multiple_choice"], count: 1, difficulty: "standard", language: "ar" };
  const mcq = (visual: unknown) => ({
    questions: [{
      type: "multiple_choice", objectiveId: "obj-1", competencyKey: "application", marks: 2, skill: "graphs",
      body: { stem: "ما مشتقة الاقتران f(س) = س² − ٤؟", multiSelect: false, options: [{ id: "a", text: "٢س" }, { id: "b", text: "س" }] },
      expectedAnswer: { optionIds: ["a"] }, visual,
    }],
  });
  it("still drops the ogive and the frequency-density histogram with its existing reason; the question stays", () => {
    for (const m of ["ogive", "density-histogram"] as const) {
      const out = parseGeneratedQuestions(mcq(JSON.parse(MORE_CHART_EXAMPLES[m])), req, { model: "test-model" });
      assert.equal(out.questions.length, 1, m);
      assert.equal("visual" in out.questions[0]!.body, false, m);
      assert.deepEqual(out.visualsDropped, [{ index: 0, reason: "only function graphs and vectors are offered on an exam" }], m);
    }
  });
});
