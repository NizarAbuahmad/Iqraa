/**
 * Plain-data figures for the offline bank. No dependency on lib/figure on
 * purpose: these are the same JSON a model would write, and the app gates them
 * with `resolveFigure` before anything is drawn.
 */
export type RawVisual = { kind: string; [k: string]: unknown };

/** A line a child can read: 0–10 when everything fits, else 0–20. */
const windowFor = (...vals: number[]) => (Math.max(...vals) <= 10 ? 10 : 20);

export const lineVisual = (start: number, by: number, step = 1): RawVisual => ({
  kind: 'number-line', from: 0, to: windowFor(start, start + by), step, start, jumps: [{ from: start, by }],
});

export const plainLineVisual = (from: number, to: number, mark: number): RawVisual => ({
  kind: 'number-line', from, to, step: 1, start: mark,
});

/** `filled` dots shown; the rest of the ten are the child's answer, drawn only in the key's view. */
export const frameVisual = (filled: number): RawVisual => ({ kind: 'ten-frame', frames: [{ filled, added: 10 - filled }] });

export const chartMoveVisual = (n: number, by: 1 | -1 | 10 | -10): RawVisual => {
  const rowOf = (v: number) => Math.floor((v - 1) / 10);
  const a = Math.min(rowOf(n), rowOf(n + by));
  const b = Math.max(rowOf(n), rowOf(n + by));
  return { kind: 'hundred-chart', startRow: a, rows: b - a + 1, hidden: [], shaded: [], arrows: [{ from: n, by }] };
};

export const triangleVisual = (
  top: number, left: number, right: number, hidden: 'top' | 'left' | 'right', op: 'add' | 'mul' = 'add',
): RawVisual => ({ kind: 'fact-triangle', top, left, right, op, hidden });
