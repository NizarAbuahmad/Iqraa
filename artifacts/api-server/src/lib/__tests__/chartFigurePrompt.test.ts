import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import {
  ANGLES_EXAMPLES,
  CHART_EXAMPLES,
  chartFormatAr,
  chartFormatEn,
  chartModesFor,
  COUNTERS_EXAMPLES,
  countersFormatAr,
  countersFormatEn,
  figureClausesAr,
  figureClausesEn,
  figureKindsFor,
  lineFormatAr,
  lineFormatEn,
  shapeFormatAr,
  shapeFormatEn,
  wantsFigures,
} from "../figurePrompt.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

const MATHS = "الرياضيات";
const body = (grade: unknown, topic: string, extra: Record<string, unknown> = {}) => ({ subject: MATHS, grade, topic, figures: true, ...extra });
const count = (s: string, sub: string) => s.split(sub).length - 1;

const G1_PICTO = "تمثيل البيانات بالصور";
const G2_PICTO = "تفسير البيانات الممثلة بالصور";
const G3_BAR = "تمثيل البيانات بالأعمدة";
const G4_DOT = "تمثيل البيانات بالنقاط";
const G7_STEM = "التمثيل بالساق والورقة";

describe("the chart format the model is told", () => {
  it("every worked example passes the gate unchanged, one per mode", () => {
    const modes = CHART_EXAMPLES.map(ex => JSON.parse(ex).mode).sort();
    assert.deepEqual(modes, ["bar", "dot", "picto", "stem-leaf"]);
    for (const ex of CHART_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.equal(raw.kind, "chart");
      assert.deepEqual(resolveFigure(raw), raw, ex);
    }
  });
  it("its numbers are printed in the phrase that carries them, in both languages", () => {
    const en = chartFormatEn();
    const ar = chartFormatAr();
    const steps = L.chartSteps.join(", ");
    const each = L.chartEach.join(", ");
    for (const [text, phrases] of [
      [en, [
        `${L.chartBarMin} to ${L.chartBarMax} columns`, `one of ${steps}`, `from 0 to ${L.chartValueMax}`,
        `at most ${L.chartMaxIntervals - 1} steps`, `at most ${L.chartBarNameMax} characters`, `1 to ${L.chartNameMax} letters`,
        `${L.chartPictoMin} to ${L.chartPictoMax} rows`, `one of ${each}`, `from 0 to ${L.chartPictoN}`, `at most ${L.chartPictoTotal} symbols`,
        `from 0 to ${L.chartDotAxisMax}`, `${L.chartDotSpanMin} <= to - from <= ${L.chartDotSpanMax}`, `each from 0 to ${L.chartDotCount}`, `at most ${L.chartDotTotal} dots`,
        `${L.chartStemMin} to ${L.chartStemMax} rows`, `from 0 to ${L.chartStemValueMax}`, `from 0 to ${L.chartLeafMax}`, `at most ${L.chartLeavesPerRow} in a row`, `at most ${L.chartLeafTotal} in all`,
      ]],
      [ar, [
        `من ${L.chartBarMin} إلى ${L.chartBarMax} أعمدة`, `واحدة من ${steps}`, `من 0 إلى ${L.chartValueMax}`,
        `${L.chartMaxIntervals - 1} خطوات على الأكثر`, `${L.chartBarNameMax} أحرف على الأكثر`, `من 1 إلى ${L.chartNameMax} حرفًا`,
        `من ${L.chartPictoMin} إلى ${L.chartPictoMax} صفوف`, `واحدة من ${each}`, `من 0 إلى ${L.chartPictoN}`, `${L.chartPictoTotal} رمزًا على الأكثر`,
        `من 0 إلى ${L.chartDotAxisMax}`, `${L.chartDotSpanMin} <= to - from <= ${L.chartDotSpanMax}`, `من 0 إلى ${L.chartDotCount}`, `${L.chartDotTotal} نقطة على الأكثر`,
        `من ${L.chartStemMin} إلى ${L.chartStemMax} صفوف`, `من 0 إلى ${L.chartStemValueMax}`, `من 0 إلى ${L.chartLeafMax}`, `${L.chartLeavesPerRow} في الصف على الأكثر`, `${L.chartLeafTotal} في المجموع على الأكثر`,
      ]],
    ] as const) {
      for (const p of phrases) assert.ok(text.includes(p), `«${p}»`);
      for (const s of L.chartSymbols) assert.ok(text.includes(`"${s}"`), s);
    }
  });
  it("every limit the clause prints changes it when changed (generated at call time), in both languages; a NEW chart limit must be classified here", () => {
    const limits = L as unknown as Record<string, unknown>;
    const printed: Record<string, unknown> = {
      chartNameMax: 77, chartBarNameMax: 66,
      chartBarMin: 3, chartBarMax: 7, chartValueMax: 101, chartSteps: [...L.chartSteps, 500], chartMaxIntervals: 12,
      chartPictoMin: 3, chartPictoMax: 9, chartPictoN: 11, chartEach: [...L.chartEach, 500], chartPictoTotal: 41, chartSymbols: [...L.chartSymbols, "hexagon"],
      chartDotAxisMax: 101, chartDotSpanMin: 2, chartDotSpanMax: 13, chartDotCount: 9, chartDotTotal: 41,
      chartStemMin: 3, chartStemMax: 9, chartStemValueMax: 98, chartLeafMax: 8, chartLeavesPerRow: 11, chartLeafTotal: 42,
    };
    // The limits of slice 4b's six modes and slice 4c's two (ogive, density-histogram) are printed by THEIR clause (`chartMoreFigurePrompt.test.ts` classifies each one) and by none of this one:
    // a four-mode topic's clause must not move when a pie chart's limit does.
    const MORE = /^chart(Tally|Line|Dbar|Pie|Hist|Box|Ogive|Density)/;
    const all = Object.keys(L).filter(k => k.startsWith("chart") && !MORE.test(k));
    for (const name of all) assert.ok(name in printed, `${name} is a chart limit: print it in the clause and list it here`);
    for (const name of Object.keys(L).filter(k => MORE.test(k))) {
      const before = limits[name];
      const en = chartFormatEn();
      const ar = chartFormatAr();
      try {
        limits[name] = typeof before === "number" ? before + 7 : [...(before as number[]), 500];
        assert.equal(chartFormatEn(), en, `${name} is not in the four-mode English clause`);
        assert.equal(chartFormatAr(), ar, `${name} is not in the four-mode Arabic clause`);
      } finally {
        limits[name] = before;
      }
    }
    for (const [name, changed] of Object.entries(printed)) {
      const before = limits[name];
      const en = chartFormatEn();
      const ar = chartFormatAr();
      try {
        limits[name] = changed;
        assert.notEqual(chartFormatEn(), en, `${name} in the English clause`);
        assert.notEqual(chartFormatAr(), ar, `${name} in the Arabic clause`);
      } finally {
        limits[name] = before;
      }
      assert.equal(chartFormatEn(), en, name);
      assert.equal(chartFormatAr(), ar, name);
    }
  });
  it("states the gate's real rules: headroom, multiples of step, no value labels, names, no key line, sorted leaves", () => {
    const en = chartFormatEn();
    assert.match(en, /multiple of "step"/);
    assert.match(en, /one gridline above/);
    assert.match(en, /no value on any column/);
    assert.match(en, /all different|distinct/);
    assert.match(en, /no digit, no operator, no punctuation/);
    assert.match(en, /standalone x/);
    assert.match(en, /key line/);
    assert.match(en, /consecutive and increasing/);
    assert.match(en, /"leaves":\[\]/);
    assert.match(en, /smallest to largest \(a digit may repeat\)/);
    assert.doesNotMatch(en, /ascending/);
    assert.match(en, /10 \* stem \+ leaf/);
    assert.match(en, /Arabic or Latin/);
    const ar = chartFormatAr();
    assert.match(ar, /من مضاعفات "step"/);
    assert.match(ar, /خط شبكة واحد فوقه/);
    assert.match(ar, /لا قيمة على أي عمود/);
    assert.match(ar, /لا يتكرر اسم/);
    assert.match(ar, /لا رقمًا ولا رمز عملية ولا علامة ترقيم|رقمًا ولا رمز عملية ولا علامة ترقيم/);
    assert.match(ar, /x منفردًا/);
    assert.match(ar, /سطر مفتاح/);
    assert.match(ar, /متتالية ومتزايدة/);
    assert.match(ar, /"leaves":\[\]/);
    assert.match(ar, /من الأصغر إلى الأكبر، ويجوز تكرار الرقم/);
    assert.doesNotMatch(ar, /تصاعد/);
    assert.match(ar, /10 \* stem \+ leaf/);
    assert.match(ar, /عربية أو لاتينية/);
  });
  it("tells the model a name carries no vowel marks (the gate refuses them and drops the drawing), in both languages", () => {
    assert.match(chartFormatEn(), /no vowel marks \(harakat\)/);
    assert.match(chartFormatAr(), /بلا حركات \(تشكيل\)/);
    assert.equal(chartFormatEn().includes("no vowel marks (harakat)"), true);
  });
  it("describes the stem-and-leaf heading as drawn: two words either side of a rule, and no bar character claimed", () => {
    const en = chartFormatEn();
    const ar = chartFormatAr();
    assert.match(en, /under the heading Stem \| Leaf \(two words either side of the rule\)/);
    assert.doesNotMatch(en, /«الساق/, "an English clause no longer names the Arabic heading");
    assert.match(en, /with no bar character drawn/);
    assert.match(ar, /«الساق» و«الورقة» على جانبي الخط الفاصل/);
    assert.doesNotMatch(ar, /«الساق \| الورقة»/);
  });
  it("one drawing per question as visual, never inside its text, never naming a textbook figure, in both languages", () => {
    const en = chartFormatEn();
    assert.match(en, /ONE drawing/);
    assert.match(en, /"visual"/);
    assert.match(en, /never inside its text/i);
    assert.match(en, /textbook figure/i);
    const ar = chartFormatAr();
    assert.match(ar, /رسمًا واحدًا/);
    assert.match(ar, /"visual"/);
    assert.match(ar, /لا داخل نصه/);
    assert.match(ar, /الكتاب/);
  });
  it("the question text must not state the data or any number read from the drawing, with the cats example, in both languages", () => {
    const en = chartFormatEn();
    assert.match(en, /question text must never state the data/);
    assert.match(en, /any number the student is meant to read/);
    assert.match(en, /How many cats are there\?/);
    assert.doesNotMatch(en, /؟/);
    const ar = chartFormatAr();
    assert.match(ar, /ألّا يذكر نص السؤال البيانات/);
    assert.match(ar, /أي عدد يُراد من الطالب أن يقرأه/);
    assert.match(ar, /«كم عدد القطط؟»/);
    assert.match(ar, /«القطط ٤ فكم/);
  });
  it("tells the model not to ask a dot plot's smallest, largest or range, nor the number of stems (the description states them)", () => {
    const en = chartFormatEn();
    assert.match(en, /smallest value, the largest value or the range of a dot plot/);
    assert.match(en, /number of stems/);
    assert.match(en, /text description/);
    const ar = chartFormatAr();
    assert.match(ar, /أصغر قيمة أو أكبر قيمة أو مدى التمثيل بالنقاط/);
    assert.match(ar, /عدد السيقان/);
    assert.match(ar, /الوصف النصي/);
  });
  it("the key is a bare number the drawing determines, a decimal as 23.5, per mode, in both languages", () => {
    const en = chartFormatEn();
    assert.match(en, /answer key/i);
    assert.match(en, /bare number/);
    assert.match(en, /determines/);
    assert.match(en, /"23\.5"/);
    assert.match(en, /median \(it may end in \.5\)/);
    assert.match(en, /the sum or difference of two columns/);
    assert.match(en, /what one symbol stands for/);
    assert.match(en, /the value with the most dots/);
    assert.match(en, /10 \* stem \+ leaf\)/);
    assert.match(en, /drops the drawing and keeps the question/);
    const ar = chartFormatAr();
    assert.match(ar, /مفتاح الإجابة/);
    assert.match(ar, /عددًا مجردًا/);
    assert.match(ar, /يحدده الرسم/);
    assert.match(ar, /"23\.5"/);
    assert.match(ar, /الوسيط \(وقد ينتهي بـ \.5\)/);
    assert.match(ar, /مجموع عمودين أو الفرق بينهما/);
    assert.match(ar, /ما يمثله الرمز الواحد/);
    assert.match(ar, /القيمة التي فوقها أكبر عدد من النقاط/);
    assert.match(ar, /يُحذف به الرسم ويبقى السؤال/);
  });
  it("an English paper keeps English words in the question text; names in the drawing may be Arabic or Latin as the lesson is", () => {
    assert.match(chartFormatEn(), /English paper/);
    assert.match(chartFormatEn(), /as the lesson is/);
    assert.match(chartFormatEn(), /written as in the drawing/);
    assert.match(chartFormatAr(), /كما في الرسم/);
  });
  it("does not touch the other clauses", () => {
    const en = chartFormatEn();
    for (const other of [shapeFormatEn(), lineFormatEn(), countersFormatEn()]) assert.ok(!en.includes(other));
    assert.ok(!en.includes('"kind":"number-line"') && !en.includes('"kind":"shape"') && !en.includes('"kind":"counters"') && !en.includes('"kind":"angles"'));
    for (const other of [shapeFormatAr(), lineFormatAr(), countersFormatAr()]) assert.ok(!chartFormatAr().includes(other));
  });
});

describe("figureKindsFor: the chart kind", () => {
  it("flag off: empty for every chart topic", () => {
    for (const v of [undefined, "false", "1", "TRUE", ""]) {
      withFlag(v, () => {
        for (const [g, t] of [["الصف الأول", G1_PICTO], ["الصف الثالث", G3_BAR], ["الصف الرابع", G4_DOT], ["السابع", G7_STEM]] as const) {
          assert.deepEqual(figureKindsFor(body(g, t)), [], `${v} ${t}`);
          assert.equal(wantsFigures(body(g, t)), false);
        }
      });
    }
  });
  it("flag on: the lessons the live path serves each get exactly [chart]", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("الصف الثالث", G3_BAR)), ["chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الثالث", "تفسير البيانات الممثلة بالأعمدة")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الرابع", G3_BAR)), ["chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الرابع", G4_DOT)), ["chart"]);
      assert.deepEqual(figureKindsFor(body("السابع", G7_STEM)), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 7", "Stem-and-Leaf Plots")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 4", "Dot Plots")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 4", "Bar Graphs")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 3", "Representing Data with Bar Graphs")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 3", "Interpreting Bar Graph Data")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Pictographs")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Interpreting Pictographs")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 2", "Reading a picture graph")), ["chart"]);
      assert.equal(wantsFigures(body("الصف الثالث", G3_BAR)), true);
    });
  });
  it("Grades 1 and 2 picture-graph topics get ONLY chart: the broad counters and line words are not in them (the interplay is pinned)", () => {
    withFlag("true", () => {
      for (const g of ["الصف الأول", "الصف الثاني"]) {
        for (const t of [G1_PICTO, G2_PICTO, "تفسير بيانات ممثلة بالصور", "جمع البيانات وتنظيمها بالصور"]) {
          assert.deepEqual(figureKindsFor(body(g, t)), ["chart"], `${g} ${t}`);
        }
      }
      // a Grade 1 topic that names the broad counters words as well takes both, counters first (the clause order)
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الجمع والتمثيل بالصور")), ["counters", "chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الطرح وتمثيل البيانات بالصور")), ["counters", "chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الجمع على خط الأعداد وتمثيل البيانات بالصور")), ["number-line", "chart"]);
    });
  });
  it("no grade gate: the grade can be anything or missing", () => {
    withFlag("true", () => {
      for (const g of [undefined, null, "", "الصف العاشر", 3, "Grade 9"]) assert.deepEqual(figureKindsFor(body(g, G3_BAR)), ["chart"], String(g));
      assert.deepEqual(figureKindsFor({ subject: MATHS, topic: G4_DOT, figures: true }), ["chart"]);
    });
  });
  it("a diacritized title (the curriculum files carry harakat) matches too", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("الصف الأول", "تَمْثيلُ الْبَياناتِ بِالصُّوَرِ")), ["chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الثالث", "تَمْثيلُ البَياناتِ بِالأَعْمِدَةِ")), ["chart"]);
      // the double bar graph has a clause of its own now (slice 4b), not this one
      assert.deepEqual(figureKindsFor(body("الصف الخامس", "التَّمْثيلُ بِالأَعْمِدَةِ الْمُزْدَوَجَةِ")), ["chart"]);
      assert.deepEqual(chartModesFor("التَّمْثيلُ بِالأَعْمِدَةِ الْمُزْدَوَجَةِ"), ["double-bar"]);
    });
  });
  it("other charts are other drawings: double bar, line graph, histogram, pie and box plot take the clause of their own mode (slice 4b), never the four-mode one", () => {
    withFlag("true", () => {
      for (const t of ["التمثيل بالأعمدة المزدوجة", "التمثيل بالخطوط", "المدرج التكراري", "القطاعات الدائرية", "Double Bar Graphs", "Line Graphs", "Histogram", "Pie Charts", "Box plot"]) {
        assert.deepEqual(figureKindsFor(body("الصف الخامس", t)), ["chart"], t);
        for (const old of ["bar", "picto", "dot", "stem-leaf"]) assert.ok(!chartModesFor(t).includes(old), `${t} ${old}`);
      }
    });
  });
  it("what no template draws stays words: scatter, a box named only as a shape, a bar and line mixed topic, a pie as a part of a word", () => {
    withFlag("true", () => {
      for (const t of ["مخطط الانتشار", "التمثيل بالصندوق", "Scatter plot", "تمثيل البيانات بالأعمدة والخطوط", "التمثيل بالقطاعات الدائرية"]) assert.deepEqual(figureKindsFor(body("الصف الخامس", t)), [], t);
    });
  });
  it("«بالصورة» (in the form of) is not «بالصور» (with pictures): G7 and G8 lessons that end in بالصورة get nothing", () => {
    withFlag("true", () => {
      for (const t of ["كتابة العدد النسبي بالصورة العشرية", "المعادلة الخطية بالصورة القياسية", "كتابة العدد بالصورة العلمية"]) {
        assert.deepEqual(figureKindsFor(body("السابع", t)), [], t);
        assert.deepEqual(figureKindsFor(body("الصف الثامن", t)), [], t);
      }
    });
  });
  it("the English Grade 2 picture-graph titles, and a title with «pie» inside a word, are charts; a real pie chart is not", () => {
    withFlag("true", () => {
      for (const t of ["Representing Data with Pictures", "Interpreting Data Represented with Pictures", "Pictographs", "Interpreting Pictographs", "Bar Graphs", "Dot Plots", "Stem-and-Leaf Plots", "Reading a bar graph: a piece of data"]) {
        assert.deepEqual(figureKindsFor(body("Grade 2", t, { subject: "Mathematics" })), ["chart"], t);
      }
      // a real pie chart is the sector lesson's, with a clause of its own (slice 4b)
      for (const t of ["Pie Charts", "Reading a pie chart", "Pie graph"]) assert.deepEqual(chartModesFor(t), ["pie"], t);
      assert.deepEqual(figureKindsFor(body("Grade 2", "Telling Stories with Data", { subject: "Mathematics" })), [], "«data» alone names no chart");
    });
  });
  it("«الاعمدة» without the hamza is the bar graph too; the bare word of an unrelated lesson is not", () => {
    withFlag("true", () => {
      for (const t of ["تمثيل البيانات بالاعمدة", "تفسير البيانات الممثلة بالاعمدة", "تمثيل البيانات بالأعمدة", "تفسير البيانات الممثلة بالأعمدة"]) assert.deepEqual(figureKindsFor(body("الصف الثالث", t)), ["chart"], t);
      for (const t of ["الجمع بالأعمدة", "الطرح بالأعمدة", "جمع الأعداد بالأعمدة"]) assert.deepEqual(figureKindsFor(body("الصف الثالث", t)), [], t);
      assert.deepEqual(chartModesFor("التمثيل بالاعمدة المزدوجة"), ["double-bar"], "the double bar lesson, without the hamza, is a double bar graph and not the single-series clause");
    });
  });
  it("every Grade 1-7 maths title in the curriculum that names a drawable chart gets chart; the rest of the data titles get none", () => {
    withFlag("true", () => {
      const yes: [string, string][] = [
        ["الصف الأول", "تَمْثيلُ الْبَياناتِ بِالصُّوَرِ"], ["الصف الأول", "تَفْسيرُ بَياناتٍ مُمَثَّلَةٍ بِالصُّوَرِ"],
        ["الصف الثاني", "تَمْثيلُ الْبَياناتِ بِالصُّوَرِ"], ["الصف الثاني", "تَفْسيرُ الْبَياناتِ الْمُمَثَّلَةِ بِالصُّوَرِ"],
        ["الصف الثالث", "تَمْثيلُ البَياناتِ بِالأَعْمِدَةِ"], ["الصف الثالث", "تَفْسيرُ البَياناتِ المُمَثَّلَةِ بِالأَعْمِدَةِ"],
        ["الصف الرابع", "تَمْثيلُ البَياناتِ بِالنِّقاطِ"], ["الصف الرابع", "تَمْثيلُ البَياناتِ بِالأَعْمِدَةِ"], ["السابع", "التمثيل بالساق والورقة"],
        // slice 4b: the lessons that follow, each with a clause of its own
        ["الصف الثاني", "تَفْسيرُ الْبَياناتِ الْمُمَثَّلَةِ بِجَدْوَلِ الْإِشاراتِ"], ["الصف الخامس", "التَّمْثيلُ بِالخُطوطِ"], ["السادس", "القِطاعاتُ الدّائِرِيَّةُ"],
      ];
      for (const [g, t] of yes) assert.deepEqual(figureKindsFor(body(g, t)), ["chart"], t);
      const no: [string, string][] = [
        ["الصف الأول", "جَداوِلُ الْبَياناتِ"], ["الصف الثاني", "جَمْعُ الْبَياناتِ وَتَنْظيمُها"],
        ["الصف الثالث", "الجَدْوَلُ ذو الاتِّجاهَيْنِ"], ["الصف الخامس", "الْوَسَطُ الْحِسابِيُّ"],
        ["السادس", "الجَداوِلُ التَّكْرارِيَّةُ"], ["السابع", "الوسيط، والمنوال، والمدى"],
      ];
      for (const [g, t] of no) assert.deepEqual(figureKindsFor(body(g, t)), [], t);
    });
  });
  it("non-maths, figures not literally true, no topic: none", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor({ ...body("الصف الثالث", G3_BAR), subject: "الكيمياء" }), []);
      for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(figureKindsFor({ ...body("الصف الثالث", G3_BAR), figures }), [], String(figures));
      assert.deepEqual(figureKindsFor({ ...body("الصف الثالث", G3_BAR), topic: undefined }), []);
    });
  });
  it("what slices 1a-3 gave for their own topics is unchanged", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الجمع باستعمال خط الأعداد")), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الآحاد والعشرات")), ["counters"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Tens and ones")), ["counters"]);
      assert.deepEqual(figureKindsFor(body("السابع", "مساحة المثلث")), ["shape"]);
      assert.deepEqual(figureKindsFor(body("السابع", "زوايا المثلث")), ["angles", "shape", "triangles"]);
      assert.deepEqual(figureKindsFor(body("Grade 7", "Angle relations")), ["angles"]);
      assert.deepEqual(figureKindsFor(body("السابع", "الكسور")), []);
      assert.deepEqual(figureKindsFor(body("الصف الثالث", "الجمع")), []);
    });
  });
});

describe("the four prompts and the chart clause", () => {
  const ar = (grade: string, topic: string) => ({ subject: MATHS, grade, topic, numQuestions: 8 });
  const en = (grade: string, topic: string) => ({ subject: "Mathematics", grade, topic, numQuestions: 8 });
  const CASES: [string, string, string][] = [["الصف الأول", G1_PICTO, "Pictographs"], ["الصف الثالث", G3_BAR, "Bar Graphs"], ["الصف الرابع", G4_DOT, "Dot Plots"], ["السابع", G7_STEM, "Stem-and-Leaf Plots"]];

  it("flag OFF: byte-identical to the same request without figures, every chart topic", () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      withFlag(v, () => {
        for (const [g, t, e] of CASES) {
          for (const f of [worksheetPromptAr, quizPromptAr]) assert.equal(f({ ...ar(g, t), figures: true }), f(ar(g, t)), `${f.name} ${t}`);
          for (const f of [worksheetPromptEn, quizPromptEn]) assert.equal(f({ ...en(g, e), figures: true }), f(en(g, e)), `${f.name} ${e}`);
        }
      });
    }
  });
  it("flag ON: the chart clause once, and only it, appended at the end of the figure clauses", () => {
    withFlag("true", () => {
      for (const [g, t, e] of CASES) {
        for (const f of [worksheetPromptAr, quizPromptAr]) {
          const p = f({ ...ar(g, t), figures: true });
          assert.equal(count(p, chartFormatAr()), 1, `${f.name} ${t}`);
          assert.equal(p.replace(`\n${chartFormatAr()}`, ""), f(ar(g, t)), `${f.name} ${t}`);
          for (const other of [shapeFormatAr(), lineFormatAr(), countersFormatAr()]) assert.ok(!p.includes(other));
        }
        for (const f of [worksheetPromptEn, quizPromptEn]) {
          const p = f({ ...en(g, e), figures: true });
          assert.equal(count(p, chartFormatEn()), 1, `${f.name} ${e}`);
          assert.equal(p.replace(`\n${chartFormatEn()}`, ""), f(en(g, e)), `${f.name} ${e}`);
        }
      }
    });
  });
  it("flag ON, a topic that is not a chart or an excluded chart: identical to off", () => {
    withFlag("true", () => {
      for (const t of ["أشكال الانتشار", "مخطط الانتشار", "الكسور"]) {
        for (const f of [worksheetPromptAr, quizPromptAr]) assert.equal(f({ ...ar("الصف الخامس", t), figures: true }), f(ar("الصف الخامس", t)), `${f.name} ${t}`);
      }
      for (const f of [worksheetPromptAr, quizPromptAr]) assert.equal(f({ ...ar("الصف الثالث", G3_BAR) }), f(ar("الصف الثالث", G3_BAR)), "figures not requested");
    });
  });
  it("the chart clause comes last, after angles, shape, number-line and counters", () => {
    withFlag("true", () => {
      const a = body("السابع", "زوايا المثلث والتمثيل بالأعمدة");
      assert.deepEqual(figureKindsFor(a), ["angles", "shape", "triangles", "chart"]);
      const clauseAr = figureClausesAr(a);
      assert.ok(clauseAr.indexOf(shapeFormatAr()) < clauseAr.indexOf(chartFormatAr()));
      assert.ok(clauseAr.endsWith(`\n${chartFormatAr()}`));
      assert.ok(figureClausesEn(a).endsWith(`\n${chartFormatEn()}`));
      const c = body("الصف الأول", "الجمع والتمثيل بالصور");
      assert.ok(figureClausesAr(c).indexOf(countersFormatAr()) < figureClausesAr(c).indexOf(chartFormatAr()));
      assert.ok(figureClausesEn(c).endsWith(`\n${chartFormatEn()}`));
      const l = body("الصف الأول", "خط الأعداد وتمثيل البيانات بالصور");
      assert.ok(figureClausesEn(l).indexOf(lineFormatEn()) < figureClausesEn(l).indexOf(chartFormatEn()));
    });
  });
  it("the other examples are untouched", () => {
    assert.equal(ANGLES_EXAMPLES.length, 3);
    assert.equal(COUNTERS_EXAMPLES.length, 3);
  });
});

describe("sanitize: a chart goes through the same gate and the key check", () => {
  const BAR = JSON.parse(CHART_EXAMPLES.find(ex => JSON.parse(ex).mode === "bar")!);
  const PICTO = JSON.parse(CHART_EXAMPLES.find(ex => JSON.parse(ex).mode === "picto")!);
  const DOT = JSON.parse(CHART_EXAMPLES.find(ex => JSON.parse(ex).mode === "dot")!);
  const STEM = JSON.parse(CHART_EXAMPLES.find(ex => JSON.parse(ex).mode === "stem-leaf")!);
  const kept = (kind: "worksheet" | "quiz", f: unknown, answer: unknown, opts?: { figures?: boolean }) => {
    const out: any = kind === "worksheet"
      ? sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual: f }] }], answerKey: [{ num: 1, answer }] }, opts)
      : sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: answer, points: 1, visual: f }] }, opts);
    const q = kind === "worksheet" ? out.sections[0].questions[0] : out.questions[0];
    assert.equal(q.text, "q", "the question stays");
    return "visual" in q ? q.visual : undefined;
  };
  const ON = { figures: true };
  /** The sum of the bar values (no key the model spells is checked against a number it would not compute). */
  const total = (f: { items: { value?: number; n?: number }[] }) => f.items.reduce((a, i) => a + (i.value ?? i.n ?? 0), 0);

  it("keeps a valid chart of each mode, as the gate rebuilt it, in a worksheet and a quiz", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.deepEqual(kept(kind, { ...BAR, junk: 1 }, String(BAR.items[0].value), ON), undefined, "an extra key fails the whole drawing");
      assert.deepEqual(kept(kind, BAR, String(BAR.items[0].value), ON), BAR);
      assert.deepEqual(kept(kind, BAR, String(total(BAR)), ON), BAR);
      assert.deepEqual(kept(kind, PICTO, String(PICTO.items[0].n * PICTO.each), ON), PICTO);
      assert.deepEqual(kept(kind, DOT, String(DOT.counts[0]), ON), DOT);
      assert.deepEqual(kept(kind, STEM, "23.5", ON), STEM, "a median ending in .5");
      assert.deepEqual(kept(kind, STEM, String(STEM.rows[0].leaves.length), ON), STEM);
    }
  });
  it("drops the drawing, keeping the question and the key, when a bare-number key is not one the chart determines", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.equal(kept(kind, BAR, String(total(BAR) + 1), ON), undefined);
      assert.equal(kept(kind, PICTO, String(total(PICTO) * PICTO.each + 1), ON), undefined);
      assert.equal(kept(kind, DOT, "99", ON), undefined);
      assert.equal(kept(kind, STEM, "25", ON), undefined);
      assert.equal(kept(kind, STEM, "23.4", ON), undefined);
    }
    const out: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "99", points: 1, visual: DOT }] }, ON);
    assert.equal(out.questions[0].correctAnswer, "99");
    assert.equal("visual" in out.questions[0], false);
  });
  it("an Arabic-decimal key is read and kept; a tie list «4, 5» is not one number and drops the drawing", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.deepEqual(kept(kind, STEM, "٢٣٫٥", ON), STEM);
      assert.deepEqual(kept(kind, STEM, "23,5", ON), STEM);
      assert.equal(kept(kind, STEM, "4, 5", ON), undefined);
      assert.equal(kept(kind, STEM, "٤، ٥", ON), undefined);
    }
  });
  it("a fraction, a percent, a hex or an exponent key drops the drawing and keeps the question and the key", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      for (const a of ["13/2", "3 1/2", "7%", "0x6", "1e1", "37/2"]) assert.equal(kept(kind, BAR, a, ON), undefined, a);
    }
    const out: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "37/2", points: 1, visual: STEM }] }, ON);
    assert.equal(out.questions[0].correctAnswer, "37/2");
    assert.equal("visual" in out.questions[0], false);
  });
  it("a key in words, or with more than one «=», cannot be judged and keeps the drawing", () => {
    assert.deepEqual(kept("worksheet", BAR, "تفاح", ON), BAR);
    assert.deepEqual(kept("worksheet", PICTO, "الطيور", ON), PICTO);
    assert.deepEqual(kept("quiz", DOT, "a = b = 4", ON), DOT);
  });
  it("a JSON-number key is checked like its string, for every mode", () => {
    assert.deepEqual(kept("worksheet", DOT, DOT.counts[2], ON), DOT);
    assert.equal(kept("worksheet", DOT, 99, ON), undefined);
    assert.deepEqual(kept("quiz", STEM, 23.5, ON), STEM);
    assert.equal(kept("quiz", STEM, 23.4, ON), undefined);
    assert.deepEqual(kept("quiz", BAR, BAR.items[1].value, ON), BAR);
    assert.equal(kept("quiz", BAR, total(BAR) + 1, ON), undefined);
    assert.equal(kept("worksheet", BAR, "-0", ON), undefined, "a signed zero never agrees");
  });
  it("flag off / figures not requested: every chart is stripped, keeping the question", () => {
    for (const opts of [undefined, {}, { figures: false }]) {
      for (const f of [BAR, PICTO, DOT, STEM]) {
        assert.equal(kept("worksheet", f, "4", opts), undefined);
        assert.equal(kept("quiz", f, "4", opts), undefined);
      }
    }
  });
  it("hostile payloads are dropped whole, __proto__ built as an own key", () => {
    const protoOwn = JSON.parse(`{"__proto__":{"x":1},"kind":"chart","mode":"dot","from":0,"to":3,"counts":[1,2,0,1]}`);
    assert.ok(Object.prototype.hasOwnProperty.call(protoOwn, "__proto__"), "the test figure has an own __proto__");
    const hostile = [
      protoOwn, { ...BAR, mode: "scatter" }, { ...BAR, mode: "cumulative" }, { ...BAR, step: 3 }, { ...BAR, items: [{ name: "a1", value: 2 }, { name: "b", value: 4 }] },
      { ...BAR, items: [{ name: "تفاح", value: 3 }, { name: "موز", value: 4 }] }, { ...BAR, items: [{ name: "تفاح", value: 2 }, { name: "تفاح", value: 4 }] },
      { ...PICTO, each: 3 }, { ...PICTO, items: [{ name: "قطط", n: 11 }, { name: "كلاب", n: 1 }] },
      { ...DOT, from: -1 }, { ...DOT, counts: [1, 2] }, { ...DOT, from: 0, to: 99 },
      { ...STEM, rows: [{ stem: 1, leaves: [5, 2] }, { stem: 2, leaves: [1] }] }, { ...STEM, rows: [{ stem: 1, leaves: [1] }, { stem: 3, leaves: [1] }] },
      { kind: "chart" }, { kind: "chart", mode: "bar", step: 1, items: Object.assign([], { length: 3 }) },
    ];
    for (const f of hostile) {
      assert.equal(kept("worksheet", f, "4", ON), undefined, JSON.stringify(f));
      assert.equal(kept("quiz", f, "4", ON), undefined, JSON.stringify(f));
    }
  });
});
