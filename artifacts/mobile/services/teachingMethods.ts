/**
 * The teaching-methods advisor: a fixed library of methods and a deterministic rule that picks up to 3 of them
 * for a session goal and length (docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md).
 *
 * No model is called. A model invents plausible references; a fixed entry cannot. Each entry's `source` was
 * looked up and its date recorded (`verifiedOn`); an entry whose source cannot be confirmed does not belong here.
 *
 * Pure — no react-native import — so bare `node --test` can load it.
 */
import type { ActivityTypeId } from '../constants/activityType.ts';
import { ACTIVITY_TYPE_IDS } from '../constants/activityType.ts';
import { getLessonById } from './knowledgeBase.ts';
import type { TranslationKey } from './i18n.ts';

export const METHOD_GOALS = ['newConcept', 'practice', 'review', 'apply'] as const;
export type MethodGoal = typeof METHOD_GOALS[number];

/** Session lengths the advisor offers. The screen opens on the last (longest). */
export const SESSION_MINUTES = [15, 25, 45] as const;

/** The lesson-plan screen's own `STYLE_IDS`, in its order (a test reads the screen and compares). */
export const LESSON_STYLE_IDS = ['direct', 'inquiry', 'collaborative'] as const;
export type LessonStyleId = typeof LESSON_STYLE_IDS[number];

export type MethodOpens =
  | { tool: 'lesson-plan'; style: LessonStyleId }
  | { tool: 'activity'; activityType: ActivityTypeId };

export interface TeachingMethod {
  id: string;
  nameKey: TranslationKey;
  stepsKey: TranslationKey;
  whenNotKey: TranslationKey;
  /** How well the method serves each goal, 0 (not at all) to 3 (what it is for). Our judgement, written down. */
  fit: Record<MethodGoal, 0 | 1 | 2 | 3>;
  /** The shortest session that holds it. */
  minMinutes: number;
  source: { cite: string; verifiedOn: string };
  opens: MethodOpens;
}

/** The order is the tie-break: same fit, earlier wins. Append, never reorder. */
export const TEACHING_METHODS: readonly TeachingMethod[] = [
  {
    id: 'direct-instruction',
    nameKey: 'tmDirectName', stepsKey: 'tmDirectSteps', whenNotKey: 'tmDirectWhenNot',
    fit: { newConcept: 3, practice: 1, review: 1, apply: 1 },
    minMinutes: 20,
    source: {
      cite: 'Rosenshine, B. (2012). Principles of Instruction: Research-Based Strategies That All Teachers Should Know. American Educator, Spring 2012.',
      verifiedOn: '2026-12-04',
    },
    opens: { tool: 'lesson-plan', style: 'direct' },
  },
  {
    id: 'jigsaw',
    nameKey: 'tmJigsawName', stepsKey: 'tmJigsawSteps', whenNotKey: 'tmJigsawWhenNot',
    fit: { newConcept: 2, practice: 1, review: 1, apply: 3 },
    minMinutes: 35,
    source: { cite: 'Aronson, E. ... [et al.] (1978). The Jigsaw Classroom. Sage Publications.', verifiedOn: '2026-12-04' },
    opens: { tool: 'activity', activityType: 'group' },
  },
  {
    id: 'guided-inquiry',
    nameKey: 'tmInquiryName', stepsKey: 'tmInquirySteps', whenNotKey: 'tmInquiryWhenNot',
    fit: { newConcept: 2, practice: 0, review: 0, apply: 3 },
    minMinutes: 35,
    source: {
      cite: 'Kirschner, P. A., Sweller, J. & Clark, R. E. (2006). Why Minimal Guidance during Instruction Does Not Work: An Analysis of the Failure of Constructivist, Discovery, Problem-Based, Experiential, and Inquiry-Based Teaching. Educational Psychologist, 41(2).',
      verifiedOn: '2026-12-04',
    },
    opens: { tool: 'lesson-plan', style: 'inquiry' },
  },
  {
    id: 'worked-examples',
    nameKey: 'tmWorkedName', stepsKey: 'tmWorkedSteps', whenNotKey: 'tmWorkedWhenNot',
    fit: { newConcept: 3, practice: 2, review: 0, apply: 0 },
    minMinutes: 15,
    source: {
      cite: 'Sweller, J. & Cooper, G. A. (1985). The Use of Worked Examples as a Substitute for Problem Solving in Learning Algebra. Cognition and Instruction, 2(1), 59-89. DOI 10.1207/s1532690xci0201_3.',
      verifiedOn: '2026-12-13',
    },
    opens: { tool: 'lesson-plan', style: 'direct' },
  },
  {
    id: 'retrieval-practice',
    nameKey: 'tmRetrievalName', stepsKey: 'tmRetrievalSteps', whenNotKey: 'tmRetrievalWhenNot',
    fit: { newConcept: 0, practice: 2, review: 3, apply: 1 },
    minMinutes: 10,
    source: {
      cite: 'Roediger, H. L. & Karpicke, J. D. (2006). Test-Enhanced Learning. Psychological Science, 17(3), 249-255. DOI 10.1111/j.1467-9280.2006.01693.x.',
      verifiedOn: '2026-12-13',
    },
    opens: { tool: 'activity', activityType: 'individual' },
  },
];

/**
 * The «دليل استراتيجيات التدريس» article that explains each method at length (an id in
 * services/teachingStrategiesContent.ts). The advisor picks a method for one lesson; the library
 * is where a teacher reads how to run it. teachingStrategies.test.ts checks every id on both sides.
 */
export const LIBRARY_ARTICLE: Readonly<Record<string, string>> = {
  'direct-instruction': 'gradual-release',
  jigsaw: 'jigsaw',
  'guided-inquiry': 'five-e',
  'worked-examples': 'worked-examples',
  'retrieval-practice': 'retrieval-practice',
};

/** The library page for a method, or null when it has none. */
export function libraryTarget(method: Pick<TeachingMethod, 'id'>): { pathname: '/teaching-strategies/[id]'; params: { id: string } } | null {
  const id = LIBRARY_ARTICLE[method.id];
  return id ? { pathname: '/teaching-strategies/[id]', params: { id } } : null;
}

/**
 * Up to 3 methods for a goal and a session length:
 * 1. drop methods the session cannot hold; 2. rank by fit for the goal, library order breaking ties (so the
 * same input always gives the same list); 3. keep those with fit >= 2, up to three; if that leaves fewer than
 * two, top up with fit-1 methods until there are two (or none are left).
 */
export function suggestMethods(goal: MethodGoal, minutes: number): TeachingMethod[] {
  const ranked = TEACHING_METHODS
    .filter(m => m.minMinutes <= minutes)
    .map((m, order) => ({ m, order }))
    .sort((a, b) => b.m.fit[goal] - a.m.fit[goal] || a.order - b.order)
    .map(x => x.m);
  const strong = ranked.filter(m => m.fit[goal] >= 2).slice(0, 3);
  if (strong.length >= 2) return strong;
  const weak = ranked.filter(m => m.fit[goal] === 1);
  return [...strong, ...weak].slice(0, 2);
}

/**
 * Which lesson id the screen may trust. A carried `lessonId` wins. Otherwise (the Tools tab hands over a
 * topic and picker indices but no id) the stored lesson pick's id is used ONLY when its topic is the very
 * topic carried: an id that was stored, never one re-derived from a title, and no id at all (so no
 * why-line) when they differ or there is no pick.
 */
export function lessonIdFor(
  carriedId: string | undefined,
  pick: { topic?: string; lessonId?: string | null } | null | undefined,
  topic: string | undefined,
): string | undefined {
  if (carriedId) return carriedId;
  if (pick?.lessonId && topic && pick.topic === topic) return pick.lessonId;
  return undefined;
}

/**
 * One line of the lesson's own text to say why a method suits it: in Arabic the first non-empty official
 * outcome (`objectives` are the Arabic NCCD outcomes), else the first key concept; in English the first key
 * concept (the outcomes have no English text). Null with no lesson, an unknown lesson, or a lesson with
 * nothing to quote — never a made-up line.
 */
export function whyLine(lessonId: string | undefined, lang: 'ar' | 'en'): string | null {
  if (!lessonId) return null;
  const lesson = getLessonById(lessonId);
  if (!lesson) return null;
  const pool = lang === 'ar'
    ? [...(lesson.objectives ?? []), ...(lesson.keyConceptsAr ?? [])]
    : (lesson.keyConceptsEn ?? []);
  return pool.map(s => s.trim()).find(Boolean) ?? null;
}

/**
 * The route and params that open the generator already set to this method. The lesson travels as the params
 * the caller already holds (`lessonId`, `topic`, picker indices); only the method's own choice is added, as
 * the INDEX into the real option list the receiving screen reads.
 */
export function openTarget(
  method: TeachingMethod,
  base: Record<string, string>,
  advisor?: { goal: MethodGoal; minutes: number },
): { pathname: string; params: Record<string, string> } {
  const o = method.opens;
  // The generator is told which method sent the teacher (and for which goal and length) so it can say so and
  // offer the advisor's other picks. Display only: it changes nothing the generator builds.
  const from: Record<string, string> = { method: method.id };
  if (advisor) { from.mGoal = advisor.goal; from.mMin = String(advisor.minutes); }
  if (o.tool === 'lesson-plan') {
    return { pathname: '/ai-tools/lesson-plan', params: { ...base, ...from, styleIdx: String(LESSON_STYLE_IDS.indexOf(o.style)) } };
  }
  return { pathname: '/ai-tools/activity', params: { ...base, ...from, activityTypeIdx: String(ACTIVITY_TYPE_IDS.indexOf(o.activityType)) } };
}

/** What a generator screen is set to right now, to compare with the method's own preset. */
export type GeneratorSetting =
  | { tool: 'activity'; activityType: ActivityTypeId }
  | { tool: 'lesson-plan'; style: LessonStyleId; blended: boolean };

export interface MethodHandoff {
  method: TeachingMethod;
  /** The advisor's other picks for the same goal and length, so the teacher can switch. */
  others: TeachingMethod[];
}

/**
 * The method card a generator shows when the teacher arrived from the advisor, or null. Null for an id that
 * is not in the library, a method meant for the other generator, and — deliberately — once the teacher has
 * changed the activity type or lesson style away from the method's preset: the card would then describe a
 * method the screen is no longer set to.
 */
export function methodHandoff(
  params: { method?: string; mGoal?: string; mMin?: string },
  current: GeneratorSetting,
): MethodHandoff | null {
  const method = TEACHING_METHODS.find(m => m.id === params.method);
  if (!method) return null;
  const o = method.opens;
  if (o.tool !== current.tool) return null;
  if (o.tool === 'activity' && current.tool === 'activity' && o.activityType !== current.activityType) return null;
  if (o.tool === 'lesson-plan' && current.tool === 'lesson-plan' && (o.style !== current.style || current.blended)) return null;
  const goal = (METHOD_GOALS as readonly string[]).includes(params.mGoal ?? '') ? (params.mGoal as MethodGoal) : null;
  const minutes = (SESSION_MINUTES as readonly number[]).includes(Number(params.mMin)) ? Number(params.mMin) : null;
  const others = goal && minutes ? suggestMethods(goal, minutes).filter(m => m.id !== method.id) : [];
  return { method, others };
}
