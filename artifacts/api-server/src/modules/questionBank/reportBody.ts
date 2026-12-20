/**
 * Reads the body of `POST /question-bank/questions/:id/report`. Pure, so the shapes are unit-tested.
 * Only `reason` is read; nothing else a client sends is looked at.
 */
export const REASON_MAX = 500;

export type ParsedReport =
  | { ok: true; value: { reason: string } }
  | { ok: false; code: "invalid_reason"; error: string };

const bad = (error: string): ParsedReport => ({ ok: false, code: "invalid_reason", error });

export function parseReportBody(body: unknown): ParsedReport {
  if (body === undefined || body === null) return { ok: true, value: { reason: "" } };
  if (typeof body !== "object" || Array.isArray(body)) return bad("Body must be an object");
  const raw = (body as Record<string, unknown>)["reason"];
  if (raw === undefined) return { ok: true, value: { reason: "" } };
  if (typeof raw !== "string") return bad("reason must be a string");
  const reason = raw.trim();
  if (reason.length > REASON_MAX) return bad(`reason is at most ${REASON_MAX} characters`);
  return { ok: true, value: { reason } };
}
