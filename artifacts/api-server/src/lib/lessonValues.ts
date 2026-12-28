/**
 * Values («القيم والاتجاهات») in a live lesson plan.
 *
 * The request body is untrusted: the client sends the candidates it computed
 * (`lessonValues`), and this file is the only place they are validated, so the
 * prompt and the route cannot disagree about what counts as one. Candidate
 * count and string lengths are capped so a hostile body cannot inflate the prompt.
 * Imports nothing that needs an AI key, so it loads under `node --test`.
 */
import { sanitizePlanValues, type PlanValue } from "@workspace/curriculum/values";

export const MAX_LESSON_VALUES = 3;
export const MAX_VALUE_NAME = 60;
export const MAX_VALUE_HOW = 300;

export function isPlanValue(x: unknown): x is PlanValue {
  if (typeof x !== "object" || x === null) return false;
  const v = x as Record<string, unknown>;
  if (typeof v.value !== "string" || !v.value.trim() || v.value.length > MAX_VALUE_NAME) return false;
  if (typeof v.how !== "string" || !v.how.trim() || v.how.length > MAX_VALUE_HOW) return false;
  if (v.source !== "book" && v.source !== "list") return false;
  if (v.page !== undefined && (typeof v.page !== "number" || !Number.isInteger(v.page) || v.page < 1 || v.page > 2000)) return false;
  return true;
}

/** The valid candidates in a request body's `lessonValues`, at most three, in the order sent. Anything else is ignored. */
export function cleanLessonValues(raw: unknown): PlanValue[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanValue[] = [];
  for (const x of raw.slice(0, 20)) {
    if (!isPlanValue(x)) continue;
    out.push({ value: x.value.trim(), how: x.how.trim(), source: x.source, ...(x.page !== undefined ? { page: x.page } : {}) });
    if (out.length >= MAX_LESSON_VALUES) break;
  }
  return out;
}

/**
 * Reduce a generated plan's `values` to what the request's candidates allow (names outside them dropped, a book value
 * keeps its words). No candidates, or an English request, means no `values` key at all.
 * Returns a new result; the input is not mutated. Non-object content is returned as is.
 */
export function normalizeLessonValues<R extends { content: unknown }>(result: R, body: unknown): R {
  const content = result.content;
  if (typeof content !== "object" || content === null || Array.isArray(content)) return result;
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const candidates = b.language === "english" ? [] : cleanLessonValues(b.lessonValues);
  const { values: proposed, ...rest } = content as Record<string, unknown>;
  if (!candidates.length) return { ...result, content: rest };
  return { ...result, content: { ...rest, values: sanitizePlanValues(proposed, candidates) } };
}
