/**
 * «خطة العلاج» — the pure half. No react-native import, so bare `node --test` loads it.
 *
 * Joins what the API says about THIS exam (weak objectives and who is under the line) with what the results screen already
 * holds (the rule-based recommendations, the wrong-answer tally) into one card model per objective. The screen, the print,
 * Word and text exports only draw it; this is the one place the buttons' targets and the wording are decided.
 *
 * The reteach lines are fixed teaching advice by recommendation kind (a recommendation carries a kind and numbers, no text)
 * plus up to two wrong-answer lines from the class tally. Nothing here writes maths: the stems are the exam's own questions
 * and the worksheet is the existing remedial generator. Design: docs/superpowers/specs/2026-12-26-remedial-plan-design.md.
 */
import type { ClassDistractors, Recommendation, RemedialPlanResponse } from './evaluations.ts';
import { arCountPhrase } from './arCount.ts';
import { arCountStudents } from './locales/counts.ts';
import { buildGapWarmupRequest, remedialWorksheetParams, resolveLessonPrepContext } from './lessonPrep.ts';
import { getObjectivesForBook } from './curriculumData.ts';
import { remedialFactsFor } from './remedialFacts.ts';
import { worksheetAction } from './studentRecord.ts';

/** Mirrors `RETEACH_PERCENT` in api-server `recommend.ts` (a test pins them together): below this, reteach from scratch. */
export const RETEACH_PERCENT = 30;
const MAX_PATTERN_LINES = 2;

type Lang = 'ar' | 'en';

export interface PatternParts { lead: string; choice: string | null; mid: string; stem: string }

export interface PlanCard {
  objectiveId: string;
  title: string;
  lessonTitle: string;
  percentLine: string;
  gapLine: string;
  names: { name: string; percent: string }[];
  reteach: string[];
  /**
   * The wrong-answer lines (`reteach.slice(1)`) in pieces, so a screen can set the exam's own choice and stem left-to-right
   * (Arabic-Indic digits next to operators scramble on web). `lead + choice + mid + stem` is exactly the reteach line.
   */
  patterns: PatternParts[];
  recheck: string;
  worksheet: { pathname: '/ai-tools/worksheet'; params: Record<string, string> } | null;
  canWarmup: boolean;
}

export interface PlanModel {
  title: string;
  examTitle: string;
  paperLine: string;
  leftOutLine: string;
  cards: PlanCard[];
  emptyLine: string;
  empty: boolean;
}

/**
 * «تحقق للمجموعة»: the existing new-exam screen, opened on this card's objective. Null (no button, the printed line
 * stands alone) when the card has nothing the screen can pre-fill: a `prior:` readiness id, an exam without a book, or an
 * objective that is not one of that book's. `classId` is left out when the exam has no class. Nothing is written here;
 * the check that results is class-wide, whoever is in that class sits it.
 */
export function recheckAction(
  card: Pick<PlanCard, 'objectiveId'>,
  evaluation: { bookId: string; classGroupId?: string | null },
  getObjectives: (bookId: string) => readonly { id: string }[] = getObjectivesForBook,
): { pathname: '/evaluations/new'; params: Record<string, string> } | null {
  if (!evaluation.bookId || card.objectiveId.startsWith('prior:')) return null;
  if (!getObjectives(evaluation.bookId).some(o => o.id === card.objectiveId)) return null;
  return {
    pathname: '/evaluations/new',
    params: {
      ...(evaluation.classGroupId ? { classId: evaluation.classGroupId } : {}),
      bookId: evaluation.bookId,
      objectiveId: card.objectiveId,
    },
  };
}

const L = (lang: Lang, ar: string, en: string) => (lang === 'ar' ? ar : en);

/** «من» takes the genitive, so a class of two is «طالبين», not arCountStudents' «طالبان». */
const arStudentsAfterMin = (n: number) => (n === 2 ? 'طالبين' : arCountStudents(n));
const enStudents = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;

function gapLine(below: number, total: number, lang: Lang): string {
  return lang === 'ar'
    ? `${arCountStudents(below)} من ${arStudentsAfterMin(total)} دون الخط`
    : `${below} of ${enStudents(total)} below the line`;
}

/** «ورقة واحدة» / «ورقتان» / «3 أوراق» / «11 ورقة», with the verb agreeing in the dual. */
function leftOutLine(n: number, lang: Lang): string {
  if (lang === 'en') {
    return n === 1
      ? '1 paper still being marked was not counted.'
      : `${n} papers still being marked were not counted.`;
  }
  if (n === 1) return 'ورقة واحدة لم تكتمل مراجعتها فلم تُحسب.';
  if (n === 2) return 'ورقتان لم تكتمل مراجعتهما فلم تُحسبا.';
  return `${arCountPhrase(n, 'ورقة', 'ورقتان', 'أوراق')} لم تكتمل مراجعتها فلم تُحسب.`;
}

function reteachLine(kind: 'review' | 'practice', lang: Lang): string {
  if (kind === 'review') {
    return L(lang,
      'أعد شرح الهدف من البداية: أغلب الصف لم يتقنه بعد، فالتدريب وحده لن يكفي.',
      'Reteach the objective from the start: most of the class has not got it yet, so practice alone will not be enough.');
  }
  return L(lang,
    'تدريب موجّه على الأسئلة التي أخطأ فيها الصف، مع مراجعة سريعة للفكرة قبله.',
    'Guided practice on the questions the class missed, with a quick review of the idea first.');
}

function kindFor(percent: number, rec: Recommendation | undefined): 'review' | 'practice' {
  if (rec && rec.kind === 'review') return 'review';
  if (rec && rec.kind === 'practice') return 'practice';
  return percent < RETEACH_PERCENT ? 'review' : 'practice';
}

export function buildPlanModel(input: {
  plan: RemedialPlanResponse;
  recommendations: readonly Recommendation[];
  distractors: ClassDistractors | undefined;
  lang: Lang;
  examTitle: string;
}): PlanModel {
  const { plan, recommendations, distractors, lang, examTitle } = input;
  const recFor = (id: string) => recommendations.find(r => r.objectiveId === id && r.kind !== 'reassess');

  const cards: PlanCard[] = plan.objectives.map(o => {
    const title = (lang === 'ar' ? o.titleAr : o.title) || o.titleAr || o.title || o.objectiveId;
    // The worksheet gets every fact (up to MAX_REMEDIAL); only the printed lines are capped.
    const facts = remedialFactsFor(distractors, o.objectiveId, lang);
    // A pattern needs only 3 students and 25%, so it is "the most common wrong answer", never "most picked".
    const patterns: PatternParts[] = facts.slice(0, MAX_PATTERN_LINES).map(f => f.wrongChoice
      ? { lead: L(lang, 'أكثر إجابة خاطئة اختيارًا: «', 'Most common wrong answer: “'), choice: f.wrongChoice, mid: L(lang, '» في: ', '” in: '), stem: f.stem }
      : { lead: L(lang, 'أخطأ معظمهم في: ', 'Most got this wrong: '), choice: null, mid: '', stem: f.stem });

    const remedial = o.lessonId ? remedialWorksheetParams(o.objectiveId, facts, lang) : null;
    const plain = o.lessonId ? worksheetAction({ lessonId: o.lessonId }) : null;
    const worksheet = remedial
      ? { pathname: '/ai-tools/worksheet' as const, params: remedial }
      : plain ?? null;

    return {
      objectiveId: o.objectiveId,
      title,
      lessonTitle: (lang === 'en' && o.lessonId ? resolveLessonPrepContext(o.lessonId, 'en')?.topic : undefined) || o.lessonTitleAr,
      // As the gaps panel prints it (never rounded up across the 60 line); a student is floored for the same reason.
      percentLine: L(lang, `نتيجة الصف: ${o.classPercent}%`, `Class result: ${o.classPercent}%`),
      gapLine: gapLine(o.studentsBelowGap, o.studentCount, lang),
      names: o.students.map(s => ({ name: s.displayName, percent: `${Math.floor(s.percent)}%` })),
      reteach: [reteachLine(kindFor(o.classPercent, recFor(o.objectiveId)), lang), ...patterns.map(p => `${p.lead}${p.choice ?? ''}${p.mid}${p.stem}`)],
      patterns,
      recheck: L(lang,
        'تحقق بعد التدريس: ثلاثة أسئلة قصيرة للمجموعة نفسها.',
        'Check afterwards: three short questions for the same group.'),
      worksheet,
      canWarmup: buildGapWarmupRequest(o.objectiveId, lang) !== null,
    };
  });

  return {
    title: L(lang, 'خطة العلاج', 'Remedial plan'),
    examTitle,
    paperLine: L(lang, `أوراق محسوبة: ${plan.paperCount}`, `Papers counted: ${plan.paperCount}`),
    leftOutLine: plan.leftOut > 0 ? leftOutLine(plan.leftOut, lang) : '',
    cards,
    emptyLine: plan.paperCount === 0
      ? L(lang,
        'لا توجد بعد أوراق مصحّحة بالكامل، فلا خطة علاج الآن. عُد إليها بعد انتهاء التصحيح.',
        'There are no fully marked papers yet, so there is no remedial plan for now. Come back once marking is done.')
      : L(lang,
        'الصف فوق الخط في كل أهداف هذا الاختبار، فلا حاجة لخطة علاج.',
        'The class is above the line on every objective of this exam, so there is no remedial plan to make.'),
    empty: cards.length === 0,
  };
}
