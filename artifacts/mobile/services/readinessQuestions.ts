/**
 * The readiness sheet's questions: their shape, and the checks the sheet runs
 * before it lets a teacher send them (mirroring `parseReadinessCreate` on the
 * server). Import-free so `node --test` can load it; the calls are in
 * `readiness.ts`.
 */

export type ReadinessSource = 'ai' | 'ai_edited' | 'teacher';

export interface ReadinessConcept {
  objectiveId: string;
  text: string;
}

export interface ReadinessQuestion {
  objectiveId: string;
  stem: string;
  options: string[];
  correctIndex: number;
  source?: ReadinessSource;
}

/** A blank question for a concept, for the teacher to write (live AI off, or a dropped item). */
export function blankReadinessQuestion(objectiveId: string): ReadinessQuestion {
  return { objectiveId, stem: '', options: ['', '', '', ''], correctIndex: 0, source: 'teacher' };
}

/** What the sheet may send: a stem, four different non-empty options. Mirrors the server. */
export function readinessQuestionReady(q: ReadinessQuestion): boolean {
  const opts = q.options.map(o => o.trim());
  return (
    q.stem.trim().length > 0 &&
    q.stem.trim().length <= READINESS_MAX_TEXT &&
    opts.every(o => o.length <= READINESS_MAX_TEXT) &&
    opts.length === 4 &&
    opts.every(Boolean) &&
    new Set(opts.map(o => o.toLowerCase())).size === 4 &&
    Number.isInteger(q.correctIndex) &&
    q.correctIndex >= 0 &&
    q.correctIndex < 4
  );
}

/**
 * A draft question after a teacher edit: a model-written one becomes
 * `ai_edited`, so the stored paper says honestly who wrote it.
 */
export function editedReadinessQuestion(q: ReadinessQuestion, patch: Partial<ReadinessQuestion>): ReadinessQuestion {
  return { ...q, ...patch, source: q.source === 'ai' || q.source === 'ai_edited' ? 'ai_edited' : 'teacher' };
}

/** A readiness check's paper: every objective is a prior concept (`prior:` id), so the generator cannot write for it. */
export function isReadinessObjectives(objectiveIds: readonly string[]): boolean {
  return objectiveIds.length > 0 && objectiveIds.every(id => id.startsWith('prior:'));
}

/** The server's limit on a stem or an option (`MAX_TEXT` in the API's `readiness.ts`). */
export const READINESS_MAX_TEXT = 500;
