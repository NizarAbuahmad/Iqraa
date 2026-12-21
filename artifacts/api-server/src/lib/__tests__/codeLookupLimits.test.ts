import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { JOIN_LOOKUP_HOURLY, LIVE_JOIN_HOURLY, PER_MINUTE, TAKE_HOURLY } from "../codeLookupLimits.ts";

describe("code lookup hourly ceilings", () => {
  for (const spec of [JOIN_LOOKUP_HOURLY, TAKE_HOURLY, LIVE_JOIN_HOURLY]) {
    const perMin = PER_MINUTE[spec.name]!;
    it(`${spec.name} is an hourly window that really tightens ${perMin.name}`, () => {
      assert.equal(spec.windowMs, 60 * 60 * 1000);
      // What the per-minute limit alone allows in an hour.
      assert.ok(spec.max < perMin.max * 60, `${spec.max} should be below ${perMin.max * 60}`);
    });
    it(`${spec.name} still leaves room for a whole school sitting at once`, () => {
      // 400 = 40 children x ten attempts, the floor named in the module comment.
      assert.ok(spec.max >= 400);
    });
  }

  it("the three limiters have distinct names, so their buckets never share a row", () => {
    const names = [JOIN_LOOKUP_HOURLY, TAKE_HOURLY, LIVE_JOIN_HOURLY].map(s => s.name);
    assert.equal(new Set(names).size, 3);
  });
});

describe("redeem guess ceiling", () => {
  it("is an hourly window over misses, far below what the request limiter allows", async () => {
    const { REDEEM_GUESSES_HOURLY, REDEEM_REQUESTS_HOURLY } = await import("../codeLookupLimits.ts");
    assert.equal(REDEEM_GUESSES_HOURLY.windowMs, 60 * 60 * 1000);
    assert.ok(REDEEM_GUESSES_HOURLY.max * 3 <= REDEEM_REQUESTS_HOURLY.max, "at least three times tighter than counting every request");
  });

  it("still leaves room for a room of children, a few of whom mistype", async () => {
    // Only misses count, so thirty correct redemptions cost nothing. This is the
    // headroom for typos across a couple of classes behind one school address.
    const { REDEEM_GUESSES_HOURLY } = await import("../codeLookupLimits.ts");
    assert.ok(REDEEM_GUESSES_HOURLY.max >= 40);
  });

  it("has its own bucket name", async () => {
    const { REDEEM_GUESSES_HOURLY, REDEEM_REQUESTS_HOURLY } = await import("../codeLookupLimits.ts");
    assert.notEqual(REDEEM_GUESSES_HOURLY.name, REDEEM_REQUESTS_HOURLY.name);
  });
});
