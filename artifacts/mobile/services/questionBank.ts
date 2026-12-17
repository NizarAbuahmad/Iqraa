/**
 * The question bank's pure helpers: types of the list DTO, the key-basis badge, the book note, a card's stem,
 * which lessons an evaluation can save to, and error classification. Free of React Native imports so
 * `node --test` can load it.
 */
import { getObjectiveById, lessonIdsForObjectiveIds } from '@workspace/curriculum';
import { bookItemNote } from './bookItemNote.ts';
import { questionText } from './evaluationQuestionText.ts';
import type { EvaluationQuestion } from './evaluations.ts';
import { isPaperQuestion } from './paperQuestion.ts';
import { lessonPickerParams } from './lessonPrep.ts';
import { carriedLessonTopic } from './pickedLesson.ts';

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

export type BadgeKind = 'checked' | 'computed' | 'teacher-key' | 'owned' | 'unchecked' | 'approved';
/** Declared here, not as `TranslationKey`: the locale entries arrive in a later change, which pins that each exists. */
export type BankBadgeLabelKey = 'qbBadgeChecked' | 'qbBadgeComputed' | 'qbBadgeBookKey' | 'qbBadgeOwned' | 'qbBadgeUnchecked' | 'qbBadgeApproved';

/** What a card says about its key. A teacher's own key is «owned», never «checked»: nothing verified it. */
export function keyBasisBadge(keyBasis: BankKeyBasis): { kind: BadgeKind; labelKey: BankBadgeLabelKey } {
  switch (keyBasis) {
    case 'verified':
      return { kind: 'checked', labelKey: 'qbBadgeChecked' };
    case 'book-key': // the guide prints this answer; nothing here re-checked it, so it never wears «checked»
      return { kind: 'teacher-key', labelKey: 'qbBadgeBookKey' };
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

/**
 * The text to show on a card: exactly what the evaluation review screen prints for the same body
 * (`questionText`), so a question reads the same in the bank and on the paper. Never throws: a body of the wrong
 * shape gives ''.
 */
export function bankQuestionStem(q: Pick<BankQuestion, 'type' | 'body'> | null | undefined, isAr: boolean): string {
  if (!q || !q.body || typeof q.body !== 'object') return '';
  try {
    const text = questionText({ type: q.type, body: q.body, expectedAnswer: {} } as unknown as EvaluationQuestion, isAr);
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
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

/**
 * The lesson an editor question would be saved under, or undefined when the bank cannot take it: a type outside the
 * eight, a paper question (an empty body: nothing to save), a copy that came from the bank, or an objective with no curriculum lesson.
 */
export function saveTargetLesson(
  q: { type: string; objectiveId: string; body?: Record<string, unknown> | null; aiMetadata?: Record<string, unknown> | null },
): string | undefined {
  if (!isBankSaveable(q.type) || isPaperQuestion(q)) return undefined;
  // A question that came from the bank is already there: offering to save it back is noise.
  if (typeof q.aiMetadata?.['bankQuestionId'] === 'string') return undefined;
  return saveLessonId(q.objectiveId);
}

export type BankFailure =
  | 'disabled'
  | 'not_found'
  | 'not_draft'
  | 'objective_required'
  | 'competency_required'
  | 'paper_full'
  | 'rate_limited'
  | 'offline'
  | 'other';

export function classifyBankError(err: unknown): BankFailure {
  if (err instanceof TypeError) return 'offline';
  if (err && typeof err === 'object' && (err as { name?: unknown }).name === 'AbortError') return 'offline';
  if (!err || typeof err !== 'object') return 'other';
  const status = (err as { status?: unknown }).status;
  const code = (err as { code?: unknown }).code;
  if (typeof status !== 'number') return 'other';
  if (status === 404) return typeof code === 'string' && code ? 'not_found' : 'disabled'; // evaluation_not_found is a coded 404 too
  if (status === 409) return 'not_draft';
  if (status === 429) return 'rate_limited';
  if (status === 400) {
    if (code === 'objective_required') return 'objective_required';
    if (code === 'competency_required') return 'competency_required';
    if (code === 'too_many_questions') return 'paper_full'; // the evaluation holds 50; the 20-per-call cap is the screen's own
  }
  return 'other';
}

/** The `qb*` string that explains a failure, shared by every place a bank call can fail. */
export function bankFailureKey(f: BankFailure):
  'qbErrDisabled' | 'qbErrNotFound' | 'qbErrNotDraft' | 'qbErrObjective' | 'qbErrCompetency' | 'qbErrPaperFull' | 'qbErrRate' | 'qbErrOffline' | 'qbErrOther' {
  switch (f) {
    case 'disabled': return 'qbErrDisabled';
    case 'not_found': return 'qbErrNotFound';
    case 'not_draft': return 'qbErrNotDraft';
    case 'objective_required': return 'qbErrObjective';
    case 'competency_required': return 'qbErrCompetency';
    case 'paper_full': return 'qbErrPaperFull';
    case 'rate_limited': return 'qbErrRate';
    case 'offline': return 'qbErrOffline';
    default: return 'qbErrOther';
  }
}

/**
 * Route params for «من البنك»: the evaluation to add to and, when its objectives resolve to a lesson, that lesson (the first,
 * in the evaluation's own order) with its title and the picker positions that open the screen on it. With none, the evaluation alone.
 */
export function bankScreenParams(
  evaluationId: string,
  objectiveIds: readonly string[],
  lang: 'ar' | 'en',
): { evaluationId: string; lessonId?: string; topic?: string; gradeIdx?: string; subjectIdx?: string } {
  const lessonId = lessonCandidates(objectiveIds)[0];
  if (!lessonId) return { evaluationId };
  // A lesson without picker positions would open on the default scope (the first grade and subject): carry none rather than a mismatch.
  const picker = lessonPickerParams(lessonId, lang);
  // The screen takes a carried lesson only together with its topic (the same pair every `/ai-tools/*` screen is opened with).
  const topic = carriedLessonTopic(lessonId, lang);
  return picker && topic ? { evaluationId, lessonId, topic, ...picker } : { evaluationId };
}

export const COMPETENCY_CHOICES = [
  { key: 'knowledge', labelKey: 'competencyKnowledge' },
  { key: 'understanding', labelKey: 'competencyUnderstanding' },
  { key: 'application', labelKey: 'competencyApplication' },
  { key: 'critical_thinking', labelKey: 'competencyCriticalThinking' },
] as const;
export type CompetencyChoice = (typeof COMPETENCY_CHOICES)[number]['key'];

/**
 * The evaluation's objective that belongs to the lesson being browsed, only when there is exactly one. Never any other, and
 * never a pick among several: a guess files a question under the wrong outcome, so the teacher chooses.
 */
export function objectiveForLesson(objectiveIds: readonly string[] | undefined, lessonId: string | undefined): string | undefined {
  if (!lessonId) return undefined;
  const here = objectiveIds?.filter(id => saveLessonId(id) === lessonId) ?? [];
  return here.length === 1 ? here[0] : undefined;
}

/** An evaluation's objectives split for the choose step: those of the browsed lesson first, the rest after; ids with no curriculum lesson are dropped. */
export function splitObjectives(objectiveIds: readonly string[] | undefined, lessonId: string | undefined): { here: string[]; other: string[] } {
  const here: string[] = [];
  const other: string[] = [];
  for (const id of objectiveIds ?? []) {
    const lesson = saveLessonId(id);
    if (lesson === undefined) continue;
    (lesson === lessonId ? here : other).push(id);
  }
  return { here, other };
}
