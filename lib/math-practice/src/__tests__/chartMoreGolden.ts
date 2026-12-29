/**
 * The golden draw for the six templates the chart figures of slice 4b hook into (question figures slice 4b, tasks 3 and 4; the
 * same discipline as `chartGolden.ts`): the Grade 2 tally comparison, the Grade 5 line graph and double bar graph, the Grade 6
 * pie, the Grade 8 quartiles and the Grade 9 histogram.
 *
 * `figures` off must leave a draw byte for byte what it was before the hook existed: the same item AND the same position
 * in the random stream. This builds one hash per (template, grade, difficulty) over 200 seeds of `{ item, next rng value }`.
 * The fixture `fixtures/chartMoreGolden.json` was generated from the unmodified templates (the three of task 3 in the commit
 * before their hooks, the three of task 4 in the commit before theirs, each generated twice, byte-identical), and the final
 * review round regenerated it from the templates at the plan's own commit `06d6f68b` and got the same hashes for every key it
 * kept; it dropped the keys that were duplicates (see `HOOKED_MORE`).
 *
 * The Grade 2 tally lesson «تفسير البيانات الممثلة بجدول الإشارات» is served by `read_data_tally_g2` (the pool 4, 6, 10, 11
 * of the `readData` factory), not by `read_data_g12`, whose pool has no tally comparison: the golden names the one that is
 * hooked. (`read_data_g12` is already pinned by `chartGolden.ts`.)
 */
import { createHash } from 'node:crypto';
import { STATS_TOPICS } from '../stats.ts';
import { G5_TOPICS } from '../g5.ts';
import { GEOMETRY_TOPICS } from '../geometry.ts';
import { G8_TOPICS } from '../g8.ts';
import { LESSON_FIT_TOPICS } from '../lessonFits.ts';
import { seeded } from './shapesGoldenDraw.ts';

export { seeded };

/**
 * Every template the hooks touch, with the grades it serves.
 *
 * `figures` is the only thing a hook reads, and none of the six reads `word`: a `/word` draw was checked equal to the plain one when
 * the golden was recorded, so only the plain draw is stored (a variant that does not differ pins nothing twice). Likewise a tier that
 * hashes the same as another is stored once (`sameAs`: `read_data_tally_g2` ignores the tier entirely,
 * `g8_quartiles` hard draws as medium). `sector_fraction` has asked different kinds per tier since the difficulty audit, so its
 * three hashes were recorded from that template. The equalities themselves are asserted live, from the current templates, by
 * `chartMoreGolden.test.ts` through `drawVariant`: a hook that made a figure-off draw depend on `word` or on a tier would break one of
 * them (final review round: duplicate stored hashes dropped, the protection kept).
 */
export const HOOKED_MORE: Array<{ id: string; grades: number[]; from: 'stats' | 'g5' | 'geometry' | 'g8' | 'lessonFits'; sameAs?: Partial<Record<(typeof TIERS)[number], (typeof TIERS)[number]>> }> = [
  { id: 'read_data_tally_g2', grades: [2], from: 'stats', sameAs: { medium: 'easy', hard: 'easy' } },
  { id: 'line_graph_g5', grades: [5], from: 'g5' },
  { id: 'double_bar_g5', grades: [5], from: 'g5' },
  { id: 'sector_fraction', grades: [6], from: 'geometry' },
  { id: 'g8_quartiles', grades: [8], from: 'g8', sameAs: { hard: 'medium' } },
  { id: 'histogram_g9', grades: [9], from: 'lessonFits' },
];
const SOURCES = { stats: STATS_TOPICS, g5: G5_TOPICS, geometry: GEOMETRY_TOPICS, g8: G8_TOPICS, lessonFits: LESSON_FIT_TOPICS } as const;
export const TIERS = ['easy', 'medium', 'hard'] as const;
export const SEEDS = 200;

/** The hash of one (template, grade, tier, word) variant over 200 seeds of `{ item, next rng value }`, figures off. */
export function drawVariant(id: string, grade: number, diff: (typeof TIERS)[number], asWord: boolean): string {
  const entry = HOOKED_MORE.find(h => h.id === id);
  if (!entry) throw new Error(`no hooked template ${id}`);
  const topic = SOURCES[entry.from].find(t => t.id === id);
  if (!topic) throw new Error(`no template ${id}`);
  const rows: unknown[] = [];
  for (let s = 0; s < SEEDS; s++) {
    const rng = seeded(s * 7919 + 11);
    const item = topic.make({ rng, diff, grade, ...(asWord ? { word: true } : {}) });
    rows.push([item, rng()]);
  }
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

export function drawMoreGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grades, sameAs } of HOOKED_MORE) {
    for (const grade of grades) {
      for (const diff of TIERS) {
        if (sameAs?.[diff]) continue;
        out[`${id}/${grade}/${diff}`] = drawVariant(id, grade, diff, false);
      }
    }
  }
  return out;
}
