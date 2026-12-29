/**
 * Grade 6 grammar for the English corner: the authored lessons, one per unit and each attached to the unit's own hub
 * lesson (spec: docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md), each a unit of hand-written items
 * from `englishGrammarG6Items.ts`. Nothing is pictured. Every unit ships `reviewedBy: null`: offered to nobody until a
 * teacher signs the printed form (`docs/english-grammar-g6-review.html`). `NOT_COVERED_G6` is what the form says is left out.
 *
 * Imports only types from the engine, and the hub (which does not import the engine): `englishGrammar.ts` imports this file.
 */
import type { GrammarUnit } from './englishGrammar.ts';
import { G6_ITEM_LESSONS } from './englishGrammarG6Items.ts';
import { hubLessonsForGrade } from './englishHub.ts';

const HUB_ORDER = new Map(hubLessonsForGrade(6).map((l, i) => [l.id, i]));

const UNITS_G6: GrammarUnit[] = G6_ITEM_LESSONS.map(l => ({ lessonId: l.lessonId, reviewedBy: null, patterns: [], slots: {}, items: l.items }) satisfies GrammarUnit);

/** In the book's order, so the sheet reads unit by unit. */
export const GRAMMAR_UNITS_G6: GrammarUnit[] = [...UNITS_G6].sort((a, b) => HUB_ORDER.get(a.lessonId)! - HUB_ORDER.get(b.lessonId)!);

const SHARED = [
  'لا صور ولا «نعم أم لا» في هذا الدرس: الجملة تُحدِّد الصيغة، والأسئلة عن القواعد لا عن المعلومات.',
  '«صح أم خطأ» صامت عمدًا: الجملة الخاطئة غير سليمة لغويًا فلا نُسمعها. «اختر الكلمة» و«رتّب الجملة» يقرآن الجملة الصحيحة بعد الإجابة.',
];

const L = (s: string) => `kbl-g6-eng-${s}`;

/** What a Grade 6 lesson does not cover, and why — printed on the teacher's form. One bullet per item, no `"`, `&`, `<` or `>`. */
export const NOT_COVERED_G6: Record<string, string[]> = {
  [L('s1-nccd-u1_l1')]: [
    ...SHARED,
    'نقطتا الكتاب: المضارع البسيط مقابل المستمر، وأفعال الحالة. المقابلة بين البسيط والمستمر تحسمها كلمة في الجملة: every day أو usually أو on Saturdays للعادة، و Look! أو Listen! أو right now أو at the moment للحظة الحالية. لم نستخدم في هذه المقابلة after school ولا always ولا this week ولا today ولا now وحدها لأنها تقبل الصيغتين.',
    'أفعال الحالة تُختبر بأفعال لا تُستعمل مستمرة في الإنجليزية المعيارية فقط (know و prefer و like و want و need و own و understand و believe)؛ لم نستخدم love ولا hate ولا have لأن لها استعمالات مستمرة مقبولة.',
  ],
  [L('s1-nccd-u2_l1')]: [
    ...SHARED,
    "could و couldn't و had to و didn't have to مع المصدر بلا to بعد could؛ الخيارات الخاطئة كلها في الشكل (could to write و didn't had to). لم نستخدم must ولا have to في هذا الدرس لأن الاختيار بينها وبين had to يقبل أكثر من إجابة.",
    'ظروف المقارنة: more + ظرف بـ ly (more quickly) والقصيرة (faster و harder) والشاذة (better و worse). لم نستخدم more badly لأنها مقبولة في الإنجليزية، ولا مقارنات بـ as … as.',
  ],
  [L('s1-nccd-u3_l1')]: [
    ...SHARED,
    'who للأشخاص و where للأماكن و that أو which للأشياء و when بعد كلمة وقت (the time when)؛ الخيار الخاطئ دائمًا كلمة لا تصلح مكانها (who لشيء، where لشخص). لم نستخدم which لشخص ولا that بعد اسم مكان لأن الإنجليزية تقبلهما في بعض الجمل.',
    'الماضي المستمر: was أو were مع -ing؛ الخيارات الخاطئة في المطابقة (I were) وغياب be وترتيب السؤال. لا اختيار بينه وبين الماضي البسيط في هذا الدرس لأن للجملة أحيانًا أكثر من صيغة صحيحة.',
  ],
  [L('s1-nccd-u4_l1')]: [
    ...SHARED,
    "المضارع التام: have أو has مع التصريف الثالث؛ الخيار الخاطئ فعل مصدر أو مطابقة خاطئة (She have). already و just في الإثبات و yet في النفي والسؤال، والأزواج المستعملة فقط already مقابل yet و just مقابل yet و yet مقابل just؛ لم نستخدم hasn't … already لأنها مقبولة.",
    'أفعال الحواس بعد صفة (smells delicious) والخيار الخاطئ الظرف (deliciously)؛ لم نستخدم good ولا well، ولا ظروف التوكيد مثل terribly و really، لأن هذه الأفعال تقبلها بمعنى آخر.',
  ],
};
