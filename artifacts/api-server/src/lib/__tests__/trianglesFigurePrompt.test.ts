import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveFigure } from "@workspace/figure";
import {
  figureKindsFor,
  TRIANGLES_EXAMPLES,
  trianglesFormatAr,
  trianglesFormatEn,
} from "../figurePrompt.ts";
import { worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";
import { sanitizeWorksheetExtras } from "../generationShape.ts";

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

const body = (topic: string, extra: Record<string, unknown> = {}) => ({ subject: "الرياضيات", grade: "العاشر", topic, figures: true, ...extra });

describe("the triangles format the model is told", () => {
  it("every worked example passes the gate unchanged and covers an unknown, a tick-only isosceles and two triangles", () => {
    assert.ok(TRIANGLES_EXAMPLES.length >= 3);
    for (const ex of TRIANGLES_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
      assert.equal(raw.kind, "triangles");
    }
    assert.ok(TRIANGLES_EXAMPLES.some(ex => JSON.stringify(JSON.parse(ex)).includes('"unknown"')));
    assert.ok(TRIANGLES_EXAMPLES.some(ex => JSON.parse(ex).triangles.length === 2));
  });

  it("tells the model Latin capitals, one unknown, the unit rule and that the drawing must not answer", () => {
    const en = trianglesFormatEn();
    const ar = trianglesFormatAr();
    assert.match(en, /Latin capitals/);
    assert.match(en, /ONE corner|At most one corner/);
    assert.match(en, /"unit"/);
    assert.match(en, /never write the unknown's value/);
    assert.match(ar, /حروف لاتينية كبيرة/);
    assert.match(ar, /"unit"/);
    assert.match(ar, /قيمة المجهول/);
  });
});

describe("which requests take the triangles drawing", () => {
  it("takes the congruence, isosceles and angle-sum lessons, and nothing when the flag is off", () => {
    withFlag("true", () => {
      for (const topic of ["تطابق المثلثات", "المثلثات المتطابقة الضلعين والمثلثات المتطابقة الأضلاع", "مجموع زوايا المثلث", "Congruent triangles", "Isosceles triangles"]) {
        assert.ok(figureKindsFor(body(topic)).includes("triangles"), topic);
      }
      // Trigonometry and area are not triangle drawings.
      for (const topic of ["حساب المثلثات", "مساحة المثلث", "Area of a triangle"]) {
        assert.ok(!figureKindsFor(body(topic)).includes("triangles"), topic);
      }
      assert.deepEqual(figureKindsFor(body("تطابق المثلثات", { subject: "العلوم" })), []);
      assert.deepEqual(figureKindsFor(body("تطابق المثلثات", { figures: undefined })), []);
    });
    withFlag(undefined, () => assert.deepEqual(figureKindsFor(body("تطابق المثلثات")), []));
  });

  it("puts the clause in the worksheet prompt only for such a request", () => {
    withFlag("true", () => {
      assert.ok(worksheetPromptAr(body("تطابق المثلثات", { questionCount: 5 })).includes('"kind":"triangles"'));
      assert.ok(worksheetPromptEn(body("Congruent triangles", { questionCount: 5 })).includes('"kind":"triangles"'));
      assert.ok(!worksheetPromptAr(body("حل المعادلات", { questionCount: 5 })).includes('"kind":"triangles"'));
    });
  });
});

describe("a triangles drawing on a stored question", () => {
  const worksheet = (visual: unknown, answer: string) => ({
    sections: [{ title: "s", questions: [{ text: "جد قيمة y", points: 2, visual }] }],
    answerKey: [{ num: 1, answer }],
  });
  const page141 = { kind: "triangles", triangles: [{ vertices: ["M", "L", "O"], angles: { a: { unknown: "y" }, b: { given: 63 }, c: { right: true } } }] };
  const kept = (visual: unknown, answer: string) =>
    (sanitizeWorksheetExtras("worksheet", worksheet(visual, answer), { figures: true }) as ReturnType<typeof worksheet>).sections[0]!.questions[0] as Record<string, unknown>;

  it("keeps the drawing when the key is the solved unknown", () => {
    assert.deepEqual(kept(page141, "27")["visual"], page141);
    assert.deepEqual(kept(page141, "y = 27°")["visual"], page141);
  });

  it("drops the drawing, never the question, when the key disagrees with it", () => {
    const q = kept(page141, "63");
    assert.equal("visual" in q, false);
    assert.equal(q["text"], "جد قيمة y");
  });

  it("drops the drawing when the request asked for no figures", () => {
    const stripped = sanitizeWorksheetExtras("worksheet", worksheet(page141, "27"), { figures: false }) as ReturnType<typeof worksheet>;
    assert.equal("visual" in stripped.sections[0]!.questions[0]!, false);
  });
});
