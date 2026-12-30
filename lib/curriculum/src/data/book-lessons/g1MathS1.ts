/**
 * Grade 1 maths, semester 1 — the lesson book packs, one file per unit in `./g1/`.
 * Pages are the printed page numbers. A book picture is redrawn with the same count, length or time:
 * that is the data.
 */
import type { BookPackFile } from '../../bookLessons.ts';
import u0 from './g1/u0.ts';
import u1 from './g1/u1.ts';
import u2 from './g1/u2.ts';
import u3 from './g1/u3.ts';
import u4 from './g1/u4.ts';
import u5 from './g1/u5.ts';

const pack: BookPackFile = {
  sourceId: 'g1-math-s1-student-book',
  lessons: [...u0, ...u1, ...u2, ...u3, ...u4, ...u5],
};

export default pack;
