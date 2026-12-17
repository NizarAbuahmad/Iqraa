/**
 * What the diagnose route sends to the client, decided in one place.
 *
 * `diagnoseObjective` returns a `cause` on its unavailable result, for the
 * server's log. It may be an Error carrying a provider message, a key fragment
 * or a request id, so it must never reach the JSON: the client gets the status,
 * the reason and the tally, and nothing else. The result is never spread into
 * the body, and the model's raw text is never part of any result.
 */
import {
  AiBudgetExceededError,
  AiLiveModeOffError,
  AiUserQuotaExceededError,
} from "../../lib/aiBudget.ts";
import type { DiagnoseResult } from "./diagnose.ts";

export interface DiagnoseReply {
  httpStatus: number;
  body: Record<string, unknown>;
  /** For the server's log only; never put this in a response. */
  logCause?: unknown;
}

export function diagnoseReply(result: DiagnoseResult): DiagnoseReply {
  if (result.status !== "unavailable") {
    return {
      httpStatus: 200,
      body: {
        status: result.status,
        questions: result.questions,
        promptVersion: result.promptVersion,
        model: result.model,
        generatedBy: result.generatedBy,
        cached: result.cached,
      },
    };
  }
  const cause = result.cause;
  if (cause instanceof AiUserQuotaExceededError) {
    return { httpStatus: 429, body: { error: cause.message, code: "user_quota_exceeded" } };
  }
  if (cause instanceof AiBudgetExceededError) {
    return { httpStatus: 429, body: { error: cause.message, code: "budget_exceeded" } };
  }
  if (cause instanceof AiLiveModeOffError) {
    return { httpStatus: 503, body: { error: cause.message, code: "live_mode_off" } };
  }
  return {
    httpStatus: 200,
    body: { status: result.status, reason: result.reason, questions: result.questions },
    ...(cause === undefined ? {} : { logCause: cause }),
  };
}
