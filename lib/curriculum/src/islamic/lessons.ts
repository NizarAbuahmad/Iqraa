import { buildIslamicActivities, lessonIdOf, unitOf } from './build.ts';
import { ISLAMIC_ROWS_G1 } from './rows.ts';
import { ISLAMIC_ROWS_G2 } from './rows2.ts';
import type { IslamicActivity, IslamicRow, IslamicSemester } from './types.ts';

export const ISLAMIC_ROWS: readonly IslamicRow[] = [...ISLAMIC_ROWS_G1, ...ISLAMIC_ROWS_G2];

export const ISLAMIC_ACTIVITIES: readonly IslamicActivity[] = ISLAMIC_ROWS.flatMap(r => buildIslamicActivities(r, ISLAMIC_ROWS));

export const ISLAMIC_LESSONS: readonly {
  lessonId: string;
  gradeId: 'grade-1' | 'grade-2';
  semester: IslamicSemester;
  unit: number;
  key: string;
  activityIds: string[];
}[] = ISLAMIC_ROWS.map(r => ({
  lessonId: lessonIdOf(r),
  gradeId: r.grade === 1 ? ('grade-1' as const) : ('grade-2' as const),
  semester: r.semester,
  unit: unitOf(r),
  key: r.key,
  activityIds: ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonIdOf(r)).map(a => a.id),
}));

export function activitiesForLesson(lessonId: string): IslamicActivity[] {
  return ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonId);
}
