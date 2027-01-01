// «نجمة من السماء» — كتاب اللغة العربية، الصف الأول، الفصل الثاني، ص 79–84.
// نصّ القصة (`text` مع `book`) منقول كما طُبع. أسئلة التوقّف (`ask`) من صياغتنا إلا ما ذُكرت صفحته.
export const SPEAKERS = { narrator: 'الرَّاوِي', sharif: 'شَرِيفٌ', haneen: 'حَنِينُ' };

export const STEPS = [
  { id: 'title', scene: 'title', who: 'narrator', book: 80, text: 'نَجْمَةٌ مِنَ السَّمَاءِ',
    ask: { id: 'ask-title', do: 'talk', text: 'عَمَّ تَتَحَدَّثُ الْقِصَّةُ؟ مَاذَا تَتَوَقَّعُونَ؟', from: 79 } },
  { id: 's1', scene: 'class', who: 'narrator', book: 80,
    text: 'أَعْطَتِ الْمُعَلِّمَةُ شَرِيفًا ثَلَاثَ نَجْمَاتٍ؛ لِاجْتِهَادِهِ وَتَعَاوُنِهِ مَعَ أَفْرَادِ مَجْمُوعَتِهِ،',
    ask: { id: 'ask-count', do: 'count', text: 'كَمْ نَجْمَةً أَخَذَ شَرِيفٌ؟ عُدُّوا النَّجْمَاتِ.' } },
  { id: 's2', scene: 'home', who: 'narrator', book: 80,
    text: 'رَجَعَ شَرِيفٌ إِلَى الْبَيْتِ وَهُوَ يُفَكِّرُ مَاذَا سَيَفْعَلُ بِالنَّجْمَاتِ الثَّلَاثِ.',
    ask: { id: 'ask-plan', do: 'talk', text: 'مَاذَا سَيَفْعَلُ شَرِيفٌ بِالنَّجْمَاتِ؟' } },
  { id: 's3', scene: 'gift', who: 'sharif', book: 80, text: 'يَا حَنِينُ، أُرِيدُ أَنْ أُهْدِيَكِ نَجْمَةً.',
    ask: { id: 'ask-call', do: 'say', text: 'نَادُوا مَعَ شَرِيفٍ: يَا حَنِينُ!', from: 82 } },
  { id: 's4', scene: 'wish', who: 'haneen', book: 80, text: 'أَنَا أُرِيدُ نَجْمَةً مِنَ السَّمَاءِ.',
    ask: { id: 'ask-point', do: 'move', text: 'أَشِيرُوا إِلَى السَّمَاءِ مَعَ حَنِينَ.' } },
  { id: 's5', scene: 'puzzled', who: 'sharif', book: 81, text: 'وَلَكِنَّ السَّمَاءَ بَعِيدَةٌ يَا أُخْتِي، كَيْفَ سَأَفْعَلُ؟ سَاعِدِينِي.',
    ask: { id: 'ask-help', do: 'talk', text: 'كَيْفَ نُسَاعِدُ شَرِيفًا؟' } },
  { id: 's6', scene: 'idea', who: 'haneen', book: 81, text: 'الْأَمْرُ سَهْلٌ، خُذِ السُّلَّمَ وَاصْعَدْ إِلَى السَّمَاءِ، وَاقْطِفْ لِي نَجْمَةً لَامِعَةً.',
    ask: { id: 'ask-act', do: 'move', text: 'قِفُوا وَمَثِّلُوا: نَأْخُذُ السُّلَّمَ، نَصْعَدُ إِلَى السَّمَاءِ، نَقْطِفُ نَجْمَةً.' } },
  { id: 's7', scene: 'dream', who: 'sharif', book: 81, text: 'هَذِهِ فِكْرَةٌ جَمِيلَةٌ، سَأُغْمِضُ عَيْنَيَّ وَأَتَخَيَّلُ أَنِّي أَصْعَدُ إِلَى السَّمَاءِ.',
    ask: { id: 'ask-eyes', do: 'move', text: 'أَغْمِضُوا عُيُونَكُمْ، وَتَخَيَّلُوا السَّمَاءَ.' } },
  { id: 'climb', scene: 'climb', ask: { id: 'ask-climb', do: 'climb', text: 'اِضْغَطُوا عَلَى السُّلَّمِ لِيَصْعَدَ شَرِيفٌ.' } },
  { id: 'think', scene: 'sky', ask: { id: 'ask-sky', do: 'talk', text: 'مَاذَا سَيَجِدُ شَرِيفٌ فِي السَّمَاءِ بِجِوَارِ النُّجُومِ؟', from: 84 } },
  // تمارين الكتاب، ص 83–84. `right` رقم الإجابة الصحيحة، وفي الترتيب تُكتب العناصر بترتيبها الصحيح.
  { id: 'q1', quiz: 'pick', from: 83, ask: { id: 'ask-q1', text: 'أَيْنَ السُّلَّمُ؟' },
    options: [{ pic: 'sky', label: 'السَّمَاءُ' }, { pic: 'ladder', label: 'السُّلَّمُ' }, { pic: 'star', label: 'نَجْمَةٌ' }], right: 1 },
  { id: 'q2', quiz: 'pick', from: 83, ask: { id: 'ask-q2', text: 'مَاذَا أَرَادَ شَرِيفٌ أَنْ يُهْدِيَ أُخْتَهُ حَنِينَ؟' },
    options: [{ pic: 'case', label: 'مِقْلَمَةً' }, { pic: 'sweet', label: 'حَلْوَى' }, { pic: 'star', label: 'نَجْمَةً' }], right: 2 },
  { id: 'q3', quiz: 'pick', from: 83, ask: { id: 'ask-q3', text: 'لِمَاذَا أَعْطَتِ الْمُعَلِّمَةُ شَرِيفًا ثَلَاثَ نَجْمَاتٍ؟' },
    options: [{ label: 'لِنَظَافَتِهِ وَتَرْتِيبِهِ' }, { label: 'لِاجْتِهَادِهِ وَتَعَاوُنِهِ' }, { label: 'لِانْضِبَاطِهِ وَالْتِزَامِهِ' }], right: 1 },
  { id: 'q4', quiz: 'order', from: 84, ask: { id: 'ask-q4', text: 'رَتِّبُوا فِكْرَةَ حَنِينَ: مَاذَا قَالَتْ أَوَّلًا؟' },
    options: [{ label: 'خُذِ السُّلَّمَ،' }, { label: 'وَاصْعَدْ إِلَى السَّمَاءِ،' }, { label: 'وَاقْطِفْ لِي نَجْمَةً لَامِعَةً.' }], shown: [2, 0, 1] },
  { id: 'end', scene: 'end', ask: { id: 'ask-rate', do: 'rate', text: 'كَمْ نَجْمَةً تُعْطُونَ هَذِهِ الْقِصَّةَ؟', from: 84 } },
];

export const PRAISE = { id: 'good', text: 'أَحْسَنْتُمْ!' };
export const RETRY = { id: 'again', text: 'حَاوِلُوا مَرَّةً أُخْرَى.' };
export const STARS_TO_COUNT = 3;
export const RUNGS = 5;

/** كل جملة تُسمع، ومعها معرّف ملفها الصوتي. */
export const LINES = [
  ...STEPS.flatMap(s => [s.text && { id: s.id, text: s.text }, s.ask && { id: s.ask.id, text: s.ask.text }].filter(Boolean)),
  PRAISE, RETRY,
];

export const wordsOf = text => text.split(' ');

/** نتيجة اختيار `option` بعد `done` اختيارات صحيحة: 'done' أو 'more' أو 'wrong'. */
export function choose(step, option, done = 0) {
  if (step.quiz === 'pick') return option === step.right ? 'done' : 'wrong';
  if (option !== done) return 'wrong';
  return done + 1 === step.options.length ? 'done' : 'more';
}
