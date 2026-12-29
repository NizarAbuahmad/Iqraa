import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import {
  anglesFormatAr,
  anglesFormatEn,
  figureKindsFor,
  SHAPE_EXAMPLES,
  shapeFormatAr,
  shapeFormatEn,
  wantsAnglesFigures,
  wantsFigures,
} from "../figurePrompt.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

const shapeAr = { subject: "الرياضيات", grade: "السادس", topic: "مساحة المثلث", numQuestions: 8 };
const shapeEn = { subject: "Mathematics", grade: "Grade 6", topic: "Area of a triangle", numQuestions: 8 };
const anglesAr = { subject: "الرياضيات", grade: "السابع", topic: "العلاقات بين الزوايا", numQuestions: 8 };
const anglesEn = { subject: "Mathematics", grade: "Grade 7", topic: "Angle relations", numQuestions: 8 };
const bothAr = { subject: "الرياضيات", grade: "السابع", topic: "زوايا المثلث", numQuestions: 8 };
const bothEn = { subject: "Mathematics", grade: "Grade 7", topic: "Angles of a triangle", numQuestions: 8 };

describe("the shape format the model is told", () => {
  it("every worked example passes the gate unchanged, one per shape", () => {
    const shapes = SHAPE_EXAMPLES.map(ex => JSON.parse(ex).shape).sort();
    assert.deepEqual(shapes, ["circle", "rectangle", "right-triangle", "triangle"]);
    for (const ex of SHAPE_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
    }
  });
  it("its numbers come from FIGURE_LIMITS, in both languages", () => {
    for (const text of [shapeFormatAr(), shapeFormatEn()]) {
      for (const n of [L.maxShapeLen, L.maxShapeRatio, L.maxFoot]) assert.ok(text.includes(String(n)), `${n} in «${text.slice(0, 60)}…»`);
      for (const u of L.shapeUnits) assert.ok(text.includes(`"${u}"`), u);
    }
  });
  it("never offers a label with a digit (the gate refuses one: it would print beside the figure), in either language", () => {
    for (const t of [shapeFormatEn(), shapeFormatAr()]) {
      assert.ok(!/\bC1\b|one digit|رقم واحد/.test(t), t);
      assert.ok(/A, B, O|A، B، O/.test(t));
    }
    assert.match(shapeFormatEn(), /never a digit/);
    assert.match(shapeFormatAr(), /لا يحتوي رقمًا/);
  });
  it("carries the rules that keep the drawing from answering the question", () => {
    const en = shapeFormatEn();
    assert.match(en, /one drawing/i);
    assert.match(en, /"visual"/);
    assert.match(en, /never inside its text/i);
    assert.match(en, /textbook figure/i);
    assert.match(en, /"show": ?"unknown"|"unknown"/);
    assert.match(en, /never (?:in|put).{0,40}stem|stem.{0,60}never/i);
    const ar = shapeFormatAr();
    assert.match(ar, /"visual"/);
    assert.match(ar, /رسمًا واحدًا/);
    assert.match(ar, /لا داخل نصه/);
    assert.match(ar, /الكتاب/);
    assert.match(ar, /"unknown"/);
    assert.match(ar, /نص السؤال/);
    assert.doesNotMatch(ar, /«س»/);
    assert.match(ar, /الحرف x/);
  });
  it("does not touch the angles clause", () => {
    assert.ok(!shapeFormatEn().includes(anglesFormatEn()));
    assert.ok(!shapeFormatAr().includes(anglesFormatAr()));
    assert.ok(!shapeFormatEn().includes('"kind":"angles"'));
  });
  it("a changed limit changes the clause (it is generated, not typed)", () => {
    // The clause is built from the exported constant at call time.
    assert.ok(shapeFormatEn().includes(`${L.maxShapeLen}`));
    assert.ok(shapeFormatEn().includes(`${L.maxShapeRatio} times`));
  });
});

describe("figureKindsFor: one predicate, per kind", () => {
  it("flag off: empty for every body", () => {
    for (const v of [undefined, "false", "1", "TRUE", ""]) {
      withFlag(v, () => {
        for (const topic of [shapeAr.topic, anglesAr.topic, bothAr.topic, shapeEn.topic]) {
          assert.deepEqual(figureKindsFor({ subject: "الرياضيات", topic, figures: true }), [], `${v} ${topic}`);
          assert.equal(wantsFigures({ subject: "الرياضيات", topic, figures: true }), false);
        }
      });
    }
  });
  it("flag on, maths, figures true: a shape topic is shape, an angles topic is angles, a mixed one is both", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor({ subject: "الرياضيات", topic: "مساحة المثلث", figures: true }), ["shape"]);
      assert.deepEqual(figureKindsFor({ subject: "Mathematics", topic: "Area of a triangle", figures: true }), ["shape"]);
      assert.deepEqual(figureKindsFor({ subject: "Mathematics", topic: "Area of a rectangle", figures: true }), ["shape"]);
      assert.deepEqual(figureKindsFor({ subject: "الرياضيات", topic: "نظرية فيثاغورس", figures: true }), ["shape"]);
      assert.deepEqual(figureKindsFor({ subject: "الرياضيات", topic: "محيط الدائرة", figures: true }), ["shape"]);
      assert.deepEqual(figureKindsFor({ subject: "الرياضيات", topic: "العلاقات بين الزوايا", figures: true }), ["angles"]);
      assert.deepEqual(figureKindsFor({ subject: "Mathematics", topic: "Angle relations", figures: true }), ["angles"]);
      assert.deepEqual(figureKindsFor({ subject: "الرياضيات", topic: "زوايا المثلث", figures: true }), ["angles", "shape", "triangles"]);
      assert.deepEqual(figureKindsFor({ subject: "Mathematics", topic: "Angles of a triangle", figures: true }), ["angles", "shape", "triangles"]);
      assert.equal(wantsFigures({ subject: "الرياضيات", topic: "مساحة المثلث", figures: true }), true);
    });
  });
  it("English 'triangle' and 'rectangle' contain the letters 'angle' but are not the angles topic", () => {
    withFlag("true", () => {
      for (const topic of ["Area of a triangle", "Perimeter of a rectangle", "Right triangles"]) {
        assert.ok(!figureKindsFor({ subject: "Mathematics", topic, figures: true }).includes("angles"), topic);
      }
      assert.ok(figureKindsFor({ subject: "Mathematics", topic: "Right-angled triangles", figures: true }).includes("angles"));
    });
  });
  it("non-maths, figures not literally true, no topic, or an unrelated topic: none", () => {
    withFlag("true", () => {
      const ok = { subject: "الرياضيات", topic: "مساحة المثلث", figures: true };
      assert.deepEqual(figureKindsFor({ ...ok, subject: "الكيمياء" }), []);
      for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(figureKindsFor({ ...ok, figures }), [], String(figures));
      assert.deepEqual(figureKindsFor({ ...ok, topic: undefined }), []);
      assert.deepEqual(figureKindsFor({ ...ok, topic: "الكسور" }), []);
      assert.deepEqual(figureKindsFor(null), []);
      assert.deepEqual(figureKindsFor(undefined), []);
    });
  });
  it("wantsAnglesFigures is the angles half, kept as an alias", () => {
    withFlag("true", () => {
      assert.equal(wantsAnglesFigures({ subject: "الرياضيات", topic: "مساحة المثلث", figures: true }), false);
      assert.equal(wantsAnglesFigures({ subject: "الرياضيات", topic: "زوايا المثلث", figures: true }), true);
    });
  });
});

describe("the four prompts and the shape clause", () => {
  it("flag OFF: byte-identical to the same request without figures, for a shape topic", () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      withFlag(v, () => {
        for (const f of [worksheetPromptAr, quizPromptAr]) {
          assert.equal(f({ ...shapeAr, figures: true }), f(shapeAr), f.name);
          assert.ok(!f({ ...shapeAr, figures: true }).includes('"shape"'), f.name);
        }
        for (const f of [worksheetPromptEn, quizPromptEn]) assert.equal(f({ ...shapeEn, figures: true }), f(shapeEn), f.name);
      });
    }
  });
  it("flag ON, a shape topic: the shape clause appears once, the angles clause not at all", () => {
    withFlag("true", () => {
      const count = (s: string, sub: string) => s.split(sub).length - 1;
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        const p = f({ ...shapeAr, figures: true });
        assert.equal(count(p, shapeFormatAr()), 1, f.name);
        assert.ok(!p.includes(anglesFormatAr()), f.name);
        assert.ok(!p.includes('"kind":"angles"'), f.name);
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) {
        const p = f({ ...shapeEn, figures: true });
        assert.equal(count(p, shapeFormatEn()), 1, f.name);
        assert.ok(!p.includes(anglesFormatEn()), f.name);
      }
    });
  });
  it("flag ON, an angles topic: exactly the 1a prompt (the angles clause alone, in its old place)", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        const p = f({ ...anglesAr, figures: true });
        assert.ok(!p.includes(shapeFormatAr()), f.name);
        assert.equal(p.replace(`\n${anglesFormatAr()}`, ""), f(anglesAr), f.name);
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) {
        const p = f({ ...anglesEn, figures: true });
        assert.ok(!p.includes(shapeFormatEn()), f.name);
        assert.equal(p.replace(`\n${anglesFormatEn()}`, ""), f(anglesEn), f.name);
      }
    });
  });
  it("flag ON, a topic that is both: both clauses, angles first", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        const p = f({ ...bothAr, figures: true });
        assert.ok(p.includes(`\n${anglesFormatAr()}\n${shapeFormatAr()}`), f.name);
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) {
        const p = f({ ...bothEn, figures: true });
        assert.ok(p.includes(`\n${anglesFormatEn()}\n${shapeFormatEn()}`), f.name);
      }
    });
  });
  it("flag ON but non-maths or figures not literally true: identical to off", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        assert.equal(f({ ...shapeAr, subject: "الكيمياء", figures: true }), f({ ...shapeAr, subject: "الكيمياء" }), f.name);
        assert.equal(f({ ...shapeAr, figures: "true" }), f(shapeAr), f.name);
        assert.equal(f({ ...shapeAr, figures: false }), f(shapeAr), f.name);
      }
    });
  });
});
