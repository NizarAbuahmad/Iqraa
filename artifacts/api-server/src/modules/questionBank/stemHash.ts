import { createHash } from "node:crypto";

/** Lower-case, collapse whitespace; digits and operators are kept ("same sentence, different numbers" is a different question). */
export function normalizeStem(stem: string): string {
  return stem.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
}

export function stemHash(stem: string): string {
  return createHash("sha256").update(normalizeStem(stem)).digest("hex");
}
