import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { requireAdminDebugKey } from "../adminDebugKey.ts";

function run(headerValue: unknown, env: string | undefined) {
  const prev = process.env.ADMIN_DEBUG_KEY;
  if (env === undefined) delete process.env.ADMIN_DEBUG_KEY;
  else process.env.ADMIN_DEBUG_KEY = env;
  try {
    let status = 200;
    let body: unknown;
    let nexted = false;
    const req = { headers: { "x-admin-key": headerValue } } as never;
    const res = {
      status(s: number) {
        status = s;
        return this;
      },
      json(b: unknown) {
        body = b;
        return this;
      },
    } as never;
    requireAdminDebugKey(req, res, () => {
      nexted = true;
    });
    return { status, body, nexted };
  } finally {
    if (prev === undefined) delete process.env.ADMIN_DEBUG_KEY;
    else process.env.ADMIN_DEBUG_KEY = prev;
  }
}

describe("requireAdminDebugKey", () => {
  it("lets the right key through", () => {
    assert.equal(run("s3cret", "s3cret").nexted, true);
  });

  it("answers 404, not 401, for a wrong key — the route's existence is not a signal", () => {
    const r = run("nope", "s3cret");
    assert.equal(r.nexted, false);
    assert.equal(r.status, 404);
  });

  it("answers 404 when no key is sent", () => {
    const r = run(undefined, "s3cret");
    assert.equal(r.nexted, false);
    assert.equal(r.status, 404);
  });

  it("is closed to everyone while ADMIN_DEBUG_KEY is unset, even for an empty header", () => {
    for (const header of ["", "undefined", "s3cret", undefined]) {
      const r = run(header, undefined);
      assert.equal(r.nexted, false);
      assert.equal(r.status, 404);
    }
  });

  it("is closed while ADMIN_DEBUG_KEY is empty, so an empty header cannot match it", () => {
    const r = run("", "");
    assert.equal(r.nexted, false);
    assert.equal(r.status, 404);
  });

  it("refuses a repeated header (an array) and a different-length guess without throwing", () => {
    assert.equal(run(["s3cret", "s3cret"], "s3cret").nexted, false);
    assert.equal(run("s", "s3cret-much-longer").nexted, false);
  });
});
