/**
 * What a bank save may claim about its answer key, and the text its stem hash is built from.
 *
 * Pure on purpose (no DB import) so the rule is unit-tested. The security rule: a client can
 * never yield 'verified' (or 'computed'). Those come only from what the server itself stored on
 * the caller's OWN evaluation question — a verifier result, or the book's own status. 'book-key'
 * and 'admin_approved_ai' are never produced here; an admin sets the latter (PR 3).
 */
import type { QuestionType } from "@workspace/db";

export type SaveKeyBasis = "verified" | "computed" | "ai_unchecked" | "teacher";

export type KeyBasisSource =
  | { kind: "client"; origin: "typed" | "saved_from_paper" }
  | {
      kind: "evaluation_question";
      source: "ai" | "teacher" | "ai_edited";
      verification: { verified?: unknown; code?: unknown } | null;
      aiMetadata: Record<string, unknown> | null;
    };

export function keyBasisForSave(src: KeyBasisSource): SaveKeyBasis {
  if (src.kind === "client") {
    // Typed by the teacher who saves it, or a paper's question the server cannot vouch for.
    return src.origin === "typed" ? "teacher" : "ai_unchecked";
  }
  if (src.source === "teacher") return "teacher";
  // An edited question's key is no longer what the generator or verifier saw.
  if (src.source !== "ai") return "ai_unchecked";
  const meta = src.aiMetadata;
  if (meta && meta["generator"] === "book" && meta["bookStatus"] === "computed") return "computed";
  const v = src.verification;
  if (v && v.verified === true && v.code === "verified") return "verified";
  return "ai_unchecked";
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const textsOf = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map(x => (x && typeof x === "object" ? str((x as Record<string, unknown>)["text"]) : "")).filter(Boolean)
    : [];

/** The text a question's identity (stem hash) is taken from. */
export function stemText(type: QuestionType, body: Record<string, unknown>): string {
  switch (type) {
    case "multiple_choice":
      return str(body["stem"]);
    case "true_false":
      return str(body["statement"]);
    case "fill_blank":
      return str(body["template"]);
    case "matching":
      return [...textsOf(body["left"]), ...textsOf(body["right"])].join("|");
    case "problem_solving":
      return [str(body["prompt"]), str(body["scenario"])].filter(Boolean).join("\n");
    default:
      return str(body["prompt"]);
  }
}
