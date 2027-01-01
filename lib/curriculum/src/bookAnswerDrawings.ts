/**
 * The drawing that answers a book question («أمثل متجه السرعة بيانيا»), shown by the
 * slide presenter only with the answer. Redrawn by us to scale, not the book's image,
 * and only where the question fixes the picture exactly: a unit is a centimetre at the
 * scale the book's answer chooses. Directions off the half-unit grid (30°, 45°) are
 * left out rather than drawn at the wrong angle.
 *
 * Here and not in `data/book-lessons`: those files are generated, and a rebuild would
 * drop a hand-added field.
 */
import type { BookVisual } from './bookLessons.ts';

const from: [number, number] = [0, 0];
// A label is a short letter name; the gate refuses «2v» or «−v», so those arrows go bare.
const arrows = (...list: [to: [number, number], label?: string][]): BookVisual => ({
  kind: 'vectors',
  vectors: list.map(([to, label]) => ({ from, to, ...(label ? { label } : {}) })),
});

export const BOOK_ANSWER_DRAWINGS: Record<string, BookVisual> = {
  // Unit 1, pp.10 and 13.
  'g10-phys-s1-u1l1-a7': arrows([[0, 3], 'v']),
  'g10-phys-s1-u1l1-a14': arrows([[4, 0], 'v']),
  'g10-phys-s1-u1l1-a15': arrows([[8, 0]]),
  'g10-phys-s1-u1l1-a16': arrows([[-2, 0]]),
  'g10-phys-s1-u1l1-a17': arrows([[-4, 0]]),
  'g10-phys-s1-u1l1-a18': arrows([[-4, -3], 'F']),
  'g10-phys-s1-u1l1-a19': arrows([[6, 4.5]]),
  // The free-body diagram of a hanging mass, p.35.
  'g10-phys-s1-u2l3-a43': arrows([[0, 3], 'F'], [[0, -3], 'Fg']),
};
