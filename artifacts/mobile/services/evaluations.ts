/**
 * Evaluation authoring — thin client over `/api/evaluations/*`.
 *
 * Mirrors `roster.ts`: `apiFetch` never throws on a non-2xx response, so a
 * local `readJson` unwraps the body and throws a typed `EvaluationError`
 * (status + machine-readable `code`) that screens can branch on rather than
 * pattern-matching English strings.
 */
import { apiFetch } from './apiClient.ts';
import { PAPER_TOTALS_CHUNK, type PaperTotalResult } from './paperMarks.ts';

/**
 * Mirrors `QuestionType` in `lib/db/src/schema/evaluations.ts`.
 *
 * Copied rather than imported on purpose: `@workspace/db` is Drizzle and `pg`,
 * and making the client depend on the database layer to share one string union
 * would pull a Postgres driver towards a phone bundle. The cost of the copy is
 * that it can drift silently — the server would happily serve a type this list
 * has never heard of — so `questionTypeParity.test.ts` in api-server reads this
 * file and fails when the two disagree.
 */
export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'matching'
  | 'fill_blank'
  | 'short_answer'
  | 'open_ended'
  | 'problem_solving'
  | 'practical_task'
  | 'read_aloud'
  | 'dictation';

export type Difficulty = 'basic' | 'standard' | 'advanced';
export type EvaluationStatus = 'draft' | 'published' | 'closed';

export interface Evaluation {
  id: string;
  /** The class the teacher attached this exam to, or null. */
  classGroupId?: string | null;
  /**
   * When the sitting is planned, "YYYY-MM-DD", or null/absent if never dated.
   * Returned by `GET /evaluations/:id` and the PATCH, not by the LIST endpoint.
   * Planning data only — it does not open or close the student link.
   */
  examDate?: string | null;
  /** "HH:MM", only ever set together with `examDate`. */
  examTime?: string | null;
  /**
   * Papers the teacher has finished marking, counted server-side from
   * `attempt_results` excluding provisional ones. Returned by the LIST
   * endpoint only — `GET /evaluations/:id` does not carry it.
   */
  markedCount?: number;
  /**
   * Students a group check is assigned to (0 for a class-wide check). LIST
   * endpoint only. Use `|| students.length` for the denominator of «صُحّح N من M».
   */
  audienceSize?: number;
  /**
   * Questions actually on the paper right now, counted server-side. Returned
   * by the LIST endpoint only, and **not** the same as `targetQuestionCount`:
   * that is what was asked for, this is what the generator produced, and the
   * list endpoint does not return the former at all.
   */
  questionCount?: number;
  /** The student link's code. Issued at publish; null before that. */
  shareCode?: string | null;
  /** When the link stops opening (ISO). Every publish pushes it a week out; null = never. */
  shareCodeExpiresAt?: string | null;
  title: string;
  titleAr: string;
  gradeId: string;
  subjectId: string;
  bookId: string;
  objectiveIds: string[];
  difficulty: Difficulty;
  targetQuestionCount: number;
  assessmentTypes: QuestionType[];
  status: EvaluationStatus;
  /** Whether students may see their own marked results — the teacher's «أعلن النتائج» switch. */
  releaseResultsToStudent?: boolean;
  /** Students may open «راجع إجاباتك» (closed exams only). Absent from an older server. */
  showSolutionsToStudent?: boolean;
  /** «تغذية راجعة فورية»: students see right and wrong as soon as they hand in. Absent from an older server. */
  instantFeedback?: boolean;
  totalMarks: string;
  createdAt: string;
}

export interface EvaluationQuestion {
  id: string;
  orderIndex: number;
  type: QuestionType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  objectiveId: string;
  competencyKey: string;
  difficulty: Difficulty;
  marks: string;
  gradingMode: 'deterministic' | 'math_equivalence' | 'ai_rubric' | 'manual';
  source: 'ai' | 'teacher' | 'ai_edited';
  /** How the question was made. Read only through `bookItemNote`; absent on older questions. */
  aiMetadata?: Record<string, unknown> | null;
  /**
   * SymPy's verdict on this question's answer key, when there was one to
   * check. Absent on every question written before key checking existed, and
   * on every question whose answer is not symbolic — which is most of them.
   * `verified: false` therefore means "not checked", never "wrong": a key the
   * verifier contradicts is dropped at generation and never reaches here.
   */
  verification?: {
    verified: boolean;
    source: 'sympy' | 'unchecked';
    /**
     * Why, as a value rather than prose. Absent on every question written
     * before key checking existed — treat that as "say nothing", never as a
     * verdict.
     */
    code?: 'verified' | 'no_key' | 'verifier_unreachable' | 'undecided' | 'contradicted' | 'key_unlinked' | 'edited';
    computedAnswer?: string | null;
    reason?: string;
    checkedAt?: string;
  } | null;
  /** How to reach the key, for the students' review; written on request, read by the teacher first. */
  workedSteps?: string[] | null;
}

export { countBlanks, showBlanks } from './evaluationBlanks.ts';

export interface EvaluableBook {
  bookId: string;
  titleAr: string;
  objectiveCount: number;
  evaluable: boolean;
}

export interface GenerateResult {
  questions: EvaluationQuestion[];
  totalMarks: number;
  requested: number;
  produced: number;
  unavailableTypes: QuestionType[];
  rejected: { reason: string }[];
  warnings: string[];
  /** The same warnings in Arabic, one for one (API since 2026-11-27); show them with `generationWarnings`. */
  warningsAr?: string[];
}

export class EvaluationError extends Error {
  readonly status: number;
  readonly code: string;
  /** Per-question reasons on a 400 "not ready to publish" — e.g. `/publish`'s blockers array. */
  readonly details: string[];

  constructor(message: string, status: number, code: string, details: string[] = []) {
    super(message);
    this.name = 'EvaluationError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function readJson<T>(res: Response, action: string): Promise<T> {
  if (!res.ok) {
    let detail = '';
    let code = '';
    let blockers: string[] = [];
    try {
      const body = (await res.json()) as { error?: string; code?: string; blockers?: string[] };
      detail = body.error ?? '';
      code = body.code ?? '';
      blockers = Array.isArray(body.blockers) ? body.blockers : [];
    } catch {
      /* body wasn't JSON — the status is all we have */
    }
    throw new EvaluationError(detail || `${action} failed (${res.status})`, res.status, code, blockers);
  }
  return (await res.json()) as T;
}

export async function listEvaluableBooks(): Promise<{
  books: EvaluableBook[];
  types: QuestionType[];
  difficulties: Difficulty[];
}> {
  const res = await apiFetch('/evaluations/meta/evaluable');
  return readJson(res, 'Loading evaluable books');
}

/**
 * `classId` scopes the list to one class. Pass `'none'` for the exams that
 * belong to no class yet — what the attach sheet needs, and asking the server
 * rather than filtering client-side is what keeps an exam already attached
 * elsewhere from looking attachable here.
 */
export async function listEvaluations(opts: { classId?: string } = {}): Promise<Evaluation[]> {
  const query = opts.classId ? `?classId=${encodeURIComponent(opts.classId)}` : '';
  const res = await apiFetch(`/evaluations${query}`);
  const data = await readJson<{ evaluations: Evaluation[] }>(res, 'Loading evaluations');
  return data.evaluations;
}

/** Attach an exam to a class, or pass null to detach it. */
export async function setEvaluationClass(
  evaluationId: string,
  classGroupId: string | null,
): Promise<Evaluation> {
  const res = await apiFetch(`/evaluations/${evaluationId}`, {
    method: 'PATCH',
    body: JSON.stringify({ classGroupId }),
  });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Attaching the exam');
  return data.evaluation;
}

/**
 * Set when an exam is planned to be sat, or pass `examDate: null` to clear it
 * (which clears the time too). `examTime` needs a date. This is what the school
 * exam calendar reads.
 */
export async function setEvaluationExamSchedule(
  evaluationId: string,
  schedule: { examDate: string | null; examTime?: string | null },
): Promise<Evaluation> {
  const res = await apiFetch(`/evaluations/${evaluationId}`, {
    method: 'PATCH',
    body: JSON.stringify(schedule),
  });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Saving the exam date');
  return data.evaluation;
}

export async function createEvaluation(input: {
  bookId: string;
  objectiveIds: string[];
  assessmentTypes: QuestionType[];
  targetQuestionCount: number;
  /** The total the generated paper is scaled to; absent keeps what its questions add up to. */
  targetTotalMarks?: number;
  difficulty: Difficulty;
  titleAr?: string;
}): Promise<Evaluation> {
  const res = await apiFetch('/evaluations', { method: 'POST', body: JSON.stringify(input) });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Creating evaluation');
  return data.evaluation;
}

/**
 * `POST` a paper to one of the teacher's classes as a draft evaluation. The
 * server decides what is marked automatically and reports the split; a question
 * with no answer in the key stops the send, and its paper numbers come back as
 * `code: 'missing_key'` with the numbers in `details`.
 */
async function sendPaperToClass(
  path: '/evaluations/from-worksheet' | '/evaluations/from-quiz',
  input: object,
  what: 'worksheet' | 'quiz',
): Promise<{ evaluation: Evaluation; autoMarked: number; teacherMarked: number }> {
  const res = await apiFetch(path, { method: 'POST', body: JSON.stringify(input) });
  if (res.status === 400) {
    let body: { error?: string; missingKey?: unknown } = {};
    try { body = await res.json(); } catch { /* not JSON — fall through to the status */ }
    if (Array.isArray(body.missingKey)) {
      throw new EvaluationError(body.error ?? 'Missing answers', 400, 'missing_key', body.missingKey.map(String));
    }
    throw new EvaluationError(body.error ?? `Sending the ${what} failed (400)`, 400, '');
  }
  return readJson(res, `Sending the ${what}`);
}

/** See `sendPaperToClass`. */
export async function createEvaluationFromWorksheet(input: {
  worksheet: import('./worksheetAssignment.ts').WorksheetSendBody;
  objectiveId: string;
  classGroupId: string;
  language: 'ar' | 'en';
}): Promise<{ evaluation: Evaluation; autoMarked: number; teacherMarked: number }> {
  return sendPaperToClass('/evaluations/from-worksheet', input, 'worksheet');
}

/** The quiz twin of `createEvaluationFromWorksheet` (`POST /evaluations/from-quiz`). */
export async function createEvaluationFromQuiz(input: {
  quiz: import('./quizAssignment.ts').QuizSendBody;
  objectiveId: string;
  classGroupId: string;
  language: 'ar' | 'en';
}): Promise<{ evaluation: Evaluation; autoMarked: number; teacherMarked: number }> {
  return sendPaperToClass('/evaluations/from-quiz', input, 'quiz');
}

export async function getEvaluation(
  id: string,
): Promise<{ evaluation: Evaluation; questions: EvaluationQuestion[]; audience: string[] | null }> {
  const res = await apiFetch(`/evaluations/${id}`);
  return readJson(res, 'Loading evaluation');
}

export async function generateEvaluation(id: string): Promise<GenerateResult> {
  // Writes a whole paper through OpenAI (api-server routes/evaluations.ts), so
  // it is one of the two calls in the app that outlive apiFetch's 15s default.
  // 45s is the number RemoteAIService.postJSON already uses for the same work.
  const res = await apiFetch(`/evaluations/${id}/generate`, { method: 'POST', timeoutMs: 45_000 });
  return readJson(res, 'Generating questions');
}

/** One row of a paper exam: what the question is worth and what it measures. */
export interface PaperQuestionInput {
  marks: number | string;
  objectiveId: string;
  competencyKey: CompetencyKey;
  difficulty?: Difficulty;
}

/**
 * Replace a draft's questions with a paper-exam grid — an exam the teacher set
 * themselves, so the app holds no question text, only what each one is worth
 * and what it measures. Replaces rather than appends, so sending it twice does
 * not double the paper.
 */
export async function setPaperQuestions(
  evaluationId: string,
  questions: PaperQuestionInput[],
): Promise<{ questions: EvaluationQuestion[]; totalMarks: number }> {
  const res = await apiFetch(`/evaluations/${evaluationId}/questions/paper`, {
    method: 'PUT',
    body: JSON.stringify({ questions }),
  });
  return readJson(res, 'Saving the paper');
}

/**
 * Append one question the teacher wrote themselves.
 *
 * Appends, unlike `setPaperQuestions` and generation, which both replace the
 * whole set. That is what a hand-authored question needs — adding a read-aloud
 * passage must not wipe the questions already there.
 */
export async function addEvaluationQuestion(
  evaluationId: string,
  question: {
    type: QuestionType;
    objectiveId: string;
    competencyKey: CompetencyKey;
    marks: number;
    difficulty?: Difficulty;
    body: Record<string, unknown>;
    expectedAnswer?: Record<string, unknown>;
    rubric?: Record<string, unknown>;
  },
): Promise<{ question: EvaluationQuestion; totalMarks: number }> {
  const res = await apiFetch(`/evaluations/${evaluationId}/questions`, {
    method: 'POST',
    body: JSON.stringify(question),
  });
  return readJson(res, 'Adding the question');
}

/** Edit one question of a draft. An AI question becomes `ai_edited`. */
export async function updateEvaluationQuestion(
  evaluationId: string,
  questionId: string,
  patch: {
    marks?: number;
    difficulty?: Difficulty;
    body?: Record<string, unknown>;
    expectedAnswer?: Record<string, unknown>;
  },
): Promise<{ question: EvaluationQuestion; totalMarks: number }> {
  const res = await apiFetch(`/evaluations/${evaluationId}/questions/${questionId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return readJson(res, 'Saving the question');
}

export async function deleteEvaluationQuestion(
  evaluationId: string,
  questionId: string,
): Promise<{ totalMarks: number }> {
  const res = await apiFetch(`/evaluations/${evaluationId}/questions/${questionId}`, { method: 'DELETE' });
  return readJson(res, 'Deleting the question');
}

export async function publishEvaluation(id: string): Promise<Evaluation> {
  const res = await apiFetch(`/evaluations/${id}/publish`, { method: 'POST' });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Publishing evaluation');
  return data.evaluation;
}

/**
 * Stop the link admitting new sittings and new answers. Re-publishing reopens it.
 * Papers a student started and saved answers to are handed in and marked by the
 * server; `collected` is how many (0 from a server that predates the feature).
 */
export async function closeEvaluation(id: string): Promise<{ evaluation: Evaluation; collected: number }> {
  const res = await apiFetch(`/evaluations/${id}/close`, { method: 'POST' });
  const data = await readJson<{ evaluation: Evaluation; collected?: number }>(res, 'Closing evaluation');
  return { evaluation: data.evaluation, collected: data.collected ?? 0 };
}

/**
 * Remove an exam from the teacher's lists. A draft or a closed exam only — the
 * server answers 409 for a published one. Students' marks and results are kept.
 */
export async function archiveEvaluation(id: string): Promise<void> {
  const res = await apiFetch(`/evaluations/${id}`, { method: 'DELETE' });
  await readJson<{ archived: string }>(res, 'Removing evaluation');
}

/** Release (true) or take back (false) this exam's results for its students. */
export async function setResultsReleased(id: string, released: boolean): Promise<Evaluation> {
  const res = await apiFetch(`/evaluations/${id}/results-release`, {
    method: 'POST',
    body: JSON.stringify({ released }),
  });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Releasing results');
  return data.evaluation;
}

/**
 * «تغذية راجعة فورية» on or off, in any status. Turning it on for a published
 * or closed exam also releases its results (the server's `instant-feedback` route).
 */
export async function setInstantFeedback(id: string, enabled: boolean): Promise<Evaluation> {
  const res = await apiFetch(`/evaluations/${id}/instant-feedback`, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Instant feedback');
  return data.evaluation;
}

/** Let students review this exam's answers (true), or stop (false). Closed exams only. */
export async function setSolutionsShown(id: string, shown: boolean): Promise<Evaluation> {
  const res = await apiFetch(`/evaluations/${id}/solutions`, {
    method: 'POST',
    body: JSON.stringify({ shown }),
  });
  const data = await readJson<{ evaluation: Evaluation }>(res, 'Showing answers');
  return data.evaluation;
}

/** Write worked steps for the maths questions that have none. `missed`: questions left without. */
export async function prepareWorkedSteps(id: string): Promise<{ questions: EvaluationQuestion[]; missed: number }> {
  const res = await apiFetch(`/evaluations/${id}/worked-steps`, { method: 'POST' });
  return readJson<{ questions: EvaluationQuestion[]; missed: number }>(res, 'Preparing worked steps');
}

// ─── Attempts (teacher answer entry) ────────────────────────────────────────

export type AttemptStatus =
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'grading'
  | 'graded'
  | 'needs_review'
  | 'abandoned';

export type Verdict = 'correct' | 'partial' | 'incorrect' | 'unanswered';
export type LevelKey = 'beginner' | 'developing' | 'proficient' | 'advanced';
export type CompetencyKey = 'knowledge' | 'understanding' | 'application' | 'critical_thinking';

export type Grader = 'deterministic' | 'math_verifier' | 'ai' | 'teacher';

export interface Attempt {
  id: string;
  evaluationId: string;
  studentId: string;
  status: AttemptStatus;
  /** The teacher's note on the sitting as a whole. */
  teacherComment: string;
  questionSnapshot: EvaluationQuestion[];
  startedAt: string | null;
  submittedAt: string | null;
  gradedAt: string | null;
}

export interface AttemptListRow {
  id: string;
  studentId: string;
  studentName: string;
  status: AttemptStatus;
  startedAt: string | null;
  submittedAt: string | null;
  gradedAt: string | null;
  result: AttemptResult | null;
  /**
   * What the mastery gate lets the teacher do for this student on this quiz:
   * `available` to unlock the next lesson, `granted` once they have. Absent or
   * `none` when the gate is off or there is nothing to offer.
   */
  masteryUnlock?: 'none' | 'available' | 'granted';
}

export interface AttemptAnswer {
  id: string;
  attemptId: string;
  questionId: string;
  response: Record<string, unknown>;
  /** A signed, expiring link to a read-aloud recording; `null` otherwise. */
  audioUrl?: string | null;
}

export interface AttemptQuestionGrade {
  questionId: string;
  awardedMarks: string | number;
  maxMarks: string | number;
  verdict: Verdict;
  /** Who produced this mark — drives the badge next to it. Never inferred. */
  grader: Grader;
  /** The teacher's comment on this answer, or the grader's rationale. */
  rationaleAr?: string;
}

export interface CompetencyScore {
  earned: number;
  total: number;
  percent: number | null;
  questionCount: number;
  sufficient: boolean;
}

export interface AttemptResult {
  attemptId: string;
  earnedMarks: string;
  totalMarks: string;
  percent: string;
  competencyScores: Record<CompetencyKey, CompetencyScore>;
  levelKey: LevelKey | null;
  isProvisional: boolean;
}

export type RecommendationKind = 'review' | 'practice' | 'activity' | 'reassess';

/**
 * What to do next about one objective, derived from the marks. `generatedBy`
 * says whether a rule or a model produced it — the same reason a mark carries
 * `grader`, and the reason the two must never be rendered identically.
 */
export interface Recommendation {
  id: string;
  kind: RecommendationKind;
  objectiveId: string | null;
  generatedBy: 'rule' | 'ai';
  payload: {
    objectiveTitle: string;
    objectiveTitleAr: string;
    percent: number;
    marksLost: number;
    questionCount: number;
  };
}

/** The exam's curriculum scope, so a generator can open already pointed at it. */
export interface AttemptEvaluationSummary {
  id: string;
  title: string;
  titleAr: string;
  gradeId: string;
  subjectId: string;
  bookId: string;
}

/** One objective, summed across every student who has been marked. */
export interface ClassObjectiveScore {
  objectiveId: string;
  title: string;
  titleAr: string;
  earned: number;
  total: number;
  percent: number;
  marksLost: number;
  /** How many marked students fell below the gap line on this objective. */
  studentsBelowGap: number;
  studentCount: number;
}

export interface ClassInsights {
  studentCount: number;
  earnedMarks: number;
  totalMarks: number;
  percent: number;
  objectiveScores: ClassObjectiveScore[];
}

/**
 * What the class as a whole missed. Only marked attempts are counted — an
 * unmarked one would drag the class percentage down and read as a bad cohort
 * rather than as unfinished marking.
 */
export async function getClassInsights(evaluationId: string): Promise<{
  insights: ClassInsights;
  recommendations: Recommendation[];
  scope: { gradeId: string; subjectId: string; bookId: string };
  /** Absent from an API that predates answer diagnosis. */
  distractors?: ClassDistractors;
}> {
  const res = await apiFetch(`/evaluations/${evaluationId}/insights`);
  return readJson(res, 'Loading class insights');
}

export interface RemedialPlanStudent { studentId: string; displayName: string; percent: number }
export interface RemedialPlanObjective {
  objectiveId: string; title: string; titleAr: string; lessonId: string | null; lessonTitleAr: string;
  classPercent: number; studentsBelowGap: number; studentCount: number; students: RemedialPlanStudent[];
}
export interface RemedialPlanResponse { evaluationId: string; paperCount: number; leftOut: number; objectives: RemedialPlanObjective[] }

/** This exam's weak objectives and who is under the line on each. Teacher only. */
export async function getRemedialPlan(evaluationId: string): Promise<RemedialPlanResponse> {
  const res = await apiFetch(`/evaluations/${evaluationId}/remedial-plan`);
  return readJson(res, 'Loading the remedial plan');
}

/**
 * Answer diagnosis. The tally is counted by the API from the students' own
 * answers; `aiAvailable` says whether pressing «شخّص الأخطاء» can work (the
 * switch is on and live AI is on).
 */
export type OptionTally = { id: string; text: string; count: number; isKey: boolean };

export type QuestionTally = {
  questionId: string;
  objectiveId: string;
  type: 'multiple_choice' | 'true_false';
  stem: string;
  sat: number;
  unanswered: number;
  correct: number;
  other: number;
  options: OptionTally[];
  topDistractor: OptionTally | null;
  candidate: boolean;
  pattern: boolean;
};

export type ClassDistractors = {
  classPapers: number;
  classBigEnough: boolean;
  aiAvailable: boolean;
  byObjective: Record<string, QuestionTally[]>;
};

export type DiagnosisQuestionText = {
  questionId: string;
  misconception: string;
  reteach: string;
  checkQuestion: string;
};

export type DiagnosedQuestion = QuestionTally & { diagnosis: DiagnosisQuestionText | null };

export type DiagnosisReason =
  | 'too_few_papers'
  | 'no_pattern'
  | 'disabled'
  | 'live_ai_off'
  | 'daily_cap'
  | 'failed'
  | 'bad_reply';

export type DiagnosisResult =
  | {
      status: 'ok';
      questions: DiagnosedQuestion[];
      promptVersion: string;
      model: string;
      generatedBy: 'ai';
      cached: boolean;
    }
  | { status: 'unavailable'; reason: DiagnosisReason; questions: QuestionTally[] };

/**
 * One objective's AI suggestion. A model call, so the longer timeout; a 429 with
 * `budget_exceeded` / `user_quota_exceeded` throws `EvaluationError` and
 * `diagnosisErrorKey` (services/answerDiagnosis.ts) names the copy for it.
 */
export async function diagnoseObjective(
  evaluationId: string,
  objectiveId: string,
  lang: 'ar' | 'en',
): Promise<DiagnosisResult> {
  const res = await apiFetch(`/evaluations/${evaluationId}/diagnose`, {
    method: 'POST',
    body: JSON.stringify({ objectiveId, lang }),
    timeoutMs: 60_000,
  });
  return readJson<DiagnosisResult>(res, 'Diagnosing the answers');
}

export async function listAttempts(evaluationId: string): Promise<AttemptListRow[]> {
  const res = await apiFetch(`/evaluations/${evaluationId}/attempts`);
  const data = await readJson<{ attempts: AttemptListRow[] }>(res, 'Loading attempts');
  return data.attempts;
}

/**
 * The class mark book: one total per student for a quick paper exam. Answers
 * per student — saved, unchanged, cleared, or refused with a code — so one bad
 * row never loses the others. Longer than the 15s default: each row is a mark
 * and a hand-in.
 *
 * One request is at most `PAPER_TOTALS_CHUNK` rows (the server would take 100,
 * but each row is several queries); a longer list is the caller's to split with `chunkTotals`, so
 * the results of the chunks already saved are not lost to a later one failing.
 * A refusal of the whole save throws `EvaluationError` — `paperTotalsFailureKey`
 * (services/paperMarks.ts) names the copy for it.
 */
export async function savePaperTotals(
  evaluationId: string,
  totals: { studentId: string; marks: number | null }[],
): Promise<{ maxMarks: number; results: PaperTotalResult[] }> {
  if (totals.length > PAPER_TOTALS_CHUNK) {
    throw new Error(`savePaperTotals takes at most ${PAPER_TOTALS_CHUNK} rows; split the list with chunkTotals`);
  }
  const res = await apiFetch(`/evaluations/${evaluationId}/paper-totals`, {
    method: 'PUT',
    body: JSON.stringify({ totals }),
    timeoutMs: 45_000,
  });
  return readJson(res, 'Saving marks');
}

/**
 * Let a student through the lesson this quiz covers (or take it back). The
 * server refuses anything but a one-lesson quiz.
 */
export async function setMasteryUnlock(evaluationId: string, studentId: string, unlocked: boolean): Promise<void> {
  const res = await apiFetch(`/evaluations/${evaluationId}/students/${studentId}/unlock`, {
    method: unlocked ? 'PUT' : 'DELETE',
  });
  await readJson<{ ok: boolean }>(res, 'Updating the unlock');
}

/**
 * Find-or-create, and says which: `created` is false when the student already
 * had a paper for this exam (any source). The marking endpoint upserts, so a
 * caller that is about to WRITE marks must read this — writing into a paper it
 * did not create silently replaces a mark a teacher entered or a student earned.
 */
export async function startAttemptChecked(
  evaluationId: string,
  studentId: string,
): Promise<{ attempt: Attempt; created: boolean }> {
  const res = await apiFetch(`/evaluations/${evaluationId}/attempts`, {
    method: 'POST',
    body: JSON.stringify({ studentId }),
  });
  const data = await readJson<{ attempt: Attempt; created?: boolean }>(res, 'Starting attempt');
  return { attempt: data.attempt, created: data.created === true };
}

/** Find-or-create: safe to call every time a teacher opens a student's entry screen. */
export async function startAttempt(evaluationId: string, studentId: string): Promise<Attempt> {
  return (await startAttemptChecked(evaluationId, studentId)).attempt;
}

export async function getAttempt(attemptId: string): Promise<{
  attempt: Attempt;
  evaluation: AttemptEvaluationSummary;
  student: { id: string; displayName: string };
  questions: EvaluationQuestion[];
  answers: AttemptAnswer[];
  grades: AttemptQuestionGrade[];
  result: AttemptResult | null;
  recommendations: Recommendation[];
}> {
  const res = await apiFetch(`/attempts/${attemptId}`);
  return readJson(res, 'Loading attempt');
}

export async function saveAnswer(
  attemptId: string,
  questionId: string,
  response: Record<string, unknown>,
): Promise<AttemptAnswer> {
  const res = await apiFetch(`/attempts/${attemptId}/answers/${questionId}`, {
    method: 'PUT',
    body: JSON.stringify({ response }),
  });
  const data = await readJson<{ answer: AttemptAnswer }>(res, 'Saving answer');
  return data.answer;
}

/**
 * Mark one question by hand. `note` is the teacher's comment on that answer;
 * the verdict is derived from the mark unless one is passed.
 */
export async function setQuestionGrade(
  attemptId: string,
  questionId: string,
  input: { awardedMarks: number | string; note?: string; verdict?: Verdict },
): Promise<{
  grade: AttemptQuestionGrade;
  attempt: Attempt;
  result: AttemptResult;
  recommendations: Recommendation[];
}> {
  const res = await apiFetch(`/attempts/${attemptId}/grades/${questionId}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return readJson(res, 'Saving the mark');
}

/** One mark the scan believes it read, for the teacher to confirm. */
export interface MarkProposal {
  questionId: string;
  number: number;
  awardedMarks: number;
  /** The characters the model reported seeing, so the teacher checks a
   *  reading rather than trusting a total. */
  readAs: string;
}

/**
 * Read the marks off a photo of the paper.
 *
 * Saves nothing — `saved: false` comes back in the response to say so. The
 * proposals go into the boxes and the teacher confirms them through the
 * ordinary marking call.
 */
export async function scanMarks(
  attemptId: string,
  image: string,
): Promise<{
  proposals: MarkProposal[];
  skipped: { number: number; reason: string }[];
  model: string;
  saved: boolean;
}> {
  const res = await apiFetch(`/attempts/${attemptId}/scan-marks`, {
    method: 'POST',
    body: JSON.stringify({ image }),
    // The other long one: a base64 page through a vision model
    // (api-server routes/attempts.ts). Same 45s as generateEvaluation.
    timeoutMs: 45_000,
  });
  return readJson(res, 'Reading the marks');
}

/** One question the model read off an exam paper. Mirrors api-server `PaperScanRow`. */
export interface PaperScanRow {
  /** 1-based, as printed. */
  number: number;
  /** Null when the pages did not state it or it could not be read — never a default. */
  marks: number | null;
  objectiveId: string | null;
  competencyKey: CompetencyKey | null;
  readAs: string;
}

/**
 * Read the pages of an exam the teacher set, to fill the paper-exam grid.
 *
 * Stateless: the grid is saved together with the evaluation, so there is no
 * evaluation yet — the objectives ticked in the form travel in the body. Saves
 * nothing; `saved: false` comes back to say so.
 */
export async function scanPaper(
  images: string[],
  objectiveIds: string[],
): Promise<{
  rows: PaperScanRow[];
  printedTotal: number | null;
  skipped: { number: number; reason: string }[];
  model: string;
  saved: boolean;
}> {
  const res = await apiFetch('/evaluations/scan-paper', {
    method: 'POST',
    body: JSON.stringify({ images, objectiveIds }),
    // Up to four pages through a vision model; a little longer than one page.
    timeoutMs: 60_000,
  });
  return readJson(res, 'Reading the paper');
}

export type ScanMatchStatus = 'confident' | 'confirm' | 'none';

export interface ScanCandidate {
  studentId: string;
  displayName: string;
  /** 0–1; 1 is an exact name match. */
  score: number;
  hasAttempt: boolean;
}

export interface ClassScanResponse {
  /** The name as the model transcribed it, or null. */
  nameRead: string | null;
  match: { status: ScanMatchStatus; studentId: string | null; candidates: ScanCandidate[] };
  proposals: MarkProposal[];
  skipped: { number: number; reason: string }[];
  /** The total the teacher wrote on the paper, when they wrote one. */
  writtenTotal: number | null;
  model: string;
  saved: boolean;
}

/**
 * Read one student's marked paper: the marks, and whose it is. Creates nothing.
 * Called once per photograph so one failure costs one row.
 */
export async function scanClassPaper(evaluationId: string, image: string): Promise<ClassScanResponse> {
  const res = await apiFetch(`/evaluations/${evaluationId}/scan-class-paper`, {
    method: 'POST',
    body: JSON.stringify({ image }),
    timeoutMs: 45_000,
  });
  return readJson(res, 'Reading the paper');
}

export async function setTeacherComment(attemptId: string, teacherComment: string): Promise<Attempt> {
  const res = await apiFetch(`/attempts/${attemptId}`, {
    method: 'PATCH',
    body: JSON.stringify({ teacherComment }),
  });
  const data = await readJson<{ attempt: Attempt }>(res, 'Saving the comment');
  return data.attempt;
}

export async function submitAttempt(attemptId: string): Promise<{
  attempt: Attempt;
  grades: AttemptQuestionGrade[];
  ungradedQuestionIds: string[];
  result: AttemptResult;
  recommendations: Recommendation[];
}> {
  const res = await apiFetch(`/attempts/${attemptId}/submit`, { method: 'POST' });
  return readJson(res, 'Submitting attempt');
}
