/**
 * What this guards: the free answer tally is an add-on to the class insights.
 * When loading or tallying throws, the helper logs the evaluation id and yields
 * an empty, not-big-enough tally; it never throws.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { safeDistractors } from "../distractorSafe.ts";

describe("safeDistractors", () => {
  it("a loader that throws: logged with the evaluation id, fallback returned", async () => {
    const logged: { err: unknown; evaluationId: string }[] = [];
    const r = await safeDistractors(
      "e1",
      async () => {
        throw new Error("boom");
      },
      () => true,
      f => logged.push(f),
    );
    assert.equal(logged.length, 1);
    assert.equal(logged[0]!.evaluationId, "e1");
    assert.equal(r.classBigEnough, false);
    assert.equal(r.aiAvailable, false);
    assert.deepEqual(r.byObjective, {});
  });

  it("malformed rows that make the tally throw are caught too", async () => {
    let logged = 0;
    const r = await safeDistractors(
      "e1",
      async () => ({ questions: null as never, answers: [], classPapers: 9 }),
      () => true,
      () => {
        logged++;
      },
    );
    assert.equal(logged, 1);
    assert.equal(r.classBigEnough, false);
  });

  it("zero finished papers is not an error: tally present, not big enough", async () => {
    let logged = 0;
    const r = await safeDistractors(
      "e1",
      async () => ({ questions: [], answers: [], classPapers: 0 }),
      () => false,
      () => {
        logged++;
      },
    );
    assert.equal(logged, 0);
    assert.equal(r.classBigEnough, false);
    assert.equal(r.aiAvailable, false);
  });
});
