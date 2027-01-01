/**
 * What the «عن الدرس» card on an art lesson says, taken from the book's own lesson record and never written by us:
 * the lesson's title, where it sits in the book, the book's one-line summary and, where the book prints them (Grades 4
 * and 5), its learning outcomes. The record's English summary is the Arabic text, so the summary and outcomes are always
 * the book's Arabic; only the title and the position follow the app's language.
 */
import { getBookForLesson, getLessonById, getUnitForLesson } from '../knowledgeBase.ts';

export type LessonAbout = { title: string; position: string; summary: string; outcomes: string[] };

const GRADE_AR = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس'];
const TERM_AR = ['', 'الأول', 'الثاني'];

export function lessonAbout(lessonId: string, lang: 'ar' | 'en'): LessonAbout | null {
  const lesson = getLessonById(lessonId);
  if (!lesson) return null;
  const book = getBookForLesson(lesson);
  const unit = getUnitForLesson(lesson);
  const grade = Number(book?.gradeId.replace('grade-', ''));
  const parts: string[] = [];
  if (Number.isInteger(grade)) parts.push(lang === 'ar' ? `الصف ${GRADE_AR[grade] ?? grade}` : `Grade ${grade}`);
  if (book) parts.push(lang === 'ar' ? `الفصل ${TERM_AR[book.semester]}` : `Term ${book.semester}`);
  if (unit) parts.push(lang === 'ar' ? `الوحدة ${unit.order}` : `Unit ${unit.order}`);
  parts.push(lang === 'ar' ? `الدرس ${lesson.order}` : `Lesson ${lesson.order}`);
  return {
    title: lang === 'ar' ? lesson.titleAr : lesson.titleEn,
    position: parts.join(' · '),
    summary: lesson.summaryAr,
    outcomes: lesson.objectives.filter(o => o.trim().length > 0),
  };
}
