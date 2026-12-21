/**
 * What this guards: the unavailable result's `cause` (an Error from the model
 * call, which can carry provider text or a key fragment) is logged by the route
 * and never sent to the client; and a budget or live-mode cause maps to its
 * status code with its own message only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { tallyClass } from "../distractors.ts";
import { diagnoseObjective } from "../diagnose.ts";
import { diagnoseReply } from "../diagnoseReply.ts";
import { AiBudgetExceededError, AiLiveModeOffError } from "../../../lib/aiBudget.ts";

const SECRET = "sk-LEAK-provider-said-key-ends-1234";

const question = {
  id: "q1",
  objectiveId: "o1",
  type: "multiple_choice",
  body: { stem: "stem", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }] },
  expectedAnswer: { optionIds: ["a"] },
};
const answers = Object.entries({ a: 2, b: 6 }).flatMap(([o, n]) =>
  Array.from({ length: n }, () => ({ questionId: "q1", response: { optionIds: [o] } })),
);
const args = {
  evaluationId: "e1",
  objectiveId: "o1",
  lang: "ar" as const,
  objectiveTitle: "t",
  gradeId: "grade-10",
  subjectId: "mathematics",
  tally: tallyClass([question], answers, 8),
};
const deps = (complete: () => Promise<{ text: string | null; model: string }>) => ({
  enabled: () => true,
  liveOn: () => true,
  capOpen: async () => true,
  complete,
});

describe("diagnoseReply", () => {
  it("a model call that throws: the cause is logged, never in the body", async () => {
    const result = await diagnoseObjective(
      args,
      deps(async () => {
        throw new Error(SECRET);
      }),
    );
    assert.equal(result.status === "unavailable" && result.reason, "failed");
    const reply = diagnoseReply(result);
    assert.equal(reply.httpStatus, 200);
    assert.ok(reply.logCause instanceof Error, "the route must get the cause to log it");
    const json = JSON.stringify(reply.body);
    assert.ok(!json.includes(SECRET), "the error message reached the client body");
    assert.ok(!json.includes("cause"), "a cause field reached the client body");
    assert.deepEqual(Object.keys(reply.body).sort(), ["questions", "reason", "status"]);
  });

  it("a reply that is not JSON: no raw model text in the body", async () => {
    const result = await diagnoseObjective(args, deps(async () => ({ text: `RAW-MODEL-TEXT ${SECRET}`, model: "m" })));
    const reply = diagnoseReply(result);
    assert.equal(reply.body["reason"], "bad_reply");
    assert.ok(!JSON.stringify(reply.body).includes("RAW-MODEL-TEXT"));
  });

  it("a budget cause is a 429 with its own message; live mode off is a 503", async () => {
    const budget = diagnoseReply({
      status: "unavailable",
      reason: "failed",
      questions: [],
      cause: new AiBudgetExceededError(1, 1),
    });
    assert.equal(budget.httpStatus, 429);
    assert.equal(budget.body["code"], "budget_exceeded");
    const off = diagnoseReply({ status: "unavailable", reason: "failed", questions: [], cause: new AiLiveModeOffError() });
    assert.equal(off.httpStatus, 503);
    assert.equal(off.body["code"], "live_mode_off");
  });
});
