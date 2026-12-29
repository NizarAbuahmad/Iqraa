/**
 * Grade 1 maths, semester 2 — the lesson book packs, one file per unit in `./g1/`.
 * Pages are the printed page numbers. A book picture is redrawn with the same count, length or time:
 * that is the data.
 */
import type { BookPackFile } from '../../bookLessons.ts';
import u6 from './g1/u6.ts';
import u7 from './g1/u7.ts';
import u8 from './g1/u8.ts';
import u9 from './g1/u9.ts';
import u10 from './g1/u10.ts';
import u11 from './g1/u11.ts';

const pack: BookPackFile = {
  sourceId: 'g1-math-s2-student-book',
  lessons: [...u6, ...u7, ...u8, ...u9, ...u10, ...u11],
};

export default pack;
