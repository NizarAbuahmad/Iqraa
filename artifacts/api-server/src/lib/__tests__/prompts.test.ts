/**
 * `lessonPlanPromptAr`/`lessonPlanPromptEn` — the prior-knowledge review block.
 *
 * Run:
 *   node --experimental-strip-types --test \
 *     artifacts/api-server/src/lib/__tests__/prompts.test.ts
 *
 * A teacher can ask for a warm-up review of prior material two ways: ticking
 * "include prior-knowledge review" (grounded `priorKnowledge` concepts from
 * the unit's own curriculum data) and/or typing free-text notes on topics to
 * re-explain (`priorTopicsNotes`, which may reach across grades). Either one
 * must turn the block on; neither must silently invent content the request
 * did not send, and the `"priorReview"` line in the requested JSON shape must
 * track whether the block is actually active — a plan whose block is absent
 * has nowhere honest to put a review.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { readFileSync } from "node:fs";
import { lessonPlanPromptAr, lessonPlanPromptEn, READINESS_WELL_KNOWN_SHARE, readinessRows } from "../prompts.ts";

const BASE = { subject: "الرياضيات", grade: "العاشر", topic: "المعادلات التربيعية", duration: 45 };

describe("lessonPlanPromptAr — prior-knowledge review", () => {
  it("adds no review block or JSON line when nothing was asked for", () => {
    const prompt = lessonPlanPromptAr(BASE);
    assert.ok(!prompt.includes("priorReview"));
    assert.ok(!/مراجعة/.test(prompt));
  });

  it("omits the block when includePriorReview is set but priorKnowledge is empty", () => {
    const prompt = lessonPlanPromptAr({ ...BASE, includePriorReview: true, priorKnowledge: [] });
    assert.ok(!prompt.includes("priorReview"));
  });

  it("lists grounded concepts verbatim with the 'do not invent others' constraint", () => {
    const prompt = lessonPlanPromptAr({
      ...BASE,
      includePriorReview: true,
      priorKnowledge: ["حل معادلات تربيعية بالتحليل", "حل أنظمة معادلات خطية"],
    });
    assert.match(prompt, /حل معادلات تربيعية بالتحليل/);
    assert.match(prompt, /حل أنظمة معادلات خطية/);
    assert.match(prompt, /لا تختلق غيرها/);
    assert.ok(prompt.includes('"priorReview"'), 'JSON shape should request a priorReview field');
  });

  it("carries free-text teacher notes verbatim, even without curriculum concepts", () => {
    const notes = "بعض الطلبة لم يستوعبوا حل المعادلات من الصف التاسع";
    const prompt = lessonPlanPromptAr({ ...BASE, priorTopicsNotes: notes });
    assert.match(prompt, new RegExp(notes.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.ok(prompt.includes('"priorReview"'));
  });

  it("does not fold review content into the objectives instruction", () => {
    const prompt = lessonPlanPromptAr({ ...BASE, priorTopicsNotes: "راجع الصف التاسع" });
    assert.match(prompt, /لا تُدرجها ضمن "objectives"/);
  });

  it("ignores whitespace-only notes", () => {
    const prompt = lessonPlanPromptAr({ ...BASE, priorTopicsNotes: "   " });
    assert.ok(!prompt.includes("priorReview"));
  });
});

describe("lessonPlanPromptEn — prior-knowledge review", () => {
  it("adds no review block or JSON line when nothing was asked for", () => {
    const prompt = lessonPlanPromptEn(BASE);
    assert.ok(!prompt.includes("priorReview"));
  });

  it("lists grounded concepts verbatim with the 'do not invent others' constraint", () => {
    const prompt = lessonPlanPromptEn({
      ...BASE,
      includePriorReview: true,
      priorKnowledge: ["Solving quadratics by factoring"],
    });
    assert.match(prompt, /Solving quadratics by factoring/);
    assert.match(prompt, /do not invent others/);
    assert.ok(prompt.includes('"priorReview"'));
  });

  it("carries free-text teacher notes verbatim", () => {
    const notes = "Some students never grasped solving equations from grade 9";
    const prompt = lessonPlanPromptEn({ ...BASE, priorTopicsNotes: notes });
    assert.ok(prompt.includes(notes));
    assert.ok(prompt.includes('"priorReview"'));
  });
});

describe("lesson plan prompts — ministryRoles", () => {
  it("asks for four teacher/learner stages only when requested", () => {
    for (const build of [lessonPlanPromptAr, lessonPlanPromptEn]) {
      assert.ok(!build(BASE).includes("ministryRoles"));
      const p = build({ ...BASE, ministryRoles: true });
      assert.ok(p.includes('"ministryRoles"'));
      assert.equal((p.match(/"learner"/g) ?? []).length, 4);
    }
  });
});

describe("lesson plan prompts — the teacher's voice", () => {
  // The offline plan says «سأعرض… ثم سأسأل…» (artifacts/mobile/services/__tests__/
  // lessonPlanTeacherVoice.test.ts); the live one has to be asked for the same,
  // or the Ministry form's «دور المُعلم» column changes voice with the AI switch.
  it("ar: asks for first-person future teacher text in every field the teacher acts in", () => {
    const p = lessonPlanPromptAr({ ...BASE, ministryRoles: true });
    assert.match(p, /بصيغة المتكلم/);
    assert.match(p, /سأعرض/);
    assert.match(p, /ولا تستخدم صيغة الأمر/);
    // It must name the fields it governs, including the Ministry column.
    for (const field of ["introduction", "mainActivity", "guidedPractice", "assessment", "ministryRoles"]) {
      const clause = p.slice(p.indexOf("بصيغة المتكلم"));
      assert.ok(clause.includes(field), `the voice rule does not name ${field}`);
    }
  });

  it("ar: the rule is there with or without ministryRoles", () => {
    assert.match(lessonPlanPromptAr(BASE), /بصيغة المتكلم/);
  });

  it("en: unchanged — the English plan has no voice rule", () => {
    assert.ok(!/first person/i.test(lessonPlanPromptEn(BASE)));
  });

  it("ar: the ministryRoles example says the teacher speaks as «I»", () => {
    const p = lessonPlanPromptAr({ ...BASE, ministryRoles: true });
    assert.match(p, /"teacher": "[^"]*سأ/);
  });
});

// The review used to be asked for as "a paragraph", and came back as a list of
// the concepts' names. It is now a taught routine per concept, matching the
// offline `lpPriorReview` (mobile `services/ai/generators.ts`).
describe("lessonPlanPrompt — the review is a taught routine", () => {
  const req = { ...BASE, includePriorReview: true, priorKnowledge: ["حل معادلات خطية"] };

  it("asks, in Arabic, for check → re-teach → confirm with answers, at most three concepts", () => {
    const p = lessonPlanPromptAr(req);
    assert.match(p, /1\) تحقّق:[^\n]*إجابته/);
    assert.match(p, /2\) إعادة شرح:[^\n]*مثال محلول/);
    assert.match(p, /3\) تأكيد:[^\n]*إجابته/);
    assert.match(p, /ثلاثة مفاهيم على الأكثر/);
    assert.ok(!/"priorReview": "[^"]*\(فقرة\)/.test(p), "the JSON shape must not ask for a paragraph");
  });

  it("asks the same in English", () => {
    const p = lessonPlanPromptEn(req);
    assert.match(p, /1\) Check:[^\n]*answer/);
    assert.match(p, /2\) Re-teach:[^\n]*worked step by step/);
    assert.match(p, /3\) Confirm:[^\n]*answer/);
    assert.ok(!/"priorReview": "[^"]*\(paragraph\)/.test(p));
  });

  // A live plan (2026-12-10, see the log) headed its extra concepts «سطر أخير:» —
  // the prompt said «فاذكره في سطر أخير» and the model copied the phrase as a
  // label. The prompt now names the heading it wants, in both clauses that
  // send a concept to a quick oral question (the readiness one too).
  it("names the heading for quick oral questions instead of saying 'a last line'", () => {
    const withReadiness = {
      ...req,
      priorReadiness: { studentCount: 20, concepts: [{ text: "حل معادلات خطية", missed: 1, answered: 20 }] },
    };
    for (const p of [lessonPlanPromptAr(req), lessonPlanPromptAr(withReadiness)]) {
      assert.ok(!/سطر أخير|السطر الأخير/.test(p), "no 'last line' phrase a model can copy as a label");
      assert.ok(p.includes("«أسئلة شفهية سريعة:»"));
    }
    for (const p of [lessonPlanPromptEn(req), lessonPlanPromptEn(withReadiness)]) {
      assert.ok(!/last line/i.test(p));
      assert.ok(p.includes('"Quick oral questions:"'));
    }
  });

  // Two rough edges from the first live plans (status-log, 2026-12-10): a
  // re-teach that skipped what its concept's title promised («…ومراحل
  // اكتشافها» taught without the discovery), and quick oral questions filed
  // under one concept that belonged to another. The prompt now says both.
  it("ties the re-teach and each quick oral question to the concept it is under", () => {
    const withReadiness = {
      ...req,
      priorReadiness: { studentCount: 20, concepts: [{ text: "حل معادلات خطية", missed: 1, answered: 20 }] },
    };
    for (const p of [lessonPlanPromptAr(req), lessonPlanPromptAr(withReadiness)]) {
      assert.ok(p.includes("ما يعد به عنوان المفهوم"), "re-teach covers what the concept's title promises");
      assert.ok(p.includes("اكتب اسم المفهوم قبل كل سؤال شفهي"), "each oral question names its concept");
      assert.ok(p.includes("لا تنقل سؤال مفهوم إلى مفهوم آخر"), "an oral question stays with its concept");
      // A title naming two cases («فقد الإلكترونات أو اكتسابها») got a worked example of one only.
      assert.ok(p.includes("فاجعل المثال أو مثالًا ثانيًا قصيرًا يغطي كلًّا منها"), "every case a title names is worked");
    }
    for (const p of [lessonPlanPromptEn(req), lessonPlanPromptEn(withReadiness)]) {
      assert.ok(p.includes("what the concept's title promises"));
      assert.ok(p.includes("Name the concept before each oral question"));
      assert.ok(p.includes("never file one concept's question under another"));
      assert.ok(p.includes("make the example, or a short second one, work each of them"));
    }
  });

  it("adds the routine only when a review was asked for", () => {
    assert.ok(!lessonPlanPromptAr(BASE).includes("إعادة شرح"));
    assert.ok(!lessonPlanPromptEn(BASE).includes("Re-teach"));
  });
});

// A class's readiness check reorders the review and names the counts. The
// offline review (`lpPriorReview`) does the same with the same threshold.
describe("lesson plan prompts — readiness results", () => {
  const base = {
    subject: "Chemistry", grade: "العاشر", topic: "نظرية بور", includePriorReview: true,
    priorKnowledge: ["الذرة ومكوناتها", "الأعداد الكمية", "الجدول الدوري"],
  };
  const readiness = {
    studentCount: 22,
    concepts: [
      { text: "الذرة ومكوناتها", missed: 2, answered: 22 },
      { text: "الأعداد الكمية", missed: 14, answered: 22 },
      { text: "التوزيع الإلكتروني للأيونات", missed: 20, answered: 22 },
    ],
  };

  it("lists the results most-missed first, and only for concepts this plan reviews", () => {
    const r = readinessRows({ ...base, priorReadiness: readiness }, base.priorKnowledge)!;
    assert.deepEqual(r.rows.map(x => x.text), ["الأعداد الكمية", "الذرة ومكوناتها"]);
    const p = lessonPlanPromptAr({ ...base, priorReadiness: readiness });
    assert.ok(p.includes("«الأعداد الكمية»: أخطأ 14 من 22"));
    assert.ok(!p.includes("التوزيع الإلكتروني للأيونات"));
    assert.ok(p.indexOf("«الأعداد الكمية»: أخطأ") < p.indexOf("«الذرة ومكوناتها»: أخطأ"));
    assert.ok(lessonPlanPromptEn({ ...base, priorReadiness: readiness }).includes("14 of 22 missed it"));
  });

  it("leaves the prompt byte for byte as it was without usable results", () => {
    const plain = lessonPlanPromptAr(base);
    for (const bad of [
      undefined,
      { studentCount: 0, concepts: readiness.concepts },
      { studentCount: 22, concepts: [{ text: "الأعداد الكمية", missed: 30, answered: 22 }] },
      { studentCount: 22, concepts: "x" },
    ]) {
      assert.equal(lessonPlanPromptAr({ ...base, priorReadiness: bad }), plain, JSON.stringify(bad));
    }
    // No review asked for: results alone add nothing.
    const noReview = { ...base, includePriorReview: false };
    assert.equal(lessonPlanPromptAr({ ...noReview, priorReadiness: readiness }), lessonPlanPromptAr(noReview));
  });

  it("uses the same well-known threshold as the app", () => {
    const src = readFileSync(new URL("../../../../mobile/services/readinessOrder.ts", import.meta.url), "utf8");
    const m = /READINESS_WELL_KNOWN_SHARE = ([0-9.]+);/.exec(src);
    assert.ok(m, "the app's threshold");
    assert.equal(Number(m[1]), READINESS_WELL_KNOWN_SHARE);
  });
});
