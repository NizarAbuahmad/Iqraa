/**
 * The appraisal criteria (spec 2026-12-29-teacher-appraisal-design.md §1). The ids and limits live here and the
 * app keeps its own labelled copy (artifacts/mobile/services/teacherAppraisal.ts); a mobile test pins the two
 * id lists equal. The WORDING is a draft the owner approves, and an appraisal stores the version it was written
 * against, so improving a label later never changes what an old appraisal said.
 */
export const APPRAISAL_CRITERIA_VERSION = 1;

export const APPRAISAL_CRITERIA_IDS = ["planning", "methods", "assessment", "classroom", "tools", "conduct"] as const;
export type CriterionId = (typeof APPRAISAL_CRITERIA_IDS)[number];

export const RATING_MIN = 1;
export const RATING_MAX = 4;
export const NOTE_MAX = 500;
export const COMMENT_MAX = 2000;

export function isCriterion(v: unknown): v is CriterionId {
  return typeof v === "string" && (APPRAISAL_CRITERIA_IDS as readonly string[]).includes(v);
}

export function isRating(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= RATING_MIN && v <= RATING_MAX;
}

/** The mean of the ratings to one decimal, for reference only; null when there is none. */
export function averageRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  const sum = ratings.reduce((a, b) => a + b, 0);
  return Math.round((sum / ratings.length) * 10) / 10;
}
