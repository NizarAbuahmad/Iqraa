// The Grade 2 rule table: one spelling or grammar rule per «أَكْتُبُ» lesson of the book لغتي. The book's text is not in
// the repo (title-only catalog), so every word, sentence and reminder here is ours, fully vowelled, and is checked by
// machine only where a machine can (arabicGrade2.test.ts); the rest is for a teacher to read.
import { g2ArabicSem1LessonKbId } from '../catalogs/g2ArabicSem1.ts';
import { g2ArabicSem2LessonKbId } from '../catalogs/g2ArabicSem2.ts';
import type { RuleFamily, RuleItem, RuleRow, TanweenMark } from './types.ts';

/** Units 1-5 are the semester 1 book, units 6-10 the semester 2 book. */
const lessonKbId = (key: string): string =>
  Number(/^u(\d+)_/.exec(key)![1]) >= 6 ? g2ArabicSem2LessonKbId(key) : g2ArabicSem1LessonKbId(key);

function R(key: string, family: RuleFamily, reminder: string, items: RuleItem[]): RuleRow {
  return { kind: 'rule', grade: 2, key, lessonId: lessonKbId(key), family, reminder, items };
}

const lam = (word: string, answer: 'sun' | 'moon'): RuleItem => ({ family: 'lam', word, answer });
const noun = (n: string, answer: 'm' | 'f'): RuleItem => ({ family: 'this', noun: n, answer });
const hz = (word: string, answer: 'wasl' | 'qat'): RuleItem => ({ family: 'hamza', word, answer });
const sp = (right: string, wrong: string): RuleItem => ({ family: 'spell', right, wrong });
const tw = (stem: string, mark: TanweenMark): RuleItem => ({ family: 'tanween', stem, mark });
const pu = (sentence: string, answer: 'comma' | 'excl'): RuleItem => ({ family: 'punct', sentence, answer });

export const ARABIC_RULE_ROWS_DATA: readonly RuleRow[] = [
  R('u1_l4', 'lam', 'اللَّامُ الشَّمْسِيَّةُ لَا تُنْطَقُ، وَاللَّامُ الْقَمَرِيَّةُ تُنْطَقُ.', [
    lam('الشَّمْسُ', 'sun'), lam('الْقَمَرُ', 'moon'), lam('الدَّرْسُ', 'sun'),
    lam('الْكِتَابُ', 'moon'), lam('النَّهْرُ', 'sun'), lam('الْبَيْتُ', 'moon'),
  ]),
  R('u2_l4', 'this', 'نَقُولُ «هَذَا» لِلْمُذَكَّرِ، وَ«هَذِهِ» لِلْمُؤَنَّثِ.', [
    noun('كِتَابٌ', 'm'), noun('مَدْرَسَةٌ', 'f'), noun('قَلَمٌ', 'm'),
    noun('شَجَرَةٌ', 'f'), noun('بَابٌ', 'm'), noun('حَقِيبَةٌ', 'f'),
  ]),
  R('u3_l4', 'hamza', 'هَمْزَةُ الْوَصْلِ أَلِفٌ بِلَا هَمْزَةٍ (ا) لَا تُنْطَقُ إِذَا وَصَلْنَا الْكَلَامَ، وَهَمْزَةُ الْقَطْعِ (أ، إ) تُنْطَقُ دَائِمًا.', [
    hz('اِسْمٌ', 'wasl'), hz('أَخٌ', 'qat'), hz('اِبْنٌ', 'wasl'),
    hz('أَسَدٌ', 'qat'), hz('اِجْلِسْ', 'wasl'), hz('إِنْسَانٌ', 'qat'),
  ]),
  R('u4_l4', 'alif-end', 'تَنْتَهِي بَعْضُ الْكَلِمَاتِ بِأَلِفٍ قَائِمَةٍ (ا) وَبَعْضُهَا بِأَلِفٍ مَقْصُورَةٍ (ى)؛ نَتَعَلَّمُ كِتَابَةَ كُلِّ كَلِمَةٍ.', [
    sp('عَصَا', 'عَصَى'), sp('مُوسَى', 'مُوسَا'), sp('هُدَى', 'هُدَا'),
    sp('دُنْيَا', 'دُنْيَى'), sp('حَتَّى', 'حَتَّا'), sp('إِلَى', 'إِلَا'),
  ]),
  R('u5_l4', 'ta-ha', 'نَكْتُبُ التَّاءَ الْمَرْبُوطَةَ (ة) فِي آخِرِ كَثِيرٍ مِنَ الْأَسْمَاءِ الْمُؤَنَّثَةِ، وَنَكْتُبُ الْهَاءَ (ه) فِي مِثْلِ «وَجْهٌ» وَ«كِتَابُهُ».', [
    sp('مَدْرَسَةٌ', 'مَدْرَسَهٌ'), sp('شَجَرَةٌ', 'شَجَرَهٌ'), sp('وَرْدَةٌ', 'وَرْدَهٌ'),
    sp('وَجْهٌ', 'وَجْةٌ'), sp('كِتَابُهُ', 'كِتَابُةُ'), sp('بَيْتُهُ', 'بَيْتُةُ'),
  ]),
  R('u6_l4', 'hamza', 'هَمْزَةُ الْوَصْلِ أَلِفٌ بِلَا هَمْزَةٍ (ا) لَا تُنْطَقُ إِذَا وَصَلْنَا الْكَلَامَ، وَهَمْزَةُ الْقَطْعِ (أ، إ) تُنْطَقُ دَائِمًا.', [
    hz('اِثْنَانِ', 'wasl'), hz('أَكَلَ', 'qat'), hz('اِسْتَمِعْ', 'wasl'),
    hz('أَرْضٌ', 'qat'), hz('اِنْتَبِهْ', 'wasl'), hz('إِبْرَةٌ', 'qat'),
  ]),
  R('u7_l4', 'alif-silent', 'فِي بَعْضِ الْكَلِمَاتِ نَنْطِقُ أَلِفًا وَلَا نَكْتُبُهَا، مِثْلَ «ذَلِكَ» وَ«لَكِنْ».', [
    sp('ذَلِكَ', 'ذَالِكَ'), sp('لَكِنْ', 'لَاكِنْ'), sp('هَذَا', 'هَاذَا'),
    sp('هَذِهِ', 'هَاذِهِ'), sp('لَكِنَّ', 'لَاكِنَّ'), sp('هَكَذَا', 'هَاكَذَا'),
  ]),
  R('u8_l4', 'tanween', 'التَّنْوِينُ نُونٌ سَاكِنَةٌ فِي آخِرِ الِاسْمِ لَا تُكْتَبُ؛ نَرْسُمُ بَدَلَهَا ضَمَّتَيْنِ أَوْ فَتْحَتَيْنِ أَوْ كَسْرَتَيْنِ.', [
    tw('كِتَاب', 'fatha'), tw('قَلَم', 'damma'), tw('وَلَد', 'kasra'),
    tw('بَاب', 'fatha'), tw('بَيْت', 'damma'), tw('نَهْر', 'kasra'),
  ]),
  R('u9_l4', 'alif-silent', 'فِي بَعْضِ الْكَلِمَاتِ نَنْطِقُ أَلِفًا وَلَا نَكْتُبُهَا، مِثْلَ «اللَّهُ» وَ«الرَّحْمَنُ» وَ«إِلَهِي».', [
    sp('اللَّهُ', 'اللَّاهُ'), sp('الرَّحْمَنُ', 'الرَّحْمَانُ'), sp('إِلَهِي', 'إِلَاهِي'),
    sp('إِلَهٌ', 'إِلَاهٌ'), sp('إِلَهُنَا', 'إِلَاهُنَا'), sp('الرَّحْمَنِ', 'الرَّحْمَانِ'),
  ]),
  R('u10_l4', 'punct', 'الْفَاصِلَةُ (،) تَفْصِلُ بَيْنَ كَلِمَتَيْنِ مُتَتَابِعَتَيْنِ، وَعَلَامَةُ التَّعَجُّبِ (!) تَأْتِي بَعْدَ جُمْلَةِ التَّعَجُّبِ.', [
    pu('فِي الْحَدِيقَةِ شَجَرٌ _____ وَزَهْرٌ', 'comma'), pu('مَا أَجْمَلَ الْحَدِيقَةَ _____', 'excl'),
    pu('اشْتَرَيْتُ تُفَّاحًا _____ وَمَوْزًا', 'comma'), pu('مَا أَكْبَرَ الْجَمَلَ _____', 'excl'),
    pu('فِي الْحَقِيبَةِ كِتَابٌ _____ وَقَلَمٌ', 'comma'), pu('مَا أَرْوَعَ الْقَمَرَ _____', 'excl'),
  ]),
];
