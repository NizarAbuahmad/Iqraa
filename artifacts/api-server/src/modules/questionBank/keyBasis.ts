/**
 * What a bank save may claim about its answer key, and the text its stem hash is built from.
 *
 * Pure on purpose (no DB import) so the rule is unit-tested. The security rule: a client can
 * never yield 'verified' (or 'computed'). Those come only from what the server itself stored on
 * the caller's OWN evaluation question — a verifier result, or the book's own status. 'book-key'
 * and 'admin_approved_ai' are produced here only as the carried basis of an unedited copy of a bank
 * row that already had it (`keyBasisForBankCopy`); a client never yields them.
 */
import { createHash } from "node:crypto";
import type { QuestionType } from "@workspace/db";
import { canonical, studentVisual } from "../assessment/questionVisual.ts";
import { normalizeStem, stemHash } from "./stemHash.ts";

export type SaveKeyBasis = "verified" | "computed" | "book-key" | "admin_approved_ai" | "ai_unchecked" | "teacher";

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

/** Did the bank put this evaluation question there (`bankRowToEvaluationValues` stamps `generator`)? */
export function isBankCopy(aiMetadata: Record<string, unknown> | null | undefined): boolean {
  const g = aiMetadata?.["generator"];
  return g === "bank" || g === "bank_edited" || g === "book";
}

/**
 * The key basis of a teacher's copy of a bank row. A copy is stored with `source: "teacher"`, which on
 * its own would read as «written by a person» — false for a model's question. So the basis comes from
 * the bank row it was copied from: carried only while the copy still has that row's identity (the same
 * stem hash, so nobody changed what the key was checked against), otherwise `ai_unchecked`. Never upgraded.
 * A teacher's own row stays `teacher`.
 */
export function keyBasisForBankCopy(
  source: { keyBasis: string; stemHash: string } | null,
  copyStemHash: string,
): SaveKeyBasis {
  if (!source) return "ai_unchecked";
  if (source.keyBasis === "teacher") return "teacher";
  const carried = ["verified", "computed", "book-key", "admin_approved_ai"] as const;
  const basis = carried.find(b => b === source.keyBasis);
  return basis && source.stemHash === copyStemHash ? basis : "ai_unchecked";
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

/**
 * A teacher's bank row's identity (`stem_hash`): the normalised stem, and the drawing when the
 * question carries one the figure gate accepts. Two figure questions often share one stock stem
 * («ما العدد المجهول؟»), and they are different questions with different keys. With no drawing it
 * is exactly `stemHash(stemText(...))`, which the catalog seed (`fromBookItem.ts`) uses, so rows
 * without a drawing keep their identity.
 */
export function questionIdentityHash(type: QuestionType, body: Record<string, unknown>): string {
  const stem = stemText(type, body);
  const visual = studentVisual(body);
  if (!visual) return stemHash(stem);
  return createHash("sha256").update(`${normalizeStem(stem)}\u0000visual:${canonical(visual)}`).digest("hex");
}
