/**
 * The golden draw for the templates the slice-4c figures hook into: `grouped_g6` (G6 «الجداول والمخططات التكرارية ذات الفئات»),
 * `grouped_g9` (the SAME factory, never hooked: pinned to prove the grade guard keeps Grade 9 untouched) and `cumulative` (G10
 * «المنحنى التكراري التراكمي»). `histogram_g9` (hooked for its kind 4) is already pinned by `chartMoreGolden.ts`, unchanged.
 * Recorded from the unmodified templates in the commit before any hook, generated twice, byte-identical.
 */
import { createHash } from 'node:crypto';
import { STATS_TOPICS } from '../stats.ts';
import { seeded, TIERS, SEEDS } from './chartMoreGolden.ts';

export const HOOKED_CLASSES: Array<{ id: string; grade: number }> = [
  { id: 'grouped_g6', grade: 6 },
  { id: 'grouped_g9', grade: 9 },
  { id: 'cumulative', grade: 10 },
];

export function drawClassVariant(id: string, grade: number, diff: (typeof TIERS)[number], asWord: boolean): string {
  const topic = STATS_TOPICS.find(t => t.id === id);
  if (!topic) throw new Error(`no template ${id}`);
  const rows: unknown[] = [];
  for (let s = 0; s < SEEDS; s++) {
    const rng = seeded(s * 7919 + 11);
    const item = topic.make({ rng, diff, grade, ...(asWord ? { word: true } : {}) });
    rows.push([item, rng()]);
  }
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

export function drawClassesGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grade } of HOOKED_CLASSES) for (const diff of TIERS) out[`${id}/${grade}/${diff}`] = drawClassVariant(id, grade, diff, false);
  return out;
}
