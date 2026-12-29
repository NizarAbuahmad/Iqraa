/**
 * Grade 2 maths, semester 2 — one file per unit in `g2/`. Pages are the printed page numbers.
 * Keys are worked out by the transcriber; the book prints none.
 */
import type { BookPackFile } from '../../bookLessons.ts';
import { lessons as u6 } from './g2/u6.ts';
import { lessons as u7 } from './g2/u7.ts';
import { lessons as u8 } from './g2/u8.ts';
import { lessons as u9 } from './g2/u9.ts';
import { lessons as u10 } from './g2/u10.ts';

const pack: BookPackFile = {
  sourceId: 'g2-math-s2-student-book',
  lessons: [...u6, ...u7, ...u8, ...u9, ...u10],
};

export default pack;
