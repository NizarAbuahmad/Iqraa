/** Grade 1 maths, unit 9 — book packs. Printed page numbers. */
import type { BookLesson, BookQuestion, BookVisual } from '../../../bookLessons.ts';

/** A circle cut into equal sectors, or a strip cut into equal parts; `shaded` of them coloured. */
const circle = (parts: number, shaded = 0): BookVisual => ({ kind: 'fraction', shape: 'circle', parts, shaded });
const bar = (parts: number, shaded = 0): BookVisual => ({ kind: 'fraction', shape: 'bar', parts, shaded });
/** A square or rectangle cut as the page cuts it; cells count from the top left, row by row (`diagonals`: clockwise from the top). */
const cut = (shape: 'square' | 'rectangle', how: { cols?: number; rows?: number; widths?: number[]; heights?: number[]; diagonals?: 1 | 2 } = {}, shaded: number[] = []): BookVisual =>
  ({ kind: 'cut', shape, ...how, shaded });
const square = (how?: Parameters<typeof cut>[1], shaded?: number[]) => cut('square', how, shaded);
const rectangle = (how?: Parameters<typeof cut>[1], shaded?: number[]) => cut('rectangle', how, shaded);
/** For a question that names the colour: `n` of them, the one at `red` red and the others `rest`. */
const redOne = (icon: string, n: number, red: number, rest: 'green' | 'none', other = icon): BookVisual => ({
  kind: 'objects', ltr: true, items: Array.from({ length: n }, (_, i) => (i === red ? { icon, color: 'red' } : { icon: other, color: rest })),
});
/** A set as the page lays it out, left to right; the members at `marked` are the coloured ones. */
const set = (icon: string, n: number, marked: number[] = []): BookVisual => ({
  kind: 'objects', ltr: true, items: Array.from({ length: n }, (_, i) => ({ icon, ...(marked.includes(i) ? { marked: true } : {}) })),
});

const HALF = '1/2';
const QUARTER = '1/4';
const YES_NO = ['نَعَمْ', 'لا'];

const item = (
  id: string, type: BookQuestion['type'], stem: string, answer: string, visual: BookVisual | undefined,
  page: number, part: BookQuestion['part'], options?: string[], exercise = false,
): BookQuestion => ({
  id, type, stem, ...(options ? { options } : {}), answer, ...(visual ? { visual } : {}), goals: [0], page, part,
  ...(exercise ? { book: 'exercise' as const } : {}),
});

/** «أكتب عدد الأجزاء المتطابقة». */
const countParts = (id: string, parts: number, visual: BookVisual, page: number, part: BookQuestion['part'], exercise = false) =>
  item(id, 'short_answer', 'أَكْتُبُ عَدَدَ الْأَجْزاءِ الْمُتَطابِقَةِ:', String(parts), visual, page, part, undefined, exercise);

/** «أحوط الشكل الذي يمثل ... وأضع ✗ على الذي لا يمثل ...», one shape at a time. */
const represents = (id: string, word: string, yes: boolean, visual: BookVisual, page: number, part: BookQuestion['part'], exercise = false) =>
  item(id, 'true_false', `هَلْ يُمَثِّلُ الْجُزْءُ الْمُلَوَّنُ في الشَّكْلِ ${word}؟`, yes ? 'نَعَمْ' : 'لا', visual, page, part, YES_NO, exercise);

/** «ألوّن نصف/ربع الشكل، ثم أكتب الكسر». */
const colorAndWrite = (id: string, word: 'نِصْفَ' | 'رُبْعَ', shapeName: string, visual: BookVisual | undefined, page: number, part: BookQuestion['part'], exercise = false) =>
  item(id, 'short_answer', `أُلَوِّنُ ${word} ${shapeName}، ثُمَّ أَكْتُبُ الْكَسْرَ الَّذي يُمَثِّلُ عَدَدَ الْأَجْزاءِ الَّتي لَوَّنْتُها.`,
    word === 'نِصْفَ' ? 'أُلَوِّنُ جُزْءًا واحِدًا مِنْ جُزْأَيْنِ: 1/2' : 'أُلَوِّنُ جُزْءًا واحِدًا مِنْ 4 أَجْزاءٍ: 1/4', visual, page, part, undefined, exercise);

/** «ألوّن جزءًا واحدًا من كل مجموعة، ثم أكتب الكسر». */
const colorOne = (id: string, things: string, n: number, icon: string, page: number, part: BookQuestion['part'], exercise = false) =>
  item(id, 'short_answer', `أُلَوِّنُ جُزْءًا واحِدًا مِنْ مَجْموعَةِ ${things}، ثُمَّ أَكْتُبُ الْكَسْرَ الَّذي يُعَبِّرُ عَنِ الْجُزْءِ الْمُلَوَّنِ.`,
    `أُلَوِّنُ واحِدًا مِنْ ${n}: 1/${n}`, set(icon, n), page, part, undefined, exercise);

/** «أكتب الكسر الذي يعبر عن عدد الأجزاء الملونة في المجموعة». */
const writeColored = (id: string, things: string, icon: string, n: number, at: number, page: number, part: BookQuestion['part'], exercise = false) =>
  item(id, 'short_answer', `أَكْتُبُ الْكَسْرَ الَّذي يُعَبِّرُ عَنْ عَدَدِ الْأَجْزاءِ الْمُلَوَّنَةِ في مَجْموعَةِ ${things}:`,
    `1/${n}`, set(icon, n, [at]), page, part, undefined, exercise);

const lessons: BookLesson[] = [
  {
    lessonId: 'kbl-g1-math-s2-nccd-u9_l1',
    definitions: [
      {
        term: 'الْكُلُّ وَالْأَجْزاءُ الْمُتَطابِقَةُ',
        text: 'يُمْكِنُ تَقْسيمُ الْكُلِّ إِلى أَجْزاءٍ مُتَطابِقَةٍ. الْأَجْزاءُ الْمُتَطابِقَةُ مِنَ الْكُلِّ لَها نَفْسُ الشَّكْلِ وَالْمَقاسِ.',
        page: 50,
        visual: rectangle({ cols: 2, rows: 2 }),
      },
      { term: 'أَجْزاءٌ غَيْرُ مُتَطابِقَةٍ', text: '4 أَجْزاءٍ غَيْرِ مُتَطابِقَةٍ.', page: 50, visual: rectangle({ cols: 2, rows: 2, widths: [2, 1], heights: [3, 1] }) },
    ],
    examples: [
      {
        problem: 'تَقاسَمَ أَيْهَمُ مَعَ أُخْتِهِ قِطْعَةَ الْبَسْكَويتِ، فَأَخَذَ أَحَدُهُما جُزْءًا كَبيرًا وَالْآخَرُ جُزْءًا صَغيرًا. هَلْ هذِهِ الْقِسْمَةُ عادِلَةٌ؟',
        steps: ['أُقارِنُ بَيْنَ الْجُزْأَيْنِ.', 'الْجُزْآنِ لَيْسَ لَهُما الْمَقاسُ نَفْسُهُ.'],
        answer: 'لا، الْقِسْمَةُ غَيْرُ عادِلَةٍ؛ لِأَنَّ الْجُزْأَيْنِ غَيْرُ مُتَطابِقَيْنِ.',
        page: 50,
      },
      {
        problem: 'كَمْ جُزْءًا مُتَطابِقًا في الشَّكْلِ؟',
        steps: ['الْأَجْزاءُ لَها نَفْسُ الشَّكْلِ وَالْمَقاسِ.', 'أَعُدُّ الْأَجْزاءَ: 4.'],
        answer: '4 أَجْزاءٍ مُتَطابِقَةٍ.',
        visual: rectangle({ cols: 2, rows: 2 }),
        page: 50,
      },
    ],
    questions: [
      // NEEDS-KIND: triangles, hexagons, stars and circles cut unequally (p. 51 items 1-5, p. 60 items 1 and 3).
      countParts('g1-u9l1-s51-7', 3, circle(3), 51, 'check'),
      countParts('g1-u9l1-s51-6', 3, square({ rows: 3 }), 51, 'check'),
      item('g1-u9l1-e22-1a', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'لا', square({ cols: 2, rows: 2, widths: [3, 5] }), 22, 'practice', YES_NO, true),
      item('g1-u9l1-s60-2a', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'نَعَمْ', square({ rows: 4 }, [0, 1, 2, 3]), 60, 'practice', YES_NO),
      item('g1-u9l1-s60-2b', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'لا', square({ rows: 4, heights: [1, 4, 1, 2] }, [0, 1, 2, 3]), 60, 'practice', YES_NO),
      countParts('g1-u9l1-e22-3', 2, rectangle({ cols: 2 }), 22, 'practice', true),
      countParts('g1-u9l1-e22-4', 4, square({ cols: 2, rows: 2 }), 22, 'practice', true),
      item('g1-u9l1-s51-8', 'short_answer', 'التَّفْكيرُ الْمَنْطِقِيُّ: أَرْسُمُ مُسْتَطيلًا عَلى الشَّبَكَةِ الْمُنَقَّطَةِ، ثُمَّ أُقَسِّمُهُ إِلى ثَلاثَةِ أَجْزاءٍ مُتَطابِقَةٍ.',
        'أَرْسُمُ مُسْتَطيلًا وَأُقَسِّمُهُ إِلى 3 أَجْزاءٍ لَها نَفْسُ الشَّكْلِ وَالْمَقاسِ.', rectangle(), 51, 'solve'),
      item('g1-u9l1-s50-talk', 'short_answer', 'كَيْفَ أَعْرِفُ أَنَّ الْأَجْزاءَ مُتَطابِقَةٌ في أَحَدِ الْأَشْكالِ؟', 'تَكونُ لَها نَفْسُ الشَّكْلِ وَالْمَقاسِ.', rectangle({ cols: 2, rows: 2 }), 50, 'check'),
      countParts('g1-u9l1-e22-2', 3, circle(3), 22, 'practice', true),
      countParts('g1-u9l1-s60-4', 4, bar(4, 4), 60, 'practice'),
      countParts('g1-u9l1-s60-5', 4, square({ diagonals: 2 }, [0, 1, 2, 3]), 60, 'practice'),
      item('g1-u9l1-e22-1b', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'نَعَمْ', square({ cols: 2, rows: 2 }), 22, 'practice', YES_NO, true),
      item('g1-u9l1-e22-1c', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'لا', square({ cols: 2, rows: 2, widths: [5, 3] }), 22, 'practice', YES_NO, true),
      item('g1-u9l1-e22-1d', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'لا', rectangle({ cols: 2, widths: [2, 5] }), 22, 'practice', YES_NO, true),
      item('g1-u9l1-e22-1e', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'لا', square({ cols: 2, widths: [3, 1] }), 22, 'practice', YES_NO, true),
      item('g1-u9l1-e22-1f', 'true_false', 'هَلْ أَجْزاءُ الشَّكْلِ مُتَطابِقَةٌ؟', 'نَعَمْ', rectangle({ cols: 2 }), 22, 'practice', YES_NO, true),
      item('g1-u9l1-e22-5', 'short_answer', 'أُقَسِّمُ كُلًّا مِنَ الْأَشْكالِ الْآتِيَةِ: مُسْتَطيلًا، وَمُرَبَّعًا، وَمُعَيَّنًا، وَدائِرَةً، إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ.',
        'أَرْسُمُ خَطَّيْنِ في كُلِّ شَكْلٍ لِيَصيرَ 4 أَجْزاءٍ لَها نَفْسُ الشَّكْلِ وَالْمَقاسِ.', { kind: 'shapes', items: ['rectangle', 'square', 'rhombus', 'circle'] }, 22, 'practice', undefined, true),
      item('g1-u9l1-s51-home', 'short_answer', 'أُقَسِّمُ رَغيفًا مِنَ الْخُبْزِ إِلى أَرْبَعَةِ أَجْزاءٍ مُتَطابِقَةٍ.', 'أَقْطَعُ الرَّغيفَ إِلى 4 أَجْزاءٍ لَها نَفْسُ الشَّكْلِ وَالْمَقاسِ.', { kind: 'objects', items: [{ icon: '🍞' }] }, 51, 'home'),
    ],
    activities: [
      {
        title: 'أَقْسِمُ رَغيفَ الْخُبْزِ',
        materials: ['رَغيفُ خُبْزٍ', 'وَرَقٌ'],
        steps: [
          'أُعْطي الطِّفْلَ رَغيفًا مِنَ الْخُبْزِ.',
          'أَطْلُبُ إِلَيْهِ تَقْسيمَهُ إِلى أَرْبَعَةِ أَجْزاءٍ مُتَطابِقَةٍ.',
          'يُقارِنُ الْأَجْزاءَ وَيَتَأَكَّدُ أَنَّ لَها نَفْسَ الشَّكْلِ وَالْمَقاسِ.',
        ],
        page: 51,
      },
    ],
  },
  {
    lessonId: 'kbl-g1-math-s2-nccd-u9_l2',
    definitions: [
      {
        term: 'النِّصْفُ',
        text: 'إِذا قَسَّمْتُ الْكُلَّ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ، فَإِنَّني أُسَمّي كُلَّ جُزْءٍ النِّصْفَ، وَأَكْتُبُهُ 1/2. 1 جُزْءٌ مِنْ 2 جُزْأَيْنِ مُتَطابِقَيْنِ يُمَثِّلُ 1/2.',
        page: 52,
        visual: rectangle({ cols: 2 }, [0]),
      },
      { term: 'الْكَسْرُ', text: 'يُسَمّى 1/2 كَسْرًا.', page: 52, visual: circle(2, 1) },
    ],
    examples: [
      {
        problem: 'إِذا قَسَّمْتُ تُفّاحَةً إِلى جُزْأَيْنِ مُتَطابِقَيْنِ، فَماذا أُسَمّي كُلَّ جُزْءٍ؟',
        steps: ['التُّفّاحَةُ هِيَ الْكُلُّ.', 'قُسِّمَتْ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ.'],
        answer: 'كُلُّ جُزْءٍ نِصْفٌ: 1/2.',
        visual: circle(2, 1),
        page: 52,
      },
    ],
    questions: [
      represents('g1-u9l2-s53-1', 'النِّصْفَ', true, circle(2, 1), 53, 'check'),
      represents('g1-u9l2-s53-2', 'النِّصْفَ', false, circle(8, 3), 53, 'check'),
      represents('g1-u9l2-s53-3', 'النِّصْفَ', true, rectangle({ diagonals: 1 }, [0]), 53, 'check'),
      colorAndWrite('g1-u9l2-e23-2', 'نِصْفَ', 'الْمُسْتَطيلِ', rectangle({ diagonals: 1 }), 23, 'practice', true),
      item('g1-u9l2-s53-9', 'short_answer', 'الْحِسُّ الْعَدَدِيُّ: بِكَمْ طَريقَةً يُمْكِنُ قِسْمَةُ الْوَرَقَةِ الْمُسْتَطيلَةِ إِلى نِصْفَيْنِ؟',
        'بِأَكْثَرَ مِنْ طَريقَةٍ: طولِيًّا، وَعَرْضِيًّا، وَقُطْرِيًّا.', rectangle(), 53, 'solve'),
      represents('g1-u9l2-e23-5', 'النِّصْفَ', false, square({ cols: 2, rows: 2 }, [0]), 23, 'practice', true),
      // NEEDS-KIND: the pentagon, star, heart, semicircle and hexagon cut in two are kept in words (p. 53 items 7-8, p. 60 items 14-15, exercise p. 23 item 3).
      colorAndWrite('g1-u9l2-s53-7', 'نِصْفَ', 'شَكْلٍ خُماسِيٍّ مُقَسَّمٍ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ', undefined, 53, 'check'),
      colorAndWrite('g1-u9l2-s53-8', 'نِصْفَ', 'نَجْمَةٍ مُقَسَّمَةٍ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ', undefined, 53, 'check'),
      represents('g1-u9l2-s60-7', 'النِّصْفَ', true, circle(2, 1), 60, 'practice'),
      represents('g1-u9l2-s60-9', 'النِّصْفَ', true, rectangle({ cols: 2 }, [0]), 60, 'practice'),
      // The book colours two opposite quarters; the drawing colours two neighbouring ones.
      represents('g1-u9l2-e23-6', 'النِّصْفَ', true, circle(4, 2), 23, 'practice', true),
      item('g1-u9l2-e23-1a', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ؟', 'نَعَمْ', circle(2), 23, 'practice', YES_NO, true),
      item('g1-u9l2-e23-1b', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ؟', 'لا', circle(3), 23, 'practice', YES_NO, true),
      item('g1-u9l2-e23-1c', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ؟', 'نَعَمْ', square({ cols: 2 }), 23, 'practice', YES_NO, true),
      item('g1-u9l2-e23-1d', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ؟', 'نَعَمْ', rectangle({ cols: 2 }), 23, 'practice', YES_NO, true),
      item('g1-u9l2-e23-1e', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ؟', 'لا', rectangle({ rows: 2, heights: [1, 4] }), 23, 'practice', YES_NO, true),
      colorAndWrite('g1-u9l2-e23-3', 'نِصْفَ', 'شَكْلٍ سُداسِيٍّ مُقَسَّمٍ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ', undefined, 23, 'practice', true),
      colorAndWrite('g1-u9l2-s60-14', 'نِصْفَ', 'قَلْبٍ مُقَسَّمٍ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ', undefined, 60, 'practice'),
      colorAndWrite('g1-u9l2-s60-15', 'نِصْفَ', 'نِصْفِ دائِرَةٍ مُقَسَّمٍ إِلى جُزْأَيْنِ مُتَطابِقَيْنِ', undefined, 60, 'practice'),
      item('g1-u9l2-s52-talk', 'short_answer', 'ماذا يَعْني النِّصْفُ؟', 'جُزْءٌ واحِدٌ مِنْ جُزْأَيْنِ مُتَطابِقَيْنِ مِنَ الْكُلِّ، وَيُكْتَبُ 1/2.', circle(2, 1), 52, 'check'),
      item('g1-u9l2-s53-home', 'short_answer', 'أَطْوي وَرَقَةً إِلى جُزْأَيْنِ مُتَطابِقَيْنِ، ثُمَّ أُحَدِّدُ الْجُزْءَ الَّذي يُمَثِّلُ النِّصْفَ.', 'أَيُّ واحِدٍ مِنَ الْجُزْأَيْنِ يُمَثِّلُ النِّصْفَ 1/2.', rectangle({ cols: 2 }, [0]), 53, 'home'),
    ],
    activities: [
      {
        title: 'أَطْوي الْوَرَقَةَ إِلى نِصْفَيْنِ',
        materials: ['وَرَقَةٌ', 'أَقْلامُ تَلْوينٍ'],
        steps: [
          'أُعْطي الطِّفْلَ وَرَقَةً.',
          'أَطْلُبُ إِلَيْهِ طَيَّها إِلى جُزْأَيْنِ مُتَطابِقَيْنِ.',
          'يُلَوِّنُ الْجُزْءَ الَّذي يُمَثِّلُ النِّصْفَ وَيَكْتُبُ 1/2.',
        ],
        page: 53,
      },
    ],
  },
  {
    lessonId: 'kbl-g1-math-s2-nccd-u9_l3',
    definitions: [
      {
        term: 'الرُّبْعُ',
        text: 'إِذا قَسَّمْتُ الْكُلَّ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ، فَإِنَّني أُسَمّي كُلَّ جُزْءٍ الرُّبْعَ، وَأَكْتُبُهُ 1/4. 1 جُزْءٌ مِنْ 4 أَجْزاءٍ مُتَطابِقَةٍ يُمَثِّلُ 1/4.',
        page: 54,
        visual: bar(4, 1),
      },
    ],
    examples: [
      {
        problem: 'قَسَّمَ رَيّانُ فَطيرَةَ الْبيتزا إِلى أَرْبَعَةِ أَجْزاءٍ مُتَطابِقَةٍ، ثُمَّ أَكَلَ أَحَدَ الْأَجْزاءِ. ما الْكَسْرُ الدّالُّ عَلى الْجُزْءِ الَّذي أَكَلَهُ رَيّانُ؟',
        steps: ['الْبيتزا 4 أَجْزاءٍ مُتَطابِقَةٍ.', 'أَكَلَ رَيّانُ جُزْءًا واحِدًا مِنْها.'],
        answer: '1/4',
        visual: circle(4, 1),
        page: 54,
      },
    ],
    questions: [
      represents('g1-u9l3-s55-1', 'الرُّبْعَ', true, square({ cols: 2, rows: 2 }, [3]), 55, 'check'),
      represents('g1-u9l3-s55-2', 'الرُّبْعَ', false, circle(4, 2), 55, 'check'),
      represents('g1-u9l3-s55-4', 'الرُّبْعَ', true, square({ diagonals: 2 }, [0]), 55, 'check'),
      colorAndWrite('g1-u9l3-s55-8', 'رُبْعَ', 'الدّائِرَةِ', circle(4), 55, 'check'),
      // NEEDS-KIND: triangles, hexagons, rhombus and octagon cut in four, and unequal cuts (p. 55 items 3, 5-7, 9; p. 60-61 items 11-12, 16-17, 20b).
      item('g1-u9l3-s55-9', 'multiple_choice', 'أَكْتَشِفُ الْخَطَأَ: مُعَيَّنٌ قُسِّمَ بِخَطَّيْنِ إِلى 3 أَجْزاءٍ: جُزْءٌ أَوْسَطُ كَبيرٌ، وَمُثَلَّثانِ صَغيرانِ. لُوِّنَ الْمُثَلَّثُ الْعُلْوِيُّ. قالَتْ يارا: «إِنَّ الْجُزْءَ الْمُلَوَّنَ يُمَثِّلُ رُبْعًا». هَلْ قَوْلُ يارا صَحيحٌ؟ أُبَرِّرُ إِجابَتي.',
        'لا، لِأَنَّ الْأَجْزاءَ غَيْرُ مُتَطابِقَةٍ.', undefined, 55, 'solve', ['نَعَمْ، لِأَنَّ جُزْءًا واحِدًا مُلَوَّنٌ.', 'لا، لِأَنَّ الْأَجْزاءَ غَيْرُ مُتَطابِقَةٍ.']),
      represents('g1-u9l3-e24-5', 'الرُّبْعَ', false, circle(2, 1), 24, 'practice', true),
      colorAndWrite('g1-u9l3-e24-3', 'رُبْعَ', 'الْمُسْتَطيلِ', rectangle({ cols: 2, rows: 2 }), 24, 'practice', true),
      represents('g1-u9l3-e24-6', 'الرُّبْعَ', false, rectangle({ cols: 2, rows: 2 }, [0, 1, 2]), 24, 'practice', true),
      represents('g1-u9l3-s60-10', 'الرُّبْعَ', true, square({ cols: 4 }, [2]), 60, 'practice'),
      represents('g1-u9l3-s60-13', 'الرُّبْعَ', false, circle(4, 2), 60, 'practice'),
      represents('g1-u9l3-s61-20a', 'الرُّبْعَ', true, square({ rows: 4 }, [2]), 61, 'practice'),
      represents('g1-u9l3-s61-20c', 'الرُّبْعَ', false, square({ rows: 4 }, [0, 1, 2]), 61, 'practice'),
      represents('g1-u9l3-s61-20d', 'الرُّبْعَ', false, square({ rows: 4 }, [1, 2]), 61, 'practice'),
      represents('g1-u9l3-e24-4', 'الرُّبْعَ', true, square({ cols: 2, rows: 2 }, [0]), 24, 'practice', true),
      colorAndWrite('g1-u9l3-e24-2', 'رُبْعَ', 'الدّائِرَةِ', circle(4), 24, 'practice', true),
      colorAndWrite('g1-u9l3-s55-7', 'رُبْعَ', 'مُعَيَّنٍ مُقَسَّمٍ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ', undefined, 55, 'check'),
      colorAndWrite('g1-u9l3-s61-16', 'رُبْعَ', 'مُثَلَّثٍ مُقَسَّمٍ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ', undefined, 61, 'practice'),
      colorAndWrite('g1-u9l3-s61-17', 'رُبْعَ', 'شَكْلٍ مُثَمَّنٍ مُقَسَّمٍ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ', undefined, 61, 'practice'),
      item('g1-u9l3-e24-1a', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ؟', 'نَعَمْ', bar(4), 24, 'practice', YES_NO, true),
      item('g1-u9l3-e24-1b', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ؟', 'لا', bar(2), 24, 'practice', YES_NO, true),
      item('g1-u9l3-e24-1c', 'true_false', 'هَلْ قُسِّمَ الشَّكْلُ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ؟', 'نَعَمْ', circle(4), 24, 'practice', YES_NO, true),
      item('g1-u9l3-s54-talk', 'short_answer', 'فيمَ يَخْتَلِفُ النِّصْفُ عَنِ الرُّبْعِ؟', 'النِّصْفُ جُزْءٌ مِنْ جُزْأَيْنِ مُتَطابِقَيْنِ، وَالرُّبْعُ جُزْءٌ مِنْ 4 أَجْزاءٍ مُتَطابِقَةٍ.', circle(4, 1), 54, 'check'),
      item('g1-u9l3-s55-home', 'short_answer', 'أَمامي قِطْعَةُ شوكولاتَةٍ مُقَسَّمَةٌ إِلى 4 أَجْزاءٍ مُتَطابِقَةٍ. أُحَدِّدُ جُزْءًا يُمَثِّلُ رُبْعًا، ثُمَّ أَكْتُبُ الْكَسْرَ الَّذي يَدُلُّ عَلى ذلِكَ.', 'أَيُّ جُزْءٍ واحِدٍ مِنَ الْأَرْبَعَةِ: 1/4', bar(4), 55, 'home'),
    ],
    activities: [
      {
        title: 'تُفّاحاتُ الْكُسورِ',
        materials: ['8 بِطاقاتٍ: عَلى 4 مِنْها 1/2 وَعَلى 4 مِنْها 1/4', 'أَقْلامُ تَلْوينٍ', 'وَرَقَةُ رَسْمِ التُّفّاحاتِ'],
        steps: [
          'يَلْعَبُ كُلُّ طالِبَيْنِ مَعًا بَعْدَ إِشارَةِ الْمُعَلِّمِ.',
          'يَخْلِطانِ الْبِطاقاتِ الثَّمانِيَ وَيَضَعانِها مَقْلوبَةً.',
          'يَسْحَبُ اللّاعِبُ بِطاقَةً وَيَخْتارُ التُّفّاحَةَ الْمُناسِبَةَ لِلتَّعْبيرِ عَنِ الْكَسْرِ، ثُمَّ يُلَوِّنُها.',
          'يَفوزُ مَنْ يُكْمِلُ أَوَّلًا تَمْثيلَ الْكُسورِ في وَرَقَتِهِ بِصورَةٍ صَحيحَةٍ.',
        ],
        page: 58,
      },
    ],
  },
  {
    lessonId: 'kbl-g1-math-s2-nccd-u9_l4',
    definitions: [
      {
        term: 'الْكَسْرُ كَجُزْءٍ مِنْ مَجْموعَةٍ',
        text: 'يُمْكِنُني التَّعْبيرُ عَنْ جُزْءٍ واحِدٍ مِنْ مَجْموعَةٍ بِاسْتِعْمالِ الْكُسورِ. 1/4 الْمَجْموعَةِ لَوْنُها أَحْمَرُ.',
        page: 56,
        visual: redOne('▲', 4, 0, 'none', '△'),
      },
      { term: 'نِصْفُ الْمَجْموعَةِ', text: '1/2 الْمَجْموعَةِ لَوْنُها أَحْمَرُ.', page: 56, visual: redOne('■', 2, 0, 'none', '□') },
    ],
    examples: [
      {
        problem: 'أَنْهَتْ غادَةُ تَلْوينَ حَلَزونٍ مِنْ أَرْبَعَةِ حَلَزوناتٍ في دَفْتَرِ الرَّسْمِ. ما الْكَسْرُ الدّالُّ عَلى ذلِكَ؟',
        steps: ['عَدَدُ الْحَلَزوناتِ 4.', 'لُوِّنَ مِنْها حَلَزونٌ واحِدٌ.'],
        answer: '1/4 الْمَجْموعَةِ مُلَوَّنٌ.',
        visual: set('🐌', 4, [0]),
        page: 56,
      },
    ],
    questions: [
      writeColored('g1-u9l4-s57-1', 'مُثَلَّثاتٍ', '▲', 2, 1, 57, 'check'),
      writeColored('g1-u9l4-s57-2', 'نُجومٍ', '★', 4, 3, 57, 'check'),
      colorOne('g1-u9l4-s57-5', 'الْوُجوهِ', 4, '🙂', 57, 'check'),
      colorOne('g1-u9l4-s57-6', 'السَّهْمَيْنِ', 2, '⬇', 57, 'check'),
      item('g1-u9l4-s57-7', 'multiple_choice', 'أَيُّها مُخْتَلِفٌ؟ أُحَوِّطُ الْمَجْموعَةَ الْمُخْتَلِفَةَ: مِظَلَّتانِ واحِدَةٌ مِنْهُما مُلَوَّنَةٌ، وَشاشَتانِ واحِدَةٌ مِنْهُما مُلَوَّنَةٌ، وَأَرْبَعُ قُبَّعاتٍ واحِدَةٌ مِنْها مُلَوَّنَةٌ.',
        'مَجْموعَةُ الْقُبَّعاتِ', undefined, 57, 'solve', ['مَجْموعَةُ الْمِظَلّاتِ', 'مَجْموعَةُ الشّاشاتِ', 'مَجْموعَةُ الْقُبَّعاتِ']),
      colorOne('g1-u9l4-e25-2', 'رُقاقاتِ الثَّلْجِ', 4, '❄', 25, 'practice', true),
      writeColored('g1-u9l4-s57-3', 'قُلوبٍ', '♥', 4, 1, 57, 'check'),
      writeColored('g1-u9l4-s57-4', 'مُرَبَّعاتٍ', '■', 2, 1, 57, 'check'),
      colorOne('g1-u9l4-e25-1', 'الْقَلْبَيْنِ', 2, '♥', 25, 'practice', true),
      colorOne('g1-u9l4-e25-3', 'الْمِظَلّاتِ', 4, '☂', 25, 'practice', true),
      colorOne('g1-u9l4-e25-4', 'السَّمَكَتَيْنِ', 2, '🐟', 25, 'practice', true),
      writeColored('g1-u9l4-e25-5', 'غُيومٍ', '☁', 4, 0, 25, 'practice', true),
      writeColored('g1-u9l4-e25-6', 'حَلَزوناتٍ', '🐌', 2, 0, 25, 'practice', true),
      writeColored('g1-u9l4-e25-7', 'طائِراتٍ وَرَقِيَّةٍ', '🪁', 2, 0, 25, 'practice', true),
      writeColored('g1-u9l4-e25-8', 'مَراوِحَ', '🪭', 4, 3, 25, 'practice', true),
      colorOne('g1-u9l4-s61-18', 'السَّهْمَيْنِ الْعَريضَيْنِ', 2, '▶', 61, 'practice'),
      colorOne('g1-u9l4-s61-19', 'الْمُعَيَّناتِ', 4, '◇', 61, 'practice'),
      item('g1-u9l4-s56-talk', 'short_answer', 'ماذا يَعْني أَنَّ 1 مِنْ 4 بالوناتٍ لَوْنُهُ أَحْمَرُ؟', 'أَنَّ 1/4 الْبالوناتِ لَوْنُهُ أَحْمَرُ.', redOne('🎈', 4, 0, 'none'), 56, 'check'),
      item('g1-u9l4-s57-home', 'short_answer', 'مَعي 4 مُكَعَّباتٍ: 3 خَضْراءُ، وَواحِدٌ أَحْمَرُ. أَكْتُبُ الْكَسْرَ الَّذي يُعَبِّرُ عَنِ الْمُكَعَّبِ الْأَحْمَرِ.', '1/4', redOne('■', 4, 3, 'green'), 57, 'home'),
    ],
    activities: [
      {
        title: 'الْمُكَعَّبُ الْأَحْمَرُ',
        materials: ['3 مُكَعَّباتٍ خَضْراءَ', 'مُكَعَّبٌ أَحْمَرُ', 'وَرَقَةٌ'],
        steps: [
          'أُعْطي الطِّفْلَ 4 مُكَعَّباتٍ: 3 خَضْراءَ وَواحِدًا أَحْمَرَ.',
          'يَعُدُّ الْمُكَعَّباتِ كُلَّها، ثُمَّ يَعُدُّ الْحَمْراءَ.',
          'يَكْتُبُ الْكَسْرَ الَّذي يُعَبِّرُ عَنِ الْمُكَعَّبِ الْأَحْمَرِ: 1/4.',
        ],
        page: 57,
      },
    ],
  },
];

export default lessons;
