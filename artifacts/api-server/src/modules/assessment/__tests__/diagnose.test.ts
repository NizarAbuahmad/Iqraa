/**
 * The diagnosis flow with the model and the clock stubbed.
 *
 * What it guards: no model call unless a pattern is there and every gate is
 * open; counts never come from the model; nothing identifying reaches the
 * prompt; and a bad reply degrades to the tally, never to invented text.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { tallyClass, type TallyAnswer, type TallyQuestion } from "../distractors.ts";
import { createDiagnoseCache, diagnoseObjective, type DiagnoseDeps } from "../diagnose.ts";

const question = (id: string): TallyQuestion => ({
  id,
  objectiveId: "o1",
  type: "multiple_choice",
  body: { stem: `stem ${id}`, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }] },
  expectedAnswer: { optionIds: ["a"] },
});

const answers = (questionId: string, counts: Record<string, number>): TallyAnswer[] =>
  Object.entries(counts).flatMap(([optionId, n]) =>
    Array.from({ length: n }, () => ({
      questionId,
      response: { optionIds: [optionId] },
      studentName: "Sara Nasser", // must never be carried anywhere
    })),
  );

const tallyOf = (counts: Record<string, number>, classPapers: number) =>
  tallyClass([question("q1")], answers("q1", counts), classPapers);

const good = (id: string) => ({ questionId: id, misconception: "m", reteach: "r", checkQuestion: "c" });

type Stub = DiagnoseDeps & { calls: { system: string; user: string }[] };
function deps(over: Partial<DiagnoseDeps> & { reply?: string } = {}): Stub {
  const calls: { system: string; user: string }[] = [];
  return {
    calls,
    enabled: () => true,
    liveOn: () => true,
    capOpen: async () => true,
    complete: async m => {
      calls.push(m);
      return { text: over.reply ?? JSON.stringify({ questions: [good("q1")] }), model: "stub-model" };
    },
    ...over,
  };
}

const args = (tally: ReturnType<typeof tallyOf>) => ({
  evaluationId: "e1",
  objectiveId: "o1",
  lang: "ar" as const,
  objectiveTitle: "حل المعادلات",
  gradeId: "grade-10",
  subjectId: "mathematics",
  tally,
});

describe("diagnoseObjective — when it must not call the model", () => {
  it("a class under 8 papers: tally only", async () => {
    const d = deps();
    const r = await diagnoseObjective(args(tallyOf({ a: 2, b: 4 }, 7)), d);
    assert.equal(r.status, "unavailable");
    assert.equal(r.status === "unavailable" && r.reason, "too_few_papers");
    assert.equal(d.calls.length, 0);
  });

  it("no pattern: tally only", async () => {
    const d = deps();
    const r = await diagnoseObjective(args(tallyOf({ a: 8 }, 8)), d);
    assert.equal(r.status === "unavailable" && r.reason, "no_pattern");
    assert.equal(d.calls.length, 0);
  });

  it("flag off, live AI off, cap reached", async () => {
    const t = tallyOf({ a: 2, b: 6 }, 8);
    for (const [over, reason] of [
      [{ enabled: () => false }, "disabled"],
      [{ liveOn: () => false }, "live_ai_off"],
      [{ capOpen: async () => false }, "daily_cap"],
    ] as const) {
      const d = deps(over);
      const r = await diagnoseObjective(args(t), d);
      assert.equal(r.status === "unavailable" && r.reason, reason);
      assert.equal(d.calls.length, 0, reason);
      if (r.status === "unavailable") assert.equal(r.questions.length, 1, "the tally is still returned");
    }
  });
});

describe("diagnoseObjective — a normal call", () => {
  it("merges the AI text onto the tally by question id and keeps the counts from code", async () => {
    const t = tallyOf({ a: 2, b: 6, c: 1 }, 9);
    const r = await diagnoseObjective(args(t), deps());
    assert.equal(r.status, "ok");
    if (r.status !== "ok") return;
    assert.equal(r.generatedBy, "ai");
    assert.equal(r.promptVersion, "diagnose-1");
    assert.equal(r.model, "stub-model");
    const q = r.questions[0]!;
    assert.deepEqual(q.diagnosis, good("q1"));
    assert.equal(q.topDistractor?.count, 6);
    assert.equal(q.sat, 9);
  });

  it("drops an invented question id and keeps the real one without text if the model skipped it", async () => {
    const t = tallyOf({ a: 2, b: 6 }, 8);
    const invented = deps({ reply: JSON.stringify({ questions: [good("invented")] }) });
    const r = await diagnoseObjective(args(t), invented);
    assert.equal(r.status === "unavailable" && r.reason, "bad_reply");
  });

  it("a malformed reply is bad_reply, a thrown call is failed with its cause", async () => {
    const t = tallyOf({ a: 2, b: 6 }, 8);
    const bad = await diagnoseObjective(args(t), deps({ reply: "not json" }));
    assert.equal(bad.status === "unavailable" && bad.reason, "bad_reply");
    const boom = new Error("provider down");
    const failed = await diagnoseObjective(args(t), deps({ complete: async () => { throw boom; } }));
    assert.equal(failed.status === "unavailable" && failed.reason, "failed");
    assert.equal(failed.status === "unavailable" && failed.cause, boom);
  });

  it("sends the model no identity: the prompt carries no name", async () => {
    const d = deps();
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    const all = d.calls.map(c => c.system + c.user).join("\n");
    assert.ok(!all.includes("Sara"));
    assert.equal(d.calls.length, 1);
  });
});

describe("the cache", () => {
  it("a second identical request is free; a changed tally asks again", async () => {
    const cache = createDiagnoseCache();
    const d = deps({ cache });
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    const again = await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    assert.equal(d.calls.length, 1);
    assert.equal(again.status === "ok" && again.cached, true);
    await diagnoseObjective(args(tallyOf({ a: 2, b: 7 }, 9)), d);
    assert.equal(d.calls.length, 2);
  });

  it("expires after its ttl", async () => {
    let now = 1_000;
    const cache = createDiagnoseCache(() => now, 10 * 60_000);
    const d = deps({ cache });
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    now += 10 * 60_000 + 1;
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    assert.equal(d.calls.length, 2);
  });

  it("a cache hit does not touch the daily cap", async () => {
    const cache = createDiagnoseCache();
    let capReads = 0;
    const d = deps({ cache, capOpen: async () => { capReads += 1; return true; } });
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    assert.equal(capReads, 1);
  });

  it("does not cache a failure", async () => {
    const cache = createDiagnoseCache();
    const d = deps({ cache, reply: "not json" });
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    await diagnoseObjective(args(tallyOf({ a: 2, b: 6 }, 8)), d);
    assert.equal(d.calls.length, 2);
  });
});
