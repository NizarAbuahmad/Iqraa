/**
 * Create's tools grid, bold direction (2026-12-09): six primary teaching tools as colour-blocked
 * tiles in a bento, every other tool in the compact list under it. Pure (no react-native import),
 * so `node --test` pins the slots (`services/__tests__/toolBento.test.ts`).
 *
 * The bento, in reading order (a 2-column grid; Arabic starts on the right):
 *   quiz (tall: two rows) | worksheet
 *                         | lesson plan
 *   slides (spans both columns)
 *   activity              | homework
 */
import type { ToolDef } from './toolCatalog.ts';

export type BentoSlot = 'tall' | 'tile' | 'wide';

/** Append, never insert: the slot list is the grid's order. */
export const BENTO: readonly { id: string; slot: BentoSlot }[] = [
  { id: 'quiz', slot: 'tall' },
  { id: 'worksheet', slot: 'tile' },
  { id: 'lesson-plan', slot: 'tile' },
  { id: 'slides', slot: 'wide' },
  { id: 'activity', slot: 'tile' },
  { id: 'homework', slot: 'tile' },
];

/** The tile row height, and the gap between tiles (the tall tile is two rows and a gap). */
export const BENTO_ROW = 132;
export const BENTO_GAP = 12;
export const BENTO_TALL = BENTO_ROW * 2 + BENTO_GAP;

export type BentoTool = { tool: ToolDef; slot: BentoSlot };

/**
 * Splits the grid's tools: the six that get a tile (in `BENTO` order, from `catalog` plus any
 * `extra` the catalog parks, like homework) and the rest, in their own order. A bento tool that
 * is nowhere to be found is skipped, never invented.
 */
export function splitBento(catalog: readonly ToolDef[], extra: readonly ToolDef[] = []): { bento: BentoTool[]; rest: ToolDef[] } {
  const pool = [...catalog, ...extra.filter(e => !catalog.some(c => c.id === e.id))];
  const bento: BentoTool[] = [];
  for (const { id, slot } of BENTO) {
    const tool = pool.find(t => t.id === id);
    if (tool) bento.push({ tool, slot });
  }
  const taken = new Set(BENTO.map(b => b.id));
  return { bento, rest: catalog.filter(t => !taken.has(t.id)) };
}
