/**
 * The admin's calls to the AI-drafted question bank (api-server `routes/moderation.ts`, `/moderation/question-bank/*`)
 * and the view-model of a draft's card. Pure: dependencies are injected so `node --test` can load it; the bound
 * instance is `questionBankAdmin.default.ts`.
 *
 * What a card says about its key is decided here and nowhere else. The checked label is reachable only for a row
 * whose stored key basis is the verifier's own word; an approved-by-an-admin row says so and nothing more.
 */
import { QuestionBankError } from './questionBankApi.ts';
import { isolateForeignRuns } from './mathRender.ts';
import { bankQuestionStem, keyBasisBadge, type BankBadgeLabelKey, type BankKeyBasis, type BankType } from './questionBank.ts';

export const ADMIN_PAGE_SIZE = 50;

export interface AdminDraft {
  id: string;
  lessonId: string;
  lessonLabel: { ar: string; en: string; unitAr: string; unitEn: string } | null;
  subject: 'math' | 'chem' | null;
  type: BankType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  difficulty: 'basic' | 'standard' | 'advanced';
  marks: number;
  keyBasis: BankKeyBasis;
  verification: Record<string, unknown> | null;
  grounding: { status: 'supported' | 'weak' | 'uncheckable'; support?: number } | null;
  status: 'draft' | 'approved';
  model: string | null;
  createdAt: string;
}

export interface AdminListQuery {
  status?: 'draft' | 'approved';
  subject?: 'math' | 'chem';
  lessonId?: string;
  limit?: number;
  offset?: number;
}

export type ReportStatus = 'open' | 'approved' | 'dismissed';

/** One teacher's report on a catalog question, with the question it names (`GET /moderation/question-bank/reports`). */
export interface AdminReport {
  id: string;
  status: ReportStatus;
  createdAt: string;
  reason: string | null;
  reporterName: string;
  /** Open reports on this question, whatever the list's status filter. */
  openCount: number;
  questionId: string;
  lessonId: string;
  lessonLabel: AdminDraft['lessonLabel'];
  type: BankType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  keyBasis: BankKeyBasis;
  verification: Record<string, unknown> | null;
  origin: string;
  questionStatus: 'approved' | 'retired';
}

export interface AdminReportsQuery {
  status: ReportStatus;
  limit?: number;
  offset?: number;
}

export interface QuestionBankAdminApiDeps {
  apiFetch(path: string, init?: RequestInit): Promise<Response>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The parsed body, or a `QuestionBankError` carrying the status and the server's `code`; a non-JSON body yields only the status. */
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

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function makeQuestionBankAdminApi(deps: QuestionBankAdminApiDeps) {
  const post = async (path: string, ids: readonly string[], action: string) => {
    const res = await deps.apiFetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    return readJson(res, action);
  };
  return {
    async list(q: AdminListQuery): Promise<{ items: AdminDraft[]; total: number; openCount: number }> {
      const parts: string[] = [];
      if (q.status) parts.push(`status=${encodeURIComponent(q.status)}`);
      if (q.subject) parts.push(`subject=${encodeURIComponent(q.subject)}`);
      if (q.lessonId) parts.push(`lessonId=${encodeURIComponent(q.lessonId)}`);
      parts.push(`limit=${encodeURIComponent(String(q.limit ?? ADMIN_PAGE_SIZE))}`);
      parts.push(`offset=${encodeURIComponent(String(q.offset ?? 0))}`);
      const res = await deps.apiFetch(`/moderation/question-bank/drafts?${parts.join('&')}`);
      const json = await readJson(res, 'Loading the drafts');
      if (!Array.isArray(json['items'])) throw new QuestionBankError('Unexpected response', res.status);
      return { items: json['items'] as AdminDraft[], total: count(json['total']), openCount: count(json['openCount']) };
    },

    async listReports(q: AdminReportsQuery): Promise<{ items: AdminReport[]; total: number; openCount: number }> {
      const parts = [
        `status=${encodeURIComponent(q.status)}`,
        `limit=${encodeURIComponent(String(q.limit ?? ADMIN_PAGE_SIZE))}`,
        `offset=${encodeURIComponent(String(q.offset ?? 0))}`,
      ];
      const res = await deps.apiFetch(`/moderation/question-bank/reports?${parts.join('&')}`);
      const json = await readJson(res, 'Loading the reports');
      if (!Array.isArray(json['items'])) throw new QuestionBankError('Unexpected response', res.status);
      return { items: json['items'] as AdminReport[], total: count(json['total']), openCount: count(json['openCount']) };
    },

    /** `approved` retires the question and closes every open report on it; `dismissed` closes this one. A 409 `already_resolved` means someone got there first. */
    async resolveReport(id: string, outcome: 'approved' | 'dismissed'): Promise<{ retired: boolean; closed: number }> {
      const res = await deps.apiFetch(`/moderation/question-bank/reports/${encodeURIComponent(id)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome }),
      });
      const json = await readJson(res, 'Resolving the report');
      return { retired: json['retired'] === true, closed: count(json['closed']) };
    },

    async approve(ids: readonly string[]): Promise<{ requested: number; approved: number }> {
      const json = await post('/moderation/question-bank/approve', ids, 'Approving');
      return { requested: count(json['requested']), approved: count(json['approved']) };
    },

    async retire(ids: readonly string[]): Promise<{ requested: number; retired: number }> {
      const json = await post('/moderation/question-bank/retire', ids, 'Retiring');
      return { requested: count(json['requested']), retired: count(json['retired']) };
    },
  };
}

export type VerdictKey =
  | 'qbAdminVerdictVerified'
  | 'qbAdminVerdictNoKey'
  | 'qbAdminVerdictUnreachable'
  | 'qbAdminVerdictUndecided'
  | 'qbAdminVerdictUnlinked'
  | 'qbAdminVerdictNone';
export type GroundingKey = 'qbAdminGroundingSupported' | 'qbAdminGroundingWeak' | 'qbAdminGroundingUncheckable';

export interface DraftView {
  id: string;
  lessonTitle: string;
  stem: string;
  options: { id: string; text: string; correct: boolean }[] | null;
  keyText: string | null;
  marks: number;
  basisLabelKey: BankBadgeLabelKey;
  checkedByVerifier: boolean;
  verdictKey: VerdictKey;
  groundingKey: GroundingKey | null;
  weakGrounding: boolean;
  chemistryNoVerifier: boolean;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});

function mcqOptions(d: AdminDraft): { id: string; text: string; correct: boolean }[] {
  const keys = new Set(arr(obj(d.expectedAnswer)['optionIds']).map(String));
  return arr(obj(d.body)['options']).map((o) => {
    const opt = obj(o);
    const id = String(opt['id'] ?? '');
    return { id, text: str(opt['text']), correct: keys.has(id) };
  });
}

function keyTextOf(d: AdminDraft, options: DraftView['options'], lang: 'ar' | 'en'): string | null {
  const e = obj(d.expectedAnswer);
  let text: string;
  switch (d.type) {
    case 'multiple_choice':
      text = (options ?? []).filter((o) => o.correct).map((o) => o.text).join(lang === 'ar' ? '، ' : ', ');
      break;
    case 'true_false':
      if (typeof e['value'] !== 'boolean') return null;
      return e['value'] ? (lang === 'ar' ? 'صح' : 'True') : lang === 'ar' ? 'خطأ' : 'False';
    case 'fill_blank':
      text = arr(e['blanks'])
        .map((b) => str(arr(obj(b)['accept'])[0]))
        .filter(Boolean)
        .join(lang === 'ar' ? '، ' : ', ');
      break;
    default:
      text = str(e['modelAnswer']);
  }
  return text ? isolateForeignRuns(text) : null;
}

function verdictOf(d: AdminDraft): VerdictKey {
  // Only a row whose stored key basis is the verifier's word says so; its raw verdict code is never enough alone.
  if (d.keyBasis === 'verified') return 'qbAdminVerdictVerified';
  const key = obj(obj(d.verification)['key']);
  switch (key['code']) {
    case 'no_key': return 'qbAdminVerdictNoKey';
    case 'verifier_unreachable': return 'qbAdminVerdictUnreachable';
    case 'undecided': return 'qbAdminVerdictUndecided';
    case 'key_unlinked': return 'qbAdminVerdictUnlinked';
    default: return 'qbAdminVerdictNone';
  }
}

const GROUNDING_KEY: Record<'supported' | 'weak' | 'uncheckable', GroundingKey> = {
  supported: 'qbAdminGroundingSupported',
  weak: 'qbAdminGroundingWeak',
  uncheckable: 'qbAdminGroundingUncheckable',
};

/** One card's words and flags. Never throws: a body of the wrong shape gives empty text, not an error. */
export function draftView(d: AdminDraft, lang: 'ar' | 'en'): DraftView {
  const isMcq = d.type === 'multiple_choice';
  const options = isMcq ? mcqOptions(d) : null;
  const label = d.lessonLabel;
  const checked = d.keyBasis === 'verified';
  return {
    id: d.id,
    lessonTitle: label ? (lang === 'ar' ? label.ar : label.en) : d.lessonId,
    stem: bankQuestionStem(d, lang === 'ar'),
    options: options ? options.map((o) => ({ ...o, text: isolateForeignRuns(o.text) })) : null,
    keyText: keyTextOf(d, options, lang),
    marks: Number.isFinite(d.marks) ? d.marks : 0,
    basisLabelKey: keyBasisBadge(d.keyBasis).labelKey,
    checkedByVerifier: checked,
    verdictKey: verdictOf(d),
    groundingKey: d.grounding ? GROUNDING_KEY[d.grounding.status] ?? null : null,
    weakGrounding: d.grounding?.status === 'weak',
    chemistryNoVerifier: d.subject === 'chem' && !checked,
  };
}

export interface ReportView {
  id: string;
  lessonTitle: string;
  stem: string;
  options: DraftView['options'];
  keyText: string | null;
  basisLabelKey: BankBadgeLabelKey;
  checkedByVerifier: boolean;
  verdictKey: VerdictKey;
  reporterName: string;
  /** The teacher's words, or null when they gave none (the screen then says so). */
  reason: string | null;
  openCount: number;
  /** The question is already out of the bank (an earlier approval, or the retire screen). */
  retired: boolean;
  open: boolean;
  chemistryNoVerifier: boolean;
}

/** Mirrors the server's `subjectOf` (api-server `modules/questionBank/adminBody.ts`): the subject is the lesson id's prefix. */
function subjectOfLesson(lessonId: string): 'math' | 'chem' | null {
  if (lessonId.startsWith('kbl-math-')) return 'math';
  if (lessonId.startsWith('kbl-chem-')) return 'chem';
  return null;
}

/** A report card's words. The question part is the draft card's own, so the key, basis and verdict read the same in both queues. */
export function reportView(r: AdminReport, lang: 'ar' | 'en'): ReportView {
  const d = draftView(
    {
      id: r.questionId,
      lessonId: r.lessonId,
      lessonLabel: r.lessonLabel,
      subject: subjectOfLesson(r.lessonId),
      type: r.type,
      body: r.body,
      expectedAnswer: r.expectedAnswer,
      difficulty: 'standard',
      marks: 0,
      keyBasis: r.keyBasis,
      verification: r.verification,
      grounding: null,
      status: 'approved',
      model: null,
      createdAt: r.createdAt,
    },
    lang,
  );
  const reason = str(r.reason).trim();
  return {
    id: r.id,
    lessonTitle: d.lessonTitle,
    stem: d.stem,
    options: d.options,
    keyText: d.keyText,
    basisLabelKey: d.basisLabelKey,
    checkedByVerifier: d.checkedByVerifier,
    verdictKey: d.verdictKey,
    reporterName: isolateForeignRuns(str(r.reporterName)),
    reason: reason ? isolateForeignRuns(reason) : null,
    openCount: Number.isFinite(r.openCount) ? r.openCount : 0,
    retired: r.questionStatus === 'retired',
    open: r.status === 'open',
    chemistryNoVerifier: d.chemistryNoVerifier,
  };
}

/**
 * After a reload, a page past the end (the last page was approved or retired away) is empty while rows remain
 * earlier: the offset of the last non-empty page, or 0. Null when the page is fine (or already the first).
 */
export function pageAfterEmptyReload(offset: number, itemCount: number, total: number): number | null {
  if (itemCount > 0 || offset <= 0) return null;
  const last = total > 0 ? Math.floor((total - 1) / ADMIN_PAGE_SIZE) * ADMIN_PAGE_SIZE : 0;
  return Math.min(last, Math.max(0, offset - ADMIN_PAGE_SIZE));
}

export function toggleSelection(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Adds every id of the page (`all`), or removes them, leaving other pages' picks alone. */
export function selectPage(selected: ReadonlySet<string>, ids: readonly string[], all: boolean): Set<string> {
  const next = new Set(selected);
  for (const id of ids) {
    if (all) next.add(id);
    else next.delete(id);
  }
  return next;
}
