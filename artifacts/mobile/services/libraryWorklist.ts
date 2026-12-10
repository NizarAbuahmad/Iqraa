/**
 * The staff worklist of lessons the library has nothing for, as a CSV
 * (`scripts/library-worklist.ts`). It is the offline twin of the coverage list
 * on the upload screen (`libraryCoverage.ts`): same idea, but it can only see
 * the frozen practice sheets, not what staff have uploaded, so a lesson staff
 * already filled still appears. The upload screen is the source of truth for
 * "still empty"; this file is for planning and ticking off.
 *
 * Pure: no `react-native`, no `expo-*` — the mobile runner is bare `node --test`.
 */

export interface WorklistLesson {
  gradeId: string;
  subjectId: string;
  gradeName: string;
  subjectName: string;
  unitName: string;
  lessonName: string;
  lessonId: string;
}

/** 1 = the launch pair (grade 10 maths + chemistry), then rest of grade 10, grade 9, the rest. */
export function worklistPriority(gradeId: string, subjectId: string): 1 | 2 | 3 | 4 {
  if (gradeId === 'grade-10') return subjectId === 'mathematics' || subjectId === 'chemistry' ? 1 : 2;
  return gradeId === 'grade-9' ? 3 : 4;
}

export const WORKLIST_HEADER = ['Priority', 'Grade', 'Subject', 'Unit', 'Lesson', 'Lesson ID', 'Done (tick)', 'Notes'];

function cell(v: string | number): string {
  return `"${String(v).replace(/"/g, '""')}"`;
}

/** Lessons not in `covered`, best priority first, otherwise in the order given. */
export function worklistRows(lessons: readonly WorklistLesson[], covered: ReadonlySet<string>) {
  return lessons
    .filter(l => !covered.has(l.lessonId))
    .map((l, order) => ({ order, priority: worklistPriority(l.gradeId, l.subjectId), l }))
    .sort((a, b) => a.priority - b.priority || a.order - b.order);
}

/** UTF-8 with a BOM so Excel reads the Arabic, CRLF line ends, every cell quoted. */
export function worklistCsv(lessons: readonly WorklistLesson[], covered: ReadonlySet<string>): string {
  const lines = [WORKLIST_HEADER.map(cell).join(',')];
  for (const { priority, l } of worklistRows(lessons, covered)) {
    lines.push(
      [priority, l.gradeName, l.subjectName, l.unitName, l.lessonName, l.lessonId, '', ''].map(cell).join(','),
    );
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}
