/**
 * One objective's answer diagnosis, from a tally to a labelled suggestion.
 *
 * Everything that talks to the outside is injected (the model, the flag, the
 * live-AI check, the daily cap), so the rules are tested without a database or
 * a key. The order is the point: the cheap, certain exits come first, and the
 * model is called only when a pattern exists, every gate is open and nothing
 * fresh is cached.
 *
 * Counts are never taken from the model. Its text is merged onto the tally by
 * question id (`parseDiagnosis` drops anything it was not sent), so the worst a
 * bad reply can do is leave a question without a suggestion.
 */
import { createHash } from "node:crypto";
import { flaggedFor, type ClassTally, type QuestionTally } from "./distractors.ts";
import {
  buildDiagnoseMessages,
  DIAGNOSE_PROMPT_VERSION,
  extractJsonObject,
  parseDiagnosis,
  type QuestionDiagnosis,
} from "../../lib/diagnosePrompts.ts";

export type UnavailableReason =
  | "too_few_papers"
  | "no_pattern"
  | "disabled"
  | "live_ai_off"
  | "daily_cap"
  | "failed"
  | "bad_reply";

export interface DiagnosedQuestion extends QuestionTally {
  diagnosis: QuestionDiagnosis | null;
}

export type DiagnoseResult =
  | {
      status: "ok";
      questions: DiagnosedQuestion[];
      promptVersion: string;
      model: string;
      generatedBy: "ai";
      cached: boolean;
    }
  | { status: "unavailable"; reason: UnavailableReason; questions: QuestionTally[]; cause?: unknown };

export interface DiagnoseCache {
  get(key: string): { questions: DiagnosedQuestion[]; model: string } | undefined;
  set(key: string, value: { questions: DiagnosedQuestion[]; model: string }): void;
}

/**
 * In-memory and per instance, which is the right size for it: it only has to
 * make a second tap on the same screen free. A newly marked paper changes the
 * tally and so the key, which is how a stale suggestion is kept from outliving
 * the data under it.
 */
export function createDiagnoseCache(
  now: () => number = Date.now,
  ttlMs: number = 10 * 60_000,
  max: number = 200,
): DiagnoseCache {
  const store = new Map<string, { at: number; questions: DiagnosedQuestion[]; model: string }>();
  return {
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (now() - hit.at > ttlMs) {
        store.delete(key);
        return undefined;
      }
      return { questions: hit.questions, model: hit.model };
    },
    set(key, value) {
      if (store.size >= max) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
      store.set(key, { at: now(), ...value });
    },
  };
}

export interface DiagnoseDeps {
  enabled(): boolean;
  liveOn(): boolean;
  capOpen(): Promise<boolean>;
  complete(messages: { system: string; user: string }): Promise<{ text: string | null; model: string }>;
  cache?: DiagnoseCache;
}

export interface DiagnoseArgs {
  evaluationId: string;
  objectiveId: string;
  lang: "ar" | "en";
  objectiveTitle: string;
  gradeId: string;
  subjectId: string;
  tally: ClassTally;
}

/**
 * Everything that shapes the prompt or the returned object goes in: the cached
 * value is built over all of the objective's tallies, not only the flagged
 * ones, so a change to any question, or to the wording sent, must miss.
 */
function cacheKey(args: DiagnoseArgs, tallies: readonly QuestionTally[]): string {
  const material = JSON.stringify([
    args.evaluationId,
    args.objectiveId,
    args.lang,
    args.objectiveTitle,
    args.gradeId,
    args.subjectId,
    args.tally.classPapers,
    args.tally.classBigEnough,
    tallies,
  ]);
  return createHash("sha256").update(material).digest("hex");
}

export async function diagnoseObjective(args: DiagnoseArgs, deps: DiagnoseDeps): Promise<DiagnoseResult> {
  const tallies = args.tally.byObjective[args.objectiveId] ?? [];
  const unavailable = (reason: UnavailableReason, cause?: unknown): DiagnoseResult => ({
    status: "unavailable",
    reason,
    questions: tallies,
    ...(cause === undefined ? {} : { cause }),
  });

  if (!args.tally.classBigEnough) return unavailable("too_few_papers");
  const flagged = flaggedFor(tallies);
  if (flagged.length === 0) return unavailable("no_pattern");
  if (!deps.enabled()) return unavailable("disabled");
  if (!deps.liveOn()) return unavailable("live_ai_off");

  const withText = (byId: Map<string, QuestionDiagnosis>): DiagnosedQuestion[] =>
    tallies.map(q => ({ ...q, diagnosis: byId.get(q.questionId) ?? null }));

  const key = cacheKey(args, tallies);
  const hit = deps.cache?.get(key);
  if (hit) {
    return {
      status: "ok",
      questions: structuredClone(hit.questions),
      promptVersion: DIAGNOSE_PROMPT_VERSION,
      model: hit.model,
      generatedBy: "ai",
      cached: true,
    };
  }

  if (!(await deps.capOpen())) return unavailable("daily_cap");

  const messages = buildDiagnoseMessages({
    lang: args.lang,
    objectiveTitle: args.objectiveTitle,
    gradeId: args.gradeId,
    subjectId: args.subjectId,
    questions: flagged.map(q => ({
      questionId: q.questionId,
      stem: q.stem,
      options: q.options.map(o => ({ id: o.id, text: o.text, count: o.count })),
      keyOptionIds: q.options.filter(o => o.isKey).map(o => o.id),
      topDistractorId: q.topDistractor!.id,
      sat: q.sat,
    })),
  });

  let completion: { text: string | null; model: string };
  try {
    completion = await deps.complete(messages);
  } catch (err) {
    return unavailable("failed", err);
  }

  const parsed = parseDiagnosis(
    extractJsonObject(completion.text),
    flagged.map(q => q.questionId),
  );
  if (parsed.length === 0) return unavailable("bad_reply");

  const questions = withText(new Map(parsed.map(d => [d.questionId, d])));
  deps.cache?.set(key, { questions: structuredClone(questions), model: completion.model });
  return {
    status: "ok",
    questions,
    promptVersion: DIAGNOSE_PROMPT_VERSION,
    model: completion.model,
    generatedBy: "ai",
    cached: false,
  };
}
