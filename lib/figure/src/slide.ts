/**
 * The built-in early drawings (number line, counters, hundred chart, fact triangle) on a SLIDE.
 *
 * A slide either asks something (a question or challenge slide, a worked example shown as an attempt) or
 * teaches (an explanation slide). A drawing that leaves something for the class to find, such as an unknown
 * point on a number line, an empty cell on the hundred chart or the empty corner of a fact triangle, belongs
 * on a slide that asks: on a teaching slide it would be a blank nobody answers, and no figure has an answer
 * view yet. The server and the app call this one function, so they cannot disagree about which is which.
 */
import { resolveFigure } from './gate.ts';
import { PICTURE_KINDS } from './pictures.ts';
import type { Figure } from './types.ts';

/** The kinds a slide may draw. Graphs, vectors, angles, shapes and data charts have their own routes in. */
export const SLIDE_FIGURE_KINDS = ['number-line', 'counters', 'hundred-chart', 'fact-triangle', 'column-mult', ...PICTURE_KINDS] as const;
export type SlideFigureKind = (typeof SLIDE_FIGURE_KINDS)[number];

export const isSlideFigureKind = (kind: unknown): kind is SlideFigureKind =>
  (SLIDE_FIGURE_KINDS as readonly unknown[]).includes(kind);

/** Does this drawing leave something for the reader to find? Only the four slide kinds can say yes. */
export function figureAsks(figure: Figure): boolean {
  switch (figure.kind) {
    case 'number-line': return (figure.points ?? []).some(p => p.show === 'unknown');
    case 'hundred-chart': return figure.hidden.length > 0;
    case 'fact-triangle': return true;
    // An unsolved stacked sum leaves its product to find.
    case 'column-mult': return figure.solved !== true;
    default: return false;
  }
}

/**
 * `raw` as a slide's figure, or null. `question` is a slide that asks (the gate alone); `teaching` is one that
 * explains, which must draw nothing for the class to find. A bare figure and one already wrapped as
 * `{ kind: 'figure', figure }` (how a deck stores it) are both read.
 */
export function slideFigure(raw: unknown, role: 'question' | 'teaching'): Figure | null {
  const inner = raw !== null && typeof raw === 'object' && (raw as { kind?: unknown }).kind === 'figure'
    ? (raw as { figure?: unknown }).figure
    : raw;
  const figure = resolveFigure(inner);
  if (!figure || !isSlideFigureKind(figure.kind)) return null;
  return role === 'teaching' && figureAsks(figure) ? null : figure;
}
