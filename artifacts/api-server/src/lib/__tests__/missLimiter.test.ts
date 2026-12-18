/**
 * A limiter that counts only the attempts that failed.
 *
 * It exists for the code-redeeming routes, where a classroom of thirty children
 * redeeming correct codes through one school address must never trip it, while
 * someone walking random codes (almost every guess a miss) is stopped far
 * sooner than a limiter counting every request could stop them. The two things
 * that make it real: correct requests are never counted, and a caller over the
 * ceiling is refused BEFORE the code is looked at, so a lucky guess is turned
 * away too. Faked store, no database.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createMissLimiter } from "../rateLimit.ts";
import type { PeekableRateLimitStore } from "../rateLimitStore.ts";

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(name: string, value: string) {
      this.headers[name] = value;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return res;
}

function fakeStore(now: () => number = Date.now): PeekableRateLimitStore {
  const rows = new Map<string, { count: number; resetAt: number }>();
  return {
    async hit(key, windowMs) {
      const t = now();
      const cur = rows.get(key);
      if (!cur || cur.resetAt <= t) {
        const fresh = { count: 1, resetAt: t + windowMs };
        rows.set(key, fresh);
        return { count: 1, resetAt: new Date(fresh.resetAt) };
      }
      cur.count += 1;
      return { count: cur.count, resetAt: new Date(cur.resetAt) };
    },
    async peek(key) {
      const cur = rows.get(key);
      if (!cur || cur.resetAt <= now()) return null;
      return { count: cur.count, resetAt: new Date(cur.resetAt) };
    },
  };
}

async function pass(limiter: ReturnType<typeof createMissLimiter>, ip: string) {
  let nexted = false;
  const res = mockRes();
  await limiter.guard({ ip } as any, res as any, () => {
    nexted = true;
  });
  return { nexted, res };
}

describe("createMissLimiter", () => {
  it("never counts a request that was not recorded as a miss", async () => {
    const l = createMissLimiter({ windowMs: 60_000, max: 3, name: "t", store: fakeStore() });
    for (let i = 0; i < 50; i++) assert.equal((await pass(l, "1.1.1.1")).nexted, true);
  });

  it("lets exactly `max` misses be made, then refuses with 429 and Retry-After", async () => {
    const l = createMissLimiter({ windowMs: 60_000, max: 3, name: "t", store: fakeStore() });
    for (let i = 0; i < 3; i++) {
      assert.equal((await pass(l, "1.1.1.1")).nexted, true, `attempt ${i + 1} is still allowed`);
      await l.recordMiss({ ip: "1.1.1.1" } as any);
    }
    const blocked = await pass(l, "1.1.1.1");
    assert.equal(blocked.nexted, false);
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(blocked.res.body.code, "rate_limited");
    assert.ok(blocked.res.headers["Retry-After"]);
  });

  it("keeps the miss count per caller", async () => {
    const l = createMissLimiter({ windowMs: 60_000, max: 1, name: "t", store: fakeStore() });
    await l.recordMiss({ ip: "1.1.1.1" } as any);
    assert.equal((await pass(l, "1.1.1.1")).nexted, false);
    assert.equal((await pass(l, "2.2.2.2")).nexted, true);
  });

  it("allows the caller again once the window has passed", async () => {
    let t = 1_000_000;
    const l = createMissLimiter({ windowMs: 60_000, max: 1, name: "t", store: fakeStore(() => t) });
    await l.recordMiss({ ip: "1.1.1.1" } as any);
    assert.equal((await pass(l, "1.1.1.1")).nexted, false);
    t += 61_000;
    assert.equal((await pass(l, "1.1.1.1")).nexted, true);
  });

  it("fails open, and says nothing to the caller, when the store errors", async () => {
    const broken: PeekableRateLimitStore = {
      hit: async () => {
        throw new Error("db down");
      },
      peek: async () => {
        throw new Error("db down");
      },
    };
    const l = createMissLimiter({ windowMs: 60_000, max: 1, name: "t", store: broken });
    assert.equal((await pass(l, "1.1.1.1")).nexted, true);
    await assert.doesNotReject(l.recordMiss({ ip: "1.1.1.1" } as any));
  });

  it("keeps its bucket apart from a request-counting limiter of the same name", async () => {
    // Same store, same name, same caller: the miss bucket is namespaced, so a
    // limiter counting every request cannot spend this one's allowance.
    const { createRateLimiter } = await import("../rateLimit.ts");
    const store = fakeStore();
    const every = createRateLimiter({ windowMs: 60_000, max: 100, name: "dup", store });
    const miss = createMissLimiter({ windowMs: 60_000, max: 1, name: "dup", store });
    await every({ ip: "1.1.1.1" } as any, mockRes() as any, () => {});
    assert.equal((await pass(miss, "1.1.1.1")).nexted, true);
  });
});
