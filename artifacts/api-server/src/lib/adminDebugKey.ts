import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Constant-time compare for the debug key.
 *
 * `!==` returns as soon as two bytes differ, so the time it takes to answer
 * leaks how much of a guess was right. Over the internet that signal is buried
 * in jitter and this was never the weak point here — but the fix is four
 * lines, and "too noisy to exploit today" is a property of the network, not of
 * the code.
 *
 * Both sides are hashed to a fixed 32 bytes first, because `timingSafeEqual`
 * throws on a length mismatch — and a comparison that throws on the wrong
 * length is a length oracle, which is the thing being closed.
 */
export function matchesAdminKey(supplied: unknown, expected: string): boolean {
  if (typeof supplied !== "string") return false;
  const a = crypto.createHash("sha256").update(supplied).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Gate for the operator-only `/healthz/*` routes (errors, pool, ai-budget):
 * the `X-Admin-Key` header must equal `ADMIN_DEBUG_KEY`.
 *
 * Answers 404 — not 401/403 — for a missing key and a wrong one alike, so the
 * route's existence is not itself a signal to anyone probing without the key.
 * While `ADMIN_DEBUG_KEY` is unset (or empty) the route is unreachable, full
 * stop: an empty header can never equal an empty key.
 *
 * Mount it on the route itself, never as a bare `router.use`, which would
 * gate every request that reaches the router (see CLAUDE.md, mount order).
 */
export function requireAdminDebugKey(req: Request, res: Response, next: NextFunction): void {
  const adminKey = process.env.ADMIN_DEBUG_KEY;
  if (!adminKey || !matchesAdminKey(req.headers["x-admin-key"], adminKey)) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  next();
}
