/**
 * Grade 1 maths, semester 1 — the lesson book packs transcribed so far.
 * Pages are the printed page numbers. A book picture (cherries, balls, flowers)
 * is redrawn as counting discs with the same count: the count is the data.
 */
import type { BookPackFile, BookVisual } from '../../bookLessons.ts';

/** `n` objects laid in pairs, as the lesson has the pupil circle them. */
const pairs = (n: number): BookVisual => ({ kind: 'counters', mode: 'groups', shape: 'circle', paired: true, groups: [{ n }] });
const PARITY = ['زَوْجِيٌّ', 'فَرْدِيٌّ'];
const EVEN = PARITY[0]!;
const ODD = PARITY[1]!;

/** «أحوّط أزواجًا لأحدد إذا كان العدد زوجيًا أم فرديًا» — student book p. 39, items 1-4. */
const circlePairs = (id: string, n: number) => ({
  id,
  type: 'multiple_choice' as const,
  stem: 'أُحَوِّطُ أَزْواجًا لِأُحَدِّدَ إِذا كانَ الْعَدَدُ زَوْجِيًّا أَمْ فَرْدِيًّا:',
  options: PARITY,
  answer: n % 2 === 0 ? EVEN : ODD,
  visual: pairs(n),
  goals: [0],
  page: 39,
  part: 'check' as const,
});

/** «أمثل العدد بالمكعبات ثم أكوّن منها أزواجًا» — p. 39, items 5-6: the number alone, the model is the pupil's. */
const fromNumber = (id: string, n: number) => ({
  id,
  type: 'multiple_choice' as const,
  stem: `أُمَثِّلُ الْعَدَدَ ${n} بِالْمُكَعَّباتِ، ثُمَّ أُكَوِّنُ مِنْها أَزْواجًا لِأُحَدِّدَ إِذا كانَ الْعَدَدُ زَوْجِيًّا أَمْ فَرْدِيًّا.`,
  options: PARITY,
  answer: n % 2 === 0 ? EVEN : ODD,
  goals: [0],
  page: 39,
  part: 'check' as const,
});

const pack: BookPackFile = {
  sourceId: 'g1-math-s1-student-book',
  lessons: [
    {
      lessonId: 'kbl-g1-math-s1-nccd-u1_l6',
      definitions: [
        {
          term: 'عَدَدٌ زَوْجِيٌّ',
          text: 'أُمَثِّلُ الْعَدَدَ بِالْمُكَعَّباتِ، ثُمَّ أُكَوِّنُ مِنْها أَزْواجًا، فَإِذا بَقِيَ مُكَعَّبٌ واحِدٌ كانَ الْعَدَدُ فَرْدِيًّا، وَإِلّا كانَ زَوْجِيًّا. الْعَدَدُ 4 عَدَدٌ زَوْجِيٌّ.',
          page: 38,
          visual: pairs(4),
        },
        {
          term: 'عَدَدٌ فَرْدِيٌّ',
          text: 'إِذا بَقِيَ مُكَعَّبٌ واحِدٌ كانَ الْعَدَدُ فَرْدِيًّا. الْعَدَدُ 3 عَدَدٌ فَرْدِيٌّ.',
          page: 38,
          visual: pairs(3),
        },
      ],
      examples: [
        {
          problem: 'هَلْ يُمْكِنُ وَضْعُ التُّفّاحاتِ جَميعِها في أَزْواجٍ؟',
          steps: ['أُكَوِّنُ أَزْواجًا مِنَ التُّفّاحِ.', 'بَقِيَتْ تُفّاحَةٌ واحِدَةٌ بِلا زَوْجٍ.'],
          answer: 'لا، الْعَدَدُ 9 عَدَدٌ فَرْدِيٌّ.',
          visual: pairs(9),
          page: 38,
        },
      ],
      questions: [
        circlePairs('g1-u1l6-s39-1', 6),
        circlePairs('g1-u1l6-s39-2', 7),
        circlePairs('g1-u1l6-s39-3', 8),
        circlePairs('g1-u1l6-s39-4', 11),
        fromNumber('g1-u1l6-s39-5', 10),
        fromNumber('g1-u1l6-s39-6', 12),
        {
          id: 'g1-u1l6-s38-talk',
          type: 'short_answer',
          stem: 'كَيْفَ أُحَدِّدُ إِذا كانَ الْعَدَدُ 6 زَوْجِيًّا أَمْ فَرْدِيًّا؟',
          answer: 'أُمَثِّلُ الْعَدَدَ 6 وَأُكَوِّنُ أَزْواجًا، فَلا يَبْقى شَيْءٌ، إِذَنْ هُوَ زَوْجِيٌّ.',
          goals: [0],
          page: 38,
          part: 'check',
        },
        {
          id: 'g1-u1l6-s39-7',
          type: 'short_answer',
          stem: 'أَخْتارُ عَدَدًا مِنْ 17 إِلى 20، ثُمَّ أَرْسُمُ دَوائِرَ لِتَمْثيلِ الْعَدَدِ، ثُمَّ أُحَوِّطُ أَزْواجًا لِأُحَدِّدَ إِذا كانَ الْعَدَدُ زَوْجِيًّا أَمْ فَرْدِيًّا.',
          answer: '17 و19 فَرْدِيّانِ، و18 و20 زَوْجِيّانِ.',
          goals: [0],
          page: 39,
          part: 'solve',
        },
        {
          id: 'g1-u1l6-e20-1',
          type: 'short_answer',
          stem: 'كَمْ عَدَدُ الْوَرْداتِ؟ هَلْ عَدَدُها زَوْجِيٌّ أَمْ فَرْدِيٌّ؟',
          answer: '11، وَهُوَ عَدَدٌ فَرْدِيٌّ.',
          visual: pairs(11),
          goals: [0],
          page: 20,
          book: 'exercise',
          part: 'practice',
        },
        {
          id: 'g1-u1l6-e20-3',
          type: 'short_answer',
          stem: 'أَيُّ الْأَعْدادِ الْآتِيَةِ زَوْجِيٌّ: 15، 10، 8، 6، 12، 5، 14، 19، 17؟',
          answer: '10، 8، 6، 12، 14',
          goals: [0],
          page: 20,
          book: 'exercise',
          part: 'practice',
        },
        {
          id: 'g1-u1l6-s39-home',
          type: 'short_answer',
          stem: 'يَذْكُرُ أَحَدُ أَفْرادِ أُسْرَتي عَدَدًا مِنْ 1 إِلى 12، ثُمَّ أُمَثِّلُهُ بِالْأَزْرارِ، وَأُبَيِّنُ إِنْ كانَ زَوْجِيًّا أَمْ فَرْدِيًّا.',
          answer: 'تَخْتَلِفُ الْإِجاباتُ: يَبْقى زِرٌّ واحِدٌ مَعَ الْعَدَدِ الْفَرْدِيِّ.',
          goals: [0],
          page: 39,
          part: 'home',
        },
      ],
      activities: [
        {
          title: 'أَزْواجٌ: زَوْجِيٌّ أَمْ فَرْدِيٌّ',
          materials: ['مُكَعَّباتُ عَدٍّ', 'أَزْرارٌ'],
          steps: [
            'يُمَثِّلُ كُلُّ طالِبٍ عَدَدًا بِالْمُكَعَّباتِ.',
            'يُكَوِّنُ مِنَ الْمُكَعَّباتِ أَزْواجًا.',
            'إِذا بَقِيَ مُكَعَّبٌ واحِدٌ قالَ: فَرْدِيٌّ، وَإِلّا قالَ: زَوْجِيٌّ.',
          ],
          page: 38,
        },
      ],
    },
  ],
};

export default pack;
