/**
 * Activity prompt builders — one prompt per format.
 *
 * Run:
 *   node --experimental-strip-types --test \
 *     artifacts/api-server/src/lib/__tests__/activityPrompts.test.ts
 *
 * `activityPromptAr`/`activityPromptEn` used to inject the type name into the
 * opening sentence and then ask for the same fixed JSON shape for all five
 * formats. The model had nothing to differentiate on, so live generation had
 * the same defect the offline generator did: a "game" was four cooperative
 * steps with the word game in the title. These tests pin that each format
 * carries its own structure clause, in both languages — the same regression
 * `classroomPrompts.test.ts` exists to prevent on the classroom side.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { activityPromptAr, activityPromptEn } from "../prompts.ts";

const FORMATS = ["individual", "group", "discussion", "hands-on", "game", "debate", "role-play", "presentation", "peer-teaching", "think-pair-share", "press-conference", "gallery-walk", "fishbowl", "numbered-heads", "reciprocal", "jigsaw", "inside-outside", "solution-chain", "say-it-back"] as const;

const baseBody = {
  subject: "الرياضيات",
  grade: "العاشر",
  topic: "قانون الجيوب",
  duration: 30,
};

describe("activity prompts differ per format", () => {
  for (const build of [
    { name: "ar", fn: activityPromptAr },
    { name: "en", fn: activityPromptEn },
  ]) {
    it(`${build.name}: every format produces a different prompt`, () => {
      const prompts = FORMATS.map(activityType => build.fn({ ...baseBody, activityType }));
      assert.equal(
        new Set(prompts).size,
        FORMATS.length,
        `${build.name}: only ${new Set(prompts).size} distinct prompts for ${FORMATS.length} formats`,
      );
    });

    it(`${build.name}: the warm-up variant overrides the activity type`, () => {
      const warm = build.fn({ ...baseBody, activityType: "game", activityVariant: "warmup" });
      const game = build.fn({ ...baseBody, activityType: "game" });
      assert.notEqual(warm, game);
      assert.match(warm, /"activityType": "warmup"/);
    });

    it(`${build.name}: an unknown format still gets a structure clause`, () => {
      const prompt = build.fn({ ...baseBody, activityType: "station-rotation" });
      assert.ok(prompt.length > 400, "fell through to a bare prompt");
      assert.match(prompt, /station-rotation/);
    });

    it(`${build.name}: every prompt states the duration the steps must sum to`, () => {
      for (const activityType of FORMATS) {
        const prompt = build.fn({ ...baseBody, activityType });
        assert.match(prompt, /30/, `${activityType}: no duration constraint`);
      }
    });
  }
});

describe("each format's clause names what that format requires", () => {
  it("individual forbids group work outright", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "individual" });
    const en = activityPromptEn({ ...baseBody, activityType: "individual" });
    assert.match(ar, /قسّم الطلبة/, "must name the phrase it is forbidding");
    assert.match(ar, /ممنوع/);
    assert.match(en, /forbidden/i);
    assert.match(en, /divide students into/i);
  });

  it("group demands a jigsaw with different parts per member", () => {
    assert.match(activityPromptAr({ ...baseBody, activityType: "group" }), /جيقسو/);
    assert.match(activityPromptEn({ ...baseBody, activityType: "group" }), /JIGSAW/);
  });

  it("discussion demands a contestable claim and two votes", () => {
    assert.match(activityPromptAr({ ...baseBody, activityType: "discussion" }), /ادعاء/);
    assert.match(activityPromptAr({ ...baseBody, activityType: "discussion" }), /تصويت/);
    assert.match(activityPromptEn({ ...baseBody, activityType: "discussion" }), /contestable claim/i);
    assert.match(activityPromptEn({ ...baseBody, activityType: "discussion" }), /second vote/i);
  });

  it("hands-on demands physical materials, not worksheets", () => {
    assert.match(activityPromptAr({ ...baseBody, activityType: "hands-on" }), /مسطرة/);
    assert.match(activityPromptEn({ ...baseBody, activityType: "hands-on" }), /card stock/i);
  });

  // The rule was maths-shaped: «compare the value you MEASURED with the value
  // the rule gives», with a ruler and protractor as the example kit. A
  // chemistry or English lesson cannot do that, so the model either forced it
  // or wrote a paper activity. The offline blueprints were fixed alongside
  // (services/__tests__/handsOnActivity.test.ts in the mobile app).
  it("hands-on is subject-neutral: it says what to build for each kind of lesson, and when NOT to measure", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "hands-on" });
    const en = activityPromptEn({ ...baseBody, activityType: "hands-on" });
    assert.match(ar, /لا تشترط المسطرة أو المنقلة إلا إذا كان الدرس يتضمن قياسًا/);
    assert.match(en, /Do not require a ruler or protractor unless the lesson involves measuring/);
    // A kit and a product for each of the other kinds of lesson.
    assert.match(ar, /كرات وعيدان/);
    assert.match(ar, /بطاقات/);
    assert.match(en, /balls and sticks/i);
    assert.match(en, /cards/i);
    // The constant part of the format: check the product against the rule or
    // the book, and explain any mismatch.
    assert.match(ar, /الكتاب/);
    assert.match(en, /textbook/i);
    // And the old maths-only phrasing is gone.
    assert.doesNotMatch(ar, /القيمة التي قاسها/);
    assert.doesNotMatch(en, /the value they measured/);
  });

  it("game demands rules, rounds, scoring and a win condition", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "game" });
    const en = activityPromptEn({ ...baseBody, activityType: "game" });
    for (const re of [/قواعد/, /جولتين/, /لوحة نتائج/, /شرط فوز/]) assert.match(ar, re);
    for (const re of [/rules/i, /two rounds/i, /scoreboard/i, /win condition/i]) assert.match(en, re);
  });

  it("debate demands drawn sides, fixed turns and judging by criteria", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "debate" });
    const en = activityPromptEn({ ...baseBody, activityType: "debate" });
    for (const re of [/بالقرعة/, /متحدث افتتاح/, /متحدث رد/, /لجنة تحكيم/, /يرى هذا الصف أن/, /مناظرة/]) assert.match(ar, re);
    for (const re of [/drawing lots/i, /rebuttal/i, /judging panel/i, /This class believes that/, /Forbidden: a vote on personal opinion/]) assert.match(en, re);
  });

  it("role-play demands secret conflicting cards, an observer and a written agreement — and no winner", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "role-play" });
    const en = activityPromptEn({ ...baseBody, activityType: "role-play" });
    for (const re of [/سرّيتين/, /مراقب/, /اتفاقًا مكتوبًا/, /لا تنازل بلا مقابل/, /ممنوع: النقاط والفائز/]) assert.match(ar, re);
    for (const re of [/secret/i, /observer/i, /written, signed agreement/i, /no concession without something in return/i, /Forbidden: points, a winner/]) assert.match(en, re);
  });

  it("presentation demands criteria, a topic per speaker, rehearsal and small circles", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "presentation" });
    const en = activityPromptEn({ ...baseBody, activityType: "presentation" });
    for (const re of [/معايير عرض معلنة/, /محورًا مختلفًا/, /تدريبًا ثنائيًا/, /دوائر صغيرة/, /بطاقة إلقاء/]) assert.match(ar, re);
    for (const re of [/criteria announced before preparation/i, /different topic/i, /paired rehearsal/i, /small circles/i, /cue card/i]) assert.match(en, re);
  });

  it("peer-teaching demands two different cards, the learner holding the pen and a new proof question", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "peer-teaching" });
    const en = activityPromptEn({ ...baseBody, activityType: "peer-teaching" });
    for (const re of [/تعليم أقران/, /مختلفة/, /القلم مع المتعلّم/, /سؤالًا \*\*جديدًا\*\*/, /ليس جيقسو/]) assert.match(ar, re);
    for (const re of [/PEER TEACHING/, /different/, /learner holds the pen/, /\*\*new\*\* question/, /not a jigsaw/]) assert.match(en, re);
  });

  it("think-pair-share demands three rising cycles, writing before talking, a joint answer and drawn names — no vote", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "think-pair-share" });
    const en = activityPromptEn({ ...baseBody, activityType: "think-pair-share" });
    for (const re of [/ثلاث دورات/, /قبل أي كلام/, /إجابة \*\*واحدة\*\*/, /يُسحب فيه اسم/, /ممنوع: الادعاء القابل للجدل والتصويت/]) assert.match(ar, re);
    for (const re of [/THINK-PAIR-SHARE/, /three cycles/, /before anyone talks/, /\*\*one\*\* answer/, /drawn at random/, /Forbidden: a contestable claim and votes/]) assert.match(en, re);
  });

  it("press-conference demands two experts, a three-rung ladder with a follow-up from the answer, and a report the expert signs", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "press-conference" });
    const en = activityPromptEn({ ...baseBody, activityType: "press-conference" });
    for (const re of [/مؤتمر صحفي/, /خبيران وثلاثة صحفيين/, /سؤال \*\*متابعة\*\*/, /ولا يقرأ بطاقته/, /يوقّعه الخبير/, /ممنوع: أن يلقي الخبير كلمة متصلة/]) assert.match(ar, re);
    for (const re of [/PRESS CONFERENCE/, /two experts and three reporters/, /\*\*follow-up\*\*/, /does not read the card/, /the expert signs/, /Forbidden: the expert giving a continuous talk/]) assert.match(en, re);
  });

  it("gallery-walk demands a comment rule, a circled step, two rounds with a silent host, and a poster the pair changes", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "gallery-walk" });
    const en = activityPromptEn({ ...baseBody, activityType: "gallery-walk" });
    for (const re of [/جولة معرض/, /«نجمة» لخطوة واضحة/, /دائرة حول الخطوة/, /مضيفًا/, /غيّرنا… لأنّ زميلنا سأل/, /ممنوع: أن يصحّح المعلم الملصقات/]) assert.match(ar, re);
    for (const re of [/GALLERY WALK/, /a "star" for a clear step/, /circles the step they expect/, /host/, /We changed… because our classmate asked/, /Forbidden: the teacher correcting posters/]) assert.match(en, re);
  });

  it("fishbowl demands an empty chair, three tallied listening moves, a talking object, swapped circles and feedback with no verdict", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "fishbowl" });
    const en = activityPromptEn({ ...baseBody, activityType: "fishbowl" });
    for (const re of [/حلقة حوض/, /كرسي فارغ/, /أداة الكلام/, /تتبادل الدائرتان المكانين/, /ما رأيته منك/, /ممنوع: ادعاء قابل للجدل والتصويت/]) assert.match(ar, re);
    for (const re of [/FISHBOWL/, /empty chair/, /talking object/, /circles swapping places/, /what I saw you do/, /Forbidden: a contestable claim and votes/]) assert.match(en, re);
  });

  it("numbered heads demands numbered members, a random draw, a silent group, reasons after each step and no teacher-picked number", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "numbered-heads" });
    const en = activityPromptEn({ ...baseBody, activityType: "numbered-heads" });
    for (const re of [/الرؤوس المرقمة/, /سيُسحب رقم عشوائيًا/, /السبب بعد كل خطوة/, /رقم مختلف عن الأول/, /ممنوع: أن يختار المعلم الرقم بنفسه/]) assert.match(ar, re);
    for (const re of [/NUMBERED HEADS TOGETHER/, /drawn at random/, /the reason after each step/, /different number from the first/, /Forbidden: the teacher choosing the number/]) assert.match(en, re);
  });

  it("reciprocal demands four roles that all speak before anyone calculates, a prediction checked against the answer and a rotation", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "reciprocal" });
    const en = activityPromptEn({ ...baseBody, activityType: "reciprocal" });
    for (const re of [/التدريس التبادلي/, /الملخِّص/, /المتنبِّئ/, /ولا يكتب قبل أن يتكلم الأربعة/, /ينتقل كل طالب إلى الدور التالي/, /ممنوع: أن يحسب أحد أو يكتب قبل/]) assert.match(ar, re);
    for (const re of [/RECIPROCAL TEACHING/, /Summariser/, /Predictor/, /until all four have spoken/, /moves to the next role/, /Forbidden: calculating or writing before all four roles/]) assert.match(en, re);
  });

  it("jigsaw demands split cards, expert groups, teaching from face-down notes and a solo solve", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "jigsaw" });
    const en = activityPromptEn({ ...baseBody, activityType: "jigsaw" });
    for (const re of [/الخبراء والعودة/, /لن ترى بطاقة زميلك/, /مجموعات الخبراء/, /مقلوبة/, /وحده/, /ممنوع: أن يعلّم المعلم/]) assert.match(ar, re);
    for (const re of [/JIGSAW/, /you will not see your teammate's card/, /expert groups/, /face down/, /solves alone/, /Forbidden: the teacher teaching the card/]) assert.match(en, re);
  });

  it("inside-outside demands two circles, aloud-only talk, a new partner each round and something new said", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "inside-outside" });
    const en = activityPromptEn({ ...baseBody, activityType: "inside-outside" });
    for (const re of [/الدائرتان/, /ولا يكتب أحد حتى تنتهي الجولات/, /شريك جديد/, /لم يقله شريكك السابق/, /ممنوع: أن يقف الزوج ذاته/]) assert.match(ar, re);
    for (const re of [/INSIDE-OUTSIDE CIRCLES/, /nobody writes until the rounds are over/, /new partner/, /something your last partner did not/, /Forbidden: the same pair staying together/]) assert.match(en, re);
  });

  it("say-it-back demands a restatement before any reply, a Right, and nothing written", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "say-it-back" });
    const en = activityPromptEn({ ...baseBody, activityType: "say-it-back" });
    for (const re of [/أعِد ما سمعت/, /سمعتك تقول…/, /صحيح/, /لا يكتب أحد شيئًا/, /ممنوع: أن يردّ المستمع قبل أن يعيد ما سمعه/]) assert.match(ar, re);
    for (const re of [/SAY IT BACK/, /I heard you say…/, /Right/, /nobody writes anything/, /Forbidden: the listener replying before saying back what they heard/]) assert.match(en, re);
  });

  it("solution-chain demands one step per voice, a Stop to ask why and no writing before the answer", () => {
    const ar = activityPromptAr({ ...baseBody, activityType: "solution-chain" });
    const en = activityPromptEn({ ...baseBody, activityType: "solution-chain" });
    for (const re of [/سلسلة الحل/, /الخطوة… لأن…/, /قف/, /لا يكتب أحد حتى تصل السلسلة/, /ممنوع: أن يقول طالب واحد الحل كاملًا/]) assert.match(ar, re);
    for (const re of [/SOLUTION CHAIN/, /The step is… because…/, /Stop/, /nobody writes until the chain reaches the answer/, /Forbidden: one student saying the whole solution/]) assert.match(en, re);
  });

  it("warm-up forbids teaching the new content", () => {
    assert.match(activityPromptAr({ ...baseBody, activityVariant: "warmup" }), /ممنوع: شرح المحتوى الجديد/);
    assert.match(activityPromptEn({ ...baseBody, activityVariant: "warmup" }), /Forbidden: teaching the new content/);
  });
});

// A teacher who types a question as the objective («…: لو كنت وزير التربية ليوم
// واحد، ماذا تغيّر؟») wants THAT question discussed. The discussion clause asked
// for an invented contestable claim regardless, and the offline blueprint did
// the same; both now build the discussion around the teacher's question.
describe("discussion uses the teacher's question", () => {
  it("tells the model to make the objective's question the discussion question (ar)", () => {
    const p = activityPromptAr({ ...baseBody, activityType: "discussion", objectives: "لو كنت وزير التربية ليوم واحد، ماذا تغيّر؟" });
    assert.match(p, /إن كان في هدف النشاط سؤال كتبه المعلم/);
  });
  it("tells the model to make the objective's question the discussion question (en)", () => {
    const p = activityPromptEn({ ...baseBody, activityType: "discussion", objectives: "If you were minister for a day, what would you change?" });
    assert.match(p, /If the activity objective contains a question the teacher wrote/);
  });
});
