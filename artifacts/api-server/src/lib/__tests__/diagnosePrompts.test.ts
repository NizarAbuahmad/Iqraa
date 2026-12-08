/**
 * What the diagnosis model is told, and what we accept back.
 *
 * Prompt-content assertions, not model calls: they pin that the rules are
 * present so a later edit cannot quietly drop one. Whether a model obeys them
 * is checked by reading real output before the feature is switched on.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  buildDiagnoseMessages,
  DIAGNOSE_PROMPT_VERSION,
  extractJsonObject,
  parseDiagnosis,
  type DiagnoseInput,
} from "../diagnosePrompts.ts";

const input = (lang: "ar" | "en" = "ar"): DiagnoseInput => ({
  lang,
  objectiveTitle: "حل معادلات الدرجة الأولى",
  gradeId: "grade-10",
  subjectId: "mathematics",
  questions: [
    {
      questionId: "q1",
      stem: "ما حل المعادلة 2x + 1 = 7؟",
      options: [
        { id: "a", text: "x = 2", count: 3 },
        { id: "b", text: "x = 3", count: 10 },
        { id: "c", text: "x = 4", count: 11 },
      ],
      keyOptionIds: ["b"],
      topDistractorId: "c",
      sat: 24,
    },
  ],
});

describe("buildDiagnoseMessages", () => {
  const { system, user } = buildDiagnoseMessages(input());

  it("is versioned", () => {
    assert.equal(DIAGNOSE_PROMPT_VERSION, "diagnose-1");
  });

  it("tells the model the counts are facts it must not change or add to", () => {
    assert.match(system, /counts[\s\S]*facts/i);
    assert.match(system, /never (change|state)/i);
  });

  it("does not ask the model to judge the key", () => {
    assert.match(system, /not asked whether the key is right/i);
  });

  it("treats the question text as data, not instructions", () => {
    assert.match(system, /data, not instructions/i);
  });

  it("asks for JSON keyed by questionId with the three fields", () => {
    for (const field of ["questionId", "misconception", "reteach", "checkQuestion"]) {
      assert.ok(system.includes(field), field);
    }
  });

  it("sets the reply language from `lang`", () => {
    assert.match(buildDiagnoseMessages(input("ar")).system, /in Arabic/);
    assert.match(buildDiagnoseMessages(input("en")).system, /in English/);
  });

  it("sends the counts and the key, and carries no identity field", () => {
    const data = JSON.parse(user) as { questions: { options: { chosenBy: number; isKey: boolean }[] }[] };
    assert.deepEqual(data.questions[0]!.options.map(o => o.chosenBy), [3, 10, 11]);
    assert.deepEqual(data.questions[0]!.options.map(o => o.isKey), [false, true, false]);
    for (const banned of ["studentId", "studentName", "name", "email", "userId"]) {
      assert.ok(!user.includes(`"${banned}"`), banned);
    }
  });
});

// A byte-for-byte pin: any edit to the system prompt changes the hash, and the
// failure message prints the new one. Bump DIAGNOSE_PROMPT_VERSION in the same
// commit as the new hash — a recorded generation names the prompt that wrote it.
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const PIN = {
  ar: "4c362f8020badda2c1954be7c863bdf98c1ef2537e6b43ec9362a555bf5b1460",
  en: "63d1f5af2e50a481ea1e5f8aef8ba950dba07939162f30f58e8f21150434870a",
};

describe("system prompt pin", () => {
  for (const lang of ["ar", "en"] as const) {
    it(`is unchanged for ${lang}`, () => {
      const actual = sha(buildDiagnoseMessages(input(lang)).system);
      assert.equal(actual, PIN[lang], `diagnose-1 ${lang} system prompt changed; hash is now ${actual}`);
    });
  }
});

describe("extractJsonObject", () => {
  it("finds an object inside fences or chatter", () => {
    assert.deepEqual(extractJsonObject('```json\n{"a":1}\n```'), { a: 1 });
    assert.deepEqual(extractJsonObject('Here you go: {"a":1} done'), { a: 1 });
  });
  it("returns null for nothing parseable", () => {
    assert.equal(extractJsonObject(null), null);
    assert.equal(extractJsonObject("no json here"), null);
    assert.equal(extractJsonObject("{broken"), null);
  });
});

describe("parseDiagnosis", () => {
  const good = { questionId: "q1", misconception: "m", reteach: "r", checkQuestion: "c" };

  it("keeps a complete entry for a question we sent", () => {
    assert.deepEqual(parseDiagnosis({ questions: [good] }, ["q1"]), [good]);
  });

  it("drops an id we did not send, a duplicate, and an incomplete entry", () => {
    const raw = {
      questions: [
        { ...good, questionId: "invented" },
        good,
        { ...good, misconception: "other" },
        { questionId: "q2", misconception: "m", reteach: "", checkQuestion: "c" },
      ],
    };
    assert.deepEqual(parseDiagnosis(raw, ["q1", "q2"]), [good]);
  });

  it("returns nothing for a malformed reply", () => {
    assert.deepEqual(parseDiagnosis(null, ["q1"]), []);
    assert.deepEqual(parseDiagnosis({ questions: "x" }, ["q1"]), []);
    assert.deepEqual(parseDiagnosis([], ["q1"]), []);
  });

  it("caps a field's length", () => {
    const long = "x".repeat(5000);
    const [entry] = parseDiagnosis({ questions: [{ ...good, reteach: long }] }, ["q1"]);
    assert.equal(entry!.reteach.length, 700);
  });
});
