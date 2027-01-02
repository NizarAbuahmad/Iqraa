/**
 * Which grade the Arabic corner's hub shows. Remembered per account on this device, in a key of its own (the progress
 * store is keyed by activity id and is never touched). Pure: loadable by `node --test`.
 */
export type ArabicGradeChoice = 1 | 2;
/** Append new grades; never reorder (the position is what the segmented control moves). */
export const ARABIC_GRADE_OPTIONS: readonly ArabicGradeChoice[] = [1, 2];

export const arabicGradeKey = (accountId: string): string => `@iqra_arabic_grade_v1:${accountId}`;
export const parseGrade = (raw: string | null): ArabicGradeChoice => (raw === '2' ? 2 : 1);
export const gradeIdOf = (g: ArabicGradeChoice): 'grade-1' | 'grade-2' => (g === 2 ? 'grade-2' : 'grade-1');
