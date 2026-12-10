/**
 * Turns a curriculum lesson into a ready-to-send lesson-plan request.
 *
 * The curriculum browser already knows everything the lesson-plan form asks
 * for — the book fixes the grade and the subject, the lesson fixes the topic,
 * its objectives and how long it runs. Sending the teacher to the AI Tools form
 * to re-pick all of it was asking them to retype what they had just navigated
 * through, and it lost information on the way: the button passed
 * `lesson.title`, the English title, while the UI (and the KB search) was
 * Arabic, so `resolveGeneratorGrounding` could not match it and a lesson that
 * is in the NCCD book came back labelled "not grounded in the curriculum".
 *
 * Pure TypeScript, no React — the screen renders it, this decides it, and the
 * tests can run it.
 */
import {
  getBookById,
  getLessonById,
  getObjectiveById,
  getPickerGrades,
  getPickerSubjects,
  pickerIndexOrNull,
  resolvePickerIndex,
  getUnitById,
  hasCurriculumForSubjectGrade,
  subjectForGrade,
} from './curriculumData.ts';
import type { Subject } from './curriculumData.ts';
import { getBookForLesson } from './knowledgeBase.ts';
import type { AIRequest } from './ai/AIService.ts';
import { encodeRemedialParam, type RemedialItem } from './remedialFacts.ts';
import {
  buildAdaptationsDirective,
  getUnitPriorKnowledge,
  nccdUnitId,
  noLessonField,
  resolveGeneratorGrounding,
} from './kbContext.ts';

import type { TeachingStyleValue } from '@workspace/lesson-style';
/** What a lesson-plan request's `teachingStyle` may hold: a style, or one of the two blends. */
export type TeachingStyle = TeachingStyleValue;

/** Everything the generators need about a lesson, resolved from its id. */
export type LessonPrepContext = {
  lessonId: string;
  gradeId: string;
  subjectId: string;
  /** Localised grade name — displayed and carried into generated content. */
  gradeName: string;
  /**
   * English subject name. Left in English on purpose: it feeds `isMathContext`
   * and ~30 other call sites, exactly as on the lesson-plan screen.
   */
  subjectName: string;
  /** Localised subject name — for headers and exports only. */
  subjectLabel: string;
  /** Localised lesson title. This is the topic the KB is searched with. */
  topic: string;
  /** Localised lesson objectives, one per line. */
  objectives: string;
  /** The lesson's own period length, in minutes. */
  duration: number;
};

export type LessonPrepRequest = {
  context: LessonPrepContext;
  request: AIRequest;
  /** True only when the topic matched a curriculum lesson with confidence. */
  grounded: boolean;
  /** Title of the KB lesson the plan is anchored to, when grounded. */
  groundedLessonTitle: string | null;
};

/** Resolve a lesson's grade, subject, title and objectives in one place. */
export function resolveLessonPrepContext(
  lessonId: string,
  lang: 'ar' | 'en',
): LessonPrepContext | null {
  const lesson = getLessonById(lessonId);
  if (!lesson) return null;

  const unit = getUnitById(lesson.unitId);
  const book = unit ? getBookById(unit.bookId) : undefined;
  if (!book) return null;

  const isAr = lang === 'ar';
  const grade = getPickerGrades().find(g => g.id === book.gradeId);
  const subject = getPickerSubjects().find(s => s.id === book.subjectId);
  const objectives = isAr ? (lesson.objectivesAr ?? lesson.objectives) : lesson.objectives;

  return {
    lessonId: lesson.id,
    gradeId: book.gradeId,
    subjectId: book.subjectId,
    gradeName: grade ? (isAr ? grade.nameAr : grade.name) : book.gradeId,
    subjectName: subject ? subject.name : book.subjectId,
    subjectLabel: subject ? (isAr ? subject.nameAr : subject.name) : book.subjectId,
    topic: isAr ? (lesson.titleAr || lesson.title) : lesson.title,
    objectives: (objectives ?? []).join('\n'),
    duration: lesson.estimatedDuration,
  };
}

/**
 * Route params that open a generator screen on a lesson's own grade and
 * subject, ready to spread into `router.push({ params })`.
 *
 * Every generator screen reads `gradeIdx` / `subjectIdx` and falls back to
 * index 0 — Grade 10 *Mathematics* — when they are absent. That default is
 * silent and it is not cosmetic: the screen generates with
 * `subjects[subjectIdx].name`, and `isMathContext` branches on that string, so
 * a chemistry lesson opened without these params is served maths questions
 * from the concrete bank under the chemistry title. The AI-tools hub and
 * `LessonPrepPanel` already pass them; chat did not.
 *
 * Returns `null` for an unknown or absent lesson, so the caller adds nothing
 * and the screen keeps its own default rather than being sent to a subject
 * nobody chose.
 */
export function lessonPickerParams(
  lessonId: string | null | undefined,
  lang: 'ar' | 'en',
): { gradeIdx: string; subjectIdx: string } | null {
  if (!lessonId) return null;
  const context = resolveLessonPrepContext(lessonId, lang);
  if (!context) return null;
  const { gradeIdx, subjectIdx } = lessonPrepPickerIndices(context);
  return { gradeIdx: String(gradeIdx), subjectIdx: String(subjectIdx) };
}

/**
 * Route params that open a generator on an evaluation's own grade/subject
 * scope — the `lessonPickerParams` sibling for callers that hold ids rather
 * than a lesson (the evaluation results and marking screens).
 *
 * The indices are computed against the *same lists the receiving screens
 * rebuild* — bare `getPickerGrades()` / `getPickerSubjects()`. Those two
 * screens used to call `getPickerSubjects(gradeId)`, which only agrees with
 * the receiver's bare call while `INVESTOR_MVP_CURRICULUM` makes the argument
 * a no-op; the day that flag flips, a hand-computed index would open the
 * worksheet on a different subject than the exam it came from.
 *
 * Returns `null` when either id is not in the pickers, so the caller hides
 * the button rather than sending a teacher to material nobody chose.
 */
export function scopePickerParams(
  gradeId: string | null | undefined,
  subjectId: string | null | undefined,
): { gradeIdx: string; subjectIdx: string } | null {
  if (!gradeId || !subjectId) return null;
  const gradeIdx = getPickerGrades().findIndex(g => g.id === gradeId);
  const subjectIdx = getPickerSubjects().findIndex(s => s.id === subjectId);
  if (gradeIdx < 0 || subjectIdx < 0) return null;
  return { gradeIdx: String(gradeIdx), subjectIdx: String(subjectIdx) };
}

/**
 * Route params that open a generator on Today's lesson: its picker positions,
 * its title, and its id (a title does not identify a lesson — Slides reads the
 * id). Today's prep board and quick tools send these, and so does the Academy's
 * «جرّبها الآن», so a tool opened from either is on the same lesson.
 *
 * `null`, or a lesson with neither a known id nor a known grade/subject, sends
 * only what it has; with no lesson at all the screen keeps its own pickers.
 */
export function toolParamsFor(
  active: { topic: string; lessonId: string | null; gradeId?: string | null; subjectId?: string | null } | null,
  lang: 'ar' | 'en',
): Record<string, string> {
  if (!active) return {};
  const idx = lessonPickerParams(active.lessonId, lang) ?? scopePickerParams(active.gradeId, active.subjectId);
  const lessonId: Record<string, string> = idx && active.lessonId ? { lessonId: active.lessonId } : {};
  return { ...(active.topic ? { topic: active.topic } : {}), ...(idx ?? {}), ...lessonId };
}

/**
 * Route params that open a generator on the teacher's current lesson — the
 * tools tab's prefill.
 *
 * It used to send `topic` and `subjectIdx` and leave the grade to
 * `scopeFromParams`, which re-grounds a bare title. 107 titles repeat across
 * the grade 1–10 books, so a Grade 9 pick could open the tool on Grade 10 and
 * generate for the wrong class. The pick already knows its lesson, or at
 * least its grade and subject, so those are sent as positions — computed
 * against the same bare picker lists the receiving screens rebuild.
 *
 * A pick saved before grades existed has neither, and keeps the old
 * subject-only behaviour.
 */
export function pickPrefillParams(
  pick: { topic: string; lessonId?: string | null; gradeId?: string; subjectId?: string } | null | undefined,
  lang: 'ar' | 'en',
): { topic?: string; gradeIdx?: string; subjectIdx?: string } {
  if (!pick?.topic) return {};
  const scoped = lessonPickerParams(pick.lessonId, lang) ?? scopePickerParams(pick.gradeId, pick.subjectId);
  if (scoped) return { topic: pick.topic, ...scoped };
  const subjectIdx = pick.subjectId ? getPickerSubjects().findIndex(s => s.id === pick.subjectId) : -1;
  return subjectIdx >= 0 ? { topic: pick.topic, subjectIdx: String(subjectIdx) } : { topic: pick.topic };
}

/**
 * The grade/subject a generator screen should open on, given its route params.
 *
 * Every screen used to inline this, and the inline version had two holes that
 * met in one URL:
 *
 *   1. `resolvePickerIndex` turned an index the list cannot honour into 0, and
 *      index 0 is Mathematics. A route saying «subject 17» and a route saying
 *      nothing produced the same answer.
 *   2. The topic was only grounded when BOTH params were absent, so a URL
 *      carrying one unusable index suppressed the one input that knew better.
 *
 * Together: `?topic=<a grade-3 science lesson>&subjectIdx=17` with no
 * `gradeIdx` opened Grade 10 Mathematics and generated systems of equations
 * under a science title.
 *
 * So an index that names no entry is treated as absent, and the topic is
 * ground whenever either index is missing — each falling back independently.
 * Grounding stays lazy: it costs a KB search, and a URL with both indices
 * usable never pays for it.
 */
export function scopeFromParams(
  params: { topic?: string; gradeIdx?: string; subjectIdx?: string },
  lang: 'ar' | 'en',
  // Where to open when neither the route nor the topic says: the teacher's
  // own first grade/subject (`useTeacherScope`), rather than index 0.
  fallback: { gradeIdx: number; subjectIdx: number } = { gradeIdx: 0, subjectIdx: 0 },
  // `useTeacherScope`'s masks. A position the teacher's selection hides is
  // treated like one the list cannot honour — the pickers do not offer it, yet
  // the closed field still displays whatever index it is handed, so a lesson
  // link for Grade 1 opened a teacher of Grade 10 on «الصف الأول».
  selection?: { gradeHidden: boolean[]; subjectHiddenFor: (gradeId: string) => boolean[] },
): { gradeIdx: number; subjectIdx: number } {
  const grades = getPickerGrades();
  const subjects = getPickerSubjects();

  const shownGrade = (i: number | null): number | null =>
    i != null && selection?.gradeHidden[i] === true ? null : i;

  const fromRoute = {
    gradeIdx: shownGrade(pickerIndexOrNull(params.gradeIdx, grades.length)),
    subjectIdx: pickerIndexOrNull(params.subjectIdx, subjects.length),
  };

  const inferred = fromRoute.gradeIdx != null && fromRoute.subjectIdx != null
    ? null
    : topicPickerParams(params.topic, lang);
  const inferredGrade = shownGrade(pickerIndexOrNull(inferred?.gradeIdx, grades.length));
  const gradeIdx = fromRoute.gradeIdx ?? inferredGrade ?? fallback.gradeIdx;

  // The route's subject index describes the lesson of the grade it was built
  // for. When that grade is hidden and the screen lands on the teacher's own
  // fallback grade instead, the index belongs to nothing there — a Grade 1
  // link's «الرياضيات» opened Grade 4 on Mathematics although the teacher
  // teaches something else in it, and the note then blamed the curriculum. So
  // the subject follows the grade: the grounded lesson's own subject if the
  // topic placed us, else the teacher's default for the fallback grade.
  const routeGradeDropped = selection != null
    && pickerIndexOrNull(params.gradeIdx, grades.length) != null
    && fromRoute.gradeIdx == null;
  const routeSubject = routeGradeDropped ? null : fromRoute.subjectIdx;
  const droppedFallbackSubject = routeGradeDropped && inferredGrade == null ? fallback.subjectIdx : null;

  let subjectIdx = droppedFallbackSubject
    ?? routeSubject
    ?? resolvePickerIndex(inferred?.subjectIdx, subjects.length, fallback.subjectIdx);
  // Judged against the grade finally chosen: a subject taught in Grade 10 may
  // be hidden under the grade the teacher fell back to.
  const subjectMask = selection?.subjectHiddenFor(grades[gradeIdx]?.id ?? '');
  if (subjectMask?.[subjectIdx]) subjectIdx = Math.max(0, subjectMask.indexOf(false));
  return { gradeIdx, subjectIdx };
}

/**
 * The topic a generator screen should open with, given the same route params
 * and teacher selection as `scopeFromParams`.
 *
 * A topic belongs to the grade and subject it was picked under. When
 * `scopeFromParams` has to move the pickers off a scope the selection hides,
 * the route's topic is left describing the other grade — a Grade 1 lesson
 * under Grade 10 — so it is dropped rather than carried across. Judged by
 * comparing the scope with and without the selection, so it covers a grade
 * that came from the route and one inferred from the topic alike.
 */
export function topicForScope(
  params: { topic?: string; gradeIdx?: string; subjectIdx?: string },
  lang: 'ar' | 'en',
  fallback: { gradeIdx: number; subjectIdx: number },
  selection?: { gradeHidden: boolean[]; subjectHiddenFor: (gradeId: string) => boolean[] },
): string {
  const topic = params.topic ?? '';
  if (!topic.trim() || !selection) return topic;
  const asRouted = scopeFromParams(params, lang, fallback);
  const chosen = scopeFromParams(params, lang, fallback, selection);
  return asRouted.gradeIdx === chosen.gradeIdx && asRouted.subjectIdx === chosen.subjectIdx ? topic : '';
}

/**
 * Picker params inferred from a bare `topic` route param — the last line of
 * defence for navigations that carry a lesson title but no `gradeIdx` /
 * `subjectIdx` (old bookmarked URLs, callers that predate `lessonPickerParams`).
 *
 * Without this, a generator screen opened as `/ai-tools/quiz?topic=<math
 * lesson>` falls back to picker index 0 for both — whatever grade and subject
 * happen to sit there — and generates that lesson under a subject nobody chose
 * (the live model dutifully produced «اختبار في اللغة الإنجليزية» full of math).
 * Grounding the topic recovers the lesson's own book, and the book fixes the
 * grade and the subject.
 *
 * Returns `null` for an empty or ungrounded topic, so the caller keeps the
 * screen's normal defaults.
 */
export function topicPickerParams(
  topic: string | null | undefined,
  lang: 'ar' | 'en',
): { gradeIdx: string; subjectIdx: string } | null {
  const trimmed = topic?.trim();
  if (!trimmed) return null;
  const lesson = resolveGeneratorGrounding(trimmed, lang).lesson;
  if (!lesson) return null;
  const book = getBookForLesson(lesson);
  if (!book) return null;
  return scopePickerParams(book.gradeId, book.subjectId);
}

/**
 * The subject a grounded topic actually belongs to, when it is not the one
 * the teacher's picker shows — `null` when they agree, or when the topic is
 * ungrounded / the lesson's book unknown (nothing to contradict).
 *
 * Generator screens call this before sending a request: a math lesson title
 * under subject «اللغة الإنجليزية» cannot produce an honest paper — the KB
 * serves the lesson's own (math) content while the header claims English — so
 * the screen refuses with the lesson's real subject named instead of
 * generating mislabeled material. Fail closed, or label honestly; never both.
 */
export function groundedSubjectConflict(
  topic: string,
  lang: 'ar' | 'en',
  pickedSubjectId: string,
  pickedGradeId?: string,
): Subject | null {
  const trimmed = topic.trim();
  if (!trimmed) return null;
  // Resolved inside the picked scope first: a title that exists in both the
  // picked subject and another («جمع المتجهات وطرحها», maths and physics)
  // is only a conflict when the picked subject has no such lesson.
  const lesson = resolveGeneratorGrounding(trimmed, lang, {
    scope: { subjectId: pickedSubjectId, gradeId: pickedGradeId },
  }).lesson;
  if (!lesson) return null;
  const book = getBookForLesson(lesson);
  if (!book || book.subjectId === pickedSubjectId) return null;
  return getPickerSubjects().find(s => s.id === book.subjectId) ?? null;
}

/**
 * Which picker subjects have no book for this grade — index-aligned with
 * `getPickerSubjects()`, for dropping those entries from the visible list.
 *
 * The list itself never shrinks: its positions are persisted as bare
 * `subjectIdx` values in formState and route URLs, and `getPickerSubjects()`
 * deliberately ignores a gradeId so every screen rebuilds the identical list
 * (see `scopePickerParams` above). So hiding is a RENDER-time decision: the
 * flags stay index-aligned and each visible option still reports its position
 * in the full list, never in the shortened one.
 *
 * A selection can therefore point at an entry that is no longer shown, which
 * is what `StrandedSelectionNote` explains on screen and `scopeWithoutCurriculum`
 * refuses at generate time.
 */
export function subjectsWithoutCurriculum(gradeId: string): boolean[] {
  return getPickerSubjects().map(s => !hasCurriculumForSubjectGrade(s.id, gradeId));
}

/**
 * Subject labels for this grade — index-aligned with `getPickerSubjects()`,
 * the display sibling of `subjectsWithoutCurriculum` above.
 *
 * A subject's name can depend on the grade: Grade 6's creative-arts book has
 * no music in it, so it must not be offered as «التربية الفنّيّة والموسيقيّة
 * والمسرحيّة» (see `subjectForGrade` in the catalog). `getPickerSubjects()`
 * cannot apply that itself — it deliberately takes no gradeId, because the
 * screens rebuild it bare and its positions are persisted — so the label is
 * resolved here, at render, where the picked grade is known.
 *
 * Every picker builds its options through this rather than reading `nameAr`
 * directly, so a new override reaches all of them at once instead of landing
 * on whichever screen someone remembered.
 */
export function subjectPickerLabels(gradeId: string | undefined, lang: 'ar' | 'en'): string[] {
  return getPickerSubjects()
    .map(s => subjectForGrade(s, gradeId))
    .map(s => (lang === 'ar' ? s.nameAr : s.name));
}

/**
 * The picked grade/subject pair when no book covers it — the scope sibling of
 * `groundedSubjectConflict`, which only ever sees the subject and so cannot
 * tell that english/grade-9 has no curriculum while english/grade-10 does.
 *
 * The pickers hide these pairs, but `gradeIdx`/`subjectIdx` also arrive from
 * formState and bookmarked URLs saved before they did, so generation asks
 * again rather than inventing a paper for a curriculum that does not exist.
 * `StrandedSelectionNote` says the same thing in the form, for a teacher who
 * is looking at it; this is the check for one who just presses generate.
 * Returns the pair's display names for the message, or null when it is fine.
 */
export function scopeWithoutCurriculum(
  gradeId: string,
  subjectId: string,
  lang: 'ar' | 'en',
): { grade: string; subject: string } | null {
  if (hasCurriculumForSubjectGrade(subjectId, gradeId)) return null;
  const grade = getPickerGrades().find(g => g.id === gradeId);
  const subject = getPickerSubjects().find(s => s.id === subjectId);
  if (!grade || !subject) return null;
  return {
    grade: lang === 'ar' ? grade.nameAr : grade.name,
    subject: lang === 'ar' ? subject.nameAr : subject.name,
  };
}

/**
 * Where this lesson sits in the AI-tools pickers, so handing off to the full
 * tool arrives on the right grade and subject instead of on index 0.
 */
export function lessonPrepPickerIndices(
  context: LessonPrepContext,
): { gradeIdx: number; subjectIdx: number } {
  const gradeIdx = getPickerGrades().findIndex(g => g.id === context.gradeId);
  const subjectIdx = getPickerSubjects().findIndex(s => s.id === context.subjectId);
  return {
    gradeIdx: gradeIdx < 0 ? 0 : gradeIdx,
    subjectIdx: subjectIdx < 0 ? 0 : subjectIdx,
  };
}

/**
 * Build the generator request for a curriculum lesson.
 *
 * Grounding is resolved here rather than by the caller so that the request and
 * the badge the teacher sees can never disagree about what the plan is
 * anchored to.
 */
export function buildLessonPrepRequest(args: {
  lessonId: string;
  lang: 'ar' | 'en';
  /** Overrides the lesson's own period length. */
  duration?: number;
  teachingStyle?: TeachingStyle;
  /** Free-text delivery instructions ("adapt this for a student with ADHD"). */
  adaptations?: string;
  /**
   * Free-text notes on prior topics the teacher wants re-explained — from
   * earlier lessons or earlier grades — because some students haven't fully
   * grasped them. Distinct from `adaptations` (delivery instructions).
   */
  priorTopicsNotes?: string;
  /** Prepend the unit's own curriculum "تعلمت سابقًا" concepts, when it has any. */
  includePriorReview?: boolean;
}): LessonPrepRequest | null {
  const context = resolveLessonPrepContext(args.lessonId, args.lang);
  if (!context) return null;

  // Grounded on the lesson in hand, not its title: 571 of 679 lessons with a
  // repeated title used to resolve to another one (G10 «النسب المثلثية» → G9).
  const grounding = resolveGeneratorGrounding(context.topic, args.lang, {
    teacherObjectives: context.objectives || undefined,
    lessonId: context.lessonId,
    scope: { gradeId: context.gradeId, subjectId: context.subjectId },
  });
  const additionalContext = [
    grounding.grounded ? grounding.context : grounding.ungroundedNote,
    buildAdaptationsDirective(args.adaptations ?? '', args.lang),
  ].filter(Boolean).join('\n') || undefined;

  const unitPrior = grounding.lesson ? getUnitPriorKnowledge(grounding.lesson.id) : [];
  const usePrior = Boolean(args.includePriorReview) && unitPrior.length > 0;
  const priorTopicsNotes = args.priorTopicsNotes?.trim() || undefined;

  return {
    context,
    grounded: grounding.grounded,
    groundedLessonTitle: grounding.lesson
      ? (args.lang === 'ar' ? grounding.lesson.titleAr : grounding.lesson.titleEn)
      : null,
    request: {
      grade: context.gradeName,
      subject: context.subjectName,
      topic: context.topic,
      duration: args.duration ?? context.duration,
      language: args.lang === 'ar' ? 'arabic' : 'english',
      teachingStyle: args.teachingStyle ?? 'direct',
      objectives: context.objectives || undefined,
      additionalContext,
      lessonId: grounding.lesson?.id,
      ...noLessonField(grounding.grounded),
      // Adaptations and prior-topic notes are the teacher's own words and end
      // up in the plan verbatim, so a request carrying either is theirs alone.
      // Objectives come from the curriculum context here, not a text box.
      contextSource: (args.adaptations?.trim() || priorTopicsNotes) ? 'teacher' : 'curriculum',
      includePriorReview: usePrior || undefined,
      priorKnowledge: usePrior ? unitPrior : undefined,
      priorTopicsNotes,
    },
  };
}

/**
 * An 8-minute retrieval warm-up aimed at one weak objective, built on that
 * objective's own lesson — the results dashboard's "teach the gap" button.
 *
 * The dashboard holds objective ids and an objective knows its lesson, so the
 * hand-off carries the KB id rather than a title string (a title does not
 * identify a lesson — see CLAUDE.md). The objective text is curriculum text,
 * not something the teacher typed, so the request stays shareable.
 *
 * Returns `null` when the objective or its lesson is unknown, so the caller
 * hides the button rather than generating on a guess.
 */
export function buildGapWarmupRequest(
  objectiveId: string,
  lang: 'ar' | 'en',
): { context: LessonPrepContext; objectiveText: string; request: AIRequest } | null {
  const objective = getObjectiveById(objectiveId);
  const context = objective ? resolveLessonPrepContext(objective.lessonId, lang) : null;
  if (!objective || !context) return null;
  const objectiveText =
    (lang === 'ar' ? objective.descriptionAr : objective.description) || objective.description;
  const grounding = resolveGeneratorGrounding(context.topic, lang, {
    lessonId: context.lessonId,
    scope: { gradeId: context.gradeId, subjectId: context.subjectId },
  });
  return {
    context,
    objectiveText,
    request: {
      grade: context.gradeName,
      subject: context.subjectName,
      topic: context.topic,
      language: lang === 'ar' ? 'arabic' : 'english',
      activityType: 'individual',
      duration: 8,
      activityVariant: 'warmup',
      objectives: objectiveText,
      additionalContext: grounding.grounded ? grounding.context : grounding.ungroundedNote,
      unitId: nccdUnitId(grounding.lesson?.unitId),
      lessonId: grounding.lesson?.id,
      ...noLessonField(grounding.grounded),
      contextSource: 'curriculum',
    },
  };
}

/**
 * Route params that open the worksheet screen on one weak objective's own lesson, with the
 * class's missed questions attached — the results screen's targeted «ورقة عمل» button.
 * By lesson id, never the title (a title does not identify a lesson). `null` when there is
 * nothing to attach or the objective / lesson is unknown, so the caller keeps today's button.
 */
export function remedialWorksheetParams(
  objectiveId: string,
  items: RemedialItem[],
  lang: 'ar' | 'en',
): Record<string, string> | null {
  const remedial = encodeRemedialParam(items);
  const objective = getObjectiveById(objectiveId);
  const context = objective ? resolveLessonPrepContext(objective.lessonId, lang) : null;
  const picker = objective ? lessonPickerParams(objective.lessonId, lang) : null;
  if (!remedial || !objective || !context || !picker) return null;
  return { topic: context.topic, lessonId: context.lessonId, ...picker, remedial };
}
