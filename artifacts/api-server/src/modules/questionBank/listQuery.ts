/**
 * The question bank's list query, parsed. Pure (no database import) so
 * `node --test` can load it. Unknown values are an error, never ignored: a
 * misspelt `scope=mine` that silently became «all» would show a teacher other
 * people's questions as if they had asked for them.
 */
import type { Difficulty, QuestionType } from "@workspace/db";
import { QUESTION_TYPES } from "../assessment/questionTypes.ts";

export type ListScope = "catalog" | "mine" | "all";

export interface ListQuery {
  lessonId: string;
  scope: ListScope;
  type?: QuestionType;
  difficulty?: Difficulty;
  limit: number;
  offset: number;
}

const SCOPES: readonly ListScope[] = ["catalog", "mine", "all"];
const DIFFICULTIES: readonly Difficulty[] = ["basic", "standard", "advanced"];
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const MAX_OFFSET = 100_000;
const MAX_LESSON_ID = 100;

/** A query value as one string, or undefined when absent; an array or object is not a value. */
function one(v: unknown): string | undefined | null {
  if (v === undefined) return undefined;
  return typeof v === "string" ? v : null;
}

function int(v: string | undefined, fallback: number): number | null {
  if (v === undefined || v === "") return fallback;
  if (!/^-?\d+$/.test(v)) return null;
  return Number(v);
}

export function parseListQuery(
  q: Record<string, unknown>,
): { ok: true; value: ListQuery } | { ok: false; error: string } {
  const lessonId = one(q["lessonId"]);
  if (!lessonId || lessonId.length > MAX_LESSON_ID) return { ok: false, error: "lessonId is required (at most 100 characters)" };

  const scopeRaw = one(q["scope"]);
  const scope = scopeRaw === undefined ? "all" : scopeRaw;
  if (scope === null || !SCOPES.includes(scope as ListScope)) return { ok: false, error: "scope must be catalog, mine or all" };

  const type = one(q["type"]);
  if (type === null || (type !== undefined && !Object.hasOwn(QUESTION_TYPES, type))) {
    return { ok: false, error: "unknown type" };
  }
  const difficulty = one(q["difficulty"]);
  if (difficulty === null || (difficulty !== undefined && !DIFFICULTIES.includes(difficulty as Difficulty))) {
    return { ok: false, error: "difficulty must be basic, standard or advanced" };
  }

  const limitRaw = one(q["limit"]);
  const offsetRaw = one(q["offset"]);
  const limit = limitRaw === null ? null : int(limitRaw, DEFAULT_LIMIT);
  const offset = offsetRaw === null ? null : int(offsetRaw, 0);
  if (limit === null || offset === null) return { ok: false, error: "limit and offset must be whole numbers" };
  if (offset > MAX_OFFSET) return { ok: false, error: "offset is too large" };

  return {
    ok: true,
    value: {
      lessonId,
      scope: scope as ListScope,
      ...(type !== undefined ? { type: type as QuestionType } : {}),
      ...(difficulty !== undefined ? { difficulty: difficulty as Difficulty } : {}),
      limit: Math.min(Math.max(limit, 1), MAX_LIMIT),
      offset: Math.max(offset, 0),
    },
  };
}
