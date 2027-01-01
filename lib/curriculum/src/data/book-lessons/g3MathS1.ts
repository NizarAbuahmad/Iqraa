/**
 * Grade 3 maths, semester 1 — book packs for every lesson of the first-semester student and exercise books,
 * transcribed from the page images (by AI; keys worked out, the books print none). One file per unit under `g3/`.
 */
import type { BookPackFile } from '../../bookLessons.ts';
import u1 from './g3/u1.ts';
import u2 from './g3/u2.ts';
import u3 from './g3/u3.ts';
import u4 from './g3/u4.ts';
import u5 from './g3/u5.ts';
import u6 from './g3/u6.ts';

const pack: BookPackFile = {
  sourceId: 'g3-math-s1-student-book',
  lessons: [...u1, ...u2, ...u3, ...u4, ...u5, ...u6],
};

export default pack;
