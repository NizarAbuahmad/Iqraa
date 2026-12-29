/** Grade 1 maths, unit 4 (subtraction) — book packs. Printed page numbers. */
import type { BookLesson, BookQuestion, BookVisual } from '../../../bookLessons.ts';

const ID = (l: number) => `kbl-g1-math-s1-nccd-u4_l${l}`;

/**
 * The 0-20 number line printed above the items (p. 87, p. 98, exercise p. 38): no arrows, the pupil draws them.
 * NEEDS-KIND: a blank number line. The gate refuses a line with no point and no jump, so a dot marks the number
 * the pupil starts from («أبدأ بالعدد الأكبر»).
 */
const line0to20 = (start: number): BookVisual => ({ kind: 'number-line', from: 0, to: 20, step: 1, labels: 'every', points: [{ at: start, show: 'given' }] });
/** The gate reads a bare number as a quantity of the drawing; the pupil's result is not one, so it is said in words. */
const result = (n: number) => `النّاتِجُ ${n}`;
/** A printed number line 5..15 with the page's arrows, one step back each, from `start` down `steps` times. */
const arrows = (start: number, steps: number): BookVisual => ({
  kind: 'number-line',
  from: 5,
  to: 15,
  step: 1,
  labels: 'every',
  jumps: Array.from({ length: steps }, (_, i) => ({ from: start - i, to: start - i - 1 })),
});
/**
 * `total` counters in two ten frames, the lesson's «أجد 10» strategy. The full ten is the second frame, so it sits on
 * the left as on p. 90; `crossed` takes first from the rest, then from the ten.
 */
const frames = (total: number, crossed = 0): BookVisual => {
  const rest = total - 10;
  return { kind: 'frames', filled: [rest, 10], ...(crossed ? { crossed: [Math.min(crossed, rest), Math.max(0, crossed - rest)] } : {}) };
};
/** The number bond of p. 91 and exercise p. 40. The page's given part is on the left: the second part in Arabic. */
const bond = (whole: number, given: number | null): BookVisual => ({ kind: 'bond', whole, parts: [null, given] });
/** `n` pictured objects, to circle ten of. */
const pictured = (icon: string, n: number): BookVisual => ({ kind: 'objects', items: [{ icon, n }] });
/** Cubes or dots in groups; `crossed` puts an X on a group (the subtracted part). */
const groups = (shape: 'circle' | 'square', ...g: { n: number; crossed?: number }[]): BookVisual => ({ kind: 'counters', mode: 'groups', shape, groups: g });
/** Top = left + right; the hidden corner is the one the pupil finds. */
const tri = (top: number, left: number, right: number, hidden: 'top' | 'left' | 'right' = 'top'): BookVisual => ({ kind: 'fact-triangle', top, left, right, op: 'add', hidden });

type Extra = Partial<BookQuestion>;
const q = (lesson: number, id: string, page: number, part: BookQuestion['part'], stem: string, answer: string, extra: Extra = {}): BookQuestion => ({
  id: `g1-u4l${lesson}-${id}`,
  type: 'fill_blank',
  stem,
  answer,
  goals: [0],
  page,
  part,
  ...extra,
});
const ex: Extra = { book: 'exercise' };
const short: Extra = { type: 'short_answer' };

/** «أستعمل خط الأعداد لأجد ناتج الطرح» items. */
const onLine = (id: string, page: number, part: BookQuestion['part'], a: number, b: number, extra: Extra = {}) =>
  q(1, id, page, part, `أَسْتَعْمِلُ خَطَّ الْأَعْدادِ لِأَجِدَ ناتِجَ الطَّرْحِ: ${a} − ${b} = ____`, result(a - b), { visual: line0to20(a), ...extra });

const l1: BookLesson = {
  lessonId: ID(1),
  definitions: [
    {
      term: 'الطَّرْحُ بِاسْتِعْمالِ خَطِّ الْأَعْدادِ',
      text: 'أَسْتَعْمِلُ خَطَّ الْأَعْدادِ لِأَطْرَحَ. أَبْدَأُ بِالْعَدَدِ الْأَكْبَرِ، ثُمَّ أَعُدُّ تَنازُلِيًّا. أَجِدُ ناتِجَ 12 − 4: أَبْدَأُ بِالْعَدَدِ 12، ثُمَّ أَعُدُّ تَنازُلِيًّا 4 مَرّاتٍ: 11، 10، 9، 8. إِذَنْ: 12 − 4 = 8.',
      page: 86,
      visual: arrows(12, 4),
    },
  ],
  examples: [
    {
      problem: 'أَجِدُ ناتِجَ 12 − 4 بِاسْتِعْمالِ خَطِّ الْأَعْدادِ.',
      steps: ['أَبْدَأُ بِالْعَدَدِ 12.', 'أَعُدُّ تَنازُلِيًّا 4 مَرّاتٍ: 11، 10، 9، 8.'],
      answer: '12 − 4 = 8',
      visual: arrows(12, 4),
      page: 86,
    },
  ],
  questions: [
    onLine('s87-1', 87, 'check', 17, 4),
    q(1, 'e38-7', 38, 'practice', 'أَكْتُبُ جُمْلَةَ الطَّرْحِ الْمُمَثَّلَةَ عَلى خَطِّ الْأَعْدادِ: ____ − ____ = ____', '11 − 4 = 7', { ...ex, ...short, visual: arrows(11, 4) }),
    q(1, 's87-7', 87, 'solve', 'في إِحْدى الْمَزارِعِ 18 خَروفًا، مِنْها 7 خِرافٍ صَغيرَةٍ. ما عَدَدُ الْخِرافِ الْكَبيرَةِ؟', '18 − 7 = 11 خَروفًا', { ...short, visual: line0to20(18) }),
    onLine('s87-6', 87, 'check', 6, 6),
    q(1, 's99-12', 99, 'practice', 'تَحَرَّكَ سَعْدٌ عَلى خَطِّ الْأَعْدادِ مِنَ الْعَدَدِ 13 إِلى الْعَدَدِ 7، ما جُمْلَةُ الطَّرْحِ الَّتي تُمَثِّلُ ذلِكَ؟', '13 − 6 = 7', {
      type: 'multiple_choice',
      options: ['13 − 6 = 8', '13 − 6 = 7', '13 − 7 = 6', '13 − 7 = 7'],
    }),
    q(1, 'e38-8', 38, 'practice', 'مَعَ فادي 15 دينارًا، اشْتَرى مِنْها هَدِيَّةً لِأُخْتِهِ بِمَبْلَغِ 6 دَنانيرَ. كَمْ دينارًا بَقِيَ مَعَ فادي؟ أَكْتُبُ جُمْلَةَ الطَّرْحِ.', '15 − 6 = 9 دَنانيرَ', { ...ex, ...short }),
    q(1, 's86-talk', 86, 'check', 'كَيْفَ أَسْتَعْمِلُ خَطَّ الْأَعْدادِ لِأَجِدَ ناتِجَ طَرْحِ عَدَدَيْنِ؟', 'أَبْدَأُ بِالْعَدَدِ الْأَكْبَرِ، ثُمَّ أَعُدُّ تَنازُلِيًّا بِمِقْدارِ الْعَدَدِ الْأَصْغَرِ.', short),
    onLine('s87-2', 87, 'check', 9, 3),
    onLine('s87-3', 87, 'check', 15, 7),
    onLine('s87-4', 87, 'check', 20, 6),
    onLine('s87-5', 87, 'check', 14, 5),
    q(1, 's87-home', 87, 'home', 'أَسْتَعْمِلُ خَطَّ الْأَعْدادِ لِإِيجادِ ناتِجِ 15 − 7 = ____', result(8), { visual: line0to20(15) }),
    onLine('e38-1', 38, 'practice', 13, 5, ex),
    onLine('e38-2', 38, 'practice', 16, 8, ex),
    onLine('e38-3', 38, 'practice', 13, 7, ex),
    onLine('e38-4', 38, 'practice', 18, 13, ex),
    onLine('e38-5', 38, 'practice', 20, 11, ex),
    onLine('e38-6', 38, 'practice', 17, 9, ex),
    onLine('s98-1', 98, 'practice', 16, 7),
    onLine('s98-2', 98, 'practice', 8, 3),
  ],
  // Teacher guide, «التدريس» of lesson 1 (guide p. 44A).
  activities: [
    {
      title: 'أَقْفِزُ عَلى خَطِّ الْأَعْدادِ',
      materials: ['شَريطٌ لاصِقٌ', 'بِطاقاتُ الْأَعْدادِ', 'خَطُّ أَعْدادٍ مِنْ 0 إِلى 20'],
      steps: [
        'يُكْتَبُ عَلى اللَّوْحِ: 12 − 4.',
        'يُعْمَلُ خَطُّ أَعْدادٍ عَلى الْأَرْضِ بِالشَّريطِ اللّاصِقِ وَبِطاقاتِ الْأَعْدادِ.',
        'يَقِفُ طالِبٌ فَوْقَ الْعَدَدِ 12، ثُمَّ يَقْفِزُ 4 قَفَزاتٍ تَنازُلِيًّا، وَيَعُدُّ الْجَميعُ مَعَهُ.',
        'يُسْأَلُ الطَّلَبَةُ: مِنْ أَيِّ عَدَدٍ بَدَأَ؟ كَمْ قَفْزَةً قَفَزَ؟ ما الْعَدَدُ الَّذي وَصَلَ إِلَيْهِ؟',
        'تَجِدُ كُلُّ مَجْموعَةٍ ثُنائِيَّةٍ نَواتِجَ طَرْحٍ أُخْرى عَلى خَطِّ الْأَعْدادِ.',
      ],
      page: 86,
    },
  ],
};

/** «أجد ناتج الطرح مستعملا الضعف» with the page's cubes: two equal groups, the second crossed out. */
const doubled = (id: string, page: number, part: BookQuestion['part'], n: number, visual: BookVisual | undefined, extra: Extra = {}) =>
  q(2, id, page, part, `أَجِدُ ناتِجَ الطَّرْحِ مُسْتَعْمِلًا الضِّعْفَ: ${n} + ${n} = ____ ، إِذَنْ ${2 * n} − ${n} = ____`, `${n} + ${n} = ${2 * n}، ${2 * n} − ${n} = ${n}`, {
    ...short,
    ...(visual ? { visual } : {}),
    ...extra,
  });
const cubesOff = (n: number) => groups('square', { n }, { n, crossed: n });
/** The exercise book's dominoes: two equal groups of dots, nothing crossed. */
const domino = (n: number) => groups('circle', { n }, { n });

const l2: BookLesson = {
  lessonId: ID(2),
  definitions: [
    {
      term: 'ضِعْفُ الْعَدَدِ في الْجَمْعِ',
      text: 'تَعَلَّمْتُ سابِقًا إِيجادَ ضِعْفِ عَدَدٍ: 5 + 5 = 10.',
      page: 88,
      visual: groups('square', { n: 5 }, { n: 5 }),
    },
    {
      term: 'الطَّرْحُ بِاسْتِعْمالِ الضِّعْفِ',
      text: 'يُمْكِنُ أَيْضًا اسْتِعْمالُ الضِّعْفِ لِإِيجادِ ناتِجِ الطَّرْحِ: 10 − 5 = 5.',
      page: 88,
      visual: cubesOff(5),
    },
  ],
  examples: [
    {
      problem: 'أَسْتَعْمِلُ الضِّعْفَ لِأَجِدَ ناتِجَ 10 − 5.',
      steps: ['أَتَذَكَّرُ أَنَّ 5 + 5 = 10.', 'أَشْطُبُ 5 مُكَعَّباتٍ مِنَ 10، فَيَبْقى 5.'],
      answer: '10 − 5 = 5',
      visual: cubesOff(5),
      page: 88,
    },
  ],
  questions: [
    doubled('s89-1', 89, 'check', 2, cubesOff(2)),
    q(2, 's89-7', 89, 'solve', 'مَعَ أَنْسامَ 12 دينارًا، اشْتَرَتْ مِنْها حَقيبَةً ثَمَنُها 6 دَنانيرَ. كَمْ دينارًا بَقِيَ مَعَها؟', '12 − 6 = 6 دَنانيرَ', short),
    q(2, 'e39-1', 39, 'practice', 'أَنْظُرُ إِلى قِطْعَةِ الدّومينو، ثُمَّ أَجِدُ: 8 + 8 = ____ وَ 16 − 8 = ____', '8 + 8 = 16، 16 − 8 = 8', { ...ex, ...short, visual: domino(8) }),
    q(2, 'e39-5', 39, 'practice', 'أَكْتُبُ الْعَدَدَ الْمُناسِبَ في ☐ مُسْتَعْمِلًا الضِّعْفَ: 12 − ☐ = 6', '6', ex),
    doubled('s89-2', 89, 'check', 4, cubesOff(4)),
    q(2, 'e39-6', 39, 'practice', 'أَكْتُبُ الْعَدَدَ الْمُناسِبَ في ☐ مُسْتَعْمِلًا الضِّعْفَ: ☐ − ☐ = 8', '16 − 8 = 8', { ...ex, ...short }),
    q(2, 's99-11', 99, 'practice', 'في مَوْقِفِ سَيّاراتٍ 14 سَيّارَةً، غادَرَ مِنْها 7 سَيّاراتٍ. كَمْ سَيّارَةً بَقِيَتْ في الْمَوْقِفِ؟', '14 − 7 = 7 سَيّاراتٍ', short),
    q(2, 's88-talk', 88, 'check', 'كَيْفَ أَسْتَفيدُ مِنَ الضِّعْفِ في إِيجادِ ناتِجِ 8 − 4؟', 'أَتَذَكَّرُ أَنَّ 4 + 4 = 8، إِذَنْ 8 − 4 = 4.', { ...short, visual: cubesOff(4) }),
    doubled('s89-3', 89, 'check', 8, undefined),
    doubled('s89-4', 89, 'check', 10, undefined),
    doubled('s89-5', 89, 'check', 9, undefined),
    doubled('s89-6', 89, 'check', 3, undefined),
    q(2, 's89-home', 89, 'home', 'أَجِدُ ناتِجَ 14 − 7 بِاسْتِعْمالِ الضِّعْفِ: 14 − 7 = ____', '7'),
    q(2, 'e39-2', 39, 'practice', 'أَنْظُرُ إِلى قِطْعَةِ الدّومينو، ثُمَّ أَجِدُ: 5 + 5 = ____ وَ 10 − 5 = ____', '5 + 5 = 10، 10 − 5 = 5', { ...ex, ...short, visual: domino(5) }),
    doubled('e39-3', 39, 'practice', 10, undefined, ex),
    doubled('e39-4', 39, 'practice', 7, undefined, ex),
    q(2, 'e39-7', 39, 'practice', 'مَعَ سامي 18 دينارًا، تَبَرَّعَ بِـ 9 دَنانيرَ مِنْها لِصُنْدوقِ الْقِرْشِ الْخَيْرِيِّ في الْمَدْرَسَةِ. كَمْ دينارًا بَقِيَ مَعَ سامي؟', '18 − 9 = 9 دَنانيرَ', { ...ex, ...short }),
    q(2, 's98-3', 98, 'practice', 'أَجِدُ ناتِجَ الطَّرْحِ مُسْتَعْمِلًا الضِّعْفَ: 12 − 6 = ____', '6'),
  ],
  // Teacher guide, «التدريس» of lesson 2 (guide p. 46A).
  activities: [
    {
      title: 'الضِّعْفُ ثُمَّ الطَّرْحُ بِالْمُكَعَّباتِ',
      materials: ['10 مُكَعَّباتٍ لِكُلِّ مَجْموعَةٍ: 5 حَمْراءُ وَ 5 خَضْراءُ'],
      steps: [
        'تَصْنَعُ كُلُّ مَجْموعَةٍ عَمودًا مِنْ كُلِّ لَوْنٍ، وَتَكْتُبُ جُمْلَةَ الْجَمْعِ: 5 + 5 = 10.',
        'تَضُمُّ الْمَجْموعَةُ الْعَمودَيْنِ مَعًا، وَتَعُدُّ الْمُكَعَّباتِ: 10.',
        'تَفْصِلُ الْمُكَعَّباتِ الْحَمْراءَ عَنِ الْعَمودِ، وَتَعُدُّ الْباقِيَ.',
        'تَكْتُبُ جُمْلَةَ الطَّرْحِ: 10 − 5 = 5.',
      ],
      page: 88,
    },
  ],
};

/** «أجد ناتج الطرح بإيجاد 10»: take `first` to reach 10, then the `rest` of `b`. */
const viaTen = (id: string, page: number, part: BookQuestion['part'], a: number, b: number, given: boolean, extra: Extra = {}) => {
  const first = a - 10;
  const rest = b - first;
  return q(
    3,
    id,
    page,
    part,
    `أَجِدُ ناتِجَ الطَّرْحِ بِإيجادِ 10: ${a} − ${b}. ${given ? `أُجَزِّئُ ${b} إِلى ${first} وَ ____` : `أُجَزِّئُ ${b} إِلى ____ وَ ____`}، ثُمَّ: ${a} − ____ = 10، 10 − ____ = ____`,
    `${first} وَ ${rest}؛ ${a} − ${first} = 10، 10 − ${rest} = ${a - b}؛ إِذَنْ ${a} − ${b} = ${a - b}`,
    { ...short, visual: page === 98 ? frames(a) : bond(b, given ? first : null), ...extra },
  );
};

const l3: BookLesson = {
  lessonId: ID(3),
  definitions: [
    {
      term: 'الطَّرْحُ بِإيجادِ عَشَرَةٍ',
      text: 'لِأَجِدَ ناتِجَ 12 − 5، أَجِدُ أَوَّلًا 10، وَذلِكَ بِطَرْحِ 2 مِنْ 12. الْخُطْوَةُ 1: أَطْرَحُ 2 مِنْ 12 لِأَحْصُلَ عَلى 10. الْخُطْوَةُ 2: أَطْرَحُ 3 مِنْ 10. إِذَنْ: 12 − 5 = 7.',
      page: 90,
      visual: frames(12, 2),
    },
    {
      term: 'أَطْرَحُ ما تَبَقّى مِنْ 10',
      text: 'بَعْدَ أَنْ أَحْصُلَ عَلى 10، أَطْرَحُ 3 مِنْ 10: 10 − 3 = 7.',
      page: 90,
      visual: frames(12, 5),
    },
  ],
  examples: [
    {
      problem: 'أَجِدُ ناتِجَ 12 − 5 بِإيجادِ 10.',
      steps: [
        'أُمَثِّلُ 12 بِأَقْراصٍ في إِطارَيِ الْعَشَرَةِ.',
        'أُجَزِّئُ 5 إِلى 2 وَ 3.',
        'أَشْطُبُ الْقُرْصَيْنِ في الْإِطارِ غَيْرِ الْمُمْتَلِئِ: 12 − 2 = 10.',
        'أَشْطُبُ 3 مِنَ الْإِطارِ الْمُمْتَلِئِ: 10 − 3 = 7.',
      ],
      answer: '12 − 5 = 7',
      visual: frames(12, 5),
      page: 90,
    },
  ],
  questions: [
    viaTen('s91-1', 91, 'check', 17, 8, true),
    q(3, 's91-6', 91, 'solve', 'مَعَ هِنْدَ 12 لُعْبَةً، أَهْدَتْ صَديقَتَها 4 مِنْها. كَمْ لُعْبَةً بَقِيَتْ مَعَ هِنْدَ؟', '12 − 4 = 8 أَلْعابٍ', { ...short, visual: frames(12) }),
    q(3, 'e40-5', 40, 'practice', 'أُحَوِّطُ 10، ثُمَّ أَطْرَحُ: 13 − 8 = ____', '13 − 8 = 5', { ...ex, ...short, visual: pictured('🦋', 13) }),
    viaTen('s91-3', 91, 'check', 14, 9, false),
    q(3, 's90-talk', 90, 'check', 'كَيْفَ أَحْصُلُ عَلى 10 لِأَجِدَ ناتِجَ 16 − 9؟', 'أَطْرَحُ 6 مِنْ 16 لِأَحْصُلَ عَلى 10، ثُمَّ أَطْرَحُ 3 مِنْ 10، إِذَنْ 16 − 9 = 7.', { ...short, visual: frames(16) }),
    viaTen('e40-1', 40, 'practice', 12, 4, true, { ...ex, visual: { kind: 'bond', whole: 4, parts: [2, 2] } }),
    viaTen('s91-2', 91, 'check', 15, 7, true),
    viaTen('s91-4', 91, 'check', 16, 8, true),
    viaTen('s91-5', 91, 'check', 13, 9, false),
    q(3, 'e40-6', 40, 'practice', 'أُحَوِّطُ 10، ثُمَّ أَطْرَحُ: 11 − 7 = ____', '11 − 7 = 4', { ...ex, ...short, visual: pictured('🌸', 11) }),
    viaTen('e40-2', 40, 'practice', 17, 8, false, ex),
    viaTen('e40-3', 40, 'practice', 13, 5, false, ex),
    viaTen('e40-4', 40, 'practice', 18, 9, false, ex),
    q(3, 's91-home', 91, 'home', 'أَجِدُ ناتِجَ 15 − 6 بِإيجادِ الْعَدَدِ 10: 15 − 6 = ____', '9', { visual: frames(15) }),
    viaTen('s98-6', 98, 'practice', 13, 7, false),
  ],
  // Teacher guide, «التدريس» of lesson 3 (guide p. 48A).
  activities: [
    {
      title: 'أَطْرَحُ بِإيجادِ 10 بِالْمُكَعَّباتِ',
      materials: ['15 مُكَعَّبًا لِكُلِّ مَجْموعَةٍ'],
      steps: [
        'تَأْخُذُ كُلُّ مَجْموعَةٍ 15 مُكَعَّبًا، وَيُكْتَبُ عَلى اللَّوْحِ: 15 − 7.',
        'يَسْأَلُ الْمُعَلِّمُ: كَمْ مُكَعَّبًا نَطْرَحُ مِنْ 15 لِيُصْبِحَ 10؟',
        'تُزيلُ الْمَجْموعَةُ 5 مُكَعَّباتٍ: 15 − 5 = 10.',
        'تُزيلُ مُكَعَّبَيْنِ آخَرَيْنِ: 10 − 2 = 8.',
        'تُكَرِّرُ الْمَجْموعَةُ الْخُطُواتِ مَعَ أَعْدادٍ أُخْرى.',
      ],
      page: 90,
    },
  ],
};

/** The four related facts of `a + b = top`. */
const family = (top: number, a: number, b: number) => `${a} + ${b} = ${top}، ${b} + ${a} = ${top}، ${top} − ${a} = ${b}، ${top} − ${b} = ${a}`;

const l4: BookLesson = {
  lessonId: ID(4),
  definitions: [
    {
      term: 'الْحَقائِقُ الْمُتَرابِطَةُ',
      text: 'هِيَ حَقائِقُ الْجَمْعِ وَالطَّرْحِ الَّتي تَرْبِطُ بَيْنَ ثَلاثَةِ أَعْدادٍ. تَتَكَوَّنُ الْحَقائِقُ الْمُتَرابِطَةُ مِنَ الْأَعْدادِ نَفْسِها. مِثالٌ لِلْأَعْدادِ 13، 7، 6: 6 + 7 = 13، 7 + 6 = 13، 13 − 6 = 7، 13 − 7 = 6.',
      page: 92,
      visual: tri(13, 7, 6),
    },
  ],
  examples: [
    {
      problem: 'أُكَوِّنُ الْحَقائِقَ الْمُتَرابِطَةَ لِلْأَعْدادِ 13، 7، 6.',
      steps: ['أَجْمَعُ: 6 + 7 = 13 وَ 7 + 6 = 13.', 'أَطْرَحُ: 13 − 6 = 7 وَ 13 − 7 = 6.'],
      answer: family(13, 6, 7),
      visual: tri(13, 7, 6),
      page: 92,
    },
  ],
  questions: [
    q(4, 's93-1', 93, 'check', 'أَجِدُ ناتِجَ الْجَمْعِ، ثُمَّ أَطْرَحُ لِأُكْمِلَ الْحَقائِقَ الْمُتَرابِطَةَ: 7 + 4 = ____ ، 4 + 7 = ____ ، 11 − 7 = ____ ، 11 − 4 = ____', family(11, 7, 4), { ...short, visual: tri(11, 7, 4) }),
    q(4, 's93-3', 93, 'check', 'أَكْتُبُ الْحَقائِقَ الْمُتَرابِطَةَ لِلْأَعْدادِ: 8، 13، 5', family(13, 8, 5), { ...short, visual: tri(13, 8, 5) }),
    q(4, 's93-4', 93, 'solve', 'أَكْتَشِفُ الْخَطَأَ: قالَ مُعاذٌ: إِنَّ 9 − 7 = 2 هِيَ مِنَ الْحَقائِقِ الْمُتَرابِطَةِ لِلْأَعْدادِ 7، 16، 9. أَكْتَشِفُ الْخَطَأَ في قَوْلِ مُعاذٍ، ثُمَّ أُصَحِّحُهُ.', 'الْخَطَأُ أَنَّ 9 − 7 = 2 لا تَحْوي الْأَعْدادَ الثَّلاثَةَ. الصَّوابُ: 16 − 7 = 9 (أَوْ 16 − 9 = 7).', { ...short, visual: tri(16, 7, 9) }),
    q(4, 'e41-2', 41, 'practice', 'أَكْتُبُ الْحَقائِقَ الْمُتَرابِطَةَ لِلْأَعْدادِ: 7، 14، 7، مُفَسِّرًا سَبَبَ وُجودِ حَقيقَتَيْنِ مُتَرابِطَتَيْنِ فَقَطْ.', '7 + 7 = 14، 14 − 7 = 7؛ لِأَنَّ الْعَدَدَيْنِ الْمَجْموعَيْنِ مُتَساوِيانِ.', { ...ex, ...short, visual: tri(14, 7, 7) }),
    q(4, 's93-2', 93, 'check', 'أَجِدُ ناتِجَ الْجَمْعِ، ثُمَّ أَطْرَحُ لِأُكْمِلَ الْحَقائِقَ الْمُتَرابِطَةَ: 9 + 5 = ____ ، 5 + 9 = ____ ، 14 − 9 = ____ ، 14 − 5 = ____', family(14, 9, 5), { ...short, visual: tri(14, 5, 9) }),
    q(4, 's92-talk', 92, 'check', 'أَكْتُبُ الْحَقائِقَ الْمُتَرابِطَةَ لِلْأَعْدادِ: 11، 5، 6', family(11, 5, 6), { ...short, visual: tri(11, 5, 6) }),
    q(4, 'e41-3', 41, 'practice', 'أَكْتُبُ الْحَقائِقَ الْمُتَرابِطَةَ لِلْعَدَدِ 12 (أَكْتُبُ حَلَّيْنِ مُخْتَلِفَيْنِ).', `مَثَلًا: ${family(12, 5, 7)} ؛ وَحَلٌّ ثانٍ: ${family(12, 8, 4)}`, { ...ex, ...short }),
    q(4, 'e41-1', 41, 'practice', 'أَسْتَعْمِلُ الْأَعْدادَ الْمُعْطاةَ 14، 5، 9 لِكِتابَةِ الْحَقائِقِ الْمُتَرابِطَةِ.', family(14, 5, 9), { ...ex, ...short, visual: tri(14, 5, 9) }),
    q(4, 's93-home', 93, 'home', 'أَكْتُبُ الْحَقائِقَ الْمُتَرابِطَةَ لِلْأَعْدادِ: 19، 11، 8', family(19, 11, 8), { ...short, visual: tri(19, 11, 8) }),
    q(4, 'e41-4', 41, 'practice', 'أَكْتُبُ ثَلاثَةَ أَعْدادٍ يَنْتُجُ مِنْها حَقيقَتانِ مُتَرابِطَتانِ فَقَطْ.', 'مَثَلًا: 4، 4، 8 لِأَنَّ 4 + 4 = 8 وَ 8 − 4 = 4.', { ...ex, ...short }),
    q(4, 's98-7', 98, 'practice', 'أَكْتُبُ الْحَقائِقَ الْمُتَرابِطَةَ لِلْأَعْدادِ: 7، 16، 9', family(16, 7, 9), { ...short, visual: tri(16, 7, 9) }),
  ],
  activities: [
    {
      title: 'مَنْزِلُ الْحَقائِقِ الْمُتَرابِطَةِ',
      materials: ['وَرَقَةٌ بَيْضاءُ', 'أَلْوانٌ', 'قَلَمُ لَوْحٍ', 'مُغَلَّفٌ شَفّافٌ'],
      steps: [
        'أَرْسُمُ مَنْزِلَ الْحَقائِقِ الْمُتَرابِطَةِ عَلى الْوَرَقَةِ، ثُمَّ أُلَوِّنُهُ.',
        'أَضَعُ الْوَرَقَةَ داخِلَ الْمُغَلَّفِ الشَّفّافِ.',
        'أَكْتُبُ بِاسْتِعْمالِ قَلَمِ اللَّوْحِ ثَلاثَةَ أَعْدادٍ في الْفَراغاتِ الظّاهِرَةِ في سَقْفِ الْمَنْزِلِ، توجَدُ بَيْنَها عَلاقاتُ جَمْعٍ وَطَرْحٍ.',
        'أَخْتارُ زَميلًا لي لِكِتابَةِ جُمَلِ الْجَمْعِ وَالطَّرْحِ الَّتي تَرْبِطُ بَيْنَ الْأَعْدادِ الثَّلاثَةِ في الْمَكانِ الْمُخَصَّصِ لَها بِالْمَنْزِلِ.',
        'أَمْسَحُ ما كُتِبَ، ثُمَّ أُكَرِّرُ لِأَعْدادٍ أُخْرى.',
      ],
      page: 85,
    },
  ],
};

/** «أجد العدد المفقود» items. */
const missing = (id: string, page: number, part: BookQuestion['part'], eq: string, answer: number, extra: Extra = {}) =>
  q(5, id, page, part, `أَجِدُ الْعَدَدَ الْمَفْقودَ: ${eq}`, String(answer), extra);

const l5: BookLesson = {
  lessonId: ID(5),
  definitions: [
    {
      term: 'الْعَدَدُ الْمَفْقودُ',
      text: 'لِأَجِدَ الْعَدَدَ الْمَفْقودَ في جُمْلَةِ الْجَمْعِ أَوْ جُمْلَةِ الطَّرْحِ، أَسْتَعْمِلُ الْحَقائِقَ الْمُتَرابِطَةَ.',
      page: 94,
      visual: tri(13, 6, 7, 'right'),
    },
  ],
  examples: [
    {
      problem: 'أَجِدُ الْعَدَدَ الْمَفْقودَ: 6 + ☐ = 13',
      steps: ['أَسْتَعْمِلُ الْحَقائِقَ الْمُتَرابِطَةَ: 13 − 6 = ☐.', '13 − 6 = 7.'],
      answer: '7',
      visual: tri(13, 6, 7, 'right'),
      page: 94,
    },
    {
      problem: 'أَجِدُ الْعَدَدَ الْمَفْقودَ: 16 − ☐ = 11',
      steps: ['أَسْتَعْمِلُ الْحَقائِقَ الْمُتَرابِطَةَ: 16 − 11 = ☐.', '16 − 11 = 5.'],
      answer: '5',
      visual: tri(16, 5, 11, 'left'),
      page: 94,
    },
  ],
  questions: [
    missing('s95-1', 95, 'check', '7 + ☐ = 12', 5),
    missing('s95-2', 95, 'check', '10 − ☐ = 6', 4),
    q(5, 's95-9', 95, 'solve', 'قَرَّرَ خالِدٌ زِيادَةَ عَدَدِ الْأَناشيدِ الَّتي سَيَحْفَظُها مِنْ 12 إِلى 19 لِلْمُشارَكَةِ في مُسابَقَةِ مَدْرَسَتِهِ. كَمْ نَشيدًا زائِدًا عَلى 12 سَيَحْفَظُ خالِدٌ؟ 12 + ☐ = 19', '7'),
    missing('s95-5', 95, 'check', '☐ − 3 = 12', 15),
    q(5, 's99-13', 99, 'practice', 'ما الْعَدَدُ الْمَفْقودُ في جُمْلَةِ الطَّرْحِ: ☐ − 6 = 13؟', '19', { type: 'multiple_choice', options: ['17', '8', '7', '19'] }),
    q(5, 'e42-9', 42, 'practice', 'مَعَ أَريجَ 13 قِطْعَةَ حَلْوى، أَعْطَتْ أُخْتَها عَدَدًا مِنْها، فَبَقِيَ مَعَها 8 قِطَعٍ. كَمْ قِطْعَةَ حَلْوى أَعْطَتْ أَريجُ أُخْتَها؟', '13 − 8 = 5 قِطَعٍ', { ...ex, ...short }),
    missing('s95-3', 95, 'check', '☐ + 9 = 14', 5),
    q(5, 's99-10', 99, 'practice', 'مَعَ سارَةَ 12 حَبَّةَ كَرَزٍ، أَكَلَتْ بَعْضَها، فَبَقِيَ مَعَها 8 حَبّاتٍ. كَمْ حَبَّةَ كَرَزٍ أَكَلَتْ سارَةُ؟', '12 − 8 = 4 حَبّاتٍ', short),
    q(5, 'e42-10', 42, 'practice', 'أَنا عَدَدٌ إِذا طُرِحَ مِنّي 8 أُصْبِحُ 11، فَمَنْ أَنا؟', '19', ex),
    q(5, 's94-talk', 94, 'check', 'كَيْفَ أَجِدُ الْعَدَدَ الْمَفْقودَ في جُمْلَةِ الطَّرْحِ: ☐ − 7 = 4؟', 'أَسْتَعْمِلُ الْحَقائِقَ الْمُتَرابِطَةَ: 7 + 4 = 11، إِذَنِ الْعَدَدُ الْمَفْقودُ 11.', { ...short, visual: tri(11, 7, 4) }),
    missing('s95-4', 95, 'check', '13 + ☐ = 20', 7),
    missing('s95-6', 95, 'check', '☐ − 11 = 8', 19),
    missing('s95-7', 95, 'check', '8 + ☐ = 15', 7),
    missing('s95-8', 95, 'check', '18 − ☐ = 6', 12),
    missing('e42-1', 42, 'practice', '8 + ☐ = 16', 8, ex),
    missing('e42-2', 42, 'practice', '☐ + 7 = 13', 6, ex),
    missing('e42-3', 42, 'practice', '14 − ☐ = 8', 6, ex),
    missing('e42-4', 42, 'practice', '17 − ☐ = 9', 8, ex),
    missing('e42-5', 42, 'practice', '7 + ☐ = 13', 6, ex),
    missing('e42-6', 42, 'practice', '☐ + 10 = 15', 5, ex),
    missing('e42-7', 42, 'practice', '☐ + 12 = 19', 7, ex),
    missing('e42-8', 42, 'practice', '9 + ☐ = 17', 8, ex),
    missing('s98-9', 98, 'practice', '15 − ☐ = 6', 9),
    q(5, 's99-18', 99, 'practice', 'أَنا عَدَدٌ عِنْدَما تَجْمَعُني مَعَ الْعَدَدِ 8 يَكونُ النّاتِجُ 14، فَمَنْ أَنا؟', '6'),
  ],
  // Teacher guide, «التدريس» of lesson 5 (guide p. 54A).
  activities: [
    {
      title: 'الْعِلَبُ الثَّلاثُ وَالْعَدَدُ الْمَفْقودُ',
      materials: ['ثَلاثُ عُلَبٍ مَفْتوحَةٍ', 'مُكَعَّباتٌ حَمْراءُ وَخَضْراءُ', 'وَرَقَةٌ عَلَيْها ☐', 'وَرَقَةٌ عَلَيْها الْعَدَدُ 14'],
      steps: [
        'تُوضَعُ في الْعُلْبَةِ الْأولى 6 مُكَعَّباتٍ حَمْراءُ، وَفي الثّانِيَةِ وَرَقَةٌ عَلَيْها ☐، وَفي الثّالِثَةِ الْعَدَدُ 14.',
        'يَسْأَلُ الْمُعَلِّمُ: كَمْ مُكَعَّبًا أَخْضَرَ نَضَعُ في الْعُلْبَةِ الثّانِيَةِ لِيُصْبِحَ الْمَجْموعُ 14؟',
        'تَضَعُ الْمَجْموعَةُ 8 مُكَعَّباتٍ خَضْراءَ في الْعُلْبَةِ الثّانِيَةِ.',
        'تَدْمِجُ الْمُكَعَّباتِ الْحَمْراءَ وَالْخَضْراءَ في عَمودٍ واحِدٍ، وَتَتَأَكَّدُ أَنَّ النّاتِجَ 14.',
      ],
      page: 94,
    },
  ],
};

const lessons: BookLesson[] = [l1, l2, l3, l4, l5];

export default lessons;
