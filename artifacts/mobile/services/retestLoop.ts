/**
 * The re-check loop («اختبار قصير للتحقق») on the teacher's side: which gaps are
 * pre-ticked, when the button shows, what a refusal says, and what the
 * before/after card prints. No React Native here, so `node --test` can load it.
 *
 * The numbers mirror the server (`retestPlan.ts`, `retestComparison.ts`): a gap
 * is a class percent under 60, a re-check covers at most three, and a chain of
 * re-checks stops after two. Design: docs/superpowers/specs/2026-12-05-gap-retest-loop-design.md.
 */
import { addDays } from './homework.ts';

export const RETEST_GAP_PERCENT = 60;
export const RETEST_MAX_OBJECTIVES = 3;
/** An exam, its re-check, and one re-check of that: after this it is a conversation, not a paper. */
export const RETEST_MAX_DEPTH = 2;
/** Teaching needs a few days to land before the re-check: the suggested date on the draft. */
export const RETEST_DAYS_AHEAD = 3;
/** A before/after under this many points either way reads as "about the same". */
const FLAT_POINTS = 5; // judgment, not measured

export interface GapScore {
  objectiveId: string;
  percent: number;
  marksLost: number;
  title?: string;
  titleAr?: string;
}

/** Objectives the class is under the line on, most marks lost first. */
export function retestCandidates<T extends GapScore>(scores: readonly T[]): T[] {
  return scores
    .filter(s => s.percent < RETEST_GAP_PERCENT)
    .sort((a, b) => b.marksLost - a.marksLost);
}

/** What is ticked when the sheet opens: the worst gaps, at most three. */
export function defaultRetestSelection(scores: readonly GapScore[]): string[] {
  return retestCandidates(scores).slice(0, RETEST_MAX_OBJECTIVES).map(s => s.objectiveId);
}

/** Tap on a row: unticks if ticked, ticks only while there is room. */
export function toggleRetestObjective(selected: readonly string[], id: string): string[] {
  if (selected.includes(id)) return selected.filter(x => x !== id);
  return selected.length >= RETEST_MAX_OBJECTIVES ? [...selected] : [...selected, id];
}

export interface RetestOfferInput {
  /** The exam this results screen is for. */
  status: 'draft' | 'published' | 'closed';
  /** Objectives the class is under the line on (`retestCandidates(...).length`). */
  candidateCount: number;
  /** Is this exam itself a re-check? */
  isRetest: boolean;
  /** For a re-check: is the paper it follows a re-check too? `null` while unknown. */
  sourceIsRetest: boolean | null;
  /** For a re-check: paired students still under the line, from the before/after block. */
  stillBelow: number | null;
}

/**
 * Whether the results screen offers the button. A re-check offers another only
 * while someone is still under the line and the chain is under its limit; if we
 * cannot tell how deep it is, it does not offer (a missing button is cheaper
 * than a third paper nobody asked for).
 */
export function offersRetest(i: RetestOfferInput): boolean {
  if (i.status === 'draft' || i.candidateCount === 0) return false;
  if (!i.isRetest) return true;
  return i.sourceIsRetest === false && (i.stillBelow ?? 0) > 0;
}

/** The suggested sitting date for the draft: a few days after today (Amman). */
export function suggestedRetestDate(today: string): string {
  return addDays(today, RETEST_DAYS_AHEAD);
}

export type RetestFailureKey =
  | 'retestFailNotSat'
  | 'retestFailNoMarked'
  | 'retestFailNoGaps'
  | 'retestFailNoTypes'
  | 'retestFailGeneric';

/** The line for a refused `POST /evaluations/:id/retest`. Anything unexpected is the generic one. */
export function retestFailureKey(err: unknown): RetestFailureKey {
  const code =
    typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined;
  switch (code) {
    case 'source_not_sat': return 'retestFailNotSat';
    case 'no_marked_papers': return 'retestFailNoMarked';
    case 'no_gaps': return 'retestFailNoGaps';
    case 'no_self_marking_types': return 'retestFailNoTypes';
    default: return 'retestFailGeneric';
  }
}

/** The `retest` block of `GET /evaluations/:id/insights` (absent on an ordinary exam). */
export interface RetestBlock {
  sourceId: string;
  sourceTitle: string;
  sourceTitleAr: string;
  audience: 'class';
  paired: number;
  tooFew: boolean;
  objectives: {
    objectiveId: string;
    title: string;
    titleAr: string;
    before: number;
    after: number;
    delta: number;
    belowBefore: number;
    belowAfter: number;
    students: number;
  }[];
  stillBelow: number;
}

export type DeltaTone = 'up' | 'flat' | 'down';
export const deltaTone = (delta: number): DeltaTone =>
  delta >= FLAT_POINTS ? 'up' : delta <= -FLAT_POINTS ? 'down' : 'flat';

export type RetestCard =
  | { kind: 'too_few'; paired: number }
  | {
      kind: 'figures';
      paired: number;
      stillBelow: number;
      rows: { objectiveId: string; title: string; before: number; after: number; tone: DeltaTone }[];
    };

/**
 * What the before/after card prints. Under the server's minimum it carries the
 * head-count only: a figure from a handful of students would be noise, and the
 * card must not invent one.
 */
export function retestCard(block: RetestBlock, lang: string): RetestCard {
  if (block.tooFew || block.objectives.length === 0) return { kind: 'too_few', paired: block.paired };
  return {
    kind: 'figures',
    paired: block.paired,
    stillBelow: block.stillBelow,
    rows: block.objectives.map(o => ({
      objectiveId: o.objectiveId,
      title: (lang === 'ar' ? o.titleAr : o.title) || o.titleAr || o.title || o.objectiveId,
      before: Math.round(o.before),
      after: Math.round(o.after),
      tone: deltaTone(o.delta),
    })),
  };
}
