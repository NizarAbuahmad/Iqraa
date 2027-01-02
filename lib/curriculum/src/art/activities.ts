/**
 * The art room's activities, Grades 1–5 and 7–8, in the order a student meets them (grade, then lesson). Every activity names its
 * lesson by knowledge-base id and stores no answer (see activityKit.ts).
 */
import { ART_ACTIVITIES_G123 } from './activitiesG123.ts';
import { ART_ACTIVITIES_G45 } from './activitiesG45.ts';
import { ART_ACTIVITIES_G78 } from './activitiesG78.ts';
import type { ArtActivity } from './activityKit.ts';

export type { ArtActivity, ArtActivityKind, ColourMixActivity, PickFigureActivity, SortActivity } from './activityKit.ts';

export const ART_ACTIVITIES: readonly ArtActivity[] = [...ART_ACTIVITIES_G123, ...ART_ACTIVITIES_G45, ...ART_ACTIVITIES_G78];

export const activitiesForLesson = (lessonId: string): ArtActivity[] => ART_ACTIVITIES.filter(a => a.lessonId === lessonId);
export const activityById = (id: string): ArtActivity | undefined => ART_ACTIVITIES.find(a => a.id === id);

export type ArtLesson = { lessonId: string; gradeId: 'grade-1' | 'grade-2' | 'grade-3' | 'grade-4' | 'grade-5' | 'grade-7' | 'grade-8'; activityIds: string[] };

/** The lessons that have activities, in book order, each with its activity ids. */
export const ART_LESSONS: readonly ArtLesson[] = (() => {
  const order: string[] = [];
  for (const a of ART_ACTIVITIES) if (!order.includes(a.lessonId)) order.push(a.lessonId);
  return order.map(lessonId => ({
    lessonId,
    gradeId: `grade-${/^kbl-g(\d)-/.exec(lessonId)![1]}` as ArtLesson['gradeId'],
    activityIds: ART_ACTIVITIES.filter(a => a.lessonId === lessonId).map(a => a.id),
  }));
})();
