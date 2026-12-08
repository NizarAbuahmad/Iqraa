/**
 * The golden draw for the three templates the tally, line graph and double bar figures hook into (question figures
 * slice 4b, task 3; the same discipline as `chartGolden.ts`).
 *
 * `figures` off must leave a draw byte for byte what it was before the hook existed: the same item AND the same position
 * in the random stream. This builds one hash per (template, grade, difficulty, word) over 200 seeds of
 * `{ item, next rng value }`. The fixture `fixtures/chartMoreGolden.json` was generated from the unmodified `stats.ts`
 * and `g5.ts`, in a commit of its own before any hook was edited (twice, and the two runs were byte-identical).
 *
 * The Grade 2 tally lesson «تفسير البيانات الممثلة بجدول الإشارات» is served by `read_data_tally_g2` (the pool 4, 6, 10, 11
 * of the `readData` factory), not by `read_data_g12`, whose pool has no tally comparison: the golden names the one that is
 * hooked. (`read_data_g12` is already pinned by `chartGolden.ts`.)
 */
import { createHash } from 'node:crypto';
import { STATS_TOPICS } from '../stats.ts';
import { G5_TOPICS } from '../g5.ts';
import { seeded } from './shapesGoldenDraw.ts';

export { seeded };

/** Every template the hooks touch, with the grades it serves. */
export const HOOKED_MORE: Array<{ id: string; grades: number[]; from: 'stats' | 'g5' }> = [
  { id: 'read_data_tally_g2', grades: [2], from: 'stats' },
  { id: 'line_graph_g5', grades: [5], from: 'g5' },
  { id: 'double_bar_g5', grades: [5], from: 'g5' },
];
export const TIERS = ['easy', 'medium', 'hard'] as const;
export const SEEDS = 200;

export function drawMoreGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grades, from } of HOOKED_MORE) {
    const topic = (from === 'stats' ? STATS_TOPICS : G5_TOPICS).find(t => t.id === id);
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
