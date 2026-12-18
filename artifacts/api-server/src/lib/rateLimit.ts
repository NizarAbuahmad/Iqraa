/**
 * Rate limiter with one bucket per (limiter, caller) across the whole service.
 *
 * It used to count in a `Map` in the container's memory. That is one bucket per
 * *instance*, and `iqraa-api` runs on Cloud Run with maxScale 20 — so "ten
 * login attempts per fifteen minutes" was really up to ten per container, with
 * an attacker's requests spreading across containers and each one starting
 * from zero. The counter now lives in Postgres (see rateLimitStore.ts), so the
 * numbers passed here mean what they say however many instances are up.
 *
 * Keyed by client IP by default, which depends on Express's `trust proxy`
 * being set correctly behind the load balancer (see app.ts) — without it every
 * request reports the proxy's own address and all callers share one bucket.
 *
 * `key` overrides that. An IP is the only identity an unauthenticated route
 * has, but it is a poor one here: a school shares one NAT address, so an
 * IP-keyed limit on a signed-in route lets one busy classroom throttle
 * everyone else in the building. `/take` works around that with a very
 * generous ceiling (studentAttempt.ts) because it has no user to key on.
 * A route behind authMiddleware does, and should pass it — a tight per-user
 * limit then costs the room nothing.
 */
import type { NextFunction, Request, Response } from "express";
import { clientIpKey } from "./clientIpKey.ts";
import { logger } from "./logger.ts";
import { pgRateLimitStore, type PeekableRateLimitStore, type RateLimitStore } from "./rateLimitStore.ts";

/** Every limiter this process created, by name — read by the admin dashboard so
 *  its "limits" table is the real configuration, not a copy that drifts. */
export const RATE_LIMITS = new Map<string, { windowMs: number; max: number }>();

export function createRateLimiter(opts: {
  windowMs: number;
  max: number;
  name: string;
  key?: (req: Request) => string;
  /** Injectable for tests. Production always uses the shared Postgres counter. */
  store?: RateLimitStore;
}) {
  const store = opts.store ?? pgRateLimitStore;
  RATE_LIMITS.set(opts.name, { windowMs: opts.windowMs, max: opts.max });

  return async function rateLimit(req: Request, res: Response, next: NextFunction): Promise<void> {
    const caller = opts.key?.(req) ?? clientIpKey(req.ip);
    // Namespaced by limiter, or one caller's login attempts and message sends
    // would share a row and throttle each other.
    const bucketKey = `${opts.name}:${caller}`;

    let hit;
    try {
      hit = await store.hit(bucketKey, opts.windowMs);
    } catch (err) {
      /*
       * Fail open, and say so loudly.
       *
       * Every route behind a limiter here needs the database for its actual
       * work — nothing can check a password, mint a claim code or store a
       * message without it. So a counter that cannot be reached means the
       * request was going to fail regardless, and answering 429 would relabel
       * an outage as abuse, sending whoever debugs it somewhere else entirely.
       * The tradeoff is real and worth stating plainly: while the database is
       * unreachable there is no rate limiting at all.
       */
      logger.error({ err, limiter: opts.name }, "rate limit store unavailable — allowing request");
      next();
      return;
    }

    if (hit.count > opts.max) {
      const retryAfterSec = Math.max(1, Math.ceil((hit.resetAt.getTime() - Date.now()) / 1000));
      logger.warn({ key: bucketKey, limiter: opts.name, retryAfterSec }, "rate limit exceeded");
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({ error: "Too many attempts. Please try again later.", code: "rate_limited" });
      return;
    }

    next();
  };
}

/**
 * A limiter that counts only the attempts that FAILED.
 *
 * `createRateLimiter` counts every request, so its ceiling has to be high
 * enough for the honest burst: thirty children redeeming a class code in one
 * lesson are one school address and thirty correct requests. That same ceiling
 * is what someone walking random 6-character codes gets. Correct attempts
 * almost never fail, and a guesser almost always does, so counting only the
 * failures lets the honest case through untouched and the guessing case be
 * bounded far tighter.
 *
 * Two halves, because the check has to come BEFORE the code is looked at and
 * the count AFTER it is known to be wrong:
 *   - `guard` is middleware: it reads the caller's miss count without counting,
 *     and refuses with 429 once it has reached `max`. It refuses whatever the
 *     request would have been, so a lucky guess is turned away along with the
 *     rest.
 *   - `recordMiss(req)` is called by the handler when the attempt turned out to
 *     be a miss.
 *
 * Fails open like every limiter here (see createRateLimiter's note): the routes
 * using it need the database for their real work anyway. The bucket name is
 * namespaced, so it never shares a row with a request-counting limiter.
 */
export function createMissLimiter(opts: {
  windowMs: number;
  max: number;
  name: string;
  key?: (req: Request) => string;
  /** Injectable for tests. Production always uses the shared Postgres counter. */
  store?: PeekableRateLimitStore;
}) {
  const store = opts.store ?? pgRateLimitStore;
  RATE_LIMITS.set(`${opts.name}:misses`, { windowMs: opts.windowMs, max: opts.max });
  const bucketOf = (req: Request) => `${opts.name}:misses:${opts.key?.(req) ?? clientIpKey(req.ip)}`;

  return {
    async guard(req: Request, res: Response, next: NextFunction): Promise<void> {
      const bucketKey = bucketOf(req);
      let current;
      try {
        current = await store.peek(bucketKey);
      } catch (err) {
        logger.error({ err, limiter: opts.name }, "rate limit store unavailable — allowing request");
        next();
        return;
      }
      if (current && current.count >= opts.max) {
        const retryAfterSec = Math.max(1, Math.ceil((current.resetAt.getTime() - Date.now()) / 1000));
        logger.warn({ key: bucketKey, limiter: opts.name, retryAfterSec }, "rate limit exceeded");
        res.setHeader("Retry-After", String(retryAfterSec));
        res.status(429).json({ error: "Too many attempts. Please try again later.", code: "rate_limited" });
        return;
      }
      next();
    },

    /** Count one failed attempt. Never throws: a counter that cannot be written must not fail the request. */
    async recordMiss(req: Request): Promise<void> {
      try {
        await store.hit(bucketOf(req), opts.windowMs);
      } catch (err) {
        logger.error({ err, limiter: opts.name }, "rate limit store unavailable — miss not counted");
      }
    },
  };
}
