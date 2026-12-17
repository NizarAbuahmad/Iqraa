/**
 * The question bank's pure helpers: types of the list DTO, the key-basis badge, the book note, a card's stem,
 * which lessons an evaluation can save to, and error classification. Free of React Native imports so
 * `node --test` can load it.
 */
import { getObjectiveById, lessonIdsForObjectiveIds } from '@workspace/curriculum';
import { bookItemNote } from './bookItemNote.ts';

export type BankType =
  | 'multiple_choice'
  | 'true_false'
  | 'matching'
  | 'fill_blank'
  | 'short_answer'
  | 'open_ended'
  | 'problem_solving'
  | 'practical_task';
export type BankKeyBasis = 'verified' | 'computed' | 'book-key' | 'admin_approved_ai' | 'ai_unchecked' | 'teacher';

export interface BankQuestion {
  id: string;
  lessonId: string;
  type: BankType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  rubric: Record<string, unknown> | null;
  difficulty: 'basic' | 'standard' | 'advanced';
  marks: number;
  gradingMode: string;
  keyBasis: BankKeyBasis;
  verification: Record<string, unknown> | null;
  origin: string;
  mine: boolean;
}

export interface BankListQuery {
  lessonId: string;
  scope?: 'catalog' | 'mine' | 'all';
  type?: BankType;
  difficulty?: 'basic' | 'standard' | 'advanced';
  limit?: number;
  offset?: number;
}

export type BadgeKind = 'checked' | 'computed' | 'owned' | 'unchecked' | 'approved';
/** Declared here, not as `TranslationKey`: the locale entries arrive in a later change, which pins that each exists. */
export type BankBadgeLabelKey = 'qbBadgeChecked' | 'qbBadgeComputed' | 'qbBadgeOwned' | 'qbBadgeUnchecked' | 'qbBadgeApproved';

/** What a card says about its key. A teacher's own key is «owned», never «checked»: nothing verified it. */
export function keyBasisBadge(keyBasis: BankKeyBasis): { kind: BadgeKind; labelKey: BankBadgeLabelKey } {
  switch (keyBasis) {
    case 'verified':
    case 'book-key':
      return { kind: 'checked', labelKey: 'qbBadgeChecked' };
    case 'computed':
      return { kind: 'computed', labelKey: 'qbBadgeComputed' };
    case 'teacher':
      return { kind: 'owned', labelKey: 'qbBadgeOwned' };
    case 'admin_approved_ai':
      return { kind: 'approved', labelKey: 'qbBadgeApproved' };
    default:
      return { kind: 'unchecked', labelKey: 'qbBadgeUnchecked' };
  }
}

/** The catalog's book rows keep their citation and status label in `verification`; `bookItemNote` reads them under the generator's keys. */
export function bankBookNote(q: Pick<BankQuestion, 'origin' | 'verification'>, lang: 'ar' | 'en'): string | null {
  if (q.origin !== 'book' || !q.verification) return null;
  const v = q.verification;
  return bookItemNote(
    {
      generator: 'book',
      bookCitationAr: v['citationAr'],
      bookCitationEn: v['citationEn'],
      bookLabelAr: v['labelAr'],
      bookLabelEn: v['labelEn'],
    },
    lang,
  );
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const textsOf = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map(x => (x && typeof x === 'object' ? str((x as Record<string, unknown>)['text']) : '')).filter(Boolean)
    : [];

/** The text to show on a card. Never throws: a body of the wrong shape gives ''. */
export function bankQuestionStem(q: Pick<BankQuestion, 'type' | 'body'>, isAr: boolean): string {
  const b = q.body && typeof q.body === 'object' ? q.body : {};
  switch (q.type) {
    case 'multiple_choice':
      return str(b['stem']);
    case 'true_false':
      return str(b['statement']);
    case 'fill_blank':
      return str(b['template']);
    case 'matching': {
      const left = textsOf(b['left']);
      const right = textsOf(b['right']);
      return left.map((l, i) => (right[i] ? `${l} ↔ ${right[i]}` : l)).join(isAr ? '، ' : ', ');
    }
    case 'problem_solving':
      return [str(b['prompt']), str(b['scenario'])].filter(Boolean).join('\n');
    default:
      return str(b['prompt']);
  }
}

/** The curriculum lessons an evaluation's objectives belong to, once each, in order; an id with no lesson (`prior:…`) is dropped. */
export function lessonCandidates(objectiveIds: readonly string[]): string[] {
  return lessonIdsForObjectiveIds(objectiveIds);
}

/** The lesson a question saved against this objective is filed under. */
export function saveLessonId(objectiveId: string): string | undefined {
  return getObjectiveById(objectiveId)?.lessonId;
}

const BANK_TYPES: readonly string[] = [
  'multiple_choice',
  'true_false',
  'matching',
  'fill_blank',
  'short_answer',
  'open_ended',
  'problem_solving',
  'practical_task',
];

/** Only the eight bank types can be saved; read-aloud and dictation have no bank row. */
export function isBankSaveable(type: string): type is BankType {
  return BANK_TYPES.includes(type);
}

export type BankFailure =
  | 'disabled'
  | 'not_found'
  | 'not_draft'
  | 'objective_required'
  | 'competency_required'
  | 'too_many'
  | 'rate_limited'
  | 'offline'
  | 'other';

export function classifyBankError(err: unknown): BankFailure {
  if (err instanceof TypeError) return 'offline';
  if (!err || typeof err !== 'object') return 'other';
  const status = (err as { status?: unknown }).status;
  const code = (err as { code?: unknown }).code;
  if (typeof status !== 'number') return 'other';
  if (status === 404) return typeof code === 'string' && code ? 'not_found' : 'disabled';
  if (status === 409) return 'not_draft';
  if (status === 429) return 'rate_limited';
  if (status === 400) {
    if (code === 'objective_required') return 'objective_required';
    if (code === 'competency_required') return 'competency_required';
    if (code === 'too_many_questions') return 'too_many';
  }
  return 'other';
}
