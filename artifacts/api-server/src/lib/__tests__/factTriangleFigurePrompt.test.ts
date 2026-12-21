import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import {
  countersFormatAr,
  countersFormatEn,
  figureKindsFor,
  hundredFormatAr,
  hundredFormatEn,
  lineFormatAr,
  lineFormatEn,
  TRIANGLE_EXAMPLES,
  triangleFormatAr,
  triangleFormatEn,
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
const FACTS = "الحقائق المترابطة";

describe("the fact-triangle format the model is told", () => {
  it("every worked example passes the gate unchanged, and covers both operations and every hidden corner", () => {
    assert.ok(TRIANGLE_EXAMPLES.length >= 4);
    for (const ex of TRIANGLE_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
      assert.equal(raw.kind, "fact-triangle");
    }
    const parsed = TRIANGLE_EXAMPLES.map(ex => JSON.parse(ex));
    assert.deepEqual([...new Set(parsed.map(p => p.op))].sort(), ["add", "mul"]);
    assert.deepEqual([...new Set(parsed.map(p => p.hidden))].sort(), ["left", "right", "top"]);
  });
  it("its limit comes from FIGURE_LIMITS, in both languages, and changes the clause when changed", () => {
    for (const text of [triangleFormatAr(), triangleFormatEn()]) assert.ok(text.includes(String(L.triangleMax)));
    const limits = L as unknown as Record<string, unknown>;
    const before = limits["triangleMax"];
    const en = triangleFormatEn();
    const ar = triangleFormatAr();
    try {
      limits["triangleMax"] = 999;
      assert.notEqual(triangleFormatEn(), en);
      assert.notEqual(triangleFormatAr(), ar);
    } finally {
      limits["triangleMax"] = before;
    }
    assert.equal(triangleFormatEn(), en);
    assert.equal(triangleFormatAr(), ar);
  });
  it("says the empty corner is the answer and is never named in the stem, and the key must be that number", () => {
    const en = triangleFormatEn();
    assert.match(en, /one drawing/i);
    assert.match(en, /"visual"/);
    assert.match(en, /never inside its text/i);
    assert.match(en, /textbook figure/i);
    assert.match(en, /Never write it in the question stem/);
    assert.match(en, /answer key must be exactly the number of the empty corner/);
    assert.match(en, /"add"/);
    assert.match(en, /"mul"/);
    const ar = triangleFormatAr();
    assert.match(ar, /"visual"/);
    assert.match(ar, /رسمًا واحدًا/);
    assert.match(ar, /لا داخل نصه/);
    assert.match(ar, /الكتاب/);
    assert.match(ar, /فلا تكتبه في نص السؤال/);
    assert.match(ar, /مفتاح الإجابة/);
  });
  it("does not touch the other clauses", () => {
    for (const other of [lineFormatEn(), countersFormatEn(), hundredFormatEn()]) assert.ok(!triangleFormatEn().includes(other));
    for (const other of [lineFormatAr(), countersFormatAr(), hundredFormatAr()]) assert.ok(!triangleFormatAr().includes(other));
    assert.ok(!triangleFormatEn().includes('"kind":"hundred-chart"'));
    assert.ok(!triangleFormatEn().includes('"kind":"counters"'));
  });
});

describe("figureKindsFor: the fact triangle", () => {
  it("flag off: empty", () => {
    for (const v of [undefined, "false", "1", "TRUE", ""]) {
      withFlag(v, () => {
        assert.deepEqual(figureKindsFor(body("الصف الثالث", FACTS)), [], String(v));
        assert.equal(wantsFigures(body("الصف الأول", FACTS)), false);
      });
    }
  });
  it("flag on: «الحقائق المترابطة» in Grades 1, 2 and 3, vowelled or not, and the English titles", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("الصف الأول", FACTS)), ["fact-triangle"]);
      assert.deepEqual(figureKindsFor(body("الصف الثالث", FACTS)), ["fact-triangle"]);
      assert.deepEqual(figureKindsFor(body("الصف الثالث", "الْحَقائِقُ الْمُتَرابِطَةُ")), ["fact-triangle"]);
      assert.deepEqual(figureKindsFor(body("الصف الثاني", FACTS)), ["fact-triangle"]);
      assert.deepEqual(figureKindsFor(body("Grade 3", "Related Facts")), ["fact-triangle"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Fact families")), ["fact-triangle"]);
      assert.equal(wantsFigures(body("الصف الثالث", FACTS)), true);
    });
  });
  it("the grade may arrive as a gradeId or a lesson id", () => {
    withFlag("true", () => {
      const noGrade = (extra: Record<string, unknown>) => ({ subject: MATHS, topic: FACTS, figures: true, ...extra });
      assert.deepEqual(figureKindsFor(noGrade({ gradeId: "grade-3" })), ["fact-triangle"]);
      assert.deepEqual(figureKindsFor(noGrade({ gradeId: "grade-1" })), ["fact-triangle"]);
      assert.deepEqual(figureKindsFor(noGrade({ lessonId: "kbl-g3-math-s1-u1-l3" })), ["fact-triangle"]);
    });
  });
  it("Grade 4 and above, no grade, non-maths, figures not literally true: none", () => {
    withFlag("true", () => {
      for (const g of ["الصف الرابع", "Grade 4", "السابع", "10", "الصف الثالث الثانوي", "", undefined, null]) assert.deepEqual(figureKindsFor(body(g, FACTS)), [], String(g));
      assert.deepEqual(figureKindsFor({ ...body("الصف الثالث", FACTS), subject: "الكيمياء" }), []);
      for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(figureKindsFor({ ...body("الصف الثالث", FACTS), figures }), [], String(figures));
    });
  });
  it("a Grade 3 request for another topic is untouched: no kind at all", () => {
    withFlag("true", () => {
      for (const t of ["خواص الضرب", "علاقة القسمة بالضرب", "مفهوم القسمة", "الجمع", "مثلث"]) {
        assert.ok(!figureKindsFor(body("الصف الثالث", t)).includes("fact-triangle"), t);
      }
      assert.deepEqual(figureKindsFor(body("الصف الثالث", "خواص الضرب")), []);
    });
  });
});

describe("the four prompts and the fact-triangle clause", () => {
  const ar = (grade: string, topic: string) => ({ subject: MATHS, grade, topic, numQuestions: 8 });
  const en = (grade: string, topic: string) => ({ subject: "Mathematics", grade, topic, numQuestions: 8 });
  const count = (s: string, sub: string) => s.split(sub).length - 1;

  it("flag OFF: byte-identical to the same request without figures", () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      withFlag(v, () => {
        for (const f of [worksheetPromptAr, quizPromptAr]) assert.equal(f({ ...ar("الصف الثالث", FACTS), figures: true }), f(ar("الصف الثالث", FACTS)), f.name);
        for (const f of [worksheetPromptEn, quizPromptEn]) assert.equal(f({ ...en("Grade 3", "Related Facts"), figures: true }), f(en("Grade 3", "Related Facts")), f.name);
      });
    }
  });
  it("flag ON, Grade 3 and Grade 1 «الحقائق المترابطة»: the clause once, and nothing else is added", () => {
    withFlag("true", () => {
      for (const grade of ["الصف الثالث", "الصف الأول"]) {
        for (const f of [worksheetPromptAr, quizPromptAr]) {
          const p = f({ ...ar(grade, FACTS), figures: true });
          assert.equal(count(p, triangleFormatAr()), 1, f.name);
          assert.equal(p.replace(`\n${triangleFormatAr()}`, ""), f(ar(grade, FACTS)), f.name);
        }
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) {
        const p = f({ ...en("Grade 3", "Related Facts"), figures: true });
        assert.equal(count(p, triangleFormatEn()), 1, f.name);
        assert.equal(p.replace(`\n${triangleFormatEn()}`, ""), f(en("Grade 3", "Related Facts")), f.name);
      }
    });
  });
  it("flag ON, Grade 4 or no grade with the same topic: identical to off", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        assert.equal(f({ ...ar("الصف الرابع", FACTS), figures: true }), f(ar("الصف الرابع", FACTS)), f.name);
        const noGrade = { subject: MATHS, topic: FACTS, numQuestions: 8 };
        assert.equal(f({ ...noGrade, figures: true }), f(noGrade), f.name);
      }
    });
  });
});

describe("sanitize: a fact triangle goes through the same gate", () => {
  const TOP = { kind: "fact-triangle", top: 9, left: 4, right: 5, op: "add", hidden: "top" };
  const LEFT = { kind: "fact-triangle", top: 24, left: 4, right: 6, op: "mul", hidden: "left" };
  const kept = (kind: "worksheet" | "quiz", f: unknown, answer: unknown, opts?: { figures?: boolean }) => {
    const out: any = kind === "worksheet"
      ? sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual: f }] }], answerKey: [{ num: 1, answer }] }, opts)
      : sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: answer, points: 1, visual: f }] }, opts);
    const q = kind === "worksheet" ? out.sections[0].questions[0] : out.questions[0];
    assert.equal(q.text, "q", "the question stays");
    return "visual" in q ? q.visual : undefined;
  };
  const ON = { figures: true };

  it("keeps a valid triangle whose key is the empty corner, in both kinds, in Latin or Arabic-Indic digits", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.deepEqual(kept(kind, TOP, "9", ON), TOP);
      assert.deepEqual(kept(kind, TOP, "٩", ON), TOP);
      assert.deepEqual(kept(kind, LEFT, "4", ON), LEFT);
      assert.deepEqual(kept(kind, LEFT, 4, ON), LEFT);
    }
  });
  it("drops a triangle whose key is a printed corner or any other number, keeping the question", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.equal(kept(kind, TOP, "4", ON), undefined, "a printed corner");
      assert.equal(kept(kind, TOP, "20", ON), undefined);
      assert.equal(kept(kind, LEFT, "24", ON), undefined);
      assert.equal(kept(kind, LEFT, 6, ON), undefined);
    }
  });
  it("a key in words cannot be judged and passes", () => {
    assert.deepEqual(kept("worksheet", TOP, "تسعة", ON), TOP);
  });
  it("flag off / figures not requested: stripped, keeping the question", () => {
    for (const opts of [undefined, {}, { figures: false }]) {
      for (const f of [TOP, LEFT]) {
        assert.equal(kept("worksheet", f, "9", opts), undefined);
        assert.equal(kept("quiz", f, "9", opts), undefined);
      }
    }
  });
  it("hostile payloads are dropped whole", () => {
    const { hidden: _h, ...noHidden } = TOP;
    const hostile = [
      noHidden, { ...TOP, hidden: "middle" }, { ...TOP, op: "sub" }, { ...TOP, top: 10 }, { ...TOP, left: 4.5 }, { ...TOP, extra: 1 },
      { ...LEFT, left: 0, top: 0 }, { ...TOP, top: 1000, left: 500, right: 500 },
    ];
    for (const f of hostile) {
      assert.equal(kept("worksheet", f, "9", ON), undefined, JSON.stringify(f));
      assert.equal(kept("quiz", f, "9", ON), undefined, JSON.stringify(f));
    }
  });
});
