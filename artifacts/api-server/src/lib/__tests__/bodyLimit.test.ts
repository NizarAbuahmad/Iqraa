/**
 * How large a JSON body the API will parse, per request.
 *
 * It was 12 MB for everybody, and body parsing runs before any route or auth
 * check: an anonymous caller could make the server buffer and parse 12 MB on
 * every request to any path. A signed-in user keeps the 12 MB (photos of exam
 * papers, lesson media, slides); a student sitting an exam without an account
 * keeps room for one read-aloud recording; everyone else gets 1 MB.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import { ANONYMOUS_BODY_LIMIT, SIGNED_IN_BODY_LIMIT, TAKE_AUDIO_BODY_LIMIT, bodyLimitFor } from "../bodyLimit.ts";

const SECRET = "test-secret-padded-to-clear-the-32-char-boot-check";
const sign = (payload: object, opts: jwt.SignOptions = { expiresIn: "15m" }, secret = SECRET) =>
  `Bearer ${jwt.sign(payload, secret, opts)}`;
const access = { sub: "u1", email: "", role: "teacher", type: "access" };

describe("bodyLimitFor", () => {
  it("gives a signed-in user the full limit", () => {
    assert.equal(bodyLimitFor({ path: "/api/evaluations/x/scan-class-paper", authorization: sign(access) }, SECRET), SIGNED_IN_BODY_LIMIT);
  });

  it("still gives it for an access token that has just expired, so the route can answer 401 and the app refresh", () => {
    // A 413 here would tell the app the photo is too big, and it would never refresh and retry.
    const expired = sign({ ...access, iat: Math.floor(Date.now() / 1000) - 3600 }, { expiresIn: "15m" });
    assert.equal(bodyLimitFor({ path: "/api/users/avatar", authorization: expired }, SECRET), SIGNED_IN_BODY_LIMIT);
  });

  it("does not keep the full limit for a token that expired more than 30 days ago", () => {
    // A credential the server once issued, but not one any app still holds:
    // refresh would have replaced it within 15 minutes.
    const old = sign({ ...access, iat: Math.floor(Date.now() / 1000) - 40 * 86400 }, { expiresIn: "15m" });
    assert.equal(bodyLimitFor({ path: "/api/users/avatar", authorization: old }, SECRET), ANONYMOUS_BODY_LIMIT);
  });

  it("gives an anonymous caller the small limit", () => {
    assert.equal(bodyLimitFor({ path: "/api/auth/login" }, SECRET), ANONYMOUS_BODY_LIMIT);
  });

  it("does not trust a token this server did not sign, or one that is not an access token", () => {
    assert.equal(bodyLimitFor({ path: "/api/x", authorization: sign(access, {}, "some-other-secret-of-thirty-two-chars") }, SECRET), ANONYMOUS_BODY_LIMIT);
    assert.equal(bodyLimitFor({ path: "/api/x", authorization: sign({ ...access, type: "refresh" }) }, SECRET), ANONYMOUS_BODY_LIMIT);
    assert.equal(bodyLimitFor({ path: "/api/x", authorization: "Bearer not-a-jwt" }, SECRET), ANONYMOUS_BODY_LIMIT);
    assert.equal(bodyLimitFor({ path: "/api/x", authorization: sign(access) }, undefined), ANONYMOUS_BODY_LIMIT);
  });

  it("leaves a sitting student (opaque token) room for one recording, on the audio route only", () => {
    assert.equal(bodyLimitFor({ path: "/api/take/attempt/audio/q1", authorization: "Bearer opaque" }, SECRET), TAKE_AUDIO_BODY_LIMIT);
    assert.equal(bodyLimitFor({ path: "/api/take/attempt/answers/q1", authorization: "Bearer opaque" }, SECRET), ANONYMOUS_BODY_LIMIT);
  });

  it("sizes the audio limit to the longest recording the route accepts", async () => {
    const { MAX_AUDIO_SECONDS, MAX_COMPRESSED_BYTES_PER_SECOND } = await import("../readAloudUpload.ts");
    // The compressed cap the route enforces, base64 inflating it by 4/3, plus the JSON around it.
    const longest = Math.ceil((MAX_AUDIO_SECONDS * MAX_COMPRESSED_BYTES_PER_SECOND * 4) / 3);
    assert.ok(TAKE_AUDIO_BODY_LIMIT > longest, `${TAKE_AUDIO_BODY_LIMIT} must exceed ${longest}`);
  });
});
