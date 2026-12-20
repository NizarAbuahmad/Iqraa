/**
 * Pure parsers and labels for the question-bank approval routes in `routes/moderation.ts`.
 * No database import, so `node --test` loads it.
 */
import { getLessonById, getUnitById } from "@workspace/curriculum";
import { isUuid } from "./writeBody.ts";

export const ADMIN_IDS_MAX = 200;

/** `{ ids: uuid[1..200] }`, lower-cased and de-duplicated; anything else is null. */
export function parseIdsBody(body: unknown): string[] | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const ids = (body as Record<string, unknown>)["ids"];
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > ADMIN_IDS_MAX) return null;
  if (!ids.every(isUuid)) return null;
  return [...new Set(ids.map(i => i.toLowerCase()))];
}

export interface DraftsQuery {
  status: "draft" | "approved";
  subject: "math" | "chem" | null;
  lessonId: string | null;
  limit: number;
  offset: number;
}

/** Grade 10 maths and chemistry lesson ids; other grades carry a `g{n}` segment (`kbl-g9-…`). */
export const SUBJECT_PREFIX: Record<"math" | "chem", string> = { math: "kbl-math-", chem: "kbl-chem-" };

export function subjectOf(lessonId: string): "math" | "chem" | null {
  if (lessonId.startsWith(SUBJECT_PREFIX.math)) return "math";
  if (lessonId.startsWith(SUBJECT_PREFIX.chem)) return "chem";
  return null;
}

const one = (v: unknown): string | undefined | null =>
  v === undefined ? undefined : typeof v === "string" ? v : null; // an array or object is an error, not "the first"

export function parseDraftsQuery(q: Record<string, unknown>): { ok: true; value: DraftsQuery } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const statusRaw = one(q["status"]);
  const status = statusRaw === undefined ? "draft" : statusRaw;
  if (status !== "draft" && status !== "approved") return fail("status must be draft or approved");
  const subjectRaw = one(q["subject"]);
  if (subjectRaw === null || (subjectRaw !== undefined && subjectRaw !== "math" && subjectRaw !== "chem")) {
    return fail("subject must be math or chem");
  }
  const lessonRaw = one(q["lessonId"]);
  if (lessonRaw === null || (lessonRaw !== undefined && !lessonRaw.startsWith("kbl-"))) return fail("lessonId must start with kbl-");
  const whole = (raw: unknown, name: string, min: number, max: number, dflt: number): number | string => {
    const v = one(raw);
    if (v === undefined) return dflt;
    if (v === null || !/^\d+$/.test(v)) return `${name} must be a whole number`;
    const n = Number(v);
    return n < min || n > max ? `${name} must be from ${min} to ${max}` : n;
  };
  const limit = whole(q["limit"], "limit", 1, 200, 50);
  if (typeof limit === "string") return fail(limit);
  const offset = whole(q["offset"], "offset", 0, 1_000_000, 0);
  if (typeof offset === "string") return fail(offset);
  return {
    ok: true,
    value: { status, subject: subjectRaw ?? null, lessonId: lessonRaw ?? null, limit, offset },
  };
}

export type ReportStatus = "open" | "approved" | "dismissed";
export interface ReportsQuery { status: ReportStatus; limit: number; offset: number }

/** `?status=open|approved|dismissed&limit=&offset=`. The limit is clamped to 1..200; anything but a plain string is an error. */
export function parseReportsQuery(q: Record<string, unknown>): { ok: true; value: ReportsQuery } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const statusRaw = one(q["status"]);
  const status = statusRaw === undefined ? "open" : statusRaw;
  if (status !== "open" && status !== "approved" && status !== "dismissed") return fail("status must be open, approved or dismissed");
  const limitRaw = one(q["limit"]);
  if (limitRaw === null || (limitRaw !== undefined && !/^\d+$/.test(limitRaw))) return fail("limit must be a whole number");
  const offsetRaw = one(q["offset"]);
  if (offsetRaw === null || (offsetRaw !== undefined && !/^\d+$/.test(offsetRaw))) return fail("offset must be a whole number");
  const limit = limitRaw === undefined ? 50 : Math.min(200, Math.max(1, Number(limitRaw)));
  const offset = offsetRaw === undefined ? 0 : Math.min(1_000_000, Number(offsetRaw));
  return { ok: true, value: { status, limit, offset } };
}

/** `{ outcome: 'approved' | 'dismissed' }`; anything else is null. */
export function parseResolveBody(body: unknown): "approved" | "dismissed" | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const outcome = (body as Record<string, unknown>)["outcome"];
  return outcome === "approved" || outcome === "dismissed" ? outcome : null;
}

/** Lesson and unit titles read from the catalog by id; null for an id it does not hold. */
export function lessonLabelOf(lessonId: string): { ar: string; en: string; unitAr: string; unitEn: string } | null {
  const lesson = getLessonById(lessonId);
  if (!lesson) return null;
  const unit = getUnitById(lesson.unitId);
  return { ar: lesson.titleAr, en: lesson.title, unitAr: unit?.nameAr ?? "", unitEn: unit?.name ?? "" };
}

/** The grounding verdict the batch stored under `verification.grounding`, or null (a book row has none). */
export function groundingOf(verification: unknown): { status: "supported" | "weak" | "uncheckable"; support?: number } | null {
  if (!verification || typeof verification !== "object") return null;
  const g = (verification as Record<string, unknown>)["grounding"];
  if (!g || typeof g !== "object") return null;
  const { status, support } = g as Record<string, unknown>;
  if (status !== "supported" && status !== "weak" && status !== "uncheckable") return null;
  return typeof support === "number" ? { status, support } : { status };
}
