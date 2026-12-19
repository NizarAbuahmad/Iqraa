// Fills the shared question bank with AI DRAFTS for Grade 10 maths and chemistry, offline.
// Dry run by default (no model call, no write). To generate: --go --cap=<usd>. See the spec,
// docs/superpowers/specs/2026-12-20-question-bank-ai-batch-design.md.
// Run: pnpm --filter @workspace/api-server run generate:question-bank -- [flags]   (needs DATABASE_URL)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bookItemsForLesson, displayMath } from "@workspace/curriculum/bookItems";
import { parseBatchArgs, insideRepoReal } from "../src/modules/questionBank/batchArgs.ts";
import { pickSample, formatSample } from "../src/modules/questionBank/batchSample.ts";
import { planLessons, runBatch, BATCH_KIND, type BatchDeps } from "../src/modules/questionBank/aiBatch.ts";
import { existingCatalogStems, countAiBatch, insertDrafts } from "../src/modules/questionBank/aiBatchStore.ts";
import { allocateQuestions } from "../src/modules/assessment/competency.ts";
import { generationPromptVersion } from "../src/modules/assessment/llmGenerator.ts";
import { relateAnswerKey } from "../src/lib/mathVerifierClient.ts";
import { groundingForObjectives } from "../src/lib/grounding.ts";
import { completeAi } from "../src/lib/aiComplete.ts";
import { extractJSON } from "../src/lib/generationShape.ts";
import {
  assertBudgetAvailable, assertLiveModeEnabled, getGenerationModel, getPricing, hydrateSpendFromStore, recordUsage,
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
if (args.go) await hydrateSpendFromStore(); // so this month's real spend counts against AI_BUDGET_USD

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
    const price = getPricing(completion.model);
    const costUsd =
      ((completion.usage?.prompt_tokens ?? 0) * price.input + (completion.usage?.completion_tokens ?? 0) * price.output) / 1_000_000;
    let parsedReply: unknown = {};
    try {
      parsedReply = extractJSON(completion.text ?? "{}");
    } catch {
      parsedReply = {}; // an unreadable reply is a call with no questions, which the report shows
    }
    return { parsed: parsedReply, model: completion.model, costUsd };
  },
  relate: relateAnswerKey,
  write: insertDrafts,
};

const { inserted_rows: insertedRows, ...report } = await runBatch(
  { lessons, count: args.count, capUsd: args.capUsd, go: args.go, model },
  deps,
);
console.log(JSON.stringify({ ...report, model, dryRun: !args.go, estimateIsUpperBound: !args.go }));

if (!args.go) {
  console.log("DRY RUN — pass --go --cap=<usd> to generate");
  process.exit(0);
}
if (insertedRows.length > 0) {
  const sample = pickSample(insertedRows, args.sampleSize);
  fs.mkdirSync(path.dirname(samplePath), { recursive: true });
  fs.writeFileSync(samplePath, formatSample(sample, { generatedAt: new Date().toISOString(), model }), "utf8");
  console.log(`review sample (${sample.length} of ${insertedRows.length}): ${samplePath}`);
}
// recordUsage writes its ledger row without being awaited; give it a moment before the process ends.
await new Promise(resolve => setTimeout(resolve, 2000));
process.exit(report.stopped ? 1 : 0);
