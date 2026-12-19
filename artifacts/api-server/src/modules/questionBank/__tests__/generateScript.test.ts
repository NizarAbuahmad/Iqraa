import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const script = readFileSync(new URL("../../../../scripts/generate-question-bank.ts", import.meta.url), "utf8");
const pkg = JSON.parse(readFileSync(new URL("../../../../package.json", import.meta.url), "utf8"));

test("the script guards spend, records usage as the system and keeps samples out of the repo", () => {
  for (const needle of [
    "hydrateSpendFromStore", "assertLiveModeEnabled", "assertBudgetAvailable", "recordUsage",
    "userId: null", "insideRepoReal", "BATCH_KIND", "parseBatchArgs",
  ]) assert.ok(script.includes(needle), needle);
});

test("the script never imports the model SDK directly", () => {
  assert.ok(!/from\s+["']openai["']/.test(script));
  assert.ok(!script.includes("integrations-openai"));
});

test("the script is wired into package.json and never lets --go slip past parseBatchArgs", () => {
  assert.equal(pkg.scripts["generate:question-bank"], "node ./scripts/run-bundled.mjs scripts/generate-question-bank.ts");
  assert.ok(!script.includes("process.argv.includes(\"--go\")"));
});

test("the script refuses an unhydrated spend total, probes the sample directory first and always finishes in a finally", () => {
  assert.ok(script.includes("isSpendHydrated"));
  assert.ok(script.indexOf("isSpendHydrated") < script.indexOf("await runBatch"));
  assert.ok(script.indexOf("mkdirSync") < script.indexOf("await runBatch"));
  assert.match(script, /try\s*\{[\s\S]*await runBatch[\s\S]*\}\s*finally\s*\{/);
});

test("the exit codes are documented in the header and used", () => {
  const header = script.split("import ")[0]!;
  for (const code of ["0", "1", "2", "3"]) assert.ok(new RegExp(`\\b${code}\\b`).test(header), `exit ${code}`);
  assert.ok(script.includes("process.exit(3)"));
});
