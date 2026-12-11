/**
 * The two sides of a figure. A question's figure carries the question's data and prints NOTHING of its answer: the blank
 * cell, the hidden corner. The teacher's key may redraw the SAME figure with the answer written in, but only for the kinds
 * whose answer is a thing drawn on the figure itself (a blank cell, a hidden corner). Every other kind keeps the rule
 * #1629 chose: the key shows no figure (a number line's unknown, a counters group, a chart's bars are asked about in words
 * and answered in words). Deciding which kinds is this file's job and nobody else's.
 */
import type { Figure } from './types.ts';

export type FigureSide = 'question' | 'answer';

/**
 * Does the key redraw this figure? A hundred chart with a blank cell (a chart with nothing blank asks about what is
 * printed, so its key has nothing to add) and every fact triangle (it always hides one corner). Never for a figure that
 * skipped the gate: the caller passes a gated one.
 */
export function hasAnswerView(figure: Figure): boolean {
  if (figure.kind === 'hundred-chart') return figure.hidden.length > 0;
  return figure.kind === 'fact-triangle';
}
