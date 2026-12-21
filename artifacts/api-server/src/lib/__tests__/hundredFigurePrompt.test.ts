import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import {
  countersFormatAr,
  countersFormatEn,
  figureKindsFor,
  HUNDRED_EXAMPLES,
  hundredFormatAr,
  hundredFormatEn,
  lineFormatAr,
  lineFormatEn,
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
const CHART_TITLE = "لوحة الأعداد";

describe("the hundred-chart format the model is told", () => {
  it("every worked example passes the gate unchanged, and covers an empty cell, a pattern and a coloured neighbour", () => {
    assert.ok(HUNDRED_EXAMPLES.length >= 3);
    for (const ex of HUNDRED_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
      assert.equal(raw.kind, "hundred-chart");
    }
    assert.ok(HUNDRED_EXAMPLES.some(ex => JSON.parse(ex).hidden.length === 1 && JSON.parse(ex).shaded.length === 0));
    assert.ok(HUNDRED_EXAMPLES.some(ex => JSON.parse(ex).shaded.length >= 3));
    assert.ok(HUNDRED_EXAMPLES.some(ex => JSON.parse(ex).hidden.length === 1 && JSON.parse(ex).shaded.length === 1));
  });
  it("its numbers come from FIGURE_LIMITS, in both languages", () => {
    for (const text of [hundredFormatAr(), hundredFormatEn()]) {
      for (const n of [L.hundredRows - 1, L.hundredRows, L.hundredMaxHidden, L.hundredMaxShaded]) assert.ok(text.includes(String(n)), `${n} in «${text.slice(0, 60)}…»`);
    }
  });
  it("every limit the clause prints changes it when changed, in both languages", () => {
    const limits = L as unknown as Record<string, unknown>;
    const printed: Record<string, unknown> = { hundredRows: 11, hundredMaxHidden: 9, hundredMaxShaded: 19 };
    for (const [name, changed] of Object.entries(printed)) {
      const before = limits[name];
      const en = hundredFormatEn();
      const ar = hundredFormatAr();
      try {
        limits[name] = changed;
        assert.notEqual(hundredFormatEn(), en, `${name} in the English clause`);
        assert.notEqual(hundredFormatAr(), ar, `${name} in the Arabic clause`);
      } finally {
        limits[name] = before;
      }
      assert.equal(hundredFormatEn(), en, name);
      assert.equal(hundredFormatAr(), ar, name);
    }
  });
  it("says the empty cell is the answer and is never named in the stem, and the key must be one the chart determines", () => {
    const en = hundredFormatEn();
    assert.match(en, /one drawing/i);
    assert.match(en, /"visual"/);
    assert.match(en, /never inside its text/i);
    assert.match(en, /textbook figure/i);
    assert.match(en, /never write it in the question stem/i);
    assert.match(en, /answer key/i);
    assert.match(en, /gives the answer away/i);
    assert.match(en, /never goes above 99/i);
    const ar = hundredFormatAr();
    assert.match(ar, /"visual"/);
    assert.match(ar, /رسمًا واحدًا/);
    assert.match(ar, /لا داخل نصه/);
    assert.match(ar, /الكتاب/);
    assert.match(ar, /فلا تكتبه في نص السؤال/);
    assert.match(ar, /مفتاح الإجابة/);
    assert.match(ar, /يكشف الإجابة/);
    assert.match(ar, /99/);
  });
  it("does not touch the other clauses", () => {
    assert.ok(!hundredFormatEn().includes(lineFormatEn()));
    assert.ok(!hundredFormatEn().includes(countersFormatEn()));
    assert.ok(!hundredFormatEn().includes('"kind":"number-line"'));
    assert.ok(!hundredFormatEn().includes('"kind":"counters"'));
  });
});

describe("figureKindsFor: the hundred chart", () => {
  it("flag off: empty", () => {
    for (const v of [undefined, "false", "1", "TRUE", ""]) {
      withFlag(v, () => {
        assert.deepEqual(figureKindsFor(body("الصف الأول", CHART_TITLE)), [], String(v));
        assert.equal(wantsFigures(body("الصف الأول", CHART_TITLE)), false);
      });
    }
  });
  it("flag on: «لوحة الأعداد» in Grade 1 and 2, with either spelling, and the English titles", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("الصف الأول", CHART_TITLE)), ["hundred-chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "لوحة الاعداد")), ["hundred-chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "لوحه الأعداد")), ["hundred-chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "لَوْحَةُ الأعداد")), ["hundred-chart"]);
      assert.deepEqual(figureKindsFor(body("الصف الثاني", CHART_TITLE)), ["hundred-chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Number chart")), ["hundred-chart"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "The hundred chart")), ["hundred-chart"]);
      assert.equal(wantsFigures(body("الصف الأول", CHART_TITLE)), true);
    });
  });
  it("the grade may arrive as a gradeId or a lesson id", () => {
    withFlag("true", () => {
      const noGrade = (extra: Record<string, unknown>) => ({ subject: MATHS, topic: CHART_TITLE, figures: true, ...extra });
      assert.deepEqual(figureKindsFor(noGrade({ gradeId: "grade-1" })), ["hundred-chart"]);
      assert.deepEqual(figureKindsFor(noGrade({ lessonId: "kbl-g1-math-s1-u1-l3" })), ["hundred-chart"]);
    });
  });
  it("another grade, no grade, non-maths, figures not literally true: none", () => {
    withFlag("true", () => {
      for (const g of ["الصف الثالث", "Grade 3", "السابع", "10", "", undefined, null]) assert.deepEqual(figureKindsFor(body(g, CHART_TITLE)), [], String(g));
      assert.deepEqual(figureKindsFor({ ...body("الصف الأول", CHART_TITLE), subject: "الكيمياء" }), []);
      for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(figureKindsFor({ ...body("الصف الأول", CHART_TITLE), figures }), [], String(figures));
    });
  });
  it("a number line or place-value topic does not pick the hundred chart", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الجمع باستعمال خط الأعداد")), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الآحاد والعشرات")), ["counters"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الأعداد حتى 100")), []);
    });
  });
});

describe("the four prompts and the hundred-chart clause", () => {
  const ar = (grade: string, topic: string) => ({ subject: MATHS, grade, topic, numQuestions: 8 });
  const en = (grade: string, topic: string) => ({ subject: "Mathematics", grade, topic, numQuestions: 8 });
  const count = (s: string, sub: string) => s.split(sub).length - 1;

  it("flag OFF: byte-identical to the same request without figures", () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      withFlag(v, () => {
        for (const f of [worksheetPromptAr, quizPromptAr]) assert.equal(f({ ...ar("الصف الأول", CHART_TITLE), figures: true }), f(ar("الصف الأول", CHART_TITLE)), f.name);
        for (const f of [worksheetPromptEn, quizPromptEn]) assert.equal(f({ ...en("Grade 1", "Number chart"), figures: true }), f(en("Grade 1", "Number chart")), f.name);
      });
    }
  });
  it("flag ON, Grade 1 «لوحة الأعداد»: the clause once, and nothing else is added", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        const p = f({ ...ar("الصف الأول", CHART_TITLE), figures: true });
        assert.equal(count(p, hundredFormatAr()), 1, f.name);
        assert.ok(!p.includes(lineFormatAr()) && !p.includes(countersFormatAr()), f.name);
        assert.equal(p.replace(`\n${hundredFormatAr()}`, ""), f(ar("الصف الأول", CHART_TITLE)), f.name);
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) {
        const p = f({ ...en("Grade 1", "Number chart"), figures: true });
        assert.equal(count(p, hundredFormatEn()), 1, f.name);
        assert.equal(p.replace(`\n${hundredFormatEn()}`, ""), f(en("Grade 1", "Number chart")), f.name);
      }
    });
  });
  it("flag ON, Grade 3 or no grade with the same topic: identical to off", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        assert.equal(f({ ...ar("الصف الثالث", CHART_TITLE), figures: true }), f(ar("الصف الثالث", CHART_TITLE)), f.name);
        const noGrade = { subject: MATHS, topic: CHART_TITLE, numQuestions: 8 };
        assert.equal(f({ ...noGrade, figures: true }), f(noGrade), f.name);
      }
    });
  });
});

describe("sanitize: a hundred chart goes through the same gate", () => {
  const HIDDEN = { kind: "hundred-chart", startRow: 4, rows: 2, hidden: [46], shaded: [] };
  const PATTERN = { kind: "hundred-chart", startRow: 0, rows: 3, hidden: [25], shaded: [5, 10, 15, 20] };
  const COLOURED = { kind: "hundred-chart", startRow: 3, rows: 2, hidden: [], shaded: [34] };
  const kept = (kind: "worksheet" | "quiz", f: unknown, answer: unknown, opts?: { figures?: boolean }) => {
    const out: any = kind === "worksheet"
      ? sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual: f }] }], answerKey: [{ num: 1, answer }] }, opts)
      : sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: answer, points: 1, visual: f }] }, opts);
    const q = kind === "worksheet" ? out.sections[0].questions[0] : out.questions[0];
    assert.equal(q.text, "q", "the question stays");
    return "visual" in q ? q.visual : undefined;
  };
  const ON = { figures: true };

  it("keeps a valid chart whose key is the empty cell, a count, or a cell it determines, in both kinds", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.deepEqual(kept(kind, HIDDEN, "46", ON), HIDDEN);
      assert.deepEqual(kept(kind, PATTERN, "25", ON), PATTERN);
      assert.deepEqual(kept(kind, PATTERN, "4", ON), PATTERN, "the number of coloured cells");
      assert.deepEqual(kept(kind, COLOURED, "44", ON), COLOURED, "ten more than the coloured one");
    }
  });
  it("drops a chart whose key is a number it prints, or one it cannot produce, keeping the question", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.equal(kept(kind, HIDDEN, "45", ON), undefined, "a printed neighbour");
      assert.equal(kept(kind, HIDDEN, "99", ON), undefined);
      assert.equal(kept(kind, COLOURED, "80", ON), undefined);
    }
  });
  it("a key in words cannot be judged and passes", () => {
    assert.deepEqual(kept("worksheet", HIDDEN, "ستة وأربعون", ON), HIDDEN);
  });
  it("flag off / figures not requested: stripped, keeping the question", () => {
    for (const opts of [undefined, {}, { figures: false }]) {
      for (const f of [HIDDEN, PATTERN, COLOURED]) {
        assert.equal(kept("worksheet", f, "46", opts), undefined);
        assert.equal(kept("quiz", f, "46", opts), undefined);
      }
    }
  });
  it("hostile payloads are dropped whole", () => {
    const hostile = [
      { ...HIDDEN, hidden: [47] }, { ...HIDDEN, rows: 11 }, { ...HIDDEN, startRow: -1 }, { ...HIDDEN, extra: 1 },
      { ...HIDDEN, hidden: [46, 46] }, { ...HIDDEN, hidden: [], shaded: [] }, { ...HIDDEN, shaded: [46] }, { ...HIDDEN, hidden: [46.5] },
    ];
    for (const f of hostile) {
      assert.equal(kept("worksheet", f, "46", ON), undefined, JSON.stringify(f));
      assert.equal(kept("quiz", f, "46", ON), undefined, JSON.stringify(f));
    }
  });
});
