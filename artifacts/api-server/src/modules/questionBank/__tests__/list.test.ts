import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseListQuery } from "../listQuery.ts";

describe("parseListQuery", () => {
  it("needs a lessonId", () => {
    assert.equal(parseListQuery({}).ok, false);
    assert.equal(parseListQuery({ lessonId: "" }).ok, false);
    assert.equal(parseListQuery({ lessonId: ["a", "b"] }).ok, false);
  });
  it("defaults to all scopes, 50 rows", () => {
    const r = parseListQuery({ lessonId: "kbl-1" });
    assert.ok(r.ok && r.value.scope === "all" && r.value.limit === 50 && r.value.offset === 0);
  });
  it("rejects an unknown scope, type or difficulty rather than ignoring it", () => {
    for (const q of [{ scope: "school" }, { type: "essay" }, { difficulty: "extreme" }, { type: "toString" }, { scope: ["mine"] }])
      assert.equal(parseListQuery({ lessonId: "kbl-1", ...q }).ok, false, JSON.stringify(q));
  });
  it("accepts every real filter", () => {
    const r = parseListQuery({ lessonId: "kbl-1", scope: "mine", type: "multiple_choice", difficulty: "advanced" });
    assert.ok(r.ok && r.value.scope === "mine" && r.value.type === "multiple_choice" && r.value.difficulty === "advanced");
  });
  it("caps limit at 100 and floors offset at 0", () => {
    const r = parseListQuery({ lessonId: "kbl-1", limit: "9999", offset: "-3" });
    assert.ok(r.ok && r.value.limit === 100 && r.value.offset === 0);
  });
  it("rejects a limit or offset that is not a whole number", () => {
    assert.equal(parseListQuery({ lessonId: "kbl-1", limit: "ten" }).ok, false);
    assert.equal(parseListQuery({ lessonId: "kbl-1", offset: "1.5" }).ok, false);
  });
});
