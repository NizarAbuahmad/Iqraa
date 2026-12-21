/**
 * The teaching style has to reach the prompt, and shape more than one field.
 *
 * Run:
 *   node --experimental-strip-types --test \
 *     artifacts/api-server/src/lib/__tests__/lessonStylePrompts.test.ts
 *
 * Both builders used to interpolate the style's name into a single line and
 * stop — the English one passed the raw enum token (`inquiry`) rather than a
 * phrase. Nothing downstream told the model what an inquiry lesson or a
 * collaborative lesson structurally IS, so the live path had the same defect as
 * the offline generator. These clauses mirror
 * `artifacts/mobile/services/ai/lessonPlanBlueprints.ts`; change one, change
 * the other.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  lessonPlanPromptAr, lessonPlanPromptEn,
  lessonStyleClauseAr, lessonStyleClauseEn,
} from "../prompts.ts";

const base = { subject: "الرياضيات", grade: "العاشر", topic: "قانون الجيوب", duration: 45 };
const STYLES = ["direct", "inquiry", "collaborative"] as const;

describe("lesson-plan prompts differ per teaching style", () => {
  for (const [name, build] of [["ar", lessonPlanPromptAr], ["en", lessonPlanPromptEn]] as const) {
    it(`${name}: all three styles produce different prompts`, () => {
      const prompts = STYLES.map(teachingStyle => build({ ...base, teachingStyle }));
      assert.equal(new Set(prompts).size, STYLES.length, `${name}: only ${new Set(prompts).size} distinct`);
    });

    it(`${name}: the clause covers the whole plan, not just mainActivity`, () => {
      const p = build({ ...base, teachingStyle: "collaborative" });
      assert.match(p, name === "ar" ? /في كل حقول الخطة/ : /across EVERY field of the plan/);
      // It must actually name the other phases it governs.
      assert.match(p, /guidedPractice/);
      assert.match(p, /independentPractice/);
    });

    it(`${name}: an unknown style falls back to direct rather than vanishing`, () => {
      const p = build({ ...base, teachingStyle: "socratic-seminar" });
      const direct = build({ ...base, teachingStyle: "direct" });
      assert.equal(p, direct);
    });
  }

  it("the style name is followed by its structure, not left standing alone", () => {
    // It used to be a lone `Teaching style: inquiry` line with nothing after
    // it — the model was told the label and never what it meant.
    const p = lessonPlanPromptEn({ ...base, teachingStyle: "inquiry" });
    assert.match(p, /Teaching style: inquiry\nThe structure this style requires/);
    assert.match(p, /The rule comes last, not first/);
  });
});

describe("each style's clause states what that style requires", () => {
  it("inquiry forbids opening with the rule", () => {
    assert.match(lessonStyleClauseAr({ teachingStyle: "inquiry" }), /ممنوع: أن تبدأ الحصة بتعريف القاعدة/);
    assert.match(lessonStyleClauseEn({ teachingStyle: "inquiry" }), /Forbidden: opening the lesson by stating the rule/);
  });

  it("collaborative forbids the exact self-contradiction the old plan carried", () => {
    assert.match(lessonStyleClauseAr({ teachingStyle: "collaborative" }), /المناقشة بين الطلبة مؤجّلة/);
    assert.match(lessonStyleClauseAr({ teachingStyle: "collaborative" }), /ممنوع تمامًا/);
    assert.match(lessonStyleClauseEn({ teachingStyle: "collaborative" }), /peer discussion is not permitted/);
    assert.match(lessonStyleClauseEn({ teachingStyle: "collaborative" }), /Strictly forbidden/);
  });

  it("direct is the only style whose independent stage is discussion-free", () => {
    const direct = lessonStyleClauseEn({ teachingStyle: "direct" });
    assert.match(direct, /Only here is independent practice individual and discussion-free/);
    for (const teachingStyle of ["inquiry", "collaborative"] as const) {
      assert.ok(
        !/discussion-free/.test(lessonStyleClauseEn({ teachingStyle })),
        `${teachingStyle} should not claim a discussion-free stage`,
      );
    }
  });

  it("collaborative demands individual accountability after the group work", () => {
    assert.match(lessonStyleClauseEn({ teachingStyle: "collaborative" }), /individual accountability AFTER the group work/i);
    assert.match(lessonStyleClauseAr({ teachingStyle: "collaborative" }), /مساءلة فردية/);
  });
});

describe("a blended style has its own clause", () => {
  const BLENDS = ["discover-consolidate", "teach-collaborate"] as const;

  for (const [name, build] of [["ar", lessonPlanPromptAr], ["en", lessonPlanPromptEn]] as const) {
    it(`${name}: both blends and the three styles all produce different prompts`, () => {
      const prompts = [...STYLES, ...BLENDS].map(teachingStyle => build({ ...base, teachingStyle }));
      assert.equal(new Set(prompts).size, prompts.length);
    });
  }

  it("discover-consolidate: inquiry opens, the teacher consolidates, no group cards", () => {
    const ar = lessonStyleClauseAr({ teachingStyle: "discover-consolidate" });
    assert.match(ar, /استقصاء ثم تثبيت مباشر/);
    assert.match(ar, /ممنوع: أن تبدأ الحصة بتعريف القاعدة/);
    assert.match(ar, /حُلَّ مع الطلبة مثالًا واحدًا يوجّهون كل خطوة فيه/);
    const en = lessonStyleClauseEn({ teachingStyle: "discover-consolidate" });
    assert.match(en, /Forbidden: opening the lesson by stating the rule/);
    assert.match(en, /one shared example/);
  });

  it("teach-collaborate: direct first, then four cards, then an individual sheet", () => {
    const ar = lessonStyleClauseAr({ teachingStyle: "teach-collaborate" });
    assert.match(ar, /شرح مباشر ثم تعلّم تعاوني/);
    assert.match(ar, /أربع بطاقات مهام \*\*مختلفة\*\*/);
    assert.match(ar, /مساءلة فردية \*\*بعد\*\* العمل الجماعي/);
    const en = lessonStyleClauseEn({ teachingStyle: "teach-collaborate" });
    assert.match(en, /four \*\*different\*\* task cards/);
    assert.match(en, /Individual accountability \*\*after\*\* the group work/);
    // The main activity holds back the collaborative TASK, not every kind of group work (offline direct plans use groups there).
    assert.match(ar, /ولا ينفّذ الطلبة المهمة التعاونية \(بطاقات المهام الأربع\) بعد/);
    assert.match(en, /students do not do the collaborative task \(the four task cards\) yet/);
    assert.doesNotMatch(en, /do not work in groups/);
  });

  it("both clauses still say they govern every field of the plan", () => {
    for (const teachingStyle of BLENDS) {
      assert.match(lessonStyleClauseAr({ teachingStyle }), /في كل حقول الخطة/);
      assert.match(lessonStyleClauseEn({ teachingStyle }), /across EVERY field of the plan/);
    }
  });

  it("a single style's clause is byte-for-byte what it was", () => {
    assert.match(lessonStyleClauseEn({ teachingStyle: "inquiry" }), /^Teaching style: inquiry\nThe structure this style requires/);
    assert.match(lessonStyleClauseAr({ teachingStyle: "collaborative" }), /^أسلوب التدريس: تعاوني\n/);
  });
});

// The model copies the prompt's own words into the plan, so «سؤالًا حقيقيًا» came
// back in live plans after the offline text had moved to «جادًّا» (copy review,
// 2026-12-08). The board swap asks for a serious question, worded the same both ways.
describe("the board swap asks for a «جادّ» question, not a «حقيقي» one", () => {
  for (const teachingStyle of ["collaborative", "teach-collaborate"]) {
    it(teachingStyle, () => {
      const clause = lessonStyleClauseAr({ teachingStyle });
      assert.match(clause, /سؤال(?:ًا)? جاد(?:ًّا|ّ)/);
      assert.doesNotMatch(clause, /سؤال(?:ًا)? حقيقي/);
    });
  }
});
