import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import {
  COUNTERS_EXAMPLES,
  countersFormatAr,
  countersFormatEn,
  figureKindsFor,
  LINE_EXAMPLES,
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
const G1_LINE = "الجمع باستعمال خط الأعداد";
const G1_PLACE = "الآحاد والعشرات";
const G2_LINE = "تمثيل الأعداد على خط الأعداد";

describe("the number-line format the model is told", () => {
  it("every worked example passes the gate unchanged, and covers jumps, a lone point and a count of jumps", () => {
    assert.ok(LINE_EXAMPLES.length >= 3);
    for (const ex of LINE_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
      assert.equal(raw.kind, "number-line");
    }
    assert.ok(LINE_EXAMPLES.some(ex => JSON.parse(ex).jumps));
    assert.ok(LINE_EXAMPLES.some(ex => !JSON.parse(ex).jumps));
  });
  it("its numbers come from FIGURE_LIMITS, in both languages", () => {
    for (const text of [lineFormatAr(), lineFormatEn()]) {
      for (const n of [L.maxLineValue, L.maxLineIntervals, L.maxLinePoints, L.maxLineJumps]) assert.ok(text.includes(String(n)), `${n} in «${text.slice(0, 60)}…»`);
      for (const s of L.lineSteps) assert.ok(text.includes(String(s)), `step ${s}`);
      for (const l of L.lineLabels) assert.ok(text.includes(`"${l}"`), l);
    }
  });
  it("every limit the clause prints changes it when changed (it is generated from the constants at call time), in both languages", () => {
    const limits = L as unknown as Record<string, unknown>;
    const printed: Record<string, unknown> = {
      maxLineValue: 1001, maxLineIntervals: 21, maxLinePoints: 4, maxLineJumps: 11,
      lineSteps: [...L.lineSteps, 500], lineLabels: [...L.lineLabels, "zzz"],
    };
    for (const [name, changed] of Object.entries(printed)) {
      const before = limits[name];
      const en = lineFormatEn();
      const ar = lineFormatAr();
      try {
        limits[name] = changed;
        assert.notEqual(lineFormatEn(), en, `${name} in the English clause`);
        assert.notEqual(lineFormatAr(), ar, `${name} in the Arabic clause`);
      } finally {
        limits[name] = before;
      }
      assert.equal(lineFormatEn(), en, name);
      assert.equal(lineFormatAr(), ar, name);
    }
  });
  it("tells the model the jumps are chained and go one way, and the key is a quantity the drawing produces", () => {
    assert.match(lineFormatEn(), /chained/);
    assert.match(lineFormatEn(), /all go (?:in )?one (?:direction|way)/);
    assert.match(lineFormatAr(), /متتابعة/);
    assert.match(lineFormatAr(), /في اتجاه واحد/);
    for (const text of [lineFormatEn(), lineFormatAr()]) assert.ok(text.includes('"none"'));
    assert.match(lineFormatEn(), /total length of the chain/);
    assert.doesNotMatch(lineFormatEn(), /starts and ends in all/);
    assert.match(lineFormatEn(), /question mark \(\?\)/);
    assert.doesNotMatch(lineFormatEn(), /؟/);
    assert.match(lineFormatAr(), /طول السلسلة كلها/);
    assert.doesNotMatch(lineFormatAr(), /من أين تبدأ السلسلة/);
  });
  it("carries the rules that keep the drawing from answering the question", () => {
    const en = lineFormatEn();
    assert.match(en, /one drawing/i);
    assert.match(en, /"visual"/);
    assert.match(en, /never inside its text/i);
    assert.match(en, /textbook figure/i);
    assert.match(en, /"show": ?"unknown"/);
    assert.match(en, /"letter": ?"\?"/);
    assert.match(en, /not on an end tick|never on an end tick|never at the first or last tick/i);
    assert.match(en, /"every"[^.]*no unknown|no unknown[^.]*"every"/i);
    assert.match(en, /omit/i);
    assert.match(en, /answer key/i);
    const ar = lineFormatAr();
    assert.match(ar, /"visual"/);
    assert.match(ar, /رسمًا واحدًا/);
    assert.match(ar, /لا داخل نصه/);
    assert.match(ar, /الكتاب/);
    assert.match(ar, /"show": ?"unknown"/);
    assert.match(ar, /"letter": ?"\?"/);
    assert.match(ar, /«؟»/);
    assert.match(ar, /مفتاح الإجابة/);
  });
  it("does not touch the angles or shape clauses", () => {
    assert.ok(!lineFormatEn().includes(shapeFormatEn()));
    assert.ok(!lineFormatAr().includes(shapeFormatAr()));
    assert.ok(!lineFormatEn().includes('"kind":"angles"'));
    assert.ok(!lineFormatEn().includes('"kind":"shape"'));
  });
});

describe("the counters format the model is told", () => {
  it("every worked example passes the gate unchanged, one per mode", () => {
    const modes = COUNTERS_EXAMPLES.map(ex => JSON.parse(ex).mode).sort();
    assert.deepEqual(modes, ["base-ten", "groups", "ten-frame"]);
    for (const ex of COUNTERS_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
    }
    assert.ok(COUNTERS_EXAMPLES.some(ex => JSON.parse(ex).groups?.some((g: { crossed?: number }) => g.crossed !== undefined)));
  });
  it("its numbers come from FIGURE_LIMITS, in both languages", () => {
    for (const text of [countersFormatAr(), countersFormatEn()]) {
      for (const n of [L.maxCounterDigit, L.frameCells, L.maxGroups, L.maxGroupN, L.maxGroupTotal]) assert.ok(text.includes(String(n)), `${n} in «${text.slice(0, 60)}…»`);
      for (const s of L.counterShapes) assert.ok(text.includes(`"${s}"`), s);
    }
  });
  it("every limit the clause prints changes it when changed, in both languages", () => {
    const limits = L as unknown as Record<string, unknown>;
    const printed: Record<string, unknown> = {
      maxCounterDigit: 8, frameCells: 11, maxGroups: 3, maxGroupN: 19, maxGroupTotal: 21,
      counterFrames: [...L.counterFrames, 7], counterShapes: [...L.counterShapes, "hexagon"],
    };
    for (const [name, changed] of Object.entries(printed)) {
      const before = limits[name];
      const en = countersFormatEn();
      const ar = countersFormatAr();
      try {
        limits[name] = changed;
        assert.notEqual(countersFormatEn(), en, `${name} in the English clause`);
        assert.notEqual(countersFormatAr(), ar, `${name} in the Arabic clause`);
      } finally {
        limits[name] = before;
      }
      assert.equal(countersFormatEn(), en, name);
      assert.equal(countersFormatAr(), ar, name);
    }
  });
  it("says the figure prints no number, so the stem must not state the count, and the key must be one the figure determines", () => {
    const en = countersFormatEn();
    assert.match(en, /one drawing/i);
    assert.match(en, /"visual"/);
    assert.match(en, /never inside its text/i);
    assert.match(en, /textbook figure/i);
    assert.match(en, /prints no (?:number|text)/i);
    assert.match(en, /stem[^.]*(?:must not|never)[^.]*(?:state|say|give)|(?:never|must not)[^.]*(?:state|say|give)[^.]*stem/i);
    assert.match(en, /answer key/i);
    assert.match(en, /determines/i);
    const ar = countersFormatAr();
    assert.match(ar, /"visual"/);
    assert.match(ar, /رسمًا واحدًا/);
    assert.match(ar, /لا داخل نصه/);
    assert.match(ar, /الكتاب/);
    assert.match(ar, /لا يكتب (?:أي )?(?:عدد|رقم)/);
    assert.match(ar, /نص السؤال/);
    assert.match(ar, /مفتاح الإجابة/);
  });
  it("does not touch the other clauses", () => {
    assert.ok(!countersFormatEn().includes(lineFormatEn()));
    assert.ok(!countersFormatEn().includes('"kind":"number-line"'));
    assert.ok(!countersFormatEn().includes('"kind":"shape"'));
  });
});

describe("figureKindsFor: the Grade 1-2 kinds", () => {
  it("flag off: empty for every body", () => {
    for (const v of [undefined, "false", "1", "TRUE", ""]) {
      withFlag(v, () => {
        for (const [g, t] of [["الصف الأول", G1_LINE], ["الصف الأول", G1_PLACE], ["الصف الثاني", G2_LINE]] as const) {
          assert.deepEqual(figureKindsFor(body(g, t)), [], `${v} ${t}`);
          assert.equal(wantsFigures(body(g, t)), false);
        }
      });
    }
  });
  it("flag on, maths, figures true: Grade 1 and 2 get the kind their topic names", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("الصف الأول", G1_LINE)), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الطرح باستعمال خط الأعداد")), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "العد القفزي")), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", G1_PLACE)), ["counters"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "مكونات العدد 10")), ["counters"]);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الطرح بإيجاد عشرة")), ["counters"]);
      assert.deepEqual(figureKindsFor(body("الصف الثاني", G2_LINE)), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Number line addition")), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Adding on a number line")), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("Grade 2", "Skip counting on a number line")), ["number-line"]);
      assert.deepEqual(figureKindsFor(body("Grade 1", "Tens and ones")), ["counters"]);
      assert.equal(wantsFigures(body("الصف الأول", G1_PLACE)), true);
    });
  });
  it("the grade may arrive as a name, a gradeId, a lesson id or a unit id", () => {
    withFlag("true", () => {
      const noGrade = (extra: Record<string, unknown>) => ({ subject: MATHS, topic: G1_PLACE, figures: true, ...extra });
      assert.deepEqual(figureKindsFor(noGrade({ gradeId: "grade-1" })), ["counters"]);
      assert.deepEqual(figureKindsFor(noGrade({ gradeId: "grade-2" })), ["counters"]);
      assert.deepEqual(figureKindsFor(noGrade({ lessonId: "kbl-g1-math-s1-u1-l3" })), ["counters"]);
      assert.deepEqual(figureKindsFor(noGrade({ unitId: "kbu-g2-math-s1-u1" })), ["counters"]);
      assert.deepEqual(figureKindsFor(noGrade({ grade: 1 })), ["counters"]);
    });
  });
  it("Grade 7, Grade 3, Grade 10, another gradeId or no grade at all: neither kind, with the same topics", () => {
    withFlag("true", () => {
      for (const g of ["السابع", "الصف السابع", "Grade 7", "الصف الثالث", "Grade 3", "10", "الصف الحادي عشر", "الصف الأول الثانوي", "الصف الثاني عشر", "", undefined, null, 7]) {
        for (const t of [G1_LINE, G1_PLACE, G2_LINE, "Number line", "Tens and ones", "الجمع"]) {
          assert.deepEqual(figureKindsFor(body(g, t)), [], `${String(g)} ${t}`);
        }
      }
      assert.deepEqual(figureKindsFor({ subject: MATHS, topic: G1_PLACE, figures: true, gradeId: "grade-3" }), []);
      assert.deepEqual(figureKindsFor({ subject: MATHS, topic: G1_PLACE, figures: true, lessonId: "kbl-g3-math-s1-u1-l3" }), []);
    });
  });
  it("a Grade 7 shape or angles topic still gets exactly what slice 2 gave", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor(body("السابع", "مساحة المثلث")), ["shape"]);
      assert.deepEqual(figureKindsFor(body("Grade 7", "Angle relations")), ["angles"]);
      assert.deepEqual(figureKindsFor(body("السابع", "زوايا المثلث")), ["angles", "shape", "triangles"]);
      assert.deepEqual(figureKindsFor(body("Grade 7", "Area of a triangle")), ["shape"]);
      assert.deepEqual(figureKindsFor({ subject: MATHS, topic: "مساحة المثلث", figures: true }), ["shape"]);
    });
  });
  it("non-maths, figures not literally true, no topic or an unrelated topic: none", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor({ ...body("الصف الأول", G1_PLACE), subject: "الكيمياء" }), []);
      for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(figureKindsFor({ ...body("الصف الأول", G1_PLACE), figures }), [], String(figures));
      assert.deepEqual(figureKindsFor({ ...body("الصف الأول", G1_PLACE), topic: undefined }), []);
      assert.deepEqual(figureKindsFor(body("الصف الأول", "الأشكال ثلاثية الأبعاد")), []);
    });
  });
});

describe("the four prompts and the Grade 1-2 clauses", () => {
  const ar = (grade: string, topic: string) => ({ subject: MATHS, grade, topic, numQuestions: 8 });
  const en = (grade: string, topic: string) => ({ subject: "Mathematics", grade, topic, numQuestions: 8 });
  const count = (s: string, sub: string) => s.split(sub).length - 1;

  it("flag OFF: byte-identical to the same request without figures", () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      withFlag(v, () => {
        for (const f of [worksheetPromptAr, quizPromptAr]) {
          for (const t of [G1_LINE, G1_PLACE]) assert.equal(f({ ...ar("الصف الأول", t), figures: true }), f(ar("الصف الأول", t)), `${f.name} ${t}`);
        }
        for (const f of [worksheetPromptEn, quizPromptEn]) {
          for (const t of ["Number line addition", "Tens and ones"]) assert.equal(f({ ...en("Grade 1", t), figures: true }), f(en("Grade 1", t)), `${f.name} ${t}`);
        }
      });
    }
  });
  it("flag ON, a line topic in Grade 1: the number-line clause once, never the counters clause", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        const p = f({ ...ar("الصف الأول", G1_LINE), figures: true });
        assert.equal(count(p, lineFormatAr()), 1, f.name);
        assert.ok(!p.includes(countersFormatAr()), f.name);
        assert.ok(p.includes(`\n${lineFormatAr()}`), f.name);
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) {
        const p = f({ ...en("Grade 2", "Skip counting on a number line"), figures: true });
        assert.equal(count(p, lineFormatEn()), 1, f.name);
        assert.ok(!p.includes(countersFormatEn()), f.name);
      }
    });
  });
  it("flag ON, a place-value topic in Grade 1: the counters clause once, never the number-line clause", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        const p = f({ ...ar("الصف الأول", G1_PLACE), figures: true });
        assert.equal(count(p, countersFormatAr()), 1, f.name);
        assert.ok(!p.includes(lineFormatAr()), f.name);
        assert.equal(p.replace(`\n${countersFormatAr()}`, ""), f(ar("الصف الأول", G1_PLACE)), f.name);
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) {
        const p = f({ ...en("Grade 1", "Tens and ones"), figures: true });
        assert.equal(count(p, countersFormatEn()), 1, f.name);
        assert.ok(!p.includes(lineFormatEn()), f.name);
        assert.equal(p.replace(`\n${countersFormatEn()}`, ""), f(en("Grade 1", "Tens and ones")), f.name);
      }
    });
  });
  it("flag ON, Grade 7 or no grade with the same topics: identical to off", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        for (const t of [G1_LINE, G1_PLACE]) {
          assert.equal(f({ ...ar("السابع", t), figures: true }), f(ar("السابع", t)), `${f.name} ${t}`);
          const noGrade = { subject: MATHS, topic: t, numQuestions: 8 };
          assert.equal(f({ ...noGrade, figures: true }), f(noGrade), `${f.name} ${t} no grade`);
        }
      }
    });
  });
  it("flag ON, a Grade 7 shape topic: the slice-2 prompt, unchanged", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        const p = f({ ...ar("السادس", "مساحة المثلث"), figures: true });
        assert.equal(p.replace(`\n${shapeFormatAr()}`, ""), f(ar("السادس", "مساحة المثلث")), f.name);
        assert.ok(!p.includes(lineFormatAr()) && !p.includes(countersFormatAr()), f.name);
      }
    });
  });
});

describe("sanitize: a number line and counters go through the same gate", () => {
  const JUMP = JSON.parse(LINE_EXAMPLES.find(ex => JSON.parse(ex).jumps && JSON.parse(ex).points?.some((p: { show: string }) => p.show === "unknown"))!);
  const POINT = { kind: "number-line", from: 200, to: 300, step: 10, labels: "ends", points: [{ at: 240, show: "unknown", letter: "?" }] };
  const TENS = { kind: "counters", mode: "base-ten", tens: 3, ones: 4 };
  /** A valid figure carrying an OWN enumerable "__proto__" key (an object literal's `__proto__:` sets the prototype instead). */
  const protoKey = (f: object) => Object.defineProperty({ ...f }, "__proto__", { value: { x: 1 }, enumerable: true, configurable: true, writable: true });
  const FRAME = { kind: "counters", mode: "ten-frame", filled: 6 };
  const TAKEN = { kind: "counters", mode: "groups", shape: "circle", groups: [{ n: 15, crossed: 6 }] };
  const kept = (kind: "worksheet" | "quiz", f: unknown, answer: unknown, opts?: { figures?: boolean }) => {
    const out: any = kind === "worksheet"
      ? sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual: f }] }], answerKey: [{ num: 1, answer }] }, opts)
      : sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: answer, points: 1, visual: f }] }, opts);
    const q = kind === "worksheet" ? out.sections[0].questions[0] : out.questions[0];
    assert.equal(q.text, "q", "the question stays");
    return "visual" in q ? q.visual : undefined;
  };
  const ON = { figures: true };

  it("keeps a valid number line, as the gate rebuilt it, in a worksheet and a quiz", () => {
    const unknownAt = JUMP.points.find((p: { show: string }) => p.show === "unknown").at;
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.deepEqual(kept(kind, JUMP, String(unknownAt), ON), JUMP);
      assert.deepEqual(kept(kind, POINT, "240", ON), POINT);
    }
  });
  it("keeps valid counters, in a worksheet and a quiz", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.deepEqual(kept(kind, TENS, "34", ON), TENS);
      assert.deepEqual(kept(kind, TENS, "4", ON), TENS);
      assert.deepEqual(kept(kind, FRAME, "4", ON), FRAME);
      assert.deepEqual(kept(kind, TAKEN, "9", ON), TAKEN);
    }
  });
  it("drops a number line whose key is not one the line determines, keeping the question", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.equal(kept(kind, POINT, "250", ON), undefined);
      assert.equal(kept(kind, POINT, "7", ON), undefined);
    }
  });
  it("drops a number line that leaks a printed number nothing produces", () => {
    const GIVEN = { kind: "number-line", from: 0, to: 20, step: 1, labels: "ends", points: [{ at: 4, show: "given" }, { at: 9, show: "given" }] };
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.equal(kept(kind, GIVEN, "4", ON), undefined, "a given point's value");
      assert.equal(kept(kind, GIVEN, "20", ON), undefined, "an end label");
    }
  });
  it("an unknown point on an end tick, an empty points array and a letter other than ? are dropped whole", () => {
    const onEnd = { ...POINT, points: [{ at: 300, show: "unknown", letter: "?" }] };
    const empty = { ...POINT, points: [] };
    const letter = { ...POINT, points: [{ at: 240, show: "unknown", letter: "x" }] };
    const every = { ...POINT, labels: "every" };
    for (const f of [onEnd, empty, letter, every]) assert.equal(kept("worksheet", f, "240", ON), undefined, JSON.stringify(f));
  });
  it("drops counters whose key is not one the counts determine, keeping the question", () => {
    for (const kind of ["worksheet", "quiz"] as const) {
      assert.equal(kept(kind, TENS, "43", ON), undefined);
      assert.equal(kept(kind, FRAME, "7", ON), undefined);
      assert.equal(kept(kind, TAKEN, "10", ON), undefined);
    }
  });
  it("a key in words cannot be judged and passes", () => {
    assert.deepEqual(kept("worksheet", TENS, "أربعة وثلاثون", ON), TENS);
    assert.deepEqual(kept("worksheet", POINT, "مئتان وأربعون", ON), POINT);
  });
  it("a JSON-number key is checked like its string, for both kinds", () => {
    assert.deepEqual(kept("worksheet", TENS, 34, ON), TENS);
    assert.equal(kept("worksheet", TENS, 43, ON), undefined);
    assert.deepEqual(kept("quiz", POINT, 240, ON), POINT);
    assert.equal(kept("quiz", POINT, 250, ON), undefined);
    assert.deepEqual(kept("quiz", FRAME, 4, ON), FRAME);
    assert.equal(kept("quiz", FRAME, 7, ON), undefined);
  });
  it("flag off / figures not requested: every drawing is stripped, both kinds, keeping the question", () => {
    for (const opts of [undefined, {}, { figures: false }]) {
      for (const f of [JUMP, POINT, TENS, FRAME, TAKEN]) {
        assert.equal(kept("worksheet", f, "240", opts), undefined);
        assert.equal(kept("quiz", f, "240", opts), undefined);
      }
    }
  });
  it("hostile payloads are dropped whole", () => {
    const hostile = [
      { ...TENS, tens: 10 }, { ...TENS, tens: -1 }, { ...TENS, ones: 1.5 }, { ...TENS, note: "34" }, protoKey(TENS), { ...TENS, mode: "nope" },
      { ...POINT, from: -10 }, { ...POINT, to: 1e9 }, { ...POINT, step: 3 }, { ...POINT, extra: 1 },
      { kind: "counters", mode: "groups", shape: "circle", groups: [] },
    ];
    for (const f of hostile) {
      assert.equal(kept("worksheet", f, "240", ON), undefined, JSON.stringify(f));
      assert.equal(kept("quiz", f, "34", ON), undefined, JSON.stringify(f));
    }
  });
});
