/**
 * The built-in early drawings on a slide: which requests are offered them, what the prompts say, how the pool key
 * reads it, and what the server keeps of what a model wrote (a lesson explanation, and a teacher's own deck).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveFigure, slideFigure } from "@workspace/figure";
import { slideFigureBlockAr, slideFigureBlockEn, slideFigureKindsFor, HUNDRED_EXAMPLES, LINE_EXAMPLES, TRIANGLE_EXAMPLES, COUNTERS_EXAMPLES } from "../figurePrompt.ts";
import { gateTeachingVisuals, isSlideVisual, keepSlideFigure } from "../slideFigures.ts";
import { lessonTeachingPromptAr, lessonTeachingPromptEn } from "../lessonTeachingPrompt.ts";
import { promptSlidesPromptAr, promptSlidesPromptEn, sanitizeDeckStructure } from "../promptSlidesPrompt.ts";
import { generationKeys } from "../generationKey.ts";

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

const MATHS = "الرياضيات";
const lesson = (grade: string, topic: string, extra: Record<string, unknown> = {}) => ({ subject: MATHS, grade, topic, additionalContext: "من الكتاب.", ...extra });
const free = (grade: string) => ({ subject: MATHS, grade, prompt: "درس عن الجمع", additionalContext: "درس عن الجمع", language: "arabic" });

const LINE = JSON.parse(LINE_EXAMPLES[0]!);
const LINE_DONE = { kind: "number-line", from: 0, to: 20, step: 1, labels: "ends", points: [{ at: 6, show: "given" }, { at: 11, show: "given" }], jumps: [{ from: 6, to: 7 }, { from: 7, to: 8 }] };
const CHART = JSON.parse(HUNDRED_EXAMPLES[0]!);
const SHADED = JSON.parse(HUNDRED_EXAMPLES[1]!).hidden.length === 1 ? { ...JSON.parse(HUNDRED_EXAMPLES[1]!), hidden: [] } : null;
const TRI = JSON.parse(TRIANGLE_EXAMPLES[0]!);
const COUNTERS = JSON.parse(COUNTERS_EXAMPLES[0]!);

describe("slideFigureKindsFor", () => {
  it("flag off: nothing, for either source", () => {
    for (const v of [undefined, "false", "1", "TRUE", ""]) {
      withFlag(v, () => {
        assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف الأول", "لوحة الأعداد")), [], String(v));
        assert.deepEqual(slideFigureKindsFor("prompt-slides", free("الصف الأول")), [], String(v));
      });
    }
  });
  it("a lesson explanation takes what its lesson title takes, in a fixed order, and never reads `figures`", () => {
    withFlag("true", () => {
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف الأول", "لوحة الأعداد")), ["hundred-chart"]);
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف الأول", "الجمع باستعمال خط الأعداد")), ["number-line"]);
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف الأول", "الحقائق المترابطة")), ["fact-triangle"]);
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف الثالث", "الحقائق المترابطة")), ["fact-triangle"]);
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف الثاني", "الآحاد والعشرات")), ["counters"]);
    });
  });
  it("a lesson explanation of another grade, another subject or a topic with no early drawing: nothing", () => {
    withFlag("true", () => {
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف الثالث", "لوحة الأعداد")), []);
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف العاشر", "الاقترانات")), []);
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", { ...lesson("الصف الأول", "لوحة الأعداد"), subject: "الكيمياء" }), []);
      // An angles lesson has a question drawing, but a slide does not draw it.
      assert.deepEqual(slideFigureKindsFor("lesson-teaching", lesson("الصف السابع", "العلاقات بين الزوايا")), []);
    });
  });
  it("a teacher's own deck is offered every drawing its grade has", () => {
    withFlag("true", () => {
      assert.deepEqual(slideFigureKindsFor("prompt-slides", free("الصف الأول")), ["number-line", "counters", "hundred-chart", "fact-triangle"]);
      assert.deepEqual(slideFigureKindsFor("prompt-slides", free("الصف الثاني")), ["number-line", "counters", "hundred-chart", "fact-triangle"]);
      assert.deepEqual(slideFigureKindsFor("prompt-slides", free("الصف الثالث")), ["fact-triangle"]);
      assert.deepEqual(slideFigureKindsFor("prompt-slides", free("الصف الرابع")), []);
      assert.deepEqual(slideFigureKindsFor("prompt-slides", free("الصف العاشر")), []);
      assert.deepEqual(slideFigureKindsFor("prompt-slides", { ...free("الصف الأول"), subject: "العلوم" }), []);
      assert.deepEqual(slideFigureKindsFor("prompt-slides", { topic: "x" }), []);
      assert.deepEqual(slideFigureKindsFor("prompt-slides", null), []);
    });
  });
});

describe("the slide-drawing block of a prompt", () => {
  it("is empty for no kinds", () => {
    assert.equal(slideFigureBlockAr([], "lesson-teaching"), "");
    assert.equal(slideFigureBlockEn([], "prompt-slides"), "");
  });
  it("names the drawing, the role rule and the kinds' own clauses, in both languages and both sources", () => {
    for (const source of ["lesson-teaching", "prompt-slides"] as const) {
      const ar = slideFigureBlockAr(["number-line", "fact-triangle"], source);
      const en = slideFigureBlockEn(["number-line", "fact-triangle"], source);
      assert.match(ar, /"visual"/);
      assert.match(ar, /مثلث حقائق/);
      assert.match(ar, /"kind":"number-line"/);
      assert.match(ar, /"kind":"fact-triangle"/);
      assert.ok(!ar.includes('"kind":"counters"'));
      assert.match(en, /"visual"/);
      assert.match(en, /never a fact triangle/);
      assert.match(en, /"kind":"number-line"/);
      assert.ok(!en.includes('"kind":"hundred-chart"'));
    }
    assert.match(slideFigureBlockAr(["counters"], "lesson-teaching"), /"workedExample"/);
    assert.match(slideFigureBlockEn(["counters"], "lesson-teaching"), /"workedExample"/);
    assert.match(slideFigureBlockEn(["counters"], "prompt-slides"), /at most 4 slides/);
  });
  it("every worked example it prints passes the shared slide gate (a question slide) unchanged", () => {
    for (const ex of [...LINE_EXAMPLES, ...HUNDRED_EXAMPLES, ...TRIANGLE_EXAMPLES, ...COUNTERS_EXAMPLES]) {
      const raw = JSON.parse(ex);
      assert.deepEqual(slideFigure(raw, "question"), resolveFigure(raw), ex);
    }
  });
});

describe("the prompts", () => {
  it("flag OFF: a Grade 1 maths prompt carries no slide-drawing text, and the flag adds the block and nothing else", () => {
    const lessonBody = lesson("الصف الأول", "لوحة الأعداد", { language: "arabic" });
    for (const [off, on, block] of [
      [lessonTeachingPromptAr, lessonTeachingPromptAr, slideFigureBlockAr(["hundred-chart"], "lesson-teaching")],
      [lessonTeachingPromptEn, lessonTeachingPromptEn, slideFigureBlockEn(["hundred-chart"], "lesson-teaching")],
    ] as const) {
      const without = withFlag(undefined, () => off(lessonBody));
      const with_ = withFlag("true", () => on(lessonBody));
      assert.ok(!without.includes('"kind":"hundred-chart"'));
      assert.ok(with_.includes(block));
      assert.equal(with_.replace(block, ""), without);
    }
    const deckBody = free("الصف الأول");
    for (const [build, blockOf] of [
      [promptSlidesPromptAr, slideFigureBlockAr],
      [promptSlidesPromptEn, slideFigureBlockEn],
    ] as const) {
      const without = withFlag(undefined, () => build(deckBody));
      const with_ = withFlag("true", () => build(deckBody));
      const block = blockOf(["number-line", "counters", "hundred-chart", "fact-triangle"], "prompt-slides");
      assert.ok(with_.includes(block));
      assert.equal(with_.replace(block, ""), without);
    }
  });
  it("a request that is offered none is byte for byte the same with the flag on", () => {
    const grade10 = lesson("الصف العاشر", "الاقترانات");
    assert.equal(withFlag("true", () => lessonTeachingPromptAr(grade10)), withFlag(undefined, () => lessonTeachingPromptAr(grade10)));
    assert.equal(withFlag("true", () => lessonTeachingPromptEn(grade10)), withFlag(undefined, () => lessonTeachingPromptEn(grade10)));
    const deck = free("الصف العاشر");
    assert.equal(withFlag("true", () => promptSlidesPromptAr(deck)), withFlag(undefined, () => promptSlidesPromptAr(deck)));
  });
});

describe("the pool key", () => {
  const body = lesson("الصف الأول", "لوحة الأعداد", { language: "arabic", contextSource: "curriculum" });
  it("flag off: the key is what it was, and flag on gives a lesson that takes a drawing its own key", () => {
    const off = withFlag(undefined, () => generationKeys("lesson-teaching", "m", body));
    const on = withFlag("true", () => generationKeys("lesson-teaching", "m", body));
    assert.notEqual(on.strictKey, off.strictKey);
    assert.notEqual(on.coarseKey, off.coarseKey);
  });
  it("a lesson offered no drawing keeps its key when the flag turns on", () => {
    const plain = lesson("الصف العاشر", "الاقترانات", { language: "arabic", contextSource: "curriculum" });
    const off = withFlag(undefined, () => generationKeys("lesson-teaching", "m", plain));
    const on = withFlag("true", () => generationKeys("lesson-teaching", "m", plain));
    assert.equal(on.strictKey, off.strictKey);
    assert.equal(on.coarseKey, off.coarseKey);
  });
});

describe("isSlideVisual", () => {
  it("is true for the four kinds, bare or wrapped, and false for a chart, a graph or junk", () => {
    for (const raw of [LINE, CHART, TRI, COUNTERS]) {
      assert.equal(isSlideVisual(raw), true);
      assert.equal(isSlideVisual({ kind: "figure", figure: raw }), true);
    }
    for (const raw of [{ kind: "chart", chartType: "bar" }, { kind: "function-graph" }, { kind: "figure" }, null, "number-line", []]) assert.equal(isSlideVisual(raw), false);
  });
});

describe("keepSlideFigure", () => {
  const all = ["number-line", "counters", "hundred-chart", "fact-triangle"] as const;
  it("keeps what the gate keeps, in the kinds the request was offered, and only those", () => {
    assert.ok(keepSlideFigure(LINE, "question", all));
    assert.equal(keepSlideFigure(LINE, "question", ["counters"]), null);
    assert.equal(keepSlideFigure(LINE, "question", []), null);
    assert.equal(keepSlideFigure({ ...TRI, top: 10 }, "question", all), null);
  });
  it("a slide that asks needs a key that fits the drawing and does not read off it; words pass", () => {
    assert.ok(keepSlideFigure(TRI, "question", all, "9"));
    assert.ok(keepSlideFigure(TRI, "question", all, "٩"));
    assert.equal(keepSlideFigure(TRI, "question", all, "5"), null);
    assert.ok(keepSlideFigure(TRI, "question", all, "تسعة"));
    assert.ok(keepSlideFigure(TRI, "question", all, 9));
    assert.equal(keepSlideFigure(TRI, "question", all, 5), null);
    assert.ok(keepSlideFigure(CHART, "question", all, "46"));
    assert.equal(keepSlideFigure(CHART, "question", all, "47"), null);
    // The key is the printed end of the line, which the drawing already shows.
    assert.equal(keepSlideFigure(LINE, "question", all, "0"), null);
  });
  it("a slide that teaches takes a complete drawing only", () => {
    assert.equal(keepSlideFigure(LINE, "teaching", all), null);
    assert.equal(keepSlideFigure(TRI, "teaching", all), null);
    assert.equal(keepSlideFigure(CHART, "teaching", all), null);
    assert.ok(keepSlideFigure(LINE_DONE, "teaching", all));
    assert.ok(SHADED && keepSlideFigure(SHADED, "teaching", all));
    assert.ok(keepSlideFigure(COUNTERS, "teaching", all));
  });
});

describe("gateTeachingVisuals", () => {
  const all = ["number-line", "counters", "hundred-chart", "fact-triangle"] as const;
  const section = () => ({
    hook: { question: "q" },
    concepts: [
      { title: "أ", points: ["x"], visual: COUNTERS },
      { title: "ب", points: ["x"], visual: LINE },
      { title: "ج", points: ["x"], visual: { kind: "function-graph", functions: [{ expr: "x^2" }], x: [-3, 3] } },
      { title: "د", points: ["x"] },
    ],
    workedExample: { problem: "ما العدد الناقص؟", steps: ["a", "b"], answer: "٩", visual: TRI },
  });
  it("keeps a complete concept drawing, drops one that asks, leaves a graph and a bare concept alone", () => {
    const out = gateTeachingVisuals(section(), all) as ReturnType<typeof section>;
    assert.deepEqual(out.concepts[0]!.visual, resolveFigure(COUNTERS));
    assert.ok(!("visual" in out.concepts[1]!));
    assert.deepEqual(out.concepts[2]!.visual, section().concepts[2]!.visual);
    assert.ok(!("visual" in out.concepts[3]!));
    assert.equal(out.concepts[1]!.title, "ب");
  });
  it("keeps the worked example's drawing as a question when its answer fits, drops it when it does not", () => {
    assert.deepEqual((gateTeachingVisuals(section(), all) as ReturnType<typeof section>).workedExample.visual, resolveFigure(TRI));
    const wrong = section();
    wrong.workedExample.answer = "5";
    assert.ok(!("visual" in (gateTeachingVisuals(wrong, all) as ReturnType<typeof section>).workedExample));
  });
  it("strips every early drawing on a request offered none, and leaves a graph", () => {
    const out = gateTeachingVisuals(section(), []) as ReturnType<typeof section>;
    assert.ok(!("visual" in out.concepts[0]!));
    assert.ok(!("visual" in out.concepts[1]!));
    assert.ok("visual" in out.concepts[2]!);
    assert.ok(!("visual" in out.workedExample));
  });
  it("does not mutate its input, and passes a non-object through", () => {
    const input = section();
    const before = JSON.stringify(input);
    gateTeachingVisuals(input, all);
    assert.equal(JSON.stringify(input), before);
    assert.equal(gateTeachingVisuals(null, all), null);
    assert.equal(gateTeachingVisuals("x", all), "x");
  });
});

describe("sanitizeDeckStructure with drawings", () => {
  const all = ["number-line", "counters", "hundred-chart", "fact-triangle"] as const;
  const deck = (slides: Record<string, unknown>[]) => ({ slides });
  const slidesOf = (d: unknown) => (d as { slides: Record<string, unknown>[] }).slides;
  it("wraps a kept drawing as the app stores it, on a slide that asks with a key that fits, and on one that teaches with a complete drawing", () => {
    const out = slidesOf(sanitizeDeckStructure(deck([
      { type: "question", title: "q", content: "c", options: ["٧", "٨"], correctIndex: 0, visual: LINE },
      { type: "question", title: "q", content: "c", answer: "46", visual: CHART },
      { type: "intro", title: "i", content: "c", visual: COUNTERS },
    ]), { slideFigures: all }));
    assert.deepEqual(out[1]!["visual"], { kind: "figure", figure: resolveFigure(CHART) });
    assert.deepEqual(out[2]!["visual"], { kind: "figure", figure: resolveFigure(COUNTERS) });
    // «٧» is not a number the line determines, so that drawing goes and the question stays.
    assert.ok(!("visual" in out[0]!));
    assert.equal(out[0]!["title"], "q");
  });
  it("a slide that teaches loses a drawing that asks even when its kind was offered; a slide that asks keeps it", () => {
    const out = slidesOf(sanitizeDeckStructure(deck([
      { type: "intro", title: "i", content: "c", visual: TRI },
      { type: "summary", title: "i", content: "c", visual: LINE },
      { type: "challenge", title: "q", content: "c", answer: "9", visual: TRI },
    ]), { slideFigures: all }));
    assert.ok(!("visual" in out[0]!));
    assert.ok(!("visual" in out[1]!));
    assert.deepEqual(out[2]!["visual"], { kind: "figure", figure: resolveFigure(TRI) });
  });
  it("drops a drawing that asks from a slide that teaches, and from a request not offered its kind", () => {
    const out = slidesOf(sanitizeDeckStructure(deck([
      { type: "intro", title: "i", content: "c", visual: TRI },
      { type: "question", title: "q", content: "c", answer: "9", visual: TRI },
    ]), { slideFigures: ["counters"] }));
    assert.ok(!("visual" in out[0]!));
    assert.ok(!("visual" in out[1]!));
    assert.ok(slidesOf(sanitizeDeckStructure(deck([{ type: "question", title: "q", content: "c", answer: "9", visual: TRI }]), { slideFigures: all }))[0]!["visual"]);
  });
  it("drops one under a layout, strips visualOnReveal, and keeps at most four", () => {
    const out = slidesOf(sanitizeDeckStructure(deck([
      { type: "intro", title: "i", content: "c", layout: "timeline", visual: COUNTERS },
      { type: "intro", title: "i", content: "c", visual: COUNTERS, visualOnReveal: true },
      ...[1, 2, 3, 4].map(n => ({ type: "intro", title: `s${n}`, content: "c", visual: COUNTERS })),
    ]), { slideFigures: all }));
    assert.ok(!("visual" in out[0]!));
    assert.ok(!("visualOnReveal" in out[1]!));
    assert.equal(out.filter(s => s["visual"] !== undefined).length, 4);
  });
  it("with no offered kinds every early drawing goes; a chart is untouched", () => {
    const chart = { kind: "chart", chartType: "bar", categories: ["أ", "ب"], values: [3, 4] };
    const out = slidesOf(sanitizeDeckStructure(deck([
      { type: "intro", title: "i", content: "c", visual: COUNTERS },
      { type: "intro", title: "i", content: "c", visual: chart },
    ])));
    assert.ok(!("visual" in out[0]!));
    assert.deepEqual(out[1]!["visual"], chart);
  });
});
