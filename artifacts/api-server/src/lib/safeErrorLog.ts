/**
 * What may be logged about a failed school query. A Drizzle error's message carries `params: …`, which for the
 * appraisal and review routes means ratings, notes and comments, and the error log keeps `err.message`. So a
 * failure is logged by its name, its driver code and the label of the call, never its message.
 */
export function safeErrorFields(err: unknown): { errName: string; code?: string } {
  const name = err instanceof Error ? err.name : typeof err;
  const out: { errName: string; code?: string } = { errName: name };
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = e?.cause?.code ?? e?.code;
  if (typeof code === "string" || typeof code === "number") out.code = String(code);
  return out;
}
