/**
 * The body limit, end to end on the built bundle: an anonymous 2 MB body is
 * refused before any route runs (413), and the same body from a caller with a
 * token this server signed is parsed and reaches the route
 * (`PATCH /auth/users/profile`). The database is dead, so the route then fails
 * its user lookup; anything but 413 proves the parser let the body through.
 * See lib/bodyLimit.ts.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import jwt from "jsonwebtoken";

const here = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(path.resolve(here, "../../.."), "dist", "index.mjs");
const SECRET = "test-secret-padded-to-clear-the-32-char-boot-check";

describe("JSON body limit on the built server", { skip: existsSync(entry) ? false : "run `pnpm build` first" }, () => {
  let child: ChildProcess;
  let base: string;
  const big = JSON.stringify({ email: "a@b.c", password: "x".repeat(2 * 1024 * 1024) });

  before(async () => {
    const port = 8500 + Math.floor(Math.random() * 400);
    base = `http://127.0.0.1:${port}/api`;
    child = spawn(process.execPath, [entry], {
      env: {
        ...process.env,
        PORT: String(port),
        DATABASE_URL: "postgres://u:p@127.0.0.1:1/none",
        SESSION_SECRET: SECRET,
        OPENAI_API_KEY: "sk-test-placeholder",
      },
      stdio: "ignore",
    });
    const deadline = Date.now() + 20_000;
    for (;;) {
      try {
        if ((await fetch(`${base}/healthz`)).ok) break;
      } catch {
        /* not listening yet */
      }
      if (Date.now() > deadline) throw new Error("server did not start");
      await new Promise(r => setTimeout(r, 150));
    }
  });
  after(() => child?.kill());

  it("refuses a 2 MB body from an anonymous caller with 413", async () => {
    const res = await fetch(`${base}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: big });
    assert.equal(res.status, 413);
    assert.equal(((await res.json()) as { code: string }).code, "payload_too_large");
  });

  it("parses the same body from a caller with a token this server signed", async () => {
    const token = jwt.sign({ sub: "00000000-0000-0000-0000-000000000000", email: "", role: "teacher", type: "access" }, SECRET, { expiresIn: "15m" });
    const res = await fetch(`${base}/auth/users/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: big,
    });
    assert.notEqual(res.status, 413);
  });

  it("still parses a small anonymous body", async () => {
    const res = await fetch(`${base}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    assert.notEqual(res.status, 413);
  });
});
