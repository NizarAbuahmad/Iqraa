/**
 * «أكاديمية إقرأ» — a short course that teaches a teacher to use Iqrra well: what each
 * tool is for, the steps, and the insights that decide whether the result is good.
 * Design: docs/superpowers/specs/2026-12-03-iqrra-academy-design.md.
 *
 * The course is a list in the app, like the FAQ and «ما الجديد»: it ships over the air
 * and is type-checked. Progress is per account on the device (`academyStorage.ts`).
 *
 * Lesson copy lives in `services/i18n.ts` under `academy*` keys. Every «»-quoted name
 * in it is the app's own current string, and a tip says only what the code does: its
 * source is the chat's checked "how do I…" answer of the same subject (`how*` keys).
 *
 * Pure — no react-native import — so bare `node --test` can load it
 * (services/__tests__/academy.test.ts).
 */
import type { Ionicons } from '@expo/vector-icons';
import { conceptOf, type ConceptId } from '../constants/icons.ts';
import type { GlyphId } from '../constants/glyphs.ts';
import type { TranslationKey } from './i18n.ts';
import { toolParamsFor } from './lessonPrep.ts';
import { AFTER_CLASS, BEFORE_CLASS, DURING_CLASS } from './toolCatalog.ts';

export type AcademyTrackId = 'start' | 'prepare' | 'assess' | 'communicate' | 'smart';

export type AcademyTrack = { id: AcademyTrackId; titleKey: TranslationKey };

export type AcademyLesson = {
  /** Never renamed: it is what a device remembers as done, and the analytics key. */
  id: string;
  track: AcademyTrackId;
  titleKey: TranslationKey;
  summaryKey: TranslationKey;
  /** 3–5 numbered steps. */
  stepKeys: TranslationKey[];
  /** 1–3 «نصيحة» cards: the insight a teacher would otherwise learn the hard way. */
  tipKeys: TranslationKey[];
  /**
   * A tool's lesson wears the tool's concept (icon and colour from `CONCEPTS`), so the
   * quiz is one glyph in one colour everywhere. A lesson about a place, not a tool,
   * names its own `icon` and wears the brand colour. Exactly one of the two.
   */
  concept?: ConceptId;
  icon?: keyof typeof Ionicons.glyphMap;
  /** «جرّبها الآن» opens this visible catalog tool on the teacher's current lesson… */
  toolId?: string;
  /** …or this screen. Exactly one of the two; the test checks. */
  route?: string;
  /** A `HELP_VIDEOS` id, once that video exists. */
  videoId?: string;
  /** Reading time, in minutes. */
  minutes: number;
};

export const ACADEMY_TRACKS: readonly AcademyTrack[] = [
  { id: 'start', titleKey: 'academyTrackStart' },
  { id: 'prepare', titleKey: 'academyTrackPrepare' },
  { id: 'assess', titleKey: 'academyTrackAssess' },
  { id: 'communicate', titleKey: 'academyTrackCommunicate' },
  { id: 'smart', titleKey: 'academyTrackSmart' },
];

/** Course order: grouped by track, in `ACADEMY_TRACKS` order. Append within a track; never rename an id. */
export const ACADEMY_LESSONS: readonly AcademyLesson[] = [
  {
    id: 'today',
    track: 'start',
    titleKey: 'academyTodayTitle',
    summaryKey: 'academyTodaySummary',
    stepKeys: ['academyTodayStep1', 'academyTodayStep2', 'academyTodayStep3', 'academyTodayStep4'],
    tipKeys: ['academyTodayTip1', 'academyTodayTip2'],
    icon: 'sunny-outline',
    route: '/(tabs)',
    minutes: 2,
  },
  {
    id: 'classes',
    track: 'start',
    titleKey: 'academyClassesTitle',
    summaryKey: 'academyClassesSummary',
    stepKeys: ['academyClassesStep1', 'academyClassesStep2', 'academyClassesStep3', 'academyClassesStep4'],
    tipKeys: ['academyClassesTip1', 'academyClassesTip2'],
    icon: 'people-circle-outline',
    route: '/classes',
    minutes: 3,
  },
  {
    id: 'files',
    track: 'start',
    titleKey: 'academyFilesTitle',
    summaryKey: 'academyFilesSummary',
    stepKeys: ['academyFilesStep1', 'academyFilesStep2', 'academyFilesStep3', 'academyFilesStep4'],
    tipKeys: ['academyFilesTip1', 'academyFilesTip2'],
    icon: 'folder-open-outline',
    route: '/workspace',
    minutes: 2,
  },
  {
    id: 'lesson-plan',
    track: 'prepare',
    titleKey: 'academyPlanTitle',
    summaryKey: 'academyPlanSummary',
    stepKeys: ['academyPlanStep1', 'academyPlanStep2', 'academyPlanStep3', 'academyPlanStep4'],
    tipKeys: ['academyPlanTip1', 'academyPlanTip2'],
    concept: 'lesson-plan',
    toolId: 'lesson-plan',
    minutes: 2,
  },
  {
    id: 'slides',
    track: 'prepare',
    titleKey: 'academySlidesTitle',
    summaryKey: 'academySlidesSummary',
    stepKeys: ['academySlidesStep1', 'academySlidesStep2', 'academySlidesStep3', 'academySlidesStep4'],
    tipKeys: ['academySlidesTip1', 'academySlidesTip2'],
    concept: 'slides',
    toolId: 'slides',
    minutes: 2,
  },
  {
    id: 'worksheet',
    track: 'prepare',
    titleKey: 'academyWorksheetTitle',
    summaryKey: 'academyWorksheetSummary',
    stepKeys: ['academyWorksheetStep1', 'academyWorksheetStep2', 'academyWorksheetStep3', 'academyWorksheetStep4'],
    tipKeys: ['academyWorksheetTip1', 'academyWorksheetTip2', 'academyWorksheetTip3'],
    concept: 'worksheet',
    toolId: 'worksheet',
    minutes: 3,
  },
  {
    id: 'activity',
    track: 'prepare',
    titleKey: 'academyActivityTitle',
    summaryKey: 'academyActivitySummary',
    stepKeys: ['academyActivityStep1', 'academyActivityStep2', 'academyActivityStep3'],
    tipKeys: ['academyActivityTip1', 'academyActivityTip2'],
    concept: 'activity',
    toolId: 'activity',
    minutes: 2,
  },
  {
    id: 'quiz',
    track: 'assess',
    titleKey: 'academyQuizTitle',
    summaryKey: 'academyQuizSummary',
    stepKeys: ['academyQuizStep1', 'academyQuizStep2', 'academyQuizStep3', 'academyQuizStep4'],
    tipKeys: ['academyQuizTip1', 'academyQuizTip2'],
    concept: 'quiz',
    toolId: 'quiz',
    minutes: 2,
  },
  {
    id: 'evaluation',
    track: 'assess',
    titleKey: 'academyEvalTitle',
    summaryKey: 'academyEvalSummary',
    stepKeys: ['academyEvalStep1', 'academyEvalStep2', 'academyEvalStep3', 'academyEvalStep4', 'academyEvalStep5'],
    tipKeys: ['academyEvalTip1', 'academyEvalTip2'],
    concept: 'evaluations',
    route: '/evaluations',
    minutes: 3,
  },
  {
    id: 'results',
    track: 'assess',
    titleKey: 'academyResultsTitle',
    summaryKey: 'academyResultsSummary',
    stepKeys: ['academyResultsStep1', 'academyResultsStep2', 'academyResultsStep3', 'academyResultsStep4'],
    tipKeys: ['academyResultsTip1', 'academyResultsTip2', 'academyResultsTip3'],
    icon: 'bar-chart-outline',
    route: '/evaluations',
    minutes: 3,
  },
  {
    id: 'mistakes',
    track: 'assess',
    titleKey: 'academyMistakesTitle',
    summaryKey: 'academyMistakesSummary',
    stepKeys: ['academyMistakesStep1', 'academyMistakesStep2', 'academyMistakesStep3', 'academyMistakesStep4'],
    tipKeys: ['academyMistakesTip1', 'academyMistakesTip2', 'academyMistakesTip3'],
    icon: 'analytics-outline',
    route: '/evaluations',
    minutes: 2,
  },
  {
    id: 'homework',
    track: 'communicate',
    titleKey: 'academyHomeworkTitle',
    summaryKey: 'academyHomeworkSummary',
    stepKeys: ['academyHomeworkStep1', 'academyHomeworkStep2', 'academyHomeworkStep3'],
    tipKeys: ['academyHomeworkTip1', 'academyHomeworkTip2'],
    concept: 'homework',
    route: '/classes',
    minutes: 2,
  },
  {
    id: 'parents',
    track: 'communicate',
    titleKey: 'academyParentsTitle',
    summaryKey: 'academyParentsSummary',
    stepKeys: ['academyParentsStep1', 'academyParentsStep2', 'academyParentsStep3', 'academyParentsStep4'],
    tipKeys: ['academyParentsTip1', 'academyParentsTip2'],
    concept: 'parent-msg',
    toolId: 'parent-msg',
    minutes: 2,
  },
  {
    id: 'check-before-class',
    track: 'smart',
    titleKey: 'academyCheckTitle',
    summaryKey: 'academyCheckSummary',
    stepKeys: ['academyCheckStep1', 'academyCheckStep2', 'academyCheckStep3', 'academyCheckStep4'],
    tipKeys: ['academyCheckTip1', 'academyCheckTip2', 'academyCheckTip3'],
    icon: 'shield-checkmark-outline',
    toolId: 'worksheet',
    minutes: 3,
  },
  {
    id: 'games',
    track: 'smart',
    titleKey: 'academyGamesTitle',
    summaryKey: 'academyGamesSummary',
    stepKeys: ['academyGamesStep1', 'academyGamesStep2', 'academyGamesStep3'],
    tipKeys: ['academyGamesTip1', 'academyGamesTip2'],
    concept: 'challenge',
    toolId: 'game',
    minutes: 2,
  },
  {
    id: 'whiteboard',
    track: 'smart',
    titleKey: 'academyWhiteboardTitle',
    summaryKey: 'academyWhiteboardSummary',
    stepKeys: ['academyWhiteboardStep1', 'academyWhiteboardStep2', 'academyWhiteboardStep3', 'academyWhiteboardStep4'],
    tipKeys: ['academyWhiteboardTip1', 'academyWhiteboardTip2', 'academyWhiteboardTip3'],
    concept: 'whiteboard',
    toolId: 'whiteboard',
    minutes: 2,
  },
];

/** How a lesson is drawn: its tool's concept, or its own icon in the brand colour (`primary`). */
export function academyLook(
  lesson: AcademyLesson,
  primary: string,
): { icon: keyof typeof Ionicons.glyphMap; glyph?: GlyphId; color: string } {
  if (lesson.concept) {
    const c = conceptOf(lesson.concept);
    return { icon: c.icon, color: c.color, ...(c.glyph ? { glyph: c.glyph } : {}) };
  }
  return { icon: lesson.icon ?? 'school-outline', color: primary };
}

export function academyLesson(id: string): AcademyLesson | null {
  return ACADEMY_LESSONS.find(l => l.id === id) ?? null;
}

/**
 * Lessons that have a recorded page on www.iqrra.com/academy (generated in the Site_Iqra
 * repo from `academyExport` plus the recordings in `e2e/academy/`). A lesson that is not
 * listed has no video link; one is added here only once its site page is live.
 */
export const RECORDED_LESSON_IDS: ReadonlySet<string> = new Set([
  'today', 'classes', 'files', 'lesson-plan', 'slides', 'worksheet', 'activity', 'quiz',
  'evaluation', 'results', 'mistakes', 'homework', 'parents', 'check-before-class',
  'games', 'whiteboard',
]);

/** The lesson's recorded walkthrough on the public site, or null when it has none yet. */
export function academyVideoUrl(lesson: Pick<AcademyLesson, 'id'>): string | null {
  return RECORDED_LESSON_IDS.has(lesson.id) ? `https://www.iqrra.com/academy/${lesson.id}` : null;
}

export function academyLessonsIn(track: AcademyTrackId): AcademyLesson[] {
  return ACADEMY_LESSONS.filter(l => l.track === track);
}

/** What the device remembers. `'all'` is an unreadable store: read as finished, so nothing nags. */
export type AcademyDone = ReadonlySet<string> | 'all';

export type AcademyProgress = {
  done: number;
  total: number;
  /** The first unfinished lesson in course order; `null` when all are done. */
  next: AcademyLesson | null;
  complete: boolean;
};

export function academyProgress(doneIds: AcademyDone): AcademyProgress {
  const total = ACADEMY_LESSONS.length;
  if (doneIds === 'all') return { done: total, total, next: null, complete: true };
  const done = ACADEMY_LESSONS.filter(l => doneIds.has(l.id)).length;
  const next = ACADEMY_LESSONS.find(l => !doneIds.has(l.id)) ?? null;
  return { done, total, next, complete: next === null };
}

/**
 * The lesson to offer after `currentId`: the first one after it that is not done,
 * wrapping round to the start, never `currentId` itself; `null` when nothing is left.
 */
export function nextAcademyLesson(currentId: string, doneIds: ReadonlySet<string>): AcademyLesson | null {
  const at = ACADEMY_LESSONS.findIndex(l => l.id === currentId);
  const n = ACADEMY_LESSONS.length;
  for (let step = 1; step <= n; step++) {
    const lesson = ACADEMY_LESSONS[(at + step + n) % n];
    if (lesson.id !== currentId && !doneIds.has(lesson.id)) return lesson;
  }
  return null;
}

/** Per account on this device, like the tour (`tourDoneKey`). */
export function academyDoneKey(userId: string): string {
  return `@iqra_academy_done_v1:${userId}`;
}

/** Set when the teacher closes the "next lesson" card on Today. */
export function academyCardOffKey(userId: string): string {
  return `@iqra_academy_card_off_v1:${userId}`;
}

export type AcademyActiveLesson = Parameters<typeof toolParamsFor>[0];

/**
 * Where «جرّبها الآن» goes. A tool opens on the teacher's current lesson — its picker
 * positions and its id, never a bare topic (every generator defaults to index 0, which
 * is Grade 10 Mathematics) — plus the tool's own route params. A screen opens bare.
 */
export function academyTryHref(
  lesson: AcademyLesson,
  active: AcademyActiveLesson,
  lang: 'ar' | 'en',
): { pathname: string; params: Record<string, string> } {
  if (lesson.toolId) {
    const tool = [...BEFORE_CLASS, ...DURING_CLASS, ...AFTER_CLASS].find(t => t.id === lesson.toolId);
    if (tool?.route) return { pathname: tool.route, params: { ...toolParamsFor(active, lang), ...(tool.routeParams ?? {}) } };
  }
  return { pathname: lesson.route ?? '/(tabs)', params: {} };
}

/**
 * How to go to a «جرّبها الآن» href. The tab navigator is always at the bottom of the
 * stack under the Academy, so going home pops back to it (`dismissTo`); a push would
 * mount a second Today over the first. Everything else is pushed, so back returns to
 * the lesson.
 */
export function academyNavMode(pathname: string): 'dismissTo' | 'push' {
  return pathname === '/(tabs)' ? 'dismissTo' : 'push';
}

/**
 * Whether ticking `lessonId` should write anything: not while the store is unreadable
 * (writing then would overwrite a list we could not read), and not for a lesson already done.
 * `null` (not read yet) still writes — `markAcademyDone` merges with what is stored.
 */
export function academyShouldMark(before: AcademyDone | null, lessonId: string): boolean {
  return before !== 'all' && !(before?.has(lessonId) ?? false);
}

/**
 * The Academy's celebration moment: true only when ticking `lessonId` is the crossing
 * from "not finished" into "every lesson done". Never when the store was not read yet
 * (we cannot know it is the crossing), never on an unreadable store, never for a lesson
 * already done, never when the course was already complete.
 */
export function academyCrossing(before: AcademyDone | null, lessonId: string): boolean {
  if (before === null || before === 'all' || before.has(lessonId)) return false;
  if (academyProgress(before).complete) return false;
  return academyProgress(new Set([...before, lessonId])).complete;
}
