import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_AVAILABILITY_IDS, parseLessonIds } from "../lessonExplanation.ts";

describe("parseLessonIds", () => {
  it("splits, trims and de-duplicates a comma list", () => {
    assert.deepEqual(parseLessonIds("kbl-a, kbl-b ,kbl-a"), ["kbl-a", "kbl-b"]);
  });

  it("refuses an absent, empty or non-string value", () => {
    for (const bad of [undefined, null, "", " , ,", 42, ["kbl-a"]]) {
      assert.equal(parseLessonIds(bad), null, String(bad));
    }
  });

  it("refuses one id that is not a lesson ref, whole", () => {
    assert.equal(parseLessonIds("kbl-a,bad id"), null);
    assert.equal(parseLessonIds("kbl-a,../x"), null);
  });

  it("accepts exactly the cap and refuses one more", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `kbl-${i}`).join(",");
    assert.equal(parseLessonIds(ids(MAX_AVAILABILITY_IDS))?.length, MAX_AVAILABILITY_IDS);
    assert.equal(parseLessonIds(ids(MAX_AVAILABILITY_IDS + 1)), null);
  });
});
