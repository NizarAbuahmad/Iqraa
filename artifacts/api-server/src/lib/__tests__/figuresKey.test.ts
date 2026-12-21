import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generationKeys } from "../generationKey.ts";
import { figureKindsFor } from "../figurePrompt.ts";

const angles = { subject: "رياضيات", grade: "7", topic: "العلاقات بين الزوايا", language: "arabic" };
const k = (kind: string, body: Record<string, unknown>) => generationKeys(kind, "gpt-5.4-mini", body);
const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};
const KINDS = ["worksheet", "homework", "quiz"];

describe("a figure-bearing paper has its own pool key, only when live figures are on and apply", () => {
  it("flag OFF: every key is what it was, even for a maths angles request with figures: true", () => {
    withFlag(undefined, () => {
      for (const kind of KINDS) assert.deepEqual(k(kind, { ...angles, figures: true }), k(kind, angles), kind);
    });
  });
  it("flag ON, maths, angles topic, figures true: both keys differ from the plain one", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        const on = k(kind, { ...angles, figures: true });
        assert.notEqual(on.strictKey, k(kind, angles).strictKey, kind);
        assert.notEqual(on.coarseKey, k(kind, angles).coarseKey, kind);
      }
    });
  });
  it("flag ON but non-maths, a non-angle topic, or figures not literally true: unchanged", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        const chem = { subject: "الكيمياء", grade: "10", topic: "الزوايا", language: "arabic" };
        assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
        const frac = { ...angles, topic: "الكسور" };
        assert.deepEqual(k(kind, { ...frac, figures: true }), k(kind, frac), `${kind} fractions`);
        for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...angles, figures }), k(kind, angles), `${kind} ${String(figures)}`);
      }
    });
  });
  it("a shape topic follows the same rules: its own key only with the flag, maths and figures true", () => {
    const shape = { subject: "رياضيات", grade: "6", topic: "مساحة المثلث", language: "arabic" };
    withFlag(undefined, () => {
      for (const kind of KINDS) assert.deepEqual(k(kind, { ...shape, figures: true }), k(kind, shape), `${kind} flag off`);
    });
    withFlag("true", () => {
      for (const kind of KINDS) {
        const on = k(kind, { ...shape, figures: true });
        assert.notEqual(on.strictKey, k(kind, shape).strictKey, kind);
        assert.notEqual(on.coarseKey, k(kind, shape).coarseKey, kind);
        for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...shape, figures }), k(kind, shape), `${kind} ${String(figures)}`);
        const chem = { ...shape, subject: "الكيمياء" };
        assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
      }
    });
  });
  it("other kinds ignore the flag", () => {
    withFlag("true", () => assert.deepEqual(k("lesson-plan", { ...angles, figures: true }), k("lesson-plan", angles)));
  });
});

describe("the Grade 1-2 drawings follow the same key rule (figures: true iff wantsFigures)", () => {
  const line = { subject: "رياضيات", grade: "الصف الأول", topic: "الجمع باستعمال خط الأعداد", language: "arabic" };
  const place = { subject: "رياضيات", grade: "الصف الثاني", topic: "الآحاد والعشرات", language: "arabic" };
  it("flag OFF: every key is what it was, whatever the request carries", () => {
    withFlag(undefined, () => {
      for (const kind of KINDS) for (const b of [line, place]) assert.deepEqual(k(kind, { ...b, figures: true }), k(kind, b), `${kind} ${b.topic}`);
    });
  });
  it("flag ON, Grade 1-2 maths, figures true: its own key; any other grade, non-maths or figures not literally true: unchanged", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        for (const b of [line, place]) {
          const on = k(kind, { ...b, figures: true });
          assert.notEqual(on.strictKey, k(kind, b).strictKey, `${kind} ${b.topic}`);
          assert.notEqual(on.coarseKey, k(kind, b).coarseKey, `${kind} ${b.topic}`);
          for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...b, figures }), k(kind, b), `${kind} ${String(figures)}`);
          const g7 = { ...b, grade: "السابع" };
          assert.deepEqual(k(kind, { ...g7, figures: true }), k(kind, g7), `${kind} grade 7`);
          const g3 = { ...b, grade: "الصف الثالث" };
          assert.deepEqual(k(kind, { ...g3, figures: true }), k(kind, g3), `${kind} grade 3`);
          const chem = { ...b, subject: "الكيمياء" };
          assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
        }
      }
    });
  });
});

describe("the chart drawings follow the same key rule (figures: true iff wantsFigures)", () => {
  const bar = { subject: "رياضيات", grade: "الصف الثالث", topic: "تمثيل البيانات بالأعمدة", language: "arabic" };
  const picto = { subject: "رياضيات", grade: "الصف الأول", topic: "تمثيل البيانات بالصور", language: "arabic" };
  const stem = { subject: "رياضيات", grade: "السابع", topic: "التمثيل بالساق والورقة", language: "arabic" };
  it("flag OFF: every key is what it was, whatever the request carries", () => {
    withFlag(undefined, () => {
      for (const kind of KINDS) for (const b of [bar, picto, stem]) assert.deepEqual(k(kind, { ...b, figures: true }), k(kind, b), `${kind} ${b.topic}`);
    });
  });
  it("flag ON, maths, a chart topic, figures true: its own key (any grade); non-maths, figures not literally true, or an excluded chart: unchanged", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        for (const b of [bar, picto, stem]) {
          const on = k(kind, { ...b, figures: true });
          assert.notEqual(on.strictKey, k(kind, b).strictKey, `${kind} ${b.topic}`);
          assert.notEqual(on.coarseKey, k(kind, b).coarseKey, `${kind} ${b.topic}`);
          for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...b, figures }), k(kind, b), `${kind} ${String(figures)}`);
          const chem = { ...b, subject: "الكيمياء" };
          assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
        }
        // a lesson no template draws keeps the plain key (the double bar graph has its own key since slice 4b, below)
        const dispersion = { ...bar, grade: "الصف العاشر", topic: "مقاييس التشتت للجداول التكرارية ذات الفئات" };
        assert.deepEqual(k(kind, { ...dispersion, figures: true }), k(kind, dispersion), `${kind} dispersion of a frequency table`);
        const scatter = { ...bar, grade: "الصف العاشر", topic: "أشكال الانتشار" };
        assert.deepEqual(k(kind, { ...scatter, figures: true }), k(kind, scatter), `${kind} scatter`);
        const decimal = { ...stem, topic: "كتابة العدد النسبي بالصورة العشرية" };
        assert.deepEqual(k(kind, { ...decimal, figures: true }), k(kind, decimal), `${kind} بالصورة`);
      }
    });
  });
  it("a Grade 1 chart topic does not also claim counters or a number line, so its key is the chart key alone", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        const withFig = k(kind, { ...picto, figures: true });
        const alsoCounters = k(kind, { ...picto, topic: "الجمع والتمثيل بالصور", figures: true });
        assert.notEqual(withFig.strictKey, k(kind, picto).strictKey, kind);
        assert.notEqual(alsoCounters.strictKey, withFig.strictKey, "a different topic is a different key");
      }
      // what the keys stand for: the picture-graph topic takes the chart alone, and a topic that is both takes both
      assert.deepEqual(figureKindsFor({ ...picto, figures: true }), ["chart"]);
      assert.deepEqual(figureKindsFor({ ...picto, topic: "الجمع والتمثيل بالصور", figures: true }), ["counters", "chart"]);
    });
  });
});

describe("the slice 4b chart lessons follow the same key rule, and a mode is not a key of its own", () => {
  const LESSONS = [
    { grade: "الصف الثاني", topic: "تفسير البيانات الممثلة بجدول الإشارات" },
    { grade: "الصف الخامس", topic: "التمثيل بالخطوط" },
    { grade: "الصف الخامس", topic: "التمثيل بالأعمدة المزدوجة" },
    { grade: "الصف السادس", topic: "القطاعات الدائرية" },
    { grade: "الصف الثامن", topic: "الربيعيات" },
    { grade: "الصف التاسع", topic: "المدرجات التكرارية" },
    // slice 4c: the class-interval lessons
    { grade: "الصف السادس", topic: "الجداول والمخططات التكرارية ذات الفئات" },
    { grade: "الصف العاشر", topic: "المنحنى التكراري التراكمي" },
  ].map(b => ({ subject: "رياضيات", language: "arabic", ...b }));
  it("flag OFF: every key is what it was", () => {
    withFlag(undefined, () => {
      for (const kind of KINDS) for (const b of LESSONS) assert.deepEqual(k(kind, { ...b, figures: true }), k(kind, b), `${kind} ${b.topic}`);
    });
  });
  it("flag ON: its own key; non-maths or figures not literally true: unchanged; a lesson with no chart: unchanged", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        for (const b of LESSONS) {
          const on = k(kind, { ...b, figures: true });
          assert.notEqual(on.strictKey, k(kind, b).strictKey, `${kind} ${b.topic}`);
          assert.notEqual(on.coarseKey, k(kind, b).coarseKey, `${kind} ${b.topic}`);
          for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...b, figures }), k(kind, b), `${kind} ${String(figures)}`);
          const chem = { ...b, subject: "الكيمياء" };
          assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
        }
        const arcs = { subject: "رياضيات", language: "arabic", grade: "الصف العاشر", topic: "الأقواس والقطاعات الدائرية" };
        assert.deepEqual(k(kind, { ...arcs, figures: true }), k(kind, arcs), `${kind} arcs and sectors`);
        const bits = { ...LESSONS[0]!, topic: "مقاييس التشتت للجداول التكرارية ذات الفئات" };
        assert.deepEqual(k(kind, { ...bits, figures: true }), k(kind, bits), `${kind} dispersion of a frequency table`);
      }
    });
  });
  it("the key says «figures», not which mode: every chart lesson shares the one flag, differing only through its topic", () => {
    withFlag("true", () => {
      for (const b of LESSONS) assert.deepEqual(figureKindsFor({ ...b, figures: true }), ["chart"], b.topic);
    });
  });
});
