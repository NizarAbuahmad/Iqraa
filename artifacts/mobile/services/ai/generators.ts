import { plainActivity, plainLessonPlan } from './activityText.ts';
import { mockLatencyMs } from './mockLatency.ts';
import { firstStyleOf } from '@workspace/lesson-style';
import type { Figure } from '@workspace/figure';
import { AIService, isRevisionRequest } from './AIService.ts';
import { lessonValuesFor } from '../planValues.ts';
import type {
  ActivityOutput, ActivityStep, AIRequest,
  ClassroomActivity, ClassroomActivityRequest,
  LessonPlanOutput,
  MissingKind, QuizOutput, QuizQuestion, WorksheetAnswerKeyItem,
  WorksheetOutput, WorksheetSection,
} from './AIService.ts';
import type { KBLesson } from '../knowledgeBase.ts';
import { buildInfographicFromLesson, type InfographicOutput } from './infographic.ts';
import { getBookForLesson, getLessonById, getUnitForLesson, resolveGroundedKbLesson } from '../knowledgeBase.ts';
import { figuresForLesson } from '../bookFigures.ts';
import {
  parseDocumentGrounding,
  type DocumentGrounding,
} from '../documents/grounding.ts';
import {
  beginMathPracticeSession,
  hasMathBank,
  isMathContext,
  subjectIdFromName,
  takeConcreteMath,
  takeConcreteMathBatch,
  takeSolvedMath,
  completionSplit,
  type DiffTier,
  type PracticeWQ,
} from './mathPractice.ts';
import { isChemContext, takeConcreteChem, takeConcreteChemBatch, takeSolvedChem, type SolvedItem } from './chemPractice.ts';
import { buildActivityBlueprint, isActivityBlueprintId } from './activityBlueprints.ts';
import { buildFirstGradeActivity, firstGradeCheckSlides } from './activityFirstGrade.ts';
import { buildLessonStyleBlueprint, type LessonDocContext } from './lessonPlanBlueprints.ts';
import { revisionPlanFromRequest } from './lessonPlanRevision.ts';
import { arPrefixed, lessonKindFor, type LessonKind } from './lessonPlanKinds.ts';
import { earlyGradeOf, firstGradePlan } from './lessonPlanFirstGrade.ts';
import { arMinutes } from './lessonPlanTypes.ts';
import { classifyVerifiableTopic } from './verifyMathGuards.ts';
import { QUIZ_TYPE_ORDER } from '../quizPaper.ts';
import { splitFormatTypes, fitFormats, formatPoints, worksheetTotal, buildFormatSet, formatsHaveNoLesson } from './worksheetFormats.ts';
import { MISSTEPS, ORDER_SAFE, currentSession, markShown, spendItemById, type FormatKind } from '@workspace/math-practice';
import { ScopeDrawer } from './scopeDraw.ts';
import { isWellKnown, orderByReadiness, type PriorReadiness } from '../readinessOrder.ts';
import { planCoverage, type CoverageLesson } from '../coveragePlan.ts';
import {
  drawAcrossUnits, revisionActivityLesson, revisionLessonsByUnit,
  type RevisionDrawLesson, type RevisionLessonGroup,
} from './activityRevision.ts';
import { activityRevisionRewords, classroomRevisionRewords, reviseWording } from './revisionWording.ts';
import { revisionPhrase, scopeFromKey } from '../revisionScope.ts';

/**
 * Symbolic verification, loaded lazily.
 *
 * verifyMath pulls in apiClient → expo-secure-store, which cannot be
 * type-stripped by the Node test runner. Importing it at module scope would
 * make generators.ts unloadable in tests, so it is resolved on demand and
 * degrades to the honest 'bank' label whenever it is unavailable.
 */
type VerifyOutcome = { verifiedBy: 'symbolic' | 'bank'; computedAnswer?: string };
const BANK_OUTCOME: VerifyOutcome = { verifiedBy: 'bank' };

async function verifyIfPossible(
  question: string,
  answer: string,
  distractors: string[],
): Promise<VerifyOutcome> {
  // Skip the round trip entirely when nothing could be proven anyway.
  if (!classifyVerifiableTopic(question)) return BANK_OUTCOME;
  try {
    const mod = await import('./verifyMath.ts');
    return await mod.verifyMathItem(question, answer, distractors);
  } catch {
    return BANK_OUTCOME;
  }
}

type Lang = 'ar' | 'en';
type QType = 'multiple_choice' | 'short_answer' | 'fill_blank' | 'true_false' | 'word_problem';
interface WQ {
  text: string; options?: string[]; answer: string; points: number;
  /** Checked working from the bank; becomes the key's `solution`, never part of the question. */
  steps?: string[];
  /** See `WorksheetQuestion.fromBank`. Set by `tryMathPractice` and nowhere it isn't true. */
  fromBank?: true;
  /** The KB lesson this question was written for — set on a wide-scope paper. */
  lessonId?: string;
  /** A bank word problem that is a real-life story — read by the worksheet, never stored. */
  story?: boolean;
  /** A drawing the question is about, from a bank item that carries one (see `WorksheetQuestion.visual`). */
  visual?: Figure;
}
/** Carries a bank item's mark — and its drawing — onto a quiz question, which copies fields one by one. */
const bankMark = (q: WQ): { fromBank?: true; visual?: Figure } => ({
  ...(q.fromBank ? { fromBank: true as const } : {}),
  ...(q.visual ? { visual: q.visual } : {}),
});
/**
 * Two questions are the same question when they ask the same thing of the same numbers. A question
 * with a drawing keeps its numbers in the drawing, and its stem is one of a handful («في الشكل
 * المجاور، … ما قياس BOC؟»), so the stem alone would call every second one a repeat: the dedupe
 * below would refuse them, burn the bank looking for another and cut the paper short.
 */
const questionKey = (q: { text: string; visual?: Figure }): string =>
  q.visual ? `${questionStemKey(q.text)}\u0000${JSON.stringify(q.visual)}` : questionStemKey(q.text);
/** A question as stored on the paper: the working belongs to the key, not the student's copy. */
const withoutSteps = ({ steps: _steps, story: _story, ...rest }: WQ): WQ => rest;

/**
 * The KB lesson to ground on: the id when the caller supplied one, otherwise
 * the topic if it clears the grounding confidence bar.
 *
 * **An id identifies a lesson; a title does not.** Four of the 33 Grade 10
 * maths lesson titles exist verbatim elsewhere in the curriculum, so resolving
 * by title alone grounded «النسب المثلثية» and «تبسيط المقادير الأسية» on Grade
 * 9 lessons, «المتتاليات» on a Grade 7 one, and «جمع المتجهات وطرحها» on Grade
 * 10 **physics** — a maths worksheet built from physics key terms. Every
 * `/ai-tools` screen already sends `AIRequest.lessonId`; this path simply threw
 * it away and asked the semantic search to guess what the caller already knew.
 *
 * The title path stays for callers that genuinely only hold a topic string —
 * chat, and a screen opened with a bare `topic` param.
 */
function groundedKb(topic: string, lang: Lang, lessonId?: string): KBLesson | null {
  if (lessonId) {
    const byId = getLessonById(lessonId);
    if (byId) return byId;
  }
  return resolveGroundedKbLesson(topic, lang);
}

function docsFromReq(req: AIRequest): DocumentGrounding {
  return parseDocumentGrounding(req.additionalContext);
}

function lpObjectivesFromDocs(
  topic: string,
  docs: DocumentGrounding,
  lang: Lang,
): string[] | null {
  if (!docs.present) return null;
  if (docs.objectives.length >= 2) return docs.objectives.slice(0, 4);
  if (docs.concepts.length) {
    const c = docs.concepts;
    if (lang === 'ar') {
      return [
        `أن يُعرِّف الطالب ${c[0]} (من المواد المرفوعة)`,
        c[1] ? `أن يشرح الطالب ${c[1]} بأمثلة من الملف` : `أن يطبق مفهوم ${topic} مستندًا إلى الملف`,
        `أن يحل تمارين مرتبطة بـ«${topic}» بمستويات متدرجة`,
      ];
    }
    return [
      `Students define ${c[0]} (from uploaded materials)`,
      c[1] ? `Students explain ${c[1]} with examples from the file` : `Students apply ${topic} using the uploaded file`,
      `Students solve progressive practice on “${topic}”`,
    ];
  }
  return null;
}

// ─── Core helpers ─────────────────────────────────────────────────────────────

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * A question template plus the difficulty tier it actually is.
 *
 * The tier lives ON each template rather than in a separate index list: a
 * parallel list of indices silently mismatches the moment someone reorders or
 * inserts a template, and the failure would look like "difficulty does nothing"
 * — which is the bug this was written to fix.
 */
type TieredTemplate = { tier: DiffTier; make: () => WQ };

/**
 * Pick a template from the requested tier.
 *
 * Falls back to the adjacent tier when a slice is empty, mirroring the shape
 * `takeConcreteMath` already uses for the math bank (`mathPractice.ts`): a
 * question from the neighbouring tier beats no question at all, and beats
 * silently serving every tier from one pool — which is what these factories
 * did before, with `diff` reaching only the points value.
 */
function pickTiered(templates: TieredTemplate[], diff: string): () => WQ {
  const tier: DiffTier = diff === 'easy' || diff === 'hard' ? diff : 'medium';
  const fallback: Record<DiffTier, DiffTier[]> = {
    easy: ['easy', 'medium', 'hard'],
    medium: ['medium', 'easy', 'hard'],
    hard: ['hard', 'medium', 'easy'],
  };
  for (const t of fallback[tier]) {
    const slice = templates.filter(x => x.tier === t);
    if (slice.length > 0) return pick(slice).make;
  }
  return templates[0].make;
}

/** Place `correct` at a random position among the wrongs for MC questions */
function placeCorrect(correct: string, wrongs: string[]): string[] {
  const pos = Math.floor(Math.random() * (wrongs.length + 1));
  return [...wrongs.slice(0, pos), correct, ...wrongs.slice(pos)];
}

/**
 * Normalize question stem for duplicate detection: the answer space, and the
 * answer a true/false item proposes, are not part of the question. Without the
 * second, one item asked as multiple choice and again as true/false read as two
 * different stems, and a quiz printed «دائرة نصف قطرها 10 سم، وفيها وتر طوله
 * 12 سم…» three times (found 2026-10-15).
 */
function questionStemKey(text: string): string {
  return text
    .replace(/\n\n(?:الإجابة المقترحة|Proposed answer|الإجابة|Answer|مساحة العمل|Work space):[\s\S]*$/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Shared entry: a concrete bank item, else null (caller falls back to the
 * subject-blind templates below).
 *
 * Chemistry was added 2026-09-16. Before that this returned null for every
 * chemistry lesson — correctly, since `isMathContext` is subject-authoritative
 * — and every chemistry question came from the generic templates, which name
 * the topic but ask nothing about it («أيّ مما يلي يُعرِّف {الموضوع} بشكل
 * صحيح؟», distractor «لا شيء مما ذُكر»). That is the whole of "the exams feel
 * generic" for chemistry.
 *
 * Chemistry is asked first, and the order is load-bearing for exactly one
 * case: a free-text topic with no lesson picked and no subject passed, where
 * both fall back to matching words. `MATH_TEXT_RE` contains «معادل» and
 * «أسس», so «المعادلة الكيميائية» matches it; the chemistry pattern is the
 * narrower of the two and does not match maths topics. Asking it first means
 * the specific signal wins. Whenever a subject or a resolved lesson IS present
 * — which is every path through the app's own forms — the two are exclusive by
 * construction and the order changes nothing.
 *
 * The name is unchanged so the ten call sites below read as they did.
 */
function tryMathPractice(
  type: QType,
  topic: string,
  kb: KBLesson | null,
  diff: string,
  lang: Lang,
  points: number,
  subject?: string,
  /**
   * Passed straight through to `takeConcreteMath`/`takeConcreteChem` — false
   * for the worksheet path, so an exhausted family falls through to a
   * generic topic-templated question instead of repeating a bank item
   * verbatim on the same printed page. See `takeFromBank`.
   */
  allowRepeat: boolean = true,
  /**
   * Whether the caller keeps a question whole, `visual` included, and draws it: only the worksheet
   * and quiz question slots do. Off, a lesson's own generator never returns a question about a
   * figure — see `MathItemOptions` (lib/math-practice).
   */
  figures: boolean = false,
): WQ | null {
  const tier: DiffTier = diff === 'easy' || diff === 'hard' ? diff : 'medium';
  const item = isChemContext(topic, kb, subject)
    ? takeConcreteChem(type, topic, kb, tier, lang, points, undefined, allowRepeat)
    : isMathContext(topic, kb, subject)
      ? takeConcreteMath(type, topic, kb, tier, lang, points, undefined, allowRepeat, figures ? { figures: true } : {})
      : null;
  return item ? { ...item, fromBank: true } : null;
}

/**
 * Thrown while a quiz or worksheet is being built, when a lesson the bank
 * covers has no unused item left. The caller stops and returns the questions
 * it has: a shorter paper, not a paper padded with topic-templated sentences
 * that read like questions and test nothing.
 */
class BankSpentError extends Error {}
let bankOnly = false;

/** `tryMathPractice`, except that a spent bank is an error while `bankOnly` is set. */
function takeFromBankOrStop(...args: Parameters<typeof tryMathPractice>): WQ | null {
  const item = tryMathPractice(...args);
  if (item === null && bankOnly && (isChemContext(args[1], args[2], args[6]) || isMathContext(args[1], args[2], args[6]))) {
    throw new BankSpentError();
  }
  return item;
}

// ─── Lesson Plan helpers (Arabic) ────────────────────────────────────────────

/**
 * Objectives a lesson of this kind can honestly be given when the curriculum
 * states none. «أن يحل الطالب مسائل متنوعة» was every subject's fallback, which
 * is a maths objective on a Quran, art or PE lesson. `null` for mathematics,
 * which keeps its own.
 */
function kindObjectives(kind: LessonKind, topic: string, lang: Lang): string[] | null {
  const ar: Partial<Record<LessonKind, string[]>> = {
    science: [`أن يلاحظ الطالب ويصف ما يتصل ${arPrefixed('ب', topic)}`, `أن يفسّر الطالب ظاهرة مرتبطة ${arPrefixed('ب', topic)} مستندًا إلى دليل`, 'أن يوظّف الطالب ما تعلّمه في تفسير موقف جديد'],
    recitation: ['أن يقرأ الطالب ما تقرّر من آيات أو حديث قراءة سليمة', 'أن يبيّن الطالب معاني المفردات والفكرة الرئيسة', 'أن يربط الطالب القيمة المستفادة بسلوك من حياته'],
    arabic: ['أن يقرأ الطالب النص قراءة سليمة معبّرة', 'أن يوظّف الطالب المفردات الجديدة في جمل مفيدة', 'أن يكتب الطالب فقرة قصيرة سليمة موظّفًا ما تعلّمه'],
    english: ['أن يفهم الطالب اللغة المستهدفة في الدرس وينطقها نطقًا سليمًا', 'أن يستعمل الطالب اللغة المستهدفة في حوار قصير مع زميله', 'أن ينتج الطالب جملًا صحيحة عن نفسه أو عن محيطه'],
    social: [`أن يحدّد الطالب الأحداث أو المعالم الأساسية في «${topic}»`, 'أن يفسّر الطالب الأسباب والنتائج بالاستناد إلى مصدر', 'أن يبدي الطالب رأيًا مدعومًا بدليل من الدرس'],
    movement: ['أن يؤدي الطالب المهارة بنقاط أدائها الأساسية', 'أن يطبّق الطالب المهارة في لعبة أو موقف أداء مع الالتزام بقواعد السلامة', 'أن يقيّم الطالب أداءه ويحدّد نقطة للتحسين'],
    making: [`أن يتعرّف الطالب إلى المصطلحات والأدوات الأساسية في «${topic}»`, 'أن ينفّذ الطالب العمل المطلوب بخطواته الأساسية وبما يحقق معايير الجودة', 'أن يقيّم الطالب عمله ويقترح تحسينًا'],
  };
  const en: Partial<Record<LessonKind, string[]>> = {
    science: [`Students will observe and describe what relates to ${topic}`, `Students will explain a phenomenon linked to ${topic} using evidence`, 'Students will use what they learned to explain a new situation'],
    recitation: ['Students will read the set text correctly', 'Students will explain the meanings of the words and the main idea', 'Students will connect the value learned to their own behaviour'],
    arabic: ['Students will read the text correctly and expressively', 'Students will use the new vocabulary in meaningful sentences', 'Students will write a short, correct paragraph using what they learned'],
    english: ['Students will understand and say the target language correctly', 'Students will use the target language in a short pair dialogue', 'Students will produce correct sentences about themselves or their surroundings'],
    social: [`Students will identify the key events or features in “${topic}”`, 'Students will explain causes and consequences using a source', 'Students will give an opinion supported by evidence from the lesson'],
    movement: ['Students will perform the skill with its key performance points', 'Students will apply the skill in a game or performance task while following the safety rules', 'Students will assess their own performance and name one point to improve'],
    making: [`Students will recognise the key terms and tools in “${topic}”`, 'Students will carry out the required work through its main steps to the quality criteria', 'Students will evaluate their own work and suggest an improvement'],
  };
  return (lang === 'ar' ? ar : en)[kind] ?? null;
}

function lpObjectivesAr(topic: string, kb: KBLesson | null, custom?: string, kind: LessonKind = 'calc'): string[] {
  if (custom?.trim()) return custom.trim().split('\n').filter(Boolean);
  // Prefer official curriculum outcomes when present on the KB lesson
  if (kb?.objectives?.length) return [...kb.objectives];
  const own = kindObjectives(kind, topic, 'ar');
  if (own && (kind === 'movement' || kind === 'making' || kind === 'recitation')) return own;
  if (kb?.keyConceptsAr.length) {
    const c = kb.keyConceptsAr;
    return [
      `أن يُعرِّف الطالب ${c[0]}`,
      c[1] ? `أن يشرح الطالب ${c[1]} بأمثلة توضيحية` : (own?.[1] ?? `أن يطبق مفهوم ${topic} في حل مسائل متنوعة`),
      `أن يميّز الطالب بين المفاهيم الأساسية المرتبطة ${arPrefixed('ب', topic)} ويقارن بينها`,
    ];
  }
  return own ?? [
    `أن يُعرِّف الطالب المفاهيم الأساسية ${arPrefixed('ل', topic)}`,
    `أن يشرح الطالب تطبيقات ${topic} في الحياة اليومية`,
    `أن يحل الطالب مسائل متنوعة حول ${topic} بخطوات منهجية`,
  ];
}
/**
 * What the plan may tell a teacher to put on the screen.
 *
 * These generators used to say «اعرض صورة ذات صلة» / "Show a visual related
 * to X" unconditionally — an instruction to go and find a picture the app
 * never supplied, in the one section a teacher reads while the class is
 * already sitting down. It is the demo path's version of the same defect the
 * figure rule fixes on the live path: promising a visual that does not exist.
 *
 * It exists now, for the lessons that have one. The deck puts the book's own
 * figures on their own slides and the export prints them in the «من الكتاب
 * المدرسي» appendix, so the instruction can name that instead of sending the
 * teacher looking. Where there are no figures — most subjects; only both
 * maths, both chemistry and financial literacy have any — it returns '' and
 * the sentence is simply left out rather than asking for something nobody has.
 */
function bookFigureCue(kb: KBLesson | null, lang: Lang): string {
  if (!kb?.id || figuresForLesson(kb.id).length === 0) return '';
  return lang === 'ar'
    ? ' وسأعرض شكل الكتاب المدرسي في شريحة «من كتاب الطالب» وأناقش ما يراه الطلبة فيه.'
    : " Show the student-book figure on the “From the Student Book” slide and discuss what students notice in it.";
}

/**
 * Openings that suit the lesson. The generic ones — «التنبؤ والاستكشاف: اعرض
 * موقفًا حياتيًا واطلب التنبؤ بالتفسير» — are a science hook; on a surah or a
 * relay race they read as the wrong lesson. Science and social studies had been
 * left on the generic set; their own openers start from an observation or a
 * source instead of asking where the topic turns up in daily life.
 */
function kindIntro(kind: LessonKind, topic: string, lang: Lang): string[] | null {
  const ar: Partial<Record<LessonKind, string[]>> = {
    science: [
      `سأبدأ بظاهرة قصيرة أو صورة مثيرة مرتبطة بـ«${topic}» دون أن أفسّرها، ثم أسأل: «ماذا ترون؟ وماذا تتوقعون أن يحدث بعد ذلك؟» وسأسجّل التوقعات على السبورة لنعود إليها في نهاية الحصة.`,
      `سأسأل الطلبة: «أين صادفتم “${topic}” في بيتكم أو في الطبيعة؟» ثم أختار مثالًا واحدًا وأحوّله إلى سؤال يبحث عنه الدرس: «لماذا يحدث هذا؟»`,
      `سأعرض شيئًا أو صورة مرتبطة بـ«${topic}» وأطلب من كل طالب أن يكتب سؤالًا واحدًا يريد أن يعرف جوابه، ثم أجمع الأسئلة وأعلن أن الحصة ستجيب عن بعضها.`,
    ],
    social: [
      `سأعرض صورة أو خريطة أو سطرًا قصيرًا من مصدر الدرس عن «${topic}»، ثم أسأل: «ماذا نلاحظ؟ وما الذي يثير تساؤلكم؟» وسأدوّن أسئلة الطلبة لنحاول الإجابة عنها خلال الحصة.`,
      `سأطرح موقفًا قريبًا من حياة الطلبة له علاقة بـ«${topic}» وأسأل: «ماذا كنتم ستفعلون؟ ولماذا؟» ثم أربط إجاباتهم بما سندرسه اليوم.`,
      `سأسأل: «ماذا نعرف عن “${topic}”؟ ومن أين عرفنا ذلك؟» ثم أميّز مع الطلبة بين ما نعرفه بدليل وما سمعناه فقط، وأعلن أننا سنتحقّق منه بالمصدر.`,
    ],
    recitation: [
      `سأبدأ بتهيئة هادئة: أستمع دقيقتين إلى ما يعرفه الطلبة عن «${topic}»، ثم أعلن هدف الحصة: أن نقرأ قراءة سليمة، ونفهم المعنى، ونعمل بما نتعلّم.`,
      `سأسأل: «لماذا نتعلّم “${topic}”؟ وماذا نتوقع أن يتغيّر في سلوكنا؟» ثم أخبر الطلبة أنهم سيقرؤون ما تقرّر من آيات أو حديث ثم يتأمّلون معناه معًا.`,
    ],
    movement: [
      `سأبدأ بسؤال: «أين نستعمل مهارة “${topic}” في الألعاب أو في حياتنا؟» ثم أنبّه الطلبة إلى قواعد السلامة قبل الإحماء.`,
      `سأعرض أداءً سريعًا للمهارة (بنفسي أو بطالب متقن) وأسأل: «ما أهم ما لاحظتموه في الحركة؟» ثم أربط ملاحظاتهم بأهداف الدرس.`,
    ],
    arabic: [
      `سأبدأ بسؤال يهيّئ النص: «ماذا تتوقعون أن يتحدث عنه درس “${topic}”؟» وأدوّن توقعات الطلبة ثم أربطها بعنوان الدرس.`,
      `سأقرأ جملة أو عنوانًا من الدرس بصوت معبّر وأسأل: «ما الذي لفت انتباهكم؟» ثم أربط إجاباتهم بهدف الحصة.`,
    ],
    english: [
      `سأبدأ بإحماء قصير: أسئلة سريعة أو صورة تستثير مفردات «${topic}» قبل تقديم اللغة الجديدة، وسأشجّع الإجابة بأي لغة يتقنونها.`,
      `سأسأل بالإنجليزية الميسّرة أو بالإشارة: ماذا نعرف عن «${topic}»؟ وأكتب ما يعرفونه من كلمات على السبورة ليبني عليه الدرس.`,
    ],
    making: [
      `سأعرض عملًا منجزًا يتصل بـ«${topic}» وأسأل: «ما الذي يعجبكم فيه؟ وكيف ترون أنه صُنع؟» ثم أربط ملاحظاتهم بأهداف الدرس.`,
      `سأسأل: «أين نرى “${topic}” في حياتنا أو حولنا؟» وأدوّن الأمثلة، ثم أعلن ما سيصنعه الطلبة اليوم.`,
    ],
  };
  const en: Partial<Record<LessonKind, string[]>> = {
    science: [
      `Start with a short phenomenon or a striking picture linked to “${topic}”, without explaining it, and ask: “What do you see? What do you expect to happen next?” Record the predictions on the board so we can return to them at the end of the lesson.`,
      `Ask: “Where have you come across “${topic}” at home or in nature?” Then pick one example and turn it into the question the lesson will look into: “Why does this happen?”`,
      `Show an object or picture linked to “${topic}” and have each student write one question they want answered, then collect them and say the lesson will answer some of them.`,
    ],
    social: [
      `Show a picture, a map or a short line from the lesson’s source about “${topic}” and ask: “What do we notice? What makes you wonder?” Record the students’ questions to try to answer during the lesson.`,
      `Pose a situation close to students’ lives that relates to “${topic}” and ask: “What would you do, and why?” Then link their answers to what we will study today.`,
      `Ask: “What do we know about “${topic}”, and how do we know it?” Then separate with students what we know from evidence and what we have only heard, and say we will check it against the source.`,
    ],
    recitation: [
      `Begin with a calm preparation: listen for two minutes to what students already know about “${topic}”, then state the lesson’s aim: to read well, to understand, and to act on what we learn.`,
      `Ask: “Why do we learn “${topic}”? What do we expect to change in our behaviour?” Then tell students they will read the set text and then understand it together.`,
    ],
    movement: [
      `Open with: “Where do we use the skill “${topic}” in games or in our lives?” Then remind students of the safety rules before the warm-up.`,
      `Show a quick performance of the skill (yourself or a skilled student) and ask: “What did you notice most about the movement?” Then tie their observations to the lesson aims.`,
    ],
    arabic: [
      `Prepare the text with a question: “What do you expect the lesson “${topic}” to talk about?” Record students’ predictions and tie them to the lesson title.`,
      `Read a sentence or a heading from the lesson expressively and ask: “What caught your attention?” Then link their answers to the aim of the lesson.`,
    ],
    english: [
      `Start with a short warm-up: quick questions or a picture that brings out the vocabulary of “${topic}” before the new language is introduced, and welcome answers in any language students have.`,
      `Ask in simple English or by gesture: what do we know about “${topic}”? Write the words they already have on the board for the lesson to build on.`,
    ],
    making: [
      `Show a finished piece of work linked to “${topic}” and ask: “What do you like about it? How do you think it was made?” Then tie their observations to the lesson aims.`,
      `Ask: “Where do we see “${topic}” in our lives or around us?” Record the examples, then announce what students will make today.`,
    ],
  };
  return (lang === 'ar' ? ar : en)[kind] ?? null;
}

function lpIntroAr(topic: string, kb: KBLesson | null, kind: LessonKind = 'calc'): string {
  const own = kindIntro(kind, topic, 'ar');
  if (own) return pick(own) + bookFigureCue(kb, 'ar');
  if (kb) return pick([
    `سأبدأ بطرح السؤال: "أين نلتقي ${arPrefixed('ب', topic)} في حياتنا اليومية؟" وأسجّل إجابات الطلبة على السبورة.${bookFigureCue(kb, 'ar')} ثم أربط إجاباتهم بأهداف الدرس.`,
    `لعبة "ما أعرفه / ما أريد تعلّمه": يكتب الطلبة على ورقة ما يعرفونه عن ${kb.titleAr} (دقيقتان). تُشارك بعض الإجابات ثم أحدّد ما سنكتشفه معًا.`,
    `"التنبؤ والاستكشاف": سأعرض موقفًا حياتيًا مرتبطًا ${arPrefixed('ب', topic)} وأطلب من الطلبة التنبؤ بالتفسير، ثم أستخدم تنبؤاتهم كنقطة انطلاق لأهداف الدرس.`,
  ]);
  return pick([
    `سأبدأ بسؤال تحفيزي: "كيف يرتبط ${topic} بحياتنا اليومية؟" وأستمع لمشاركات 3-4 طلبة وأسجّلها على السبورة، ثم أبني عليها مدخلًا للدرس.`,
    `"فكّر – زاوج – شارك": يفكر كل طالب 30 ثانية فيما يعرفه عن ${topic}، يشارك زميله، ثم تُطرح بعض الإجابات على الصف.`,
  ]);
}
function lpClosureAr(topic: string, dur: number): string {
  const t = Math.round(dur * 0.1);
  return pick([
    `(${arMinutes(t)}) غلق الدرس:\n• أهم شيء تعلمته اليوم عن ${topic}.\n• سؤال لا يزال يراوده.\nوسأجمع البطاقات عند الخروج.`,
    `(${arMinutes(t)}) "3-2-1": سأطلب من كل طالب أن يكتب قبل الخروج:\n• 3 أشياء تعلمها\n• 2 مفاهيم يريد فهمها أكثر\n• 1 سؤال لديه عن ${topic}`,
  ]);
}

// ─── Lesson Plan helpers (English) ───────────────────────────────────────────

function lpObjectivesEn(topic: string, kb: KBLesson | null, custom?: string, kind: LessonKind = 'calc'): string[] {
  if (custom?.trim()) return custom.trim().split('\n').filter(Boolean);
  if (kb?.objectives?.length) return [...kb.objectives];
  const own = kindObjectives(kind, topic, 'en');
  if (own && (kind === 'movement' || kind === 'making' || kind === 'recitation')) return own;
  if (kb?.keyConceptsEn.length) {
    const c = kb.keyConceptsEn;
    return [
      `Students will define and explain ${c[0]}`,
      c[1] ? `Students will describe ${c[1]} with real-world examples` : (own?.[1] ?? `Students will apply ${topic} to solve varied problems`),
      `Students will compare and contrast the key concepts related to ${topic}`,
    ];
  }
  return own ?? [
    `Students will define key concepts related to ${topic}`,
    `Students will explain real-world applications of ${topic}`,
    `Students will solve problems involving ${topic} using systematic methods`,
  ];
}
function lpIntroEn(topic: string, kb: KBLesson | null, kind: LessonKind = 'calc'): string {
  const own = kindIntro(kind, topic, 'en');
  if (own) return pick(own) + bookFigureCue(kb, 'en');
  if (kb) return pick([
    `Open with: "Where do we encounter ${topic} in everyday life?" Record 3-4 student responses on the board.${bookFigureCue(kb, 'en')} Then bridge to today's objectives.`,
    `"Know / Want to Know" activity: Students write what they already know about ${kb.titleEn} (2 min). Share responses, then identify what we'll discover together.`,
    `"Predict & Explore": Present a real-world scenario related to ${topic}. Ask students to predict the explanation. Use their predictions to motivate the lesson.`,
  ]);
  return pick([
    `Open with: "How does ${topic} connect to our daily lives?" Listen to 3-4 student responses and record them on the board as a bridge to the lesson.`,
    `"Think – Pair – Share": Students think for 30 seconds about what they know about ${topic}, share with a partner, then selected pairs share with the class.`,
  ]);
}
function lpClosureEn(topic: string, dur: number): string {
  const t = Math.round(dur * 0.1);
  return pick([
    `(${t} min) Exit ticket:\n• Most important thing learned about ${topic}.\n• One remaining question.\nCollect at the door.`,
    `(${t} min) "3-2-1" reflection:\n• 3 things learned\n• 2 concepts to explore further\n• 1 question about ${topic}`,
  ]);
}
/** Homework a lesson of this kind can honestly be given — «بيّن خطوات الحل» is for maths. */
function kindHomework(kind: LessonKind, topic: string, lang: Lang): string[] | null {
  const ar: Partial<Record<LessonKind, string[]>> = {
    science: [`لاحظ في بيتك أو في الطريق ظاهرة مرتبطة ${arPrefixed('ب', topic)}، وسجّل ملاحظتين وتفسيرًا واحدًا مدعومًا بدليل.`, `ارسم مخططًا مبسّطًا يوضّح الفكرة الرئيسة في ${topic}، وسمِّ أجزاءه واكتب تحته جملتين تشرحانه.`],
    recitation: [`راجع ما قرأناه في الحصة ثلاث مرات مع أحد أفراد أسرتك، وسجّل موقفًا طبّقت فيه القيمة المستفادة من «${topic}».`, `اكتب جملة مفيدة تستعمل فيها كلمتين جديدتين من درس «${topic}»، ثم اقرأها لأحد أفراد أسرتك.`],
    arabic: [`اكتب فقرة من خمس جمل عن «${topic}»، مستعملًا ثلاث كلمات جديدة من الدرس.`, 'اقرأ نص الدرس بصوت معبّر لأحد أفراد أسرتك، ثم أخبره بالفكرة الرئيسة بكلماتك.'],
    english: ['اكتب خمس جمل تستعمل فيها اللغة التي تعلّمتها اليوم عن نفسك أو أسرتك، واقرأها بصوت عالٍ لأحد في البيت.', 'اصنع بطاقات للمفردات الجديدة: كلمة وصورة وجملة لكل بطاقة.'],
    social: [`اختر حدثًا أو مكانًا من درس «${topic}» واكتب فقرة قصيرة تشرح سببه ونتيجته مستعينًا بالكتاب.`, `اسأل أحد كبار أسرتك سؤالًا يتصل ${arPrefixed('ب', topic)} وسجّل إجابته في ثلاث جمل، ثم قارنها بما في الكتاب.`],
    movement: ['مارس تمرينين من تمارين اليوم عشر دقائق في البيت أو الحديقة، وسجّل ما شعرت به وما تحسّن.', `علِّم أحد أفراد أسرتك الحركة الأساسية في «${topic}» بأسلوب آمن، ولاحظ نقاط الأداء.`],
    making: ['أكمل عملك أو حسّنه في البيت مستعينًا ببطاقة المعايير، وأحضره أو صوّره للصف.', `ابحث عن مثال واحد من حياتك أو بيئتك يتصل ${arPrefixed('ب', topic)} وصِفه بجملتين.`],
  };
  const en: Partial<Record<LessonKind, string[]>> = {
    science: [`Observe a phenomenon linked to ${topic} at home or on the way, and record two observations and one explanation backed by evidence.`, `Draw a simple diagram of the main idea in ${topic}, label its parts and write two sentences under it explaining it.`],
    recitation: [`Review what we read in class three times with a family member, and note a situation where you applied the value learned from “${topic}”.`, `Write a meaningful sentence using two new words from “${topic}”, then read it to a family member.`],
    arabic: [`Write a five-sentence paragraph about ${topic} using three new words from the lesson.`, 'Read the lesson text expressively to a family member, then tell them the main idea in your own words.'],
    english: ['Write five sentences in the language you learned today about yourself or your family, and read them aloud to someone at home.', 'Make flashcards for the new vocabulary: a word, a picture and a sentence on each card.'],
    social: [`Choose an event or place from “${topic}” and write a short paragraph explaining its cause and consequence, using the textbook.`, `Ask an older family member a question about ${topic}, write their answer in three sentences, then compare it with the textbook.`],
    movement: ['Practise two exercises from the lesson for ten minutes at home or in the park, and note how you felt and what improved.', `Teach a family member the basic movement in “${topic}” safely, and watch the performance points.`],
    making: ['Finish or improve your work at home using the criteria card, and bring it or a photo of it to class.', `Find one example from your life or surroundings linked to ${topic} and describe it in two sentences.`],
  };
  return (lang === 'ar' ? ar : en)[kind] ?? null;
}
function lpHomework(topic: string, lang: Lang, kind: LessonKind = 'calc'): string {
  const own = kindHomework(kind, topic, lang);
  if (own) return pick(own);
  return pick(lang === 'ar' ? [
    `أجب عن التمارين المحددة من الكتاب المدرسي حول ${topic}. بيّن خطوات الحل كاملة.`,
    `اكتب ملخصًا شخصيًا من 10 جمل عن ${topic}. أضف مثالًا حياتيًا وجدته بنفسك.`,
  ] : [
    `Complete the assigned textbook exercises on ${topic}. Show all working for full credit.`,
    `Write a 10-sentence personal summary of ${topic} including a real-world example you found.`,
  ]);
}
/**
 * Plan for a short warm-up reviewing prior material — grounded curriculum
 * concepts (only when `includePriorReview` + a non-empty `priorKnowledge`)
 * and/or the teacher's own free-text notes on topics to re-explain.
 * `undefined` when neither input is present, so callers can omit the field.
 *
 * Each concept gets the same three steps as the live prompt
 * (`PRIOR_REVIEW_SHAPE_AR` in `artifacts/api-server/src/lib/prompts.ts`):
 * check who has it, re-teach those who do not, confirm. It used to be one
 * sentence naming the concepts, which a teacher cannot teach from. Offline
 * there is no model to write the questions, so the steps say what to ask
 * ABOUT, never a made-up question or answer. At most three concepts get the
 * routine (5–10 minutes holds no more); the rest get one quick oral question.
 */
export const PRIOR_REVIEW_ROUTINE_MAX = 3;

/**
 * A count of students as Arabic writes it. `afterMin` is the phrase after «من»
 * (genitive dual «طالبَين»); otherwise nominative («طالبان»). 3–10 take the
 * plural, 11–99 the accusative singular, and 100, 101, 102… the genitive
 * singular («100 طالب»).
 */
function studentsAr(n: number, afterMin = false): string {
  if (n === 1) return 'طالب واحد';
  if (n === 2) return afterMin ? 'طالبَين' : 'طالبان';
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${n} طلاب`;
  if (n >= 100 && lastTwo <= 2) return `${n} طالب`;
  return `${n} طالبًا`;
}

export function lpPriorReview(
  priorConcepts: string[],
  notes: string,
  lang: Lang,
  topic = '',
  /**
   * The class's readiness-check results (`AIRequest.priorReadiness`). With
   * them, the concepts most of the class missed take the routine first and are
   * named with the count («أخطأ 14 من 22 طالبًا…»); concepts nearly everyone
   * knew (`isWellKnown`) drop to the quick oral question.
   */
  readiness?: PriorReadiness,
): string | undefined {
  const ordered = orderByReadiness(priorConcepts.map(c => c.trim()).filter(Boolean), readiness);
  const hasNotes = notes.trim().length > 0;
  if (ordered.length === 0 && !hasNotes) return undefined;
  const needsWork = ordered.filter(c => !c.result || !isWellKnown(c.result));
  const known = ordered.filter(c => c.result && isWellKnown(c.result));
  const taught = needsWork.slice(0, PRIOR_REVIEW_ROUTINE_MAX);
  const oral = [...needsWork.slice(PRIOR_REVIEW_ROUTINE_MAX), ...known];
  const today = topic.trim();
  const countAr = (r: { missed: number; answered: number }) =>
    `أخطأ ${r.missed} من ${studentsAr(r.answered, true)} في هذا المفهوم في اختبار الجاهزية`;
  const countEn = (r: { missed: number; answered: number }) =>
    `${r.missed} of ${r.answered} ${r.answered === 1 ? 'student' : 'students'} missed this on the readiness check`;

  if (lang === 'ar') {
    const lines = ['سأخصّص 5-10 دقائق في بداية الحصة لمراجعة ما يحتاجه الطلبة قبل الدرس الجديد، وسأمرّ بكل مفهوم في ثلاث خطوات: تحقّق، ثم إعادة شرح لمن يحتاج، ثم تأكيد.'];
    if (readiness) lines.push(`رتّبت المفاهيم بحسب نتائج اختبار الجاهزية (${studentsAr(readiness.studentCount)}): ما أخطأ فيه أكثر الصف أولًا.`);
    taught.forEach(({ text: c, result }, i) => {
      lines.push(
        '',
        `${i + 1}) «${c}»${result ? ` — ${countAr(result)}.` : ''}`,
        '• تحقّق (دقيقة): سأكتب على السبورة سؤالًا قصيرًا واحدًا عن هذا المفهوم من الصف السابق، ويجيب كل طالب على ورقته ويرفعها، فأعرف من يتقنه.',
        '• إعادة شرح (2-3 دقائق، إن أخطأ عدد من الطلبة): سأحلّ مثالًا واحدًا خطوة بخطوة على السبورة، وأسأل بعد كل خطوة: «لماذا فعلنا ذلك؟»',
        '• تأكيد (دقيقة): سأعطي سؤالًا مشابهًا بأرقام أو أمثلة أخرى، يحلّه الطلبة في أزواج، وأتابع من أخطأ في التحقّق.',
      );
    });
    if (oral.length > 0) {
      lines.push('', `وسأطرح سؤالًا شفهيًا سريعًا عن كل من: ${oral.map(({ text: c, result }) => `«${c}»${result && isWellKnown(result) ? ` (أتقنه معظم الصف: أخطأ ${result.missed} من ${result.answered})` : ''}`).join('، ')}.`);
    }
    if (hasNotes) lines.push('', `بحسب ملاحظات المعلم: ${notes.trim()}`);
    if (today) lines.push('', `ثم سأربط المراجعة بالدرس الجديد: «سنحتاج ما راجعناه الآن في درس اليوم: ${today}».`);
    return lines.join('\n');
  }

  const lines = ['I will spend 5-10 minutes at the start of the lesson reviewing what students need before the new material, taking each concept in three steps: check, re-teach those who need it, then confirm.'];
  if (readiness) lines.push(`Concepts are ordered by the readiness check (${readiness.studentCount} ${readiness.studentCount === 1 ? 'student' : 'students'}): what most of the class missed comes first.`);
  taught.forEach(({ text: c, result }, i) => {
    lines.push(
      '',
      `${i + 1}) “${c}”${result ? ` — ${countEn(result)}.` : ''}`,
      '• Check (1 min): I will write one short question on this concept from the previous grade on the board; every student answers on paper and holds it up, so I can see who has it.',
      '• Re-teach (2-3 min, if several students miss it): I will work one example step by step on the board, asking after each step: “Why did we do that?”',
      '• Confirm (1 min): I will give a similar question with different numbers or examples for students to solve in pairs, and follow up with those who missed the check.',
    );
  });
  if (oral.length > 0) {
    lines.push('', `I will also ask one quick oral question on each of: ${oral.map(({ text: c, result }) => `“${c}”${result && isWellKnown(result) ? ` (most of the class knew it: ${result.missed} of ${result.answered} missed)` : ''}`).join(', ')}.`);
  }
  if (hasNotes) lines.push('', `Per the teacher's notes: ${notes.trim()}`);
  if (today) lines.push('', `Then I will link the review to the new lesson: “We will need what we just reviewed in today's lesson: ${today}.”`);
  return lines.join('\n');
}

// ─── Key-term definitions ─────────────────────────────────────────────────────

/**
 * A key term's definition, or null when there is not one to use.
 *
 * `definitionAr` is frequently an **empty string** rather than absent — 8 of
 * the 36 Grade 10 maths lessons have one, «المعادلة الأسية» and «قانون جيب
 * التمام» among them. That matters because `??` does not fire on `''`, so
 * `t0?.definitionAr?.split(' ').slice(0, 9).join(' ') ?? fallback` evaluated to
 * `''` and flowed straight through as the answer. The multiple-choice factory
 * then shipped an item whose *correct option* was the empty string, and the
 * worksheet's answer key had a blank entry for it — roughly half the
 * generations on those lessons, because the affected template is one of two in
 * the easy tier.
 *
 * Every site that reads a definition goes through here, so a blank one can only
 * ever become a stated fallback and never a blank answer.
 */
function definitionOf(definition: string | undefined): string | null {
  const trimmed = definition?.trim();
  return trimmed ? trimmed : null;
}

/** First `words` words of a definition, or null when there is no definition. */
function defWords(definition: string | undefined, words: number): string | null {
  const full = definitionOf(definition);
  return full ? full.split(/\s+/).slice(0, words).join(' ') : null;
}

/** First `chars` characters of a definition, or null when there is none. */
function defChars(definition: string | undefined, chars: number): string | null {
  return definitionOf(definition)?.substring(0, chars) ?? null;
}

// ─── Points helpers ───────────────────────────────────────────────────────────

function mcPts(diff: string) { return diff === 'easy' ? 2 : diff === 'hard' ? 6 : 4; }
function saPts(diff: string) { return diff === 'easy' ? 4 : diff === 'hard' ? 10 : 6; }
function fbPts(diff: string) { return diff === 'easy' ? 2 : diff === 'hard' ? 4 : 3; }
function tfPts(_diff: string) { return 2; }

// ─── Arabic question factories — one question per call, random phrasing ───────

function makeMCQ_ar(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = mcPts(diff);
  const math = takeFromBankOrStop('multiple_choice', topic, kb, diff, 'ar', pts, subject, allowRepeat, figures);
  if (math) return math;
  const t0 = kb?.keyTerms?.filter(t => t.ar?.trim())[0];
  const t1 = kb?.keyTerms?.filter(t => t.ar?.trim())[1];
  const c0 = kb?.keyConceptsAr?.[0]?.trim() || topic;
  const c1 = kb?.keyConceptsAr?.[1]?.trim() || `تطبيق ${topic}`;

  const correct0 = defWords(t0?.definitionAr, 9) ?? `الوصف الصحيح لـ${topic}`;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `أيّ مما يلي يُعرِّف ${t0?.ar ?? topic} بشكل صحيح؟`, options: placeCorrect(correct0, [`مفهوم يختلف عن ${topic}`, 'وصف لظاهرة أخرى', 'لا شيء مما ذُكر']), answer: correct0, points: pts }) },
    { tier: 'medium', make: () => ({ text: `عند تطبيق ${topic} في مسألة حياتية، ما الخطوة الأولى الصحيحة؟`, options: placeCorrect('تحديد المعطيات والمطلوب بدقة', ['كتابة الإجابة النهائية مباشرة', 'تخمين النتيجة دون تحليل', 'تجاهل البيانات الناقصة']), answer: 'تحديد المعطيات والمطلوب بدقة', points: pts }) },
    { tier: 'medium', make: () => ({ text: `أيّ مما يلي ليس من خصائص ${c0}؟`, options: placeCorrect('لا يحتاج إلى تدريب سابق', ['له قواعد منهجية ثابتة', 'يرتبط بالمعرفة السابقة', 'يُطبَّق في مواقف متعددة']), answer: 'لا يحتاج إلى تدريب سابق', points: pts }) },
    { tier: 'medium', make: () => ({ text: `ما الأداة الأنسب لتحليل مسألة تتعلق بـ${topic}؟`, options: placeCorrect('التحليل المنهجي خطوة بخطوة', ['التخمين والتجربة العشوائية', 'الاعتماد الكلي على الذاكرة', 'تجنّب القواعد الأساسية']), answer: 'التحليل المنهجي خطوة بخطوة', points: pts }) },
    { tier: 'hard', make: () => ({ text: `ما الفرق الرئيسي بين ${c0} و${c1}؟`, options: placeCorrect('يختلفان في الآلية والتطبيق', ['لا فرق بينهما', 'أحدهما أكثر أهمية دائمًا', 'غير مترابطَين بالموضوع']), answer: 'يختلفان في الآلية والتطبيق', points: pts }) },
    { tier: 'hard', make: () => ({ text: `أيّ العبارات التالية تصف بشكل أدق تطبيق ${topic}؟`, options: placeCorrect('يُستخدم لحل مشكلات حقيقية ومتنوعة', ['مقتصر على النظريات فقط', 'لا يرتبط بمادة أخرى', 'لا يُطبَّق خارج الكتاب']), answer: 'يُستخدم لحل مشكلات حقيقية ومتنوعة', points: pts }) },
    { tier: 'hard', make: () => ({ text: `إذا أردت إثبات إتقانك لـ${topic}، ما الأسلوب الأفضل؟`, options: placeCorrect('حل مسائل جديدة وشرح خطوات التفكير', ['حفظ التعريفات دون فهم', 'نسخ الأمثلة من الكتاب', 'مشاهدة فيديو حول الموضوع فقط']), answer: 'حل مسائل جديدة وشرح خطوات التفكير', points: pts }) },
    { tier: 'easy', make: () => ({ text: `أيّ مما يلي يُعدّ مثالًا صحيحًا على تطبيق ${topic}؟`, options: placeCorrect(t1 ? `استخدام ${t1.ar} في تفسير ظاهرة` : `تطبيقه في حل مسألة عملية`, ['مثال غير مرتبط بالموضوع', 'مثال من موضوع مختلف', 'لا يوجد تطبيق حقيقي']), answer: t1 ? `استخدام ${t1.ar} في تفسير ظاهرة` : `تطبيقه في حل مسألة عملية`, points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

function makeSAQ_ar(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = saPts(diff);
  const math = takeFromBankOrStop('short_answer', topic, kb, diff, 'ar', pts, subject, allowRepeat, figures);
  if (math) return math;
  const t0 = kb?.keyTerms?.filter(t => t.ar?.trim())[0];
  const t1 = kb?.keyTerms?.filter(t => t.ar?.trim())[1];
  const c0 = kb?.keyConceptsAr?.[0]?.trim() || topic;
  const c1 = kb?.keyConceptsAr?.[1]?.trim() || `تطبيق ${topic}`;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `اشرح بأسلوبك الخاص مفهوم ${t0?.ar ?? topic} مع إعطاء مثال تطبيقي.`, answer: defWords(t0?.definitionAr, 10) ? `التعريف: ${defWords(t0?.definitionAr, 10)}... + مثال حياتي.` : `التعريف الدقيق + مثال واضح.`, points: pts }) },
    { tier: 'easy', make: () => ({ text: `صِف الخطوات المنهجية التي تتبعها لحل مسألة تتعلق بـ${topic}. استخدم قائمة مرقّمة.`, answer: 'الخطوات: 1. تحديد المعطيات 2. اختيار الأسلوب 3. التنفيذ 4. التحقق.', points: pts }) },
    { tier: 'medium', make: () => ({ text: `كيف يرتبط ${topic} بما درسناه سابقًا؟ اذكر ارتباطًا واحدًا على الأقل وفسّره.`, answer: 'ارتباط منطقي موثّق مع وحدة أو مادة سابقة.', points: pts }) },
    { tier: 'medium', make: () => ({ text: `ما أهمية دراسة ${topic}؟ اذكر فائدتين على الأقل وأعطِ مثالًا لكل منهما.`, answer: 'فائدتان: 1. بناء مهارة… 2. تطبيق على… مع مثالين.', points: pts }) },
    { tier: 'hard', make: () => ({ text: `قارن بين ${c0} و${c1} من حيث التعريف والتطبيق.`, answer: `${c0} يختلف عن ${c1} في: الآلية / التطبيق / النتيجة.`, points: pts }) },
    { tier: 'medium', make: () => ({ text: `أعطِ مثالًا حياتيًا على تطبيق ${topic} وفسّر كيف يرتبط بالمفهوم العلمي.`, answer: 'مثال واضح + ربط بالمفهوم: المبدأ العلمي الذي يفسّره.', points: pts }) },
    { tier: 'hard', make: () => ({ text: t1 ? `ما العلاقة بين ${t0?.ar ?? c0} و${t1.ar}؟ اشرح بمثال.` : `اشرح كيف يساعدك فهم ${topic} في حل مسائل من الحياة اليومية.`, answer: t1 ? `العلاقة: ${t0?.ar ?? c0} يؤدي إلى / يُسبب / يرتبط بـ${t1.ar}.` : 'وصف تطبيق حياتي ملموس مع تفسير.', points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

function makeFBQ_ar(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = fbPts(diff);
  const math = takeFromBankOrStop('fill_blank', topic, kb, diff, 'ar', pts, subject, allowRepeat, figures);
  if (math) return math;
  const t0 = kb?.keyTerms?.filter(t => t.ar?.trim())[0];
  const t1 = kb?.keyTerms?.filter(t => t.ar?.trim())[1];
  const c0 = kb?.keyConceptsAr?.[0]?.trim() || topic;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `أكمل: ${t0?.ar ?? topic} يُعرَّف بأنه __________.`, answer: defWords(t0?.definitionAr, 6) ?? 'راجع تعريف الكتاب المدرسي', points: pts }) },
    { tier: 'medium', make: () => ({ text: `عند تطبيق ${topic}، فإن __________ يتغير نتيجة __________.`, answer: 'المتغير / السبب (راجع الكتاب المدرسي)', points: pts }) },
    { tier: 'easy', make: () => ({ text: `الخطوات الثلاث الرئيسية لتطبيق ${topic} هي: __________، __________، __________.`, answer: '1. تحديد المعطيات 2. التطبيق 3. التحقق', points: pts }) },
    { tier: 'medium', make: () => ({ text: `${c0} يرتبط بمفهوم أساسي ويؤدي إلى نتيجة محددة — اذكرهما.`, answer: 'يذكر الطالب المفهوم المرتبط والنتيجة المترتبة عليه (راجع الكتاب المدرسي)', points: pts }) },
    { tier: 'hard', make: () => ({ text: t1 ? `الفرق الرئيسي بين ${t0?.ar ?? c0} و${t1.ar} هو أن __________ بينما __________.` : `القاعدة الأساسية في ${topic} تنص على أن __________ يؤدي إلى __________.`, answer: t1 ? `يختلف ${t0?.ar ?? c0} عن ${t1.ar} في التعريف والتطبيق (راجع تعريف كل منهما في الكتاب المدرسي)` : 'القاعدة / النتيجة (راجع الكتاب)', points: pts }) },
    { tier: 'hard', make: () => ({ text: `عندما يزداد __________ في سياق ${topic}، يتغير __________ وفقًا لذلك.`, answer: 'المتغير المستقل / المتغير التابع', points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

function makeTFQ_ar(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = tfPts(diff);
  const math = takeFromBankOrStop('true_false', topic, kb, diff, 'ar', pts, subject, allowRepeat, figures);
  if (math) return math;
  const c0 = kb?.keyConceptsAr?.[0]?.trim() || topic;
  const c1 = kb?.keyConceptsAr?.[1]?.trim() || `تطبيق ${topic}`;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `${c0} يُعدّ من الأسس الجوهرية في ${topic}.`, options: ['صح', 'خطأ'], answer: 'صح', points: pts }) },
    { tier: 'medium', make: () => ({ text: `يمكن إتقان ${topic} دون فهم ${c1}.`, options: ['صح', 'خطأ'], answer: 'خطأ', points: pts }) },
    { tier: 'easy', make: () => ({ text: `${topic} له تطبيقات واسعة في الحياة اليومية خارج الفصل الدراسي.`, options: ['صح', 'خطأ'], answer: 'صح', points: pts }) },
    { tier: 'easy', make: () => ({ text: `المعرفة السابقة غير ضرورية لفهم ${topic}.`, options: ['صح', 'خطأ'], answer: 'خطأ', points: pts }) },
    { tier: 'medium', make: () => ({ text: `${topic} مستقل تمامًا ولا يرتبط بمواضيع الوحدات الأخرى.`, options: ['صح', 'خطأ'], answer: 'خطأ', points: pts }) },
    { tier: 'hard', make: () => ({ text: `تطبيق ${topic} في مسائل جديدة يُعدّ دليلًا على الإتقان الحقيقي.`, options: ['صح', 'خطأ'], answer: 'صح', points: pts }) },
    { tier: 'hard', make: () => ({ text: `جميع مسائل ${topic} لها أسلوب حل واحد فقط.`, options: ['صح', 'خطأ'], answer: 'خطأ', points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

/** Real-life word problem aligned with "حل مسائل حياتية" curriculum phrasing. */
function makeWPQ_ar(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = saPts(diff);
  const math = takeFromBankOrStop('word_problem', topic, kb, diff, 'ar', pts, subject, allowRepeat, figures);
  if (math) return math;
  const c0 = kb?.keyConceptsAr?.[0]?.trim() || topic;
  const obj = kb?.objectives?.find(o => /حياتي|مسألة|نمذج/.test(o));
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({
      text: `مسألة حياتية: يحتاج محلّ تجاري إلى تطبيق «${topic}» لحساب تكلفة عرض ترويجي. اكتب المعطيات اللازمة، ثم حل المسألة مبيّنًا خطواتك.`,
      answer: `نمذجة الموقف بمفاهيم ${topic}، ثم الحل خطوة بخطوة والتحقق من المعقولية.`,
      points: pts,
    }) },
    { tier: 'medium', make: () => ({
      text: `مسألة حياتية: تريد عائلة تخطيط ميزانية أسبوعية باستخدام ${c0}. صِغ مسألة من واقع الحياة تتطلب ${topic}، ثم حلّها.`,
      answer: `صياغة موقف حقيقي + تطبيق ${topic} + إجابة عددية مع وحدات إن لزم.`,
      points: pts,
    }) },
    { tier: 'hard', make: () => ({
      text: obj
        ? `مسألة حياتية مرتبطة بنتاج الدرس («${obj}»): صف موقفًا يوميًا، ثم حلّه باستعمال ${topic}.`
        : `مسألة حياتية: مهندس يحتاج ${topic} لتقدير كمية مواد لمشروع صغير. اكتب المعطيات وحل المسألة.`,
      answer: `تحديد المعطيات والمطلوب، اختيار الأسلوب المناسب لـ${topic}، الحل والتحقق.`,
      points: pts,
    }) },
  ];
  return pickTiered(templates, diff)();
}

function makePriorReviewQ_ar(concept: string): WQ {
  return {
    text: `مراجعة: اشرح مفهوم «${concept}» بإيجاز، واذكر مثالًا واحدًا يوضح فهمك.`,
    answer: `تعريف موجز لـ«${concept}» + مثال صحيح.`,
    points: 3,
  };
}

// ─── English question factories ───────────────────────────────────────────────

function makeMCQ_en(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = mcPts(diff);
  const math = takeFromBankOrStop('multiple_choice', topic, kb, diff, 'en', pts, subject, allowRepeat, figures);
  if (math) return math;
  const t0 = kb?.keyTerms?.filter(t => t.en?.trim())[0];
  const t1 = kb?.keyTerms?.filter(t => t.en?.trim())[1];
  const c0 = kb?.keyConceptsEn?.[0]?.trim() || topic;
  const c1 = kb?.keyConceptsEn?.[1]?.trim() || `application of ${topic}`;
  const correct0 = defChars(t0?.definitionEn, 60) ?? `The correct description of ${topic}`;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `Which of the following correctly defines ${t0?.en ?? topic}?`, options: placeCorrect(correct0, [`An unrelated concept`, 'A description of a different phenomenon', 'None of the above']), answer: correct0, points: pts }) },
    { tier: 'medium', make: () => ({ text: `When applying ${topic} to a real-world problem, what is the first step?`, options: placeCorrect('Identify what is given and what is asked', ['Write the final answer immediately', 'Guess the answer without analysis', 'Ignore any missing data']), answer: 'Identify what is given and what is asked', points: pts }) },
    { tier: 'medium', make: () => ({ text: `Which of the following is NOT a characteristic of ${c0}?`, options: placeCorrect('It requires no prior practice', ['It has consistent rules', 'It builds on prior knowledge', 'It applies across multiple contexts']), answer: 'It requires no prior practice', points: pts }) },
    { tier: 'medium', make: () => ({ text: `What is the most effective approach when analysing a problem involving ${topic}?`, options: placeCorrect('Systematic step-by-step analysis', ['Random guessing', 'Relying solely on memory', 'Avoiding fundamental rules']), answer: 'Systematic step-by-step analysis', points: pts }) },
    { tier: 'hard', make: () => ({ text: `What is the main difference between ${c0} and ${c1}?`, options: placeCorrect('They differ in mechanism and application', ['There is no difference', 'One is always more important', 'They are unrelated to this topic']), answer: 'They differ in mechanism and application', points: pts }) },
    { tier: 'hard', make: () => ({ text: `Which statement best captures the application of ${topic}?`, options: placeCorrect('Used to solve real, diverse problems', ['Limited to theory only', 'Unrelated to other subjects', 'Cannot be applied outside the textbook']), answer: 'Used to solve real, diverse problems', points: pts }) },
    { tier: 'hard', make: () => ({ text: `What is the best way to demonstrate mastery of ${topic}?`, options: placeCorrect('Solve new problems and explain your reasoning', ['Memorise definitions without understanding', 'Copy examples from the textbook', 'Watch a video about the topic only']), answer: 'Solve new problems and explain your reasoning', points: pts }) },
    { tier: 'easy', make: () => ({ text: `Which of the following is a valid real-world example of ${topic}?`, options: placeCorrect(t1 ? `Using ${t1.en} to explain a phenomenon` : `Applying it to solve a practical problem`, ['An unrelated example', 'An example from a different topic', 'There are no real applications']), answer: t1 ? `Using ${t1.en} to explain a phenomenon` : `Applying it to solve a practical problem`, points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

function makeSAQ_en(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = saPts(diff);
  const math = takeFromBankOrStop('short_answer', topic, kb, diff, 'en', pts, subject, allowRepeat, figures);
  if (math) return math;
  const t0 = kb?.keyTerms?.filter(t => t.en?.trim())[0];
  const t1 = kb?.keyTerms?.filter(t => t.en?.trim())[1];
  const c0 = kb?.keyConceptsEn?.[0]?.trim() || topic;
  const c1 = kb?.keyConceptsEn?.[1]?.trim() || `application of ${topic}`;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `Explain in your own words what ${t0?.en ?? topic} means and give one real-world example.`, answer: defChars(t0?.definitionEn, 60) ? `Definition: ${defChars(t0?.definitionEn, 60)}... + real example.` : 'Accurate definition + concrete example.', points: pts }) },
    { tier: 'easy', make: () => ({ text: `Describe the systematic steps you would follow to solve a problem involving ${topic}. Use a numbered list.`, answer: 'Steps: 1. Identify given/asked 2. Choose method 3. Execute 4. Verify.', points: pts }) },
    { tier: 'medium', make: () => ({ text: `How is ${topic} connected to what we have studied previously? Give at least one documented connection.`, answer: 'Logical, documented connection to a prior unit or subject.', points: pts }) },
    { tier: 'medium', make: () => ({ text: `State two benefits of studying ${topic} and give a real-world example for each.`, answer: 'Benefit 1: … example. Benefit 2: … example.', points: pts }) },
    { tier: 'hard', make: () => ({ text: `Compare ${c0} and ${c1} in terms of definition and application.`, answer: `${c0} differs from ${c1} in: mechanism / application / outcome.`, points: pts }) },
    { tier: 'medium', make: () => ({ text: `Give a real-world example of ${topic} and explain how it relates to the scientific concept.`, answer: 'Clear example + explanation of the scientific principle it illustrates.', points: pts }) },
    { tier: 'hard', make: () => ({ text: t1 ? `Explain the relationship between ${t0?.en ?? c0} and ${t1.en}. Illustrate with an example.` : `Explain how understanding ${topic} helps solve everyday problems.`, answer: t1 ? `${t0?.en ?? c0} leads to / causes / relates to ${t1.en}.` : 'Concrete real-world application with explanation.', points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

function makeFBQ_en(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = fbPts(diff);
  const math = takeFromBankOrStop('fill_blank', topic, kb, diff, 'en', pts, subject, allowRepeat, figures);
  if (math) return math;
  const t0 = kb?.keyTerms?.filter(t => t.en?.trim())[0];
  const t1 = kb?.keyTerms?.filter(t => t.en?.trim())[1];
  const c0 = kb?.keyConceptsEn?.[0]?.trim() || topic;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `${t0?.en ?? topic} is __________ characterised by __________.`, answer: `${t0?.en ?? topic} / ${defWords(t0?.definitionEn, 4) ?? 'see textbook'}`, points: pts }) },
    { tier: 'medium', make: () => ({ text: `When applying ${topic}, __________ changes as a result of __________.`, answer: 'The dependent variable / the cause (see textbook)', points: pts }) },
    { tier: 'easy', make: () => ({ text: `The three main steps for applying ${topic} are: __________, __________, and __________.`, answer: '1. Identify given 2. Apply method 3. Verify', points: pts }) },
    { tier: 'medium', make: () => ({ text: `${c0} is related to __________ and leads to __________.`, answer: `${c0} / related phenomenon or outcome`, points: pts }) },
    { tier: 'hard', make: () => ({ text: t1 ? `The main difference between ${t0?.en ?? c0} and ${t1.en} is that __________ while __________.` : `The fundamental rule of ${topic} states that __________ results in __________.`, answer: t1 ? `${t0?.en ?? c0}: … / ${t1.en}: …` : 'The rule / the outcome (see textbook)', points: pts }) },
    { tier: 'hard', make: () => ({ text: `When __________ increases in the context of ${topic}, __________ changes proportionally.`, answer: 'The independent variable / the dependent variable', points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

function makeTFQ_en(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = tfPts(diff);
  const math = takeFromBankOrStop('true_false', topic, kb, diff, 'en', pts, subject, allowRepeat, figures);
  if (math) return math;
  const c0 = kb?.keyConceptsEn?.[0]?.trim() || topic;
  const c1 = kb?.keyConceptsEn?.[1]?.trim() || `application of ${topic}`;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({ text: `${c0} is one of the core foundations of ${topic}.`, options: ['True', 'False'], answer: 'True', points: pts }) },
    { tier: 'medium', make: () => ({ text: `${topic} can be mastered without understanding ${c1}.`, options: ['True', 'False'], answer: 'False', points: pts }) },
    { tier: 'easy', make: () => ({ text: `${topic} has broad applications in daily life beyond the classroom.`, options: ['True', 'False'], answer: 'True', points: pts }) },
    { tier: 'easy', make: () => ({ text: `Prior knowledge is unnecessary for understanding ${topic}.`, options: ['True', 'False'], answer: 'False', points: pts }) },
    { tier: 'medium', make: () => ({ text: `${topic} is completely independent and unrelated to other topics in this unit.`, options: ['True', 'False'], answer: 'False', points: pts }) },
    { tier: 'hard', make: () => ({ text: `Successfully applying ${topic} to unfamiliar problems demonstrates genuine mastery.`, options: ['True', 'False'], answer: 'True', points: pts }) },
    { tier: 'hard', make: () => ({ text: `All problems involving ${topic} can be solved using only one fixed method.`, options: ['True', 'False'], answer: 'False', points: pts }) },
  ];
  return pickTiered(templates, diff)();
}

/** Real-life word problem aligned with curriculum "solve real-life problems" outcomes. */
function makeWPQ_en(topic: string, kb: KBLesson | null, diff: string, subject?: string, allowRepeat: boolean = true, figures: boolean = false): WQ {
  const pts = saPts(diff);
  const math = takeFromBankOrStop('word_problem', topic, kb, diff, 'en', pts, subject, allowRepeat, figures);
  if (math) return math;
  const c0 = kb?.keyConceptsEn?.[0]?.trim() || topic;
  const templates: TieredTemplate[] = [
    { tier: 'easy', make: () => ({
      text: `Real-life problem: A shop needs to apply “${topic}” to price a promotion. List the given information, then solve step by step.`,
      answer: `Model the situation with ${topic}, solve step by step, and check reasonableness.`,
      points: pts,
    }) },
    { tier: 'medium', make: () => ({
      text: `Real-life problem: A family is planning a weekly budget using ${c0}. Write a everyday scenario that requires ${topic}, then solve it.`,
      answer: `Clear real-world setup + application of ${topic} + numerical answer with units if needed.`,
      points: pts,
    }) },
    { tier: 'hard', make: () => ({
      text: `Real-life problem: An engineer needs ${topic} to estimate materials for a small project. State the givens and solve.`,
      answer: `Identify givens and goal, choose a ${topic} method, solve and verify.`,
      points: pts,
    }) },
  ];
  return pickTiered(templates, diff)();
}

function makePriorReviewQ_en(concept: string): WQ {
  return {
    text: `Review: Briefly explain “${concept}” and give one example that shows your understanding.`,
    answer: `Short definition of “${concept}” + one correct example.`,
    points: 3,
  };
}

// ─── Section title builders ───────────────────────────────────────────────────

function sectionTitleAr(type: QType, pts: number): string {
  return {
    multiple_choice: `أولًا – اختيار متعدد [${pts} نقطة]`,
    short_answer: `ثانيًا – إجابة قصيرة [${pts} نقطة]`,
    fill_blank: `ثالثًا – إكمال الفراغات [${pts} نقطة]`,
    true_false: `رابعًا – صح أو خطأ [${pts} نقطة]`,
    word_problem: `خامسًا – مسألة حياتية [${pts} نقطة]`,
  }[type];
}
function sectionTitleEn(type: QType, pts: number): string {
  return {
    multiple_choice: `Section A – Multiple Choice [${pts} pts]`,
    short_answer: `Section B – Short Answer [${pts} pts]`,
    fill_blank: `Section C – Fill in the Blanks [${pts} pts]`,
    true_false: `Section D – True or False [${pts} pts]`,
    word_problem: `Section E – Real-life word problem [${pts} pts]`,
  }[type];
}

// ─── Quiz question factories ──────────────────────────────────────────────────
// Each takes the tier the teacher asked for. These used to pass the literal
// 'medium' at all six call sites, so the quiz difficulty picker changed
// nothing at all: on the math path `tryMathPractice` forwards the tier to
// `takeConcreteMath`, which filters the bank by `item.diff`, so an "easy" quiz
// and a "difficult" quiz drew from the identical medium slice.

// Every quiz factory below passes `allowRepeat: false`, for the reason the
// worksheet generator does: a quiz is one paper read top to bottom, so an item
// served twice is the same question printed twice, not a fresh draw. Once a
// lesson's concrete-bank family is spent, `takeFromBank` returns null and the
// factory falls through to its own topic-templated question instead. Left at
// the default `true`, 84% of chemistry quizzes and 10% of maths quizzes carried
// a repeated stem (measured across every maths/chemistry lesson, 3 runs each) —
// 100% for the small families (trig_apps, functions, vectors), worst case three
// distinct questions out of six. The same measurement gave worksheets 0 in 1,530.
function makeQuizMCQ_ar(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeMCQ_ar(topic, kb, diff, subject, false, figures);
  return { id, type: 'multiple_choice', text: q.text, options: q.options, correctAnswer: q.answer, points: pts, explanation: `${q.answer} — راجع ${kb?.titleAr ?? topic} في الكتاب المدرسي.`, ...bankMark(q) };
}
function makeQuizMCQ_en(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeMCQ_en(topic, kb, diff, subject, false, figures);
  return { id, type: 'multiple_choice', text: q.text, options: q.options, correctAnswer: q.answer, points: pts, explanation: `${q.answer} — See ${kb?.titleEn ?? topic} in the textbook.`, ...bankMark(q) };
}

function makeQuizTF_ar(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeTFQ_ar(topic, kb, diff, subject, false, figures);
  return { id, type: 'true_false', text: q.text, options: ['صح', 'خطأ'], correctAnswer: q.answer, points: pts, explanation: `الإجابة "${q.answer}" — ${q.text}`, ...bankMark(q) };
}
function makeQuizTF_en(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeTFQ_en(topic, kb, diff, subject, false, figures);
  return { id, type: 'true_false', text: q.text, options: ['True', 'False'], correctAnswer: q.answer, points: pts, explanation: `The answer is "${q.answer}" — ${q.text}`, ...bankMark(q) };
}

function makeQuizFB_ar(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeFBQ_ar(topic, kb, diff, subject, false, figures);
  return { id, type: 'fill_blank', text: q.text, correctAnswer: q.answer, points: pts, explanation: `الإجابة: ${q.answer}`, ...bankMark(q) };
}
function makeQuizFB_en(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeFBQ_en(topic, kb, diff, subject, false, figures);
  return { id, type: 'fill_blank', text: q.text, correctAnswer: q.answer, points: pts, explanation: `Answer: ${q.answer}`, ...bankMark(q) };
}

function makeQuizSA_ar(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeSAQ_ar(topic, kb, diff, subject, false, figures);
  return { id, type: 'short_answer', text: q.text, correctAnswer: q.answer, points: pts, explanation: `إجابة كاملة: ${q.answer}`, ...bankMark(q) };
}
function makeQuizSA_en(topic: string, kb: KBLesson | null, pts: number, id: string, subject?: string, diff: DiffTier = 'medium', figures: boolean = false): QuizQuestion {
  const q = makeSAQ_en(topic, kb, diff, subject, false, figures);
  return { id, type: 'short_answer', text: q.text, correctAnswer: q.answer, points: pts, explanation: `Full answer: ${q.answer}`, ...bankMark(q) };
}

// ─── No question bank ─────────────────────────────────────────────────────────

/**
 * The offline generator has real, lesson-specific questions for two subjects:
 * mathematics and chemistry. Everything else used to fall through to topic-
 * templated sentences — «أيّ مما يلي يُعرِّف X؟» with «الوصف الصحيح لـX» as the
 * key — that read like a worksheet and test nothing. Showing that to a teacher
 * as a finished paper is worse than saying there is no bank yet, so the
 * question-based generators refuse instead. `code` is what `aiErrorMessageKey`
 * maps to the on-screen sentence.
 */
export class NoQuestionBankError extends Error {
  readonly code = 'no_question_bank';
  constructor(topic: string) {
    super(`No offline question bank for "${topic}"`);
    this.name = 'NoQuestionBankError';
  }
}

/** Tests that exercise the template machinery directly turn this off; nothing else should. */
export const questionBankPolicy = { required: true };

/**
 * Whether the offline banks hold real items for this lesson. Chemistry always
 * does. A maths lesson does only when the bank has items ABOUT it: Grade 7–9
 * lessons and lessons the generators cannot ask (geometry, data, money…) do
 * not, and get no stand-in from the grade's default arithmetic.
 */
function lessonHasOfflineBank(topic: string, kb: KBLesson | null, subject?: string): boolean {
  return isChemContext(topic, kb, subject) || (isMathContext(topic, kb, subject) && hasMathBank(topic, kb));
}

function requireQuestionBank(topic: string, kb: KBLesson | null, subject?: string): void {
  if (!questionBankPolicy.required || lessonHasOfflineBank(topic, kb, subject)) return;
  throw new NoQuestionBankError(topic);
}

// ─── Wide scope ──────────────────────────────────────────────────────────────

/** A lesson of a wide scope as the offline makers need it: its own title and KB row. */
type OfflineSlotLesson = { id: string; topic: string; kb: KBLesson };
type OfflineWideScope = {
  drawer: ScopeDrawer<OfflineSlotLesson>;
  lessons: OfflineSlotLesson[];
  /** Lessons dropped because they have no offline bank — reported, not hidden. */
  skipped: CoverageLesson[];
};

/** `BankSpentError` is private to this file, so the drawer is told how to recognise it. */
const spentOpts = {
  isSpent: (e: unknown) => e instanceof BankSpentError,
  error: () => new BankSpentError(),
};

/**
 * The lessons a wide-scope request names, planned across `count` question slots.
 *
 * Null unless the request carries a wide scope and its lesson table: every
 * other request goes through the single-lesson path exactly as before.
 *
 * The plan is re-made HERE from `coverage.lessons`, never read from
 * `coverage.slots`: a lesson with no offline bank (a geometry lesson, say) must
 * not make a whole-book paper throw `NoQuestionBankError`, so such lessons are
 * dropped first and the rest are planned. For a scope whose lessons all have a
 * bank this is the same plan the live prompt was given.
 */
function offlineWideScope(req: AIRequest, lang: Lang, count: number): OfflineWideScope | null {
  const table = req.coverage?.lessons;
  if (!req.scope || !table?.length) return null;
  const usable: OfflineSlotLesson[] = [];
  const pool: { id: string; unitId: string }[] = [];
  const skipped: CoverageLesson[] = [];
  for (const entry of table) {
    const kb = getLessonById(entry.id);
    if (!kb) { skipped.push(entry); continue; }
    const topic = lang === 'ar' ? kb.titleAr : kb.titleEn;
    try {
      requireQuestionBank(topic, kb, req.subject);
    } catch (e) {
      if (!(e instanceof NoQuestionBankError)) throw e;
      skipped.push(entry);
      continue;
    }
    usable.push({ id: kb.id, topic, kb });
    pool.push({ id: kb.id, unitId: entry.unitId });
  }
  if (usable.length === 0) throw new NoQuestionBankError(req.topic);
  const offset = req.regenerate ? Math.floor(Math.random() * pool.length) : 0;
  const plan = planCoverage(pool, count, req.distribution ?? 'balanced', { offset });
  return { drawer: new ScopeDrawer(plan.map(i => usable[i]!), usable, spentOpts), lessons: usable, skipped };
}

// ─── Revision: a wide scope on a teaching tool ───────────────────────────────

/** Where each bank item of a revision came from. Filled only when a test passes one. */
export type RevisionProbe = { drawn: Array<{ lessonId: string; unitId: string; text: string }> };

/**
 * A wide-scope request as the offline activity and classroom makers read it.
 * Null for every other request, which then takes the single-lesson path
 * exactly as before.
 */
type RevisionSource = {
  /** The scope's phrase in the request's language — «موضوعات الفصل الأول». */
  phrase: string;
  phrases: { ar: string; en: string };
  scopeKey: string;
  /** The request's lessons grouped by unit, book order. */
  groups: RevisionLessonGroup[];
  /** Per unit, in `groups` order: its lessons that have an offline bank; [] for a unit with none. */
  banked: RevisionDrawLesson[][];
};

/** Only if a scope key cannot be read back. The screen built it from a selection, so this is never expected. */
const REVISION_FALLBACK_PHRASES = { ar: 'موضوعات المراجعة', en: 'the revision topics' };

/**
 * Null unless the request carries a wide scope. A wide request whose lesson
 * table is missing is still a revision, with nothing to draw on. It is never
 * turned back into its label grounded to one lesson (a unit title grounds to
 * another grade's lesson; piece 2 measured 18 of 35).
 */
function revisionSource(
  req: { scope?: AIRequest['scope']; coverage?: AIRequest['coverage']; subject?: string },
  lang: Lang,
): RevisionSource | null {
  if (!isRevisionRequest(req) || !req.scope) return null;
  const groups = revisionLessonsByUnit((req.coverage?.lessons ?? []).map(l => l.id));
  const sel = scopeFromKey(req.scope.scopeKey);
  const phrases = sel ? { ar: revisionPhrase(sel, 'ar'), en: revisionPhrase(sel, 'en') } : REVISION_FALLBACK_PHRASES;
  const banked = groups.map(g => g.lessons
    .map(kb => ({ id: kb.id, unitId: g.unitId, topic: lang === 'ar' ? kb.titleAr : kb.titleEn, kb }))
    .filter(l => lessonHasOfflineBank(l.topic, l.kb, req.subject)));
  return { phrase: phrases[lang], phrases, scopeKey: req.scope.scopeKey, groups, banked };
}

/**
 * `want` bank items for a revision: one unit after another from `startUnit`,
 * each unit's banked lessons in turn, at the batch functions' tiers (the first
 * easy, the last hard) unless `tier` says otherwise. Each item comes from its
 * own lesson's bank — maths or chemistry, by that lesson's own subject. A scope
 * with no bank gets [], never `NoQuestionBankError`.
 */
function revisionPractice(
  rev: RevisionSource,
  want: number,
  startUnit: number,
  lang: Lang,
  subject: string | undefined,
  opts: { type?: 'short_answer' | 'multiple_choice'; tier?: (i: number) => DiffTier; points?: number; probe?: RevisionProbe } = {},
): PracticeWQ[] {
  const type = opts.type ?? 'short_answer';
  const tierAt = opts.tier ?? ((i: number): DiffTier => (i === 0 ? 'easy' : i === want - 1 ? 'hard' : 'medium'));
  const points = opts.points ?? 4;
  return drawAcrossUnits(rev.banked, want, startUnit, (l, i) => {
    const item = isMathContext(l.topic, l.kb, subject)
      ? takeConcreteMath(type, l.topic, l.kb, tierAt(i), lang, points)
      : takeConcreteChem(type, l.topic, l.kb, tierAt(i), lang, points);
    if (item) opts.probe?.drawn.push({ lessonId: l.id, unitId: l.unitId, text: item.text });
    return item;
  });
}

/**
 * Which version of an activity a request gets.
 *
 * A first generation is version 0 — the activity as it always was. Each
 * Regenerate for the same lesson and format moves one on, so the teacher is
 * never handed back what is already on screen; a plain request starts over.
 * Kept in memory, per session: the offline path has no server to remember it,
 * and a reload merely restarts the count (the next Regenerate is version 1).
 */
const activityVariants = new Map<string, number>();
const MAX_TRACKED_ACTIVITIES = 200;

/**
 * The regenerate counter's key. A wide scope adds its scope key, because two
 * grades' «الكتاب كاملًا» share a label (and have no lesson id) and must not
 * share a counter. A lesson's key is exactly what it always was.
 */
export function activityVariantKey(req: AIRequest): string {
  const kind = req.activityVariant === 'warmup' ? 'warmup' : (req.activityType ?? 'group');
  const parts = [req.language, kind, req.lessonId ?? '', req.topic];
  if (req.scope?.scopeKey) parts.push(req.scope.scopeKey);
  return parts.join('|');
}

export function nextActivityVariant(req: AIRequest): number {
  const key = activityVariantKey(req);
  const next = req.regenerate === true ? (activityVariants.get(key) ?? 0) + 1 : 0;
  activityVariants.delete(key); // re-insert last, so the oldest entry is the stalest
  activityVariants.set(key, next);
  if (activityVariants.size > MAX_TRACKED_ACTIVITIES) {
    activityVariants.delete(activityVariants.keys().next().value as string);
  }
  return next;
}

/**
 * The offline activity for a request, at version `variant` (0 = the first).
 * `MockAIService.generateActivity` adds the simulated latency and picks the
 * version; this is the part with no delay, so it can be exercised directly.
 */
export function buildOfflineActivity(req: AIRequest, variant = 0, probe?: RevisionProbe): ActivityOutput {
  // The lesson flow generates a warm-up and then the main activity. Both
  // used to reset the session, so both drew the SAME three problems and the
  // teacher posed each of them twice in one lesson. `continueMathPractice`
  // lets the second call carry on from where the first stopped.
  if (!req.continueMathPractice) beginMathPracticeSession();

  const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
  // A unit, a semester or the whole book is a revision session (piece-3 spec
  // §2). Its concepts, rules, outcomes and items come from every unit in
  // scope, and its topic is the scope's phrase. Its label («الفصل الأول كاملًا»)
  // is never grounded: that would land on one lesson, often another grade's.
  const rev = revisionSource(req, lang);
  const units = Math.max(1, rev?.groups.length ?? 1);
  const kb = rev
    ? revisionActivityLesson(rev.groups, rev.scopeKey, { title: rev.phrases, lang, termsStartUnit: (variant + 1) % units })
    : groundedKb(req.topic, lang, req.lessonId);
  const topic = rev ? rev.phrase : req.topic;
  const isWarmup = req.activityVariant === 'warmup';
  const actType = isWarmup ? 'warmup' : (req.activityType ?? 'group');
  const duration = req.duration ?? (isWarmup ? 8 : 30);
  const math = isMathContext(topic, kb, req.subject);
  // A warm-up poses one item; the main activity needs three (worked
  // example, faded item, unaided item / game rounds), the jigsaw four, one
  // per member of a home group, and peer teaching eight, so that two same-kind
  // pairs (a card to teach and its fresh check) can be found among them.
  const wantItems = isWarmup ? 1 : actType === 'peer-teaching' ? 8 : actType === 'group' ? 4 : 3;
  // A revision's items, and its terms, start one unit after the one its lead
  // concept and outcome come from (the blueprint rotates those by `variant`).
  // That way even the one-item warm-up touches two units, and each Regenerate
  // moves everything on by one unit.
  const practice = rev
    ? revisionPractice(rev, wantItems, variant + 1, lang, req.subject, { probe })
    : math
      ? takeConcreteMathBatch(wantItems, topic, kb, lang, 'medium')
      : isChemContext(topic, kb, req.subject)
        ? takeConcreteChemBatch(wantItems, topic, kb, lang, 'medium')
        : [];

  const subjectForKind = (kb ? getBookForLesson(kb)?.subjectId : undefined) ?? req.subject;
  // Grades 1 to 3 are six- to eight-year-olds: each format has its own early-grade
  // version (`activityFirstGrade.ts`), a unit or semester review included (its
  // composite lesson sits in a real unit, so the book still decides).
  const early = earlyGradeOf(kb, req.grade);
  const blueprint = early
    ? buildFirstGradeActivity(isActivityBlueprintId(actType) ? actType : 'group', {
      topic, lang, kb, practice, duration, variant, revision: !!rev, grade: early,
      kind: lessonKindFor((kb ? getBookForLesson(kb)?.subjectId : subjectIdFromName(req.subject)) ?? undefined),
    })
    : buildActivityBlueprint(actType, {
      topic, lang, math, practice, kb, duration, variant,
      // The lesson's own subject id, else the caller's name — see `handsOnKind`.
      // A revision's composite lesson sits in a real unit, so this is the scope's.
      subject: subjectForKind,
      objective: req.objectives,
    });

  const activity = plainActivity({
    title: `${topic} – ${blueprint.titleSuffix}`,
    // Report the type the caller asked for, verbatim. `activityTypeLabel`
    // already falls back to the raw value for anything the form never
    // offered, so an unrecognised type stays honest instead of being
    // relabelled as the `group` fallback the blueprint used.
    activityType: actType,
    // Taken from the steps, not from `duration`: the two disagreed before
    // (a "10 minute" warm-up whose steps summed to 20), and a request for
    // fewer minutes than the format has steps cannot be honoured exactly.
    totalDuration: blueprint.steps.reduce((sum, s) => sum + s.durationMin, 0),
    objective: req.objectives?.trim() || blueprint.objective,
    groupSize: blueprint.groupSize,
    materials: blueprint.materials,
    steps: blueprint.steps,
    teacherTips: blueprint.teacherTips,
    differentiation: blueprint.differentiation,
    assessment: blueprint.assessment,
  });
  // The blueprints were written for one lesson; the few sentences that say so
  // («من درس …», «من الحصة السابقة») are reworded for a revision. A lesson's
  // activity is returned exactly as before.
  return rev ? reviseWording(activity, activityRevisionRewords(rev.phrase, lang)) : activity;
}

/**
 * What this service last handed out for a request, so a Regenerate can be
 * told apart from "the same thing again". Keyed by the request's identity —
 * everything except the regeneration fields.
 */
const lastServed = new Map<string, string>();
/** The question stems of what was last served, for papers compared by stem. */
const lastStems = new Map<string, Set<string>>();
const MAX_TRACKED_REQUESTS = 200;
/** A draw that cannot vary (a tiny bank, fixed templates) gives up after this. */
const MAX_FRESH_ATTEMPTS = 20;
/** Draws tried to find a paper that repeats fewer questions. Offline and instant. */
const MAX_FRESH_STEM_ATTEMPTS = 80;

/** A short fingerprint (length + FNV-1a), so the table holds hashes, not whole outputs. */
function fingerprint(out: unknown): string {
  const text = JSON.stringify(out);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${text.length}:${h.toString(16)}`;
}

export function requestIdentity(kind: string, req: object): string {
  const { regenerate: _r, avoid: _a, excludeVariantIds: _e, coverage, ...rest } = req as Record<string, unknown>;
  // A wide paper's `coverage.slots` is re-planned with a random offset on every
  // Regenerate, so keeping it in the identity made each Regenerate a "new"
  // request: nothing was remembered to compare against, and the offline
  // generator could hand back the paper already on screen. The lesson table
  // (what the paper is OF) stays; the plan for one draw does not.
  const stable = coverage && typeof coverage === 'object' ? { ...rest, coverage: { ...coverage, slots: undefined } } : rest;
  return `${kind}|${JSON.stringify(stable)}`;
}

/**
 * Run `produce`, and on a Regenerate keep drawing until the result differs from
 * what this request was last served.
 *
 * The offline generators vary by drawing at random — items from a bank, or one
 * of a few phrasings — and nothing stopped a draw from landing on exactly what
 * the teacher was already looking at: over twelve regenerations the lesson plan
 * repeated its predecessor up to 4 times in 11 and worksheet and homework up
 * to 5 in 11 (a small bank, like one law-of-sines lesson, makes the odds high),
 * so «إعادة التوليد» often did nothing visible.
 *
 * Bounded: a generator with nothing to vary (fixed templates, a bank with one
 * possible draw) returns after `MAX_FRESH_ATTEMPTS` rather than looping. A
 * plain request is never compared — it is free to repeat.
 */
async function freshOnRegenerate<T>(
  kind: string,
  req: object,
  produce: () => Promise<T>,
  /**
   * For a paper made of questions: how to read its stems. "Different" is then
   * judged by the questions, not by the whole object — the same questions in
   * another order, or with the options shuffled, are not a new paper.
   */
  stemsOf?: (out: T) => string[],
  /**
   * How many draws to try for a paper that shares fewer stems. The loop stops at
   * the first draw that shares none, so a larger budget costs nothing where that
   * is reachable (a lesson plan: ~1 draw in 16 changes all eight
   * sections, and 80 attempts missed it about once in a hundred regenerations).
   */
  maxStemDraws: number = MAX_FRESH_STEM_ATTEMPTS,
): Promise<T> {
  const key = requestIdentity(kind, req);
  const previous = lastServed.get(key);
  const previousStems = lastStems.get(key);
  let out = await produce();
  let signature = fingerprint(out);
  let repeated = 0;
  if ((req as { regenerate?: boolean }).regenerate === true && previous !== undefined) {
    if (stemsOf && previousStems) {
      // Keep the draw that shares the fewest stems with what is on screen, and
      // stop at the first that shares none. A draw identical to the last one is
      // never kept while another exists.
      const overlap = (o: T) => stemsOf(o).filter(s => previousStems.has(s)).length;
      let best = out;
      let bestOverlap = overlap(out);
      let bestSignature = signature;
      for (let attempt = 1; attempt < maxStemDraws && bestOverlap > 0; attempt++) {
        const candidate = await produce();
        const candidateSignature = fingerprint(candidate);
        const o = overlap(candidate);
        if (o < bestOverlap || (o === bestOverlap && bestSignature === previous && candidateSignature !== previous)) {
          best = candidate;
          bestOverlap = o;
          bestSignature = candidateSignature;
        }
      }
      out = best;
      signature = bestSignature;
      repeated = bestOverlap;
    }
    for (let attempt = 1; attempt < MAX_FRESH_ATTEMPTS && signature === previous; attempt++) {
      out = await produce();
      signature = fingerprint(out);
    }
  }
  lastServed.delete(key); // re-insert last, so the oldest entry is the stalest
  lastServed.set(key, signature);
  lastStems.delete(key);
  if (stemsOf) lastStems.set(key, new Set(stemsOf(out)));
  if (lastServed.size > MAX_TRACKED_REQUESTS) {
    const oldest = lastServed.keys().next().value as string;
    lastServed.delete(oldest);
    lastStems.delete(oldest);
  }
  const of = stemsOf ? stemsOf(out).length : 0;
  // Only a paper compared by stem (an object) ever reaches here with repeats.
  return repeated > 0 ? ({ ...out, repeated: { count: repeated, of } } as T) : out;
}

/**
 * One question of a given type, for a printed worksheet or homework.
 *
 * `allowRepeat: false` — a printed page is not a fresh draw each time like a
 * quiz retake. Once a lesson's concrete bank runs out of unused items, the
 * factories fall through to their own topic-templated question (or, under
 * `bankOnly`, stop) instead of repeating a bank item verbatim. Shared by the
 * worksheet and the homework so the two cannot disagree on what a type means.
 *
 * `figures`: the worksheet passes `req.figures`. Homework shares this factory and never asks.
 */
function makeWorksheetQ(type: QType, lang: Lang, topic: string, kb: KBLesson | null, diff: DiffTier, subject?: string, figures: boolean = false): WQ {
  if (lang === 'ar') {
    if (type === 'multiple_choice') return makeMCQ_ar(topic, kb, diff, subject, false, figures);
    if (type === 'short_answer') return makeSAQ_ar(topic, kb, diff, subject, false, figures);
    if (type === 'fill_blank') return makeFBQ_ar(topic, kb, diff, subject, false, figures);
    if (type === 'word_problem') return makeWPQ_ar(topic, kb, diff, subject, false, figures);
    return makeTFQ_ar(topic, kb, diff, subject, false, figures);
  }
  if (type === 'multiple_choice') return makeMCQ_en(topic, kb, diff, subject, false, figures);
  if (type === 'short_answer') return makeSAQ_en(topic, kb, diff, subject, false, figures);
  if (type === 'fill_blank') return makeFBQ_en(topic, kb, diff, subject, false, figures);
  if (type === 'word_problem') return makeWPQ_en(topic, kb, diff, subject, false, figures);
  return makeTFQ_en(topic, kb, diff, subject, false, figures);
}

/**
 * What a teacher reads as «the questions» of a worksheet or homework: the worked
 * example and every question, so regenerate is judged by those and not by the
 * order they come in or how their options are shuffled.
 */
/**
 * An offline worksheet's instructions. They name the worked example and the
 * half-solved question only when the paper prints them: a lesson with one
 * solved item gets the example and no «مثال نكمله», and the old line told its
 * students to finish question 1 all the same (found in review, 2026-11-13).
 */
export function worksheetInstructions(lang: Lang, topic: string, hasExample: boolean, hasCompletion: boolean): string {
  if (lang === 'ar') {
    const study = hasExample
      ? (hasCompletion
        ? '• ادرس المثال المحلول أولًا، ثم أكمل الحل في السؤال الأول، ثم تابع بقية الأسئلة.\n'
        : '• ادرس المثال المحلول أولًا، ثم تابع الأسئلة.\n')
      : '';
    return `مقدمة قصيرة: هذه ورقة تدريب صفية حول «${topic}». اعمل بهدوء، وابدأ بالأسهل ثم انتقل للأصعب.\n\n${study}• أجب في المساحات المخصصة.\n• بيّن خطوات الحل عند الحاجة.`;
  }
  const study = hasExample
    ? (hasCompletion
      ? '• Study the worked example first, then finish the solution in question 1, then carry on.\n'
      : '• Study the worked example first, then carry on with the questions.\n')
    : '';
  return `Short intro: This is an in-class practice sheet on “${topic}”. Work quietly and move from easier to harder items.\n\n${study}• Write in the answer spaces provided.\n• Show working where needed.`;
}

function worksheetStems(w: WorksheetOutput): string[] {
  return [
    ...(w.workedExample ? [questionStemKey(w.workedExample.problem)] : []),
    ...w.sections.flatMap(sec => sec.questions.map(questionKey)),
  ];
}

/**
 * The plan's narrative sections, which regenerate is judged on. Objectives and
 * materials are left out on purpose: they come from the lesson in the book, so
 * repeating them is correct, not a failure to vary.
 */
function lessonPlanSections(p: LessonPlanOutput): string[] {
  return [
    p.introduction, p.mainActivity, p.guidedPractice, p.independentPractice,
    p.closure, p.assessment, p.differentiation, p.homework,
  ].filter(Boolean);
}

// ─── Main service class ───────────────────────────────────────────────────────

export class MockAIService extends AIService {
  private async delay() {
    const ms = mockLatencyMs();
    if (ms > 0) await new Promise(r => setTimeout(r, ms));
  }

  async generateLessonPlan(req: AIRequest): Promise<LessonPlanOutput> {
    await this.delay();
    // A revision plan is deterministic: redrawing 300 times cannot change it, so one
    // draw is enough and `repeated` still reports it honestly.
    return freshOnRegenerate('lessonPlan', req, async () => plainLessonPlan(await this.lessonPlanOnce(req)), lessonPlanSections, isRevisionRequest(req) ? 1 : 300);
  }

  private async lessonPlanOnce(req: AIRequest): Promise<LessonPlanOutput> {
    // A unit, a semester or the whole book: one revision session over the units
    // in scope, built from the request's lesson ids. It must come before
    // `groundedKb`, which would ground the scope's LABEL («الفصل الأول كاملًا», a
    // unit title) to one lesson — another grade's, for a unit title. No prior
    // review on this path: it belongs to a single lesson's unit.
    if (isRevisionRequest(req)) return revisionPlanFromRequest(req);
    const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
    const docs = docsFromReq(req);
    const rawTopic = req.topic;
    const topic = (docs.present && docs.title ? docs.title : rawTopic.trim()) || rawTopic;
    const kb = docs.present ? null : groundedKb(topic, lang, req.lessonId);
    const dur = req.duration ?? 45;
    const style = req.teachingStyle ?? 'direct';
    const fileLabel = docs.fileNames[0]
      ? (lang === 'ar' ? `الملف «${docs.fileNames[0]}»` : `file “${docs.fileNames[0]}”`)
      : (lang === 'ar' ? 'المواد المرفوعة' : 'the uploaded materials');
    const conceptLine = docs.concepts.slice(0, 3).join(lang === 'ar' ? ' · ' : ' · ');
    const exampleLine = docs.examples[0] || docs.plainSnippets[0] || '';
    const docObjectives = lpObjectivesFromDocs(topic, docs, lang);

    const priorConcepts = req.includePriorReview && req.priorKnowledge?.length ? req.priorKnowledge : [];
    const priorReview = lpPriorReview(priorConcepts, req.priorTopicsNotes ?? '', lang, topic, req.priorReadiness);

    // The teaching style shapes the whole lesson, not just `mainActivity`, and
    // it does so on BOTH paths. The document-grounded branch below used to
    // hardcode direct instruction, so attaching a file silently made the style
    // picker inert — «تعلّم تعاوني» and «شرح مباشر» returned the same plan.
    const docCtx: LessonDocContext | null = docs.present
      ? { label: fileLabel, concepts: docs.concepts, example: exampleLine || null }
      : null;
    // What the lesson is MADE of — a recitation, an observation, a source, a
    // drill — as opposed to how it is taught. The lesson's own book decides;
    // the caller's subject name is only the fallback for a typed topic.
    const subjectId = (kb ? getBookForLesson(kb)?.subjectId : subjectIdFromName(req.subject)) ?? undefined;
    const kind = lessonKindFor(subjectId);
    // A first generation is variant 0 — the plan as it has always been. A
    // regenerate may draw either wording of the five style-owned sections;
    // `freshOnRegenerate` then keeps the draw that differs most from the plan on
    // screen, so pressing the button again alternates.
    const variant = req.regenerate === true && Math.random() < 0.5 ? 1 : 0;
    const styleBlueprint = buildLessonStyleBlueprint(style, {
      topic, kb, lang, subject: req.subject, duration: dur, doc: docCtx, kind, subjectId, variant,
    });

    // Document-grounded lesson plan (Demo Mode) — prefer uploaded materials over KB soft pin
    // A Grade 1 plan built from the teacher's own file: the Grade 1 plan, carrying
    // the file — named in the materials and the opening, its example in the
    // modelling step, its objectives when it states them.
    const earlyDoc = docs.present ? earlyGradeOf(null, req.grade) : null;
    if (earlyDoc) {
      // Grade 1–3 plans carry their own per-style prose and know no blend: a blend is read as its first style.
      const g1 = firstGradePlan({ topic, kb: null, lang, kind, style: firstStyleOf(style), duration: dur, variant, customObjectives: req.objectives, grade: earlyDoc });
      const ar = lang === 'ar';
      return {
        title: ar ? `${topic} – خطة درس` : `${topic} – Lesson Plan`,
        grade: req.grade, subject: req.subject, duration: dur,
        // the file's concepts, at a six-year-old's level (its generic objectives ask for «تمارين بمستويات متدرجة»)
        objectives: req.objectives?.trim() || !docs.concepts.length ? g1.objectives
          : docs.concepts.slice(0, 3).map(c => (ar ? `أن يتعرّف الطفل «${c}» ويسمّيه` : `The child will recognise and name “${c}”`)),
        materials: [ar ? fileLabel.replace(/^الملف /, 'الملف المرفوع: ') : `Uploaded: ${docs.fileNames[0] ?? 'teacher materials'}`, ...g1.materials.slice(0, 3)],
        ...(priorReview ? { priorReview } : {}),
        introduction: (ar ? `اعتمادًا على ${fileLabel}: ` : `Using ${fileLabel}: `) + g1.introduction,
        mainActivity: g1.mainActivity
          + (exampleLine ? (ar ? `\n\nمثال من الملف أعرضه بالأشياء أو بالصور:\n• ${exampleLine}` : `\n\nAn example from the file, shown with objects or pictures:\n• ${exampleLine}`) : ''),
        guidedPractice: g1.guidedPractice,
        independentPractice: g1.independentPractice,
        closure: g1.closure,
        assessment: g1.assessment,
        differentiation: g1.differentiation,
        homework: g1.homework,
      };
    }

    if (docs.present) {
      if (lang === 'ar') {
        return {
          title: `${topic} – خطة درس`,
          grade: req.grade, subject: req.subject, duration: dur,
          objectives: docObjectives ?? lpObjectivesAr(topic, null, req.objectives, kind),
          materials: [
            fileLabel.replace(/^الملف /, 'الملف المرفوع: ').replace(/^الملف$/, 'المواد المرفوعة'),
            ...styleBlueprint.materials.slice(0, 3),
          ],
          ...(priorReview ? { priorReview } : {}),
          introduction:
            `اعتمادًا على ${fileLabel}: سأبدأ بعرض فكرة من الملف وأسأل: «ماذا نعرف عن ${topic}؟»`
            + (conceptLine ? ` وسأسجّل المفاهيم الظاهرة: ${conceptLine}.` : '')
            + (docs.summary ? ` ملخص الملف: ${docs.summary}` : ''),
          mainActivity: styleBlueprint.mainActivity
            + (exampleLine ? `\n\nمثال جاهز من الملف:\n• ${exampleLine}` : ''),
          guidedPractice: styleBlueprint.guidedPractice,
          independentPractice: styleBlueprint.independentPractice,
          closure: lpClosureAr(topic, dur),
          assessment: `مرتبط ${arPrefixed('ب', fileLabel)}`
            + (conceptLine ? ` (${docs.concepts.slice(0, 2).join(' / ')})` : '')
            + `.\n${styleBlueprint.assessment}`,
          differentiation: styleBlueprint.differentiation,
          homework: `واجب قصير من نفس محور ${fileLabel}: تمرينان + جملة تلخيص عن «${topic}».`,
        };
      }
      return {
        title: `${topic} – Lesson Plan`,
        grade: req.grade, subject: req.subject, duration: dur,
        objectives: docObjectives ?? lpObjectivesEn(topic, null, req.objectives, kind),
        materials: [
          `Uploaded: ${docs.fileNames[0] ?? 'teacher materials'}`,
          ...styleBlueprint.materials.slice(0, 3),
        ],
        ...(priorReview ? { priorReview } : {}),
        introduction:
          `Using ${fileLabel}: open with one idea from the file and ask “What do we already know about ${topic}?”`
          + (conceptLine ? ` Capture visible concepts: ${conceptLine}.` : '')
          + (docs.summary ? ` File summary: ${docs.summary}` : ''),
        mainActivity: styleBlueprint.mainActivity
          + (exampleLine ? `\n\nFile-ready example:\n• ${exampleLine}` : ''),
        guidedPractice: styleBlueprint.guidedPractice,
        independentPractice: styleBlueprint.independentPractice,
        closure: lpClosureEn(topic, dur),
        assessment: `Tied to ${fileLabel}`
          + (conceptLine ? ` (${docs.concepts.slice(0, 2).join(' / ')})` : '')
          + `.\n${styleBlueprint.assessment}`,
        differentiation: styleBlueprint.differentiation,
        homework: `Short homework from the same ${fileLabel} thread: two practice items + one summary sentence on “${topic}”.`,
      };
    }

    // Grade 1 is six-year-olds learning to read: a plan of its own, every field
    // of it, instead of the paragraph-and-exit-ticket plan below (see
    // `lessonPlanFirstGrade.ts`).
    // Grades 2 and 3 use the same plans, each with its own content and writing (`EarlyGrade`).
    // Values: Arabic plans only (the list is Arabic), from the grounded lesson's id.
    const values = lang === 'ar' ? lessonValuesFor(kb, req) : [];
    const earlyPlan = earlyGradeOf(kb, req.grade);
    if (earlyPlan) {
      const g1 = firstGradePlan({ topic, kb, lang, kind, style: firstStyleOf(style), duration: dur, variant, customObjectives: req.objectives, grade: earlyPlan });
      return {
        title: lang === 'ar' ? `${topic} – خطة درس` : `${topic} – Lesson Plan`,
        grade: req.grade, subject: req.subject, duration: dur,
        objectives: g1.objectives,
        materials: g1.materials,
        ...(priorReview ? { priorReview } : {}),
        introduction: g1.introduction,
        mainActivity: g1.mainActivity,
        guidedPractice: g1.guidedPractice,
        independentPractice: g1.independentPractice,
        closure: g1.closure,
        assessment: g1.assessment,
        differentiation: g1.differentiation,
        homework: g1.homework,
        ...(values.length ? { values } : {}),
      };
    }

    if (lang === 'ar') {
      return {
        title: `${topic} – خطة درس`,
        grade: req.grade, subject: req.subject, duration: dur,
        objectives: lpObjectivesAr(topic, kb, req.objectives, kind),
        materials: styleBlueprint.materials,
        ...(priorReview ? { priorReview } : {}),
        introduction: lpIntroAr(topic, kb, kind),
        mainActivity: styleBlueprint.mainActivity,
        guidedPractice: styleBlueprint.guidedPractice,
        independentPractice: styleBlueprint.independentPractice,
        closure: lpClosureAr(topic, dur),
        assessment: styleBlueprint.assessment,
        differentiation: styleBlueprint.differentiation,
        homework: lpHomework(topic, 'ar', kind),
        ...(values.length ? { values } : {}),
      };
    }
    return {
      title: `${topic} – Lesson Plan`,
      grade: req.grade, subject: req.subject, duration: dur,
      objectives: lpObjectivesEn(topic, kb, req.objectives, kind),
      materials: styleBlueprint.materials,
      ...(priorReview ? { priorReview } : {}),
      introduction: lpIntroEn(topic, kb, kind),
      mainActivity: styleBlueprint.mainActivity,
      guidedPractice: styleBlueprint.guidedPractice,
      independentPractice: styleBlueprint.independentPractice,
      closure: lpClosureEn(topic, dur),
      assessment: styleBlueprint.assessment,
      differentiation: styleBlueprint.differentiation,
      homework: lpHomework(topic, 'en', kind),
    };
  }

  async generateWorksheet(req: AIRequest): Promise<WorksheetOutput> {
    await this.delay();
    return freshOnRegenerate('worksheet', req, () => this.worksheetOnce(req), worksheetStems);
  }

  private async worksheetOnce(req: AIRequest): Promise<WorksheetOutput> {
    beginMathPracticeSession();
    const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
    const docs = docsFromReq(req);
    const topic = (docs.present && docs.title) ? docs.title : req.topic;
    // A wide scope draws each question from the lesson its slot names (never
    // together with an uploaded document, which has its own grounding).
    const wide = docs.present ? null : offlineWideScope(req, lang, worksheetTotal(req));
    // Prefer uploaded materials over a weakly matching KB lesson
    const kb = docs.present || wide ? null : groundedKb(topic, lang, req.lessonId);
    // A paper built from the teacher's own file is grounded in that file.
    if (!docs.present && !wide) requireQuestionBank(topic, kb, req.subject);
    const selectedTypes: string[] = req.questionTypes?.length
      ? req.questionTypes
      : ['multiple_choice', 'short_answer'];
    // The four structured formats (صِل، رتّب، أين الخطأ؟، ارسم) are built by
    // `worksheetFormats.ts`, one question each, INSIDE the teacher's total.
    // They never enter the rotation below, and the live prompt is never asked
    // for them (`requestWithoutFormats`, `prompts.ts`).
    const { formats: ticked, rest } = splitFormatTypes(selectedTypes);
    const restTypes = rest as QType[];
    const wantsWordProblem = restTypes.includes('word_problem');
    const mainTypes = restTypes.filter(t => t !== 'word_problem');
    if (mainTypes.length === 0) mainTypes.push('short_answer');

    // In-class practice: progressive difficulty (easy → medium → hard)
    //
    // The count is the picker's own range (5–30, `NUM_Q_OPTIONS` in
    // `app/ai-tools/worksheet.tsx`), not a private one. This used to be 6–12, so
    // asking for 5 gave 6 and asking for 15 or 20 gave 12 while the live prompt
    // honoured the number — the same teacher got a different paper by whether
    // live AI was on. 5 is also the smallest the bucket split below can fill
    // exactly (one easy, one hard, the rest middle, plus the word problem).
    // A lesson whose bank holds fewer items than this still returns fewer: that
    // limit is `BankSpentError`, not this line.
    const totalQ = worksheetTotal(req);
    const priorConcepts = req.includePriorReview && req.priorKnowledge?.length
      ? req.priorKnowledge
      : [];
    const priorCount = priorConcepts.length > 0
      ? Math.min(3, Math.max(2, Math.min(priorConcepts.length, 3)))
      : 0;
    // `req.difficulty` SHIFTS the band; it does not flatten it.
    //
    // The easy → medium → hard progression is deliberate (worked example →
    // fading → independent), so honouring "hard" by making all three sections
    // hard would throw away the scaffolding. It shifts instead — and before
    // this, `req.difficulty` was not read at all, so the picker on
    // `app/ai-tools/worksheet.tsx` moved nothing.
    const BANDS: Record<'easy' | 'medium' | 'hard', [DiffTier, DiffTier, DiffTier]> = {
      easy: ['easy', 'easy', 'medium'],
      medium: ['easy', 'medium', 'hard'],
      hard: ['medium', 'hard', 'hard'],
    };
    const requested = req.difficulty === 'easy' || req.difficulty === 'hard' ? req.difficulty : 'medium';
    const band = BANDS[requested];

    // The worked example, and the half-solved item that follows it — taken
    // FIRST, so a small bank still opens with a worked example, as the live
    // paper (which keeps the model's) does.
    //
    // Taken before any practice question so the pass's session set spends them:
    // what the class studies cannot come back as a question two sections later.
    // Only where a person wrote and checked the working (`steps.ts`) — a lesson
    // without any, or a teacher's own document, gets the paper it always did.
    // They count INSIDE `totalQ`, the number the teacher picked, so the page
    // does not outgrow the period. Homework is a separate generator.
    //
    // They steer clear of the items a ticked scarce format needs — «أين الخطأ؟»
    // has a couple of misstep items a family, «رتّب» only the `ORDER_SAFE`
    // ones — and fall back to them only when nothing else is left.
    // A teacher's document or a wide scope has no single lesson to build a format
    // from: every ticked one is reported, as the live path does (`appendFormats`).
    const { taken: formats, trimmed } = formatsHaveNoLesson(req)
      ? { taken: [] as FormatKind[], trimmed: ticked }
      : fitFormats(ticked, rest, totalQ);
    const spotIds = new Set(formats.includes('spot_error') ? MISSTEPS.map(m => m.itemId) : []);
    const formatIds = new Set([...spotIds, ...(formats.includes('order') ? ORDER_SAFE : [])]);
    const avoidInTurn = [formatIds, spotIds].filter(ids => ids.size > 0);

    // Which question slot the next question fills. The worked example and the
    // half-solved item are slots 0 and 1; the practice follows.
    let slot = 0;
    // The lesson each solved item came from (wide scope only), so the
    // half-solved question can say which lesson it covers.
    const solvedLesson = new Map<SolvedItem, string>();
    const takeSolvedIn = (tier: DiffTier, at: OfflineSlotLesson | null, session?: Set<string>): SolvedItem | null => {
      if (docs.present) return null;
      const tp = at ? at.topic : topic;
      const kbRow = at ? at.kb : kb;
      if (isChemContext(tp, kbRow, req.subject)) return takeSolvedChem(tp, kbRow, tier, lang, session);
      if (isMathContext(tp, kbRow, req.subject)) return takeSolvedMath(tp, kbRow, tier, lang, session);
      return null;
    };
    // A wide scope tries the slot's own lesson first, then walks on through the
    // scope's other lessons as `ScopeDrawer.draw` does: a lesson can have a
    // question bank but no worked steps (Grade 10 S2's polynomial and rational
    // functions, given computed generators on 2026-11-13), and when such a
    // lesson held slot 0 the whole paper lost its worked example and
    // half-solved item. Whichever lesson supplies the item is the one named.
    const solvedCandidates = (): (OfflineSlotLesson | null)[] => {
      if (!wide) return [null];
      const all = wide.lessons;
      const start = Math.max(0, all.findIndex(l => l.id === wide.drawer.lessonAt(slot).id));
      return all.map((_, k) => all[(start + k) % all.length]!);
    };
    const takeSolved = (tier: DiffTier): SolvedItem | null => {
      for (const at of solvedCandidates()) {
        // Each lesson is read once: the masked passes below try the SAME lesson.
        let item: SolvedItem | null = null;
        for (const avoid of avoidInTurn) {
          item = takeSolvedIn(tier, at, new Set([...currentSession(), ...avoid]));
          if (item) {
            // Its equation too, not just its id: another item asking the same
            // equation is the same question (`spendItem`).
            spendItemById(item.id, currentSession());
            break;
          }
        }
        item ??= takeSolvedIn(tier, at);
        if (item) {
          if (at) { solvedLesson.set(item, at.id); slot += 1; }
          return item;
        }
      }
      return null;
    };
    // The working these two print is on the page, so nothing drawn after them
    // may ask what it states: the half-solved «81 = 3^4» once sat above
    // «اكتب العدد 81 على صورة قوة أساسها 3» (`markShown`).
    const exampleItem = takeSolved(band[0]);
    if (exampleItem) markShown(exampleItem.steps, currentSession());
    const completionItem = exampleItem ? takeSolved(band[1]) : null;
    if (completionItem) markShown(completionSplit(completionItem.steps).given, currentSession());

    // Then the ticked formats, before any practice question, and only pushed
    // (in display order) after the word problem. Their bank items are scarce —
    // «أين الخطأ؟» has two candidates in the exponential-equations family — and
    // a format that picks last finds them spent by the practice sections, so a
    // ticked, supported format came back «missing» about half the time.
    // Formats beyond what the total can hold are trimmed and reported, not
    // squeezed in (`formatRoom`, the same rule as the live path).
    // `session: undefined` is the pass's shared session.
    const { built: builtFormats, missing: unbuilt } = buildFormatSet(formats, { topic, kb, lang, subject: req.subject, session: undefined, points: formatPoints(requested) });
    const missingFormats: MissingKind[] = [...trimmed, ...unbuilt];
    const reserved = (exampleItem ? 1 : 0) + (completionItem ? 1 : 0);
    const mainTotal = Math.max(0, totalQ - reserved - (wantsWordProblem ? 1 : 0) - formats.length);

    const answerSpace = lang === 'ar'
      ? '\n\nالإجابة:\n_________________________________\n_________________________________'
      : '\n\nAnswer:\n_________________________________\n_________________________________';

    const sections: WorksheetSection[] = [];
    const answerKey: WorksheetAnswerKeyItem[] = [];
    let qNum = 1;

    const usedStems = new Set<string>();
    if (exampleItem) usedStems.add(questionStemKey(exampleItem.problem));
    if (completionItem) usedStems.add(questionStemKey(completionItem.problem));

    // `allowRepeat: false` — a worksheet is one printed page, not a fresh
    // draw each time like a quiz retake. Once a lesson's concrete-math bank
    // runs out of unused items at a family, the math factories fall through
    // to their own topic-templated question instead of repeating a bank item
    // verbatim under a different question type. See `takeFromBank`.
    const makeGenericQ = (type: QType, diff: DiffTier, atSlot: number): WQ => {
      // Questions about a drawing only for a caller that says it draws and stores `visual`
      // (`AIRequest.figures`); the worksheet's other callers rebuild questions from their text.
      const figures = req.figures === true;
      if (!wide) return makeWorksheetQ(type, lang, topic, kb, diff, req.subject, figures);
      const { value, lesson } = wide.drawer.draw(atSlot, type, l => makeWorksheetQ(type, lang, l.topic, l.kb, diff, req.subject, figures));
      return { ...value, lessonId: lesson.id };
    };

    /** Main-body question via shared factories (math → concrete practice). Dedup stems. */
    const makeQ = (type: QType, diff: DiffTier): WQ => {
      // One slot per question, however many attempts the stem dedup needs.
      const atSlot = slot;
      slot += 1;
      for (let attempt = 0; attempt < 12; attempt++) {
        const q = makeGenericQ(type, diff, atSlot);
        const key = questionKey(q);
        if (!usedStems.has(key)) {
          usedStems.add(key);
          return q;
        }
      }
      // Twelve repeats: the lesson has nothing new left for this paper. A bank
      // lesson stops short with a shortfall, as the quiz's `pushUnique` does —
      // printing the draw anyway put «أي مجسم يشبه كرة القدم؟» on one Grade 2
      // worksheet three times (2026-11-13).
      if (bankOnly) throw new BankSpentError();
      const fallback = makeGenericQ(type, diff, atSlot);
      usedStems.add(questionKey(fallback));
      return fallback;
    };

    // A maths fill-in item already ends with its own «الإجابة: ____» line
    // (lib/math-practice); a second block printed «الإجابة:» twice.
    const hasAnswerLine = (text: string) => /(?:الإجابة|Answer):\s*_{3,}\s*$/.test(text);
    const pushQuestion = (type: QType, q: WQ, withSpace: boolean) => {
      let out = q;
      // A stem that already has its blank («الإجابة: ____», «8 + ___ = 10») is
      // answered there; a second answer box under it reads as two answers wanted.
      if (withSpace && type !== 'multiple_choice' && type !== 'true_false' && !hasAnswerLine(q.text) && !/_{3,}/.test(q.text)) {
        out = { ...q, text: `${q.text}${answerSpace}` };
      }
      return out;
    };

    // Optional prior-knowledge warm-up (only when grounded unit data exists)
    if (priorCount > 0) {
      const questions: WQ[] = [];
      for (let i = 0; i < priorCount; i++) {
        const concept = priorConcepts[i % priorConcepts.length];
        const q = lang === 'ar' ? makePriorReviewQ_ar(concept) : makePriorReviewQ_en(concept);
        const withSpace = pushQuestion('short_answer', q, true);
        questions.push(withSpace);
        answerKey.push({ num: qNum++, answer: withSpace.answer ?? '—' });
      }
      sections.push({
        type: 'short_answer',
        title: lang === 'ar' ? 'مراجعة سابقة' : 'Prior knowledge review',
        questions,
      });
    }

    // Distribute main questions across selected types with progressive difficulty
    //
    // Below three there is no room for a question in each band, and the old
    // `Math.max(1, …)` per band overshot the total by up to two. Reserving the
    // worked example and the half-solved item makes totals that small reachable.
    const splitCounts = (m: number): [number, number, number] => {
      if (m >= 3) {
        const easy = Math.max(1, Math.floor(m * 0.35));
        const hard = Math.max(1, Math.floor(m * 0.25));
        return [easy, Math.max(1, m - easy - hard), hard];
      }
      return m === 2 ? [1, 0, 1] : m === 1 ? [0, 1, 0] : [0, 0, 0];
    };
    const [easyN, midN, hardN] = splitCounts(mainTotal);

    // The half-solved item: its first steps written, blanks for the rest.
    if (completionItem) {
      const { given, remaining } = completionSplit(completionItem.steps);
      const blanks = Array.from({ length: remaining }, (_, i) => `${given.length + i + 1}) __________`);
      const text = [
        completionItem.problem,
        '',
        lang === 'ar' ? 'أكمل الحل:' : 'Complete the solution:',
        ...given.map((line, i) => `${i + 1}) ${line}`),
        ...blanks,
      ].join('\n');
      sections.push({
        type: 'short_answer',
        title: lang === 'ar' ? 'مثال نكمله' : 'Finish the solution',
        questions: [{
          text, answer: completionItem.answer, points: saPts(band[1]), fromBank: true,
          ...(solvedLesson.has(completionItem) ? { lessonId: solvedLesson.get(completionItem)! } : {}),
        }],
      });
      answerKey.push({ num: qNum++, answer: completionItem.answer, solution: completionItem.steps });
    }


    // Titles name the tier the section actually contains, so a "hard"
    // worksheet does not head its first section «تمارين تمهيدية (سهل)».
    const TIER_LABEL_AR: Record<DiffTier, string> = { easy: 'سهل', medium: 'متوسط', hard: 'أصعب' };
    const TIER_LABEL_EN: Record<DiffTier, string> = { easy: 'Easy', medium: 'Medium', hard: 'Harder' };
    const counts = [easyN, midN, hardN];
    const buckets: Array<{ count: number; diff: DiffTier; title: string }> = lang === 'ar'
      ? [
          { count: counts[0], diff: band[0], title: `أ) تمارين تمهيدية (${TIER_LABEL_AR[band[0]]})` },
          { count: counts[1], diff: band[1], title: `ب) تمارين صفية (${TIER_LABEL_AR[band[1]]})` },
          { count: counts[2], diff: band[2], title: `ج) تحدٍّ سريع (${TIER_LABEL_AR[band[2]]})` },
        ]
      : [
          { count: counts[0], diff: band[0], title: `A) Warm-up practice (${TIER_LABEL_EN[band[0]]})` },
          { count: counts[1], diff: band[1], title: `B) Class practice (${TIER_LABEL_EN[band[1]]})` },
          { count: counts[2], diff: band[2], title: `C) Quick stretch (${TIER_LABEL_EN[band[2]]})` },
        ];

    let typeIdx = 0;
    let spent = false;
    bankOnly = questionBankPolicy.required;
    let wordQ: WQ | null = null;
    let wordIsStory = false;
    // Its own flag: a word problem the bank cannot supply is a shortfall, but
    // the practice still gets its turn (`spent` would end it).
    let wordSpent = false;
    try {
    // The word problem is drawn FIRST and printed after the practice: a lesson
    // has few stories (`exp_eq` two), and drawn last it found them spent — the
    // bacteria story sat in the challenge section as a multiple-choice question
    // while «مسألة حياتية» held a bare equation (2026-11-13). It keeps the slot
    // it always had on a wide-scope paper, after the practice's.
    if (wantsWordProblem) {
      const practiceStart = slot;
      slot = practiceStart + easyN + midN + hardN;
      try {
        wordQ = pushQuestion('word_problem', makeQ('word_problem', band[1]), true);
      } catch (e) {
        // A word problem the spent bank cannot supply is a shortfall, reported
        // like any other — it must not take the practice or the formats with it.
        if (!(e instanceof BankSpentError)) throw e;
        wordSpent = true;
      }
      slot = practiceStart;
    }
    // A bank item that is not a story is still a fair problem to work through,
    // but not under «مسألة حياتية»: it keeps the place, under a heading that
    // says what it is, and the teacher is told the story could not be added.
    wordIsStory = wordQ !== null && (wordQ.fromBank !== true || wordQ.story === true);
    for (const bucket of buckets) {
      if (spent) break;
      const questions: WQ[] = [];
      // Types rotate WITHIN a bucket, so a section can hold more than one.
      // `sectionType` used to be reassigned on every iteration and ended up
      // naming whichever question came last.
      const typesUsed = new Set<QType>();
      for (let i = 0; i < bucket.count; i++) {
        const type = mainTypes[typeIdx % mainTypes.length];
        typeIdx += 1;
        let q: WQ;
        try {
          q = pushQuestion(type, makeQ(type, bucket.diff), true);
        } catch (e) {
          // The lesson's bank ran out: this section and the rest stay short.
          if (!(e instanceof BankSpentError)) throw e;
          spent = true;
          break;
        }
        typesUsed.add(type);
        questions.push(withoutSteps(q));
        answerKey.push({ num: qNum++, answer: q.answer ?? '—', ...(q.steps ? { solution: q.steps } : {}) });
      }
      if (questions.length > 0) {
        const sectionType = typesUsed.size === 1 ? [...typesUsed][0] : 'mixed';
        sections.push({ type: sectionType, title: bucket.title, questions });
      }
    }

    // The word problem drawn above, after the practice as it always was.
    if (wordQ) {
      sections.push(wordIsStory
        ? { type: 'word_problem', title: lang === 'ar' ? 'مسألة حياتية' : 'Real-life word problem', questions: [withoutSteps(wordQ)] }
        : { type: 'short_answer', title: lang === 'ar' ? 'مسألة للحل' : 'Problem to solve', questions: [withoutSteps(wordQ)] });
      answerKey.push({ num: qNum++, answer: wordQ.answer ?? '—', ...(wordQ.steps ? { solution: wordQ.steps } : {}) });
      if (!wordIsStory) missingFormats.push('word_problem');
    }
    } catch (e) {
      if (!(e instanceof BankSpentError)) throw e;
      spent = true;
    } finally {
      bankOnly = false;
    }

    // The ticked formats picked above, one question each, after the practice.
    // Outside the try: they are already built, so nothing the bank does to the
    // practice sections can cost them.
    for (const built of builtFormats) {
      sections.push(built.section);
      answerKey.push({ num: qNum++, ...built.key });
    }
    if (sections.every(sec => sec.questions.length === 0)) throw new NoQuestionBankError(topic);

    return {
      title: lang === 'ar'
        ? `ورقة عمل صفية – ${topic}`
        : `In-class Worksheet – ${topic}`,
      instructions: worksheetInstructions(lang, topic, Boolean(exampleItem), Boolean(completionItem)),
      ...(exampleItem
        ? {
            workedExample: {
              problem: exampleItem.problem,
              steps: exampleItem.steps,
              answer: exampleItem.answer,
              fromBank: true as const,
              selfExplain: lang === 'ar'
                ? 'اشرح بجملة واحدة: لماذا كانت الخطوة الأولى صحيحة؟'
                : 'In one sentence, explain why the first step was valid.',
            },
          }
        : {}),
      sections,
      answerKey,
      // The worked example is one of the `totalQ` items the picker promised, so it
      // is one of the items produced — without it a three-item paper asked of
      // twelve would be reported as two.
      ...(spent || wordSpent ? { shortfall: { requested: totalQ, produced: qNum - 1 - priorCount + (exampleItem ? 1 : 0) } } : {}),
      ...(missingFormats.length ? { missingFormats } : {}),
    };
  }

  async generateQuiz(req: AIRequest): Promise<QuizOutput> {
    await this.delay();
    return freshOnRegenerate('quiz', req, () => this.quizOnce(req), quiz => quiz.questions.map(questionKey));
  }

  private async quizOnce(req: AIRequest): Promise<QuizOutput> {
    beginMathPracticeSession();
    const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
    const types: QType[] = (req.questionTypes as QType[]) ?? ['multiple_choice', 'true_false', 'short_answer'];
    // Questions about a drawing only for a caller that says it draws and stores `visual`.
    const figures = req.figures === true;
    // Teacher-picked count, cycled evenly across the selected types; marks
    // distributed evenly. Falls back to 2-per-type for callers (e.g. the
    // classroom mini-quiz) that don't send numQuestions.
    const numQuestions = Math.max(types.length, req.numQuestions ?? types.length * 2);
    // A wide scope draws every question from the lesson its slot names; any
    // other request is the single-lesson path below, unchanged.
    const wide = offlineWideScope(req, lang, numQuestions);
    const kb = wide ? null : groundedKb(req.topic, lang, req.lessonId);
    const topic = req.topic;
    if (!wide) requireQuestionBank(topic, kb, req.subject);
    const totalMarks = req.totalMarks ?? 20;
    const duration = req.duration ?? 20;
    // A quiz is a flat assessment, so the requested tier applies to every
    // question — unlike the worksheet, which keeps an easy→hard progression.
    // `mixed` spreads the tiers across the paper instead of collapsing to
    // medium, which is what an unrecognised value used to do silently.
    const quizTier = (t: number): DiffTier => {
      if (req.difficulty === 'mixed') return (['easy', 'medium', 'hard'] as const)[t % 3];
      return req.difficulty === 'easy' || req.difficulty === 'hard' ? req.difficulty : 'medium';
    };

    // Grouped as a ministry paper is, not interleaved: the picked types in
    // `QUIZ_TYPE_ORDER`. `word_problem` is a written answer, so it joins that
    // block. Questions are DRAWN one at a time (below) and sorted into blocks
    // at the end, so a type whose bank runs dry hands its share to the others
    // instead of ending the paper.
    const blockTypes = QUIZ_TYPE_ORDER.filter(t =>
      types.some(x => (x === 'word_problem' ? 'short_answer' : x) === t));
    const basePts = Math.max(1, Math.floor(totalMarks / numQuestions));

    const questions: QuizQuestion[] = [];
    const usedStems = new Set<string>();

    // Twelve draws that all repeat a question already on the paper mean this
    // type has nothing new left for the lesson: it is spent, like a bank that
    // ran dry (`takeFromBankOrStop`), and the others carry on. This used to
    // print the thirteenth draw anyway — the same question twice on one paper.
    const pushUnique = (factory: () => QuizQuestion): QuizQuestion => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const q = factory();
        const key = questionKey(q);
        if (!usedStems.has(key)) {
          usedStems.add(key);
          return q;
        }
      }
      if (bankOnly) throw new BankSpentError();
      const q = factory();
      usedStems.add(questionKey(q));
      return q;
    };

    bankOnly = questionBankPolicy.required;
    /** Types whose bank has nothing left for this lesson. */
    const spent = new Set<QuizQuestion['type']>();
    const made = new Map<QuizQuestion['type'], number>();
    try {
    while (questions.length < numQuestions) {
      // The next question goes to the type with the fewest so far, ties to the
      // earlier ministry block: an even split (the remainder to the earlier
      // blocks) that a spent type simply drops out of.
      const live = blockTypes.filter(t => !spent.has(t));
      if (live.length === 0) break;
      const type = live.reduce((best, t) => ((made.get(t) ?? 0) < (made.get(best) ?? 0) ? t : best), live[0]!);
      const id = `q${questions.length + 1}`;
      // Rounding is settled once, below, so the order questions are drawn in
      // does not decide which one carries the remainder.
      const pts = basePts;

      const tier = quizTier(questions.length);
      try {
        // `word_problem` falls into the short-answer branch (see `blockTypes` above).
        // A wide scope draws from the lesson this slot names and, when that
        // lesson's bank is spent for the type, from the next lesson that has
        // some; a single lesson draws from `topic` / `kb` as it always did.
        const draw = (make: (tp: string, k: KBLesson | null) => QuizQuestion): QuizQuestion => {
          if (!wide) return pushUnique(() => make(topic, kb));
          const { value, lesson } = wide.drawer.draw(questions.length, type, l => pushUnique(() => make(l.topic, l.kb)));
          value.lessonId = lesson.id;
          return value;
        };
        if (lang === 'ar') {
          if (type === 'multiple_choice') questions.push(draw((tp, k) => makeQuizMCQ_ar(tp, k, pts, id, req.subject, tier, figures)));
          else if (type === 'true_false') questions.push(draw((tp, k) => makeQuizTF_ar(tp, k, pts, id, req.subject, tier, figures)));
          else if (type === 'fill_blank') questions.push(draw((tp, k) => makeQuizFB_ar(tp, k, pts, id, req.subject, tier, figures)));
          else questions.push(draw((tp, k) => makeQuizSA_ar(tp, k, pts, id, req.subject, tier, figures)));
        } else {
          if (type === 'multiple_choice') questions.push(draw((tp, k) => makeQuizMCQ_en(tp, k, pts, id, req.subject, tier, figures)));
          else if (type === 'true_false') questions.push(draw((tp, k) => makeQuizTF_en(tp, k, pts, id, req.subject, tier, figures)));
          else if (type === 'fill_blank') questions.push(draw((tp, k) => makeQuizFB_en(tp, k, pts, id, req.subject, tier, figures)));
          else questions.push(draw((tp, k) => makeQuizSA_en(tp, k, pts, id, req.subject, tier, figures)));
        }
        made.set(type, (made.get(type) ?? 0) + 1);
      } catch (e) {
        // This type's bank ran out for the lesson: the others carry on.
        if (!(e instanceof BankSpentError)) throw e;
        spent.add(type);
      }
    }
    } finally {
      bankOnly = false;
    }
    // Into ministry blocks, stable within a type, and numbered in the order they print.
    questions.sort((a, b) => QUIZ_TYPE_ORDER.indexOf(a.type) - QUIZ_TYPE_ORDER.indexOf(b.type));
    questions.forEach((q, i) => { q.id = `q${i + 1}`; });
    if (questions.length === 0) throw new NoQuestionBankError(topic);
    const shortfall = questions.length < numQuestions
      ? { requested: numQuestions, produced: questions.length }
      : undefined;
    if (shortfall) {
      // Spread the marks over the questions that exist.
      const each = Math.max(1, Math.floor(totalMarks / questions.length));
      questions.forEach(q => { q.points = each; });
    }

    // Ensure totalPoints sums exactly to totalMarks
    const actualTotal = questions.reduce((s, q) => s + q.points, 0);
    if (actualTotal !== totalMarks && questions.length > 0) {
      questions[questions.length - 1].points += totalMarks - actualTotal;
    }

    return {
      title: lang === 'ar' ? `اختبار ${topic}` : `${req.subject} Quiz – ${topic}`,
      duration,
      totalPoints: questions.reduce((s, q) => s + q.points, 0),
      questions,
      ...(shortfall ? { shortfall } : {}),
    };
  }

  /**
   * A single-format classroom activity.
   *
   * Each activity type gets its OWN structure from `activityBlueprints.ts` —
   * this used to be one template with the group-size noun swapped into it, so
   * all five types came back byte-identical apart from the title. See that
   * module's header for what each format is built to do.
   *
   * `activityVariant: 'warmup'` produces the short prior-knowledge retrieval
   * the lesson flow opens with, not a compressed copy of the main activity.
   */
  async generateActivity(req: AIRequest): Promise<ActivityOutput> {
    await this.delay();
    return buildOfflineActivity(req, nextActivityVariant(req));
  }

  async generateInfographic(req: AIRequest): Promise<InfographicOutput> {
    await this.delay();
    const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
    return buildInfographicFromLesson(req.topic, groundedKb(req.topic, lang, req.lessonId), lang);
  }

  async generateClassroomActivity(req: ClassroomActivityRequest): Promise<ClassroomActivity> {
    await this.delay();
    return freshOnRegenerate('classroomActivity', req, () => this.classroomActivityOnce(req));
  }

  private async classroomActivityOnce(req: ClassroomActivityRequest): Promise<ClassroomActivity> {
    const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
    // A unit, a semester or the whole book is a revision (piece-3 spec §3). The
    // templates below take the scope's phrase and its units' composite lesson,
    // never the picker's label, and the sentences in them that claim one lesson
    // are reworded afterwards. A lesson's activity is returned untouched.
    const rev = revisionSource(req, lang);
    const out = await this.classroomActivityBody(req, rev);
    return rev ? reviseWording(out, classroomRevisionRewords(rev.phrase, lang, rev.groups.length)) : out;
  }

  private async classroomActivityBody(req: ClassroomActivityRequest, rev: RevisionSource | null): Promise<ClassroomActivity> {
    beginMathPracticeSession();
    const isAr = req.language === 'arabic';
    const topic = rev ? rev.phrase : req.topic;
    const kb = rev
      ? revisionActivityLesson(rev.groups, rev.scopeKey, { title: rev.phrases, lang: isAr ? 'ar' : 'en' })
      : groundedKb(topic, isAr ? 'ar' : 'en', req.lessonId);
    const dur = req.duration ?? 20;
    const slideDuration = Math.round((dur * 60) / 5);
    const actType = req.activityType ?? 'escape-challenge';
    // A revision's composite lesson sits in a real unit of the scope's book, so
    // these read the scope's subject, not the screen's subject name.
    const math = isMathContext(topic, kb, req.subject);
    const chem = !math && isChemContext(topic, kb, req.subject);
    const batch = (n: number) =>
      rev
        // One item per unit in turn, from the units' banked lessons.
        ? revisionPractice(rev, n, 0, isAr ? 'ar' : 'en', req.subject)
        : math
          ? takeConcreteMathBatch(n, topic, kb, isAr ? 'ar' : 'en', 'medium')
          : chem
            ? takeConcreteChemBatch(n, topic, kb, isAr ? 'ar' : 'en', 'medium')
            : [];
    const bingoItems = actType === 'bingo' ? batch(8) : [];
    const relayItems = actType === 'relay' ? batch(4) : [];

    // ── Quick Check (whole-class ABCD response) ────────────────────────────────
    // Every student answers every question (hands raised / mini-whiteboards) —
    // formative assessment, not a quiz show. Wrong options are misconception
    // distractors from the concrete bank, so the show of hands tells the
    // teacher WHICH mistake the class is making.
    if (actType === 'quick-check') {
      const tier = req.difficulty === 'easy' ? 'easy' as const
        : req.difficulty === 'advanced' ? 'hard' as const
        : 'medium' as const;
      // Default 4 — a standalone Quick Check's own size. Slides Maker asks
      // for more because it splits them across a whole lesson. Clamped so a
      // bad caller cannot drain the concrete bank in one call.
      const wanted = Math.max(1, Math.min(8, Math.floor(req.numQuestions ?? 4) || 4));
      const mcqs: { text: string; options: string[]; answer: string }[] = [];
      if (rev) {
        // A revision asks one question per unit in turn, each from its own lesson's bank.
        const drawn = revisionPractice(rev, wanted, 0, isAr ? 'ar' : 'en', req.subject, {
          type: 'multiple_choice', tier: () => tier, points: 0,
        });
        for (const q of drawn) if (q.options?.length) mcqs.push({ text: q.text, options: q.options, answer: q.answer });
      } else if (math || chem) {
        for (let i = 0; i < wanted; i++) {
          const q = math
            ? takeConcreteMath('multiple_choice', topic, kb, tier, isAr ? 'ar' : 'en', 0)
            : takeConcreteChem('multiple_choice', topic, kb, tier, isAr ? 'ar' : 'en', 0);
          if (q?.options?.length) mcqs.push({ text: q.text, options: q.options, answer: q.answer });
        }
      }

      if (mcqs.length >= 2) {
        // Ask the SymPy verifier to actually prove what it can (derivative
        // slice today). Runs in parallel with a per-item timeout; anything
        // it cannot prove stays labelled as a reviewed bank item.
        // Only maths goes to the symbolic verifier. A chemistry stem can
        // carry an `=` — «q = m·c·ΔT», «Z = 11» — which is enough for
        // `classifyVerifiableTopic` to hand it to SymPy as an equation, and a
        // verdict there renders «تم التحقق من الإجابة رياضيًا»: a claim this
        // product makes carefully and would be making falsely. A bank item is
        // labelled as a bank item, which is what it is.
        const outcomes = math
          ? await Promise.all(
              mcqs.map(q =>
                verifyIfPossible(q.text, q.answer, q.options.filter(o => o !== q.answer)),
              ),
            )
          : mcqs.map(() => BANK_OUTCOME);

        const qSlides = mcqs.map((q, i) => {
          const correctIndex = Math.max(0, q.options.indexOf(q.answer));
          const outcome = outcomes[i]!;
          return {
            slideNumber: i + 2,
            type: 'question' as const,
            title: isAr ? `سؤال ${i + 1}` : `Question ${i + 1}`,
            content: q.text,
            options: q.options,
            correctIndex,
            verified: true,
            verifiedBy: outcome.verifiedBy,
            computedAnswer: outcome.computedAnswer,
            durationSeconds: 45,
            teacher: {
              expectedAnswer: q.answer,
              commonMisconceptions: q.options
                .filter(o => o !== q.answer)
                .map(o => (isAr ? `«${o}» — خطأ شائع مقصود` : `“${o}” — a deliberate common error`))
                .join('\n'),
              teachingTips: isAr
                ? 'الكل يجيب معًا: ارفعوا أيديكم للإجابة عند انتهاء المؤقت. اقرأ توزيع الأيدي قبل الكشف — كل خيار خاطئ يكشف خطأً شائعًا محددًا.'
                : 'All students answer together: raise your hand to answer when the timer ends. Read the spread of hands before revealing — each wrong option maps to a specific misconception.',
            },
          };
        });
        return {
          activityName: isAr ? `تحقق سريع – ${topic}` : `Quick Check – ${topic}`,
          activityType: 'quick-check',
          grade: req.grade,
          subject: req.subject,
          lesson: topic,
          duration: dur,
          difficulty: req.difficulty,
          groupType: 'whole-class',
          learningObjective: isAr
            ? `تشخيص فهم الصف كاملًا في ${topic} عبر أسئلة يجيب عنها كل طالب`
            : `Diagnose whole-class understanding of ${topic} — every student answers every question`,
          materials: isAr
            ? ['شاشة عرض', 'ألواح صغيرة (اختياري)']
            : ['Projector', 'Mini whiteboards (optional)'],
          teacherPreparation: isAr
            ? 'لا تحتاج تحضيرًا مسبقًا. اعرض السؤال، شغّل المؤقت، والجميع يرفع يده للإجابة عند انتهاء الوقت.'
            : 'No prep needed. Show the question, run the timer, everyone raises a hand to answer at once.',
          teacherNotes: isAr
            ? ['لا تكشف الإجابة قبل أن يجيب الجميع', 'إن انقسم الصف بين خيارين، اطلب من الطرفين التبرير ثم أعد التصويت']
            : ['Never reveal before everyone has answered', 'If the class splits between two options, have each side argue, then re-vote'],
          answerKey: mcqs.map((q, i) => (isAr ? `سؤال ${i + 1}: ${q.answer}` : `Q${i + 1}: ${q.answer}`)),
          printables: [],
          assessment: isAr
            ? 'توزيع الإجابات نفسه هو التقييم: أي خيار خاطئ يرتفع كثيرًا يحدد الخطأ الشائع الذي يجب إعادة شرحه.'
            : 'The spread of answers IS the assessment: a frequently raised wrong option pinpoints the misconception to re-teach.',
          extensionChallenge: isAr
            ? 'اطلب ممن أجاب صحيحًا أن يقنع زميلًا اختار إجابة خاطئة — دون إخباره بالحل'
            : 'Ask a correct answerer to convince a classmate who chose wrong — without stating the answer',
          slides: [
            {
              slideNumber: 1,
              type: 'intro',
              title: isAr ? '🙋 تحقق سريع' : '🙋 Quick Check',
              content: isAr
                ? `${topic}\n\nالقواعد:\n• يظهر السؤال ويبدأ المؤقت\n• الجميع يفكر بصمت\n• عند انتهاء الوقت: ارفع يدك للإجابة\n• ثم نكشف الإجابة الصحيحة ونناقش`
                : `${topic}\n\nRules:\n• The question appears and the timer starts\n• Everyone thinks silently\n• When time ends: raise your hand to answer\n• Then we reveal and discuss`,
              durationSeconds: 0,
            },
            ...qSlides,
            {
              slideNumber: qSlides.length + 2,
              type: 'summary',
              title: isAr ? '🎉 أحسنتم!' : '🎉 Well done!',
              content: isAr
                ? `راجعنا ${topic} بإجابات الصف كامل.\n\nناقش مع زميلك:\n• أي سؤال كان الأصعب؟\n• أي خطأ شائع وقعت فيه وفهمته الآن؟`
                : `We checked ${topic} with the whole class answering.\n\nDiscuss with a partner:\n• Which question was hardest?\n• Which common error did you make and now understand?`,
              durationSeconds: 0,
            },
          ],
        };
      }

      // Grade 1, no bank: spoken prompts answered all together — never «explain
      // in your own words» on a board (`activityFirstGrade.ts`).
      const earlyCheck = earlyGradeOf(kb, req.grade);
      if (earlyCheck) {
        const g1Kind = lessonKindFor((kb ? getBookForLesson(kb)?.subjectId : subjectIdFromName(req.subject)) ?? undefined);
        const g1Slides = firstGradeCheckSlides(g1Kind, topic, kb?.titleAr ?? topic, isAr ? 'ar' : 'en', earlyCheck);
        return {
          activityName: isAr ? `تحقق سريع – ${topic}` : `Quick Check – ${topic}`,
          activityType: 'quick-check',
          grade: req.grade,
          subject: req.subject,
          lesson: topic,
          duration: dur,
          difficulty: req.difficulty,
          groupType: 'whole-class',
          learningObjective: isAr
            ? `أن أعرف من فهم ${topic} من إجابات الأطفال معًا بالإشارة وبالصوت`
            : `See who has understood ${topic} from the children answering together, by pointing and aloud`,
          materials: isAr ? ['شاشة عرض', 'صور من الدرس'] : ['Projector', 'Pictures from the lesson'],
          teacherPreparation: isAr
            ? 'أجهّز صورتين أو ثلاثًا من الدرس. يظهر السؤال، فيجيب الأطفال معًا بالإشارة أو بصوت واحد أو بالإبهام.'
            : 'Have two or three pictures from the lesson ready. The question appears; the children answer together by pointing, aloud or with thumbs.',
          teacherNotes: isAr
            ? ['لا كتابة في هذا التحقق: الطفل في الصف الأول يجيب بالإشارة أو بالكلام']
            : ['No writing in this check: a Grade 1 child answers by pointing or speaking'],
          answerKey: g1Slides.filter(s => s.type === 'challenge').map((s, i) => (isAr ? `سؤال ${i + 1}: ${s.teacher?.expectedAnswer ?? ''}` : `Q${i + 1}: ${s.teacher?.expectedAnswer ?? ''}`)),
          printables: [],
          assessment: isAr
            ? 'أنظر إلى الصف كله وهو يجيب، وأسجّل من يحتاج إلى إعادة.'
            : 'Watch the whole class answer, and note who needs to go over it again.',
          extensionChallenge: isAr
            ? 'أطلب من طفل متمكّن أن يسأل الصف سؤالًا مثل أسئلتي'
            : 'Ask a confident child to ask the class a question like mine',
          slides: g1Slides,
        };
      }

      // Non-math (or exhausted bank): open questions from the lesson's
      // objectives — honest discussion prompts, no fabricated options.
      const objectives = (kb?.objectives ?? []).slice(0, wanted);
      const stems = objectives.length > 0 ? objectives : [topic];
      const openSlides = stems.map((obj, i) => ({
        slideNumber: i + 2,
        type: 'challenge' as const,
        title: isAr ? `سؤال ${i + 1}` : `Question ${i + 1}`,
        content: isAr
          ? `اشرح بكلماتك:\n${obj}\n\nاكتب إجابتك على لوحك الصغير.`
          : `Explain in your own words:\n${obj}\n\nWrite your answer on your mini whiteboard.`,
        hint: isAr ? 'ابدأ بمثال ثم اشرح القاعدة' : 'Start with an example, then state the rule',
        durationSeconds: 60,
        teacher: {
          expectedAnswer: obj,
          teachingTips: isAr
            ? 'اطلب من الجميع الكتابة، ثم اختر 2–3 ألواح مختلفة واعرضها للنقاش.'
            : 'Everyone writes; pick 2–3 different boards and discuss them.',
        },
      }));
      return {
        activityName: isAr ? `تحقق سريع – ${topic}` : `Quick Check – ${topic}`,
        activityType: 'quick-check',
        grade: req.grade,
        subject: req.subject,
        lesson: topic,
        duration: dur,
        difficulty: req.difficulty,
        groupType: 'whole-class',
        learningObjective: isAr
          ? `تشخيص فهم الصف في ${topic} عبر أسئلة قصيرة يجيب عنها الجميع كتابةً`
          : `Diagnose class understanding of ${topic} through short all-write questions`,
        materials: isAr ? ['ألواح صغيرة وأقلام', 'شاشة عرض'] : ['Mini whiteboards and markers', 'Projector'],
        teacherPreparation: isAr
          ? 'وزّع الألواح الصغيرة. يظهر السؤال، الجميع يكتب، ثم يرفع الجميع ألواحهم معًا.'
          : 'Hand out mini whiteboards. Question appears, everyone writes, all boards go up together.',
        teacherNotes: isAr
          ? ['امسح الغرفة بعينيك عند رفع الألواح — هذا هو التقييم']
          : ['Scan the room when boards go up — that scan is the assessment'],
        answerKey: stems.map((obj, i) => (isAr ? `سؤال ${i + 1}: ${obj}` : `Q${i + 1}: ${obj}`)),
        printables: [],
        assessment: isAr
          ? 'قارن الألواح المرفوعة بالإجابة المتوقعة وحدد من يحتاج دعمًا.'
          : 'Compare raised boards with the expected answer; note who needs support.',
        extensionChallenge: isAr
          ? 'اطلب من طالب متمكن إعادة صياغة أفضل إجابة بمثال جديد'
          : 'Ask a strong student to restate the best answer with a new example',
        slides: [
          {
            slideNumber: 1,
            type: 'intro',
            title: isAr ? '🙋 تحقق سريع' : '🙋 Quick Check',
            content: isAr
              ? `${topic}\n\nالقواعد:\n• يظهر السؤال ويبدأ المؤقت\n• الجميع يكتب إجابته على لوحه\n• عند انتهاء الوقت: الكل يرفع لوحه معًا`
              : `${topic}\n\nRules:\n• The question appears and the timer starts\n• Everyone writes on their board\n• When time ends: all boards up together`,
            durationSeconds: 0,
          },
          ...openSlides,
          {
            slideNumber: openSlides.length + 2,
            type: 'summary',
            title: isAr ? '🎉 أحسنتم!' : '🎉 Well done!',
            content: isAr
              ? `راجعنا ${topic} بمشاركة الجميع.\nناقش: أي سؤال كان الأصعب؟`
              : `We reviewed ${topic} with everyone participating.\nDiscuss: which question was hardest?`,
            durationSeconds: 0,
          },
        ],
      };
    }

    // ── Bingo ──────────────────────────────────────────────────────────────────
    if (actType === 'bingo') {
      if (isAr) {
        if (math && bingoItems.length >= 4) {
          const calls = bingoItems.slice(0, 8).map((item, i) => ({
            slideNumber: i + 2,
            type: 'bingo-call' as const,
            title: `الاستدعاء ${i + 1}`,
            content: item.text,
            hint: 'حل المسألة ثم غطّ الإجابة على بطاقتك إن وُجدت',
            answer: item.answer,
            durationSeconds: 30,
            teacher: {
              expectedAnswer: item.answer,
              teachingTips: 'امنح 20–30 ثانية للحل قبل الكشف',
              suggestedQuestions: ['ما الخطوة الأولى؟'],
            },
          }));
          return {
            activityName: `بينجو مسائل – ${topic}`,
            activityType: 'bingo',
            grade: req.grade,
            subject: req.subject,
            lesson: topic,
            duration: dur,
            difficulty: req.difficulty,
            groupType: req.groupType,
            learningObjective: `حل مسائل محددة في ${topic} بأسلوب تنافسي`,
            materials: ['بطاقات بينجو مطبوعة', 'قصاصات تغطية', 'مؤقت'],
            teacherPreparation: 'اطبع بطاقات تتضمن الإجابات العددية/الناتج. استدعِ المسائل بالترتيب.',
            teacherNotes: ['ناقش الحل بعد كل استدعاء', 'يمكن اللعب لجولتين'],
            answerKey: bingoItems.map((item, i) => `المسألة ${i + 1}: ${item.answer}`),
            printables: ['بطاقات بينجو', 'قائمة المسائل للمعلم'],
            assessment: 'راقب صحة الحلول وسرعة التعرف على الناتج.',
            extensionChallenge: 'اطلب من الفائز شرح حل مسألتين من بطاقته',
            slides: [
              { slideNumber: 1, type: 'intro', title: '🎱 بينجو المسائل', content: `بينجو ${topic}!\nلكل طالب بطاقة بإجابات.\nأحل المسألة المستدعاة، ثم غطّ الناتج المطابق.\nأول من يكمل صفًا يصرخ بينجو!`, durationSeconds: 0 },
              ...calls,
              { slideNumber: calls.length + 2, type: 'summary', title: '🎉 انتهت الجولة!', content: `أحسنتم!\nراجعنا مسائل ${topic}.\nناقش: أي مسألة كانت الأصعب؟`, durationSeconds: 0 },
            ],
          };
        }
        return {
          activityName: `بينجو – ${topic}`,
          activityType: 'bingo',
          grade: req.grade,
          subject: req.subject,
          lesson: topic,
          duration: dur,
          difficulty: req.difficulty,
          groupType: req.groupType,
          learningObjective: `مراجعة مفردات وتعريفات ${topic} بأسلوب تنافسي ممتع`,
          materials: ['بطاقات بينجو مطبوعة (بطاقة لكل طالب)', 'قصاصات ورقية أو حصص صغيرة للتغطية', 'مؤقت'],
          teacherPreparation: 'اطبع بطاقات بينجو مختلفة لكل طالب (5×5 مربع). جهّز قائمة الاستدعاء بالمصطلحات والتعريفات.',
          teacherNotes: ['ناقش الإجابات بعد الانتهاء لتعزيز الفهم', 'يمكن اللعب لجولتين مع تبديل البطاقات'],
          answerKey: [`المصطلح 1: تعريف ${topic}`, `المصطلح 2: خاصية ${topic}`, `المصطلح 3: تطبيق ${topic}`],
          printables: ['بطاقات بينجو 5×5 (نسخة مختلفة لكل طالب)', 'قائمة الاستدعاء للمعلم'],
          assessment: 'قيّم سرعة التعرف على المصطلحات ودقتها. راقب من يحتاج مراجعة إضافية.',
          extensionChallenge: `اطلب من الفائز شرح 3 مصطلحات من بطاقته بكلماته الخاصة`,
          slides: [
            { slideNumber: 1, type: 'intro', title: '🎱 بينجو المصطلحات', content: `مرحبًا بكم في بينجو ${topic}!\nلكل طالب بطاقة 5×5 مليئة بالمصطلحات.\nعندما أستدعي مصطلحًا، غطّ المربع المناسب.\nأول من يكمل صفًا أو عمودًا أو قطرًا يصرخ بينجو!`, durationSeconds: 0 },
            { slideNumber: 2, type: 'bingo-call', title: 'الاستدعاء 1', content: `تعريف: المفهوم الأساسي الأول في ${topic}`, hint: `فكّر في تعريف ${topic}`, answer: `المصطلح 1`, durationSeconds: 30, teacher: { expectedAnswer: `المصطلح المحدد من وحدة ${topic}`, teachingTips: 'امنح الطلبة 20-30 ثانية للبحث في بطاقاتهم', suggestedQuestions: ['هل تتذكر هذا المصطلح من الدرس؟'] } },
            { slideNumber: 3, type: 'bingo-call', title: 'الاستدعاء 2', content: `خاصية: ${topic} يُستخدم عندما…`, hint: 'فكّر في حالات التطبيق', answer: 'المصطلح 2', durationSeconds: 30, teacher: { expectedAnswer: `تطبيق مباشر من وحدة ${topic}`, teachingTips: 'ذكّر الطلبة بمثال من الكتاب', suggestedQuestions: ['أين طبّقنا هذا في الدرس؟'] } },
            { slideNumber: 4, type: 'bingo-call', title: 'الاستدعاء 3', content: `قاعدة: إذا كان … في ${topic}، فإن النتيجة هي…`, hint: 'راجع القواعد الأساسية', answer: 'المصطلح 3', durationSeconds: 30, teacher: { expectedAnswer: `القاعدة المرتبطة بـ${topic}`, teachingTips: 'اربط السؤال بخطوة الحل التي درسناها' } },
            { slideNumber: 5, type: 'bingo-call', title: 'الاستدعاء 4', content: `مثال: أوجد نتيجة تطبيق مفهوم من ${topic} في موقف حياتي`, hint: 'تذكّر التطبيقات الحياتية', answer: 'المصطلح 4', durationSeconds: 30, teacher: { expectedAnswer: `مثال حياتي على ${topic}`, teachingTips: 'يمكن قبول أكثر من مصطلح إذا كانت الإجابة منطقية' } },
            { slideNumber: 6, type: 'bingo-call', title: 'الاستدعاء 5', content: `المعادلة: الصيغة الرياضية المرتبطة بـ${topic} هي…`, hint: 'تذكّر صيغ وحدتنا', answer: 'المصطلح 5', durationSeconds: 30, teacher: { expectedAnswer: `الصيغة المرتبطة بـ${topic}`, teachingTips: 'اعرض الصيغة بعد الاستدعاء للتأكيد' } },
            { slideNumber: 7, type: 'bingo-call', title: 'الاستدعاء 6', content: `ما الفرق بين المفهومين الرئيسيين في ${topic}؟`, hint: 'قارن المفهومين', answer: 'المصطلح 6', durationSeconds: 30, teacher: { expectedAnswer: `الفرق بين مفهومَي ${topic}`, teachingTips: 'ادفع الطلبة للتفكير النقدي هنا' } },
            { slideNumber: 8, type: 'bingo-call', title: 'الاستدعاء 7', content: `أي خاصية من خصائص ${topic} تنطبق على هذا الموقف: …؟`, hint: 'راجع قائمة الخصائص', answer: 'المصطلح 7', durationSeconds: 30, teacher: { expectedAnswer: `الخاصية المناسبة من ${topic}`, teachingTips: 'أعطِ مثالًا إضافيًا إذا بدا الطلبة متوقفين' } },
            { slideNumber: 9, type: 'bingo-call', title: 'الاستدعاء 8', content: `الوحدة المستخدمة لقياس كمية مرتبطة بـ${topic} هي…`, hint: 'فكّر في وحدات القياس', answer: 'المصطلح 8', durationSeconds: 30, teacher: { expectedAnswer: `وحدة القياس المرتبطة بـ${topic}`, teachingTips: 'ذكّر الطلبة بجدول الوحدات' } },
            { slideNumber: 10, type: 'summary', title: '🎉 انتهت الجولة!', content: `أحسنتم جميعًا!\nراجعنا اليوم مفردات ${topic} الأساسية.\n\nناقش مع زميلك:\n• أي مصطلح كان الأصعب؟\n• أي مصطلح تريد مراجعته مجددًا؟`, durationSeconds: 0 },
          ],
        };
      }
      if (math && bingoItems.length >= 4) {
        const calls = bingoItems.slice(0, 8).map((item, i) => ({
          slideNumber: i + 2,
          type: 'bingo-call' as const,
          title: `Call ${i + 1}`,
          content: item.text,
          hint: 'Solve, then cover the matching answer on your card',
          answer: item.answer,
          durationSeconds: 30,
          teacher: {
            expectedAnswer: item.answer,
            teachingTips: 'Allow 20–30 seconds before revealing',
            suggestedQuestions: ['What is your first step?'],
          },
        }));
        return {
          activityName: `Problem Bingo – ${topic}`,
          activityType: 'bingo',
          grade: req.grade,
          subject: req.subject,
          lesson: topic,
          duration: dur,
          difficulty: req.difficulty,
          groupType: req.groupType,
          learningObjective: `Solve concrete ${topic} problems in a competitive format`,
          materials: ['Printed bingo cards', 'Cover chips', 'Timer'],
          teacherPreparation: 'Print cards with numeric answers. Call problems in order.',
          teacherNotes: ['Discuss each solution after calling', 'Play two rounds if time allows'],
          answerKey: bingoItems.map((item, i) => `Problem ${i + 1}: ${item.answer}`),
          printables: ['Bingo cards', 'Teacher problem list'],
          assessment: 'Watch solution accuracy and speed.',
          extensionChallenge: 'Ask the winner to explain two solutions from their card',
          slides: [
            { slideNumber: 1, type: 'intro', title: '🎱 Problem Bingo', content: `${topic} Bingo!\nEach card has answers.\nSolve the called problem, cover the matching result.\nFirst complete row wins!`, durationSeconds: 0 },
            ...calls,
            { slideNumber: calls.length + 2, type: 'summary', title: '🎉 Round Complete!', content: `Well done!\nWe practiced real ${topic} problems.`, durationSeconds: 0 },
          ],
        };
      }
      return {
        activityName: `Math Bingo – ${topic}`,
        activityType: 'bingo',
        grade: req.grade,
        subject: req.subject,
        lesson: topic,
        duration: dur,
        difficulty: req.difficulty,
        groupType: req.groupType,
        learningObjective: `Review key vocabulary and definitions of ${topic} in a competitive, fun format`,
        materials: ['Printed bingo cards (one per student, each unique)', 'Small chips or paper scraps for covering squares', 'Timer'],
        teacherPreparation: 'Print unique 5×5 bingo cards for each student. Prepare a caller list of terms and definitions.',
        teacherNotes: ['Discuss answers after the game to reinforce learning', 'Play two rounds with swapped cards for deeper review'],
        answerKey: [`Term 1: definition of ${topic}`, `Term 2: property of ${topic}`, `Term 3: application of ${topic}`],
        printables: ['5×5 Bingo cards (unique per student)', "Teacher's caller list"],
        assessment: 'Observe recognition speed and accuracy. Note students who struggle to find terms.',
        extensionChallenge: `Ask the winner to explain 3 terms from their card in their own words`,
        slides: [
          { slideNumber: 1, type: 'intro', title: '🎱 Vocabulary Bingo', content: `Welcome to ${topic} Bingo!\nEach card has a 5×5 grid of terms.\nWhen I call a clue, cover the matching term.\nFirst to complete a row, column, or diagonal shouts BINGO!`, durationSeconds: 0 },
          { slideNumber: 2, type: 'bingo-call', title: 'Call 1', content: `Definition: The core concept at the heart of ${topic}`, hint: `Think about the definition of ${topic}`, answer: 'Term 1', durationSeconds: 30, teacher: { expectedAnswer: `The key term from the ${topic} unit`, teachingTips: 'Give students 20-30 seconds to scan their cards', suggestedQuestions: ['Do you remember this term from the lesson?'] } },
          { slideNumber: 3, type: 'bingo-call', title: 'Call 2', content: `Property: ${topic} is used when…`, hint: 'Think about when we apply this concept', answer: 'Term 2', durationSeconds: 30, teacher: { expectedAnswer: `A direct application from the ${topic} unit`, teachingTips: 'Remind students of the textbook example' } },
          { slideNumber: 4, type: 'bingo-call', title: 'Call 3', content: `Rule: In ${topic}, when … the result is…`, hint: 'Recall the main rules', answer: 'Term 3', durationSeconds: 30, teacher: { expectedAnswer: `The rule linked to ${topic}`, teachingTips: 'Connect the clue to the solution steps we studied' } },
          { slideNumber: 5, type: 'bingo-call', title: 'Call 4', content: `Example: Name a real-world application of a concept from ${topic}`, hint: 'Think of everyday applications', answer: 'Term 4', durationSeconds: 30, teacher: { expectedAnswer: `A real-world example of ${topic}`, teachingTips: 'Accept multiple terms if the reasoning is sound' } },
          { slideNumber: 6, type: 'bingo-call', title: 'Call 5', content: `Formula: The mathematical expression associated with ${topic} is…`, hint: 'Recall the formulas from our unit', answer: 'Term 5', durationSeconds: 30, teacher: { expectedAnswer: `The formula linked to ${topic}`, teachingTips: 'Display the formula after calling to confirm' } },
          { slideNumber: 7, type: 'bingo-call', title: 'Call 6', content: `What is the main difference between the two key concepts in ${topic}?`, hint: 'Compare the two concepts', answer: 'Term 6', durationSeconds: 30, teacher: { expectedAnswer: `The distinction between the two concepts in ${topic}`, teachingTips: 'Push students toward critical thinking here' } },
          { slideNumber: 8, type: 'bingo-call', title: 'Call 7', content: `Which property of ${topic} applies to this situation: …?`, hint: 'Review your list of properties', answer: 'Term 7', durationSeconds: 30, teacher: { expectedAnswer: `The appropriate property from ${topic}`, teachingTips: 'Give an extra example if students seem stuck' } },
          { slideNumber: 9, type: 'bingo-call', title: 'Call 8', content: `The unit used to measure a quantity related to ${topic} is…`, hint: 'Think about units of measurement', answer: 'Term 8', durationSeconds: 30, teacher: { expectedAnswer: `The measurement unit related to ${topic}`, teachingTips: 'Remind students of the units table' } },
          { slideNumber: 10, type: 'summary', title: '🎉 Round Complete!', content: `Well done everyone!\nWe reviewed key vocabulary from ${topic}.\n\nDiscuss with a partner:\n• Which term was hardest to remember?\n• Which term would you like to revisit?`, durationSeconds: 0 },
        ],
      };
    }

    // ── Relay Race ─────────────────────────────────────────────────────────────
    if (actType === 'relay') {
      if (isAr) {
        if (math && relayItems.length >= 4) {
          return {
            activityName: `سباق التتابع – ${topic}`,
            activityType: 'relay',
            grade: req.grade,
            subject: req.subject,
            lesson: topic,
            duration: dur,
            difficulty: req.difficulty,
            groupType: req.groupType,
            learningObjective: `حل أربع مسائل محددة في ${topic} ضمن فرق تنافسية`,
            materials: ['السبورة', 'أوراق التتابع المطبوعة', 'مؤقت', 'أقلام ملونة'],
            teacherPreparation: 'قسّم الطلبة إلى فرق. كل فرد يحل مسألة واحدة ثم يمرّر للالتالي.',
            teacherNotes: ['تحقق من توازن الفرق', 'شجّع التحقق قبل التمرير'],
            answerKey: relayItems.map((item, i) => `المسألة ${i + 1}: ${item.answer}`),
            printables: ['أوراق التتابع', 'لوحة النتائج'],
            assessment: 'قيّم صحة إجابات المسائل الأربع وسرعة الإنجاز.',
            extensionChallenge: 'اطلب من الفريق الفائز صياغة مسألة خامسة للفريق الآخر',
            slides: [
              { slideNumber: 1, type: 'intro', title: '🏃 سباق التتابع', content: `سباق مسائل ${topic}!\nكل فريق يحل 4 مسائل متتالية.\nالفريق الأسرع بإجابات صحيحة يفوز.`, durationSeconds: 0 },
              ...relayItems.map((item, i) => ({
                slideNumber: i + 2,
                type: 'relay-problem' as const,
                title: `المسألة ${i + 1} من 4`,
                content: item.text,
                hint: 'بيّن خطواتك قبل التمرير',
                answer: item.answer,
                durationSeconds: slideDuration,
                teacher: {
                  expectedAnswer: item.answer,
                  teachingTips: 'تأكد أن الفريق يكتب الناتج بوضوح',
                  suggestedQuestions: ['ما خطوتك الأولى؟'],
                },
              })),
              { slideNumber: 6, type: 'summary', title: '🎉 اكتملت السلسلة!', content: `أحسنتم!\nحللتم اليوم مسائل ${topic} الحقيقية.\nتحقق دائمًا قبل التمرير.`, durationSeconds: 0 },
            ],
          };
        }
        return {
          activityName: `سباق التتابع – ${topic}`,
          activityType: 'relay',
          grade: req.grade,
          subject: req.subject,
          lesson: topic,
          duration: dur,
          difficulty: req.difficulty,
          groupType: req.groupType,
          learningObjective: `تطبيق مهارات ${topic} في سلسلة من المسائل المتصلة ضمن فرق تنافسية`,
          materials: ['السبورة', 'أوراق التتابع المطبوعة', 'مؤقت', 'أقلام ملونة (لون لكل فريق)'],
          teacherPreparation: 'قسّم الطلبة إلى فرق من 4-5 أفراد. اطبع ورقة تتابع لكل فريق. اشرح آلية التمرير: كل طالب يحل مسألة ويمرر الإجابة للتالي.',
          teacherNotes: ['تحقق أن الفرق متوازنة المستوى', 'شجّع التحقق من الإجابة قبل التمرير'],
          answerKey: [
            'المسألة 1: الإجابة الأولى (تُمرَّر للمسألة 2)',
            'المسألة 2: استخدم إجابة 1 + خطوة جديدة',
            'المسألة 3: استخدم إجابة 2 + خطوة جديدة',
            'المسألة 4: الإجابة النهائية للتتابع',
          ],
          printables: ['أوراق التتابع (نسخة لكل فريق)', 'لوحة النتائج'],
          assessment: 'قيّم صحة الإجابة النهائية وسرعة إنجاز التتابع. ناقش أين حدثت الأخطاء في السلسلة.',
          extensionChallenge: `اطلب من الفريق الفائز تصميم سلسلة تتابع جديدة لفريق آخر`,
          slides: [
            { slideNumber: 1, type: 'intro', title: '🏃 سباق التتابع', content: `سباق ${topic} التتابعي!\nكل فريق يحل سلسلة من 4 مسائل متصلة.\nإجابة كل مسألة هي المدخل للمسألة التالية.\nالفريق الذي ينتهي أولاً بإجابة صحيحة يفوز!`, durationSeconds: 0 },
            {
              slideNumber: 2, type: 'relay-problem', title: 'المسألة 1 من 4',
              content: `احسب القيمة الأولى:\nطبّق ${topic} على المعطيات التالية وأوجد (أ).\n\nمعطيات: حدّدها من الكتاب المدرسي`,
              hint: 'ابدأ بتحديد المعطيات وطبّق الخطوة الأولى',
              answer: 'أ = القيمة الأولى',
              durationSeconds: slideDuration,
              teacher: { expectedAnswer: `القيمة الأولى (أ) من تطبيق ${topic}`, commonMisconceptions: 'قد يخطئ الطلبة في تحديد المعطيات', teachingTips: 'تأكد أن كل فريق يكتب إجابته بوضوح قبل التمرير', suggestedQuestions: ['ما المعطى الذي تستخدمه في الخطوة الأولى؟'] },
            },
            {
              slideNumber: 3, type: 'relay-problem', title: 'المسألة 2 من 4',
              content: `استخدم (أ) من المسألة 1:\nالآن طبّق ${topic} مرة أخرى مع (أ) لإيجاد (ب).`,
              hint: 'استبدل (أ) في المعادلة الجديدة',
              answer: 'ب = القيمة الثانية',
              durationSeconds: slideDuration,
              teacher: { expectedAnswer: `القيمة الثانية (ب) باستخدام نتيجة (أ)`, commonMisconceptions: 'استخدام قيمة خاطئة من المسألة السابقة', teachingTips: 'اطلب من الفرق التحقق من (أ) قبل الانتقال' },
            },
            {
              slideNumber: 4, type: 'relay-problem', title: 'المسألة 3 من 4',
              content: `استخدم (ب) من المسألة 2:\nطبّق خاصية ${topic} الثانية مع (ب) لإيجاد (ج).`,
              hint: 'تذكّر الخاصية الثانية التي درسناها',
              answer: 'ج = القيمة الثالثة',
              durationSeconds: slideDuration,
              teacher: { expectedAnswer: `القيمة الثالثة (ج) باستخدام نتيجة (ب)`, commonMisconceptions: 'الخلط بين الخصائص المختلفة', teachingTips: 'ذكّر بالفرق بين الخاصيتين إذا لزم' },
            },
            {
              slideNumber: 5, type: 'relay-problem', title: 'المسألة الأخيرة 4 من 4',
              content: `المسألة النهائية!\nاستخدم (ج) من المسألة 3:\nطبّق ${topic} بالكامل لإيجاد الإجابة النهائية (د).`,
              hint: 'وحّد كل نتائجك لإيجاد الحل الكامل',
              answer: 'د = الإجابة النهائية',
              durationSeconds: slideDuration,
              teacher: { expectedAnswer: `الإجابة النهائية (د) لسلسلة التتابع`, commonMisconceptions: 'أخطاء التراكم من المسائل السابقة', teachingTips: 'ناقش مع الصف كيف تراكمت الأخطاء في السلسلة', suggestedQuestions: ['كيف أثّرت الخطأ في المسألة 1 على النتيجة النهائية؟'] },
            },
            { slideNumber: 6, type: 'summary', title: '🎉 اكتملت السلسلة!', content: `أحسنتم!\nاليوم طبّقتم ${topic} في سلسلة متكاملة.\n\nالدرس المهم:\n• كل خطوة تبني على السابقة\n• الدقة في البداية تضمن صحة النهاية\n• تحقق دائمًا قبل التمرير`, durationSeconds: 0 },
          ],
        };
      }
      return {
        activityName: `Relay Race – ${topic}`,
        activityType: 'relay',
        grade: req.grade,
        subject: req.subject,
        lesson: topic,
        duration: dur,
        difficulty: req.difficulty,
        groupType: req.groupType,
        learningObjective: `Apply ${topic} skills in a chain of connected problems within competing teams`,
        materials: ['Whiteboard', 'Printed relay sheets (one per team)', 'Timer', 'Coloured markers (one per team)'],
        teacherPreparation: 'Divide students into teams of 4-5. Print a relay sheet for each team. Explain the relay rule: each student solves a problem and passes their answer to the next.',
        teacherNotes: ['Balance teams by ability level', 'Encourage students to verify their answer before passing'],
        answerKey: [
          'Problem 1: First answer (passed to problem 2)',
          'Problem 2: Use answer 1 + a new step',
          'Problem 3: Use answer 2 + a new step',
          'Problem 4: Final answer for the relay chain',
        ],
        printables: ['Relay worksheets (one per team)', 'Scoreboard'],
        assessment: 'Evaluate the correctness of the final answer and completion speed. Discuss where errors entered the chain.',
        extensionChallenge: `Challenge the winning team to design their own relay chain for another team to solve`,
        slides: [
          { slideNumber: 1, type: 'intro', title: '🏃 Relay Race', content: `${topic} Relay Race!\nEach team solves a chain of 4 connected problems.\nYour answer to each problem feeds the next one.\nThe first team to finish with the correct final answer wins!`, durationSeconds: 0 },
          {
            slideNumber: 2, type: 'relay-problem', title: 'Problem 1 of 4',
            content: `Find the first value:\nApply ${topic} to the given data and find (a).\n\nData: see your printed relay sheet`,
            hint: 'Start by identifying the given data and apply the first step',
            answer: 'a = first value',
            durationSeconds: slideDuration,
            teacher: { expectedAnswer: `First value (a) from applying ${topic}`, commonMisconceptions: 'Students may misread the given data', teachingTips: 'Make sure each team writes their answer clearly before passing', suggestedQuestions: ['Which piece of data do you use in the first step?'] },
          },
          {
            slideNumber: 3, type: 'relay-problem', title: 'Problem 2 of 4',
            content: `Use (a) from Problem 1:\nNow apply ${topic} again with (a) to find (b).`,
            hint: 'Substitute (a) into the new expression',
            answer: 'b = second value',
            durationSeconds: slideDuration,
            teacher: { expectedAnswer: `Second value (b) using the result of (a)`, commonMisconceptions: 'Using a wrong value carried from the previous problem', teachingTips: 'Ask teams to double-check (a) before moving on' },
          },
          {
            slideNumber: 4, type: 'relay-problem', title: 'Problem 3 of 4',
            content: `Use (b) from Problem 2:\nApply the second property of ${topic} with (b) to find (c).`,
            hint: 'Recall the second property we studied',
            answer: 'c = third value',
            durationSeconds: slideDuration,
            teacher: { expectedAnswer: `Third value (c) using the result of (b)`, commonMisconceptions: 'Confusing the two main properties', teachingTips: 'Remind students of the distinction if needed' },
          },
          {
            slideNumber: 5, type: 'relay-problem', title: 'Final Problem 4 of 4',
            content: `FINAL PROBLEM!\nUse (c) from Problem 3:\nApply the full ${topic} process to find the final answer (d).`,
            hint: 'Combine all your results to reach the complete solution',
            answer: 'd = final answer',
            durationSeconds: slideDuration,
            teacher: { expectedAnswer: `Final answer (d) for the relay chain`, commonMisconceptions: 'Accumulated errors from earlier problems', teachingTips: 'Discuss with the class how early errors propagated through the chain', suggestedQuestions: ['How did an error in Problem 1 affect the final answer?'] },
          },
          { slideNumber: 6, type: 'summary', title: '🎉 Chain Complete!', content: `Outstanding!\nToday you applied ${topic} across a full connected chain.\n\nKey takeaways:\n• Each step builds on the previous one\n• Accuracy early guarantees a correct final answer\n• Always verify before passing`, durationSeconds: 0 },
        ],
      };
    }

    // ── Error Detective ────────────────────────────────────────────────────────
    if (actType === 'error-detective') {
      if (isAr) {
        return {
          activityName: `المحقق الرياضي – ${topic}`,
          activityType: 'error-detective',
          grade: req.grade, subject: req.subject, lesson: topic, duration: dur,
          difficulty: req.difficulty, groupType: req.groupType,
          learningObjective: `تحديد الأخطاء الشائعة في حل مسائل ${topic} وتصحيحها بمنهجية`,
          materials: ['السبورة', 'بطاقات الحلول الخاطئة المطبوعة', 'أقلام تصحيح حمراء'],
          teacherPreparation: 'اطبع 3 حلول خاطئة مسبقًا. اطلب من الطلبة العمل في ثنائيات.',
          teacherNotes: ['ناقش سبب الخطأ وليس فقط الإجابة الصحيحة', 'استخدم أخطاء حقيقية من اختبارات سابقة'],
          answerKey: ['الخطأ 1: إشارة سالبة مفقودة', 'الخطأ 2: قسمة على المتغير بدلاً من إخراجه', 'الخطأ 3: نسيان الجذر السالب'],
          printables: ['بطاقات الحلول الخاطئة', 'نموذج التقرير التحقيقي'],
          assessment: 'قيّم قدرة الطلبة على تحديد الخطأ وشرح سببه وتقديم الحل الصحيح.',
          extensionChallenge: `اطلب من الطلبة تصميم خطأ متعمد في حل ${topic} وتبادله مع مجموعة أخرى.`,
          slides: [
            { slideNumber: 1, type: 'intro', title: '🔍 المحقق الرياضي', content: `مهمتك: اكشف الخطأ في الحلول التالية!\nكل حل يحتوي على خطأ واحد على الأقل.\nحدّد الخطأ، اشرح سببه، وقدّم الحل الصحيح.\n\nعمل ثنائي – دقيقتان لكل بطاقة`, durationSeconds: 0 },
            {
              slideNumber: 2, type: 'challenge',
              title: '🕵️ الجريمة 1 – أوجد الخطأ',
              content: `الطالب كتب هذا الحل:\n\nحل معادلة: x² - 9 = 0\nx² = 9\nx = 3\n\n❓ أين الخطأ؟`,
              hint: 'هل هناك حالتان لـ√9 ؟',
              answer: 'الخطأ: نسيان الجذر السالب\nالصحيح: x = 3 أو x = -3',
              durationSeconds: slideDuration,
              teacher: { expectedAnswer: 'نسيان الجذر السالب ± 3', commonMisconceptions: 'الطلبة يعتقدون أن الجذر التربيعي له قيمة موجبة فقط', teachingTips: 'ذكّر: √9 = ±3 دائمًا عند حل المعادلات', suggestedQuestions: ['ما عدد حلول المعادلة التربيعية؟', 'متى تكون الحلول كلاهما موجبة؟'] },
            },
            { slideNumber: 3, type: 'reveal', title: '✅ الحل الصحيح', content: 'الخطأ: أخذ الجذر الموجب فقط\n\nالحل الكامل:\nx² = 9\nx = ±3\n\nإذن: x = 3 أو x = -3\n\n🏅 نقطة لمن اكتشف الخطأ!', durationSeconds: 0 },
            {
              slideNumber: 4, type: 'challenge',
              title: '🕵️ الجريمة 2 – أوجد الخطأ',
              content: `الطالب كتب هذا الحل:\n\nحل معادلة: 3x² - 6x = 0\n3x² = 6x\nx = 2\n\n❓ أين الخطأ؟`,
              hint: 'ماذا يحدث عند القسمة على المتغير؟',
              answer: 'الخطأ: القسمة على (x) تُفقد الحل x = 0\nالصحيح: x(3x - 6) = 0، إذن x = 0 أو x = 2',
              durationSeconds: slideDuration,
              teacher: { expectedAnswer: 'قسمة طرفي المعادلة على (x) تُضيّع الحل x = 0', commonMisconceptions: 'الطلبة يقسمون على المتغير ظنًا أنه مبسّط', teachingTips: 'القاعدة الذهبية: لا تقسم على متغير، بل أخرجه عاملاً', suggestedQuestions: ['لماذا لا يجوز القسمة على x؟', 'كيف تتحقق أن x = 0 حل صحيح؟'] },
            },
            { slideNumber: 5, type: 'reveal', title: '✅ الحل الصحيح', content: 'الخطأ: القسمة على (x) تُفقد الحل الثاني\n\nالطريقة الصحيحة:\n3x² - 6x = 0\nx(3x - 6) = 0\nx = 0  أو  3x - 6 = 0\nx = 0  أو  x = 2\n\n⚠️ لا تقسم أبدًا على متغير!', durationSeconds: 0 },
            {
              slideNumber: 6, type: 'challenge',
              title: '🕵️ الجريمة 3 – أوجد الخطأ',
              content: `الطالب كتب هذا الحل:\n\nحل معادلة: x² + 4x + 4 = 0\n(x + 4)(x + 1) = 0\nx = -4 أو x = -1\n\n❓ أين الخطأ؟`,
              hint: 'ما الأعداد التي حاصل ضربها 4 ومجموعها 4؟',
              answer: 'الخطأ: التحليل خاطئ\nالصحيح: (x + 2)² = 0، إذن x = -2 (جذر مزدوج)',
              durationSeconds: slideDuration,
              teacher: { expectedAnswer: '(x + 2)(x + 2) = 0 وليس (x + 4)(x + 1)', commonMisconceptions: 'اختيار عاملين عشوائيين بدون التحقق', teachingTips: 'تحقق دائمًا: 2 × 2 = 4 و 2 + 2 = 4 ✓', suggestedQuestions: ['ما الفرق بين هذه المعادلة والسابقة؟', 'ما معنى الجذر المزدوج هندسيًا؟'] },
            },
            { slideNumber: 7, type: 'reveal', title: '✅ الحل الصحيح', content: 'الخطأ: التحليل غير صحيح\n\nالحل الصحيح:\nx² + 4x + 4 = 0\n(x + 2)² = 0\nx + 2 = 0\nx = -2  (جذر مزدوج)\n\n🔑 تذكّر: المربع التام = جذر مزدوج', durationSeconds: 0 },
            { slideNumber: 8, type: 'summary', title: '🏆 التحقيق اكتمل!', content: `أحسنتم يا محققون!\n\nالأخطاء الشائعة التي اكتشفناها اليوم في ${topic}:\n\n1️⃣ نسيان الجذر السالب\n2️⃣ القسمة على المتغير\n3️⃣ التحليل الخاطئ\n\n💡 هذه الأخطاء تظهر كثيرًا في الامتحانات — تجنّبها!`, durationSeconds: 0 },
          ],
        };
      }
      return {
        activityName: `Error Detective – ${topic}`,
        activityType: 'error-detective',
        grade: req.grade, subject: req.subject, lesson: topic, duration: dur,
        difficulty: req.difficulty, groupType: req.groupType,
        learningObjective: `Identify and correct common mistakes in ${topic} problems through analytical thinking`,
        materials: ['Whiteboard', 'Printed error cards', 'Red correction pens'],
        teacherPreparation: 'Print 3 worked solutions with deliberate errors. Students work in pairs.',
        teacherNotes: ['Discuss WHY the error occurred, not just what the correct answer is', 'Use real errors from previous tests when possible'],
        answerKey: ['Error 1: Missing negative root', 'Error 2: Dividing by variable loses a solution', 'Error 3: Incorrect factoring'],
        printables: ['Error cards (one set per pair)', 'Investigation report template'],
        assessment: 'Assess whether students can identify the error, explain its cause, and provide the correct solution.',
        extensionChallenge: `Ask students to deliberately introduce an error into a ${topic} solution and swap with another pair to solve.`,
        slides: [
          { slideNumber: 1, type: 'intro', title: '🔍 Error Detective', content: `Your mission: spot the mistake in each worked solution!\nEvery solution contains at least one error.\nIdentify the error, explain why it is wrong, and write the correct solution.\n\nWork in pairs — 2 minutes per card`, durationSeconds: 0 },
          {
            slideNumber: 2, type: 'challenge',
            title: '🕵️ Case 1 – Find the Error',
            content: `A student wrote this solution:\n\nSolve: x² − 9 = 0\nx² = 9\nx = 3\n\n❓ Where is the error?`,
            hint: 'Are there two possible values for √9?',
            answer: 'Error: forgot the negative root\nCorrect: x = 3 or x = −3',
            durationSeconds: slideDuration,
            teacher: { expectedAnswer: 'Missing the negative root ±3', commonMisconceptions: 'Students assume the square root only yields a positive value', teachingTips: 'Reinforce: √9 = ±3 when solving equations', suggestedQuestions: ['How many solutions does a quadratic equation have?', 'When are both roots positive?'] },
          },
          { slideNumber: 3, type: 'reveal', title: '✅ Correct Solution', content: 'Error: taking only the positive root\n\nFull solution:\nx² = 9\nx = ±3\n\nSo: x = 3 or x = −3\n\n🏅 Point to whoever caught the error!', durationSeconds: 0 },
          {
            slideNumber: 4, type: 'challenge',
            title: '🕵️ Case 2 – Find the Error',
            content: `A student wrote this solution:\n\nSolve: 3x² − 6x = 0\n3x² = 6x\nx = 2\n\n❓ Where is the error?`,
            hint: 'What happens when you divide both sides by the variable?',
            answer: 'Error: dividing by x loses the solution x = 0\nCorrect: x(3x − 6) = 0, so x = 0 or x = 2',
            durationSeconds: slideDuration,
            teacher: { expectedAnswer: 'Dividing both sides by x eliminates x = 0', commonMisconceptions: 'Students divide by the variable as if it were a constant', teachingTips: 'Golden rule: never divide by a variable — factor it out instead', suggestedQuestions: ['Why can\'t we divide both sides by x?', 'How do you verify x = 0 is a valid solution?'] },
          },
          { slideNumber: 5, type: 'reveal', title: '✅ Correct Solution', content: 'Error: dividing by x loses one solution\n\nCorrect method:\n3x² − 6x = 0\nx(3x − 6) = 0\nx = 0  or  3x − 6 = 0\nx = 0  or  x = 2\n\n⚠️ Never divide both sides by a variable!', durationSeconds: 0 },
          {
            slideNumber: 6, type: 'challenge',
            title: '🕵️ Case 3 – Find the Error',
            content: `A student wrote this solution:\n\nSolve: x² + 4x + 4 = 0\n(x + 4)(x + 1) = 0\nx = −4 or x = −1\n\n❓ Where is the error?`,
            hint: 'What two numbers multiply to 4 and add to 4?',
            answer: 'Error: incorrect factoring\nCorrect: (x + 2)² = 0, so x = −2 (double root)',
            durationSeconds: slideDuration,
            teacher: { expectedAnswer: '(x + 2)(x + 2) not (x + 4)(x + 1)', commonMisconceptions: 'Guessing factor pairs without checking', teachingTips: 'Always verify: 2 × 2 = 4 ✓ and 2 + 2 = 4 ✓', suggestedQuestions: ['How is this different from the previous equations?', 'What does a double root mean graphically?'] },
          },
          { slideNumber: 7, type: 'reveal', title: '✅ Correct Solution', content: 'Error: wrong factor pair\n\nCorrect solution:\nx² + 4x + 4 = 0\n(x + 2)² = 0\nx + 2 = 0\nx = −2  (double root)\n\n🔑 Perfect square → double root!', durationSeconds: 0 },
          { slideNumber: 8, type: 'summary', title: '🏆 Investigation Complete!', content: `Outstanding detectives!\n\nCommon ${topic} errors we uncovered today:\n\n1️⃣ Forgetting the negative root\n2️⃣ Dividing by a variable\n3️⃣ Incorrect factoring\n\n💡 These errors appear frequently in exams — now you know how to avoid them!`, durationSeconds: 0 },
        ],
      };
    }

    // ── Gallery Walk ────────────────────────────────────────────────────────────
    if (actType === 'gallery-walk') {
      if (isAr) {
        return {
          activityName: `جولة المعارض – ${topic}`,
          activityType: 'gallery-walk',
          grade: req.grade, subject: req.subject, lesson: topic, duration: dur,
          difficulty: req.difficulty, groupType: req.groupType,
          learningObjective: `استكشاف جوانب متعددة من ${topic} من خلال مناقشة جماعية في محطات دوّارة`,
          materials: ['5 أوراق كبيرة مثبّتة على الجدران', 'أقلام ملونة', 'ملصقات لاصقة'],
          teacherPreparation: 'اكتب مسألة مختلفة على كل ورقة كبيرة. رتّب المجموعات (4-5 أفراد). كل محطة: 3-4 دقائق.',
          teacherNotes: ['ابدأ المجموعات في محطات مختلفة لتجنب الازدحام', 'شجّع إضافة ملاحظات على ما كتبته المجموعات السابقة'],
          answerKey: ['محطة 1: حل المسألة الأولى', 'محطة 2: حل المسألة الثانية', 'محطة 3: تطبيق عملي', 'محطة 4: تحليل الخطأ', 'محطة 5: مسألة إبداعية'],
          printables: ['بطاقات المحطات (A3)', 'ورقة تتبع المجموعات'],
          assessment: 'راجع ما كتبته المجموعات على الأوراق. ناقش الإجابات المثيرة في الختام.',
          extensionChallenge: `اطلب من كل مجموعة إضافة محطة جديدة ومسألة خاصة بها.`,
          slides: [
            { slideNumber: 1, type: 'intro', title: '🖼️ جولة المعارض', content: `مرحبًا بكم في معرض ${topic}!\n\n5 محطات تعليمية حول الفصل.\nكل مجموعة تتنقل بين المحطات وتناقش المسألة.\nوقت كل محطة: 3-4 دقائق.\n\nاستعدوا — الجولة تبدأ الآن!`, durationSeconds: 0 },
            { slideNumber: 2, type: 'challenge', title: '📌 المحطة 1 – الأساس', content: `المسألة الأساسية:\nطبّق التعريف الأساسي لـ${topic} لحل هذه المسألة.\n\nاكتبوا حلّكم الجماعي على الورقة.\nأضيفوا: هل تتفقون مع المجموعة السابقة؟`, hint: 'ابدأ بتحديد ما يُطلب', answer: 'انظر إلى الورقة الكبيرة في المحطة', durationSeconds: slideDuration, teacher: { expectedAnswer: `تطبيق مباشر للتعريف الأساسي لـ${topic}`, teachingTips: 'تأكد أن المجموعات تكتب على الورقة وليس فقط تناقش شفهيًا' } },
            { slideNumber: 3, type: 'challenge', title: '📌 المحطة 2 – التطبيق', content: `مسألة تطبيقية:\nكيف يُستخدم ${topic} لحل هذا الموقف الحياتي؟\n\nناقش مع مجموعتك وسجّل خطوات الحل.\nما الفرق بين هذه المسألة والمحطة 1؟`, hint: `ابحث عن الرابط بين ${topic} والموقف الحياتي`, answer: 'انظر إلى الورقة الكبيرة في المحطة', durationSeconds: slideDuration, teacher: { expectedAnswer: `ربط ${topic} بسياق حياتي حقيقي`, teachingTips: 'شجّع المجموعات على ذكر أمثلة خاصة بهم' } },
            { slideNumber: 4, type: 'challenge', title: '📌 المحطة 3 – التحليل', content: `مسألة تحليلية:\nما أوجه التشابه والاختلاف بين مفهومين رئيسيين في ${topic}؟\n\nارسم مخطط فِن (Venn) على الورقة.\nأضف على الأقل 2 تشابه و2 اختلاف.`, hint: 'فكّر في التعريفات والخصائص', answer: 'انظر إلى الورقة الكبيرة في المحطة', durationSeconds: slideDuration, teacher: { expectedAnswer: `مقارنة المفاهيم الرئيسية في ${topic}`, teachingTips: 'ساعد المجموعات على بدء مخطط فِن إذا احتاجوا' } },
            { slideNumber: 5, type: 'challenge', title: '📌 المحطة 4 – التقييم', content: `مسألة تقييمية:\nهل الحل التالي صحيح أم خاطئ؟ اشرح لماذا.\n\nحل مقترح لمسألة في ${topic}:\n[انظر الورقة الكبيرة]\n\nقيّم الحل وصحّح أي خطأ.`, hint: 'تحقق خطوة بخطوة', answer: 'انظر إلى الورقة الكبيرة في المحطة', durationSeconds: slideDuration, teacher: { expectedAnswer: `تقييم نقدي لحل خاطئ في ${topic}`, teachingTips: 'تعمّد وضع خطأ شائع في الحل المقترح' } },
            { slideNumber: 6, type: 'challenge', title: '📌 المحطة 5 – الإبداع', content: `تحدي إبداعي:\nصمّم مسألتك الخاصة في ${topic}!\n\nاكتب مسألة جديدة وقدّم حلّها.\nستقرأ المجموعات الأخرى مسألتك!`, hint: 'اختر موقفًا حياتيًا مثيرًا للاهتمام', answer: 'المسائل الإبداعية تختلف لكل مجموعة', durationSeconds: slideDuration, teacher: { expectedAnswer: `مسألة إبداعية ذات صلة بـ${topic}`, teachingTips: 'اطلب من المجموعات قراءة مسائل بعضها في الختام' } },
            { slideNumber: 7, type: 'summary', title: '🎨 الجولة اكتملت!', content: `أحسنتم! زرتم جميع محطات معرض ${topic}.\n\nلنستعرض أبرز ما كتبتموه:\n• أجمل إجابة في المحطة 1؟\n• أكثر مسألة حياتية في المحطة 2؟\n• أفضل مسألة إبداعية في المحطة 5؟\n\nناقشوا معًا: ما أكثر ما تعلمتم؟`, durationSeconds: 0 },
          ],
        };
      }
      return {
        activityName: `Gallery Walk – ${topic}`,
        activityType: 'gallery-walk',
        grade: req.grade, subject: req.subject, lesson: topic, duration: dur,
        difficulty: req.difficulty, groupType: req.groupType,
        learningObjective: `Explore multiple dimensions of ${topic} through collaborative discussion at rotating stations`,
        materials: ['5 large sheets of paper posted on walls', 'Coloured markers', 'Sticky notes'],
        teacherPreparation: 'Write a different problem on each large sheet. Arrange groups of 4-5. Allow 3-4 minutes per station.',
        teacherNotes: ['Start groups at different stations to avoid crowding', 'Encourage adding comments to previous groups\' answers'],
        answerKey: ['Station 1: foundational problem solution', 'Station 2: applied problem solution', 'Station 3: analysis', 'Station 4: error evaluation', 'Station 5: creative design'],
        printables: ['Station cards (A3 format)', 'Group tracking sheet'],
        assessment: 'Review what groups wrote on the posters. Highlight interesting answers in the debrief.',
        extensionChallenge: `Ask each group to add a new station with their own original problem.`,
        slides: [
          { slideNumber: 1, type: 'intro', title: '🖼️ Gallery Walk', content: `Welcome to the ${topic} Gallery!\n\n5 learning stations around the room.\nEach group rotates and discusses the problem at each stop.\nTime per station: 3–4 minutes.\n\nGet ready — the gallery opens now!`, durationSeconds: 0 },
          { slideNumber: 2, type: 'challenge', title: '📌 Station 1 – Foundations', content: `Foundational problem:\nApply the core definition of ${topic} to solve this problem.\n\nWrite your group's solution on the poster.\nDo you agree with the previous group?`, hint: 'Start by identifying what is being asked', answer: 'See the large poster at this station', durationSeconds: slideDuration, teacher: { expectedAnswer: `Direct application of the core ${topic} definition`, teachingTips: 'Make sure groups write on the poster, not just discuss verbally' } },
          { slideNumber: 3, type: 'challenge', title: '📌 Station 2 – Application', content: `Applied problem:\nHow does ${topic} apply to this real-world scenario?\n\nDiscuss and record the solution steps.\nHow does this differ from Station 1?`, hint: `Find the link between ${topic} and the real-world context`, answer: 'See the large poster at this station', durationSeconds: slideDuration, teacher: { expectedAnswer: `Connecting ${topic} to a real-world context`, teachingTips: 'Encourage groups to cite their own examples' } },
          { slideNumber: 4, type: 'challenge', title: '📌 Station 3 – Analysis', content: `Analytical challenge:\nWhat are the similarities and differences between the two key concepts in ${topic}?\n\nDraw a Venn diagram on the poster.\nAdd at least 2 similarities and 2 differences.`, hint: 'Think about definitions and properties', answer: 'See the large poster at this station', durationSeconds: slideDuration, teacher: { expectedAnswer: `Comparing the main concepts within ${topic}`, teachingTips: 'Help groups start the Venn diagram if needed' } },
          { slideNumber: 5, type: 'challenge', title: '📌 Station 4 – Evaluate', content: `Evaluation challenge:\nIs the following solution correct or incorrect? Explain why.\n\nProposed solution for a ${topic} problem:\n[See the large poster]\n\nEvaluate the solution and correct any errors.`, hint: 'Check each step one by one', answer: 'See the large poster at this station', durationSeconds: slideDuration, teacher: { expectedAnswer: `Critical evaluation of a flawed ${topic} solution`, teachingTips: 'Deliberately include a common student error in the proposed solution' } },
          { slideNumber: 6, type: 'challenge', title: '📌 Station 5 – Create', content: `Creative challenge:\nDesign your own ${topic} problem!\n\nWrite a new problem and provide its solution.\nOther groups will read and solve your creation!`, hint: 'Choose an interesting real-world scenario', answer: 'Creative problems will vary per group', durationSeconds: slideDuration, teacher: { expectedAnswer: `A creative, contextually relevant ${topic} problem`, teachingTips: 'Ask groups to read each other\'s problems during the debrief' } },
          { slideNumber: 7, type: 'summary', title: '🎨 Gallery Walk Complete!', content: `Excellent! You visited all ${topic} stations.\n\nLet's review the highlights:\n• Best answer at Station 1?\n• Most creative real-world example at Station 2?\n• Best original problem at Station 5?\n\nDiscuss: What was your most important takeaway?`, durationSeconds: 0 },
        ],
      };
    }

    // ── Exit Ticket ─────────────────────────────────────────────────────────────
    if (actType === 'exit-ticket') {
      if (isAr) {
        return {
          activityName: `غلق الدرس – ${topic}`,
          activityType: 'exit-ticket',
          grade: req.grade, subject: req.subject, lesson: topic, duration: dur,
          difficulty: req.difficulty, groupType: req.groupType,
          learningObjective: `التحقق من مستوى فهم الطلبة لـ${topic} في نهاية الحصة`,
          materials: ['ورقة غلق الدرس المطبوعة (1 لكل طالب)', 'قلم'],
          teacherPreparation: 'اطبع ورقة غلق الدرس (3-4 أسئلة). خصّص 5-7 دقائق في نهاية الحصة.',
          teacherNotes: ['اجمع البطاقات عند الباب', 'راجعها قبل الحصة القادمة لتعديل خطة التدريس'],
          answerKey: ['السؤال 1: التعريف الأساسي', 'السؤال 2: التطبيق', 'السؤال 3: التفكير الناقد', 'السؤال 4: التقييم الذاتي'],
          printables: ['ورقة غلق الدرس (نسخة لكل طالب)'],
          assessment: 'افرز البطاقات إلى 3 مجموعات: فهم كامل / فهم جزئي / يحتاج دعمًا.',
          extensionChallenge: `استخدم نتائج البطاقة لتصميم نشاط علاجي في بداية الحصة القادمة.`,
          slides: [
            { slideNumber: 1, type: 'intro', title: '🎫 غلق الدرس', content: `الوقت المتبقي: ${dur} دقائق\n\nقبل أن تغادر الفصل اليوم،\nأثبت ما تعلمته عن ${topic}.\n\n3 أسئلة سريعة — عمل فردي\nاجمع ورقتك عند الباب عند انتهاء الوقت.`, durationSeconds: 0 },
            {
              slideNumber: 2, type: 'challenge',
              title: '❓ السؤال 1 – تذكّر',
              content: `في كلماتك الخاصة:\nعرّف المفهوم الرئيسي لـ${topic}.\n\n(جملة أو جملتان تكفيان)`,
              hint: 'فكّر في ما شرحه المعلم في بداية الحصة',
              answer: 'إجابة مرنة – يُقيَّم الفهم وليس الحفظ الحرفي',
              durationSeconds: Math.round(dur * 20),
              teacher: { expectedAnswer: `تعريف دقيق بكلمات الطالب لـ${topic}`, teachingTips: 'ابحث عن الفهم المفاهيمي وليس الحفظ', suggestedQuestions: ['هل يعكس التعريف الفكرة الأساسية؟'] },
            },
            {
              slideNumber: 3, type: 'challenge',
              title: '❓ السؤال 2 – تطبيق',
              content: `حل هذه المسألة القصيرة:\nطبّق ${topic} على مثال من الكتاب المدرسي.\n\n(خطوتان أو ثلاث خطوات)`,
              hint: 'استخدم الخطوات التي درسناها اليوم',
              answer: 'حل كامل مع خطوات واضحة',
              durationSeconds: Math.round(dur * 25),
              teacher: { expectedAnswer: `حل نموذجي لمسألة ${topic} بخطوات منهجية`, teachingTips: 'قيّم الطريقة وليس الإجابة النهائية فقط', suggestedQuestions: ['هل كانت الخطوات منطقية ومرتبة؟'] },
            },
            {
              slideNumber: 4, type: 'challenge',
              title: '❓ السؤال 3 – تفكير',
              content: `سؤال التفكير الناقد:\nمتى لا ينجح أسلوب ${topic} الذي درسناه اليوم؟\nأو: اذكر موقفًا حياتيًا يستخدم ${topic}.\n\n(جملتان أو أكثر)`,
              hint: 'فكّر في الحدود والاستثناءات',
              answer: 'إجابة مرنة – إجابات متعددة مقبولة',
              durationSeconds: Math.round(dur * 20),
              teacher: { expectedAnswer: `تفكير نقدي حول حدود وتطبيقات ${topic}`, teachingTips: 'هذا أصعب الأسئلة الثلاثة — توقع إجابات متنوعة' },
            },
            { slideNumber: 5, type: 'summary', title: '🎫 الوقت انتهى!', content: `ضع قلمك وسلّم ورقتك.\n\nشكرًا على عملك الجاد اليوم في ${topic}!\n\nسأراجع إجاباتكم قبل الحصة القادمة.\n\nإذا كان لديك سؤال، أنا هنا بعد الحصة.`, durationSeconds: 0 },
          ],
        };
      }
      return {
        activityName: `Exit Ticket – ${topic}`,
        activityType: 'exit-ticket',
        grade: req.grade, subject: req.subject, lesson: topic, duration: dur,
        difficulty: req.difficulty, groupType: req.groupType,
        learningObjective: `Check student understanding of ${topic} at the end of the lesson`,
        materials: ['Printed exit ticket (1 per student)', 'Pen'],
        teacherPreparation: 'Print the exit ticket (3-4 questions). Reserve 5-7 minutes at the end of the lesson.',
        teacherNotes: ['Collect tickets at the door', 'Review before the next lesson to adjust your teaching plan'],
        answerKey: ['Q1: Core definition', 'Q2: Application', 'Q3: Critical thinking', 'Q4: Self-assessment'],
        printables: ['Exit ticket (one per student)'],
        assessment: 'Sort tickets into 3 piles: full understanding / partial understanding / needs support.',
        extensionChallenge: `Use the ticket results to design a targeted warm-up for the next lesson.`,
        slides: [
          { slideNumber: 1, type: 'intro', title: '🎫 Exit Ticket', content: `Time remaining: ${dur} minutes\n\nBefore you leave today,\nshow me what you learned about ${topic}.\n\n3 quick questions — individual work\nPlace your paper face-down on my desk when done.`, durationSeconds: 0 },
          {
            slideNumber: 2, type: 'challenge',
            title: '❓ Question 1 – Recall',
            content: `In your own words:\nDefine the main concept of ${topic}.\n\n(One or two sentences is enough)`,
            hint: 'Think about what we covered at the start of the lesson',
            answer: 'Flexible answer — assess understanding, not word-for-word recall',
            durationSeconds: Math.round(dur * 20),
            teacher: { expectedAnswer: `An accurate student-worded definition of ${topic}`, teachingTips: 'Look for conceptual understanding, not memorised text', suggestedQuestions: ['Does the definition capture the core idea?'] },
          },
          {
            slideNumber: 3, type: 'challenge',
            title: '❓ Question 2 – Apply',
            content: `Solve this short problem:\nApply ${topic} to an example from the textbook.\n\n(Two or three steps)`,
            hint: 'Use the steps we practised today',
            answer: 'Full solution with clear steps',
            durationSeconds: Math.round(dur * 25),
            teacher: { expectedAnswer: `A model solution for a ${topic} problem with logical steps`, teachingTips: 'Assess the method, not only the final answer', suggestedQuestions: ['Were the steps logical and well-ordered?'] },
          },
          {
            slideNumber: 4, type: 'challenge',
            title: '❓ Question 3 – Think',
            content: `Critical thinking question:\nWhen does the ${topic} method we learned today NOT work?\nOR: Name a real-world situation that uses ${topic}.\n\n(Two or more sentences)`,
            hint: 'Think about limitations and exceptions',
            answer: 'Flexible answer — multiple acceptable responses',
            durationSeconds: Math.round(dur * 20),
            teacher: { expectedAnswer: `Critical thinking about the scope and applications of ${topic}`, teachingTips: 'This is the hardest of the three — expect diverse answers' },
          },
          { slideNumber: 5, type: 'summary', title: '🎫 Pens down!', content: `Please place your paper on the desk.\n\nThank you for your hard work on ${topic} today!\n\nI will review your tickets before our next lesson.\n\nIf you have a question, I am available after class.`, durationSeconds: 0 },
        ],
      };
    }

    // ── Escape Challenge (default) ─────────────────────────────────────────────
    if (isAr) {
      return {
        activityName: `تحدي الهروب – ${topic}`,
        activityType: 'escape-challenge',
        grade: req.grade,
        subject: req.subject,
        lesson: topic,
        duration: dur,
        difficulty: req.difficulty,
        groupType: req.groupType,
        learningObjective: `حل معادلات ${topic} بأساليب متنوعة ضمن فريق`,
        materials: ['السبورة', 'أوراق التحديات المطبوعة', 'مؤقت', 'أقلام ملونة'],
        teacherPreparation: 'اطبع بطاقات التحديات الخمسة مسبقًا. رتّب الطلبة في مجموعات من 3-4 أفراد. اكتب الأكواد على السبورة عند الانتهاء من كل تحدٍّ.',
        teacherNotes: ['راقب المجموعات وقدّم تلميحات إضافية عند الحاجة', 'شجّع الطلبة على مناقشة أساليب الحل المختلفة'],
        answerKey: [
          'التحدي 1: x = -3، x = -4',
          'التحدي 2: x = 2، x = 3',
          'التحدي 3: x = ±3',
          'التحدي 4: x = 0، x = 4',
          'التحدي 5: x = 2 (جذر مزدوج)',
        ],
        printables: ['بطاقات التحديات', 'مفتاح الإجابات', 'شهادات الإنجاز'],
        assessment: 'راقب دقة الحلول وسرعة الإنجاز. ناقش الأخطاء الشائعة مع الصف في الختام.',
        extensionChallenge: 'صمّم معادلة تربيعية خاصة بك بحيث يكون مجموع الجذرين 5 وحاصل ضربهما 6.',
        slides: [
          {
            slideNumber: 1, type: 'intro',
            title: '🔐 مهمتكم',
            content: 'فريقك محاصر في مختبر الرياضيات!\nعليكم حل 5 تحديات للهروب في غضون ' + dur + ' دقيقة.\nكل تحدٍّ صحيح يمنحكم كودًا سريًا.',
            durationSeconds: 0,
          },
          {
            slideNumber: 2, type: 'intro',
            title: '🧭 كيف نلعب؟',
            content: '• تعملون في مجموعات، ولكل مجموعة ورقة واحدة تسجّلون فيها الأرقام.\n• أمامكم 5 تحديات، لكل تحدٍّ وقت محدّد يظهر على الشاشة.\n• كل تحدٍّ تحلّونه حلًّا صحيحًا يكشف رقمًا سريًا واحدًا — اكتبوه فورًا بالترتيب.\n• لا تُدخلون الأرقام في أي مكان: الكود يُجمع على ورقتكم أنتم.\n• في النهاية تقرؤون الأرقام الخمسة بالترتيب نفسه، فيكتمل كود الهروب.',
            durationSeconds: 0,
          },
          {
            slideNumber: 3, type: 'challenge',
            title: 'التحدي 1 من 5',
            content: 'حلّ المعادلة:\nx² + 7x + 12 = 0',
            hint: 'حاول تحليل المعادلة: (x + ؟)(x + ؟) = 0',
            answer: 'x = -3، x = -4',
            unlockCode: '8',
            durationSeconds: slideDuration,
            teacher: {
              expectedAnswer: 'x² + 7x + 12 = (x + 3)(x + 4) = 0، إذن x = -3 أو x = -4',
              commonMisconceptions: 'قد ينسى الطلبة الإشارة السالبة عند كتابة الجذور',
              teachingTips: 'ذكّر الطلبة بأن حاصل ضرب العاملين = 12 ومجموعهما = 7',
              suggestedQuestions: ['ما العاملان اللذان حاصل ضربهما 12 ومجموعهما 7؟', 'كيف نتحقق من الإجابة؟'],
              differentiationTips: 'للطلبة المتقدمين: استخدم القانون العام للتحقق',
            },
          },
          {
            slideNumber: 4, type: 'reveal',
            title: '🔓 الكود 8 مفتوح!',
            content: 'أحسنتم! حصلتم على الكود الأول: 8\nسجّلوه في ورقتكم.',
            unlockCode: '8',
            durationSeconds: 0,
          },
          {
            slideNumber: 5, type: 'challenge',
            title: 'التحدي 2 من 5',
            content: 'حلّ المعادلة:\nx² - 5x + 6 = 0',
            hint: 'أوجد عددين حاصل ضربهما 6 ومجموعهما -5',
            answer: 'x = 2، x = 3',
            unlockCode: '4',
            durationSeconds: slideDuration,
            teacher: {
              expectedAnswer: '(x - 2)(x - 3) = 0، إذن x = 2 أو x = 3',
              commonMisconceptions: 'خلط الإشارات عند التحليل',
              teachingTips: 'اطلب من الطلبة رسم جدول بسيط للعاملين المحتملة',
              suggestedQuestions: ['ما علامة الجذرين هنا ولماذا؟'],
              differentiationTips: 'للطلبة الأقل تقدمًا: ارسم الدالة التربيعية وحدد نقاط التقاطع مع المحور السيني',
            },
          },
          {
            slideNumber: 6, type: 'reveal',
            title: '🔓 الكود 4 مفتوح!',
            content: 'رائع! الكود الثاني: 4',
            unlockCode: '4',
            durationSeconds: 0,
          },
          {
            slideNumber: 7, type: 'challenge',
            title: 'التحدي 3 من 5',
            content: 'حلّ المعادلة:\nx² - 9 = 0',
            hint: 'تذكّر قانون الفرق بين مربعين: أ² - ب² = (أ+ب)(أ-ب)',
            answer: 'x = 3، x = -3',
            unlockCode: '7',
            durationSeconds: slideDuration,
            teacher: {
              expectedAnswer: '(x-3)(x+3) = 0، إذن x = ±3',
              commonMisconceptions: 'نسيان الجذر السالب',
              teachingTips: 'وضّح أن ±3 تعني جذرين مختلفين',
              suggestedQuestions: ['لماذا توجد إجابتان؟', 'كيف نوثق الإجابة بشكل صحيح؟'],
              differentiationTips: 'يمكن حلّها أيضًا بإضافة 9 للطرفين ثم أخذ الجذر',
            },
          },
          {
            slideNumber: 8, type: 'reveal',
            title: '🔓 الكود 7 مفتوح!',
            content: 'ممتاز! الكود الثالث: 7',
            unlockCode: '7',
            durationSeconds: 0,
          },
          {
            slideNumber: 9, type: 'challenge',
            title: 'التحدي 4 من 5',
            content: 'حلّ المعادلة:\n2x² - 8x = 0',
            hint: 'أخرج العامل المشترك أولًا',
            answer: 'x = 0، x = 4',
            unlockCode: '3',
            durationSeconds: slideDuration,
            teacher: {
              expectedAnswer: '2x(x - 4) = 0، إذن x = 0 أو x = 4',
              commonMisconceptions: 'قسمة طرفي المعادلة على x وإهمال الحل x = 0',
              teachingTips: 'نبّه الطلبة إلى خطأ القسمة على المجهول',
              suggestedQuestions: ['لماذا لا يمكن القسمة على x مباشرةً؟'],
              differentiationTips: 'للمتقدمين: طبّق القانون العام وقارن النتائج',
            },
          },
          {
            slideNumber: 10, type: 'reveal',
            title: '🔓 الكود 3 مفتوح!',
            content: 'عظيم! الكود الرابع: 3',
            unlockCode: '3',
            durationSeconds: 0,
          },
          {
            slideNumber: 11, type: 'challenge',
            title: 'التحدي الأخير 5 من 5',
            content: 'التحدي النهائي!\nحلّ المعادلة:\nx² - 4x + 4 = 0',
            hint: 'هل هذا مربع كامل؟ (x - ؟)² = 0',
            answer: 'x = 2 (جذر مزدوج)',
            unlockCode: '6',
            durationSeconds: slideDuration,
            teacher: {
              expectedAnswer: '(x - 2)² = 0، إذن x = 2 (جذر مزدوج)',
              commonMisconceptions: 'توقع جذرين مختلفين دائمًا',
              teachingTips: 'اشرح مفهوم الجذر المزدوج وعلاقته بالمميّز = صفر',
              suggestedQuestions: ['ما قيمة المميّز في هذه المعادلة؟', 'ماذا يعني الجذر المزدوج هندسيًا؟'],
              differentiationTips: 'للمتقدمين: ارسم الدالة وتحقق من أن القطع المكافئ يلمس المحور السيني في نقطة واحدة',
            },
          },
          {
            slideNumber: 12, type: 'reveal',
            title: '🔓 الكود 6 مفتوح!',
            content: 'التحدي الأخير انتهى! الكود الخامس: 6',
            unlockCode: '6',
            durationSeconds: 0,
          },
          {
            slideNumber: 13, type: 'summary',
            title: '🎉 لقد هربتم!',
            content: 'أحسنتم! فريقكم نجح في الهروب!\nالكود الكامل: 8 – 4 – 7 – 3 – 6\n\nحللتم اليوم:\n• التحليل إلى عوامل\n• الفرق بين مربعين\n• إخراج العامل المشترك\n• المربع الكامل',
            durationSeconds: 0,
          },
        ],
      };
    }

    // English mock
    return {
      activityName: `Escape Challenge – ${topic}`,
      activityType: 'escape-challenge',
      grade: req.grade,
      subject: req.subject,
      lesson: topic,
      duration: dur,
      difficulty: req.difficulty,
      groupType: req.groupType,
      learningObjective: `Solve ${topic} equations using multiple techniques as a team`,
      materials: ['Whiteboard', 'Printed challenge cards', 'Timer', 'Coloured markers'],
      teacherPreparation: 'Print the five challenge cards in advance. Arrange students into groups of 3-4. Reveal each code on the board as groups complete each challenge.',
      teacherNotes: ['Monitor groups and provide extra hints if needed', 'Encourage discussion of different solution methods'],
      answerKey: [
        'Challenge 1: x = -3, x = -4',
        'Challenge 2: x = 2, x = 3',
        'Challenge 3: x = ±3',
        'Challenge 4: x = 0, x = 4',
        'Challenge 5: x = 2 (double root)',
      ],
      printables: ['Challenge cards', 'Answer key', 'Completion certificates'],
      assessment: 'Monitor solution accuracy and speed. Discuss common mistakes with the class at the end.',
      extensionChallenge: 'Design your own quadratic equation where the sum of roots is 5 and the product is 6.',
      slides: [
        {
          slideNumber: 1, type: 'intro',
          title: '🔐 Your Mission',
          content: 'Your team is trapped in the Math Lab!\nSolve 5 challenges to escape within ' + dur + ' minutes.\nEach correct answer unlocks a secret code.',
          durationSeconds: 0,
        },
        {
          slideNumber: 2, type: 'intro',
          title: '🧭 How to Play',
          content: '• Work in groups. One sheet per group — that is where the digits go.\n• There are 5 challenges, each with its own timer on screen.\n• Solve a challenge correctly and one secret digit is revealed — write it down straight away, in order.\n• There is nothing to type the digits into: the code is collected on your own sheet.\n• At the end, read your five digits back in the same order to complete the escape code.',
          durationSeconds: 0,
        },
        {
          slideNumber: 3, type: 'challenge',
          title: 'Challenge 1 of 5',
          content: 'Solve the equation:\nx² + 7x + 12 = 0',
          hint: 'Try factoring: (x + ?)(x + ?) = 0',
          answer: 'x = -3 and x = -4',
          unlockCode: '8',
          durationSeconds: slideDuration,
          teacher: {
            expectedAnswer: 'x² + 7x + 12 = (x + 3)(x + 4) = 0, so x = -3 or x = -4',
            commonMisconceptions: 'Students may forget the negative signs when writing the roots',
            teachingTips: 'Remind students: two numbers that multiply to 12 and add to 7',
            suggestedQuestions: ['What two numbers multiply to 12 and add to 7?', 'How do we verify the answer?'],
            differentiationTips: 'Advanced: use the quadratic formula to verify',
          },
        },
        {
          slideNumber: 4, type: 'reveal',
          title: '🔓 Code 8 Unlocked!',
          content: 'Great work! You got the first code: 8\nWrite it down on your sheet.',
          unlockCode: '8',
          durationSeconds: 0,
        },
        {
          slideNumber: 5, type: 'challenge',
          title: 'Challenge 2 of 5',
          content: 'Solve the equation:\nx² − 5x + 6 = 0',
          hint: 'Find two numbers with product 6 and sum −5',
          answer: 'x = 2 and x = 3',
          unlockCode: '4',
          durationSeconds: slideDuration,
          teacher: {
            expectedAnswer: '(x − 2)(x − 3) = 0, so x = 2 or x = 3',
            commonMisconceptions: 'Mixing up signs during factoring',
            teachingTips: 'Ask students to draw a quick factor table',
            suggestedQuestions: ['What is the sign of the roots and why?'],
            differentiationTips: 'For lower ability: graph the parabola and identify x-intercepts',
          },
        },
        {
          slideNumber: 6, type: 'reveal',
          title: '🔓 Code 4 Unlocked!',
          content: 'Excellent! Second code: 4',
          unlockCode: '4',
          durationSeconds: 0,
        },
        {
          slideNumber: 7, type: 'challenge',
          title: 'Challenge 3 of 5',
          content: 'Solve the equation:\nx² − 9 = 0',
          hint: 'Recall the difference of squares: a² − b² = (a+b)(a−b)',
          answer: 'x = 3 and x = −3',
          unlockCode: '7',
          durationSeconds: slideDuration,
          teacher: {
            expectedAnswer: '(x − 3)(x + 3) = 0, so x = ±3',
            commonMisconceptions: 'Forgetting the negative root',
            teachingTips: 'Emphasise that ±3 means two distinct solutions',
            suggestedQuestions: ['Why are there two answers?'],
            differentiationTips: 'Can also be solved by adding 9 to both sides, then taking the square root',
          },
        },
        {
          slideNumber: 8, type: 'reveal',
          title: '🔓 Code 7 Unlocked!',
          content: 'Brilliant! Third code: 7',
          unlockCode: '7',
          durationSeconds: 0,
        },
        {
          slideNumber: 9, type: 'challenge',
          title: 'Challenge 4 of 5',
          content: 'Solve the equation:\n2x² − 8x = 0',
          hint: 'Factor out the common term first',
          answer: 'x = 0 and x = 4',
          unlockCode: '3',
          durationSeconds: slideDuration,
          teacher: {
            expectedAnswer: '2x(x − 4) = 0, so x = 0 or x = 4',
            commonMisconceptions: 'Dividing both sides by x and losing x = 0',
            teachingTips: 'Warn students: never divide both sides by the variable',
            suggestedQuestions: ['Why can\'t we divide both sides by x?'],
            differentiationTips: 'Advanced: apply the quadratic formula and compare',
          },
        },
        {
          slideNumber: 10, type: 'reveal',
          title: '🔓 Code 3 Unlocked!',
          content: 'Amazing! Fourth code: 3',
          unlockCode: '3',
          durationSeconds: 0,
        },
        {
          slideNumber: 11, type: 'challenge',
          title: 'Final Challenge 5 of 5',
          content: 'FINAL CHALLENGE!\nSolve the equation:\nx² − 4x + 4 = 0',
          hint: 'Is this a perfect square? (x − ?)² = 0',
          answer: 'x = 2 (double root)',
          unlockCode: '6',
          durationSeconds: slideDuration,
          teacher: {
            expectedAnswer: '(x − 2)² = 0, so x = 2 (double root)',
            commonMisconceptions: 'Expecting two different roots every time',
            teachingTips: 'Explain the double root concept and its relation to discriminant = 0',
            suggestedQuestions: ['What is the discriminant here?', 'What does a double root mean graphically?'],
            differentiationTips: 'Advanced: sketch the parabola and verify it touches the x-axis at one point',
          },
        },
        {
          slideNumber: 12, type: 'reveal',
          title: '🔓 Code 6 Unlocked!',
          content: 'Last challenge solved! Fifth code: 6',
          unlockCode: '6',
          durationSeconds: 0,
        },
        {
          slideNumber: 13, type: 'summary',
          title: '🎉 You Escaped!',
          content: 'Outstanding! Your team escaped the Math Lab!\nFull code: 8 – 4 – 7 – 3 – 6\n\nToday you practised:\n• Factoring quadratics\n• Difference of squares\n• Common factor extraction\n• Perfect square trinomials',
          durationSeconds: 0,
        },
      ],
    };
  }

  async generateHomework(req: AIRequest): Promise<WorksheetOutput> {
    await this.delay();
    return freshOnRegenerate('homework', req, () => this.homeworkOnce(req), worksheetStems);
  }

  private async homeworkOnce(req: AIRequest): Promise<WorksheetOutput> {
    beginMathPracticeSession();
    const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
    const count = Math.min(30, Math.max(3, req.numQuestions ?? 5));
    const wide = offlineWideScope(req, lang, count);
    const kb = wide ? null : groundedKb(req.topic, lang, req.lessonId);
    const topic = req.topic;
    if (!wide) requireQuestionBank(topic, kb, req.subject);
    const estMinutes = 25;

    const workSpace = lang === 'ar'
      ? '\n\nمساحة العمل:\n_________________________________\n_________________________________\n_________________________________'
      : '\n\nWork space:\n_________________________________\n_________________________________\n_________________________________';

    // The number the teacher picked is the number of questions on the page. The
    // challenge and the reflection are two of them, so the independent practice
    // holds the rest — which for the picker's smallest value (5) is the three
    // this generator used to produce for EVERY value: asking for 15 got 5, and
    // the types ticked on the screen were ignored (always short answer).
    const total = count;
    const coreN = Math.max(1, total - 2);
    const picked = ((req.questionTypes as QType[] | undefined) ?? []).filter(Boolean);
    const coreTypes: QType[] = picked.length ? picked : ['short_answer'];

    // The level the teacher picked: practice at that tier, the challenge one above it.
    const level: DiffTier = req.difficulty === 'easy' || req.difficulty === 'hard' ? req.difficulty : 'medium';
    const stretch: DiffTier = level === 'easy' ? 'medium' : 'hard';

    const usedStems = new Set<string>();
    const core: WQ[] = [];
    const coreKey: WorksheetAnswerKeyItem[] = [];
    const coreKinds = new Set<QType>();
    let spent = false;
    bankOnly = questionBankPolicy.required;
    try {
      for (let i = 0; i < coreN; i++) {
        const type = coreTypes[i % coreTypes.length]!;
        const make = (tp: string, k: KBLesson | null, diff: DiffTier) => makeWorksheetQ(type, lang, tp, k, diff, req.subject);
        // A wide scope draws from slot i's lesson (falling to the next lesson
        // when that bank is spent for this type); a lesson from `topic` / `kb`.
        const drawn = (diff: DiffTier): WQ => {
          if (!wide) return make(topic, kb, diff);
          const { value, lesson } = wide.drawer.draw(i, type, l => make(l.topic, l.kb, diff));
          return { ...value, lessonId: lesson.id };
        };
        let q: WQ | null = null;
        for (let attempt = 0; attempt < 12; attempt++) {
          const candidate = drawn(level);
          const key = questionStemKey(candidate.text);
          if (!usedStems.has(key)) {
            usedStems.add(key);
            q = candidate;
            break;
          }
        }
        if (!q) q = drawn(level);
        // Room to write only where the answer is written; a choice is circled.
        const written = type !== 'multiple_choice' && type !== 'true_false';
        core.push({
          ...withoutSteps(q),
          text: written ? `${q.text}${workSpace}` : q.text,
          points: type === 'multiple_choice' ? 4 : type === 'true_false' ? 2 : type === 'fill_blank' ? 3 : 8,
        });
        coreKey.push({ num: coreKey.length + 1, answer: q.answer ?? '—', ...(q.steps ? { solution: q.steps } : {}) });
        coreKinds.add(type);
      }
    } catch (e) {
      // The lesson's bank ran out: the practice stays short, and the page says so.
      if (!(e instanceof BankSpentError)) throw e;
      spent = true;
    } finally {
      bankOnly = false;
    }
    if (core.length === 0) throw new NoQuestionBankError(topic);

    const challengeLesson = wide ? wide.drawer.lessonAt(coreN) : null;
    const cTopic = challengeLesson ? challengeLesson.topic : topic;
    const cKb = challengeLesson ? challengeLesson.kb : kb;
    const challengePractice = isMathContext(cTopic, cKb, req.subject)
      ? takeConcreteMath('short_answer', cTopic, cKb, stretch, lang, 12)
      : isChemContext(cTopic, cKb, req.subject)
        ? takeConcreteChem('short_answer', cTopic, cKb, stretch, lang, 12)
        : null;
    const challenge: WQ = challengePractice
      ? {
          text: lang === 'ar'
            ? `سؤال التحدي (اختياري لكن يُحتسب):\n${challengePractice.text}${workSpace}`
            : `Challenge question (optional but graded):\n${challengePractice.text}${workSpace}`,
          points: 12,
          answer: challengePractice.answer,
          ...(challengeLesson ? { lessonId: challengeLesson.id } : {}),
        }
      : lang === 'ar'
        ? {
            text: `سؤال التحدي (اختياري لكن يُحتسب):\nابتكر مسألة من حياتك اليومية ترتبط بـ«${topic}»، ثم حلّها موضّحًا كل خطوة. اشرح لماذا يصلح حلّك في المنزل دون مساعدة المعلم.${workSpace}`,
            points: 12,
            answer: 'مسألة أصلية منطقية + حل متدرج صحيح',
          }
        : {
            text: `Challenge question (optional but graded):\nInvent a real-life problem connected to “${topic}”, then solve it step by step. Explain how a student can finish it independently at home.${workSpace}`,
            points: 12,
            answer: 'Original sensible problem + correct stepped solution',
          };

    const reflection: WQ = lang === 'ar'
      ? {
          text: `تأمل قصير (٣–٤ جمل):\nما أصعب جزء في «${topic}» اليوم؟ وما الاستراتيجية التي ستستخدمها للمراجعة قبل الحصة القادمة؟`,
          points: 4,
          answer: 'تأمل صادق يذكر صعوبة محددة واستراتيجية مراجعة',
        }
      : {
          text: `Short reflection (3–4 sentences):\nWhat was the hardest part of “${topic}” today, and what strategy will you use to revise before next class?`,
          points: 4,
          answer: 'Honest reflection naming a specific difficulty and a revision strategy',
        };

    return {
      title: lang === 'ar'
        ? `واجب بيتي – ${topic}`
        : `Homework Assignment – ${topic}`,
      instructions: lang === 'ar'
        ? `تعليمات للطالب\n• أنجز هذا الواجب بمفردك في المنزل (بدون ورقة عمل صفية).\n• الوقت التقديري: حوالي ${estMinutes} دقيقة.\n• الموعد: الحصة القادمة.\n• ابدأ بالتمارين المستقلة، ثم حاول سؤال التحدي.\n• أظهر خطواتك — الجودة أهم من السرعة.`
        : `Student instructions\n• Complete this assignment independently at home (not an in-class worksheet).\n• Estimated time: about ${estMinutes} minutes.\n• Due: next class.\n• Start with the independent practice, then try the challenge.\n• Show your steps — clarity matters more than speed.`,
      sections: [
        {
          type: coreKinds.size === 1 ? [...coreKinds][0]! : 'mixed',
          title: lang === 'ar' ? '١) تدريب مستقل' : '1) Independent practice',
          questions: core,
        },
        {
          type: 'short_answer',
          title: lang === 'ar' ? '٢) سؤال التحدي' : '2) Challenge question',
          questions: [challenge],
        },
        {
          type: 'short_answer',
          title: lang === 'ar' ? '٣) تأمل سريع' : '3) Quick reflection',
          questions: [reflection],
        },
      ],
      answerKey: [
        ...coreKey,
        { num: core.length + 1, answer: challenge.answer ?? '—' },
        { num: core.length + 2, answer: reflection.answer ?? '—' },
      ],
      // The challenge and the reflection are two of the `total` questions the
      // picker promised, so they are two of the questions produced.
      ...(spent ? { shortfall: { requested: total, produced: core.length + 2 } } : {}),
    };
  }
}

export const aiService = new MockAIService();
// Legacy mock export kept for fallback use inside RemoteAIService
