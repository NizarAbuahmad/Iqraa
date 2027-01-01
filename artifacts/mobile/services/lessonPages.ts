/** Lessons with their own game page in `public/lessons/`, by lesson id. */
export const LESSON_GAME_PAGES = {
  'kbl-g1-math-s1-nccd-u1_l2': {
    path: '/lessons/grade-1/mathematics/u1_l2-tens-ones/',
    gradeId: 'grade-1', icon: 'cube-outline', openKey: 'lessonPageTensOpen', titleKey: 'libraryTensTitle', descKey: 'libraryTensDesc',
  },
  'kbl-g1-math-s1-nccd-u2_l4': {
    path: '/lessons/grade-1/mathematics/u2_l4-compare/',
    gradeId: 'grade-1', icon: 'swap-horizontal-outline', openKey: 'lessonPageCompareOpen', titleKey: 'libraryCompareTitle', descKey: 'libraryCompareDesc',
  },
  'kbl-g1-math-s1-nccd-u3_l4': {
    path: '/lessons/grade-1/mathematics/u3_l4-make-ten/',
    gradeId: 'grade-1', icon: 'bus-outline', openKey: 'lessonPageGameOpen', titleKey: 'libraryMakeTenTitle', descKey: 'libraryMakeTenDesc',
  },
  'kbl-g1-arabic-s2-nccd-u8_l3': {
    path: '/lessons/grade-1/arabic/s2-u8_l3-star/',
    gradeId: 'grade-1', icon: 'moon-outline', openKey: 'lessonPageStarOpen', titleKey: 'libraryStarTitle', descKey: 'libraryStarDesc',
  },
} as const;

export const lessonGamePage = (lessonId: string) =>
  (LESSON_GAME_PAGES as Record<string, (typeof LESSON_GAME_PAGES)[keyof typeof LESSON_GAME_PAGES] | undefined>)[lessonId];
