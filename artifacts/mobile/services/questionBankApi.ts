/**
 * The teacher's calls to the question bank (api-server `routes/questionBank.ts`, and `…/from-bank` in
 * `routes/evaluations.ts`). Dependencies are injected so `node --test` can load this file; the bound instance is
 * `questionBankApi.default.ts`.
 *
 * Every failure throws `QuestionBankError` (status + the server's `code` when it sent one). A 404 with no `code`
 * on the list call is the feature being off (`questionBankEnabled()`), which `classifyBankError` reads as «disabled».
 */
import type { BankListQuery, BankQuestion } from './questionBank.ts';
import type { BankSaveQuestion } from './questionBankFromPaper.ts';

export class QuestionBankError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'QuestionBankError';
    this.status = status;
    this.code = code;
  }
}

export interface QuestionBankApiDeps {
  apiFetch(path: string, init?: RequestInit): Promise<Response>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The parsed body, or a `QuestionBankError`; a body that is not JSON (an HTML 502, empty) yields only the status. */
async function readJson(res: Response, action: string): Promise<Record<string, unknown>> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  const json = isRecord(body) ? body : {};
  if (!res.ok) {
    throw new QuestionBankError(
      typeof json['error'] === 'string' && json['error'] ? json['error'] : `${action} failed (${res.status})`,
      res.status,
      typeof json['code'] === 'string' ? json['code'] : undefined,
    );
  }
  return json;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function makeQuestionBankApi(deps: QuestionBankApiDeps) {
  return {
    async list(q: BankListQuery): Promise<{ items: BankQuestion[]; total: number }> {
      const parts = [`lessonId=${encodeURIComponent(q.lessonId)}`];
      if (q.scope) parts.push(`scope=${encodeURIComponent(q.scope)}`);
      if (q.type) parts.push(`type=${encodeURIComponent(q.type)}`);
      if (q.difficulty) parts.push(`difficulty=${encodeURIComponent(q.difficulty)}`);
      if (q.limit !== undefined) parts.push(`limit=${encodeURIComponent(String(q.limit))}`);
      if (q.offset !== undefined) parts.push(`offset=${encodeURIComponent(String(q.offset))}`);
      const res = await deps.apiFetch(`/question-bank/questions?${parts.join('&')}`);
      const json = await readJson(res, 'Loading the question bank');
      if (!Array.isArray(json['items'])) throw new QuestionBankError('Unexpected response', res.status);
      return { items: json['items'] as BankQuestion[], total: typeof json['total'] === 'number' ? json['total'] : json['items'].length };
    },

    /** Saves a paper's question to the teacher's own bank. 201 (new) and 200 (already there) both resolve. */
    async saveFromEvaluationQuestion(args: { evaluationQuestionId: string; lessonId: string }): Promise<{ item: BankQuestion; created: boolean }> {
      const res = await deps.apiFetch('/question-bank/questions', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ evaluationQuestionId: args.evaluationQuestionId, lessonId: args.lessonId }),
      });
      const json = await readJson(res, 'Saving the question');
      if (!isRecord(json['item'])) throw new QuestionBankError('Unexpected response', res.status);
      return { item: json['item'] as unknown as BankQuestion, created: json['created'] === true };
    },

    /**
     * Saves a question from a generated paper. Sends only `{ lessonId, question }`: no origin and no key basis
     * (the server stores a paper's question as unchecked and ignores such fields anyway). 201 and 200 both resolve.
     */
    async saveContent(args: { lessonId: string; question: BankSaveQuestion }): Promise<{ item: BankQuestion; created: boolean }> {
      const res = await deps.apiFetch('/question-bank/questions', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ lessonId: args.lessonId, question: args.question }),
      });
      const json = await readJson(res, 'Saving the question');
      if (!isRecord(json['item'])) throw new QuestionBankError('Unexpected response', res.status);
      return { item: json['item'] as unknown as BankQuestion, created: json['created'] === true };
    },

    /** Removes one of the teacher's own bank questions; 204 resolves. */
    async retire(id: string): Promise<void> {
      const res = await deps.apiFetch(`/question-bank/questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await readJson(res.status === 204 ? new Response('{}', { status: 200 }) : res, 'Removing the question');
    },

    /** Reports an approved catalog question. 201 (first report) and 200 (the teacher already had one open) both resolve. */
    async report(id: string, reason?: string): Promise<{ created: boolean }> {
      const trimmed = reason?.trim();
      const res = await deps.apiFetch(`/question-bank/questions/${encodeURIComponent(id)}/report`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(trimmed ? { reason: trimmed } : {}),
      });
      const json = await readJson(res, 'Reporting the question');
      return { created: json['created'] === true };
    },

    async copyToEvaluation(
      evaluationId: string,
      args: { bankQuestionIds: string[]; objectiveId?: string; competencyKey?: string },
    ): Promise<{ created: unknown[]; totalMarks: number }> {
      const res = await deps.apiFetch(`/evaluations/${encodeURIComponent(evaluationId)}/questions/from-bank`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(args),
      });
      let json: Record<string, unknown>;
      try {
        json = await readJson(res, 'Adding the questions');
      } catch (e) {
        // The route's own 404 («Evaluation not found») carries no code; only the list call's code-less 404 means «feature off».
        if (e instanceof QuestionBankError && e.status === 404 && !e.code) {
          throw new QuestionBankError(e.message, 404, 'evaluation_not_found');
        }
        throw e;
      }
      if (!Array.isArray(json['created'])) throw new QuestionBankError('Unexpected response', res.status);
      return { created: json['created'], totalMarks: typeof json['totalMarks'] === 'number' ? json['totalMarks'] : 0 };
    },
  };
}
