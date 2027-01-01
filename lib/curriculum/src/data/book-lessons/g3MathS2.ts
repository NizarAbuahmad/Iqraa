/**
 * Grade 3 maths, semester 2 — book packs for every lesson of the second-semester student and exercise books,
 * transcribed from the page images (by AI; keys worked out, the books print none). One file per unit under `g3/`.
 */
import type { BookPackFile } from '../../bookLessons.ts';
import u7 from './g3/u7.ts';
import u8 from './g3/u8.ts';
import u9 from './g3/u9.ts';
import u10 from './g3/u10.ts';
import u11 from './g3/u11.ts';
import u12 from './g3/u12.ts';

const pack: BookPackFile = {
  sourceId: 'g3-math-s2-student-book',
  lessons: [...u7, ...u8, ...u9, ...u10, ...u11, ...u12],
};

export default pack;
