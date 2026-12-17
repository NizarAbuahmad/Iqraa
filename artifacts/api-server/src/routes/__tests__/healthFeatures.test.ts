/**
 * GET /healthz/features: what the app is told about this deployment, with no
 * sign-in. Runs against the built bundle for the reason mountOrder.test.ts
 * gives (the source's extensionless imports only esbuild resolves), booting it
 * once per flag value because the flag is read from the process env per call.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(path.resolve(here, "../../.."), "dist", "index.mjs");
const built = existsSync(entry);

type Features = { studentAccounts: boolean; questionBank: boolean };

async function featuresWith(questionBank: string | undefined): Promise<Features> {
  // 8900+: mountOrder.test.ts draws from 8500-8899, and the two files run side by side.
  const port = 8900 + Math.floor(Math.random() * 400);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(port),
    DATABASE_URL: "postgres://u:p@127.0.0.1:1/none",
    SESSION_SECRET: "test-secret-padded-to-clear-the-32-char-boot-check",
    OPENAI_API_KEY: "sk-test-placeholder",
  };
  if (questionBank === undefined) delete env.QUESTION_BANK_ENABLED;
  else env.QUESTION_BANK_ENABLED = questionBank;
  const child = spawn(process.execPath, [entry], { env, stdio: "ignore" });
  let died: string | null = null;
  child.on("exit", (code, signal) => { died = `code ${String(code)} signal ${String(signal)}`; });
  try {
    const base = `http://127.0.0.1:${port}/api`;
    const deadline = Date.now() + 20_000;
    for (;;) {
      try {
        if ((await fetch(`${base}/healthz`)).ok) break;
      } catch {
        /* not listening yet */
      }
      if (died) throw new Error(`the API process exited before it answered (${died})`);
      if (Date.now() > deadline) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 150));
    }
    // No Authorization header: the endpoint stays unauthenticated.
    const res = await fetch(`${base}/healthz/features`);
    assert.equal(res.status, 200);
    return (await res.json()) as Features;
  } finally {
    child.kill();
  }
}

describe("GET /healthz/features", { skip: built ? false : "run `pnpm build` first" }, () => {
  it("reports the question bank off unless QUESTION_BANK_ENABLED=true", async () => {
    for (const v of [undefined, "false", "1"]) {
      const f = await featuresWith(v);
      assert.equal(f.questionBank, false, `QUESTION_BANK_ENABLED=${String(v)}`);
      assert.equal(f.studentAccounts, false, "the existing field is still served");
    }
  });

  it("reports it on when QUESTION_BANK_ENABLED=true", async () => {
    assert.equal((await featuresWith("true")).questionBank, true);
  });
});
