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
import { remedialWorksheetParams } from './lessonPrep.ts';
import { remedialFactsFor } from './remedialFacts.ts';
import { worksheetAction } from './studentRecord.ts';

/** Mirrors `RETEACH_PERCENT` in api-server `recommend.ts` (a test pins them together): below this, reteach from scratch. */
export const RETEACH_PERCENT = 30;
const MAX_PATTERN_LINES = 2;

type Lang = 'ar' | 'en';

export interface PlanCard {
  objectiveId: string;
  title: string;
  lessonTitle: string;
  percentLine: string;
  gapLine: string;
  names: { name: string; percent: string }[];
  reteach: string[];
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

const L = (lang: Lang, ar: string, en: string) => (lang === 'ar' ? ar : en);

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
    const facts = remedialFactsFor(distractors, o.objectiveId, lang).slice(0, MAX_PATTERN_LINES);
    const patterns = facts.map(f => f.wrongChoice
      ? L(lang, `اختار معظمهم «${f.wrongChoice}» في: ${f.stem}`, `Most picked “${f.wrongChoice}” in: ${f.stem}`)
      : L(lang, `أخطأ معظمهم في: ${f.stem}`, `Most got this wrong: ${f.stem}`));

    const remedial = o.lessonId ? remedialWorksheetParams(o.objectiveId, facts, lang) : null;
    const plain = o.lessonId ? worksheetAction({ lessonId: o.lessonId }) : null;
    const worksheet = remedial
      ? { pathname: '/ai-tools/worksheet' as const, params: remedial }
      : plain ?? null;

    return {
      objectiveId: o.objectiveId,
      title,
      lessonTitle: o.lessonTitleAr,
      percentLine: L(lang, `نتيجة الصف: ${Math.round(o.classPercent)}%`, `Class result: ${Math.round(o.classPercent)}%`),
      gapLine: L(lang,
        `${o.studentsBelowGap} من ${o.studentCount} طلبة دون الخط`,
        `${o.studentsBelowGap} of ${o.studentCount} students below the line`),
      names: o.students.map(s => ({ name: s.displayName, percent: `${Math.round(s.percent)}%` })),
      reteach: [reteachLine(kindFor(o.classPercent, recFor(o.objectiveId)), lang), ...patterns],
      recheck: L(lang,
        'تحقق بعد التدريس: ثلاثة أسئلة قصيرة للمجموعة نفسها.',
        'Check afterwards: three short questions for the same group.'),
      worksheet,
      canWarmup: o.lessonId !== null,
    };
  });

  return {
    title: L(lang, 'خطة العلاج', 'Remedial plan'),
    examTitle,
    paperLine: L(lang, `أوراق محسوبة: ${plan.paperCount}`, `Papers counted: ${plan.paperCount}`),
    leftOutLine: plan.leftOut > 0
      ? L(lang, `${plan.leftOut} ورقة لم تكتمل مراجعتها فلم تُحسب.`, `${plan.leftOut} paper(s) still being marked were not counted.`)
      : '',
    cards,
    emptyLine: L(lang,
      'الصف فوق الخط في كل أهداف هذا الاختبار، فلا حاجة لخطة علاج.',
      'The class is above the line on every objective of this exam, so there is no remedial plan to make.'),
    empty: cards.length === 0,
  };
}
