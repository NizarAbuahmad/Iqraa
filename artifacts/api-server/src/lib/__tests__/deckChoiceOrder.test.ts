import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shuffleDeckChoices } from "../deckChoiceOrder.ts";

/** A model's habit, as the prompts' own JSON example teaches it: the right answer first. */
const q = (i: number, over: Record<string, unknown> = {}) => ({
  slideNumber: i + 2, type: "question", title: `سؤال ${i + 1}`, content: `ما ناتج ${i} + ${i}؟`,
  options: [String(2 * i), String(2 * i + 1), String(2 * i + 2), String(2 * i - 1)], correctIndex: 0, durationSeconds: 45,
  teacher: { expectedAnswer: String(2 * i), commonMisconceptions: "يجمعون خطأً" }, ...over,
});
const deck = (slides: unknown[]) => ({ activityName: "تحقق سريع", slides });
type Slide = ReturnType<typeof q>;
const slidesOf = (d: unknown) => (d as { slides: Slide[] }).slides;

describe("shuffleDeckChoices: a deck whose right answer is always first", () => {
  const input = deck(Array.from({ length: 400 }, (_, i) => q(i)));
  const out = slidesOf(shuffleDeckChoices(input));

  it("spreads the right answer over all four places", () => {
    const tally = [0, 0, 0, 0];
    for (const s of out) tally[s.correctIndex]!++;
    for (const n of tally) assert.ok(n >= 400 * 0.15 && n <= 400 * 0.35, `uneven: ${tally.join(" ")}`);
  });

  it("keeps every key on its own text: the option at correctIndex is still the one that was right", () => {
    out.forEach((s, i) => assert.equal(s.options[s.correctIndex], String(2 * i)));
  });

  it("only reorders: the same four options, nothing else on the slide touched", () => {
    out.forEach((s, i) => {
      assert.deepEqual([...s.options].sort(), [...q(i).options].sort());
      assert.deepEqual({ ...s, options: 0, correctIndex: 0 }, { ...q(i), options: 0, correctIndex: 0 });
    });
  });

  it("is the same order every time for the same question, so a pooled deck reads the same to every teacher", () => {
    assert.deepEqual(shuffleDeckChoices(input), shuffleDeckChoices(input));
  });

  it("does not change the object it was given", () => {
    const copy = JSON.parse(JSON.stringify(input));
    shuffleDeckChoices(input);
    assert.deepEqual(input, copy);
  });
});

describe("shuffleDeckChoices: what it must leave alone", () => {
  const same = (slide: unknown) => assert.deepEqual(slidesOf(shuffleDeckChoices(deck([slide])))[0], slide);

  it("options that point at other options", () => {
    same(q(1, { options: ["2", "3", "4", "جميع ما سبق"], correctIndex: 3 }));
    same(q(1, { options: ["2", "3", "أ و ب", "4"], correctIndex: 2 }));
    same(q(1, { options: ["2", "3", "4", "All of the above"], correctIndex: 3 }));
  });

  it("a slide whose teacher notes or stem name an option by its place", () => {
    same(q(1, { teacher: { expectedAnswer: "2", commonMisconceptions: "الخيار (ب) هو خطأ جمع شائع" } }));
    same(q(1, { teacher: { expectedAnswer: "2", commonMisconceptions: "Option C is the common slip" } }));
    same(q(1, { content: "ما ناتج 1 + 1؟ اختر الخيار الأول إن كان صحيحًا" }));
  });

  it("a slide with no usable choice: other types, missing or out-of-range key, one option, non-text options", () => {
    same({ slideNumber: 1, type: "intro", title: "مرحبًا", content: "x" });
    same(q(1, { correctIndex: undefined }));
    same(q(1, { correctIndex: 9 }));
    same(q(1, { correctIndex: -1 }));
    same(q(1, { correctIndex: 1.5 }));
    same(q(1, { options: ["2"], correctIndex: 0 }));
    same(q(1, { options: ["2", 3, "4", "5"], correctIndex: 0 }));
  });

  it("anything that is not a deck", () => {
    for (const v of [null, undefined, "x", 5, [], { slides: "no" }, { activityName: "x" }]) assert.deepEqual(shuffleDeckChoices(v), v);
  });
});

describe("both deck routes apply it, on the way out", () => {
  const src = readFileSync(new URL("../../routes/generate.ts", import.meta.url), "utf8");
  it("generate.ts imports it and calls it for /classroom-activity and /prompt-slides", () => {
    assert.match(src, /import \{ shuffleDeckChoices \} from "\.\.\/lib\/deckChoiceOrder\.ts"/);
    assert.equal((src.match(/shuffleDeckChoices\(/g) ?? []).length, 2);
  });
});
