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
 *
 * Task 4 added `sector_fraction` (geometry.ts), `g8_quartiles` (g8.ts) and `histogram_g9` (lessonFits.ts), recorded from the
 * unmodified templates in a commit of their own, generated twice and byte-identical; the 18 entries above are unchanged.
 */
import { createHash } from 'node:crypto';
import { STATS_TOPICS } from '../stats.ts';
import { G5_TOPICS } from '../g5.ts';
import { GEOMETRY_TOPICS } from '../geometry.ts';
import { G8_TOPICS } from '../g8.ts';
import { LESSON_FIT_TOPICS } from '../lessonFits.ts';
import { seeded } from './shapesGoldenDraw.ts';

export { seeded };

/** Every template the hooks touch, with the grades it serves. */
export const HOOKED_MORE: Array<{ id: string; grades: number[]; from: 'stats' | 'g5' | 'geometry' | 'g8' | 'lessonFits'; noWord?: boolean }> = [
  { id: 'read_data_tally_g2', grades: [2], from: 'stats' },
  { id: 'line_graph_g5', grades: [5], from: 'g5' },
  { id: 'double_bar_g5', grades: [5], from: 'g5' },
  // Task 4 (pie, box plot, histogram). None of the three reads `word` (the unmodified templates destructure `rng` / `diff`
  // only, and a `/word` hash was checked equal to the plain one), so only the plain draw is recorded: a variant that does not
  // differ pins nothing twice.
  { id: 'sector_fraction', grades: [6], from: 'geometry', noWord: true },
  { id: 'g8_quartiles', grades: [8], from: 'g8', noWord: true },
  { id: 'histogram_g9', grades: [9], from: 'lessonFits', noWord: true },
];
const SOURCES = { stats: STATS_TOPICS, g5: G5_TOPICS, geometry: GEOMETRY_TOPICS, g8: G8_TOPICS, lessonFits: LESSON_FIT_TOPICS } as const;
export const TIERS = ['easy', 'medium', 'hard'] as const;
export const SEEDS = 200;

export function drawMoreGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grades, from, noWord } of HOOKED_MORE) {
    const topic = SOURCES[from].find(t => t.id === id);
    if (!topic) throw new Error(`no template ${id}`);
    for (const grade of grades) {
      for (const diff of TIERS) {
        for (const asWord of noWord ? [false] : [false, true]) {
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
