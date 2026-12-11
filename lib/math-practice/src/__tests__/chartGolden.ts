/**
 * The golden draw for the statistics templates the chart figures hook into (question figures slice 4, ruling R1).
 *
 * `figures` off must leave a draw byte for byte what it was before the hook existed: the same item AND the
 * same position in the random stream, because everything drawn after it on a paper depends on it. This builds
 * one hash per (template, grade, difficulty, word) over 200 seeds of `{ item, next rng value }`. The fixture
 * `fixtures/chartGolden.json` was generated from the unmodified `early.ts` and `stats.ts`, before any hook was
 * added (twice, and the two runs were byte-identical). `stats.ts` had no golden before this one.
 *
 * `read_data_g12` and `read_data_g34` are one factory (`readData`) with many kinds, and the kind is chosen after
 * the factory has already drawn, so the golden runs them across the grades each serves and every tier: a hook
 * placed after the kind is chosen must still leave all of those streams as they were.
 */
import { createHash } from 'node:crypto';
import { EARLY_TOPICS } from '../early.ts';
import { STATS_TOPICS } from '../stats.ts';
import { seeded } from './shapesGoldenDraw.ts';

export { seeded };

/** Every template the hooks touch, with the grades it serves; `word` marks a template a word-problem slot can ask. */
export const HOOKED: Array<{ id: string; grades: number[]; from: 'early' | 'stats' }> = [
  { id: 'picto_read_g1', grades: [1], from: 'early' },
  { id: 'picto_make_g1', grades: [1], from: 'early' },
  { id: 'read_data_g12', grades: [2], from: 'stats' },
  { id: 'read_data_g34', grades: [3, 4], from: 'stats' },
  { id: 'dot_plot_g4', grades: [4], from: 'stats' },
  { id: 'stem_leaf', grades: [7], from: 'stats' },
];
export const TIERS = ['easy', 'medium', 'hard'] as const;
export const SEEDS = 200;

export function drawGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grades, from } of HOOKED) {
    const topic = (from === 'early' ? EARLY_TOPICS : STATS_TOPICS).find(t => t.id === id);
    if (!topic) throw new Error(`no template ${id}`);
    for (const grade of grades) {
      for (const diff of TIERS) {
        for (const asWord of [false, true]) {
          const rows: unknown[] = [];
          for (let s = 0; s < SEEDS; s++) {
            const rng = seeded(s * 7919 + 11);
            const item = topic.make({ rng, diff, grade, ...(asWord ? { word: true } : {}) });
            rows.push([item, rng()]);
          }
          out[`${id}/${grade}/${diff}${asWord ? '/word' : ''}`] = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
        }
      }
    }
  }
  return out;
}
