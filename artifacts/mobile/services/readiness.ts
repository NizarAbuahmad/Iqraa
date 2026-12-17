/**
 * The readiness check («اختبار جاهزية») from the app's side: the calls behind
 * the sheet on the lesson-plan screen.
 *
 * Server: `artifacts/api-server/src/routes/readiness.ts`. A paper is stored as
 * an ordinary draft evaluation and published with `publishEvaluation`, so its
 * share code and expiry are the exams' own.
 *
 * The pure parts live in `readinessQuestions.ts` and `readinessOrder.ts`, which
 * `node --test` can load (this file cannot: it imports the API client).
 */
import { apiFetch } from './apiClient.ts';
import { readJson, type Evaluation } from './evaluations.ts';

export {
  blankReadinessQuestion,
  editedReadinessQuestion,
  readinessQuestionReady,
  type ReadinessConcept,
  type ReadinessQuestion,
  type ReadinessSource,
} from './readinessQuestions.ts';
import type { ReadinessConcept, ReadinessQuestion } from './readinessQuestions.ts';

export interface ReadinessConceptResult {
  objectiveId: string;
  text: string;
  missed: number;
  answered: number;
}

export interface ReadinessLatest {
  id: string;
  title: string;
  status: string;
  shareCode: string | null;
  classGroupId: string | null;
  /** The class it was sent to, for the line on the lesson-plan screen. */
  className: string | null;
  createdAt: string;
  studentCount: number;
  concepts: ReadinessConceptResult[];
}

export async function getReadinessConcepts(lessonId: string): Promise<{ lessonTitle: string; concepts: ReadinessConcept[] }> {
  const res = await apiFetch(`/readiness/concepts?lessonId=${encodeURIComponent(lessonId)}`);
  return readJson(res, 'Loading prior concepts');
}

/** The model's draft. Throws `EvaluationError` with code `live_mode_off` when live AI is off. */
export async function draftReadiness(
  lessonId: string,
  language: 'ar' | 'en',
): Promise<{ concepts: ReadinessConcept[]; questions: ReadinessQuestion[] }> {
  const res = await apiFetch('/readiness/draft', { method: 'POST', body: JSON.stringify({ lessonId, language }) });
  return readJson(res, 'Writing the readiness check');
}

export async function createReadiness(input: {
  lessonId: string;
  classGroupId: string;
  language: 'ar' | 'en';
  questions: ReadinessQuestion[];
}): Promise<Evaluation> {
  const res = await apiFetch('/readiness', { method: 'POST', body: JSON.stringify(input) });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Saving the readiness check');
  return data.evaluation;
}

export async function getLatestReadiness(lessonId: string): Promise<ReadinessLatest | null> {
  const res = await apiFetch(`/readiness/latest?lessonId=${encodeURIComponent(lessonId)}`);
  const data = await readJson<{ latest: ReadinessLatest | null }>(res, 'Loading readiness results');
  return data.latest;
}

// The lesson plan's use of the results is pure and import-free, so the offline
// generator and `node --test` can load it: see `readinessOrder.ts`.
export {
  READINESS_WELL_KNOWN_SHARE,
  isWellKnown,
  orderByReadiness,
  priorReadinessFor,
  type PriorReadiness,
} from './readinessOrder.ts';
