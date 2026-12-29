/**
 * Grade 2 maths, semester 1 — one file per unit in `g2/`. Pages are the printed page numbers.
 * Keys are worked out by the transcriber; the book prints none.
 */
import type { BookPackFile } from '../../bookLessons.ts';
import { lessons as u1 } from './g2/u1.ts';
import { lessons as u2 } from './g2/u2.ts';
import { lessons as u3 } from './g2/u3.ts';
import { lessons as u4 } from './g2/u4.ts';
import { lessons as u5 } from './g2/u5.ts';

const pack: BookPackFile = {
  sourceId: 'g2-math-s1-student-book',
  lessons: [...u1, ...u2, ...u3, ...u4, ...u5],
};

export default pack;
