/**
 * The live request's `topic` is the lesson title, and the curriculum files write Grades 1-6 with harakat
 * («الْآحادُ وَالْعَشَراتُ»). The topic regexes of every figure kind must therefore match the title as written,
 * not only an unvowelled one: these are real titles, checked to exist in the curriculum data.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { figureKindsFor } from "../figurePrompt.ts";
import { quizPromptAr, worksheetPromptAr } from "../prompts.ts";

const DATA = fileURLToPath(new URL("../../../../../lib/curriculum/src/data/", import.meta.url));
const titlesOf = (grade: number): Set<string> => {
  const out = new Set<string>();
  for (const sem of [1, 2]) {
    const d = JSON.parse(readFileSync(`${DATA}iqra_curriculum_g${grade}_math_sem${sem}.json`, "utf8"));
    for (const u of d.units) for (const l of u.lessons) if (l.title_ar) out.add(l.title_ar);
  }
  return out;
};

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

// [grade number, grade name as the app sends it, real title, the kinds it gets]
const REAL: [number, string, string, string[]][] = [
  [7, "الصف السابع", "العلاقات بين الزوايا", ["angles"]],
  [7, "الصف السابع", "زوايا المثلث", ["angles", "shape", "triangles"]],
  [3, "الصف الثالث", "الزَّوايا", ["angles"]],
  [3, "الصف الثالث", "المُحيطُ", ["shape"]],
  [3, "الصف الثالث", "مِساحَةُ المُسْتَطيلِ", ["shape"]],
  [4, "الصف الرابع", "قِياسُ الزَّوايا وَرَسْمُها", ["angles"]],
  [6, "الصف السادس", "مِساحَةُ المُثَلَّثِ", ["shape"]],
  [6, "الصف السادس", "الدّائِرَةُ وَأَجْزاؤُها", ["shape"]],
  [1, "الصف الأول", "الْجَمْعُ بِاسْتِعْمالِ خَطِّ الْأَعْدادِ", ["number-line"]],
  [1, "الصف الأول", "الطَّرْحُ بِاسْتِعْمالِ خَطِّ الْأَعْدادِ", ["number-line"]],
  [1, "الصف الأول", "الْعَدُّ الْقَفْزِيُّ", ["number-line"]],
  [2, "الصف الثاني", "تَمْثيلُ الْأَعْدادِ عَلى خَطِّ الْأَعْدادِ", ["number-line"]],
  [1, "الصف الأول", "الْآحادُ وَالْعَشَراتُ", ["counters"]],
  [1, "الصف الأول", "الْقيمَةُ الْمَنْزِلِيَّةُ", ["counters"]],
  [1, "الصف الأول", "مُكَوِّناتُ الْعَدَدِ 10", ["counters"]],
  [1, "الصف الأول", "الطَّرْحُ بِإيجادِ عَشَرَةٍ", ["counters"]],
  [2, "الصف الثاني", "الْقيمَةُ الْمَنْزِلِيَة", ["counters"]],
  [1, "الصف الأول", "تَمْثيلُ الْبَياناتِ بِالصُّوَرِ", ["chart"]],
  [1, "الصف الأول", "تَفْسيرُ بَياناتٍ مُمَثَّلَةٍ بِالصُّوَرِ", ["chart"]],
  [2, "الصف الثاني", "تَمْثيلُ الْبَياناتِ بِالصُّوَرِ", ["chart"]],
  [2, "الصف الثاني", "تَفْسيرُ الْبَياناتِ الْمُمَثَّلَةِ بِالصُّوَرِ", ["chart"]],
  [3, "الصف الثالث", "تَمْثيلُ البَياناتِ بِالأَعْمِدَةِ", ["chart"]],
  [3, "الصف الثالث", "تَفْسيرُ البَياناتِ المُمَثَّلَةِ بِالأَعْمِدَةِ", ["chart"]],
  [4, "الصف الرابع", "تَمْثيلُ البَياناتِ بِالأَعْمِدَةِ", ["chart"]],
  [4, "الصف الرابع", "تَمْثيلُ البَياناتِ بِالنِّقاطِ", ["chart"]],
  [7, "الصف السابع", "التمثيل بالساق والورقة", ["chart"]],
  // slice 4b: the lessons that have a clause of their own (the modes are `chartMoreFigurePrompt.test.ts`)
  [2, "الصف الثاني", "تَفْسيرُ الْبَياناتِ الْمُمَثَّلَةِ بِجَدْوَلِ الْإِشاراتِ", ["chart"]],
  [5, "الصف الخامس", "التَّمْثيلُ بِالأَعْمِدَةِ المُزْدَوَجَةِ", ["chart"]],
  [5, "الصف الخامس", "التَّمْثيلُ بِالخُطوطِ", ["chart"]],
  [6, "الصف السادس", "القِطاعاتُ الدّائِرِيَّةُ", ["chart"]],
  [8, "الصف الثامن", "الرُّبَيعيّات", ["chart"]],
  [9, "الصف التاسع", "المدرجات التكرارية", ["chart"]],
  // slice 4c: the class-interval histogram (G6) and the cumulative frequency curve (G10)
  [6, "الصف السادس", "الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ", ["chart"]],
  [10, "الصف العاشر", "المنحنى التكراري التراكمي", ["chart"]],
  // not drawn: no template draws them, and «بالصورة» (in the form of) is not «بالصور» (with pictures)
  [10, "الصف العاشر", "الأقواس والقطاعات الدائرية", []],
  [10, "الصف العاشر", "معادلة الدائرة", ["shape"]], // a circle-geometry lesson: its shape clause, no chart
  [9, "الصف التاسع", "الجداول التكرارية ذات الفئات", []],
  [7, "الصف السابع", "كتابة العدد النسبي بالصورة العشرية", []],
  [8, "الصف الثامن", "المعادلة الخطية بالصورة القياسية", []],
];

describe("real, diacritized lesson titles", () => {
  it("every title below exists in the curriculum data exactly as written", () => {
    const cache = new Map<number, Set<string>>();
    for (const [g, , title] of REAL) {
      if (!cache.has(g)) cache.set(g, titlesOf(g));
      assert.ok(cache.get(g)!.has(title), `grade ${g}: ${title}`);
    }
  });
  it("each gets the kinds of its lesson, in the clause order", () => {
    withFlag("true", () => {
      for (const [, grade, title, kinds] of REAL) {
        assert.deepEqual(figureKindsFor({ subject: "الرياضيات", grade, topic: title, figures: true }), kinds, `${grade}: ${title}`);
      }
    });
  });
  it("the grade gate of number lines and counters still holds for a vowelled title", () => {
    withFlag("true", () => {
      for (const grade of ["الصف السابع", "الصف الثالث", "الصف العاشر"]) {
        assert.deepEqual(figureKindsFor({ subject: "الرياضيات", grade, topic: "الْآحادُ وَالْعَشَراتُ", figures: true }), [], grade);
        assert.deepEqual(figureKindsFor({ subject: "الرياضيات", grade, topic: "الْجَمْعُ بِاسْتِعْمالِ خَطِّ الْأَعْدادِ", figures: true }), [], grade);
      }
    });
  });
  it("flag off: nothing, and the prompts are byte-identical, for a vowelled title", () => {
    withFlag(undefined, () => {
      for (const [, grade, title] of REAL) {
        assert.deepEqual(figureKindsFor({ subject: "الرياضيات", grade, topic: title, figures: true }), []);
        const b = { subject: "الرياضيات", grade, topic: title, numQuestions: 8 };
        assert.equal(worksheetPromptAr({ ...b, figures: true }), worksheetPromptAr(b));
        assert.equal(quizPromptAr({ ...b, figures: true }), quizPromptAr(b));
      }
    });
  });
  it("a tatweel inside a title does not hide it either", () => {
    withFlag("true", () => {
      assert.deepEqual(figureKindsFor({ subject: "الرياضيات", grade: "السابع", topic: "زوـايا المثلث", figures: true }), ["angles", "shape", "triangles"]);
    });
  });
});
