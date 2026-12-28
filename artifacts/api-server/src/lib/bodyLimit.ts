/**
 * How large a JSON body the API parses, chosen per request before any route
 * runs. Body parsing happens ahead of every auth check, so one limit for all
 * meant an anonymous caller could make the server buffer and parse 12 MB on
 * every request to any path.
 *
 * - A bearer token this server signed (an access token, expired or not) keeps
 *   the 12 MB the uploads need: photos of exam papers, lesson media, slides,
 *   chat attachments. Expired still counts, so an upload sent just after the
 *   15-minute token lapsed reaches `authMiddleware` and gets the 401 the app
 *   refreshes on, not a 413 that says the photo is too big.
 *   Not one that expired more than 30 days ago.
 * - A student sitting an exam from a link has an opaque token, not a JWT; the
 *   one large thing it sends is a read-aloud recording, on its own route. The
 *   path alone earns it (checking the token needs a database read), so anyone
 *   can still have 6 MB parsed there; the `/take/attempt` rate limiters run
 *   after parsing and do not limit that.
 * - Everyone else: 1 MB, ten times express's default — sign-up, log-in, the
 *   code lookups and crash reports are all far smaller.
 *
 * The signature check is the same HMAC `authMiddleware` runs; no database read.
 */
import jwt from "jsonwebtoken";

export const SIGNED_IN_BODY_LIMIT = 12 * 1024 * 1024;
export const TAKE_AUDIO_BODY_LIMIT = 6 * 1024 * 1024;
export const ANONYMOUS_BODY_LIMIT = 1024 * 1024;

const TAKE_AUDIO_PATH = /^\/api\/take\/attempt\/audio\//;

/**
 * How long past its expiry an access token still earns the full limit. Long
 * enough for any app that slept with a token (refresh tokens last 7 or 30
 * days), short enough that a years-old token is not a pass for good.
 */
const EXPIRED_GRACE_SECONDS = 30 * 24 * 60 * 60;

function signedByUs(authorization: string | undefined, secret: string | undefined): boolean {
  if (!secret || !authorization?.startsWith("Bearer ")) return false;
  try {
    const payload = jwt.verify(authorization.slice(7), secret, { algorithms: ["HS256"], ignoreExpiration: true });
    if (typeof payload !== "object" || payload === null || payload.type !== "access") return false;
    return typeof payload.exp !== "number" || payload.exp > Date.now() / 1000 - EXPIRED_GRACE_SECONDS;
  } catch {
    return false;
  }
}

export function bodyLimitFor(req: { path: string; authorization?: string }, secret: string | undefined): number {
  if (signedByUs(req.authorization, secret)) return SIGNED_IN_BODY_LIMIT;
  if (TAKE_AUDIO_PATH.test(req.path)) return TAKE_AUDIO_BODY_LIMIT;
  return ANONYMOUS_BODY_LIMIT;
}
