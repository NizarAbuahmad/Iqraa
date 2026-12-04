/**
 * The pure half of the answer-diagnosis card (components/results/GapDiagnosis.tsx):
 * how the option bars are drawn, the "11 of 26 chose (ب)" sentence, and when the
 * area shows at all. No react-native import, so bare `node --test` can load it
 * (services/__tests__/answerDiagnosis.test.ts).
 *
 * Design: docs/superpowers/specs/2026-12-04-answer-diagnosis-design.md.
 */
import type { QuestionTally } from './evaluations.ts';

export type OptionBar = {
  id: string;
  text: string;
  count: number;
  isKey: boolean;
  /** The most-chosen wrong option: drawn in the weak tone. */
  isTop: boolean;
  /** 0-100, of those who answered or skipped the question. */
  widthPct: number;
};

export function barsFor(q: QuestionTally): OptionBar[] {
  return q.options.map(o => ({
    id: o.id,
    text: o.text,
    count: o.count,
    isKey: o.isKey,
    isTop: q.topDistractor?.id === o.id,
    widthPct: q.sat > 0 ? Math.round((o.count / q.sat) * 100) : 0,
  }));
}

/** The i18n key and its arguments for the one-line summary, or null with no wrong choice. */
export function topSentence(
  q: QuestionTally,
): { key: 'diagTopSentence' | 'diagTopSentenceTf'; args: string[] } | null {
  const top = q.topDistractor;
  if (!top) return null;
  const base = [String(top.count), String(q.sat), top.text];
  if (q.type === 'true_false') {
    const key = q.options.find(o => o.isKey)?.text ?? '';
    return { key: 'diagTopSentenceTf', args: [...base, key] };
  }
  return { key: 'diagTopSentence', args: base };
}

/**
 * `hidden`: nothing to say about this objective, so the gap row is unchanged.
 * `small_class`: there is a candidate pattern but fewer than 8 papers, so the
 * tally shows with a line saying it is too early to call it a pattern.
 * `ready`: at least one question is a real pattern.
 */
export function objectiveState(
  tallies: QuestionTally[] | undefined,
  classBigEnough: boolean,
): 'hidden' | 'small_class' | 'ready' {
  if (!tallies || !tallies.some(q => q.candidate)) return 'hidden';
  if (tallies.some(q => q.pattern)) return 'ready';
  return classBigEnough ? 'hidden' : 'small_class';
}

export function shortStem(stem: string, max = 90): string {
  const s = stem.trim();
  return s.length <= max ? s : `${s.slice(0, max)}…`;
}

/** The copy for a failed diagnosis: the existing spent-budget wording for a cap, otherwise a generic one. */
export function diagnosisErrorKey(err: unknown): 'aiQuotaSpent' | 'diagFailed' {
  const code = (err as { code?: unknown } | null)?.code;
  return code === 'budget_exceeded' || code === 'user_quota_exceeded' ? 'aiQuotaSpent' : 'diagFailed';
}
