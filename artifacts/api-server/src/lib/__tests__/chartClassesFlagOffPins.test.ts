/**
 * Flag-off byte identity for the two lessons slice 4c adds a chart to that `chartFlagOffPins.test.ts` has no pins for: G6 «الجداول
 * والمخططات التكرارية ذات الفئات» (the class-interval histogram) and G10 «المنحنى التكراري التراكمي» (the cumulative frequency
 * curve). G9 «المدرجات التكرارية» is pinned there already. The prompts and pool keys, with the figures flag OFF, are hashed as they
 * were at commit `424f742c` (the slice-4c plan commit, before any slice-4c code in the API) and compared with today's, for the
 * worksheet and the quiz prompts in Arabic and English and the strict and coarse pool keys of the worksheet, homework and quiz.
 *
 * The constants were computed in `git worktree add <dir> 424f742c` running this very file with `CAPTURE_PINS=1` (it prints the
 * table instead of asserting). A prompt or a key that changes on purpose changes the table: re-capture it from the commit that is
 * the new baseline, never from the working tree under test.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generationKeys } from "../generationKey.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";

const DATA = fileURLToPath(new URL("../../../../../lib/curriculum/src/data/", import.meta.url));
const TASHKEEL = /[ً-ٰٟـ]/g;
const GRADE_NAME = ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
/** The curriculum's own English title of a lesson known by its plain Arabic spelling. */
const english = (g: number, plain: string): string => {
  for (const sem of [1, 2]) {
    const d = JSON.parse(readFileSync(`${DATA}iqra_curriculum_g${g}_math_sem${sem}.json`, "utf8"));
    for (const u of d.units) for (const l of u.lessons) if (String(l.title_ar ?? "").replace(TASHKEEL, "") === plain) {
      // G10 «المنحنى التكراري التراكمي» has no `title_en`; an English paper still needs a topic.
      return String(l.title_en ?? "") || "Cumulative Frequency Curves";
    }
  }
  throw new Error(`no Grade ${g} lesson «${plain}»`);
};

// [grade, plain Arabic title]: the two lessons that had no pins
const LESSONS: [number, string][] = [[6, "الجداول والمخططات التكرارية ذات الفئات"], [10, "المنحنى التكراري التراكمي"]];

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Every flag-off hash of the table, keyed `<grade> <title> <what>`. The flag is unset: this is the production default. */
function compute(): Record<string, string> {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  delete process.env["QUESTION_FIGURES_LIVE"];
  try {
    const out: Record<string, string> = {};
    for (const [g, plain] of LESSONS) {
      const ar = { subject: "الرياضيات", grade: `الصف ${GRADE_NAME[g]}`, topic: plain, numQuestions: 8, figures: true };
      const en = { subject: "Mathematics", grade: `Grade ${g}`, topic: english(g, plain), numQuestions: 8, figures: true };
      const key = `${g} ${plain}`;
      out[`${key} worksheet ar`] = sha(worksheetPromptAr(ar));
      out[`${key} quiz ar`] = sha(quizPromptAr(ar));
      out[`${key} worksheet en`] = sha(worksheetPromptEn(en));
      out[`${key} quiz en`] = sha(quizPromptEn(en));
      for (const kind of ["worksheet", "homework", "quiz"]) {
        out[`${key} ${kind} key ar`] = sha(JSON.stringify(generationKeys(kind, "m", { ...ar, language: "arabic" })));
        out[`${key} ${kind} key en`] = sha(JSON.stringify(generationKeys(kind, "m", { ...en, language: "english" })));
      }
    }
    return out;
  } finally {
    if (before !== undefined) process.env["QUESTION_FIGURES_LIVE"] = before;
  }
}

// CAPTURED from commit 424f742c (see the header).
const PINS: Record<string, string> = {
  "6 الجداول والمخططات التكرارية ذات الفئات worksheet ar": "2949d230e5776f1a1a92a2bc4ebd76d4d7bbd9ffc3e59773490de8c51cacd80d",
  "6 الجداول والمخططات التكرارية ذات الفئات quiz ar": "053e721b7e4d455092f15814f22ec85528201d2111e69ec1fb6d7e5988123ceb",
  "6 الجداول والمخططات التكرارية ذات الفئات worksheet en": "bd6e821d8a47d5764b71e5a9e4e75eceb7d242f646a0c543577d9bc489bd6a10",
  "6 الجداول والمخططات التكرارية ذات الفئات quiz en": "47117d12afd687510a792d530ad122e1a78d9d0b9774ce07ddff48eb1a4d5cde",
  "6 الجداول والمخططات التكرارية ذات الفئات worksheet key ar": "16550cd84c3a318172390293dd042e57304c00ae23028d833d3d192f7af5594b",
  "6 الجداول والمخططات التكرارية ذات الفئات worksheet key en": "af509c278b6198069560b872dca62c93c4098c57626420e2916c4fc4e4dd27db",
  "6 الجداول والمخططات التكرارية ذات الفئات homework key ar": "be604c45e14aa7f390391dfec7e98da11b0e45a3c6dfe548a7a1bd4a06abb9bc",
  "6 الجداول والمخططات التكرارية ذات الفئات homework key en": "6d14d62d9d55434a726395a5ec5030a4c3358b3d290ad6f2b5319bb21c1ed2eb",
  "6 الجداول والمخططات التكرارية ذات الفئات quiz key ar": "a7fa429aaadae8ecdd821ba9f5a0f667d8a7e5d4e9620ed7428dc0427ef16857",
  "6 الجداول والمخططات التكرارية ذات الفئات quiz key en": "81730656b91eff3b425e15c02bfd20b6000cf4e20bff660b3c6a063cb01d3443",
  "10 المنحنى التكراري التراكمي worksheet ar": "6df5208c7f5c8fe91bb464c68793ebb5475831f825646dfb8b8690924cb11098",
  "10 المنحنى التكراري التراكمي quiz ar": "654b7aebd2ff032458169d125df15a1592d5915a04c48555e240249a024f7303",
  "10 المنحنى التكراري التراكمي worksheet en": "a45f30545fe186d3738fb61358ff8b16ef112df36856f9640f33960eb4495c24",
  "10 المنحنى التكراري التراكمي quiz en": "29158d8ce2613705c3acdbc706e60eb7c57665b97fa70b00558c0a4851ac318b",
  "10 المنحنى التكراري التراكمي worksheet key ar": "cf4f17ca753d9da92a6c344c5447e5725313585049ae1442d07aced29bd0e082",
  "10 المنحنى التكراري التراكمي worksheet key en": "502f4f8b0ed550e12c3acbba5ebd254a0660c66fe334048cafba84beee0176af",
  "10 المنحنى التكراري التراكمي homework key ar": "f4bf3ef6ae47914d7b2a11c73b4c78f8b1eddc47c11bdf59558b33fb234f04de",
  "10 المنحنى التكراري التراكمي homework key en": "3c6c742589632abd91de17c23c563caa45dd769e101f934baf5ce7a1b213d6c1",
  "10 المنحنى التكراري التراكمي quiz key ar": "d9d82ad140e09cce39d6363b9b70db47e9630ad51662acb232c0e35002f38aa7",
  "10 المنحنى التكراري التراكمي quiz key en": "f97953a3e2ceb82036f275ab017d02566aa1612af848aa58b12bf7596e5d919b",
};

describe("flag OFF: the prompts and pool keys of the class-interval and cumulative-frequency lessons are byte for byte what they were at 424f742c", () => {
  it("every hash of the table", () => {
    const now = compute();
    if (process.env["CAPTURE_PINS"] === "1") {
      console.log(`@@PINS@@${JSON.stringify(now)}@@END@@`);
      return;
    }
    assert.deepEqual(Object.keys(now), Object.keys(PINS), "the table covers the same lessons");
    for (const k of Object.keys(PINS)) assert.equal(now[k], PINS[k], `${k}: a flag-off prompt or pool key changed`);
    assert.equal(Object.keys(PINS).length, LESSONS.length * 10);
  });
});
