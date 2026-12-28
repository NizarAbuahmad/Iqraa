/**
 * Values («القيم والاتجاهات») in a live lesson plan.
 *
 * Trust model: the client may only SELECT, never WRITE. A lesson plan's output is stored in the
 * shared pool and served to other teachers, so no client text may reach its prompt. The request's
 * `lessonValues` is read for the NAMES alone; each name is looked up in our own data (the lesson's
 * or unit's book lines, then the fixed list) and the candidate is rebuilt from that. The client's
 * `how`, `source` and `page` are ignored, so a forged «من الكتاب» tag or an injected sentence vanishes.
 * A name found nowhere is dropped; at most three are kept, without repeats.
 *
 * Imports nothing that needs an AI key, so it loads under `node --test`.
 */
import { createHash } from "node:crypto";
import { resolveValueByName, sanitizePlanValues, type PlanValue } from "@workspace/curriculum/values";

export const MAX_LESSON_VALUES = 3;
const MAX_VALUE_NAME = 60;

type BookData = Parameters<typeof resolveValueByName>[2];

const str = (x: unknown): string | undefined => (typeof x === "string" && x.length > 0 && x.length <= 200 ? x : undefined);

/** The candidates a request's `lessonValues` selects, rebuilt from server data. Never carries client text. */
export function cleanLessonValues(raw: unknown, body: unknown = {}, book?: BookData): PlanValue[] {
  if (!Array.isArray(raw)) return [];
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const ids = { lessonId: str(b.lessonId), unitId: str(b.unitId) };
  const out: PlanValue[] = [];
  for (const x of raw.slice(0, 20)) {
    const name = typeof x === "object" && x !== null ? (x as Record<string, unknown>).value : undefined;
    if (typeof name !== "string" || !name.trim() || name.length > MAX_VALUE_NAME) continue;
    const v = resolveValueByName(name, ids, book);
    if (!v || out.some(o => o.value === v.value)) continue;
    out.push(v);
    if (out.length >= MAX_LESSON_VALUES) break;
  }
  return out;
}

/** The candidates of a lesson-plan request body: none for an English one. */
export function lessonValueCandidates(body: unknown, book?: BookData): PlanValue[] {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  return b.language === "english" ? [] : cleanLessonValues(b.lessonValues, b, book);
}

/** A short stable hash of the rebuilt candidates' names and sources, or undefined when there are none (so no existing key moves). */
export function valuesKeyOf(body: unknown, book?: BookData): string | undefined {
  const c = lessonValueCandidates(body, book);
  if (!c.length) return undefined;
  return createHash("sha256").update(JSON.stringify(c.map(v => [v.value, v.source]))).digest("hex").slice(0, 16);
}

/**
 * Reduce a generated plan's `values` to what the request's candidates allow (names outside them dropped, a book value
 * keeps its words). No candidates, or an English request, means no `values` key at all.
 * Returns a new result; the input is not mutated. Non-object content is returned as is.
 */
export function normalizeLessonValues<R extends { content: unknown }>(result: R, body: unknown, book?: BookData): R {
  const content = result.content;
  if (typeof content !== "object" || content === null || Array.isArray(content)) return result;
  const candidates = lessonValueCandidates(body, book);
  const { values: proposed, ...rest } = content as Record<string, unknown>;
  if (!candidates.length) return { ...result, content: rest };
  return { ...result, content: { ...rest, values: sanitizePlanValues(proposed, candidates) } };
}
