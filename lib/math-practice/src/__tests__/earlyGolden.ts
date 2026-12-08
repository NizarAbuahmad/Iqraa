/**
 * The golden draw for the templates in `early.ts` the number-line and counters figures hook into (question
 * figures slice 3, ruling R1).
 *
 * `figures` off must leave a draw byte for byte what it was before the hook existed: the same item AND the
 * same position in the random stream, because everything drawn after it on a paper depends on it. This builds
 * one hash per (template, grade, difficulty, word) over 200 seeds of `{ item, next rng value }`. The fixture
 * `fixtures/earlyGolden.json` was generated from the unmodified `early.ts`, before any hook was added (twice,
 * and the two runs were byte-identical). The three `tens_ones_a` entries (built by the same hooked `tensOnes`
 * factory as `_b` and `_c`) were added afterwards, recorded the same way from a worktree of the recording commit
 * `cb350805`, never from hooked code; the other 39 entries are untouched.
 */
import { createHash } from 'node:crypto';
import { EARLY_TOPICS } from '../early.ts';
import { seeded } from './shapesGoldenDraw.ts';

export { seeded };

/** Every template the hooks touch, with the grades it serves and whether a word-problem slot can ask it. */
export const HOOKED: Array<{ id: string; grades: number[]; word?: boolean }> = [
  { id: 'line_add', grades: [1] },
  { id: 'line_sub', grades: [1] },
  { id: 'number_line_g2', grades: [2] },
  { id: 'skip_g1', grades: [1] },
  { id: 'skip_g2', grades: [2] },
  { id: 'skip_g3', grades: [3] },
  { id: 'tens_ones_a', grades: [1] },
  { id: 'tens_ones_b', grades: [1] },
  { id: 'tens_ones_c', grades: [1] },
  { id: 'make_ten', grades: [1] },
  { id: 'sub_make_ten_g1', grades: [1], word: true },
  { id: 'add_make_ten_g1', grades: [1], word: true },
];
export const TIERS = ['easy', 'medium', 'hard'] as const;
export const SEEDS = 200;

export function drawGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grades, word } of HOOKED) {
    const topic = EARLY_TOPICS.find(t => t.id === id);
    if (!topic) throw new Error(`no template ${id}`);
    for (const grade of grades) {
      for (const diff of TIERS) {
        for (const asWord of word ? [false, true] : [false]) {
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
