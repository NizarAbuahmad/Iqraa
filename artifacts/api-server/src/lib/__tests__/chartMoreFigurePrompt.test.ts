/**
 * Slice 4b: the live path for the six chart modes the data lessons of Grades 2, 5, 6, 8 and 9 draw: tally, line, double-bar,
 * pie, histogram, box. The topic picks the modes (a clause lists only the ones its lesson needs), every number in a clause is a
 * `FIGURE_LIMITS` value read at call time, every worked example is one the gate returns unchanged, and the drawing is kept only
 * as the gate rebuilt it and only if a bare-number key fits it (`gatedVisual`, which this slice does not touch).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIGURE_LIMITS as L, figureAnswerAgrees, resolveFigure } from "@workspace/figure";
import {
  chartClauseFor,
  chartFormatAr,
  chartFormatEn,
  chartModesFor,
  figureClausesAr,
  figureClausesEn,
  figureKindsFor,
  CHART_EXAMPLES,
} from "../figurePrompt.ts";
import { chartMoreFormatAr, chartMoreFormatEn, MORE_CHART_EXAMPLES, MORE_CHART_MODES, type MoreChartMode } from "../chartMorePrompt.ts";
import { generationKeys } from "../generationKey.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";

// Copies of lib/figure's chart fixtures (`lib/figure/src/__tests__/chartGen.ts`): a relative import of that package's source would put it outside this
// package's `rootDir` and break the typecheck. The first test below checks the six worked examples against these, and the gate accepts each.
const TALLY_CARS = { kind: "chart", mode: "tally", items: [{ name: "حمراء", n: 7 }, { name: "زرقاء", n: 12 }, { name: "بيضاء", n: 5 }, { name: "سوداء", n: 3 }] };
const LINE_TEMP = { kind: "chart", mode: "line", step: 5, items: [{ name: "الأحد", value: 10 }, { name: "الاثنين", value: 15 }, { name: "الثلاثاء", value: 25 }, { name: "الأربعاء", value: 20 }, { name: "الخميس", value: 30 }] };
const DBAR_SPORTS = { kind: "chart", mode: "double-bar", step: 5, series: ["أولاد", "بنات"], items: [{ name: "كرة", a: 20, b: 10 }, { name: "سباحة", a: 15, b: 25 }, { name: "جري", a: 30, b: 5 }] };
const PIE_SPORTS = { kind: "chart", mode: "pie", unit: "percent", items: [{ name: "كرة", value: 40 }, { name: "سباحة", value: 25 }, { name: "جري", value: 20 }, { name: "تنس", value: 15 }], unknown: 2 };
/** Degrees, five sectors, a printed total of 72 (counts 24 18 12 9 9), the third sector (60) the unknown. */
const PIE_DEGREES = { kind: "chart", mode: "pie", unit: "degree", items: [{ name: "Maths", value: 120 }, { name: "Science", value: 90 }, { name: "Art", value: 60 }, { name: "Music", value: 45 }, { name: "Sport", value: 45 }], unknown: 2, total: 72 };
const PIE_TWO = { kind: "chart", mode: "pie", unit: "percent", items: [{ name: "نعم", value: 65 }, { name: "لا", value: 35 }] };
const HIST_HEIGHTS = { kind: "chart", mode: "histogram", step: 5, from: 140, width: 10, counts: [5, 15, 30, 20, 10] };
const BOX_MARKS = { kind: "chart", mode: "box", from: 0, to: 50, tick: 5, min: 5, q1: 15, median: 25, q3: 35, max: 45 };
const OGIVE_MARKS = { kind: "chart", mode: "ogive", step: 5, from: 20, width: 10, cum: [5, 10, 20, 30, 40] };
/** The live ogive example: no cumulative value is a printed boundary (final review M3). */
const OGIVE_LIVE = { kind: "chart", mode: "ogive", step: 10, from: 15, width: 10, cum: [20, 30, 40, 60, 80] };
const DENSITY_TV = { kind: "chart", mode: "density-histogram", step: 1, edges: [0, 10, 20, 40, 60], densities: [2, 5, 4, 1] };

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

const DATA = fileURLToPath(new URL("../../../../../lib/curriculum/src/data/", import.meta.url));
const TASHKEEL = /[ً-ٰٟـ]/g;
const GRADE_NAME = ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
/** The curriculum's own title for a lesson known by its plain spelling: `[vowelled-as-written, english]`, failing if the lesson is not there. */
const lesson = (g: number, plain: string): [string, string] => {
  for (const sem of [1, 2]) {
    const d = JSON.parse(readFileSync(`${DATA}iqra_curriculum_g${g}_math_sem${sem}.json`, "utf8"));
    for (const u of d.units) for (const l of u.lessons) if (String(l.title_ar ?? "").replace(TASHKEEL, "") === plain) return [l.title_ar, l.title_en ?? ""];
  }
  throw new Error(`no Grade ${g} lesson «${plain}»`);
};
const body = (g: number, topic: string, extra: Record<string, unknown> = {}) => ({ subject: "الرياضيات", grade: `الصف ${GRADE_NAME[g]}`, topic, figures: true, ...extra });
const count = (s: string, sub: string) => s.split(sub).length - 1;

// [grade, the lesson's plain Arabic title, the modes its clause offers]
const SERVED: [number, string, MoreChartMode[]][] = [
  [2, "تفسير البيانات الممثلة بجدول الإشارات", ["tally"]],
  [5, "التمثيل بالخطوط", ["line"]],
  [5, "التمثيل بالأعمدة المزدوجة", ["double-bar"]],
  [6, "القطاعات الدائرية", ["pie"]],
  [8, "الربيعيات", ["box"]],
  [9, "المدرجات التكرارية", ["histogram", "density-histogram"]],
];
const ENGLISH: [number, string, MoreChartMode[]][] = [
  [2, "Interpreting Data Represented in a Tally Chart", ["tally"]],
  [5, "Line Graphs", ["line"]],
  [5, "Double Bar Graphs", ["double-bar"]],
  [6, "Pie Charts", ["pie"]],
  [8, "Box plots and quartiles", ["box"]],
  [9, "Histograms", ["histogram", "density-histogram"]],
];
const OLD_MODES = ["bar", "picto", "dot", "stem-leaf"];

describe("the lessons the six new modes serve: the kind, the modes, and nothing else", () => {
  it("the real titles exist, and the English ones are the curriculum's own", () => {
    for (const [g, plain] of SERVED) assert.ok(lesson(g, plain)[0].length > 0, plain);
    assert.equal(lesson(2, "تفسير البيانات الممثلة بجدول الإشارات")[1], "Interpreting Data Represented in a Tally Chart");
    assert.equal(lesson(5, "التمثيل بالخطوط")[1], "Line Graphs");
    assert.equal(lesson(5, "التمثيل بالأعمدة المزدوجة")[1], "Double Bar Graphs");
    assert.equal(lesson(6, "القطاعات الدائرية")[1], "Pie Charts");
    assert.equal(lesson(9, "المدرجات التكرارية")[1], "Histograms");
  });
  it("flag on: each gets exactly [chart], vowelled as written or plain, with exactly its mode", () => {
    withFlag("true", () => {
      for (const [g, plain, modes] of SERVED) {
        const [vowelled] = lesson(g, plain);
        for (const t of [vowelled, plain]) {
          assert.deepEqual(figureKindsFor(body(g, t)), ["chart"], `${g} ${t}`);
          assert.deepEqual(chartModesFor(t), modes, `${g} ${t}`);
        }
      }
      for (const [g, t, modes] of ENGLISH) {
        assert.deepEqual(figureKindsFor({ ...body(g, t), subject: "Mathematics", grade: `Grade ${g}` }), ["chart"], t);
        assert.deepEqual(chartModesFor(t), modes, t);
      }
    });
  });
  it("no grade gate, like the four modes before them: the grade can be anything or missing", () => {
    withFlag("true", () => {
      for (const [, plain] of SERVED) {
        for (const g of [undefined, null, "", "Grade 9", 3, "الصف العاشر"]) assert.deepEqual(figureKindsFor({ subject: "الرياضيات", grade: g, topic: plain, figures: true }), ["chart"], `${String(g)} ${plain}`);
      }
    });
  });
  it("the lessons that stay words get no chart, vowelled or plain: scatter, arcs and sectors, circle geometry, density, frequency tables, «بالصورة»", () => {
    withFlag("true", () => {
      const NONE: [number, string][] = [
        [10, "الأقواس والقطاعات الدائرية"], [10, "معادلة الدائرة"], [10, "الزوايا في الدائرة"], [10, "أوتار الدائرة وأقطارها ومماساتها"],
        [10, "أشكال الانتشار"], [10, "مقاييس التشتت للجداول التكرارية ذات الفئات"], [9, "الجداول التكرارية ذات الفئات"], [9, "الكثافة التكرارية"],
        [6, "الجداول التكرارية"], [6, "الدائرة وأجزاؤها"],
        [7, "كتابة العدد النسبي بالصورة العشرية"], [8, "المعادلة الخطية بالصورة القياسية"], [4, "الخطوط، والأشعة، والزوايا"], [7, "محيط الدائرة"], [7, "مساحة الدائرة"],
      ];
      for (const [g, plain] of NONE) {
        const vowelled = (() => { try { return lesson(g, plain)[0]; } catch { return plain; } })();
        for (const t of [vowelled, plain]) assert.ok(!figureKindsFor(body(g, t)).includes("chart"), `${g} ${t}`);
        assert.deepEqual(chartModesFor(plain), [], plain);
      }
      for (const t of ["Scatter Plots", "Arcs and Sectors", "Equation of a Circle", "Writing a Rational Number in Decimal Form"]) {
        assert.ok(!figureKindsFor({ ...body(10, t), subject: "Mathematics" }).includes("chart"), t);
      }
    });
  });
  it("«القطاعات الدائرية» is a pie chart only as its own word: the Grade 10 arcs lesson that contains it is not", () => {
    withFlag("true", () => {
      assert.deepEqual(chartModesFor("القطاعات الدائرية"), ["pie"]);
      assert.deepEqual(chartModesFor("الأقواس والقطاعات الدائرية"), []);
      assert.deepEqual(chartModesFor("مساحة القطاع الدائري"), []);
    });
  });
  it("slice 4's five lessons keep the clause and kinds they had; a topic of two lessons offers both", () => {
    withFlag("true", () => {
      for (const [g, t] of [[3, "تمثيل البيانات بالأعمدة"], [4, "تمثيل البيانات بالنقاط"], [1, "تمثيل البيانات بالصور"], [2, "تفسير البيانات الممثلة بالصور"], [7, "التمثيل بالساق والورقة"]] as const) {
        assert.deepEqual(figureKindsFor(body(g, t)), ["chart"], t);
        assert.deepEqual(chartModesFor(t), OLD_MODES, t);
        assert.equal(chartClauseFor(t, "ar"), chartFormatAr(), `${t} Arabic, byte for byte`);
        assert.equal(chartClauseFor(t, "en"), chartFormatEn(), `${t} English, byte for byte`);
      }
      assert.deepEqual(chartModesFor("التمثيل بالخطوط والقطاعات الدائرية"), ["line"], "«والقطاعات» is not the lesson's word");
      assert.deepEqual(chartModesFor("الربيعيات والمدرجات التكرارية"), ["histogram", "box", "density-histogram"], "clause order, not title order");
      // a topic that is slice 4's AND a new lesson's: the four-mode clause, then the new one
      const mixed = "تفسير البيانات بجدول الإشارات والتمثيل بالصور";
      assert.deepEqual(chartModesFor(mixed), [...OLD_MODES, "tally"]);
      assert.equal(chartClauseFor(mixed, "ar"), `${chartFormatAr()}\n${chartMoreFormatAr(["tally"])}`);
      assert.equal(chartClauseFor(mixed, "en"), `${chartFormatEn()}\n${chartMoreFormatEn(["tally"])}`);
    });
  });
});

describe("the clause lists only the modes its topic needs (R-J)", () => {
  it("each lesson's clause has its mode's format and example and none of the other modes'", () => {
    for (const [, plain, modes] of SERVED) {
      for (const lang of ["ar", "en"] as const) {
        const clause = chartClauseFor(plain, lang);
        for (const m of MORE_CHART_MODES) {
          const mine = modes.includes(m);
          assert.equal(clause.includes(`"mode":"${m}"`), mine, `${plain} ${lang} ${m}`);
          assert.equal(clause.includes(MORE_CHART_EXAMPLES[m]), mine, `${plain} ${lang} example ${m}`);
        }
        for (const old of OLD_MODES) assert.ok(!clause.includes(`"mode":"${old}"`), `${plain} ${lang} ${old}`);
        assert.equal(count(clause, `"mode":"${modes[0]}"`), 2, "the format line and the one example");
      }
    }
  });
  it("a topic that names two of the lessons gets both and shares the rules once", () => {
    const both = chartMoreFormatEn(["histogram", "box", "density-histogram"]);
    assert.equal(chartClauseFor("الربيعيات والمدرجات التكرارية", "en"), both);
    assert.equal(count(both, "Examples:"), 1);
    assert.equal(count(both, "ONE drawing"), 1);
  });
  it("every mode's clause stands alone in both languages", () => {
    for (const m of MORE_CHART_MODES) {
      assert.equal(chartMoreFormatEn([m]).includes('"mode":"'), true);
      for (const o of MORE_CHART_MODES) if (o !== m) assert.ok(!chartMoreFormatEn([m]).includes(`"mode":"${o}"`) && !chartMoreFormatAr([m]).includes(`"mode":"${o}"`), `${m} / ${o}`);
    }
  });
});

describe("every worked example is one the gate returns unchanged", () => {
  it("the copies above are lib/figure's own fixtures (a computed path keeps tsc from pulling that package's source into this one's rootDir)", async () => {
    const path = fileURLToPath(new URL("../../../../../lib/figure/src/__tests__/chartGen.ts", import.meta.url));
    const lib: Record<string, unknown> = await import(path);
    const copies: Record<string, unknown> = { TALLY_CARS, LINE_TEMP, DBAR_SPORTS, PIE_SPORTS, PIE_DEGREES, PIE_TWO, HIST_HEIGHTS, BOX_MARKS, OGIVE_MARKS, OGIVE_LIVE, DENSITY_TV };
    for (const [name, copy] of Object.entries(copies)) {
      assert.ok(name in lib, `${name} no longer exists in lib/figure's chartGen.ts: update this copy`);
      assert.deepEqual(copy, lib[name], `${name} differs from lib/figure's fixture: update this copy`);
    }
  });
  it("one per mode, and each is the library's own fixture", () => {
    const fixtures: Record<MoreChartMode, unknown> = { tally: TALLY_CARS, line: LINE_TEMP, "double-bar": DBAR_SPORTS, pie: PIE_SPORTS, histogram: HIST_HEIGHTS, box: BOX_MARKS, "density-histogram": DENSITY_TV, ogive: OGIVE_LIVE };
    assert.deepEqual(Object.keys(MORE_CHART_EXAMPLES).sort(), [...MORE_CHART_MODES].sort());
    for (const m of MORE_CHART_MODES) {
      const raw = JSON.parse(MORE_CHART_EXAMPLES[m]);
      assert.equal(raw.mode, m);
      assert.deepEqual(resolveFigure(raw), raw, m);
      assert.deepEqual(raw, fixtures[m], `${m} is the fixture the library tests`);
    }
  });
});

describe("every limit the clause prints, generated at call time", () => {
  // Which modes' clause prints each chart limit (`null`: slice 4's clause only; the new clauses must NOT change with it).
  const PRINTED_BY: Record<string, MoreChartMode[] | null> = {
    chartNameMax: null, chartValueMax: ["line", "double-bar", "histogram", "density-histogram"], chartSteps: ["line", "double-bar", "histogram", "density-histogram", "ogive"], chartMaxIntervals: ["line", "double-bar", "histogram", "density-histogram", "ogive"],
    chartTallyMin: ["tally"], chartTallyMax: ["tally"], chartTallyNameMax: ["tally"], chartTallyN: ["tally"], chartTallyTotal: ["tally"],
    chartLineMin: ["line"], chartLineMax: ["line"], chartLineNameMax: ["line"],
    chartDbarMin: ["double-bar"], chartDbarMax: ["double-bar"], chartDbarNameMax: ["double-bar"], chartDbarSeriesMax: ["double-bar"],
    chartPieMin: ["pie"], chartPieMax: ["pie"], chartPieNameMax: ["pie"], chartPiePercent: ["pie"], chartPieDegrees: ["pie"], chartPieDegreeStep: ["pie"], chartPieTotalMax: ["pie"],
    chartHistMin: ["histogram"], chartHistMax: ["histogram"], chartHistFromMax: ["histogram"], chartHistWidthMax: ["histogram"], chartHistEnd: ["histogram"],
    chartBoxAxisMax: ["box"], chartBoxTicks: ["box"], chartBoxMaxIntervals: ["box"],
    // slice 4c: the cumulative frequency curve has its own value ceiling (200), so it does not print `chartValueMax`
    chartOgiveMin: ["ogive"], chartOgiveMax: ["ogive"], chartOgiveFromMax: ["ogive"], chartOgiveWidthMax: ["ogive"], chartOgiveEnd: ["ogive"], chartOgiveValueMax: ["ogive"],
    chartDensityMin: ["density-histogram"], chartDensityMax: ["density-histogram"], chartDensityEnd: ["density-histogram"], chartDensityWidthRatio: ["density-histogram"], chartDensityTotalMax: ["density-histogram"],
    chartBarNameMax: null, chartBarMin: null, chartBarMax: null,
    chartPictoMin: null, chartPictoMax: null, chartPictoN: null, chartEach: null, chartPictoTotal: null, chartSymbols: null,
    chartDotAxisMax: null, chartDotSpanMin: null, chartDotSpanMax: null, chartDotCount: null, chartDotTotal: null,
    chartStemMin: null, chartStemMax: null, chartStemValueMax: null, chartLeafMax: null, chartLeavesPerRow: null, chartLeafTotal: null,
  };
  it("a NEW chart limit must be classified here", () => {
    for (const name of Object.keys(L).filter(k => k.startsWith("chart"))) assert.ok(name in PRINTED_BY, `${name} is a chart limit: print it in the clause of the modes it governs and list it here`);
    for (const name of Object.keys(PRINTED_BY)) assert.ok(name in L, `${name} is not a limit any more`);
  });
  it("changing a limit changes the clause of every mode that prints it, in both languages, and no clause of a mode that does not", () => {
    const limits = L as unknown as Record<string, unknown>;
    for (const [name, printedBy] of Object.entries(PRINTED_BY)) {
      const before = limits[name];
      const baseline = new Map<string, string>();
      for (const m of MORE_CHART_MODES) { baseline.set(`en ${m}`, chartMoreFormatEn([m])); baseline.set(`ar ${m}`, chartMoreFormatAr([m])); }
      try {
        limits[name] = typeof before === "number" ? before + 7 : [...(before as number[]), 500];
        for (const m of MORE_CHART_MODES) {
          const prints = printedBy?.includes(m) ?? false;
          assert.equal(chartMoreFormatEn([m]) !== baseline.get(`en ${m}`), prints, `${name} in the English ${m} clause`);
          assert.equal(chartMoreFormatAr([m]) !== baseline.get(`ar ${m}`), prints, `${name} in the Arabic ${m} clause`);
        }
      } finally {
        limits[name] = before;
      }
      for (const m of MORE_CHART_MODES) assert.equal(chartMoreFormatEn([m]), baseline.get(`en ${m}`), `${name} restored`);
    }
  });
  it("prints each limit in the phrase that carries it, in both languages", () => {
    const steps = L.chartSteps.join(", ");
    const ticks = L.chartBoxTicks.join(", ");
    const high = L.chartMaxIntervals - 1;
    const en: [MoreChartMode, string[]][] = [
      ["tally", [`${L.chartTallyMin} to ${L.chartTallyMax} rows`, `from 0 to ${L.chartTallyN}`, `at most ${L.chartTallyTotal} strokes in all`, `at most ${L.chartTallyNameMax} characters`]],
      ["line", [`${L.chartLineMin} to ${L.chartLineMax} points`, `one of ${steps}`, `from 0 to ${L.chartValueMax}`, `at most ${high} steps high`, `at most ${L.chartLineNameMax} characters`, "not all equal"]],
      ["double-bar", [`${L.chartDbarMin} to ${L.chartDbarMax} categories`, `each at most ${L.chartDbarSeriesMax} characters`, `one of ${steps}`, `at most ${high} steps high`, `at most ${L.chartDbarNameMax} characters`, "two different names"]],
      ["pie", [`${L.chartPieMin} to ${L.chartPieMax} sectors`, `at most ${L.chartPieNameMax} characters`, `from 1 to ${L.chartPiePercent - 1}`, `add up to exactly ${L.chartPiePercent}`, `multiple of ${L.chartPieDegreeStep} from ${L.chartPieDegreeStep} to ${L.chartPieDegrees - L.chartPieDegreeStep}`, `add up to exactly ${L.chartPieDegrees}`, `from 1 to ${L.chartPieTotalMax}`]],
      ["histogram", [`${L.chartHistMin} to ${L.chartHistMax} classes`, `from 1 to ${L.chartHistWidthMax}`, `from 0 to ${L.chartHistFromMax}`, `is at most ${L.chartHistEnd}`, `one of ${steps}`, `at most ${high} steps high`]],
      ["box", [`from 0 to ${L.chartBoxAxisMax}`, `one of ${ticks}`, `at most ${L.chartBoxMaxIntervals} intervals`, "multiples of \"tick\""]],
      ["density-histogram", [`${L.chartDensityMin} to ${L.chartDensityMax} classes`, `from 0 to ${L.chartDensityEnd}`, `at most ${L.chartDensityWidthRatio} times the narrowest`, `one of ${steps}`, `from 0 to ${L.chartValueMax}`, `at most ${high} steps high`, `at most ${L.chartDensityTotalMax}`]],
      ["ogive", [`${L.chartOgiveMin} to ${L.chartOgiveMax} classes`, `from 1 to ${L.chartOgiveWidthMax}`, `from 0 to ${L.chartOgiveFromMax}`, `is at most ${L.chartOgiveEnd}`, `one of ${steps}`, `from 0 to ${L.chartOgiveValueMax}`, `at most ${high} steps high`]],
    ];
    const ar: [MoreChartMode, string[]][] = [
      ["tally", [`من ${L.chartTallyMin} إلى ${L.chartTallyMax} صفوف`, `من 0 إلى ${L.chartTallyN}`, `${L.chartTallyTotal} خطًّا على الأكثر`, `${L.chartTallyNameMax} أحرف على الأكثر`]],
      ["line", [`من ${L.chartLineMin} إلى ${L.chartLineMax} نقاط`, `واحدة من ${steps}`, `من 0 إلى ${L.chartValueMax}`, `${high} خطوات على الأكثر`, `${L.chartLineNameMax} أحرف على الأكثر`]],
      ["double-bar", [`من ${L.chartDbarMin} إلى ${L.chartDbarMax} فئات`, `${L.chartDbarSeriesMax} أحرف على الأكثر`, `${high} خطوات على الأكثر`, `${L.chartDbarNameMax} أحرف على الأكثر`, "اسمان مختلفان"]],
      ["pie", [`من ${L.chartPieMin} إلى ${L.chartPieMax} قطاعات`, `${L.chartPieNameMax} أحرف على الأكثر`, `من 1 إلى ${L.chartPiePercent - 1}`, `${L.chartPiePercent} بالضبط`, `من مضاعفات ${L.chartPieDegreeStep} من ${L.chartPieDegreeStep} إلى ${L.chartPieDegrees - L.chartPieDegreeStep}`, `${L.chartPieDegrees} بالضبط`, `من 1 إلى ${L.chartPieTotalMax}`]],
      ["histogram", [`من ${L.chartHistMin} إلى ${L.chartHistMax} فئات`, `من 1 إلى ${L.chartHistWidthMax}`, `من 0 إلى ${L.chartHistFromMax}`, `${L.chartHistEnd} على الأكثر`, `${high} خطوات على الأكثر`]],
      ["box", [`من 0 إلى ${L.chartBoxAxisMax}`, `واحدة من ${ticks}`, `${L.chartBoxMaxIntervals} فترة على الأكثر`, "من مضاعفات \"tick\""]],
      ["density-histogram", [`من ${L.chartDensityMin} إلى ${L.chartDensityMax} فئات`, `من 0 إلى ${L.chartDensityEnd}`, `${L.chartDensityWidthRatio} أمثال أقصرها على الأكثر`, `واحدة من ${steps}`, `من 0 إلى ${L.chartValueMax}`, `${high} خطوات على الأكثر`, `${L.chartDensityTotalMax} على الأكثر`]],
      ["ogive", [`من ${L.chartOgiveMin} إلى ${L.chartOgiveMax} فئات`, `من 1 إلى ${L.chartOgiveWidthMax}`, `من 0 إلى ${L.chartOgiveFromMax}`, `${L.chartOgiveEnd} على الأكثر`, `واحدة من ${steps}`, `من 0 إلى ${L.chartOgiveValueMax}`, `${high} خطوات على الأكثر`]],
    ];
    for (const [m, phrases] of en) for (const p of phrases) assert.ok(chartMoreFormatEn([m]).includes(p), `en ${m}: «${p}»`);
    for (const [m, phrases] of ar) for (const p of phrases) assert.ok(chartMoreFormatAr([m]).includes(p), `ar ${m}: «${p}»`);
  });
});

describe("what a clause tells the model, in both languages", () => {
  const ALL = [...MORE_CHART_MODES];
  it("one drawing per question as visual, never inside its text, never naming a textbook figure", () => {
    const en = chartMoreFormatEn(ALL);
    assert.match(en, /ONE drawing/);
    assert.match(en, /"visual"/);
    assert.match(en, /never inside its text/);
    assert.match(en, /textbook figure/);
    const ar = chartMoreFormatAr(ALL);
    assert.match(ar, /رسمًا واحدًا/);
    assert.match(ar, /"visual"/);
    assert.match(ar, /لا داخل نصه/);
    assert.match(ar, /شكل في الكتاب/);
  });
  it("a name carries no digit, no operator, no punctuation, no vowel marks and no standalone x, and the names of a drawing differ", () => {
    const en = chartMoreFormatEn(["tally"]);
    assert.match(en, /no digit, no operator, no punctuation, no vowel marks \(harakat\) and no standalone x/);
    assert.match(en, /all different/);
    const ar = chartMoreFormatAr(["tally"]);
    assert.match(ar, /ولا يحتوي رقمًا ولا رمز عملية ولا علامة ترقيم ولا الحرف x منفردًا/);
    assert.match(ar, /بلا حركات \(تشكيل\)/);
    assert.match(ar, /ولا يتكرر اسم/);
  });
  it("the name sentence states each listed mode's real limit, never the general 14 that no mode reaches (final review M3)", () => {
    const en: [MoreChartMode, string][] = [
      ["tally", `tally rows at most ${L.chartTallyNameMax}`],
      ["line", `line graph points at most ${L.chartLineNameMax}`],
      ["double-bar", `double bar graph categories at most ${L.chartDbarNameMax} and series at most ${L.chartDbarSeriesMax}`],
      ["pie", `pie chart sectors at most ${L.chartPieNameMax}`],
    ];
    const ar: [MoreChartMode, string][] = [
      ["tally", `صفوف جدول الإشارات ${L.chartTallyNameMax} على الأكثر`],
      ["line", `نقاط التمثيل بالخطوط ${L.chartLineNameMax} على الأكثر`],
      ["double-bar", `فئات الأعمدة المزدوجة ${L.chartDbarNameMax} على الأكثر وسلسلتاها ${L.chartDbarSeriesMax} على الأكثر`],
      ["pie", `قطاعات التمثيل الدائري ${L.chartPieNameMax} على الأكثر`],
    ];
    for (const [m, phrase] of en) {
      const clause = chartMoreFormatEn([m]);
      assert.ok(clause.includes(phrase), `en ${m}: ${phrase}`);
      assert.ok(!clause.includes(`1 to ${L.chartNameMax} letters`) && !clause.includes(String(L.chartNameMax)), `en ${m} must not state ${L.chartNameMax}`);
      for (const o of MORE_CHART_MODES) if (o !== m) assert.ok(!clause.includes(en.find(([k]) => k === o)?.[1] ?? "\u0000"), `en ${m} does not name ${o}'s limit`);
    }
    for (const [m, phrase] of ar) {
      const clause = chartMoreFormatAr([m]);
      assert.ok(clause.includes(phrase), `ar ${m}: ${phrase}`);
      assert.ok(!clause.includes(String(L.chartNameMax)), `ar ${m} must not state ${L.chartNameMax}`);
    }
    // a topic of two lessons states both limits once, in the one sentence
    assert.ok(chartMoreFormatEn(["line", "pie"]).includes(`${en[1]![1]}, ${en[3]![1]}`));
    // a histogram, a box plot, a frequency-density histogram or a cumulative frequency curve has no names: no name sentence at all, and none of the limits
    for (const m of ["histogram", "box", "density-histogram", "ogive"] as const) {
      assert.ok(!chartMoreFormatEn([m]).includes("A name ("), m);
      assert.ok(!chartMoreFormatAr([m]).includes("الاسم (لصف"), m);
    }
  });
  it("the question text must not state the data or any number read from the drawing", () => {
    const en = chartMoreFormatEn(ALL);
    assert.match(en, /question text must never state the data/);
    assert.match(en, /any number the student is meant to read off the drawing/);
    assert.match(en, /How many cars are there\?/);
    assert.doesNotMatch(en, /؟/);
    const ar = chartMoreFormatAr(ALL);
    assert.match(ar, /ألّا يذكر نص السؤال البيانات/);
    assert.match(ar, /أي عدد يُراد من الطالب أن يقرأه/);
    assert.match(ar, /«كم عدد السيارات؟»/);
  });
  it("the key is a bare number the drawing determines, a decimal as 23.5, and any other number drops the drawing", () => {
    const en = chartMoreFormatEn(ALL);
    assert.match(en, /answer key must be a bare number the drawing determines/);
    assert.match(en, /"23\.5"/);
    assert.match(en, /Any other number drops the drawing and keeps the question/);
    assert.match(en, /a word or a name .* is not judged/);
    const ar = chartMoreFormatAr(ALL);
    assert.match(ar, /مفتاح الإجابة عددًا مجردًا يحدده الرسم/);
    assert.match(ar, /"23\.5"/);
    assert.match(ar, /يُحذف به الرسم ويبقى السؤال/);
    assert.match(ar, /لا يُحكم عليه/);
  });
  it("states what each mode determines, only for the modes it lists", () => {
    const probes: [MoreChartMode, RegExp, RegExp][] = [
      ["tally", /A tally chart determines: .*full groups of five/, /ويحدد جدول الإشارات: .*المجموعات الكاملة من خمسة/],
      ["line", /A line graph determines: .*largest rise between two neighbouring points/, /ويحدد التمثيل بالخطوط: .*أكبر ارتفاع بين نقطتين متجاورتين/],
      ["double-bar", /A double bar graph determines: .*the sum or the difference of the two columns of a category/, /ويحدد التمثيل بالأعمدة المزدوجة: .*ومجموع عمودي فئة أو الفرق بينهما/],
      ["pie", /A pie chart determines: the value of the unknown sector/, /ويحدد التمثيل بالقطاعات الدائرية: قيمة القطاع المجهول/],
      ["histogram", /A histogram of equal classes determines: .*running sum/, /ويحدد المدرج التكراري ذو الفئات المتساوية: .*مجموع تراكمي/],
      ["box", /A box plot determines: each of the five marks, the range \(max - min\), the interquartile range \(q3 - q1\)/, /ويحدد مخطط الصندوق: كل علامة من العلامات الخمس/],
    ];
    for (const [m, en, ar] of probes) {
      // the probe of mode m matches only the clause of mode m
      for (const o of MORE_CHART_MODES) {
        assert.equal(en.test(chartMoreFormatEn([o])), m === o, `${m} / ${o}`);
        assert.equal(ar.test(chartMoreFormatAr([o])), m === o, `${m} / ${o}`);
      }
    }
  });
  it("a key list never offers a quantity the drawing's alt text already states: the step, a count of the items the alt names, a class width (final review M7)", () => {
    // alt.ts: line and double bar state the step and name their items; the histogram states its span and the step; a pie names its sectors and states its total
    const enList = (m: MoreChartMode) => chartMoreFormatEn([m]).split("\n").find(l => /determines:/.test(l))!;
    const arList = (m: MoreChartMode) => chartMoreFormatAr([m]).split("\n").find(l => /ويحدد/.test(l))!;
    for (const m of ["tally", "line", "double-bar", "pie"] as const) {
      assert.doesNotMatch(enList(m), /the number of (rows|points|categories|sectors)/, `en ${m}`);
      assert.doesNotMatch(enList(m), /the step/, `en ${m}`);
      assert.doesNotMatch(arList(m), /عدد (الصفوف|النقاط|الفئات|القطاعات)|قيمة الخطوة/, `ar ${m}`);
    }
    assert.doesNotMatch(enList("histogram"), /class width|the step/);
    assert.doesNotMatch(arList("histogram"), /طول الفئة|قيمة الخطوة/);
    // what the alt does not count stays: the classes of a histogram (it states a span, not a number of classes) and the ticks of a box plot
    assert.match(enList("histogram"), /the number of classes/);
    assert.match(arList("histogram"), /وعدد الفئات/);
    assert.match(enList("box"), /the number of labelled ticks/);
    assert.match(arList("box"), /وعدد العلامات المكتوبة على المحور/);
    // …and the tally's strokes, a count the alt can never state
    assert.match(enList("tally"), /the number of strokes in a row/);
  });
  it("histogram: a class is answered with its label written as the drawing prints it, lo-hi, a hyphen or an en dash (final review I1)", () => {
    const en = chartMoreFormatEn(["histogram"]);
    assert.match(en, /For a histogram of equal classes, a question about WHICH class is answered with the class's own label, written exactly as the drawing prints it/);
    assert.match(en, /"lo-hi" with lo = from \+ i \* width and hi = lo \+ width - 1/);
    assert.match(en, /"140-149", a hyphen or an en dash/);
    assert.match(en, /any other range, or a class that is not drawn, drops the drawing/);
    const ar = chartMoreFormatAr(["histogram"]);
    assert.match(ar, /والسؤال عن أي فئة في المدرج ذي الفئات المتساوية جوابه تسمية الفئة نفسها مكتوبة كما يكتبها الرسم تمامًا/);
    assert.match(ar, /«lo-hi» حيث «lo = from \+ i \* width» و«hi = lo \+ width - 1»/);
    assert.match(ar, /«140-149»، بشرطة أو شرطة قصيرة/);
    // the frequency-density histogram also names its densest class as «lo-hi» (slice 4c), in its own sentence
    for (const m of MORE_CHART_MODES) if (m !== "histogram" && m !== "density-histogram") assert.ok(!chartMoreFormatEn([m]).includes("lo-hi") && !chartMoreFormatAr([m]).includes("lo-hi"), m);
    // the label the clause teaches is one the gate agrees with
    const f = resolveFigure(HIST_HEIGHTS)!;
    for (const key of ["140-149", "140–149", "180-189"]) assert.equal(figureAnswerAgrees(f, key), true, key);
    for (const key of ["140-150", "141-150", "190-199"]) assert.equal(figureAnswerAgrees(f, key), false, key);
  });
  it("G9 lists both histograms: each «lo-hi» rule is attributed to its own mode, and the equal-class sentences do not read as covering the density chart (final review M1)", () => {
    const en = chartMoreFormatEn(["histogram", "density-histogram"]);
    const ar = chartMoreFormatAr(["histogram", "density-histogram"]);
    const sentenceWith = (text: string, needle: string) => text.split(/(?<=\.|؛) /).find(x => x.includes(needle)) ?? "";
    // histogram: hi = lo + width - 1, in the sentence about a histogram of EQUAL classes; density: hi is the neighbouring edge, in the sentence about UNEQUAL classes
    assert.match(sentenceWith(en, "hi = lo + width - 1"), /^For a histogram of equal classes, /);
    assert.match(sentenceWith(en, "two neighbouring edges"), /^For a histogram of unequal classes, /);
    assert.doesNotMatch(sentenceWith(en, "two neighbouring edges"), /width - 1/);
    assert.match(sentenceWith(en, "the highest or the lowest count"), /^A histogram of equal classes determines: /);
    assert.equal(en.split("the highest or the lowest count").length - 1, 1, "only the equal-class histogram speaks of a highest count");
    assert.match(ar, /في المدرج ذي الفئات المتساوية جوابه[^؛]*«hi = lo \+ width - 1»/);
    assert.match(ar, /في المدرج ذي الفئات غير المتساوية جوابه[^؛]*حدّان متجاوران/);
    assert.match(ar, /ويحدد المدرج التكراري ذو الفئات المتساوية: .*وأعلى تكرار أو أدناه/);
    // the density clause alone says hi is the next edge, never the edge less one
    assert.match(chartMoreFormatEn(["density-histogram"]), /hi is the next edge, never the edge less 1/);
    assert.match(chartMoreFormatAr(["density-histogram"]), /hi الحدّ التالي لا «الحدّ - 1»/);
  });
  it("tally: strokes in groups of five, no number printed; line and histogram: no value on a point or a bar; double bar: a legend", () => {
    assert.match(chartMoreFormatEn(["tally"]), /groups of five \(four strokes crossed by a fifth\) and prints no number at all/);
    assert.match(chartMoreFormatAr(["tally"]), /مجموعات من خمسة \(أربعة خطوط يقطعها خط خامس\) ولا يكتب أي عدد/);
    assert.match(chartMoreFormatEn(["line"]), /no value on any point/);
    assert.match(chartMoreFormatAr(["line"]), /ولا قيمة على أي نقطة/);
    assert.match(chartMoreFormatEn(["histogram"]), /no count on any bar/);
    assert.match(chartMoreFormatAr(["histogram"]), /ولا تكرارًا على أي عمود/);
    assert.match(chartMoreFormatEn(["double-bar"]), /the legend/);
    assert.match(chartMoreFormatEn(["double-bar"]), /no value on any column/);
    assert.match(chartMoreFormatAr(["double-bar"]), /ولا قيمة على أي عمود/);
  });
  it("the pie rule: every sector prints its share but one question mark, the key is never a printed share, the percent key is a bare number", () => {
    const en = chartMoreFormatEn(["pie"]);
    assert.match(en, /every sector prints its share .* except the "unknown" one, which prints a question mark/);
    assert.match(en, /at most one sector is unknown/);
    assert.match(en, /never equal a share the drawing prints/);
    assert.match(en, /the drawing is dropped/);
    assert.match(en, /"20", never "20%"/);
    assert.match(en, /is given, not something to read/);
    const ar = chartMoreFormatAr(["pie"]);
    assert.match(ar, /يكتب كل قطاع نسبته .* إلا القطاع "unknown" فيكتب عليه «؟»/);
    assert.match(ar, /قطاع واحد على الأكثر مجهول/);
    assert.match(ar, /ألّا يساوي مفتاح الإجابة نسبةً يكتبها الرسم/);
    assert.match(ar, /"20" لا "20%"/);
    for (const m of MORE_CHART_MODES) if (m !== "pie") assert.ok(!chartMoreFormatEn([m]).includes("question mark") && !chartMoreFormatAr([m]).includes("«؟»"), m);
  });
  it("the box rule: no mark is printed, so the text never states one", () => {
    assert.match(chartMoreFormatEn(["box"]), /prints no value on its five marks, so the question text never states a mark/);
    assert.match(chartMoreFormatEn(["box"]), /no value on the five marks/);
    assert.match(chartMoreFormatAr(["box"]), /لا يكتب قيمة على علاماته الخمس، فلا يذكر نص السؤال أي علامة/);
    assert.match(chartMoreFormatAr(["box"]), /ولا قيمة على أي من العلامات الخمس|ولا يكتب قيمة على أي من العلامات الخمس/);
    assert.ok(!chartMoreFormatEn(["pie"]).includes("five marks"));
  });
  it("the Arabic clause sets every Latin token off (guillemets or parentheses) and quotes the series placeholders in the JSON shape", () => {
    const box = chartMoreFormatAr(["box"]);
    for (const t of ["«median - min»", "«max - median»", "«q1 - min»", "«max - q3»", "«max - min»", "«q3 - q1»", "«min <= q1 <= median <= q3 <= max»", "«min < max»", "«from < to»"]) assert.ok(box.includes(t), t);
    assert.doesNotMatch(box, /[،و]\s*(?:median|max|q1|q3|min)\b/, "no Latin token glued after a waw or a comma");
    const hist = chartMoreFormatAr(["histogram"]);
    for (const t of ["«from + i * width»", "«from + (i + 1) * width - 1»", "«from + classes * width»"]) assert.ok(hist.includes(t), t);
    assert.ok(chartMoreFormatAr(["double-bar"]).includes('"series":["الأول","الثاني"]'));
  });
  it("an English paper keeps English words in the question text; names may be Arabic or Latin as the lesson is", () => {
    assert.match(chartMoreFormatEn(["line"]), /English paper/);
    assert.match(chartMoreFormatEn(["line"]), /as the lesson is/);
    assert.match(chartMoreFormatEn(["line"]), /written as in the drawing/);
    assert.match(chartMoreFormatAr(["line"]), /كما في الرسم/);
  });
});

describe("the four prompts and the topic's clause", () => {
  const ar = (g: number, topic: string) => ({ subject: "الرياضيات", grade: `الصف ${GRADE_NAME[g]}`, topic, numQuestions: 8 });
  const en = (g: number, topic: string) => ({ subject: "Mathematics", grade: `Grade ${g}`, topic, numQuestions: 8 });

  it("flag OFF: every prompt is byte-identical to the same request without figures, and so are the pool keys", () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      withFlag(v, () => {
        for (const [g, plain] of SERVED) {
          const [vowelled] = lesson(g, plain);
          for (const t of [plain, vowelled]) {
            for (const f of [worksheetPromptAr, quizPromptAr]) assert.equal(f({ ...ar(g, t), figures: true }), f(ar(g, t)), `${f.name} ${t}`);
            for (const kind of ["worksheet", "homework", "quiz"]) assert.deepEqual(generationKeys(kind, "m", { ...ar(g, t), figures: true, language: "arabic" }), generationKeys(kind, "m", { ...ar(g, t), language: "arabic" }), `${kind} ${t}`);
          }
        }
        for (const [g, t] of ENGLISH) for (const f of [worksheetPromptEn, quizPromptEn]) assert.equal(f({ ...en(g, t), figures: true }), f(en(g, t)), `${f.name} ${t}`);
      });
    }
  });
  it("flag ON: the topic's clause once, and only it, appended at the end, in Arabic and English", () => {
    withFlag("true", () => {
      for (const [g, plain, modes] of SERVED) {
        const [vowelled] = lesson(g, plain);
        for (const t of [plain, vowelled]) {
          for (const f of [worksheetPromptAr, quizPromptAr]) {
            const p = f({ ...ar(g, t), figures: true });
            const clause = chartMoreFormatAr(modes);
            assert.equal(count(p, clause), 1, `${f.name} ${t}`);
            assert.equal(p.replace(`\n${clause}`, ""), f(ar(g, t)), `${f.name} ${t}`);
            assert.ok(!p.includes(chartFormatAr()), "not slice 4's four-mode clause");
          }
        }
      }
      for (const [g, t, modes] of ENGLISH) {
        for (const f of [worksheetPromptEn, quizPromptEn]) {
          const p = f({ ...en(g, t), figures: true });
          assert.equal(count(p, chartMoreFormatEn(modes)), 1, `${f.name} ${t}`);
          assert.equal(p.replace(`\n${chartMoreFormatEn(modes)}`, ""), f(en(g, t)), `${f.name} ${t}`);
        }
      }
    });
  });
  it("flag ON, a lesson that stays words: no chart clause (identical to off unless it is a shape lesson, whose shape clause stays)", () => {
    withFlag("true", () => {
      for (const [g, t] of [[10, "أشكال الانتشار"], [10, "الأقواس والقطاعات الدائرية"], [10, "معادلة الدائرة"], [7, "كتابة العدد النسبي بالصورة العشرية"], [9, "الكثافة التكرارية"]] as const) {
        for (const f of [worksheetPromptAr, quizPromptAr]) {
          const p = f({ ...ar(g, t), figures: true });
          assert.ok(!p.includes('"kind":"chart"'), `${f.name} ${t}`);
          if (!figureKindsFor(body(g, t)).length) assert.equal(p, f(ar(g, t)), `${f.name} ${t}`);
        }
      }
      for (const t of ["أشكال الانتشار", "الكثافة التكرارية", "كتابة العدد النسبي بالصورة العشرية"]) assert.deepEqual(figureKindsFor(body(9, t)), [], t);
    });
  });
  it("a lesson of slice 4 still gets its four-mode clause byte for byte, through the real prompt", () => {
    withFlag("true", () => {
      const p = worksheetPromptAr({ ...ar(3, "تمثيل البيانات بالأعمدة"), figures: true });
      assert.equal(count(p, chartFormatAr()), 1);
      assert.equal(figureClausesAr(body(3, "تمثيل البيانات بالأعمدة")), `\n${chartFormatAr()}`);
      assert.equal(figureClausesEn(body(3, "Bar Graphs", { subject: "Mathematics" })), `\n${chartFormatEn()}`);
    });
  });
  it("the pool key: a new lesson has its own key with the flag on, the plain one without", () => {
    const k = (kind: string, b: Record<string, unknown>) => generationKeys(kind, "gpt-5.4-mini", b);
    withFlag("true", () => {
      for (const [g, plain] of SERVED) {
        const b = { subject: "رياضيات", grade: `الصف ${GRADE_NAME[g]}`, topic: plain, language: "arabic" };
        for (const kind of ["worksheet", "homework", "quiz"]) {
          assert.notEqual(k(kind, { ...b, figures: true }).strictKey, k(kind, b).strictKey, `${kind} ${plain}`);
          assert.notEqual(k(kind, { ...b, figures: true }).coarseKey, k(kind, b).coarseKey, `${kind} ${plain}`);
          for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...b, figures }), k(kind, b), `${kind} ${String(figures)}`);
          const chem = { ...b, subject: "الكيمياء" };
          assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
        }
      }
      const cum = { subject: "رياضيات", grade: "الصف العاشر", topic: "أشكال الانتشار", language: "arabic" };
      assert.deepEqual(k("quiz", { ...cum, figures: true }), k("quiz", cum), "a lesson with no chart keeps the plain key");
    });
  });
});

describe("sanitize: a figure of each new mode goes through the same gate and the key check", () => {
  const FIG = (m: MoreChartMode) => JSON.parse(MORE_CHART_EXAMPLES[m]);
  const kept = (kind: "worksheet" | "quiz", f: unknown, answer: unknown, opts?: { figures?: boolean; chartModes?: readonly string[] }) => {
    const out: any = kind === "worksheet"
      ? sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual: f }] }], answerKey: [{ num: 1, answer }] }, opts)
      : sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: answer, points: 1, visual: f }] }, opts);
    const q = kind === "worksheet" ? out.sections[0].questions[0] : out.questions[0];
    assert.equal(q.text, "q", "the question stays");
    return "visual" in q ? q.visual : undefined;
  };
  const ON = { figures: true };
  const KINDS = ["worksheet", "quiz"] as const;

  it("keeps a valid figure of each mode, as the gate rebuilt it, with a key the figure determines", () => {
    const keys: [MoreChartMode, string][] = [
      ["tally", "7"], ["tally", "27"], ["tally", "9"], ["line", "25"], ["line", "20"], ["double-bar", "30"], ["double-bar", "10"], ["pie", "20"],
      ["histogram", "30"], ["histogram", "80"], ["box", "25"], ["box", "20"], ["box", "40"],
    ];
    for (const kind of KINDS) for (const [m, key] of keys) assert.deepEqual(kept(kind, FIG(m), key, ON), FIG(m), `${kind} ${m} ${key}`);
  });
  it("a key that is a printed pie share drops the drawing and keeps the question and the key; the unknown's own value is kept", () => {
    for (const kind of KINDS) {
      for (const share of ["40", "25", "15", "٤٠", "40.0"]) assert.equal(kept(kind, FIG("pie"), share, ON), undefined, `${kind} ${share}`);
      assert.deepEqual(kept(kind, FIG("pie"), "20", ON), FIG("pie"));
      assert.deepEqual(kept(kind, FIG("pie"), "٢٠", ON), FIG("pie"), "an Arabic-digit key is read");
      // two shares of the same size: the unknown's value is then ALSO printed, so it leaks
      const twin = { kind: "chart", mode: "pie", unit: "percent", items: [{ name: "كرة", value: 30 }, { name: "سباحة", value: 30 }, { name: "جري", value: 40 }], unknown: 0 };
      assert.equal(kept(kind, twin, "30", ON), undefined);
      // no unknown at all: every share is printed
      assert.equal(kept(kind, PIE_TWO, "65", ON), undefined);
      assert.deepEqual(kept(kind, PIE_TWO, "30", ON), PIE_TWO, "the difference of two shares is a thing to work out");
    }
    const out: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "40", points: 1, visual: FIG("pie") }] }, ON);
    assert.equal(out.questions[0].correctAnswer, "40");
    assert.equal("visual" in out.questions[0], false);
  });
  it("a pie key must be a bare number: a percent sign, a fraction or a list drops the drawing", () => {
    for (const kind of KINDS) for (const a of ["20%", "٢٠٪", "1/5", "20, 25"]) assert.equal(kept(kind, FIG("pie"), a, ON), undefined, a);
  });
  it("a pie with a printed total: the count a sector stands for is a determined key, a non-integer count is not", () => {
    for (const kind of KINDS) {
      // PIE_DEGREES: total 72, shares 120 90 60 45 45 (counts 24 18 12 9 9), the third sector unknown
      assert.deepEqual(kept(kind, PIE_DEGREES, "12", ON), PIE_DEGREES);
      assert.deepEqual(kept(kind, PIE_DEGREES, "24", ON), PIE_DEGREES);
      assert.deepEqual(kept(kind, PIE_DEGREES, "60", ON), PIE_DEGREES, "the unknown sector's own degrees");
      assert.equal(kept(kind, PIE_DEGREES, "45", ON), undefined, "a printed share");
      assert.equal(kept(kind, PIE_DEGREES, "13", ON), undefined);
    }
  });
  it("drops the drawing, keeping the question and the key, when a bare-number key is not one the figure determines", () => {
    const wrong: [MoreChartMode, string][] = [
      ["tally", "28"], ["line", "99"], ["line", "7"], ["double-bar", "31"], ["pie", "7"], ["histogram", "31"], ["histogram", "81"], ["box", "21"], ["box", "100"],
    ];
    for (const kind of KINDS) for (const [m, key] of wrong) assert.equal(kept(kind, FIG(m), key, ON), undefined, `${kind} ${m} ${key}`);
    const out: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "31", points: 1, visual: FIG("histogram") }] }, ON);
    assert.equal(out.questions[0].correctAnswer, "31");
    assert.equal(out.questions[0].text, "q");
    assert.equal("visual" in out.questions[0], false);
  });
  it("a fraction, a percent, a hex or an exponent key, or a list, drops every mode's drawing", () => {
    for (const kind of KINDS) for (const m of MORE_CHART_MODES) for (const a of ["13/2", "7%", "0x19", "1e1", "25, 30", "٢٥، ٣٠"]) assert.equal(kept(kind, FIG(m), a, ON), undefined, `${m} ${a}`);
  });
  it("a JSON-number key is checked like its string, for every mode", () => {
    const right: [MoreChartMode, number][] = [["tally", 12], ["line", 25], ["double-bar", 30], ["pie", 20], ["histogram", 15], ["box", 25]];
    const wrongOnes: [MoreChartMode, number][] = [["tally", 28], ["line", 99], ["double-bar", 31], ["pie", 40], ["histogram", 31], ["box", 21]];
    for (const kind of KINDS) {
      for (const [m, n] of right) assert.deepEqual(kept(kind, FIG(m), n, ON), FIG(m), `${m} ${n}`);
      for (const [m, n] of wrongOnes) assert.equal(kept(kind, FIG(m), n, ON), undefined, `${m} ${n}`);
      for (const m of MORE_CHART_MODES) assert.equal(kept(kind, FIG(m), "-0", ON), undefined, `${m} -0`);
    }
  });
  it("a key in words, or with more than one «=», cannot be judged and keeps the drawing", () => {
    for (const m of MORE_CHART_MODES) {
      assert.deepEqual(kept("worksheet", FIG(m), "الأكبر", ON), FIG(m), m);
      assert.deepEqual(kept("quiz", FIG(m), "a = b = 4", ON), FIG(m), m);
    }
  });
  it("a histogram's «which class?» key, as the offline hist_tallest family writes it, keeps its drawing; a wrong range drops it (final review I1)", () => {
    for (const kind of KINDS) {
      for (const key of ["140–149", "140-149", "١٤٠–١٤٩", "170–179", " 180 – 189 ", "x = 150-159"]) assert.deepEqual(kept(kind, FIG("histogram"), key, ON), FIG("histogram"), `${kind} ${key}`);
      for (const key of ["140-150", "141–150", "190–199", "140–149–159", "140—149", "140–"]) assert.equal(kept(kind, FIG("histogram"), key, ON), undefined, `${kind} ${key}`);
      // the same key in words is not judged, as before
      assert.deepEqual(kept(kind, FIG("histogram"), "من 140 إلى 149", ON), FIG("histogram"));
    }
  });
  it("a chart keeps only the modes its topic's lesson draws, through chartModesFor; the question and key stay (final review M2)", () => {
    const LEGACY = ["bar", "picto", "dot", "stem-leaf"] as const;
    const legacy: Record<string, unknown> = Object.fromEntries(CHART_EXAMPLES.map(e => [JSON.parse(e).mode, JSON.parse(e)]));
    const keyOf: Record<string, string> = { bar: "6", picto: "8", dot: "4", "stem-leaf": "2" };
    const lessons: [string, string[]][] = [
      ["التمثيل بالأعمدة", [...LEGACY]], // slice 4: all four of its modes, unchanged
      ["مخطط الساق والورقة", [...LEGACY]],
      ["تفسير البيانات الممثلة بجدول الإشارات", ["tally"]],
      ["التمثيل بالخطوط", ["line"]],
      ["التمثيل بالأعمدة المزدوجة", ["double-bar"]],
      ["القطاعات الدائرية", ["pie"]],
      ["المدرجات التكرارية", ["histogram", "density-histogram"]],
      ["الربيعيات", ["box"]],
      ["الجداول والمخططات التكرارية ذات الفئات", ["histogram"]], // slice 4c: G6 (equal classes)
      ["المنحنى التكراري التراكمي", ["ogive"]], // slice 4c: G10
    ];
    const fixtures = (m: string) => (LEGACY as readonly string[]).includes(m) ? legacy[m] : FIG(m as MoreChartMode);
    const keys = (m: string) => (LEGACY as readonly string[]).includes(m) ? keyOf[m]! : ({ tally: "7", line: "25", "double-bar": "30", pie: "20", histogram: "30", box: "25", "density-histogram": "170", ogive: "40" } as Record<string, string>)[m]!;
    for (const [topic, offered] of lessons) {
      const chartModes = chartModesFor(topic);
      assert.deepEqual([...chartModes].sort(), [...offered].sort(), topic);
      for (const m of [...LEGACY, ...MORE_CHART_MODES]) {
        for (const kind of KINDS) {
          const out = kept(kind, fixtures(m), keys(m), { figures: true, chartModes });
          if (offered.includes(m)) assert.deepEqual(out, fixtures(m), `${topic}: ${m} is offered and kept`);
          else assert.equal(out, undefined, `${topic}: ${m} is not offered and dropped`);
        }
      }
    }
    // no list: no mode is refused (the sanitizer's own callers that have no topic)
    for (const m of MORE_CHART_MODES) assert.deepEqual(kept("quiz", FIG(m), keys(m), { figures: true }), FIG(m));
    // flag off or not requested: still everything stripped whatever the list
    assert.equal(kept("quiz", FIG("line"), "25", { figures: false, chartModes: ["line"] }), undefined);
    // the question and its key stay
    const out: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "20", points: 1, visual: FIG("pie") }] }, { figures: true, chartModes: chartModesFor("التمثيل بالخطوط") });
    assert.equal(out.questions[0].correctAnswer, "20");
    assert.equal("visual" in out.questions[0], false);
    // a drawing that is not a chart (angles) is untouched by the chart list
    const angles = { kind: "angles", vertex: "O", rays: [{ deg: 0, label: "A" }, { deg: 50, label: "B" }, { deg: 180, label: "C" }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: "x" }] };
    assert.deepEqual(kept("quiz", angles, "130", { figures: true, chartModes: [] }), resolveFigure(angles));
  });
  it("flag off / figures not requested: every new figure is stripped, keeping the question", () => {
    for (const opts of [undefined, {}, { figures: false }]) {
      for (const m of MORE_CHART_MODES) {
        assert.equal(kept("worksheet", FIG(m), "4", opts), undefined, m);
        assert.equal(kept("quiz", FIG(m), "4", opts), undefined, m);
      }
    }
  });
  it("hostile payloads are dropped whole, __proto__ built as an own key, whatever the mode", () => {
    for (const m of MORE_CHART_MODES) {
      const own = JSON.parse(MORE_CHART_EXAMPLES[m].replace("{", '{"__proto__":{"x":1},'));
      assert.ok(Object.prototype.hasOwnProperty.call(own, "__proto__"), "the test figure has an own __proto__");
      assert.equal(kept("worksheet", own, "4", ON), undefined, `${m} own __proto__`);
      assert.equal(kept("quiz", own, "4", ON), undefined, `${m} own __proto__`);
      assert.equal(kept("quiz", { ...FIG(m), junk: 1 }, "4", ON), undefined, `${m} extra key`);
    }
    const hostile: unknown[] = [
      { ...FIG("tally"), items: [{ name: "a1", n: 2 }, { name: "b", n: 4 }] }, { ...FIG("tally"), items: [{ name: "حمراء", n: 26 }, { name: "زرقاء", n: 1 }] },
      { ...FIG("tally"), items: [{ name: "حمراء", n: 0 }, { name: "زرقاء", n: 0 }] }, { ...FIG("tally"), items: [{ name: "كرة القدم الجميلة", n: 3 }, { name: "زرقاء", n: 1 }] },
      { ...FIG("line"), step: 3 }, { ...FIG("line"), items: [{ name: "أ", value: 5 }, { name: "ب", value: 5 }, { name: "ج", value: 5 }] }, { ...FIG("line"), items: [{ name: "أ", value: 5 }, { name: "ب", value: 10 }] },
      { ...FIG("line"), items: [{ name: "أ", value: -0 }, { name: "ب", value: 10 }, { name: "ج", value: 5 }] },
      { ...FIG("double-bar"), series: ["أولاد", "أولاد"] }, { ...FIG("double-bar"), series: ["أولاد"] }, { ...FIG("double-bar"), items: [{ name: "كرة", a: 10, b: 10 }, { name: "سباحة", a: 5, b: 5 }] },
      { ...FIG("pie"), items: [{ name: "كرة", value: 50 }, { name: "سباحة", value: 49 }] }, { ...FIG("pie"), unit: "degree" }, { ...FIG("pie"), unknown: 7 }, { ...FIG("pie"), total: 0 }, { ...FIG("pie"), unit: "radian" },
      { ...FIG("histogram"), width: 0 }, { ...FIG("histogram"), from: 900, width: 100 }, { ...FIG("histogram"), counts: [0, 0] }, { ...FIG("histogram"), counts: [5] },
      { ...FIG("box"), q1: 3 }, { ...FIG("box"), min: 45, max: 5 }, { ...FIG("box"), tick: 3 }, { ...FIG("box"), min: 25, q1: 25, median: 25, q3: 25, max: 25 },
      { kind: "chart", mode: "scatter", step: 1, items: [] }, { kind: "chart", mode: "cumulative", counts: [1, 2] },
    ];
    for (const f of hostile) {
      assert.equal(kept("worksheet", f, "4", ON), undefined, JSON.stringify(f));
      assert.equal(kept("quiz", f, "4", ON), undefined, JSON.stringify(f));
    }
  });
});

describe("the drawings of the new lessons are checked with the dispatch slice 4 built, unchanged", () => {
  it("figureKindsFor and the clause agree about which topics take a chart at all", () => {
    withFlag("true", () => {
      for (const [g, plain] of SERVED) {
        const [vowelled] = lesson(g, plain);
        for (const t of [plain, vowelled]) {
          const b = body(g, t);
          assert.ok(figureClausesAr(b).includes(MORE_CHART_EXAMPLES[chartModesFor(plain)[0] as MoreChartMode]), t);
          assert.ok(figureClausesEn(b).length > 0, t);
        }
      }
    });
  });
});
