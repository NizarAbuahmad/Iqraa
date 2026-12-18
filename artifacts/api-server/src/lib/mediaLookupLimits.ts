/**
 * Per-user ceilings on the deck builder's photo and video lookups
 * (`GET /media/unsplash-photo`, `GET /media/youtube-video`).
 *
 * Both routes spend a quota the whole app shares — one Unsplash access key and
 * one YouTube API key — and `/media` is guarded by `authMiddleware` alone, so
 * any signed-in account of any role may call them. Until these limits existed
 * nothing bounded one account:
 *   - YouTube: a search costs 100 units whatever it returns, against a default
 *     10,000 a day. That is 100 searches for the entire app, and a loop on one
 *     student account could spend them all, after which every teacher's deck
 *     silently loses its video slide (the route turns a refusal into an empty
 *     result, by design).
 *   - Unsplash: an hourly allowance (50 on a demo key). A loop of «another
 *     photo» presses spends it the same way.
 *
 * Sized to real use, with headroom, not to the quota:
 *   - a deck is about a dozen photo lookups (title, divider, each unit and
 *     concept) and one video search; the editor adds one lookup per press.
 *     150 photos an hour is well over ten decks an hour;
 *   - 15 video searches an hour, 30 a day: a teacher builds a handful of decks
 *     a day, and the channel-match path (no quota spent) counts here too, which
 *     only makes the figure conservative.
 * Keyed by user, not address: a school is one NAT address (see rateLimit.ts).
 *
 * This bounds ONE account, it does not make the quota safe: three accounts can
 * still spend what a lone one cannot, and YouTube's 100 searches a day is a
 * small number for a busy day of honest use. The remedy for that is a higher
 * quota on the Google project, not a tighter limit here.
 */
import type { Request } from "express";
import { clientIpKey } from "./clientIpKey.ts";
import type { LimitSpec } from "./codeLookupLimits.ts";
import { createRateLimiter } from "./rateLimit.ts";
import type { RateLimitStore } from "./rateLimitStore.ts";

const HOUR = 60 * 60 * 1000;

export const UNSPLASH_HOURLY: LimitSpec = { windowMs: HOUR, max: 150, name: "media-unsplash-hour" };
export const YOUTUBE_HOURLY: LimitSpec = { windowMs: HOUR, max: 15, name: "media-youtube-hour" };
export const YOUTUBE_DAILY: LimitSpec = { windowMs: 24 * HOUR, max: 30, name: "media-youtube-day" };

/** The signed-in user's id; the address only if authMiddleware let an anonymous request through. */
export function mediaUserKey(req: Request): string {
  return (req as { user?: { id?: string } }).user?.id ?? clientIpKey(req.ip);
}

export type MediaLimiters = ReturnType<typeof createMediaLimiters>;

/** `store` is injectable for tests; production uses the shared Postgres counter. */
export function createMediaLimiters(store?: RateLimitStore) {
  const make = (spec: LimitSpec) => createRateLimiter({ ...spec, key: mediaUserKey, store });
  return {
    unsplash: make(UNSPLASH_HOURLY),
    youtubeHour: make(YOUTUBE_HOURLY),
    youtubeDay: make(YOUTUBE_DAILY),
  };
}
