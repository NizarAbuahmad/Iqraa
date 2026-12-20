/**
 * Decisions behind «بلّغ عن مشكلة» on a catalog question, kept pure so they can be tested without React Native.
 * The screen holds the sent set for one visit only; it is never persisted.
 */

/** The API's own cap on a report's reason. */
export const REPORT_REASON_MAX = 500;

export function capReason(text: string): string {
  return text.length > REPORT_REASON_MAX ? text.slice(0, REPORT_REASON_MAX) : text;
}

/** The sent set with `id` added; the old set is left alone so React sees a new value. */
export function markReported(sent: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(sent);
  next.add(id);
  return next;
}

/** `gone`: the question left the bank (404), so reload the list. `retry`: anything else, keep the modal open. */
export function classifyReportError(e: unknown): 'gone' | 'retry' {
  const status = (e as { status?: unknown } | null | undefined)?.status;
  return status === 404 ? 'gone' : 'retry';
}
