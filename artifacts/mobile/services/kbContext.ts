/**
 * KB context builder — pure TypeScript, no React Native dependencies.
 *
 * Exported so that both iqra.tsx (runtime) and unit tests can share the
 * exact same trimming logic without mocking any RN imports.
 */

import type { KBLesson, KBScoredLesson } from './knowledgeBase.ts';
import type { KbScope } from './knowledgeBase.ts';
import {
  getBookForLesson,
  getLessonById as getKbLessonById,
  getUnitForLesson,
  isConfidentKbHit,
  titleDecides,
  KB_CONFIDENT_SCORE,
  KB_SUGGEST_SCORE,
  resolveGroundedKbLesson,
  searchKBRanked,
  searchKBSemantic,
} from './knowledgeBase.ts';
import {
  findNccdSem1LessonByKbId,
  findNccdSem1UnitByLessonKbId,
  isNccdSem1TitleOnlyTier,
} from './curriculumG10MathSem1.ts';
import {
  findNccdLessonByKbId,
  findNccdUnitByLessonKbId,
} from './curriculumG10MathSem2.ts';
import { figuresForLesson } from './bookFigures.ts';
import { buildSupportResourcesContext } from './mathSupportResources.ts';
import { isNccdUnitId } from '@workspace/curriculum';
import { getPriorKnowledgeForUnit } from '@workspace/curriculum/prior-knowledge';
import { rankedInAskScope, topHitHoldsTopic, type AskScope } from './kbSuggestion.ts';

// ─── Generator KB context ────────────────────────────────────────────────────

export type BuildGeneratorContextOptions = {
  /**
   * Teacher-typed objectives (optional field on lesson-plan screen).
   * When non-empty, these replace curriculum نتاجات in the context block.
   */
  teacherObjectives?: string;
  /**
   * The grade/subject the screen's pickers hold, so a title shared across
   * books resolves to the lesson in *this* scope — see `KbScope`.
   */
  scope?: KbScope;
  /**
   * The KB id of the lesson, when the caller already holds it. Wins over the
   * title lookup — a title does not identify a lesson (see CLAUDE.md), and
   * scope alone cannot pick between repeated titles inside one book.
   */
  lessonId?: string;
};

export type GeneratorGrounding = {
  /** True only for exact / high-confidence title-aligned KB matches. */
  grounded: boolean;
  lesson: KBLesson | null;
  score: number;
  /** Compact textbook context; empty when ungrounded. */
  context: string;
  /**
   * Explicit note for the model when ungrounded — must not claim curriculum grounding.
   * Empty when grounded.
   */
  ungroundedNote: string;
};

/**
 * The official outcomes for a lesson: NCCD semester-2 data, else semester-1,
 * else the KB's own list. One place, so the single-lesson serializer and the
 * wide-scope digest can never disagree about which outcomes a lesson has.
 */
export function curriculumObjectivesFor(lesson: KBLesson): string[] {
  const s2 = findNccdLessonByKbId(lesson.id);
  if (s2?.objectives?.length) return s2.objectives;
  const s1 = findNccdSem1LessonByKbId(lesson.id);
  if (s1?.objectives?.length) return s1.objectives;
  return lesson.objectives?.length ? lesson.objectives : [];
}

/**
 * One line saying what the lesson's UNIT is about, from the book's own
 * «الفكرة العامة». A unit title is not a topic: «Let's Explore!» is a space
 * unit (planets, rockets, big numbers), and with only the title and a grammar
 * point the model wrote a quiz about explorers and compasses, which a teacher
 * reported as not matching the lesson. '' when the book prints no theme.
 */
export function unitThemeLine(generalIdea: string | undefined, isAr: boolean): string {
  const idea = generalIdea?.trim();
  if (!idea) return '';
  const cut = idea.length > 240 ? `${idea.slice(0, 237)}…` : idea;
  return isAr
    ? `موضوع الوحدة (التزم به، ولا تخرج عنه): ${cut}`
    : `Unit theme (stay on it; do not drift to other meanings of the unit title): ${cut}`;
}

/**
 * True when the knowledge base holds nothing about a lesson but its title: no
 * official outcomes, no key concepts, and a summary that is only the
 * template sentence the catalog builder writes when the book printed none
 * («درس «X» من وحدة «Y».»). About a fifth of lessons are in this state
 * (title-only books: Arabic Grades 1–6, English Grade 6, …).
 */
export function lessonHasNoSubstance(lesson: KBLesson): boolean {
  const summary = lesson.summaryAr?.trim() ?? '';
  const templateOnly = !summary || /^درس «.+» من وحدة «.+»\.?$/.test(summary);
  return templateOnly
    && curriculumObjectivesFor(lesson).length === 0
    && (lesson.keyConceptsAr?.length ?? 0) === 0
    && (lesson.keyConceptsEn?.length ?? 0) === 0;
}

/**
 * What the model is told for such a lesson. Left alone it wrote its own passage
 * for «السلام الملكي» (a Grade 4 reading lesson) and a worksheet of questions on
 * it, which a teacher reported as not matching the lesson.
 */
function noSubstanceNote(isAr: boolean): string {
  return isAr
    ? 'تنبيه: نص هذا الدرس ونتاجاته غير متوفّرين في المنهاج المتاح. لا تؤلّف نصًّا أو قصيدة أو قصة وتنسبها إلى الكتاب المدرسي ولا تقتبس منه؛ '
      + 'اجعل الأسئلة تُحيل المتعلّم إلى نص الدرس في كتابه، وركّز على المهارة التي يدلّ عليها عنوان الدرس.'
    : 'NOTE: this lesson\'s text and outcomes are not available in the curriculum KB. Do not write a passage, poem or story and attribute it to the textbook, '
      + 'and do not quote the book; make the questions send the student to the lesson\'s own text in their book, and focus on the skill the lesson title names.';
}

function serializeLessonContext(
  lesson: KBLesson,
  lang: 'ar' | 'en',
  options?: BuildGeneratorContextOptions,
): string {
  const isAr   = lang === 'ar';
  const title    = isAr ? lesson.titleAr       : lesson.titleEn;
  const summary  = isAr ? lesson.summaryAr     : lesson.summaryEn;
  const concepts = isAr ? lesson.keyConceptsAr : lesson.keyConceptsEn;
  const rules    = isAr ? (lesson.rulesAr ?? []) : (lesson.rulesEn ?? []);

  const lines: string[] = [
    isAr ? `📚 الدرس: ${title}` : `📚 Lesson: ${title}`,
    '',
    summary,
  ];

  const teacherObj = options?.teacherObjectives?.trim();
  const nccdS2 = findNccdLessonByKbId(lesson.id);
  const nccdS1 = findNccdSem1LessonByKbId(lesson.id);
  const nccdS1Unit = findNccdSem1UnitByLessonKbId(lesson.id);
  const titleOnlyUnit =
    !!nccdS1Unit && isNccdSem1TitleOnlyTier(nccdS1Unit.data_tier);

  const curriculumObjectives = curriculumObjectivesFor(lesson);
  const vocabulary = nccdS2?.vocabulary?.length
    ? nccdS2.vocabulary
    : nccdS1?.vocabulary?.length
      ? nccdS1.vocabulary
      : [];
  const unitObjectives = nccdS1Unit?.unit_objectives ?? [];

  // Teacher objectives are ADDITIVE, never a replacement.
  //
  // This used to be an `if/else if` against the curriculum outcomes, so typing
  // anything at all into the optional objectives box silently deleted the
  // official NCCD نتاجات from the prompt — while the screen still showed
  // «مرتبط بالمنهاج الأردني». A teacher adding one line ended up with a plan
  // that was *less* curriculum-grounded than if they had left the box empty,
  // and nothing said so. Both belong in the prompt: the curriculum defines
  // what must be taught, the teacher's line refines it.
  if (teacherObj) {
    lines.push('');
    lines.push(isAr ? 'النتاجات (من المعلم):' : 'Objectives (teacher):');
    teacherObj.split('\n').map(s => s.trim()).filter(Boolean).forEach(o => lines.push(`• ${o}`));
  }
  if (curriculumObjectives.length > 0) {
    lines.push('');
    lines.push(isAr ? 'النتاجات (من المنهاج الرسمي):' : 'Official curriculum outcomes:');
    curriculumObjectives.forEach(o => lines.push(`• ${o}`));
  } else if (titleOnlyUnit && unitObjectives.length > 0) {
    // Sem1 units 2–4: real lesson title, but outcomes are unit-level only
    const unitTitle = isAr ? nccdS1Unit!.title_ar : nccdS1Unit!.title_en;
    lines.push('');
    lines.push(
      isAr
        ? `النتاجات (على مستوى الوحدة «${unitTitle}» — ليست نتاجات درس محدد):`
        : `Unit-level outcomes for “${unitTitle}” (not lesson-specific):`,
    );
    unitObjectives.forEach(o => lines.push(`• ${o}`));
  }

  // Books that print no outcomes list (civic, history S2, PE) print a
  // self-assessment table instead. Labelled as what it is, never as
  // «النتاجات (من المنهاج الرسمي)»: the catalogs leave `objectives` empty for
  // these books on purpose (their meta.known_gaps), and this keeps it so.
  const selfAssessment = lesson.selfAssessmentAr ?? [];
  const unitSelfAssessment = lesson.unitSelfAssessmentAr ?? [];
  if (selfAssessment.length > 0 || unitSelfAssessment.length > 0) {
    lines.push('');
    if (selfAssessment.length > 0) {
      lines.push(isAr
        ? 'معايير التقويم الذاتي في كتاب الطالب لهذا الدرس (ليست قائمة النتاجات الرسمية):'
        : "Self-assessment criteria printed in the student book for this lesson (not the official outcomes list):");
      selfAssessment.forEach(o => lines.push(`• ${o}`));
    } else {
      lines.push(isAr
        ? 'معايير التقويم الذاتي في كتاب الطالب للوحدة كاملة (ليست خاصة بهذا الدرس، وليست قائمة النتاجات الرسمية):'
        : 'Self-assessment criteria printed in the student book for the whole unit (not lesson-specific, not the official outcomes list):');
      unitSelfAssessment.forEach(o => lines.push(`• ${o}`));
    }
  }
  const theme = unitThemeLine(getUnitForLesson(lesson)?.generalIdea, isAr);
  if (theme) lines.push('', theme);

  if (vocabulary.length > 0) {
    lines.push('');
    lines.push(isAr ? 'المصطلحات:' : 'Vocabulary:');
    vocabulary.forEach(v => lines.push(`• ${v}`));
  }

  if (concepts.length > 0) {
    lines.push('');
    lines.push(isAr ? 'المفاهيم الأساسية:' : 'Key Concepts:');
    concepts.slice(0, 5).forEach(c => lines.push(`• ${c}`));
  }

  if (rules.length > 0) {
    lines.push('');
    lines.push(isAr ? 'القواعد والصيغ:' : 'Rules & Formulas:');
    rules.forEach(r => lines.push(`• ${r}`));
  }

  const support = buildSupportResourcesContext(title, [lesson], lang, 3);
  if (support) {
    lines.push('');
    lines.push(support);
  }

  // The teacher's own objectives are something to build on; without them, and
  // with nothing in the KB, the model has only a title and must be told so.
  if (!teacherObj && lessonHasNoSubstance(lesson)) lines.push('', noSubstanceNote(isAr));

  return lines.join('\n');
}

/**
 * Turn a teacher's free-text adaptation request into a prompt directive.
 *
 * The objectives box is labelled «الأهداف التعليمية», so what a teacher types
 * there is read by the prompt as «الأهداف المحددة» and comes back as the
 * lesson's objective, verbatim. Typing "tailor this plan for a student with
 * ADHD" produced a plan whose sole stated objective was that sentence, in
 * English, with nothing in the body adapted — the request was obeyed to the
 * letter and ignored in substance.
 *
 * An adaptation is an instruction about HOW to write every section, not a
 * thing the students should be able to do by the end. It needs its own field
 * and its own framing, pointed at the فروق فردية/differentiation slot the output
 * schema already has.
 *
 * Returns '' for empty input so callers can `.filter(Boolean)` it away.
 */
export function buildAdaptationsDirective(text: string, lang: 'ar' | 'en'): string {
  const body = text.trim();
  if (!body) return '';
  return lang === 'ar'
    ? `تعليمات المعلّم — طبّقها في كل أقسام الخطة (التمهيد، النشاط، التدريب، الختام، التقييم)، `
      + `وفصّلها صراحةً في حقل "فروق فردية". هذه تعليمات تنفيذ وليست نتاجات تعلّم، `
      + `فلا تُدرجها ضمن الأهداف:\n${body}`
    : `Teacher instructions — apply these across every section of the plan `
      + `(introduction, activity, practice, closure, assessment) and spell them out `
      + `in the "differentiation" field. These are delivery instructions, not learning `
      + `outcomes, so do not list them among the objectives:\n${body}`;
}

/**
 * One display line for the textbook pages a generation actually cites.
 *
 * `GroundedSource[]` (see `ai/AIService.ts`) is a level more specific than
 * `resolveGeneratorGrounding`'s `grounded` flag: the lesson can resolve while
 * the server still finds no extracted book passages for it — most lessons
 * today, since only six books are ingested. When sources *are* present, this
 * is the page a teacher can hold the printed book open to and check.
 *
 * Returns '' for an empty list so callers can render conditionally on truthiness.
 */
export function sourceCitationLine(
  sources: readonly { titleAr: string; page: number }[],
  isAr: boolean,
): string {
  if (!sources.length) return '';
  const arabicDigits = (n: number) => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!);
  return sources
    .map(s => (isAr ? `${s.titleAr} · صفحة ${arabicDigits(s.page)}` : `${s.titleAr} · page ${s.page}`))
    .join(isAr ? '، ' : ', ');
}

/**
 * What a generator is told when no curriculum lesson grounds its topic. Also
 * sent as-is when the caller already decided there is no lesson (chat's free
 * topic): re-grounding the topic there could attach another grade's lesson.
 */
export function ungroundedGeneratorNote(lang: 'ar' | 'en'): string {
  return lang === 'ar'
    ? 'تنبيه: الموضوع غير موجود في المنهاج المتاح حالياً. أنشئ خطة عامة دون الادعاء أنها مبنية على نتاجات درس محدد من الكتاب.'
    : 'NOTE: topic not found in the available curriculum KB. Generate a generic plan; do not claim textbook grounding.';
}

/**
 * Resolve whether a topic is curriculum-grounded for generation.
 * Weak fuzzy hits are rejected — never silently substitute an unrelated lesson.
 */
export function resolveGeneratorGrounding(
  topic: string,
  lang: 'ar' | 'en',
  options?: BuildGeneratorContextOptions,
): GeneratorGrounding {
  const lesson =
    (options?.lessonId ? getKbLessonById(options.lessonId) : undefined)
    ?? resolveGroundedKbLesson(topic, lang, options?.scope);
  if (!lesson) {
    return {
      grounded: false,
      lesson: null,
      score: 0,
      context: '',
      ungroundedNote: ungroundedGeneratorNote(lang),
    };
  }

  const ranked = searchKBRanked(topic, lang);
  const score = ranked.find(r => r.lesson.id === lesson.id)?.score ?? 0;
  return {
    grounded: true,
    lesson,
    score,
    context: serializeLessonContext(lesson, lang, options),
    ungroundedNote: '',
  };
}

/**
 * The curriculum context to send with a generation request.
 *
 * Returns the lesson's textbook context when the topic is grounded, and the
 * *ungrounded note* when it is not — never an empty string.
 *
 * It used to return `''` when ungrounded, "so callers can fall back to generic
 * generation". Every one of the seven callers then wrote
 * `buildGeneratorContext(...) || undefined`, so the note — the sentence that
 * tells the model not to claim textbook grounding it does not have — reached a
 * prompt from exactly none of them. `lesson-plan.tsx` and `worksheet.tsx` were
 * unaffected only because they bypass this function and read
 * `resolveGeneratorGrounding` themselves.
 *
 * Returning the note is what makes the fallback safe by default rather than by
 * remembering. A caller that genuinely wants nothing can read `.context` off
 * `resolveGeneratorGrounding`, which is explicit about what it is skipping.
 */
export function buildGeneratorContext(
  topic: string,
  lang: 'ar' | 'en',
  options?: BuildGeneratorContextOptions,
): string {
  const grounding = resolveGeneratorGrounding(topic, lang, options);
  return grounding.grounded ? grounding.context : grounding.ungroundedNote;
}

/**
 * The catalog unit a topic belongs to, for the server to fetch book pages with.
 *
 * The API resolves a unit from the free-text topic when this is absent, but a
 * title match can be ambiguous where the app's own lookup is not: the screen
 * knows which lesson the teacher picked. `null` when ungrounded, or when the
 * lesson is one of the legacy hardcoded rows whose unit ids (`kbu-chem-1`) are
 * not in the NCCD namespace the bank indexes by.
 */
export function generatorUnitId(topic: string, lang: 'ar' | 'en', scope?: KbScope): string | undefined {
  return nccdUnitId(resolveGeneratorGrounding(topic, lang, { scope }).lesson?.unitId);
}

/**
 * The curriculum lesson id a topic grounds to, for the server to key the
 * shared artifact pool on.
 *
 * The id, not the title, because the pool is shared between teachers and a
 * title does not identify a lesson: CLAUDE.md records `searchKBSemantic(title)`
 * returning a *different* lesson for 16 of the picker's 63 («قانون الجيوب» →
 * «قانون جيب التمام»). Keying on a normalised title meant two lessons could
 * collide onto one key; before there was a pool that was a bad log line, and
 * with one it is teacher A being served teacher B's lesson.
 *
 * `undefined` when the topic is free-typed and grounds to nothing — the server
 * falls back to the normalised topic, which is a correct key for a lesson that
 * exists nowhere in the curriculum.
 */
export function generatorLessonId(topic: string, lang: 'ar' | 'en', scope?: KbScope): string | undefined {
  return resolveGeneratorGrounding(topic, lang, { scope }).lesson?.id;
}

/**
 * How many student-book figures this topic's lesson has — the `AIRequest`
 * field of the same name.
 *
 * Sits beside `generatorLessonId` because it answers the same question from
 * the same grounding, and every screen that sends one should send the other:
 * the server uses it to decide whether the model may write «في الشكل
 * المجاور», and that is only true when the paper's appendix will carry a
 * figure to look at.
 *
 * Counts the index, not the bundle. `figuresForLesson` is the same lookup
 * `bookFigureRefsForLesson` starts from, minus the `react-native` asset
 * resolution — which this module must stay clear of, and which can only ever
 * *reduce* the count (an unbundled crop is dropped at render). Over-counting
 * by an unbundled figure would at worst permit a reference the appendix does
 * not honour, so the drift test on `bookFigureAssets.ts` is what keeps the two
 * in step; there is no cheap way to ask the bundler from here.
 */
export function generatorFigureCount(topic: string, lang: 'ar' | 'en', scope?: KbScope): number {
  return figureCountForLesson(generatorLessonId(topic, lang, scope));
}

/** The same count, from a lesson id already in hand. */
export function figureCountForLesson(lessonId: string | undefined): number {
  return figuresForLesson(lessonId).length;
}

/**
 * A single-lesson request's curriculum fields, read off the grounding the
 * screen already resolved. Never ground the title a second time for these: a
 * screen that grounded on the picked lesson's id would otherwise send that
 * lesson's context beside another lesson's id (every Grade 1 English lesson is
 * "Vocabulary & Grammar" or "Listening & Speaking"). For a lesson the title
 * alone finds, the fields equal what `buildGeneratorContext`, `generatorUnitId`,
 * `generatorLessonId` and `generatorFigureCount` gave — the shared pool keys
 * on them, so that must hold.
 */
export function groundingRequestFields(grounding: GeneratorGrounding): {
  additionalContext: string;
  unitId: string | undefined;
  lessonId: string | undefined;
  bookFigureCount: number;
  grounding?: 'none';
} {
  return {
    additionalContext: grounding.grounded ? grounding.context : grounding.ungroundedNote,
    unitId: nccdUnitId(grounding.lesson?.unitId),
    lessonId: grounding.lesson?.id,
    bookFigureCount: figureCountForLesson(grounding.lesson?.id),
    ...noLessonField(grounding.grounded),
  };
}

/**
 * `{ grounding: 'none' }` when no lesson grounds a request, else nothing.
 *
 * The API attaches book pages by matching the topic's title across the whole
 * catalog when a request carries no unit (`groundingFor` in
 * `artifacts/api-server/src/lib/grounding.ts`). This app's own search is scoped
 * to the picked grade and subject; when it finds nothing, the context it sends
 * says «الموضوع غير موجود في المنهاج», and the server's unscoped match then
 * appended another grade's book to the same prompt («الصداقة» for grade 5 got
 * grade 2 Islamic pages). The field tells the server not to. A grounded
 * request's body is unchanged, so no pooled key moves for it.
 */
export function noLessonField(grounded: boolean): { grounding?: 'none' } {
  return grounded ? {} : { grounding: 'none' };
}

/**
 * A unit id the knowledge bank can index by, or `undefined`.
 *
 * The KB carries two unit-id namespaces: NCCD-derived lessons use
 * `kbu-math-s1-nccd-u2`, and the legacy hardcoded rows use `kbu-chem-1`. Only
 * the first is what `bankTagsForUnit()` maps onto bank tags, so sending the
 * second would just be a string the server cannot resolve. Filtering here
 * keeps that judgement in one place rather than in each screen.
 */
export function nccdUnitId(unitId: string | null | undefined): string | undefined {
  return isNccdUnitId(unitId) ? unitId ?? undefined : undefined;
}

/**
 * Unit-level "تعلمت سابقًا" / prior-knowledge concepts for a grounded lesson.
 * Returns [] when the unit has no `prior_knowledge` in its curriculum JSON.
 * Does not fabricate content.
 *
 * Every book that prints the box is indexed in `@workspace/curriculum/prior-knowledge`,
 * keyed by the lesson's own `unitId`. This used to ask the two Grade 10 maths
 * catalogs only, so chemistry and grades 4–9 had the review greyed out.
 */
export function getUnitPriorKnowledge(lessonKbId: string): string[] {
  return getPriorKnowledgeForUnit(getKbLessonById(lessonKbId)?.unitId);
}

// ─── Subject ambiguity detection ─────────────────────────────────────────────

/**
 * Inspect the top-N KB results and return the distinct subject IDs found.
 * Returns `null` when all results belong to the same subject (no ambiguity).
 * Returns an array of 2+ subject IDs when results span multiple subjects —
 * the caller should ask the teacher to clarify before invoking the AI.
 *
 * We look at the top 5 results because `deduplicateByUnit` can reduce the
 * visible set; checking a wider window avoids missing cross-subject matches.
 */
export function detectSubjectAmbiguity(results: KBLesson[]): string[] | null {
  const top = results.slice(0, 5);
  const subjectIds = new Set<string>();
  for (const lesson of top) {
    const book = getBookForLesson(lesson);
    if (book) subjectIds.add(book.subjectId);
  }
  return subjectIds.size > 1 ? Array.from(subjectIds) : null;
}

/**
 * Of these lessons, the ones this teacher teaches (their grade and subject, as
 * `/setup-subjects` recorded them). «اختبار قصير عن التفاعلات الكيميائية» asked a
 * grade 10 teacher «كيمياء أم علوم؟» because grade 8 Science has a lesson of the
 * same title; she does not teach it. Nothing taught keeps the list as it was, and
 * so does a teacher who has not set up (everything counts as taught).
 */
export function lessonsTheTeacherTeaches(
  results: KBLesson[],
  teaches: (subjectId: string, gradeId: string) => boolean,
): KBLesson[] {
  const taught = results.filter(lesson => {
    const book = getBookForLesson(lesson);
    return !book || teaches(book.subjectId, book.gradeId);
  });
  return taught.length > 0 ? taught : results;
}

/**
 * `isConfidentKbHit` only compares the top score against the runner-up
 * score — it has no notion of subject, because it lives in `kbSuggestion.ts`
 * to stay pure and fast to test. That is fine when the runner-up is a
 * near-miss in the *same* subject; it is a silent wrong-subject pin when the
 * runner-up doesn't exist (or is weak) but a lesson from a *different*
 * subject also clears the ask threshold elsewhere in the ranked list —
 * `scoreField` sums partial matches across ~10 fields per lesson, so an
 * off-topic lesson can rack up a passable score on generic vocabulary alone.
 *
 * A hit only counts as confident when no other-subject candidate is even
 * worth asking about (`KB_SUGGEST_SCORE`). Otherwise this is exactly the
 * "results span multiple subjects" case `detectSubjectAmbiguity` exists to
 * catch — the caller should treat it as ambiguous, not confident.
 */
export function isConfidentSingleSubjectHit(ranked: KBScoredLesson[]): boolean {
  if (!isConfidentKbHit(ranked)) return false;
  // The teacher named the lesson; another subject's shared word is not a rival.
  if (titleDecides(ranked)) return true;
  const topSubject = getBookForLesson(ranked[0]!.lesson)?.subjectId;
  return !ranked.slice(1).some(r =>
    r.score >= KB_SUGGEST_SCORE
    && getBookForLesson(r.lesson)?.subjectId !== topSubject,
  );
}

/**
 * Whether this message's own search points at `lessonId`: it scored at least
 * `KB_SUGGEST_SCORE`, and no confident hit names a different lesson. A shared
 * word is not support — «أمثلة على الاقتران العكسي» scores «تركيب الاقترانات» on
 * «الاقترانات», but the confident answer is «الاقتران العكسي».
 */
export function searchSupportsLesson(ranked: KBScoredLesson[], lessonId: string | null | undefined): boolean {
  if (!lessonId) return false;
  const own = ranked.find(r => r.lesson.id === lessonId);
  if (!own || own.score < KB_SUGGEST_SCORE) return false;
  return ranked[0]!.lesson.id === lessonId || !isConfidentSingleSubjectHit(ranked);
}

/**
 * Whether this message's own search points somewhere other than `lessonId`:
 * its top hit clears `KB_SUGGEST_SCORE` and the lesson is not supported. Used to
 * tell a follow-up («أضف نشاطاً») from a new question that happens to say «أضف».
 */
export function searchPointsElsewhere(ranked: KBScoredLesson[], lessonId: string | null | undefined): boolean {
  const top = ranked[0];
  if (!top || top.score < KB_SUGGEST_SCORE) return false;
  return !searchSupportsLesson(ranked, lessonId);
}

/** Another subject within this share of the top score makes the hit a shared word. */
const RIVAL_SUBJECT_SHARE = 0.5;

/**
 * The lessons the live chat may hand the model as «مرجع الكتاب المدرسي».
 *
 * The server tells the model to answer primarily from that block, and the
 * keyword search fills `results` for almost any sentence: «كيف أتعامل مع طالب
 * مشاغب في الصف؟» ranked English for hospitality, the quadratic formula and
 * gravity, and the answer followed them. So a search hit is sent only when it
 * is believable:
 *
 *  - `anchorIds` — lessons the teacher chose (tapped, on the card, reused by
 *    the session's pin rules). Sent alone: a chosen lesson plus noise is noise.
 *  - `scopedConfident` — `results` came from a subject/grade-scoped search that
 *    already cleared `KB_CONFIDENT_SCORE`.
 *  - otherwise the top hit clears `KB_CONFIDENT_SCORE` and no other subject
 *    scores within half of it. Same-subject rivals never count — close maths
 *    hits for «اشرح الاقترانات» are all the topic — and a distant one in another
 *    subject is a shared word: «قانون جيب التمام» 69 vs Newton's laws 28. Two
 *    subjects near each other are not a topic: «الأحماض والقواعد» was English
 *    grammar 24 vs chemistry 14.5.
 *
 * Anything else sends no lesson, and the model answers the question as asked.
 * For the live path only; the offline teaching assistant still reads every
 * result, because it has no model to fall back on.
 */
export function liveChatGrounding(args: {
  ranked: KBScoredLesson[];
  results: KBLesson[];
  anchorIds: string[];
  scopedConfident: boolean;
}): KBLesson[] {
  const { ranked, results, anchorIds, scopedConfident } = args;
  const anchored = results.filter(l => anchorIds.includes(l.id));
  if (anchored.length) return anchored;
  if (scopedConfident) return results;
  const top = ranked[0];
  if (!top || top.score < KB_CONFIDENT_SCORE) return [];
  const topSubject = getBookForLesson(top.lesson)?.subjectId;
  if (titleDecides(ranked)) return results.filter(l => getBookForLesson(l)?.subjectId === topSubject);
  const mixed = ranked.slice(1).some(r =>
    r.score >= Math.max(KB_SUGGEST_SCORE, top.score * RIVAL_SUBJECT_SHARE)
    && getBookForLesson(r.lesson)?.subjectId !== topSubject,
  );
  if (mixed) return [];
  return results.filter(l => getBookForLesson(l)?.subjectId === topSubject);
}

/**
 * Filter a ranked KB results array to only lessons belonging to the given
 * subject. Used after the teacher selects a subject from a clarification chip.
 */
export function filterResultsBySubject(
  results: KBLesson[],
  subjectId: string,
): KBLesson[] {
  return results.filter(lesson => {
    const book = getBookForLesson(lesson);
    return book?.subjectId === subjectId;
  });
}

/** Same as `filterResultsBySubject`, but for a grade the teacher named explicitly. */
export function filterResultsByGrade(
  results: KBLesson[],
  gradeId: string,
): KBLesson[] {
  return results.filter(lesson => {
    const book = getBookForLesson(lesson);
    return book?.gradeId === gradeId;
  });
}

// ─── Unit deduplication ───────────────────────────────────────────────────────

/**
 * Given lessons ranked by relevance (highest score first), return up to
 * `maxResults` lessons ensuring **at most one lesson per curriculum unit**.
 *
 * Why: `searchKBSemantic` can return multiple lessons from the same unit (e.g.
 * kbl-math-2-1, kbl-math-2-2, kbl-math-2-3 for "explain derivatives"). Passing
 * three overlapping blocks wastes the character budget and causes the model to
 * repeat itself. Deduplicating by unit lets the budget serve genuinely distinct
 * topics while still honouring the relevance ranking within the kept slots.
 *
 * Algorithm: iterate the full ranked list; add each lesson only if its unit has
 * not been seen yet. Stop when `maxResults` distinct-unit lessons are collected.
 */
export function deduplicateByUnit(ranked: KBLesson[], maxResults = 3): KBLesson[] {
  const seenUnits = new Set<string>();
  const selected: KBLesson[] = [];
  for (const lesson of ranked) {
    if (selected.length >= maxResults) break;
    if (!seenUnits.has(lesson.unitId)) {
      seenUnits.add(lesson.unitId);
      selected.push(lesson);
    }
  }
  return selected;
}

// ─── Budget & trimming constants ─────────────────────────────────────────────

/**
 * Soft character budget for the combined KB context passed to the API.
 * Keeps the prompt well within the model's effective context window and
 * prevents silent answer truncation on broad multi-lesson queries.
 */
export const CONTEXT_CHAR_BUDGET = 3000;

/**
 * Content inclusion options for a single lesson block.
 * Trimming happens in priority order (lowest priority first):
 *   examples → terms → concepts (summary + rules are always kept).
 */
export interface BlockOpts {
  maxConcepts: number; // 0 = omit section
  maxTerms:    number; // 0 = omit section
  maxExamples: number; // 0 = omit section
}

/** Progressive trim tiers, applied until total chars fit within the budget. */
export const TRIM_TIERS: BlockOpts[] = [
  { maxConcepts: 4, maxTerms: 2, maxExamples: 2 }, // full fidelity
  { maxConcepts: 4, maxTerms: 2, maxExamples: 0 }, // drop examples
  { maxConcepts: 4, maxTerms: 0, maxExamples: 0 }, // drop terms
  { maxConcepts: 2, maxTerms: 0, maxExamples: 0 }, // halve concepts
  { maxConcepts: 0, maxTerms: 0, maxExamples: 0 }, // summary + rules only
];

// ─── Block builder ────────────────────────────────────────────────────────────

export function buildLessonBlock(
  lesson: KBLesson,
  idx: number,
  multiResult: boolean,
  isAr: boolean,
  opts: BlockOpts,
): string {
  const unit = getUnitForLesson(lesson);
  const book = getBookForLesson(lesson);

  const title     = isAr ? lesson.titleAr       : lesson.titleEn;
  const summary   = isAr ? lesson.summaryAr     : lesson.summaryEn;
  const concepts  = isAr ? lesson.keyConceptsAr : lesson.keyConceptsEn;
  const unitTitle = unit ? (isAr ? unit.titleAr : unit.titleEn) : '';
  const bookTitle = book ? (isAr ? book.titleAr : book.titleEn) : '';

  const lines: string[] = [];

  // Header — numbered when multiple results are present
  const prefix = multiResult
    ? (isAr ? `[مرجع ${idx + 1}] ` : `[Reference ${idx + 1}] `)
    : '';
  lines.push(`📚 **${prefix}${title}**`);
  if (unitTitle) lines.push(isAr ? `الوحدة: ${unitTitle}` : `Unit: ${unitTitle}`);
  lines.push('');

  // Summary (always included)
  lines.push(summary);
  lines.push('');

  // Key concepts
  if (opts.maxConcepts > 0 && concepts.length > 0) {
    lines.push(isAr ? '**المفاهيم الأساسية:**' : '**Key Concepts:**');
    concepts.slice(0, opts.maxConcepts).forEach(c => lines.push(`• ${c}`));
    lines.push('');
  }

  // Key terms
  if (opts.maxTerms > 0 && lesson.keyTerms.length > 0) {
    lines.push(isAr ? '**المصطلحات:**' : '**Key Terms:**');
    lesson.keyTerms.slice(0, opts.maxTerms).forEach(term => {
      const termName   = isAr ? term.ar           : term.en;
      const definition = isAr ? term.definitionAr : term.definitionEn;
      lines.push(`• **${termName}**: ${definition}`);
    });
    lines.push('');
  }

  // Rules & Formulas (always included)
  const rules = isAr ? lesson.rulesAr : lesson.rulesEn;
  if (rules && rules.length > 0) {
    lines.push(isAr ? '**القواعد والصيغ:**' : '**Rules & Formulas:**');
    rules.forEach(r => lines.push(`• ${r}`));
    lines.push('');
  }

  // Examples
  const examples = isAr ? lesson.examplesAr : lesson.examplesEn;
  if (opts.maxExamples > 0 && examples && examples.length > 0) {
    lines.push(isAr ? '**أمثلة:**' : '**Examples:**');
    examples.slice(0, opts.maxExamples).forEach(e => lines.push(`• ${e}`));
    lines.push('');
  }

  lines.push(isAr ? `📖 المصدر: ${bookTitle}` : `📖 Source: ${bookTitle}`);
  return lines.join('\n');
}

// ─── Response builder ─────────────────────────────────────────────────────────

/**
 * Build the KB context string sent to the API.
 * Uses up to 3 top-ranked results so multi-concept questions have full
 * textbook backing for both topics. Enforces a soft character budget by
 * progressively trimming lower-priority content sections (examples first,
 * then terms, then concepts) until the combined string fits within the
 * budget. Summary and rules are always kept.
 */
export function buildResponse(
  query: string,
  results: KBLesson[],
  lang: 'ar' | 'en',
  mode?: string,
  /**
   * The shelf document the teacher tapped to get here, when they did. It is
   * listed first in the support block instead of having to win a keyword race
   * against the ~34 other files on the same shelf. It names the file — it does
   * not supply its contents; the PDFs are not shipped.
   */
  pinnedResourceId?: string,
): string {
  if (results.length === 0) return '';

  const isAr = lang === 'ar';
  const top = results.slice(0, 3);
  const multiResult = top.length > 1;
  const supportBlock = buildSupportResourcesContext(query, top, lang, 4, pinnedResourceId);

  // Try each trim tier until the combined context fits within the budget
  for (const opts of TRIM_TIERS) {
    const blocks = top.map((lesson, idx) =>
      buildLessonBlock(lesson, idx, multiResult, isAr, opts)
    );
    const combined = [blocks.join('\n\n---\n\n'), supportBlock].filter(Boolean).join('\n\n');
    if (combined.length <= CONTEXT_CHAR_BUDGET) {
      return combined;
    }
  }

  // Absolute fallback: one-liner summaries only (should be unreachable in practice)
  const summaryLines = top.map((lesson, idx) => {
    const prefix = multiResult
      ? (isAr ? `[مرجع ${idx + 1}] ` : `[Reference ${idx + 1}] `)
      : '';
    const title   = isAr ? lesson.titleAr   : lesson.titleEn;
    const summary = isAr ? lesson.summaryAr : lesson.summaryEn;
    return `📚 **${prefix}${title}**\n${summary}`;
  });
  const fallback = summaryLines.join('\n\n---\n\n');
  return supportBlock ? `${fallback}\n\n${supportBlock}` : fallback;
}

/**
 * The ranked list «أي درس تقصد؟» may offer, for an ask for material.
 *
 * Empty — no question — when the whole-KB search was already confident (the
 * artifact branch's own topic search then decides, as it did before scoping),
 * or when the in-scope hit holds the topic (it grounds without asking).
 *
 * With a grade or subject known it is the TOPIC's search in that scope, not
 * the whole message's: the message carries «ورقة عمل», which matches grade 10
 * English «طرق العمل» at 38, and filtering the whole-message list to the scope
 * turned «ورقة عمل عن محيط الدائرة للصف العاشر» — no question before — into
 * «which lesson?» with that English lesson first. With nothing known it is the
 * whole-message list, as before, less what the teacher does not teach.
 */
export function artifactGuessRanked(args: {
  query: string;
  /** The topic the ask names (`topicFromQuery`), '' when none. */
  topic: string;
  lang: 'ar' | 'en';
  /** The whole-KB search for the message. */
  ranked: KBScoredLesson[];
  confidentHit: boolean;
  scope: AskScope;
  teaches: (subjectId: string, gradeId: string) => boolean;
}): KBScoredLesson[] {
  if (args.confidentHit) return [];
  const bookOf = (l: KBLesson) => getBookForLesson(l);
  const scoped = !!(args.scope.gradeId || args.scope.subjectId);
  const pool = scoped
    ? searchKBRanked(
      args.topic.length >= 3 ? args.topic : args.query,
      args.lang,
      args.scope.gradeId ? { gradeId: args.scope.gradeId } : undefined,
    )
    : args.ranked;
  const inScope = rankedInAskScope(pool, args.scope, bookOf, args.teaches);
  return topHitHoldsTopic(inScope, l => l.unitId) ? [] : inScope;
}
