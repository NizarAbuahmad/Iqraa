// Fills the shared question bank with AI DRAFTS for Grade 10 maths and chemistry, offline.
// Dry run by default (no model call, no write). To generate: --go --cap=<usd>. See the spec,
// docs/superpowers/specs/2026-12-20-question-bank-ai-batch-design.md.
// Run: pnpm --filter @workspace/api-server run generate:question-bank -- [flags]   (needs DATABASE_URL)
// Exit codes: 0 finished (or a dry run); 1 a real failure (the sample of rows already inserted is still
// written); 2 refused before any spend (bad flags, unknown lesson, sample path, spend total not loaded,
// or maths lessons planned and the math verifier unreachable — see --allow-unverified);
// 3 stopped early on the run's own cap, the shared budget, live mode being off, or the verifier going
// down mid-run (partial, not a failure).
// --allow-unverified: let a --go run proceed with no verifier; every maths draft is then ai_unchecked.
// Without it, a --go run probes the verifier first (MATH_VERIFIER_URL / MATH_VERIFIER_API_KEY) and a run
// whose verifier stays down for 3 maths lessons in a row stops. A dry run makes no network call at all.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bookItemsForLesson, displayMath } from "@workspace/curriculum/bookItems";
import { parseBatchArgs, insideRepoReal } from "../src/modules/questionBank/batchArgs.ts";
import { pickSample, formatSample } from "../src/modules/questionBank/batchSample.ts";
import { planLessons, runBatch, verifierReachable, completionCostUsd, BATCH_KIND, type BatchDeps, type BatchReport } from "../src/modules/questionBank/aiBatch.ts";
import { existingCatalogStems, countAiBatch, insertDrafts } from "../src/modules/questionBank/aiBatchStore.ts";
import { allocateQuestions } from "../src/modules/assessment/competency.ts";
import { generationPromptVersion } from "../src/modules/assessment/llmGenerator.ts";
import { relateAnswerKey } from "../src/lib/mathVerifierClient.ts";
import { groundingForObjectives } from "../src/lib/grounding.ts";
import { completeAi } from "../src/lib/aiComplete.ts";
import { extractJSON } from "../src/lib/generationShape.ts";
import {
  assertBudgetAvailable, assertLiveModeEnabled, awaitPendingLedgerWrites, getGenerationModel, hydrateSpendFromStore, isSpendHydrated, recordUsage,
} from "../src/lib/aiBudget.ts";

const parsed = parseBatchArgs(process.argv.slice(2));
if (!parsed.ok) {
  console.error(parsed.error);
  process.exit(2);
}
const { args } = parsed;

const artifactDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(artifactDir, "../..");

// The review sample is generated content: it must never land in the checkout. Decided before any spend.
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const samplePath = path.resolve(args.samplePath ?? path.join(os.tmpdir(), `question-bank-sample-${stamp}.txt`));
if (args.go && insideRepoReal(samplePath, repoRoot)) {
  console.error(`refusing to write the sample inside the repository: ${samplePath}`);
  process.exit(2);
}

const { lessons, unknown } = planLessons({ subject: args.subject, lessons: args.lessons });
if (unknown.length > 0) {
  console.error(`not a Grade 10 maths or chemistry lesson: ${unknown.join(", ")}`);
  process.exit(2);
}

const model = getGenerationModel();
if (args.go) {
  await hydrateSpendFromStore(); // so this month's real spend counts against AI_BUDGET_USD
  if (!isSpendHydrated()) {
    console.error("this month's AI spend could not be loaded from the store; refusing to spend on a guess");
    process.exit(2);
  }
  // Prove the sample can be written BEFORE paying for anything.
  try {
    fs.mkdirSync(path.dirname(samplePath), { recursive: true });
    fs.accessSync(path.dirname(samplePath), fs.constants.W_OK);
  } catch (e) {
    console.error(`cannot write the sample to ${samplePath}: ${(e as Error).message}`);
    process.exit(2);
  }
  // Maths keys are only ever `verified` by the verifier: find out it is there BEFORE paying for drafts.
  if (!args.allowUnverified && lessons.some(l => l.subject === "math")) {
    const probe = await verifierReachable(relateAnswerKey);
    if (!probe.ok) {
      console.error(
        `the math verifier is not usable (${probe.reason}). Check MATH_VERIFIER_URL and MATH_VERIFIER_API_KEY, ` +
        "or pass --allow-unverified to generate maths drafts whose keys stay ai_unchecked.",
      );
      process.exit(2);
    }
  }
}
let usageMissing = 0;

const quota = allocateQuestions(args.count, "standard");
const deps: BatchDeps = {
  preflight: () => {
    assertLiveModeEnabled();
    assertBudgetAvailable();
  },
  grounding: objectives => groundingForObjectives(objectives, true),
  existingStems: async lessonId => {
    const book = bookItemsForLesson(lessonId).map(i => displayMath(`${i.instruction}\n${i.stem}`));
    return [...(await existingCatalogStems(lessonId)), ...book];
  },
  aiBatchCount: countAiBatch,
  callModel: async prompt => {
    const completion = await completeAi({
      model,
      maxTokens: Math.min(24000, Math.max(8000, 2000 + 700 * args.count)),
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
    });
    recordUsage(completion.usage, completion.model, {
      kind: BATCH_KIND, promptVersion: generationPromptVersion({ quota }), userId: null,
    });
    const cost = completionCostUsd(completion.usage, completion.model, args.count);
    if (cost.usageMissing) usageMissing++; // priced at the per-call upper bound so --cap still trips
    let parsedReply: unknown = null;
    try {
      parsedReply = extractJSON(completion.text ?? "");
    } catch {
      // parsed stays null; runBatch counts it as an unreadable reply
    }
    return { parsed: parsedReply, model: completion.model, costUsd: cost.costUsd };
  },
  relate: relateAnswerKey,
  write: insertDrafts,
};

let report: Omit<BatchReport, "inserted_rows"> | null = null;
const insertedRows: BatchReport["inserted_rows"] = []; // filled as rows are written, so a throw keeps them
try {
  const { inserted_rows: _kept, ...rest } = await runBatch(
    { lessons, count: args.count, capUsd: args.capUsd, go: args.go, model, sink: insertedRows,
      ...(args.allowUnverified ? {} : { stopAfterUnreachableLessons: 3 }) },
    deps,
  );
  report = rest;
  console.log(JSON.stringify({ ...rest, usageMissing, model, dryRun: !args.go, estimateIsUpperBound: !args.go }));
} finally {
  // Runs on a failure too: rows already inserted still get their review sample, and the ledger still gets its moment.
  if (args.go) {
    if (insertedRows.length > 0) {
      const sample = pickSample(insertedRows, args.sampleSize);
      fs.writeFileSync(samplePath, formatSample(sample, { generatedAt: new Date().toISOString(), model }), "utf8");
      console.log(`review sample (${sample.length} of ${insertedRows.length}): ${samplePath}`);
    }
    // recordUsage writes its ledger row without being awaited; wait for those writes (capped) before the process ends.
    await awaitPendingLedgerWrites(5000);
  }
}

if (!args.go) {
  console.log("DRY RUN — pass --go --cap=<usd> to generate");
  process.exit(0);
}
if (report?.stopped) process.exit(3);
process.exit(0);
