/**
 * Which grade the Islamic education hub shows. The choice is remembered per account on this device, in a key of its
 * own (the progress store is keyed by activity id and is never touched). Pure: loadable by `node --test`.
 */
export type IslamicGradeChoice = 1 | 2;
/** Append new grades; never reorder (the position is what the segmented control moves). */
export const ISLAMIC_GRADE_OPTIONS: readonly IslamicGradeChoice[] = [1, 2];

export const islamicGradeKey = (accountId: string): string => `@iqra_islamic_grade_v1:${accountId}`;
export const parseGrade = (raw: string | null): IslamicGradeChoice => (raw === '2' ? 2 : 1);
export const gradeIdOf = (g: IslamicGradeChoice): 'grade-1' | 'grade-2' => (g === 2 ? 'grade-2' : 'grade-1');
