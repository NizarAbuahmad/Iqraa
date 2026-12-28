/**
 * An admin's answer to a «اقترح ميزة» idea (PATCH /feedback/:id), kept pure so it
 * can be tested without a database.
 *
 * Two things in one body: a status (`received` is where every idea starts) and a
 * short free-text reply. Either may be sent alone. A reply over the cap is refused
 * rather than cut: it is the admin's own words, and a cut sentence says something
 * they did not mean.
 *
 * The banned wording is the product's (CLAUDE.md «Product wording»). The list in
 * artifacts/mobile/services/__tests__/i18nTerminology.test.ts is local to that
 * test and cannot be imported here, so this is a short copy of the terms that matter
 * in a sentence an admin types. A reply is a note, not app copy, so that test does
 * not cover it; if the two lists drift, this one is the one that guards replies.
 */
export const IDEA_STATUSES = ["received", "planned", "built", "not_now"] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];

export const IDEA_REPLY_MAX = 300;

/** Each term with what to write instead; the error names the term. */
const BANNED: ReadonlyArray<{ term: string; use: string }> = [
  { term: "طلاب", use: "طلبة" },
  { term: "اقرأ", use: "اقرَأ (the verb) or إقرأ (the brand)" },
  { term: "Iqraa", use: "Iqrra" },
  { term: "IQRA", use: "Iqrra" },
];

export function isIdeaStatus(v: unknown): v is IdeaStatus {
  return typeof v === "string" && (IDEA_STATUSES as readonly string[]).includes(v);
}

export function parseIdeaReply(
  body: unknown,
): { ok: true; value: { status?: IdeaStatus; reply?: string } } | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const value: { status?: IdeaStatus; reply?: string } = {};
  if (b.status !== undefined) {
    if (!isIdeaStatus(b.status)) return { ok: false, error: `status must be one of ${IDEA_STATUSES.join(", ")}` };
    value.status = b.status;
  }
  if (b.reply !== undefined) {
    if (typeof b.reply !== "string") return { ok: false, error: "reply must be text" };
    const reply = b.reply.trim();
    if ([...reply].length > IDEA_REPLY_MAX) return { ok: false, error: `reply is longer than ${IDEA_REPLY_MAX} characters` };
    const hit = BANNED.find(({ term }) => reply.includes(term));
    if (hit) return { ok: false, error: `reply contains "${hit.term}"; write ${hit.use} instead` };
    value.reply = reply;
  }
  if (value.status === undefined && value.reply === undefined) {
    return { ok: false, error: "send a status or a reply" };
  }
  return { ok: true, value };
}

/** Whether applying `v` to the stored row would change anything; an unchanged PATCH writes nothing and pushes nothing. */
export function ideaReplyChanged(
  existing: { status: string; reply: string },
  v: { status?: IdeaStatus; reply?: string },
): boolean {
  return (v.status !== undefined && v.status !== existing.status) || (v.reply !== undefined && v.reply !== existing.reply);
}
