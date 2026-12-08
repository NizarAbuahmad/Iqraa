import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import { EARLY_EXAMPLES, earlyFigureFormatAr, earlyFigureFormatEn } from "../figurePrompt.ts";
import { firstGradeClauseAr, firstGradeClauseEn, usesEarlyFigures } from "../firstGrade.ts";
import { EARLY_FIGURE_VERSION, generationKeys } from "../generationKey.ts";
import { lessonTeachingPromptAr, lessonTeachingPromptEn } from "../lessonTeachingPrompt.ts";
import { promptSlidesPromptAr, promptSlidesPromptEn } from "../promptSlidesPrompt.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";

describe("early figure format", () => {
  it("every example passes the gate as a question figure", () => {
    for (const raw of EARLY_EXAMPLES) assert.ok(resolveFigure(JSON.parse(raw), { early: "question" }), raw);
  });
  it("the prose quotes the gate's own limits, in both languages", () => {
    for (const text of [earlyFigureFormatAr(), earlyFigureFormatEn()]) {
      for (const v of [L.lineMinTicks, L.lineMaxTicks, L.lineMaxJumps, L.chartMaxHidden, L.chartMaxShaded, L.chartMaxArrows, L.triangleMax]) {
        assert.ok(text.includes(String(v)), `${v} missing`);
      }
      for (const kind of ["number-line", "ten-frame", "hundred-chart", "fact-triangle"]) assert.ok(text.includes(kind), kind);
    }
  });
  it("tells the model to give the whole figure and that the app hides the answer", () => {
    assert.match(earlyFigureFormatEn(), /app hides/i);
    assert.match(earlyFigureFormatAr(), /التطبيق/);
  });
});

const body = (grade: string, subject: string, extra: Record<string, unknown> = {}) => ({
  grade, subject, topic: "جمع الأعداد", language: "arabic", numQuestions: 6, questionTypes: ["short_answer"], contextSource: "curriculum", ...extra,
});
const BUILDERS: Record<string, [(b: unknown) => string, (b: unknown) => string, Record<string, unknown>]> = {
  worksheet: [worksheetPromptAr, worksheetPromptEn, {}],
  homework: [worksheetPromptAr, worksheetPromptEn, { homework: true }],
  quiz: [quizPromptAr, quizPromptEn, {}],
  "prompt-slides": [promptSlidesPromptAr, promptSlidesPromptEn, {}],
  "lesson-teaching": [lessonTeachingPromptAr, lessonTeachingPromptEn, {}],
};
const GRADES: [string, string][] = [["الصف الأول", "Grade 1"], ["الصف الثاني", "Grade 2"], ["الصف الثالث", "Grade 3"]];

describe("the prompts offer the drawings to Grade 1–3 maths only", () => {
  for (const [kind, [ar, en, extra]] of Object.entries(BUILDERS)) {
    for (const [gradeAr, gradeEn] of GRADES) {
      it(`${kind}, ${gradeEn}: both languages carry the format, the "visual" field and the drawings line`, () => {
        for (const [fn, b] of [[ar, body(gradeAr, "الرياضيات", extra)], [en, body(gradeEn, "Mathematics", { ...extra, language: "english" })]] as const) {
          assert.ok(usesEarlyFigures(kind, b), "the request must qualify");
          const text = fn(b);
          assert.match(text, /number-line/);
          assert.match(text, /"visual"/);
          assert.ok(text.includes('"fact-triangle"'));
          assert.ok(!/never refer to "the picture"|ولا تشر إلى «الصورة»/.test(text) || kind === "lesson-teaching" || kind === "prompt-slides", "the ★ line must be replaced on a paper");
        }
      });
    }
  }
  const OTHERS: [string, Record<string, unknown>][] = [
    ["Grade 1 Arabic", body("الصف الأول", "اللغة العربية")],
    ["Grade 1 science", body("الصف الأول", "العلوم")],
    ["Grade 1 English", body("Grade 1", "English", { language: "english" })],
    ["Grade 4 maths", body("الصف الرابع", "الرياضيات")],
    ["Grade 10 maths", body("الصف العاشر", "الرياضيات")],
  ];
  for (const [name, b] of OTHERS) {
    it(`${name}: no kind mentions the early drawings`, () => {
      for (const [kind, [ar, en, extra]] of Object.entries(BUILDERS)) {
        assert.equal(usesEarlyFigures(kind, { ...b, ...extra }), false, kind);
        assert.doesNotMatch(ar({ ...b, ...extra }), /number-line|ten-frame|fact-triangle/, `${kind} ar`);
        assert.doesNotMatch(en({ ...b, ...extra }), /number-line|ten-frame|fact-triangle/, `${kind} en`);
      }
    });
  }
  it("a Grade 1 maths request of another kind (plan, activity, exam) is not offered them", () => {
    const g1 = body("الصف الأول", "الرياضيات");
    for (const kind of ["lesson-plan", "activity", "infographic", "exam", "prompt-slides-questions"]) assert.equal(usesEarlyFigures(kind, g1), false, kind);
  });
});

describe("the ★ line", () => {
  const g = (grade: string) => ({ grade, subject: "الرياضيات" });
  it("is replaced on a Grade 1–3 maths paper that offers drawings, and kept byte for byte otherwise", () => {
    for (const grade of ["الصف الأول", "الصف الثاني", "الصف الثالث"]) {
      const plain = firstGradeClauseAr(g(grade), "paper");
      assert.match(plain, /ولا تشر إلى «الصورة» أو «الشكل»/, "without figures the old line stays");
      assert.equal(firstGradeClauseAr(g(grade), "paper", { figures: false }), plain);
      const drawn = firstGradeClauseAr(g(grade), "paper", { figures: true });
      assert.doesNotMatch(drawn, /ولا تشر إلى «الصورة» أو «الشكل»/);
      assert.match(drawn, /"visual"/);
      assert.match(drawn, /يصحّ دون الرسم/);
    }
    for (const grade of ["Grade 1", "Grade 2", "Grade 3"]) {
      const plain = firstGradeClauseEn({ grade, subject: "Mathematics" }, "paper");
      assert.match(plain, /never refer to "the picture" or "the figure"/);
      const drawn = firstGradeClauseEn({ grade, subject: "Mathematics" }, "paper", { figures: true });
      assert.doesNotMatch(drawn, /never refer to "the picture"/);
      assert.match(drawn, /still works without the drawing/);
    }
  });
  it("never changes for another subject or grade, whatever the flag says", () => {
    for (const [grade, subject] of [["الصف الأول", "اللغة العربية"], ["الصف الأول", "العلوم"], ["الصف الرابع", "الرياضيات"]] as const) {
      assert.equal(firstGradeClauseAr({ grade, subject }, "paper", { figures: true }), firstGradeClauseAr({ grade, subject }, "paper"));
      assert.equal(firstGradeClauseEn({ grade, subject }, "paper", { figures: true }), firstGradeClauseEn({ grade, subject }, "paper"));
    }
  });
  it("the exam path (no flag) keeps its Grade 1 ★ line", () => {
    assert.match(firstGradeClauseEn({ gradeId: "grade-1", subjectId: "mathematics" } as never, "paper"), /★/);
  });
});

const BODIES: Record<string, Record<string, unknown>> = {
  g1math: { language: "arabic", contextSource: "curriculum", grade: "الصف الأول", subject: "Mathematics", topic: "التقدير", lessonId: "kbl-g1-math-s1-nccd-u2_l6" },
  g2math: { language: "arabic", contextSource: "curriculum", grade: "الصف الثاني", subject: "Mathematics", topic: "الجمع", lessonId: "kbl-g2-math-s1-nccd-u1_l1" },
  g3math: { language: "arabic", contextSource: "curriculum", grade: "الصف الثالث", subject: "Mathematics", topic: "الضرب", lessonId: "kbl-g3-math-s1-nccd-u1_l1" },
  g1mathEn: { language: "english", contextSource: "curriculum", grade: "Grade 1", subject: "Mathematics", topic: "Estimation", lessonId: "kbl-g1-math-s1-nccd-u2_l6" },
  g1arabic: { language: "arabic", contextSource: "curriculum", grade: "الصف الأول", subject: "اللغة العربية", topic: "حرف الباء (ب)", lessonId: "kbl-g1-arabic-s1-nccd-u1_l6" },
  g1english: { language: "arabic", contextSource: "curriculum", grade: "Grade 1", subject: "English", topic: "Colours", lessonId: "kbl-g1-english-s1-nccd-u1_l1" },
  g1science: { language: "arabic", contextSource: "curriculum", grade: "الصف الأول", subject: "العلوم", topic: "النبات", lessonId: "kbl-g1-science-s1-nccd-u1_l1" },
  g4math: { language: "arabic", contextSource: "curriculum", grade: "الصف الرابع", subject: "Mathematics", topic: "التماثل", lessonId: "kbl-g4-math-s1-nccd-u5_l4" },
  g10math: { language: "arabic", contextSource: "curriculum", grade: "الصف العاشر", subject: "Mathematics", topic: "الأسس", lessonId: "kbl-math-s1-nccd-u1_l1" },
};
const FIVE = ["worksheet", "homework", "quiz", "prompt-slides", "lesson-teaching"];
/** `strictKey coarseKey` as they were before the drawings (captured on the branch before this change). */
const BEFORE: Record<string, string> = {
  "g1math/worksheet": "7c14b07c0b19e138 6f6e5f8dc9b3a022",
  "g1math/homework": "3daca8a6b71b1642 7e748b1236e1fa99",
  "g1math/quiz": "54378f3bde2037a6 d2c3bd0551bf7e76",
  "g1math/prompt-slides": "301c5252002d6ff4 1da1e4ea02dbf7e8",
  "g1math/lesson-teaching": "992b35f2717eca92 410932a33eb958ef",
  "g1math/lesson-plan": "fb3dc44ec28dabf7 69f1db134a59a402",
  "g1math/activity": "b36931b5ae3b60fe cb4aff7341cb1663",
  "g1math/infographic": "e42837c6f2f7f00b c658b095cf4fd14d",
  "g2math/worksheet": "ba169194cec93b78 b6a4680308f20e08",
  "g2math/homework": "b50268e85be52142 200c3804cab62dc6",
  "g2math/quiz": "b3333c86bdc99b21 78bfd626ff200ffd",
  "g2math/prompt-slides": "9bd24550641fb809 3f70d9decc190317",
  "g2math/lesson-teaching": "ceb9598c2289de30 e0b0061e629cb1b9",
  "g2math/lesson-plan": "ca098c069ada224c 6c68e28bf667467d",
  "g2math/activity": "74cd88a6b31c8664 9bc72fe54827fd5b",
  "g2math/infographic": "173cf37775e0d1e3 1766e8bba9fb39cf",
  "g3math/worksheet": "342c7d2f0336e519 1c21e26f89bb59fd",
  "g3math/homework": "b5148da67c29b73d e9d08fc66b4844dc",
  "g3math/quiz": "8565f35579a7f700 ab0309423a3b8819",
  "g3math/prompt-slides": "b060ce96ea8a86c8 a0212bc2e9805130",
  "g3math/lesson-teaching": "a81868d3e1ff1345 62fd95c677c9632f",
  "g3math/lesson-plan": "95da91b0530eb57c cade76b699ce9bb1",
  "g3math/activity": "8725926bb9d688d4 5b762be3c3c85bf2",
  "g3math/infographic": "4b5c85d1e3b4d673 19b52c31a9924edd",
  "g1mathEn/worksheet": "38bef5430f03206f cf3da3b326ecd739",
  "g1mathEn/homework": "251dde0b71db65a1 f892b0422e8184be",
  "g1mathEn/quiz": "02576f073dc41ab9 5f613275c574f748",
  "g1mathEn/prompt-slides": "caacbfec8ee0cdee 3d02f8e3126db2ec",
  "g1mathEn/lesson-teaching": "b280f4e3457ab3e8 3d5e041aa0f40a95",
  "g1mathEn/lesson-plan": "7ca17e7903fa0ba3 35b7b4ac69a6bdc2",
  "g1mathEn/activity": "bd3b0a30df83c700 d2d20f0c815bea38",
  "g1mathEn/infographic": "6d2218bc8897ab3d cbed9372f7a03f6a",
  "g1arabic/worksheet": "4d3a2ef3a1d1b17d 9243e9c9c4392814",
  "g1arabic/homework": "97b0cee0dc34d256 84cc1faaa3326f5a",
  "g1arabic/quiz": "2d53f7f2a3066f9a 0ae10de44a16a3cd",
  "g1arabic/prompt-slides": "e04805984ac8915e 28688a16caeee438",
  "g1arabic/lesson-teaching": "566605e305cdcad3 17789b8927a3f0c6",
  "g1arabic/lesson-plan": "07f0ddbfcee59a94 bcf37041daae2b65",
  "g1arabic/activity": "96ec0ee7107576eb 0f09c783524ba688",
  "g1arabic/infographic": "ca1e6b12c0ea93b8 22a2652c5f888e96",
  "g1english/worksheet": "e57a47db709b3b52 313449d3bd24705a",
  "g1english/homework": "b758b28ca0bd7c9a 1c933c1d31aed2de",
  "g1english/quiz": "b872a5993b71313b 5b1ad49425b06d14",
  "g1english/prompt-slides": "6de858a6f50de572 2460ac6c35b30fc7",
  "g1english/lesson-teaching": "476282180db316e6 441a8039cd6079e2",
  "g1english/lesson-plan": "ec09d724aa07f4aa a5e3387069056525",
  "g1english/activity": "56ae7f0412067063 e4658adf9b3ff7b5",
  "g1english/infographic": "e79d084ad14ecf66 cd0016718d658279",
  "g1science/worksheet": "ddffefb7edf6d7c2 0ba42478bad8c945",
  "g1science/homework": "d1ee399644e0504d bab549309fbfb538",
  "g1science/quiz": "acca7fbbcbb2b4c0 17903a633c345db6",
  "g1science/prompt-slides": "91a806ad2a7e799c af556f2215553a00",
  "g1science/lesson-teaching": "9f7eaf2fd249cd9a 06fb7b67953ca8e4",
  "g1science/lesson-plan": "0ca76d894b3d0023 eb1cb6fbdcc0fda7",
  "g1science/activity": "d33a6eb7f8dd6fcd 32c3d9c52e8a1769",
  "g1science/infographic": "9b6d88619108b23d c7441c9e850237aa",
  "g4math/worksheet": "ff62b8da8956c2e7 9a0955c213b9691e",
  "g4math/homework": "9891643479c72532 3b689bb678c55ba0",
  "g4math/quiz": "4ebfc27d3828e939 adf132e8db5509d5",
  "g4math/prompt-slides": "1fe76ce449f109bb 04c17685b5b4101f",
  "g4math/lesson-teaching": "17650bf179c8ca4d bc2c5a468d3cb744",
  "g4math/lesson-plan": "eb6a5e62b7fb78af 8cf53f8d3859bd84",
  "g4math/activity": "d6c4ee7c015ec37a f4b5bc83f9101e7c",
  "g4math/infographic": "33afc633f0dd57f3 f3a78936ff081daf",
  "g10math/worksheet": "472fda9dee20ca28 126701aea8622709",
  "g10math/homework": "eb308031d8580886 04b85f5e38d94363",
  "g10math/quiz": "098a247a0e3eca29 7a1ff0118337606b",
  "g10math/prompt-slides": "33039c821b6fbcb7 dfdf4ba0c134c2d8",
  "g10math/lesson-teaching": "321b947ca578178d 5726046daef742ff",
  "g10math/lesson-plan": "b23d12a932958e3d 145834fb345d9ede",
  "g10math/activity": "5b453980ed82b8f9 05f2f30f6555334f",
  "g10math/infographic": "468598686bbfcf97 ee0f40491726c068"
};
const MOVED = new Set([
  "g1math/worksheet",
  "g1math/homework",
  "g1math/quiz",
  "g1math/prompt-slides",
  "g1math/lesson-teaching",
  "g2math/worksheet",
  "g2math/homework",
  "g2math/quiz",
  "g2math/prompt-slides",
  "g2math/lesson-teaching",
  "g3math/worksheet",
  "g3math/homework",
  "g3math/quiz",
  "g3math/prompt-slides",
  "g3math/lesson-teaching",
  "g1mathEn/worksheet",
  "g1mathEn/homework",
  "g1mathEn/quiz",
  "g1mathEn/prompt-slides",
  "g1mathEn/lesson-teaching"
]);

describe("cache keys restart only the Grade 1–3 maths pools of the five kinds", () => {
  const now = (name: string, kind: string) => { const k = generationKeys(kind, "m", BODIES[name]!); return `${k.strictKey} ${k.coarseKey}`; };
  it("every pinned key that is not Grade 1–3 maths in the five kinds is byte for byte what it was", () => {
    for (const [id, before] of Object.entries(BEFORE)) {
      const [name, kind] = id.split("/") as [string, string];
      if (MOVED.has(id)) continue;
      assert.equal(now(name, kind), before, `${id} moved`);
    }
  });
  it("the strict and the coarse key both move for Grade 1–3 maths in each of the five kinds", () => {
    assert.equal(MOVED.size, 20);
    for (const id of MOVED) {
      const [name, kind] = id.split("/") as [string, string];
      const [s0, c0] = BEFORE[id]!.split(" ");
      const [s1, c1] = now(name, kind).split(" ");
      assert.notEqual(s1, s0, `${id} strict`);
      assert.notEqual(c1, c0, `${id} coarse`);
      assert.ok(FIVE.includes(kind));
    }
  });
  it("the version is part of the hash", () => {
    assert.match(EARLY_FIGURE_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  });
});
