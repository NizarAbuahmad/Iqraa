/**
 * What a teacher is pointed at once a material is ready: the library's
 * ready-made resources for the same lesson first, then the other tools.
 *
 * Both halves key on the lesson's KB id, never on its title. A title is not a
 * lesson (107 Arabic titles repeat across the grade 1–10 books), so a chip
 * that sent only `topic` could open the next tool on another grade's lesson.
 *
 * Pure: no `react-native`, no `expo-*` — the mobile runner is bare `node --test`.
 */
import type { ResourceItem } from './resourceCatalog.ts';
import type { AnalyticsProps } from './analytics.ts';
import { buildGeneratorNav, type GeneratorNav, type HomeToolId } from './homeAiTools.ts';
import { resolveLessonPrepContext, toolParamsFor } from './lessonPrep.ts';

/** How many library rows the result screen shows before «عرض الكل». */
export const LESSON_LIBRARY_LIMIT = 4;

/**
 * The library rows filed under one lesson, at most `limit` of them, one of
 * each kind before a second of any: four worksheets should not hide the
 * lesson's only video. Within a kind the catalog's order is kept (staff uploads
 * before ready-made sheets). `total` is every row for the lesson, so the
 * «view all» link can say how many more there are.
 *
 * No lesson, no rows: a paper scoped to a unit or a semester has no lesson,
 * and showing the grade's whole library under it would be noise.
 */
export function lessonLibraryPicks(
  items: readonly ResourceItem[],
  lessonId: string | null | undefined,
  limit: number = LESSON_LIBRARY_LIMIT,
): { shown: ResourceItem[]; total: number } {
  if (!lessonId) return { shown: [], total: 0 };
  const forLesson = items.filter(item => item.lessonId === lessonId);
  const byKind = new Map<string, ResourceItem[]>();
  for (const item of forLesson) {
    const list = byKind.get(item.kind);
    if (list) list.push(item);
    else byKind.set(item.kind, [item]);
  }
  const queues = [...byKind.values()];
  const shown: ResourceItem[] = [];
  for (let round = 0; shown.length < limit; round++) {
    let took = false;
    for (const queue of queues) {
      if (round < queue.length && shown.length < limit) {
        shown.push(queue[round]);
        took = true;
      }
    }
    if (!took) break;
  }
  return { shown, total: forLesson.length };
}

/** Route params that open the library on one lesson's resources. */
export function libraryLessonParams(
  lessonId: string,
  gradeId: string,
): { gradeId: string; lessonId: string } {
  return { gradeId, lessonId };
}

/**
 * Open a related tool on the same lesson. With a known lesson id the
 * receiving screen gets the lesson's picker positions and its id
 * (`toolParamsFor`), and the lesson's own title as the topic; without one it
 * falls back to the title-only navigation the panel always used.
 */
export function relatedToolNav(
  toolId: HomeToolId,
  topic: string,
  lang: 'ar' | 'en',
  lessonId?: string | null,
): GeneratorNav {
  const nav = buildGeneratorNav(toolId, topic, lang);
  const context = lessonId ? resolveLessonPrepContext(lessonId, lang) : null;
  if (!context) return nav;
  return {
    pathname: nav.pathname,
    params: {
      ...nav.params,
      ...toolParamsFor(
        { topic: context.topic, lessonId: context.lessonId, gradeId: context.gradeId, subjectId: context.subjectId },
        lang,
      ),
    },
  };
}

/**
 * PostHog event names for the panel. `shown` is sent once per lesson a panel
 * draws library rows for, so `opened / shown` is the tap rate; the related-tool
 * chips get `related_tool_opened` as the baseline to compare it with.
 */
export const RELATED_EVENTS = {
  libraryShown: 'lesson_library_shown',
  libraryOpened: 'lesson_library_opened',
  libraryViewAll: 'lesson_library_view_all',
  toolOpened: 'related_tool_opened',
} as const;

/** Props for `lesson_library_shown`: under which tool, for which lesson, how many rows. */
export function libraryShownProps(
  fromToolId: string,
  lessonId: string,
  picks: { shown: readonly ResourceItem[]; total: number },
): AnalyticsProps {
  return {
    fromToolId,
    lessonId,
    shown: picks.shown.length,
    total: picks.total,
    kinds: [...new Set(picks.shown.map(i => i.kind))].join(','),
  };
}

/**
 * Props for `lesson_library_opened`. `position` counts from 1 in the order
 * drawn; `source` says a staff upload from a ready-made sheet. No title: a
 * title is not an id, and an upload's title is staff free text.
 */
export function libraryOpenedProps(
  fromToolId: string,
  lessonId: string,
  item: Pick<ResourceItem, 'kind' | 'source'>,
  position: number,
): AnalyticsProps {
  return { fromToolId, lessonId, kind: item.kind, source: item.source, position };
}

/** Props for `related_tool_opened`: which chip, under which tool, and whether it carried a lesson id. */
export function relatedToolOpenedProps(
  fromToolId: string,
  toolId: string,
  lessonId: string | null | undefined,
  via: 'chip' | 'create-all',
): AnalyticsProps {
  return { fromToolId, toolId, hasLesson: Boolean(lessonId), via };
}
