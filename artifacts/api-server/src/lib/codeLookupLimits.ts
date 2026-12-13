/**
 * Hourly ceilings for the unauthenticated routes that look a 6-character code up.
 *
 * Each of those routes already has a per-minute limit sized for a classroom
 * behind one NAT address (240/min for /take and /live join, 60/min for the
 * class-code roster preview). Per minute alone, one address could still make
 * 14,400 (or 3,600) guesses an hour, around the clock. The code space is 31^6
 * (~8.9e8), so that is slow, but it is a rate nobody legitimate comes near,
 * and capping it costs a classroom nothing.
 *
 * Each ceiling here is the most a real room needs in an hour, with headroom,
 * and a fraction of what the per-minute limit would otherwise allow:
 *   - a class of 40 on one school network looks its code up once each, plus
 *     typos and a retry: well under 400;
 *   - an exam sitting is a lookup, a start and maybe a claim per student;
 *   - a live game is one join per player.
 * Tripping one answers 429 `rate_limited` for the rest of the hour, so a
 * ceiling is a trade against a school locking itself out — keep them above
 * what a whole building sitting at once would use.
 *
 * It is a speed bump, not a wall: someone with many addresses is not stopped
 * by anything keyed on an address. What it removes is the cheap case, one
 * machine in a loop.
 */
export type LimitSpec = { windowMs: number; max: number; name: string };

const HOUR = 60 * 60 * 1000;

/** `GET /auth/join/:code` — returns a class's roster names, so the tightest. */
export const JOIN_LOOKUP_HOURLY: LimitSpec = { windowMs: HOUR, max: 600, name: "join-lookup-hour" };
/** `/take/*` except the sitting itself (`/take/attempt/*`). */
export const TAKE_HOURLY: LimitSpec = { windowMs: HOUR, max: 3000, name: "take-hour" };
/** `POST /live/:code/join`. */
export const LIVE_JOIN_HOURLY: LimitSpec = { windowMs: HOUR, max: 2000, name: "live-join-hour" };

/**
 * `POST /auth/redeem`, counting only the requests the code did not resolve.
 *
 * `/redeem` is the one route here where a hit is worth something: a per-student
 * code makes an account linked to that child. So it gets a ceiling on *misses*
 * (an unknown, expired or archived code, all answered alike), checked before the
 * code is looked at. A correct code costs nothing, which is why this can sit far
 * below the 300 requests an hour the route allows in total: a class redeeming its
 * codes in one lesson is thirty hits and a handful of typos, while someone walking
 * the code space is nothing but misses. Past it the address is refused for the rest
 * of the window, a correct code included — otherwise the refusal would itself say
 * which guesses were right.
 */
export const REDEEM_GUESSES_HOURLY: LimitSpec = { windowMs: HOUR, max: 60, name: "redeem-guess" };
/** The route's own per-address limit on every request, hit or miss (`routes/auth.ts`). */
export const REDEEM_REQUESTS_HOURLY: LimitSpec = { windowMs: HOUR, max: 300, name: "redeem" };

/** The per-minute limits these sit on top of, so a test can check the ceiling really tightens. */
export const PER_MINUTE: Record<string, LimitSpec> = {
  [JOIN_LOOKUP_HOURLY.name]: { windowMs: 60_000, max: 60, name: "join-lookup" },
  [TAKE_HOURLY.name]: { windowMs: 60_000, max: 240, name: "take" },
  [LIVE_JOIN_HOURLY.name]: { windowMs: 60_000, max: 240, name: "live-join" },
};
