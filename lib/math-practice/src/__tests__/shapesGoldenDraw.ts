/**
 * The golden draw for the six templates the shape figures hook into (question figures slice 2, ruling R1).
 *
 * `figures` off must leave a draw byte for byte what it was before the hook existed: the same item AND the
 * same position in the random stream, because everything drawn after it on a paper depends on it. This builds
 * one hash per (template, grade, difficulty) over 200 seeds of `{ item, next rng value }`. The fixture
 * `fixtures/shapesGolden.json` was generated from the unmodified `geometry.ts`, before any hook was added.
 */
import { createHash } from 'node:crypto';
import { GEOMETRY_TOPICS } from '../geometry.ts';

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every template the hooks touch, with the grades it serves. */
export const HOOKED: Array<{ id: string; grades: number[] }> = [
  { id: 'perimeter', grades: [3, 4] },
  { id: 'area_rect', grades: [3, 4] },
  { id: 'area_triangle', grades: [6] },
  { id: 'circle_circumference', grades: [7] },
  { id: 'circle_area', grades: [7] },
  { id: 'pythagoras', grades: [8] },
];
export const TIERS = ['easy', 'medium', 'hard'] as const;
export const SEEDS = 200;

export function drawGolden(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { id, grades } of HOOKED) {
    const topic = GEOMETRY_TOPICS.find(t => t.id === id);
    if (!topic) throw new Error(`no template ${id}`);
    for (const grade of grades) {
      for (const diff of TIERS) {
        const rows: unknown[] = [];
        for (let s = 0; s < SEEDS; s++) {
          const rng = seeded(s * 7919 + 11);
          const item = topic.make({ rng, diff, grade });
          rows.push([item, rng()]);
        }
        out[`${id}/${grade}/${diff}`] = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
      }
    }
  }
  return out;
}
