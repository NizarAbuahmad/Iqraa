// The Grade 1 letter table (semester 1 letters and tanween, semester 2 letters and shadda), in book order. Hand-written: every word is
// fully vowelled and each carries the position of the lesson's letter in it.
import { g1ArabicSem1LessonKbId } from '../catalogs/g1ArabicSem1.ts';
import { g1ArabicSem2LessonKbId } from '../catalogs/g1ArabicSem2.ts';
import { buildActivities } from './build.ts';
import { buildRuleActivities } from './buildRules.ts';
import { ARABIC_RULE_ROWS_DATA } from './rules2.ts';
import type { AnyArabicActivity, RulePick, RuleRow, ArabicActivity, LetterRow, Pos, Row, ShaddaRow, TanweenMark, TanweenRow, Word } from './types.ts';

type Forms = LetterRow['forms'];

/** Units 1-5 are the semester 1 book, units 6-10 the semester 2 book. */
const lessonKbId = (key: string): string =>
  Number(/^u(\d+)_/.exec(key)![1]) >= 6 ? g1ArabicSem2LessonKbId(key) : g1ArabicSem1LessonKbId(key);

const W = (spec: string): Word[] =>
  spec.split(' ').map(s => {
    const [text, pos] = s.split(':');
    return { text: text!, pos: pos as Pos };
  });

function L(
  key: string, glyph: string, name: string, forms: Forms, words: string, syllables: boolean, alts?: string[],
): LetterRow {
  return {
    kind: 'letter', key, lessonId: lessonKbId(key), glyph, name, forms, words: W(words), syllables,
    ...(alts ? { alts } : {}),
  };
}

const STEMS = ['كِتَاب', 'قَلَم', 'وَلَد', 'بَاب', 'بَيْت', 'نَهْر'];

function T(key: string, name: string, mark: TanweenMark): TanweenRow {
  return { kind: 'tanween', key, lessonId: lessonKbId(key), name, mark, stems: [...STEMS] };
}

function S(key: string, words: string[]): ShaddaRow {
  return { kind: 'shadda', key, lessonId: lessonKbId(key), words };
}

export const ARABIC_ROWS: readonly Row[] = [
  L('u1_l3', 'ا', 'الأَلِف', { isolated: 'ا', final: 'ـا' }, 'أَسَدٌ:initial بَابٌ:medial عَصَا:final مُوسَى:final', false, ['ى']),
  L('u1_l4', 'و', 'الواو', { isolated: 'و', final: 'ـو' }, 'وَرْدَةٌ:initial نُورٌ:medial دَلْوٌ:final', false),
  L('u1_l5', 'ي', 'الياء', { isolated: 'ي', initial: 'يـ', medial: 'ـيـ', final: 'ـي' }, 'يَدٌ:initial بَيْتٌ:medial ظَبْيٌ:final', false),
  L('u1_l6', 'ب', 'الباء', { isolated: 'ب', initial: 'بـ', medial: 'ـبـ', final: 'ـب' }, 'بَيْتٌ:initial كَبِيرٌ:medial عِنَبٌ:final', true),
  L('u1_l7', 'م', 'الميم', { isolated: 'م', initial: 'مـ', medial: 'ـمـ', final: 'ـم' }, 'مَاءٌ:initial سَمَكٌ:medial قَلَمٌ:final', true),
  L('u2_l3', 'ل', 'اللام', { isolated: 'ل', initial: 'لـ', medial: 'ـلـ', final: 'ـل' }, 'لَيْمُونٌ:initial قَلَمٌ:medial جَمَلٌ:final', true),
  L('u2_l4', 'د', 'الدال', { isolated: 'د', final: 'ـد' }, 'دُبٌّ:initial مَدْرَسَةٌ:medial وَلَدٌ:final', true),
  L('u2_l5', 'ن', 'النون', { isolated: 'ن', initial: 'نـ', medial: 'ـنـ', final: 'ـن' }, 'نَمْلَةٌ:initial عِنَبٌ:medial لَبَنٌ:final', true),
  T('u2_l6', 'تنوين الضم', 'damma'),
  L('u2_l7', 'ر', 'الراء', { isolated: 'ر', final: 'ـر' }, 'رَمْلٌ:initial بَرْدٌ:medial نَهْرٌ:final', true),
  L('u2_l8', 'س', 'السين', { isolated: 'س', initial: 'سـ', medial: 'ـسـ', final: 'ـس' }, 'سَمَكٌ:initial مَسْجِدٌ:medial فَرَسٌ:final', true),
  L('u3_l3', 'ف', 'الفاء', { isolated: 'ف', initial: 'فـ', medial: 'ـفـ', final: 'ـف' }, 'فِيلٌ:initial مِفْتَاحٌ:medial خَرُوفٌ:final', true),
  L('u3_l4', 'ص', 'الصاد', { isolated: 'ص', initial: 'صـ', medial: 'ـصـ', final: 'ـص' }, 'صَقْرٌ:initial مِصْبَاحٌ:medial قَفَصٌ:final', true),
  L('u3_l5', 'ق', 'القاف', { isolated: 'ق', initial: 'قـ', medial: 'ـقـ', final: 'ـق' }, 'قَلَمٌ:initial بَقَرَةٌ:medial وَرَقٌ:final', true),
  T('u3_l6', 'تنوين الكسر', 'kasra'),
  L('u3_l7', 'ح', 'الحاء', { isolated: 'ح', initial: 'حـ', medial: 'ـحـ', final: 'ـح' }, 'حِصَانٌ:initial سَحَابٌ:medial مِفْتَاحٌ:final', true),
  L('u3_l8', 'ز', 'الزاي', { isolated: 'ز', final: 'ـز' }, 'زَهْرَةٌ:initial جَزَرٌ:medial مَوْزٌ:final', true),
  L('u4_l3', 'ت', 'التاء المفتوحة', { isolated: 'ت', initial: 'تـ', medial: 'ـتـ', final: 'ـت' }, 'تُفَّاحٌ:initial مِفْتَاحٌ:medial بَيْتٌ:final', true),
  L('u4_l4', 'ة', 'التاء المربوطة', { isolated: 'ة', final: 'ـة' }, 'وَرْدَةٌ:final شَجَرَةٌ:final مَدْرَسَةٌ:final نَمْلَةٌ:final', false),
  L('u4_l5', 'ش', 'الشين', { isolated: 'ش', initial: 'شـ', medial: 'ـشـ', final: 'ـش' }, 'شَمْسٌ:initial رِيشَةٌ:medial فِرَاشٌ:final', true),
  T('u4_l6', 'تنوين الفتح', 'fatha'),
  L('u4_l7', 'ط', 'الطاء', { isolated: 'ط', initial: 'طـ', medial: 'ـطـ', final: 'ـط' }, 'طَائِرٌ:initial بَطَّةٌ:medial قِطٌّ:final', true),
  L('u4_l8', 'ج', 'الجيم', { isolated: 'ج', initial: 'جـ', medial: 'ـجـ', final: 'ـج' }, 'جَمَلٌ:initial مِجْرَفَةٌ:medial تَاجٌ:final', true),
  L('u5_l3', 'ض', 'الضاد', { isolated: 'ض', initial: 'ضـ', medial: 'ـضـ', final: 'ـض' }, 'ضِفْدَعٌ:initial بَيْضَةٌ:medial مَرِيضٌ:final', true),
  L('u5_l4', 'ع', 'العين', { isolated: 'ع', initial: 'عـ', medial: 'ـعـ', final: 'ـع' }, 'عِنَبٌ:initial مَعْطَفٌ:medial إِصْبَعٌ:final', true),
  L('u5_l5', 'ك', 'الكاف', { isolated: 'ك', initial: 'كـ', medial: 'ـكـ', final: 'ـك' }, 'كِتَابٌ:initial مَكْتَبٌ:medial سَمَكٌ:final', true),
  L('u5_l6', 'و', 'الواو', { isolated: 'و', final: 'ـو' }, 'وَلَدٌ:initial دَوْرٌ:medial دَلْوٌ:final', false),
  L('u5_l7', 'ي', 'الياء', { isolated: 'ي', initial: 'يـ', medial: 'ـيـ', final: 'ـي' }, 'يَمَامَةٌ:initial بَيْتٌ:medial ظَبْيٌ:final', false),
  L('u6_l3', 'خ', 'الخاء', { isolated: 'خ', initial: 'خـ', medial: 'ـخـ', final: 'ـخ' }, 'خُبْزٌ:initial نَخْلَةٌ:medial أَخٌ:final', true),
  L('u6_l4', 'ذ', 'الذال', { isolated: 'ذ', final: 'ـذ' }, 'ذَهَبٌ:initial حِذَاءٌ:medial أُسْتَاذٌ:final', true),
  L('u6_l5', 'غ', 'الغين', { isolated: 'غ', initial: 'غـ', medial: 'ـغـ', final: 'ـغ' }, 'غَابَةٌ:initial بَغْلٌ:medial فَرَاغٌ:final', true),
  L('u6_l6', 'ث', 'الثاء', { isolated: 'ث', initial: 'ثـ', medial: 'ـثـ', final: 'ـث' }, 'ثَوْبٌ:initial كَثِيرٌ:medial حَدِيثٌ:final', true),
  L('u6_l7', 'ه', 'الهاء', { isolated: 'ه', initial: 'هـ', medial: 'ـهـ', final: 'ـه' }, 'هِلَالٌ:initial نَهْرٌ:medial وَجْهٌ:final', true),
  L('u6_l8', 'ظ', 'الظاء', { isolated: 'ظ', initial: 'ظـ', medial: 'ـظـ', final: 'ـظ' }, 'ظَبْيٌ:initial عَظْمٌ:medial لَفْظٌ:final', true),
  L('u6_l9', 'ء', 'الهمزة', { isolated: 'ء', final: 'ء' }, 'سَمَاءٌ:final جُزْءٌ:final رَئِيسٌ:medial سُؤَالٌ:medial', false, ['ؤ', 'ئ']),
  S('u7_l3', ['جَدَّةٌ', 'قِطَّةٌ', 'سُلَّمٌ', 'مُعَلِّمٌ', 'حَمَّامٌ', 'كُرَّاسَةٌ']),
];

export const ARABIC_ACTIVITIES: readonly ArabicActivity[] = ARABIC_ROWS.flatMap(r => buildActivities(r, ARABIC_ROWS));

export const ARABIC_LESSONS: readonly { lessonId: string; gradeId: 'grade-1'; unit: number; key: string; activityIds: string[] }[] =
  ARABIC_ROWS.map(r => ({
    lessonId: r.lessonId,
    gradeId: 'grade-1' as const,
    unit: Number(/^u(\d+)_/.exec(r.key)![1]),
    key: r.key,
    activityIds: ARABIC_ACTIVITIES.filter(a => a.lessonId === r.lessonId).map(a => a.id),
  }));

export const ARABIC_RULE_ROWS: readonly RuleRow[] = ARABIC_RULE_ROWS_DATA;

export const ARABIC_RULE_ACTIVITIES: readonly RulePick[] = ARABIC_RULE_ROWS.flatMap(r => buildRuleActivities(r));

/** Both grades, Grade 1 first. The app and the audio plan read these; `ARABIC_ACTIVITIES` stays Grade 1 only. */
export const ARABIC_ALL_ACTIVITIES: readonly AnyArabicActivity[] = [...ARABIC_ACTIVITIES, ...ARABIC_RULE_ACTIVITIES];

export const ARABIC_ALL_LESSONS: readonly {
  lessonId: string;
  gradeId: 'grade-1' | 'grade-2';
  unit: number;
  key: string;
  activityIds: string[];
}[] = [
  ...ARABIC_LESSONS,
  ...ARABIC_RULE_ROWS.map(r => ({
    lessonId: r.lessonId,
    gradeId: 'grade-2' as const,
    unit: Number(/^u(\d+)_/.exec(r.key)![1]),
    key: r.key,
    activityIds: ARABIC_RULE_ACTIVITIES.filter(a => a.lessonId === r.lessonId).map(a => a.id),
  })),
];

export function activitiesForLesson(lessonId: string): AnyArabicActivity[] {
  return ARABIC_ALL_ACTIVITIES.filter(a => a.lessonId === lessonId);
}
