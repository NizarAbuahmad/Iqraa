/**
 * The switch and the daily spend ceiling for answer diagnosis.
 *
 * `DIAGNOSE_ENABLED` is read per request and is off unless it is exactly
 * "true" (as BOOK_ITEMS_LIVE is), so the AI part can be switched on after the
 * output has been read. `DIAGNOSE_BUDGET_USD_DAILY` (default 1, 0 switches the
 * AI part off) bounds what a retry loop or an eager class could spend in a day.
 * It does not exclude diagnosis from AI_BUDGET_USD: recordUsage adds every
 * answer to the same month-to-date total.
 *
 * The gate is the site assistant's, whose header explains why the total is read
 * from the database (up to 20 Cloud Run instances) and why an unreadable total
 * closes it. Here that costs a teacher one suggestion, never their tally.
 *
 * Both variables are plain env, set on the service by hand. Neither is a
 * secret and neither belongs in deploy.yml.
 */
import { createSiteAskSpendGate, readKindSpendLast24hUsd } from "./siteAskBudget.ts";
import { getPersistenceFailure } from "./aiUsageLog.ts";

/** The ai_generations.kind of a diagnosis; the daily cap sums over it. */
export const DIAGNOSE_KIND = "diagnose";
export const DIAGNOSE_DEFAULT_DAILY_CAP_USD = 1;

export function isDiagnoseEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env["DIAGNOSE_ENABLED"] === "true";
}

export function getDiagnoseDailyCapUsd(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return DIAGNOSE_DEFAULT_DAILY_CAP_USD;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DIAGNOSE_DEFAULT_DAILY_CAP_USD;
}

export function createDiagnoseSpendGate(
  overrides: {
    read?: () => Promise<number | null>;
    ledgerHealthy?: () => boolean;
    capUsd?: () => number;
  } = {},
) {
  return createSiteAskSpendGate({
    read: overrides.read ?? (() => readKindSpendLast24hUsd(DIAGNOSE_KIND)),
    capUsd: overrides.capUsd ?? (() => getDiagnoseDailyCapUsd(process.env["DIAGNOSE_BUDGET_USD_DAILY"])),
    ledgerHealthy: overrides.ledgerHealthy ?? (() => getPersistenceFailure() !== "insert"),
  });
}
