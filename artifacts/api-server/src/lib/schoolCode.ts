/**
 * A school's join code (spec 2026-12-04-school-manager-design.md §1). Shared in a
 * staff WhatsApp group and typed on a phone, so it uses the share-code alphabet
 * (no I, L, O, 0, 1) and forgives case, spaces and dashes. It does not expire; a
 * manager replaces it when it leaks.
 */
import crypto from "node:crypto";
import { SHARE_CODE_ALPHABET } from "./shareCodeAlphabet.ts";

export const SCHOOL_CODE_LENGTH = 8;

export function generateSchoolCode(): string {
  return Array.from({ length: SCHOOL_CODE_LENGTH }, () =>
    SHARE_CODE_ALPHABET[crypto.randomInt(SHARE_CODE_ALPHABET.length)],
  ).join("");
}

const CODE_RE = new RegExp(`^[${SHARE_CODE_ALPHABET}]{${SCHOOL_CODE_LENGTH}}$`);

/** Upper-cased, spaces and dashes removed; null unless it is exactly a code. */
export function normalizeSchoolCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.replace(/[\s-]/g, "").toUpperCase();
  return CODE_RE.test(code) ? code : null;
}
