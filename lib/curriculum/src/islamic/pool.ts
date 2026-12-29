// The wrong-answer words of the Grade 1 fill-in questions: words the book prints in other lessons.
// Grade 2 rows name their wrong words themselves (`cloze.wrong`), so this pool is Grade 1 only.
import type { IslamicGrade, IslamicSemester } from './types.ts';

export const CLOZE_POOL: readonly { word: string; grade: IslamicGrade; semester: IslamicSemester; key: string }[] = [
  { word: 'الْفيلِ', grade: 1, semester: 1, key: 'u3_l1' },
  { word: 'قُرَيْشٍ', grade: 1, semester: 1, key: 'u3_l2' },
  { word: 'مَكَّةَ', grade: 1, semester: 1, key: 'u3_l1' },
  { word: 'الْأَمْراضِ', grade: 1, semester: 1, key: 'u4_l3' },
  { word: 'الْماءِ', grade: 1, semester: 2, key: 'u4_l2' },
  { word: 'حَليمَةُ', grade: 1, semester: 2, key: 'u3_l3' },
];
