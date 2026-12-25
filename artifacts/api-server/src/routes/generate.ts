import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.ts";
import { openai, generateImageBuffer } from "@workspace/integrations-openai-ai-server";
import { isPublicR2Configured, publicUrl, putPublicObject } from "../lib/r2.ts";
import { logger } from "../lib/logger";
import {
  SYSTEM_AR,
  systemPrompt,
  SYSTEM_EN,
  activityPromptAr,
  activityPromptEn,
  infographicPromptAr,
  infographicPromptEn,
  lessonPlanPromptAr,
  lessonPlanPromptEn,
  quizPromptAr,
  quizPromptEn,
  quizTopUpBlock,
  worksheetTopUpBlock,
  worksheetPromptAr,
  worksheetPromptEn,
} from "../lib/prompts.ts";
import {
  classroomActivityPrompt,
  classroomSetupClause,
  stripUnearnedVerification,
} from "../lib/classroomPrompts.ts";
import {
  MAX_PROMPT_SLIDES,
  MAX_PROMPT_SLIDE_IMAGES,
  promptSlidesPromptAr,
  promptSlidesPromptEn,
  sanitizeDeckStructure,
} from "../lib/promptSlidesPrompt.ts";
import { lessonTeachingPromptAr, lessonTeachingPromptEn, teachingVisualCounts } from "../lib/lessonTeachingPrompt.ts";
import { problemsOf, settleTeaching } from "../lib/lessonTeachingChecks.ts";
import {
  QUESTIONS_TOKENS,
  parseQuestions,
  questionsPromptAr,
  questionsPromptEn,
} from "../lib/promptSlidesQuestions.ts";

import {
  AiBudgetExceededError,
  AiLiveModeOffError,
  AiUserBusyError,
  AiUserQuotaExceededError,
  assertBudgetAvailable,
  assertLiveModeEnabled,
  assertUserQuotaAvailable,
  getChatModel,
  getDocumentModel,
  getGenerationModel,
  getPromptSlidesModel,
  isClaudeModel,
  recordCacheHit,
  recordImageUsage,
  recordUsage,
  withUserAiSlot,
  type GenerationDetail,
} from "../lib/aiBudget.ts";
import { ClaudeRefusalError, completeWithClaude } from "../lib/claude.ts";
import { withProviderFallback } from "../lib/providerFallback.ts";
import { completeAi } from "../lib/aiComplete.ts";
import { normalizeEscapeCodes } from "../lib/escapeCodes.ts";
import { withGrounding, type Grounding } from "../lib/grounding.ts";
import { parseRemedial } from "../lib/remedial.ts";
import { parseAssessmentRequest } from "@workspace/assessment-methods";
import { assessmentMethodPromptAr, assessmentMethodPromptEn } from "../lib/assessmentMethodPrompt.ts";
import { chartModesFor, slideFigureKindsFor, wantsFigures } from "../lib/figurePrompt.ts";
import { gateTeachingVisuals } from "../lib/slideFigures.ts";
import { PROMPT_VERSION, generationKeys, hasBookFigures, normalizeText, promptVersionFor, scopeKeyOf } from "../lib/generationKey.ts";
import {
  noteServed,
  readPool,
  readSeenArtifactIds,
  reportVariant,
  storeVariant,
} from "../lib/artifactCache.ts";
import { notifyAdminsOfArtifactReport } from "../lib/adminNotify.ts";
import { normalizeReportReason } from "../lib/reportReason.ts";
import { clientAvoidFor, decideServe } from "../lib/variantPolicy.ts";
import { SingleFlight } from "../lib/singleFlight.ts";
import {
  OVERLAP_REJECT_ABOVE,
  normalizeAvoidInput,
  overlapRatio,
  signatureLines,
  variationBlock,
} from "../lib/variation.ts";
import { VARIANT_POOL_MAX } from "@workspace/db/schema";
import {
  assertUsableGeneration,
  deckShortfalls,
  extractJSON,
  absorbQuizTopUp,
  mergeWorksheetTopUp,
  normalizeQuiz,
  quizRepeats,
  quizShortfall,
  quizStems,
  quizStemsAt,
  quizWanted,
  sanitizeWorksheetExtras,
  trimWorksheet,
  worksheetShortfall,
  worksheetStems,
  UnusableGenerationError,
  type GenerationKind,
} from "../lib/generationShape.ts";
import { checkDeck } from "../lib/deckChecks.ts";
import { deckEngagement } from "../lib/deckEngagement.ts";
import { SOLUTION_LIMITS, cleanSolutionText } from "@workspace/math-verify";
import { relateAnswerKey } from "../lib/mathVerifierClient.ts";
import { SOLVE_TOKENS, solveSystemPrompt } from "../lib/solvePrompt.ts";
import { solveProblem } from "../lib/solveProblem.ts";

const generateRouter = Router();

/**
 * Output ceiling for a generated artifact.
 *
 * Generous on purpose: the cost of a ceiling that is too high is a few unused
 * tokens; the cost of one that is too low is a truncated artifact that looks
 * like a successful generation. The budget guard, not this number, is what
 * limits spend.
 */
const GENERATION_TOKENS = 8000;

/**
 * A quiz's output ceiling, scaled to the count the teacher asked for.
 *
 * A flat 8000 is generous for 10 questions and tight for 20 — an Arabic
 * question with four options and an explanation runs a few hundred tokens, and
 * reasoning tokens bill against the same ceiling (see the note on
 * `QUESTIONS_TOKENS`). A reply that hits it is cut short or fails to parse, so
 * a big paper is the one most likely to arrive short. It is a ceiling, not a
 * spend: a reply that finishes early costs what it used.
 */
function quizTokens(body: Record<string, unknown>): number {
  const n = quizWanted(body) ?? 10;
  return Math.min(24000, Math.max(GENERATION_TOKENS, 2500 + 800 * n));
}

/**
 * A worksheet's or homework's output ceiling, scaled to the count — as
 * `quizTokens`, but a little higher per question: every answer-key entry can
 * carry a `solution` of several lines on top of the question itself.
 */
function worksheetTokens(body: Record<string, unknown>): number {
  const n = quizWanted(body) ?? 10;
  return Math.min(24000, Math.max(GENERATION_TOKENS, 3000 + 900 * n));
}

/** Two completions' usage as one, for the single row the artifact is billed on. */
function sumUsage(
  a: Completion["usage"],
  b: Completion["usage"],
): Completion["usage"] {
  if (!a || !b) return a ?? b;
  return {
    prompt_tokens: (a.prompt_tokens ?? 0) + (b.prompt_tokens ?? 0),
    completion_tokens: (a.completion_tokens ?? 0) + (b.completion_tokens ?? 0),
  };
}

/**
 * The prompt-slides ceiling, which is deliberately higher than the shared one.
 *
 * A deck is the longest artifact this app asks for: 10-20 slides, each with a
 * `teacher` companion of its own, in Arabic, which tokenizes far worse than
 * English. At 8000 the model was quietly choosing between finishing the deck
 * and filling in the teacher notes, and teachers got the thin version of both.
 */
const PROMPT_SLIDES_TOKENS = 16000;

/**
 * Collapses concurrent identical misses into one model call.
 *
 * Keyed on `${strictKey}:${variantIndex}` — the artifact being asked for, not
 * the request asking for it. Thirty teachers in one training session hitting
 * the same lesson used to be thirty completions; they are now one, and the
 * other twenty-nine await it. See `singleFlight.ts` for why the unique index
 * on `ai_artifacts` is still needed on top of this.
 */
const inFlight = new SingleFlight<GenerateResult>();

type GenerateArgs = {
  kind: GenerationKind;
  systemPrompt: string;
  userPrompt: string;
  maxCompletionTokens: number;
  /** Post-grounding request body — what the prompt was built from. */
  body: Record<string, unknown>;
  /** Which language the variation directives should be written in. */
  isAr: boolean;
  userId?: string | null;
  /** Overrides the shared generation model for one workload — see
   *  `getPromptSlidesModel`. Unset keeps every existing route as it was. */
  model?: string;
};

type GenerateResult = {
  content: unknown;
  /**
   * The `ai_artifacts` row this response came from, when there is one.
   *
   * Handed back to the client so a later "regenerate" can say which variant it
   * is replacing without the server having to infer it. That echo is what makes
   * regeneration work when the pool cannot be read at all, and on the very
   * first regeneration of a key — the paths where a server-side serve log has
   * nothing to say yet.
   */
  variantId?: string;
  /**
   * Set only when a cap turned a fresh generation into a pooled repeat.
   *
   * The teacher asked for something new and got something they may well have
   * seen before. Saying so is the whole difference between a graceful
   * degradation and a silent one: without this the screen would present a
   * month-old variant as newly generated, which is the same substitution the
   * provenance badge exists to prevent on the client side.
   */
  servedReason?: "quota" | "budget";
};

type Completion = {
  parsed: unknown;
  usage: { prompt_tokens?: number; completion_tokens?: number } | undefined | null;
  durationMs: number;
};

/**
 * One completion, parsed and shape-checked.
 *
 * Spend is recorded by the caller, not here, because only the caller knows
 * which `ai_artifacts` row a completion ended up as — and that id is what makes
 * the row a serve log rather than just a cost line. The one thing recorded here
 * is a completion that failed the shape check: those tokens are spent too, and
 * a budget guard that forgets the calls that failed is one that can be walked
 * past by failing.
 */
async function completeOnce(args: {
  kind: GenerationKind;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxCompletionTokens: number;
  detail: Omit<GenerationDetail, "artifactId">;
  /** The request the prompt was built from — what a quiz is normalised against. Absent for calls that are not a quiz (e.g. solve). */
  body?: Record<string, unknown>;
}): Promise<Completion> {
  const startedAt = Date.now();
  // Both providers answer as `{ text, usage }` so nothing below cares which ran.
  // The model id decides: a `claude-*` id is Anthropic's, anything else OpenAI's.
  const completion = await withUserAiSlot(args.detail.userId, async (): Promise<{
    text: string;
    usage: { prompt_tokens?: number; completion_tokens?: number } | undefined | null;
  }> => {
    if (isClaudeModel(args.model)) {
      return completeWithClaude({
        model: args.model,
        system: args.systemPrompt,
        user: args.userPrompt,
        maxTokens: args.maxCompletionTokens,
      });
    }
    const res = await openai.chat.completions.create({
      model: args.model,
      max_completion_tokens: args.maxCompletionTokens,
      messages: [
        { role: "system", content: args.systemPrompt },
        { role: "user", content: args.userPrompt },
      ],
    });
    return { text: res.choices[0]?.message?.content ?? "{}", usage: res.usage };
  });
  const durationMs = Date.now() - startedAt;
  try {
    const raw = completion.text;
    const parsed = extractJSON(raw);
    // Valid JSON is not the same as a usable artifact. Without this the route
    // answered 200 with `{}` and the screen rendered a blank lesson plan. It
    // also guards the pool: an unusable artifact stored here would be served
    // to every teacher who asks for that lesson.
    const adjusted = assertUsableGeneration(args.kind, parsed, args.body);
    // A quiz the model shaped against the request is corrected before it is
    // pooled; said out loud, or a prompt that keeps being ignored stays invisible.
    if (adjusted.length) logger.warn({ kind: args.kind, adjusted }, "generation normalised before serving");
    // Optional teaching extras (a worksheet's worked example and key working)
    // are dropped when malformed rather than failing the generation or being
    // stored — see `sanitizeWorksheetExtras`.
    // A drawing is kept only for a request that takes one (the same predicate as the prompt clause and
    // the pool key: live figures on, maths, an angles or plane-shape topic, `figures: true`), and
    // only as the gate rebuilds it — see `sanitizeWorksheetExtras`.
    // A lesson explanation's built-in drawings (number line, counters...) are gated the same way, for the
    // kinds this request was offered (`slideFigureKindsFor`); none are kept on a request that was offered none.
    return {
      parsed: args.kind === "lesson-teaching"
        ? gateTeachingVisuals(parsed, slideFigureKindsFor("lesson-teaching", args.body))
        : sanitizeWorksheetExtras(args.kind, parsed, { figures: wantsFigures(args.body), chartModes: chartModesFor(args.body?.topic) }),
      usage: completion.usage,
      durationMs,
    };
  } catch (err) {
    recordUsage(completion.usage, args.model, { ...args.detail, artifactId: null, durationMs });
    throw err;
  }
}

/**
 * Ask both caps whether a live call is allowed, and hand back the refusal
 * rather than throwing it.
 *
 * Returning the error instead of raising it is what lets the caller choose to
 * serve a pooled repeat instead — a decision that needs to know a cap said no,
 * *and* still hold the original error in case there is nothing to fall back to.
 * Only the two cap errors are caught; anything else (a broken ledger query, say)
 * propagates, because "the guard itself failed" must not read as "the guard
 * said no".
 */
async function refusalFromCaps(
  userId: string | null | undefined,
): Promise<{ reason: "quota" | "budget"; error: Error } | null> {
  try {
    await assertUserQuotaAvailable(userId);
  } catch (err) {
    if (err instanceof AiUserQuotaExceededError) return { reason: "quota", error: err };
    throw err;
  }
  try {
    assertBudgetAvailable();
  } catch (err) {
    if (err instanceof AiBudgetExceededError) return { reason: "budget", error: err };
    throw err;
  }
  return null;
}

/**
 * Shared by every route below: gate on AI_LIVE_MODE, try the shared variant
 * pool, and only then gate on budget and call the model.
 *
 * The order matters. `assertBudgetAvailable()` used to run first; it now runs
 * after the cache lookup, so a spent budget still serves artifacts that cost
 * nothing to serve. `assertLiveModeEnabled()` stays first, deliberately: with
 * live mode off this API is meant to make no claim about AI content at all,
 * and quietly answering from a pool filled on some earlier day would undo the
 * one switch that says whether generation is real (see CLAUDE.md on the
 * provenance badge).
 *
 * On the ceiling: these were 1500–2000, which is tight for a full Arabic
 * lesson plan and outright breaks a reasoning model — reasoning tokens are
 * billed as output and count against the same ceiling, so the model can spend
 * the whole budget thinking and return a truncated object. The failure is
 * silent: `extractJSON` on a truncated response yields a partial object or
 * `{}`, the route answers 200, and the client renders an empty lesson plan.
 * Every caller passes `GENERATION_TOKENS`; the parameter is here so a task
 * that genuinely needs a different ceiling can have one.
 */
async function generateContent(args: GenerateArgs): Promise<GenerateResult> {
  assertLiveModeEnabled();
  const model = args.model ?? getDocumentModel(args.kind);
  // An expired key or an empty balance on one provider answers with the other
  // (lib/providerFallback.ts). The whole pooled flow re-runs under the backup's
  // model, so its pool is read and its artifact stored under its own key, and
  // the caps are asked again for the call that is actually made.
  return withProviderFallback(
    model,
    (m) => generateContentWith({ ...args, model: m }),
    { kind: args.kind, userId: args.userId },
  );
}

async function generateContentWith(args: GenerateArgs & { model: string }): Promise<GenerateResult> {
  const { kind, body, userId, model } = args;
  const keys = generationKeys(kind, model, body);
  const regenerate = body.regenerate === true;
  const detail = { kind, promptVersion: promptVersionFor(kind), userId, ...keys };

  // Only a shareable request touches the pool at all. A request carrying the
  // teacher's own pasted material is neither read from nor written to it —
  // serving teacher A's document-derived worksheet to teacher B is a content
  // leak, not a cache hit.
  const [pool, seenIds] = keys.shareable
    ? await Promise.all([
        readPool(keys.strictKey),
        readSeenArtifactIds({ strictKey: keys.strictKey, userId }),
      ])
    : [{ variants: [], nextVariantIndex: 0, readable: false }, new Set<string>()];
  // The client tells us which variant it is holding. Unioned with the serve
  // log rather than replacing it: the log covers a teacher who saw this on
  // another device, the echo covers the case the log cannot know about yet.
  for (const id of clientHeldVariantIds(body)) seenIds.add(id);

  const decision = decideServe({
    variants: pool.variants,
    nextVariantIndex: pool.nextVariantIndex,
    readable: pool.readable,
    seenIds,
    regenerate,
    shareable: keys.shareable,
    poolMax: VARIANT_POOL_MAX,
  });

  if (decision.action === "serve") {
    noteServed(decision.artifact.id);
    // A row per hit, at zero cost. Without it the hit rate is invisible, and
    // so is the fact that this teacher has now seen this variant — which is
    // what stops their next regenerate handing the same paper back.
    recordCacheHit(model, { ...detail, artifactId: decision.artifact.id });
    logger.info(
      { kind, strictKey: keys.strictKey, variantIndex: decision.artifact.variantIndex },
      "generation served from the shared pool",
    );
    return { content: decision.artifact.content, variantId: decision.artifact.id };
  }

  // Both caps, and what to do when one of them says no.
  //
  // Placement is the point. This sits *after* the serve branch above, so a
  // teacher who is out of allowance still gets every pooled artifact, without
  // limit — the caps exist to bound what we pay OpenAI, and serving an artifact
  // another teacher already paid for costs nothing. `assertBudgetAvailable()`
  // was moved here for that reason already (see the note above); the per-user
  // check inherits it by standing on the same line.
  //
  // When a cap does refuse, prefer a repeat over a refusal. Reaching here means
  // the pool had nothing unseen — but "nothing unseen" is not "nothing at all",
  // and handing back a variant this teacher has seen before beats handing back
  // an error. `servedReason` is what keeps that honest; it must reach the
  // screen, or a degraded serve is indistinguishable from a fresh one.
  // No role is threaded here: /generate is teacher-only (requireRole in
  // routes/index.ts), so the teacher allowance is always the right one.
  //
  // This covers every route in this file. /generate/verified-derivative/* lives
  // in verifiedMath.ts and reaches the model through derivativeVerified.ts,
  // which checks the same allowance itself — its handlers now take the request
  // and pass `req.user.id` down, so those completions are both billed to a user
  // and bounded by one.
  const capRefusal = await refusalFromCaps(userId);
  if (capRefusal) {
    const fallback = pool.variants[0];
    if (fallback) {
      noteServed(fallback.id);
      recordCacheHit(model, { ...detail, artifactId: fallback.id });
      logger.info(
        { kind, strictKey: keys.strictKey, reason: capRefusal.reason },
        "cap reached — serving a pooled variant instead of generating",
      );
      return {
        content: fallback.content,
        variantId: fallback.id,
        servedReason: capRefusal.reason,
      };
    }
    // Nothing pooled to fall back to, so the refusal is the honest answer. The
    // original error is rethrown rather than a fresh one: it carries the real
    // spend and limit, and an error reconstructed here would report $0 of $0.
    throw capRefusal.error;
  }

  // What this teacher has already been shown for this key: the pooled variants
  // they were served, plus whatever the screen says it is holding. Only the
  // stems are sent — a whole prior worksheet in the prompt would cost more
  // input than the generation it is varying.
  const avoid = regenerate
    ? dedupe([
        ...pool.variants.filter((v) => seenIds.has(v.id)).flatMap((v) => signatureLines(v.content)),
        // Client text never reaches a prompt whose output is stored for other
        // teachers — see clientAvoidFor.
        ...clientAvoidFor(decision.store, normalizeAvoidInput(body.avoid)),
      ])
    : [];

  const run = async (): Promise<GenerateResult> => {
    const completionArgs = {
      kind,
      model,
      systemPrompt: args.systemPrompt,
      maxCompletionTokens: args.maxCompletionTokens,
      detail,
      body: args.body,
    };

    let chosen = await completeOnce({
      ...completionArgs,
      userPrompt:
        args.userPrompt
        + variationBlock({ variantIndex: decision.variantIndex, isArabic: args.isAr, avoid }),
    });

    const repeated = overlapRatio(signatureLines(chosen.parsed), avoid);
    if (repeated > OVERLAP_REJECT_ABOVE) {
      // The directive was read as a suggestion. Nothing further down would
      // know: the model returned a well-formed artifact and the route would
      // have answered 200 with the paper the teacher had just rejected.
      // Measuring it is the only thing that makes "regenerated" mean anything
      // — see CLAUDE.md on flags that describe an intention, not a result.
      logger.warn(
        { kind, strictKey: keys.strictKey, repeated: Number(repeated.toFixed(2)) },
        "regeneration repeated most of what the teacher had already seen — retrying once",
      );
      // The rejected attempt was still billed, and it is not the artifact that
      // gets stored, so it is recorded here with no artifact to its name.
      recordUsage(chosen.usage, model, { ...detail, artifactId: null, durationMs: chosen.durationMs });
      // One retry, not a loop: a second failure means the model has nothing
      // else to say about this lesson, and a third call would spend the
      // teacher's time to prove it. Whatever comes back is what is served.
      chosen = await completeOnce({
        ...completionArgs,
        userPrompt:
          args.userPrompt
          + variationBlock({
            variantIndex: decision.variantIndex,
            isArabic: args.isAr,
            avoid,
            insistent: true,
          }),
      });
    }

    // A reply can be well-formed and still short: asked for 20 questions, a
    // model will often return 10 and stop, and nothing above can tell. Count,
    // and ask once more for only what is missing — with the stems already on
    // the paper, so the second batch is new questions. Best effort: if the
    // second call fails the short paper is still served (with its shortfall
    // stated), because throwing away a usable paper over it would be worse.
    //
    // The same call replaces questions past their kind's share (`quizRepeats`):
    // one ask written five ways is a valid reply too, and the prompt's "never
    // the same idea twice" is otherwise only a request.
    if (kind === "quiz") {
      const missing = quizShortfall(chosen.parsed, body);
      const repeats = quizRepeats(chosen.parsed, quizWanted(body));
      if (missing > 0 || repeats.length > 0) {
        const have = quizStems(chosen.parsed);
        const repeated = quizStemsAt(chosen.parsed, repeats);
        logger.warn(
          { kind, strictKey: keys.strictKey, asked: quizWanted(body), got: have.length, repeated: repeats.length },
          "quiz came back short or repeating itself — asking for the rest",
        );
        try {
          const more = await completeOnce({
            ...completionArgs,
            userPrompt:
              args.userPrompt
              + variationBlock({ variantIndex: decision.variantIndex, isArabic: args.isAr, avoid })
              + quizTopUpBlock(args.isAr, have, missing + repeats.length, repeated),
          });
          const replaced = absorbQuizTopUp(chosen.parsed, more.parsed, repeats, quizWanted(body));
          if (repeats.length) {
            logger.info({ kind, strictKey: keys.strictKey, repeated: repeats.length, replaced }, "quiz repeats replaced");
          }
          normalizeQuiz(chosen.parsed, body.questionTypes, quizWanted(body));
          chosen = {
            ...chosen,
            usage: sumUsage(chosen.usage, more.usage),
            durationMs: chosen.durationMs + more.durationMs,
          };
        } catch (err) {
          logger.warn({ err, kind, strictKey: keys.strictKey }, "quiz top-up failed — serving the short paper");
        }
        // Whatever the paper holds now, say if it is still not what was asked.
        const still = quizShortfall(chosen.parsed, body);
        if (still > 0) {
          (chosen.parsed as Record<string, unknown>).shortfall = {
            requested: quizWanted(body),
            produced: quizWanted(body)! - still,
          };
        }
      }
    }

    // The same for a worksheet or homework — see `worksheetShortfall` for what
    // counts as "short": the worked example sits inside the picked number, and
    // a prior-knowledge review sits on top of it.
    if (kind === "worksheet" || kind === "homework") {
      const missing = worksheetShortfall(chosen.parsed, body);
      if (missing > 0) {
        const have = worksheetStems(chosen.parsed);
        logger.warn(
          { kind, strictKey: keys.strictKey, asked: quizWanted(body), got: have.length },
          "worksheet came back short — asking for the rest",
        );
        try {
          const more = await completeOnce({
            ...completionArgs,
            userPrompt:
              args.userPrompt
              + variationBlock({ variantIndex: decision.variantIndex, isArabic: args.isAr, avoid })
              + worksheetTopUpBlock(args.isAr, have, missing),
          });
          mergeWorksheetTopUp(chosen.parsed, more.parsed);
          chosen = {
            ...chosen,
            usage: sumUsage(chosen.usage, more.usage),
            durationMs: chosen.durationMs + more.durationMs,
          };
        } catch (err) {
          logger.warn({ err, kind, strictKey: keys.strictKey }, "worksheet top-up failed — serving the short paper");
        }
      }
      // A reply (or a top-up) that overshoots is cut back, never past a review the teacher asked for.
      const trimmed = trimWorksheet(chosen.parsed, body);
      if (trimmed > 0) logger.info({ kind, strictKey: keys.strictKey, trimmed }, "worksheet trimmed to the count asked for");
      const still = worksheetShortfall(chosen.parsed, body);
      if (still > 0) {
        (chosen.parsed as Record<string, unknown>).shortfall = {
          requested: quizWanted(body),
          produced: quizWanted(body)! - still,
        };
      }
    }

    // A lesson explanation is read by a student with no one to catch a wrong
    // answer, and the first two prefill runs showed the model keying 5 cm for
    // 5.77 cm and (9, 63) for (9, 135). The worked example and the practice carry
    // a Latin `check` the verifier can compute; a contradiction asks once more
    // and the better attempt is stored with its verdicts. Nothing is dropped:
    // see lib/lessonTeachingChecks.ts.
    if (kind === "lesson-teaching") {
      const settled = await settleTeaching(
        chosen,
        async (correction) =>
          completeOnce({
            ...completionArgs,
            userPrompt:
              args.userPrompt
              + variationBlock({ variantIndex: decision.variantIndex, isArabic: args.isAr, avoid })
              + correction,
          }),
        undefined,
        args.isAr,
      );
      if (settled.discarded) {
        // Paid for, not stored, so recorded with no artifact to its name.
        recordUsage(settled.discarded.usage, model, { ...detail, artifactId: null, durationMs: settled.discarded.durationMs });
      }
      chosen = settled.chosen;
      const unresolved = problemsOf(settled.verification);
      logger.info(
        {
          kind,
          strictKey: keys.strictKey,
          retried: settled.discarded !== undefined,
          workedExample: settled.verification.workedExample.code,
          practice: settled.verification.practice.code,
        },
        unresolved.length ? "lesson-teaching checks: a contradiction survived" : "lesson-teaching checks",
      );
    }

    // Stored only once, and only the artifact actually being served. Storing
    // inside the completion helper meant a retry wrote the *rejected* attempt
    // into the pool first and then lost the slot to its own unique index — so
    // every teacher after inherited the repetitive paper and the teacher who
    // paid for the good one got it unstored.
    const artifactId = decision.store ? await storeVariant({
      strictKey: keys.strictKey,
      coarseKey: keys.coarseKey,
      kind,
      model,
      promptVersion: promptVersionFor(kind),
      language: typeof body.language === "string" ? body.language : "arabic",
      lessonRef: lessonRefOf(body),
      variantIndex: decision.variantIndex,
      content: chosen.parsed,
    }) : null;

    recordUsage(chosen.usage, model, { ...detail, artifactId, durationMs: chosen.durationMs });
    return { content: chosen.parsed, variantId: artifactId ?? undefined };
  };

  return inFlight.run(`${keys.strictKey}:${decision.variantIndex}`, run);
}

/** Variant ids the client says it already holds. Sanitised: this is
 *  request-controlled, and it is only ever compared against ids read out of
 *  the pool, never queried with. */
function clientHeldVariantIds(body: Record<string, unknown>): string[] {
  const raw = body.excludeVariantIds ?? body.variantId;
  const list = Array.isArray(raw) ? raw : [raw];
  return list.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 64);
}

function dedupe(lines: string[]): string[] {
  return [...new Set(lines)];
}

/** How the pool is browsed by a human — the lesson this artifact belongs to.
 *  Not part of the key, so an imperfect value costs nothing but readability. */
function lessonRefOf(body: Record<string, unknown>): string {
  const scope = scopeKeyOf(body);
  if (scope) return scope;
  const id = typeof body.lessonId === "string" ? body.lessonId.trim() : "";
  if (id) return id;
  return typeof body.topic === "string" ? normalizeText(body.topic).slice(0, 200) : "";
}

/**
 * Hand the citations, and the variant's id, back with the artifact.
 *
 * The page numbers exist so a teacher can hold the generated worksheet against
 * the printed book; stopping them at the prompt would waste the only part of
 * retrieval a human can check. `variantId` is the handle the screen sends back
 * when the teacher presses regenerate, so the server knows which of the pool's
 * variants not to hand them again. `servedReason` says a cap turned this into a
 * pooled repeat. Additive — every existing field is untouched, and an ungrounded
 * generation is returned exactly as it was.
 *
 * Takes the whole `GenerateResult` rather than its fields one at a time: the
 * meta it attaches grows (this is the second field), and a positional parameter
 * per field means every one of the seven routes below has to be edited to pass
 * something it does not otherwise care about.
 */
function withMeta(result: GenerateResult, grounding: Grounding | null): unknown {
  const { content, variantId, servedReason } = result;
  if (typeof content !== "object" || content === null) return content;
  if (!grounding && !variantId && !servedReason) return content;
  return {
    ...content,
    ...(grounding ? { sources: grounding.sources } : {}),
    ...(variantId ? { variantId } : {}),
    ...(servedReason ? { servedReason } : {}),
  };
}

/**
 * AI live-mode-off and cap-exceeded are expected, user-facing states — not
 * server errors.
 *
 * Every one of them carries a `code`, matching evaluations.ts. The API answers
 * in English and the app is Arabic, so the code is the only thing the client can
 * translate from without matching on message text — and these three mean three
 * different things to a teacher ("wait a month", "we're switched off", "try
 * again"), which a single generic failure message flattens into one.
 *
 * Reaching the two cap branches here means the pool had nothing to fall back on
 * — generateContent serves a repeat when it can (see refusalFromCaps). So this
 * really is "there is nothing for you", not merely "you are capped".
 */
function respondAiError(err: unknown, res: Response, label: string): void {
  if (err instanceof AiLiveModeOffError) {
    res.status(503).json({ error: err.message, code: "live_mode_off" });
    return;
  }
  if (err instanceof AiUserQuotaExceededError) {
    res.status(429).json({ error: err.message, code: "user_quota_exceeded" });
    return;
  }
  if (err instanceof AiUserBusyError) {
    res.status(429).json({ error: err.message, code: "generation_in_flight" });
    return;
  }
  if (err instanceof AiBudgetExceededError) {
    res.status(429).json({ error: err.message, code: "budget_exceeded" });
    return;
  }
  if (err instanceof UnusableGenerationError) {
    // 502, not 500: the request was fine, the upstream reply was not. Naming
    // the missing fields is the point — a bare "generation failed" is how this
    // stayed invisible for as long as it did.
    logger.error({ kind: err.kind, missing: err.missing }, `${label} returned an unusable shape`);
    res.status(502).json({ error: err.message, missing: err.missing });
    return;
  }
  if (err instanceof ClaudeRefusalError) {
    // Also an upstream answer, not a bad request: the model declined. The
    // category is logged because educational content can trip a safeguard now
    // and then, and "generation failed" would hide which one.
    logger.warn({ category: err.category }, `${label} was declined by the model`);
    res.status(502).json({ error: err.message, code: "model_declined" });
    return;
  }
  logger.error({ err }, `${label} error`);
  res.status(500).json({ error: "AI generation failed. Please try again." });
}

// ─── Lesson Plan ─────────────────────────────────────────────────────────────
generateRouter.post("/generate/lesson-plan", async (req: AuthenticatedRequest, res) => {
  try {
    const isAr = req.body.language !== "english";
    const { body, grounding } = withGrounding(req.body, isAr);
    const prompt = isAr ? lessonPlanPromptAr(body) : lessonPlanPromptEn(body);
    const result = await generateContent({
      kind: "lesson-plan", systemPrompt: systemPrompt(isAr, { hasBookFigures: hasBookFigures(body) }), userPrompt: prompt,
      maxCompletionTokens: GENERATION_TOKENS, body, isAr, userId: req.user?.id,
    });
    res.json(withMeta(result, grounding));
  } catch (err) {
    respondAiError(err, res, "generate lesson-plan");
  }
});

// ─── Worksheet ────────────────────────────────────────────────────────────────
generateRouter.post("/generate/worksheet", async (req: AuthenticatedRequest, res) => {
  try {
    const isAr = req.body.language !== "english";
    // `remedial` is class-derived text: rebuilt here, and its presence makes the request private
    // (the key says so too — see generationKeys; this is the second lock, as for prompt-slides).
    const remedial = parseRemedial(req.body.remedial);
    const rawBody: Record<string, unknown> = { ...req.body };
    if (remedial.length > 0) { rawBody.remedial = remedial; rawBody.contextSource = "teacher"; }
    else delete rawBody.remedial;
    const { body, grounding } = withGrounding(rawBody, isAr);
    const prompt = isAr ? worksheetPromptAr(body) : worksheetPromptEn(body);
    const result = await generateContent({
      kind: "worksheet", systemPrompt: systemPrompt(isAr, { hasBookFigures: hasBookFigures(body) }), userPrompt: prompt,
      maxCompletionTokens: worksheetTokens(body), body, isAr, userId: req.user?.id,
    });
    res.json(withMeta(result, grounding));
  } catch (err) {
    respondAiError(err, res, "generate worksheet");
  }
});

// ─── Quiz ─────────────────────────────────────────────────────────────────────
generateRouter.post("/generate/quiz", async (req: AuthenticatedRequest, res) => {
  try {
    const isAr = req.body.language !== "english";
    const { body, grounding } = withGrounding(req.body, isAr);
    const prompt = isAr ? quizPromptAr(body) : quizPromptEn(body);
    const result = await generateContent({
      kind: "quiz", systemPrompt: systemPrompt(isAr, { hasBookFigures: hasBookFigures(body) }), userPrompt: prompt,
      maxCompletionTokens: quizTokens(body), body, isAr, userId: req.user?.id,
    });
    res.json(withMeta(result, grounding));
  } catch (err) {
    respondAiError(err, res, "generate quiz");
  }
});

// ─── Homework ─────────────────────────────────────────────────────────────────
generateRouter.post("/generate/homework", async (req: AuthenticatedRequest, res) => {
  try {
    const isAr = req.body.language !== "english";
    const { body, grounding } = withGrounding(req.body, isAr);
    const prompt = isAr ? worksheetPromptAr({ ...body, homework: true }) : worksheetPromptEn({ ...body, homework: true });
    // `homework: true` rides on the key body as well as the prompt — a homework
    // and a worksheet for one lesson are different artifacts, and the pool must
    // not hand one out for the other.
    const result = await generateContent({
      kind: "homework", systemPrompt: systemPrompt(isAr, { hasBookFigures: hasBookFigures(body) }), userPrompt: prompt,
      maxCompletionTokens: worksheetTokens(body), body: { ...body, homework: true }, isAr,
      userId: req.user?.id,
    });
    res.json(withMeta(result, grounding));
  } catch (err) {
    respondAiError(err, res, "generate homework");
  }
});

// ─── Activity ─────────────────────────────────────────────────────────────────
generateRouter.post("/generate/activity", async (req: AuthenticatedRequest, res) => {
  try {
    const isAr = req.body.language !== "english";
    const { body, grounding } = withGrounding(req.body, isAr);
    const prompt = isAr ? activityPromptAr(body) : activityPromptEn(body);
    const result = await generateContent({
      kind: "activity", systemPrompt: systemPrompt(isAr, { hasBookFigures: hasBookFigures(body) }), userPrompt: prompt,
      maxCompletionTokens: GENERATION_TOKENS, body, isAr, userId: req.user?.id,
    });
    res.json(withMeta(result, grounding));
  } catch (err) {
    respondAiError(err, res, "generate activity");
  }
});

// ─── Assessment method ────────────────────────────────────────────────────────
// One sheet in one of five assessment methods. The request is parsed (and
// refused with 400) before anything is spent, and `contextSource` is forced to
// "teacher" so nothing is pooled; a model reply that fails `validateSheet` is
// an `UnusableGenerationError` (502) and the app falls back on its own.
// No book figures: neither the screen nor the printed sheet shows one.
generateRouter.post("/generate/assessment-method", async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = parseAssessmentRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: "invalid_request", detail: parsed.error });
      return;
    }
    const isAr = parsed.value.language !== "english";
    const { body, grounding } = withGrounding({ ...req.body, ...parsed.value, contextSource: "teacher" }, isAr);
    const prompt = isAr ? assessmentMethodPromptAr(body) : assessmentMethodPromptEn(body);
    const result = await generateContent({
      kind: "assessment-method", systemPrompt: systemPrompt(isAr), userPrompt: prompt,
      maxCompletionTokens: GENERATION_TOKENS, body, isAr, userId: req.user?.id,
    });
    // `withMeta` only passes the content through, so the method id rides inside it.
    res.json(withMeta({ ...result, content: { ...(result.content as object), methodId: parsed.value.methodId } }, grounding));
  } catch (err) {
    respondAiError(err, res, "generate assessment method");
  }
});

// ─── Infographic ──────────────────────────────────────────────────────────────
// No book figures: the card has nowhere to place one.
generateRouter.post("/generate/infographic", async (req: AuthenticatedRequest, res) => {
  try {
    const isAr = req.body.language !== "english";
    const { body, grounding } = withGrounding(req.body, isAr);
    const prompt = isAr ? infographicPromptAr(body) : infographicPromptEn(body);
    const result = await generateContent({
      kind: "infographic", systemPrompt: systemPrompt(isAr), userPrompt: prompt,
      maxCompletionTokens: GENERATION_TOKENS, body, isAr, userId: req.user?.id,
    });
    res.json(withMeta(result, grounding));
  } catch (err) {
    respondAiError(err, res, "generate infographic");
  }
});


// ─── Classroom Activity route ─────────────────────────────────────────────────
// Every other route in this file is under /generate/*, which is exactly the
// prefix routes/index.ts scopes authMiddleware to. This one was registered
// bare, at /classroom-activity, so it never went through the guard — an
// unauthenticated, unlimited proxy onto the OpenAI account. Same failure
// shape as the roster/evaluations mount-order incident; see routes/index.ts.
generateRouter.post('/generate/classroom-activity', async (req: AuthenticatedRequest, res) => {
  // `!== 'english'`, like every other route: a request with no language is
  // Arabic, not English — Arabic is the product language.
  const isAr = (req.body as Record<string, unknown>).language !== 'english';
  const { body, grounding } = withGrounding(req.body as Record<string, unknown>, isAr);
  try {
    const prompt = classroomActivityPrompt(body, isAr);
    const result = await generateContent({
      kind: "classroom-activity", systemPrompt: systemPrompt(isAr, { hasBookFigures: hasBookFigures(body) }), userPrompt: prompt,
      maxCompletionTokens: GENERATION_TOKENS, body, isAr, userId: req.user?.id,
    });
    // Applied on the way out, to pooled and freshly generated decks alike —
    // what is stored is the model's own output, so a deck served from the pool
    // has to pass the same two filters the day it is served, not the day it
    // was made.
    //
    // The escape deck's unlock codes are the activity's only mechanic and the
    // app never validates them, so an unreadable or repeated digit ships as-is.
    // A no-op for every other activity type. See lib/escapeCodes.ts.
    const withCodes = normalizeEscapeCodes(result.content, isAr);
    // No live call runs a verifier over its own output, so any "verified"
    // fields a model invented are unearned. See stripUnearnedVerification.
    res.json(
      withMeta({ ...result, content: stripUnearnedVerification(withCodes) }, grounding),
    );
  } catch (err) {
    respondAiError(err, res, "generate classroom-activity");
  }
});

// ─── Lesson teaching (Slides Maker's explanation section) ─────────────────────
// Grounded and pooled like every curriculum route: the client sends the book
// context with `contextSource: 'curriculum'`, so one lesson's explanation is
// generated once and served to every teacher who builds that deck. See
// lib/lessonTeachingPrompt.ts for why this is its own call.
generateRouter.post('/generate/lesson-teaching', async (req: AuthenticatedRequest, res) => {
  const isAr = (req.body as Record<string, unknown>).language !== 'english';
  const { body, grounding } = withGrounding(req.body as Record<string, unknown>, isAr);
  try {
    const prompt = isAr ? lessonTeachingPromptAr(body) : lessonTeachingPromptEn(body);
    const result = await generateContent({
      kind: "lesson-teaching", systemPrompt: systemPrompt(isAr), userPrompt: prompt,
      maxCompletionTokens: GENERATION_TOKENS, body, isAr, userId: req.user?.id,
    });
    // `variantId` / `servedReason` say whether this was a fresh generation or a
    // pooled artifact served again (or one served because a cap refused), so
    // counting visuals per request does not count one artifact once per teacher.
    logger.info({
      visuals: teachingVisualCounts(result.content),
      variantId: result.variantId,
      servedReason: result.servedReason,
    }, "lesson-teaching visuals");
    res.json(withMeta(result, grounding));
  } catch (err) {
    respondAiError(err, res, "generate lesson-teaching");
  }
});

/**
 * Enforces the slide-count cap and decides what happens to `mediaPrompt`.
 *
 * `mediaPrompt` used to be an illustration brief for `gpt-image-1`, and this
 * function used to spend it here. It never once worked: production logged
 * `403 ... does not have access to model 'gpt-image-1'` on every attempt, the
 * blanket catch downgraded the slide to plain text, and the teacher got a deck
 * with no pictures and no explanation. `generateImageBuffer` also returns a
 * 0-byte Buffer on an empty `b64_json`, which would have uploaded cleanly and
 * handed back a live URL to a broken image.
 *
 * So the field now survives to the client, which feeds it to the Unsplash
 * lookup the older Slides Maker has used in production all along. Generating
 * images stays behind `AI_IMAGE_GENERATION=true` and is off until the OpenAI
 * organisation is verified; when it is enabled, the same `mediaPrompt` drives
 * it and the client's search is skipped because the slide already has a URL.
 */
function imageGenerationEnabled(): boolean {
  return process.env.AI_IMAGE_GENERATION === "true";
}

async function finalizePromptSlides(content: unknown, userId: string | null | undefined): Promise<unknown> {
  if (content === null || typeof content !== "object" || Array.isArray(content)) return content;
  const deck = content as Record<string, unknown>;
  const slides = deck.slides;
  if (!Array.isArray(slides)) return content;

  const truncated = slides.slice(0, MAX_PROMPT_SLIDES);
  if (!imageGenerationEnabled()) {
    // The common path today. `mediaPrompt` rides along untouched — stripping it
    // is what left the client with nothing to search for.
    return { ...deck, slides: truncated };
  }
  if (!isPublicR2Configured()) {
    // Previously silent: every media slide degraded with no log line at all,
    // which is indistinguishable from the model simply not asking for images.
    logger.error("prompt-slides image generation is on but R2_PUBLIC_BASE_URL is unset — skipping images");
    return { ...deck, slides: truncated };
  }

  // Images are paid calls too. They used to run past both caps unrecorded,
  // and once per teacher who joined the same in-flight deck.
  if (await refusalFromCaps(userId)) {
    logger.warn({ userId }, "prompt-slides images skipped — an AI cap refused");
    return { ...deck, slides: truncated };
  }

  let imagesUsed = 0;
  const finished = await Promise.all(truncated.map(async (raw) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const slide = raw as Record<string, unknown>;
    const mediaPrompt = typeof slide.mediaPrompt === "string" ? slide.mediaPrompt.trim() : "";
    if (!mediaPrompt || imagesUsed >= MAX_PROMPT_SLIDE_IMAGES) return slide;

    imagesUsed += 1;
    try {
      const buffer = await generateImageBuffer(mediaPrompt);
      recordImageUsage(1, "gpt-image-1", userId);
      // An empty `b64_json` yields a 0-byte Buffer that uploads happily and
      // serves a broken image forever. Refuse it here.
      if (!buffer?.length) throw new Error("image model returned an empty buffer");
      const key = `deck-images/${randomUUID()}.png`;
      await putPublicObject(key, buffer, "image/png");
      const url = publicUrl(key);
      if (!url) throw new Error("R2 public base URL not configured");
      return { ...slide, mediaUrl: url, mediaKind: "image" };
    } catch (err) {
      // `error`, not `warn`: a paid generation just lost a picture the model
      // asked for, and the teacher cannot tell. The slide keeps `mediaPrompt`
      // so the client's photo search can still cover it.
      logger.error({ err }, "prompt-slides image generation failed");
      return slide;
    }
  }));

  return { ...deck, slides: finished };
}

// ─── Prompt Slides route ───────────────────────────────────────────────────────
// The teacher's own free-text prompt IS the spec — there is no curriculum
// lesson to ground this in, unlike every other route here. The prompt is
// carried as `additionalContext` with `contextSource` forced to `'teacher'`
// *server-side*, ignoring anything the client sent for that field: this is
// what makes `generationKeys()` (lib/generationKey.ts) mark the request
// unshareable so it never touches the `ai_artifacts` pool. Skipping this would
// serve one teacher's prompt — and the deck built from it — verbatim to
// another teacher out of the shared pool. See CLAUDE.md: "A shared artifact
// makes every generator bug everybody's bug" — this route has no business
// being in that pool at all.
generateRouter.post('/generate/prompt-slides', async (req: AuthenticatedRequest, res) => {
  const reqBody = req.body as Record<string, unknown>;
  const isAr = reqBody.language !== 'english';
  const prompt = typeof reqBody.prompt === 'string' ? reqBody.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'prompt is required' });
    return;
  }
  const body: Record<string, unknown> = {
    ...reqBody,
    additionalContext: prompt,
    contextSource: 'teacher',
  };
  try {
    const userPrompt = (isAr ? promptSlidesPromptAr(body) : promptSlidesPromptEn(body))
      + classroomSetupClause(body, isAr);
    const result = await generateContent({
      kind: "prompt-slides", systemPrompt: systemPrompt(isAr), userPrompt,
      // A 10-20 slide Arabic deck carrying a teacher block per slide does not
      // fit the 8k every other route shares — and reasoning tokens bill against
      // the same ceiling, so the model was spending its budget thinking and
      // returning a short deck.
      maxCompletionTokens: PROMPT_SLIDES_TOKENS,
      model: getPromptSlidesModel(),
      body, isAr, userId: req.user?.id,
    });
    // `icon` and a chart `visual` are optional extras the model chose: keep the
    // ones this app can draw and delete the rest, before anything reads the deck.
    const finalized = sanitizeDeckStructure(await finalizePromptSlides(result.content, req.user?.id), {
      slideFigures: slideFigureKindsFor("prompt-slides", body),
    });
    // Quality bars we will not refuse a paid deck over, but do want to see —
    // a run of these in the logs means the prompt needs another pass.
    const shortfalls = deckShortfalls(finalized);
    if (shortfalls.length > 0) {
      logger.warn({ shortfalls, model: getPromptSlidesModel() }, "prompt-slides deck below quality bars");
    }
    // The prompt's own contract read back (option count, correctIndex, teacher
    // blocks, photo prompts). Log-only for the same reason as above.
    const deckIssues = checkDeck(finalized);
    if (deckIssues.length > 0) {
      logger.warn({ deckIssues, model: getPromptSlidesModel() }, "prompt-slides deck broke its prompt contract");
    }
    // Every deck, not only a bad one: these are the baseline any prompt change
    // is measured against (see deckEngagement.ts).
    logger.info({ engagement: deckEngagement(finalized), model: getPromptSlidesModel() }, "prompt-slides deck engagement");
    res.json(
      withMeta({ ...result, content: stripUnearnedVerification(finalized) }, null),
    );
  } catch (err) {
    respondAiError(err, res, "generate prompt-slides");
  }
});


/**
 * The clarifying round that runs before a deck is generated.
 *
 * Deliberately NOT routed through `generateContent`: there is no artifact here
 * to pool, version or retire — just two or three throwaway questions. It runs
 * on the nano chat model with an 800-token ceiling, so it is noise against the
 * budget, but it still sits inside the same live-mode/budget/quota guards and
 * still records its spend.
 *
 * Answers "no questions" as an empty list rather than an error, and the client
 * treats every failure the same way, because a teacher waiting on a deck should
 * never be blocked by an optional question.
 */
generateRouter.post('/generate/prompt-slides/questions', async (req: AuthenticatedRequest, res) => {
  const reqBody = req.body as Record<string, unknown>;
  const isAr = reqBody.language !== 'english';
  const prompt = typeof reqBody.prompt === 'string' ? reqBody.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'prompt is required' });
    return;
  }
  try {
    assertLiveModeEnabled();
    await assertUserQuotaAvailable(req.user?.id);
    assertBudgetAvailable();

    const body = { ...reqBody, prompt };
    const completion = await completeAi({
      model: getChatModel(),
      maxTokens: QUESTIONS_TOKENS,
      messages: [
        { role: "system", content: systemPrompt(isAr) },
        { role: "user", content: isAr ? questionsPromptAr(body) : questionsPromptEn(body) },
      ],
    });
    // The model that answered: after a dead key on the first provider, the other one.
    recordUsage(completion.usage, completion.model, {
      kind: "prompt-slides-questions", promptVersion: PROMPT_VERSION,
      userId: req.user?.id, artifactId: null,
    });

    let questions: ReturnType<typeof parseQuestions> = [];
    try {
      questions = parseQuestions(extractJSON(completion.text ?? "{}"));
    } catch {
      // Unparseable means no questions, not an error — see this route's header.
      questions = [];
    }
    res.json({ questions });
  } catch (err) {
    respondAiError(err, res, "generate prompt-slides questions");
  }
});


/**
 * «حلّ مسألة» on the whiteboard: one problem in, a worked solution out, with the
 * FINAL ANSWER checked by SymPy when the problem is one of the verifiable kinds.
 *
 * Deliberately NOT routed through `generateContent`. A teacher's own problem
 * has no business in the shared `ai_artifacts` pool, so there is nothing to
 * pool, version or retire and no `contextSource` to force — the same reasoning
 * as the clarifying-questions route. It still sits inside every guard: live
 * mode, both spend caps (re-checked before the retry, which is a second paid
 * call) and the per-user slot, and every completion records its spend.
 *
 * The pipeline (`lib/solveProblem.ts`) decides what may be called verified; this
 * route only wires the real model and the real verifier into it.
 */
generateRouter.post('/generate/solve', async (req: AuthenticatedRequest, res) => {
  const reqBody = (req.body ?? {}) as Record<string, unknown>;
  const isAr = reqBody.language !== 'english';
  const problem = cleanSolutionText(reqBody.problem, SOLUTION_LIMITS.problem);
  if (!problem) {
    res.status(400).json({
      error: `problem is required (1-${SOLUTION_LIMITS.problem} characters)`,
      code: 'bad_problem',
    });
    return;
  }
  const userId = req.user?.id;
  try {
    assertLiveModeEnabled();
    const model = getGenerationModel();
    const detail = { kind: 'solve', promptVersion: PROMPT_VERSION, userId };
    const outcome = await solveProblem(problem, isAr, {
      complete: async (userPrompt) => {
        const refusal = await refusalFromCaps(userId);
        if (refusal) throw refusal.error;
        // Not pooled, so the fallback is just this one call; `answeredBy` is what
        // spend is recorded against once the other provider has answered it.
        let answeredBy = model;
        const done = await withProviderFallback(
          model,
          (m) => {
            answeredBy = m;
            return completeOnce({
              kind: 'solve', model: m, systemPrompt: solveSystemPrompt(isAr), userPrompt,
              maxCompletionTokens: SOLVE_TOKENS, detail,
            });
          },
          { kind: 'solve', userId },
        );
        recordUsage(done.usage, answeredBy, { ...detail, artifactId: null, durationMs: done.durationMs });
        return done.parsed;
      },
      relate: relateAnswerKey,
    });
    if (!outcome.ok) {
      res.status(422).json({ error: 'The problem could not be solved with confidence.', code: 'no_solution' });
      return;
    }
    res.json(outcome.result);
  } catch (err) {
    respondAiError(err, res, 'generate solve');
  }
});

/**
 * Report a pooled artifact as wrong.
 *
 * Unlike a straight retirement, this does NOT pull the artifact out of the
 * pool by itself — it queues a report for a `system_admin` to approve (see
 * `routes/moderation.ts`'s `/moderation/artifact-reports*`), and every other
 * teacher asking for the same key keeps being served it until then. Only the
 * *reporting* teacher gets an immediate personal replacement, via the
 * client's `onRegenerate()` call after this responds.
 *
 * Open to any authenticated teacher — same reasoning as before: the person
 * holding the bad paper is the one who knows it is bad. What changed is who
 * acts on that claim, not who may raise it.
 *
 * Under /generate/* so it inherits the auth guard the classroom-activity
 * route once escaped by being mounted bare — see the note above that route.
 */
generateRouter.post("/generate/variants/:id/retire", async (req: AuthenticatedRequest, res) => {
  // Express types this as `string | string[]`; a repeated :id would otherwise
  // reach a uuid comparison as an array.
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (typeof id !== "string" || !id) {
    res.status(404).json({ error: "No pooled variant to report." });
    return;
  }
  // Optional, and never a reason to refuse a report.
  const reason = normalizeReportReason((req.body as { reason?: unknown } | undefined)?.reason);
  const outcome = await reportVariant({ artifactId: id, reporterUserId: req.user!.id, reason });
  if (!outcome.ok) {
    // 404 for "no such variant" and for "already retired" alike: both mean
    // there is nothing left in the pool to report, which is what the caller
    // wanted, and telling the two apart says which ids exist.
    res.status(404).json({ error: "No pooled variant to report.", alreadyRetired: true });
    return;
  }
  if (outcome.duplicate) {
    // Already on the admins' queue from this teacher — nothing new to tell them.
    res.json({ reported: true });
    return;
  }
  logger.warn(
    { artifactId: id, reportId: outcome.reportId, userId: req.user?.id },
    "pooled artifact reported by a teacher",
  );
  // An admin's own report (the prefill script retiring explanations it then
  // approves in the same second) would only email and push the admins about
  // something one of them just did — 8 such mails on 2026-10-18.
  if (req.user!.role !== "system_admin") {
    notifyAdminsOfArtifactReport({ kind: outcome.kind, lessonRef: outcome.lessonRef, reason }).catch((err) =>
      logger.error({ err, artifactId: id }, "admin artifact-report notification failed"),
    );
  }
  res.json({ reported: true });
});

export default generateRouter;
