/**
 * The media lookups spend a quota every teacher shares (Unsplash's hourly
 * allowance, YouTube's 10,000 units a day at 100 a search), and any signed-in
 * role may call them. These tests mount the real router with an in-memory
 * counter and check the limits are wired to the routes, per user.
 */
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express from "express";
import { createMediaLimiters } from "../../lib/mediaLookupLimits.ts";
import type { RateLimitStore } from "../../lib/rateLimitStore.ts";
import { createMediaRouter } from "../media.ts";

function memoryStore(): RateLimitStore {
  const counts = new Map<string, { count: number; resetAt: number }>();
  return {
    async hit(key, windowMs) {
      const now = Date.now();
      const cur = counts.get(key);
      const next = !cur || cur.resetAt <= now ? { count: 1, resetAt: now + windowMs } : { count: cur.count + 1, resetAt: cur.resetAt };
      counts.set(key, next);
      return { count: next.count, resetAt: new Date(next.resetAt) };
    },
  };
}

describe("media routes are limited per user", () => {
  let server: ReturnType<typeof express.application.listen>;
  let base: string;
  const savedKeys = { u: process.env.UNSPLASH_ACCESS_KEY, y: process.env.YOUTUBE_API_KEY };

  before(async () => {
    // Unset on purpose: both handlers then answer "nothing" without touching
    // the network, so the only thing that can answer 429 is the limiter.
    delete process.env.UNSPLASH_ACCESS_KEY;
    delete process.env.YOUTUBE_API_KEY;
    const app = express();
    app.use((req, _res, next) => {
      (req as { user?: { id: string } }).user = { id: String(req.headers["x-test-user"] ?? "u1") };
      next();
    });
    app.use(createMediaRouter(createMediaLimiters(memoryStore())));
    await new Promise<void>(resolve => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => {
    server.close();
    if (savedKeys.u !== undefined) process.env.UNSPLASH_ACCESS_KEY = savedKeys.u;
    if (savedKeys.y !== undefined) process.env.YOUTUBE_API_KEY = savedKeys.y;
  });

  async function burst(path: string, user: string, n: number): Promise<number[]> {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const r = await fetch(`${base}${path}?query=x`, { headers: { "x-test-user": user } });
      out.push(r.status);
      await r.text();
    }
    return out;
  }

  it("answers 429 on the photo route once a user passes the hourly ceiling", async () => {
    const { UNSPLASH_HOURLY } = await import("../../lib/mediaLookupLimits.ts");
    const statuses = await burst("/media/unsplash-photo", "photo-user", UNSPLASH_HOURLY.max + 1);
    assert.ok(statuses.slice(0, UNSPLASH_HOURLY.max).every(s => s === 200));
    assert.equal(statuses[UNSPLASH_HOURLY.max], 429);
  });

  it("answers 429 on the video route once a user passes the hourly ceiling", async () => {
    const { YOUTUBE_HOURLY } = await import("../../lib/mediaLookupLimits.ts");
    const statuses = await burst("/media/youtube-video", "video-user", YOUTUBE_HOURLY.max + 1);
    assert.ok(statuses.slice(0, YOUTUBE_HOURLY.max).every(s => s === 200));
    assert.equal(statuses[YOUTUBE_HOURLY.max], 429);
  });

  it("does not let one user's burst limit another user", async () => {
    const { YOUTUBE_HOURLY } = await import("../../lib/mediaLookupLimits.ts");
    await burst("/media/youtube-video", "noisy", YOUTUBE_HOURLY.max + 2);
    const [other] = await burst("/media/youtube-video", "quiet", 1);
    assert.equal(other, 200);
  });

  it("keeps the two routes' counters apart", async () => {
    const { YOUTUBE_HOURLY } = await import("../../lib/mediaLookupLimits.ts");
    await burst("/media/youtube-video", "mixed", YOUTUBE_HOURLY.max + 1);
    const [photo] = await burst("/media/unsplash-photo", "mixed", 1);
    assert.equal(photo, 200, "using up videos must not block photos");
  });
});
