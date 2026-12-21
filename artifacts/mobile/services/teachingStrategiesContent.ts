/**
 * The articles of the teaching-strategies library. Types, search and the checks
 * live in services/teachingStrategies.ts; this file is only the text.
 *
 * Every entry: a stable `id` (never reused — it is the route), Arabic and English
 * for every field, at least three steps, a classroom example — from a Grade 10 maths
 * or chemistry lesson, named by its book title (lib/curriculum/src/data), wherever
 * one fits — and the pitfalls a teacher meets. A trend carries `reviewedOn`:
 * whoever edits one re-reads it and moves the date.
 *
 * Every entry also carries a `source`: a reference confirmed on an authoritative page
 * (ERIC, Open Library), as «اقترح طريقة تدريس» does. The article's claims stay inside
 * what that source supports; its numbers and practical details are classroom practice,
 * and the article page says so. An article no source could be confirmed for was dropped
 * («large-classes», 2026-12-12) — never reuse its id for something else.
 */
import type { TeachingStrategy } from './teachingStrategies.ts';

const REVIEWED = '2026-12-03';
/** The day every `source` below was confirmed on ERIC or Open Library. */
const SOURCES_CHECKED = '2026-12-12';

export const STRATEGIES: readonly TeachingStrategy[] = [
  // ─── Teaching strategies ─────────────────────────────────────────────────
  {
    id: 'gradual-release',
    category: 'strategies',
    lessonStyle: 'direct',
    title: { ar: 'النمذجة والتدرّج: أنا أعمل، نحن نعمل، أنتم تعملون', en: 'Gradual release: I do, we do, you do' },
    summary: {
      ar: 'تعرض المهارة أمام الطلبة خطوةً خطوة، ثم تحلّها معهم، ثم يحلّونها وحدهم.',
      en: 'You model a skill step by step, solve it together with the class, then students solve on their own.',
    },
    whenToUse: {
      ar: 'عند تقديم إجراء جديد له خطوات ثابتة، كحلّ المعادلة الأسية أو موازنة معادلة كيميائية.',
      en: 'When introducing a new procedure with fixed steps, such as solving a type of equation or balancing a chemical equation.',
    },
    steps: [
      { ar: 'أنا أعمل: حلّ مثالًا واحدًا بصوت مسموع، وقل لماذا تختار كل خطوة لا ماذا تفعل فقط.', en: 'I do: solve one example aloud, saying why you choose each step, not only what you do.' },
      { ar: 'نحن نعمل: حلّ مثالًا ثانيًا مع الصف؛ اسأل «ما الخطوة التالية؟» ودع الطلبة يقودون.', en: 'We do: solve a second example with the class; ask "what comes next?" and let students lead.' },
      { ar: 'أنتم تعملون معًا: يحلّ الطلبة مثالًا ثالثًا في أزواج وأنت تتجوّل.', en: 'You do together: students solve a third example in pairs while you circulate.' },
      { ar: 'أنت تعمل وحدك: سؤال فردي قصير تعرف منه من يحتاج إلى عودة إلى الخطوة الثانية.', en: 'You do alone: a short individual question that shows you who needs to go back to step two.' },
    ],
    example: {
      ar: 'في درس «حل المعادلة الأسية»: تحلّ 2ˣ = 32 أمام الصف وتقول لماذا تكتب 32 بالأساس 2، ثم تحلّ 3ˣ⁺¹ = 81 معهم، ثم يحلّ الأزواج 5²ˣ⁻¹ = 125، ثم يحلّ كل طالب 4ˣ = 8 على ورقة صغيرة، وهي تحتاج إلى أساس مشترك لم يظهر في الأمثلة.',
      en: 'In «solving exponential equations»: you solve 2ˣ = 32 at the board, saying why you write 32 in base 2, then 3ˣ⁺¹ = 81 with the class, pairs solve 5²ˣ⁻¹ = 125, then each student solves 4ˣ = 8 on a slip, which needs a common base the examples did not show.',
    },
    pitfalls: [
      { ar: 'القفز من «أنا أعمل» إلى «أنتم تعملون» مباشرة: المرحلة المشتركة هي التي تكشف الخطأ مبكرًا.', en: 'Jumping from "I do" straight to "you do": the shared stage is where errors surface early.' },
      { ar: 'نمذجة طويلة جدًا؛ مثال واحد واضح خير من ثلاثة متتالية.', en: 'Modelling for too long; one clear example beats three in a row.' },
    ],
    minutes: [15, 25],
    groupSize: 'whole-class',
    source: { cite: 'Pearson, P. D. & Gallagher, M. C. (1983). The instruction of reading comprehension. Contemporary Educational Psychology, 8(3), 317–344.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'worked-examples',
    category: 'strategies',
    lessonStyle: 'direct',
    title: { ar: 'الأمثلة المحلولة', en: 'Worked examples' },
    summary: {
      ar: 'تعرض على الطلبة مسألة محلولة بخطواتها كاملة ليدرسوها، ثم تنقلهم إلى مسائل يحلّونها بأنفسهم.',
      en: 'Students study a problem already solved in full, then move on to problems they solve themselves.',
    },
    whenToUse: {
      ar: 'عند تعليم إجراء جديد في الجبر أو غيره، وقبل أن يحلّ الطلبة أول مسألة وحدهم.',
      en: 'When teaching a new procedure in algebra or elsewhere, before students solve their first problem alone.',
    },
    steps: [
      { ar: 'اعرض مسألة محلولة بكل خطواتها، واكتب بجانب كل خطوة سببها.', en: 'Show a solved problem with every step, and write the reason beside each one.' },
      { ar: 'اطلب من الطلبة أن يشرحوا الخطوات بكلماتهم لزميل قبل أن يحلّوا شيئًا.', en: 'Ask students to explain the steps in their own words to a partner before they solve anything.' },
      { ar: 'أعطهم مسألة مشابهة نصف محلولة ليكملوا خطواتها الأخيرة.', en: 'Give a similar problem half solved for them to finish.' },
      { ar: 'ثم أعطهم مسألة كاملة يحلّونها وحدهم، وغيّر الأعداد أو الشكل قليلًا.', en: 'Then give a full problem to solve alone, with the numbers or the form changed a little.' },
    ],
    example: {
      ar: 'في درس «حل المعادلة الأسية»: تعرض حلّ ٢ˣ = ٣٢ مكتوبًا بخطواته وسبب كل خطوة، ثم يشرحه الطلبة لزميلهم، ثم يكملون حلّ ٣ˣ⁺¹ = ٨١ وقد كُتبت خطوتاه الأوليان، ثم يحلّون ٥²ˣ⁻¹ = ١٢٥ وحدهم.',
      en: 'In «solving exponential equations»: you show 2ˣ = 32 solved with each step and its reason, students explain it to a partner, then finish 3ˣ⁺¹ = 81 with its first two steps written, then solve 5²ˣ⁻¹ = 125 alone.',
    },
    pitfalls: [
      { ar: 'عرض الحل دون سبب كل خطوة: يحفظ الطلبة الشكل ولا يفهمون متى يستخدمونه.', en: 'Showing the solution without the reason for each step: students memorise the look of it and not when to use it.' },
      { ar: 'الاكتفاء بأمثلة محلولة طوال الحصة: لا بد أن ينتقل الطلبة إلى الحلّ بأنفسهم.', en: 'Staying on solved examples all lesson: students still have to move on to solving for themselves.' },
    ],
    minutes: [10, 20],
    groupSize: 'whole-class',
    source: { cite: 'Sweller, J. & Cooper, G. A. (1985). The Use of Worked Examples as a Substitute for Problem Solving in Learning Algebra. Cognition and Instruction, 2(1), 59–89.', verifiedOn: '2026-12-13' },
  },
  {
    id: 'retrieval-practice',
    category: 'strategies',
    title: { ar: 'الاسترجاع من الذاكرة', en: 'Retrieval practice' },
    summary: {
      ar: 'يحاول الطلبة أن يتذكروا ما تعلّموه دون النظر إلى الكتاب، ثم يصحّحون ويكملون ما نقص.',
      en: 'Students try to recall what they learned without looking at the book, then check and fill in what is missing.',
    },
    whenToUse: {
      ar: 'في مراجعة درس تعلّموه من قبل، وقبل الاختبار القصير، وفي أول الحصة عن الحصة السابقة.',
      en: 'When reviewing a lesson they have already learned, before a short test, and at the start of a class about the last one.',
    },
    steps: [
      { ar: 'اطلب من الطلبة إغلاق الكتب والدفاتر.', en: 'Ask students to close their books and notebooks.' },
      { ar: 'اطرح عليهم سؤالًا أو سؤالين عن الدرس السابق، أو اطلب أن يكتبوا كل ما يتذكرونه عنه.', en: 'Ask one or two questions about the previous lesson, or ask them to write everything they remember about it.' },
      { ar: 'صحّحوا الإجابات معًا، وأكملوا ما نقص أو أخطأ فيه الطلبة.', en: 'Check the answers together and fill in what is missing or wrong.' },
      { ar: 'أعد الأسئلة نفسها بعد أيام لترى ما بقي في ذاكرتهم.', en: 'Ask the same questions again after a few days to see what has stayed.' },
    ],
    example: {
      ar: 'في بداية الحصة التي تلي درس «قانون جيب التمام»: يغلق الطلبة كتبهم ويكتبون القانون ومتى يُستخدم بدل قانون الجيوب، ثم تصحّحون معًا على السبورة.',
      en: 'At the start of the lesson after «the cosine rule»: students close their books and write the rule and when it is used instead of the sine rule, then you check together on the board.',
    },
    pitfalls: [
      { ar: 'استخدامه في أول لقاء بالمفهوم: لا يستطيع الطلبة أن يسترجعوا ما لم يتعلّموه بعد.', en: 'Using it at the first meeting with a concept: students cannot recall what they have not yet learned.' },
      { ar: 'وضع علامات عليه: يجب أن يبقى تدريبًا قليل الخطورة لا اختبارًا.', en: 'Grading it: it should stay low-stakes practice, not a test.' },
    ],
    minutes: [5, 10],
    groupSize: 'individual',
    source: { cite: 'Roediger, H. L. & Karpicke, J. D. (2006). Test-Enhanced Learning. Psychological Science, 17(3), 249–255.', verifiedOn: '2026-12-13' },
  },
  {
    id: 'think-pair-share',
    category: 'strategies',
    lessonStyle: 'collaborative',
    title: { ar: 'فكّر، زاوج، شارك', en: 'Think, pair, share' },
    summary: {
      ar: 'يفكّر كل طالب وحده دقيقة، ثم يناقش زميله، ثم يعرض بعض الأزواج أفكارهم على الصف.',
      en: 'Each student thinks alone for a minute, discusses with a partner, then some pairs share with the class.',
    },
    whenToUse: {
      ar: 'بعد سؤال مفتوح أو مسألة لها أكثر من طريقة، وحين تريد أن يجيب الجميع لا الطالب السريع وحده.',
      en: 'After an open question or a problem with more than one method, when you want everyone to answer, not only the quickest student.',
    },
    steps: [
      { ar: 'اطرح سؤالًا واحدًا واضحًا واكتبه على اللوح.', en: 'Ask one clear question and write it on the board.' },
      { ar: 'فكّر: دقيقة صمت يكتب فيها كل طالب فكرته الأولى.', en: 'Think: one silent minute in which each student writes a first idea.' },
      { ar: 'زاوج: دقيقتان يقارن فيهما الطالب فكرته بفكرة زميله ويتفقان على إجابة.', en: 'Pair: two minutes to compare with a partner and agree on an answer.' },
      { ar: 'شارك: يعرض بعض الأزواج أفكارهم على الصف؛ اختر ثلاثة أزواج مختلفة الإجابات، لا المتطوّعين فقط.', en: 'Share: pick three pairs with different answers, not only volunteers.' },
    ],
    example: {
      ar: 'في الكيمياء: «لماذا يوصل محلول ملح الطعام الكهرباء ولا يوصلها محلول السكر؟» يكتب كل طالب تفسيره، ثم يقارن الزوجان بين الرابطة الأيونية والتساهمية، ثم تبني الإجابة على اللوح من ردودهم.',
      en: 'In chemistry: "Why does salt water conduct electricity while sugar water does not?" Each student writes an explanation, pairs compare ionic and covalent bonding, then you build the answer on the board from theirs.',
    },
    pitfalls: [
      { ar: 'تخطّي دقيقة التفكير الفردي: يصبح النقاش لمن فكّر أسرع.', en: 'Skipping the solo thinking minute: the talk then belongs to whoever thinks fastest.' },
      { ar: 'سؤال إجابته كلمة واحدة لا يستحق نقاشًا.', en: 'A question with a one-word answer is not worth a discussion.' },
    ],
    minutes: [5, 10],
    groupSize: 'pairs',
    source: { cite: 'Shih, Y.-C. & Reynolds, B. L. (2015). Teaching adolescents EFL by integrating think-pair-share and reading strategy instruction: A quasi-experimental study. RELC Journal, 46(3), 221–235.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'jigsaw',
    category: 'strategies',
    lessonStyle: 'collaborative',
    title: { ar: 'مجموعات الخبراء (جيكسو)', en: 'Jigsaw (expert groups)' },
    summary: {
      ar: 'يتخصّص كل طالب في جزء من الدرس مع «مجموعة خبراء»، ثم يعود ليعلّمه لمجموعته الأصلية.',
      en: 'Each student masters one part of the lesson in an "expert group", then returns to teach it to their home group.',
    },
    whenToUse: {
      ar: 'عندما ينقسم الموضوع إلى أجزاء متوازية مستقلّة، كخصائص عدة مجموعات في الجدول الدوري.',
      en: 'When a topic splits into parallel, independent parts, such as the properties of several groups of the periodic table.',
    },
    steps: [
      { ar: 'قسّم الصف إلى مجموعات أصلية من أربعة، وأعطِ كل عضو رقمًا من ١ إلى ٤.', en: 'Split the class into home groups of four and give each member a number from 1 to 4.' },
      { ar: 'يجتمع أصحاب الرقم نفسه في مجموعة خبراء ويدرسون جزءهم من بطاقة قصيرة.', en: 'Students with the same number meet as an expert group and study their part from a short card.' },
      { ar: 'تكتب كل مجموعة خبراء ثلاث نقاط يجب أن يعرفها الجميع وسؤالًا واحدًا للتحقق.', en: 'Each expert group writes three points everyone must know and one check question.' },
      { ar: 'يعود الخبراء إلى مجموعاتهم الأصلية ويعلّم كل منهم جزءه ويطرح سؤاله.', en: 'Experts return home; each teaches their part and asks their question.' },
      { ar: 'اختم باختبار قصير يغطّي الأجزاء كلها، فكل طالب مسؤول عن تعلّم زملائه.', en: 'Close with a short quiz covering every part, so each student is accountable for the others’ learning.' },
    ],
    example: {
      ar: 'في دراسة عناصر الجدول الدوري: الخبير ١ للفلزات القلوية، والخبير ٢ للفلزات القلوية الترابية، والخبير ٣ للهالوجينات، والخبير ٤ للغازات النبيلة؛ ثم يملأ كل طالب في مجموعته جدول مقارنة بين المجموعات الأربع.',
      en: 'Studying the periodic table: expert 1 takes the alkali metals, 2 the alkaline earth metals, 3 the halogens, 4 the noble gases; back home, each student fills a comparison table of all four.',
    },
    pitfalls: [
      { ar: 'بطاقات الخبراء الطويلة تستهلك الحصة؛ صفحة واحدة لكل جزء تكفي.', en: 'Long expert cards eat the lesson; one page per part is enough.' },
      { ar: 'جزء أصعب من غيره يترك مجموعة بلا فهم: تجوّل عند مجموعة الخبراء الأصعب أولًا.', en: 'One part harder than the rest leaves a group lost: visit the hardest expert group first.' },
    ],
    minutes: [30, 45],
    groupSize: 'groups',
    source: { cite: 'Aronson, E. et al. (1978). The Jigsaw Classroom. Beverly Hills, CA: Sage Publications.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'gallery-walk',
    category: 'strategies',
    lessonStyle: 'collaborative',
    title: { ar: 'جولة المعرض', en: 'Gallery walk' },
    summary: {
      ar: 'تُعلَّق أعمال المجموعات أو مسائلها حول الصف، وتتنقّل المجموعات بينها تعلّق عليها وتضيف إليها.',
      en: 'Group work or problems hang around the room, and groups rotate between them, commenting and adding.',
    },
    whenToUse: {
      ar: 'للمراجعة قبل الاختبار، أو لعرض حلول مختلفة لمسألة واحدة، أو حين يحتاج الطلبة إلى الحركة.',
      en: 'For review before a test, to show different solutions to one problem, or when students need to move.',
    },
    steps: [
      { ar: 'جهّز من ٤ إلى ٦ محطات، في كل منها مسألة أو سؤال على ورقة كبيرة.', en: 'Prepare 4–6 stations, each with a problem or question on a large sheet.' },
      { ar: 'أعطِ كل مجموعة قلمًا بلون مختلف ليظهر من كتب ماذا.', en: 'Give each group a different-coloured pen so you can see who wrote what.' },
      { ar: 'تقضي المجموعة ثلاث دقائق أو أربعًا في كل محطة: تحلّ أو تصحّح أو تضيف إلى ما كتبه من قبلها.', en: 'Groups spend 3–4 minutes at each station: solving, correcting or adding to what earlier groups wrote.' },
      { ar: 'تعود كل مجموعة إلى محطتها الأولى وتلخّص ما أضافه الآخرون.', en: 'Each group returns to its first station and summarises what the others added.' },
    ],
    example: {
      ar: 'مراجعة وحدة «تطبيقات المثلثات»: محطة لإيجاد ضلع بقانون الجيوب، وأخرى لزاوية بقانون جيب التمام، وثالثة لمسألة كلامية عن ارتفاع مبنى، ورابعة فيها حلّ خاطئ عمدًا على المجموعات أن تجد خطأه.',
      en: 'Reviewing the «applications of trigonometry» unit: one station finds a side with the sine rule, another an angle with the cosine rule, a third is a word problem about a building’s height, and a fourth shows a deliberately wrong solution to diagnose.',
    },
    pitfalls: [
      { ar: 'وقت غير محدّد يجعل الجولة فوضى: استخدم مؤقّتًا ظاهرًا وإشارة واحدة للانتقال.', en: 'Open-ended time turns the walk into chaos: use a visible timer and one signal to rotate.' },
      { ar: 'المجموعات الأخيرة تجد كل شيء محلولًا؛ اطلب منها «طريقة أخرى» أو «سؤالًا أصعب».', en: 'The last groups find everything solved; ask them for "another method" or "a harder question".' },
    ],
    minutes: [20, 35],
    groupSize: 'groups',
    source: { cite: 'Francek, M. (2006). Promoting discussion in the science classroom using gallery walks. Journal of College Science Teaching, 36(1), 27–31.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'five-e',
    category: 'strategies',
    lessonStyle: 'inquiry',
    title: { ar: 'دورة التعلّم الخماسية (5E)', en: 'The 5E learning cycle' },
    summary: {
      ar: 'درس استقصائي من خمس مراحل: التهيئة، والاستكشاف، والتفسير، والتوسّع، والتقويم.',
      en: 'An inquiry lesson in five phases: engage, explore, explain, elaborate, evaluate.',
    },
    whenToUse: {
      ar: 'في المفاهيم التي يمكن أن يكتشفها الطلبة بأنفسهم من تجربة أو نمط، خاصة في العلوم.',
      en: 'For concepts students can discover from an experiment or a pattern, especially in science.',
    },
    steps: [
      { ar: 'التهيئة: ظاهرة أو سؤال محيّر يثير الفضول ويكشف تصوّراتهم السابقة.', en: 'Engage: a puzzling phenomenon or question that sparks curiosity and reveals prior ideas.' },
      { ar: 'الاستكشاف: يجرّب الطلبة ويجمعون ملاحظات قبل أن تشرح أي شيء.', en: 'Explore: students experiment and gather observations before you explain anything.' },
      { ar: 'التفسير: يعرضون ما وجدوه، ثم تقدّم المصطلح العلمي وتربطه بملاحظاتهم.', en: 'Explain: they present findings, then you introduce the scientific term and connect it to their observations.' },
      { ar: 'التوسّع: يطبّقون المفهوم في موقف جديد.', en: 'Elaborate: they apply the concept to a new situation.' },
      { ar: 'التقويم: سؤال أو مهمة قصيرة تقيس الفهم لا الحفظ.', en: 'Evaluate: a short question or task that measures understanding, not recall.' },
    ],
    example: {
      ar: 'في درس «الطاقة الممتصة والطاقة المنبعثة»: تهيئة بسؤال «لماذا تبرد الكمادة الباردة حين نضغطها؟»، ثم استكشاف تذيب فيه المجموعات كلوريد الكالسيوم في ماء وكلوريد الأمونيوم في ماء آخر وتقيس درجة الحرارة قبل الإذابة وبعدها، ثم تفسير تقدّم فيه مفهومي الماصّ للحرارة والطارد لها انطلاقًا من قراءاتهم، ثم توسّع بتفسير عمل كمادة التدفئة، ثم تقويم بتصنيف تغيّرات من بيانات درجات حرارة جديدة.',
      en: 'In «absorbed and released energy»: engage with "why does a cold pack go cold when you squeeze it?", explore as groups dissolve calcium chloride in one beaker of water and ammonium chloride in another, measuring the temperature before and after, explain by introducing endothermic and exothermic from their readings, elaborate by explaining how a hand warmer works, evaluate by classifying changes from new temperature data.',
    },
    pitfalls: [
      { ar: 'الشرح قبل الاستكشاف يحوّل الدرس إلى إلقاء مع تجربة للتأكيد فقط.', en: 'Explaining before exploring turns the lesson into a lecture with a confirming demo.' },
      { ar: 'استكشاف بلا سؤال موجّه يضيع الوقت؛ أعطِ ورقة ملاحظات بسؤالين محدّدين.', en: 'Exploration with no guiding question wastes time; give an observation sheet with two specific questions.' },
    ],
    minutes: [40, 90],
    groupSize: 'groups',
    source: { cite: 'Polanin, J. R., Austin, M., Taylor, J. A., Steingut, R. R., Rodgers, M. A. & Williams, R. (2024). Effects of the 5E instructional model: A systematic review and meta-analysis. AERA Open, 10(1).', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'problem-based',
    category: 'strategies',
    lessonStyle: 'inquiry',
    title: { ar: 'التعلّم القائم على حلّ المشكلات', en: 'Problem-based learning' },
    summary: {
      ar: 'تبدأ بمشكلة حقيقية مفتوحة، ويتعلّم الطلبة المحتوى في أثناء سعيهم إلى حلّها.',
      en: 'You start with a real, open problem, and students learn the content while working to solve it.',
    },
    whenToUse: {
      ar: 'عند ربط وحدة كاملة بالحياة، أو حين يكون للمسألة أكثر من حلّ معقول.',
      en: 'To connect a whole unit to real life, or when a problem has more than one reasonable answer.',
    },
    steps: [
      { ar: 'اعرض المشكلة في سياق مألوف، وحدّد المنتَج المطلوب (توصية، تصميم، تقرير).', en: 'Present the problem in a familiar context and state the product required (a recommendation, a design, a report).' },
      { ar: 'تكتب كل مجموعة: ماذا نعرف؟ ماذا نحتاج أن نعرف؟ كيف نعرفه؟', en: 'Each group writes: what do we know? What do we need to know? How will we find out?' },
      { ar: 'قدّم الدروس القصيرة حين تطلبها المجموعات، لا قبل ذلك.', en: 'Teach short lessons when groups need them, not before.' },
      { ar: 'تعرض كل مجموعة حلّها ومبرّراتها، ويسأل الآخرون.', en: 'Each group presents its solution and reasoning, and the others question it.' },
    ],
    example: {
      ar: 'في وحدة المشتقات: «يريد مزارع في الأغوار إحاطة قطعة مستطيلة بجانب قناة ري بسياج طوله ٦٠ مترًا. ما الأبعاد التي تعطي أكبر مساحة؟» يكتب الطلبة اقتران المساحة بأنفسهم ثم يجدون قيمته العظمى، وهو ما يمهّد لدرس «القيم العظمى والقيم الصغرى».',
      en: 'The derivatives unit: "A farmer in the Jordan Valley wants to fence a rectangle beside an irrigation channel with 60 m of fencing. Which dimensions give the largest area?" Students write the area function themselves and find its maximum, which leads into the «maxima and minima» lesson.',
    },
    pitfalls: [
      { ar: 'مشكلة واسعة جدًا بلا معايير نجاح؛ حدّد ما سيُقيَّم من البداية.', en: 'A problem too broad with no success criteria; state what will be assessed from the start.' },
      { ar: 'إهمال الدرس الصريح: بعض المهارات تحتاج إلى شرح مباشر في منتصف المشروع.', en: 'Dropping explicit teaching: some skills still need direct instruction mid-project.' },
    ],
    minutes: [45, 135],
    groupSize: 'groups',
    source: { cite: 'Hmelo-Silver, C. E. (2004). Problem-based learning: What and how do students learn? Educational Psychology Review, 16(3), 235–266.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'flipped-classroom',
    category: 'strategies',
    title: { ar: 'الصف المقلوب', en: 'The flipped classroom' },
    summary: {
      ar: 'يشاهد الطلبة الشرح في البيت، وتصبح الحصة وقتًا للتطبيق والأسئلة.',
      en: 'Students watch the explanation at home, and class time becomes practice and questions.',
    },
    whenToUse: {
      ar: 'حين يضيع وقت الحصة في الشرح ولا يبقى وقت للتدريب، وحين يستطيع أغلب الطلبة مشاهدة فيديو قصير في البيت.',
      en: 'When class time goes on explanation with none left for practice, and most students can watch a short video at home.',
    },
    steps: [
      { ar: 'اختر أو سجّل فيديو قصيرًا، من خمس دقائق إلى ثمانٍ، يشرح فكرة واحدة.', en: 'Choose or record a short video (5–8 minutes) that explains one idea.' },
      { ar: 'أرفق سؤالين أو ثلاثة يجيب عنها الطالب بعد المشاهدة ويحضرها معه.', en: 'Attach two or three questions students answer after watching and bring to class.' },
      { ar: 'ابدأ الحصة بخمس دقائق للأسئلة عن الفيديو، ثم انتقل إلى التطبيق.', en: 'Start the lesson with five minutes of questions about the video, then move to practice.' },
      { ar: 'جهّز خطة لمن لم يشاهد: ركن يشاهد فيه الفيديو على هاتف أو جهاز المدرسة أول الحصة.', en: 'Plan for those who did not watch: a corner where they watch it on a phone or school device at the start.' },
    ],
    example: {
      ar: 'في درس «المتتاليات»: يشاهد الطلبة في البيت شرح الحدّ العام، وفي الحصة تحلّ المجموعات مسائل متدرّجة تنتهي بمسألة عن ادّخار مبلغ ثابت كل شهر.',
      en: 'In «sequences»: students watch the general-term explanation at home; in class, groups solve graded problems ending with one about saving a fixed amount each month.',
    },
    pitfalls: [
      { ar: 'فيديو طويل لا يُكمَل؛ الأقصر يُشاهَد أكثر.', en: 'A long video goes unfinished; shorter gets watched.' },
      { ar: 'إعادة الشرح كاملًا في الحصة تعلّم الطلبة أن المشاهدة غير لازمة.', en: 'Re-teaching the whole video in class teaches students that watching is optional.' },
    ],
    minutes: [45, 45],
    groupSize: 'individual',
    source: { cite: 'Bergmann, J. & Sams, A. (2012). Flip Your Classroom: Reach Every Student in Every Class Every Day. Eugene, OR: International Society for Technology in Education; ASCD.', verifiedOn: SOURCES_CHECKED },
  },

  // ─── Assessment for learning ─────────────────────────────────────────────
  {
    id: 'exit-tickets',
    category: 'assessment',
    title: { ar: 'بطاقة الخروج', en: 'Exit tickets' },
    summary: {
      ar: 'سؤال أو سؤالان في آخر الحصة على ورقة صغيرة، تقرأها لتعرف من فهم قبل الحصة القادمة.',
      en: 'One or two questions at the end of class on a slip, which you read to know who understood before next lesson.',
    },
    whenToUse: {
      ar: 'في نهاية أي حصة تقدّم فيها مهارة جديدة، وحين تحتاج إلى قرار: هل أكمل أم أعيد؟',
      en: 'At the end of any lesson that introduces a new skill, and whenever you need to decide: move on or reteach?',
    },
    steps: [
      { ar: 'اكتب سؤالًا يقيس هدف الحصة مباشرة، يُحلّ في ثلاث دقائق.', en: 'Write one question that measures the lesson’s objective directly and takes three minutes.' },
      { ar: 'أضف سؤالًا عن الثقة: «ما مدى ثقتك من ١ إلى ٣؟» أو «ما الذي ما زال غامضًا؟»', en: 'Add a confidence question: "how sure are you, 1 to 3?" or "what is still unclear?"' },
      { ar: 'افرز البطاقات بعد الحصة في ثلاث كومات: أتقن، قريب، يحتاج إلى مساعدة.', en: 'Sort the tickets after class into three piles: mastered, nearly, needs help.' },
      { ar: 'ابدأ الحصة التالية بما كشفته الكومات: مجموعة دعم صغيرة، أو تحدٍّ للمتقنين.', en: 'Open the next lesson with what the piles showed: a small support group, or a challenge for those who mastered it.' },
    ],
    example: {
      ar: 'بعد درس قانون جيب التمام: «في المثلث أ ب ج، أ ب = ٥ سم، أ ج = ٧ سم، والزاوية أ = ٦٠°. جد ب ج.» ومعه: «متى تستخدم قانون جيب التمام بدل قانون الجيوب؟»',
      en: 'After the cosine rule: "In triangle ABC, AB = 5 cm, AC = 7 cm and angle A = 60°. Find BC." Plus: "When do you use the cosine rule instead of the sine rule?"',
    },
    pitfalls: [
      { ar: 'جمع البطاقات دون قراءتها: قيمتها كلها في القرار الذي تتخذه بعدها.', en: 'Collecting tickets without reading them: their whole value is the decision you make afterwards.' },
      { ar: 'وضع علامة عليها يحوّلها إلى اختبار ويجعل الطلبة يخفون ما لا يفهمونه.', en: 'Grading them turns them into a test and teaches students to hide what they do not know.' },
    ],
    minutes: [3, 5],
    groupSize: 'individual',
    source: { cite: 'Black, P. & Wiliam, D. (1998). Inside the black box: Raising standards through classroom assessment. Phi Delta Kappan, 80(2), 139–144.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'mini-whiteboards',
    category: 'assessment',
    title: { ar: 'السبّورات الصغيرة: أجب وارفع', en: 'Mini-whiteboards: answer and show' },
    summary: {
      ar: 'يكتب كل طالب إجابته على لوح صغير ويرفعه في اللحظة نفسها، فترى الصف كله في ثانية.',
      en: 'Every student writes an answer on a small board and holds it up at once, so you see the whole class in a second.',
    },
    whenToUse: {
      ar: 'في منتصف الشرح، لتعرف هل تكمل أم تتوقف، خاصة في المسائل قصيرة الإجابة.',
      en: 'Mid-explanation, to know whether to carry on or stop, especially for short-answer problems.',
    },
    steps: [
      { ar: 'وفّر ألواحًا أو أوراقًا مغلّفة بالبلاستيك وأقلامًا تُمسح، أو أوراقًا عادية إن لم تتوفر.', en: 'Provide boards or laminated sheets and dry-wipe pens, or plain paper if you have none.' },
      { ar: 'اطرح سؤالًا، وأعطِ وقتًا قصيرًا، ثم قل «ارفعوا» ليرفع الجميع معًا.', en: 'Ask a question, give brief time, then say "show me" so everyone shows at once.' },
      { ar: 'امسح الصف بنظرك وعدّ الإجابات الخاطئة الشائعة.', en: 'Scan the room and count the common wrong answers.' },
      { ar: 'إن أخطأ أكثر من ربع الصف، توقّف وأعد الشرح بطريقة أخرى قبل أن تكمل.', en: 'If more than a quarter are wrong, stop and re-explain another way before continuing.' },
    ],
    example: {
      ar: 'في درس «المول والكتلة المولية»: «كم مولًا في ٣٦ غرامًا من الماء؟» يرفع الطلبة إجاباتهم؛ إن ضرب كثيرون ٣٦ في ١٨ بدل أن يقسموا فالخطأ في فهم العلاقة بين الكتلة والكتلة المولية، لا في الحساب.',
      en: 'In «the mole and molar mass»: "How many moles are in 36 g of water?" If many boards show 36 × 18, the error is in the mass–molar-mass relationship, not the arithmetic.',
    },
    pitfalls: [
      { ar: 'السماح بالرفع متتابعًا يجعل المتأخرين ينسخون.', en: 'Letting boards go up one by one lets latecomers copy.' },
      { ar: 'التعليق على صاحب الإجابة الخاطئة أمام الصف؛ تحدّث عن الخطأ لا عن الطالب.', en: 'Calling out the student with a wrong answer; talk about the error, not the student.' },
    ],
    minutes: [2, 5],
    groupSize: 'whole-class',
    source: { cite: 'Heward, W. L. et al. (1996). Everyone participates in this class: Using response cards to increase active student response. TEACHING Exceptional Children, 28(2), 4–10.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'questioning',
    category: 'assessment',
    lessonStyle: 'inquiry',
    title: { ar: 'فنّ طرح الأسئلة: وقت الانتظار ولا أيدي مرفوعة', en: 'Questioning: wait time and no hands up' },
    summary: {
      ar: 'تنتظر ثلاث إلى خمس ثوانٍ بعد السؤال، وتختار من يجيب بدل أن تنتظر الأيدي المرفوعة.',
      en: 'You wait three to five seconds after a question and choose who answers instead of waiting for hands.',
    },
    whenToUse: {
      ar: 'في كل حصة؛ وخاصة حين يجيب الطلبة أنفسهم دائمًا ويصمت الباقون.',
      en: 'Every lesson; especially when the same students always answer and the rest stay silent.',
    },
    steps: [
      { ar: 'اطرح السؤال على الصف كله أولًا، ثم انتظر بصمت من ثلاث ثوانٍ إلى خمس.', en: 'Ask the whole class first, then wait silently for 3–5 seconds.' },
      { ar: 'اختر من يجيب بالأسماء أو بعصيّ مكتوب عليها الأسماء، لا بالأيدي.', en: 'Choose who answers by name or with name sticks, not hands.' },
      { ar: 'لا تحكم فورًا: «من يوافق؟ من يرى غير ذلك؟ لماذا؟»', en: 'Do not judge at once: "who agrees? Who sees it differently? Why?"' },
      { ar: 'نوّع مستوى الأسئلة: تذكّر، ثم تفسير، ثم «ماذا لو…؟»', en: 'Vary the level: recall, then explanation, then "what if…?"' },
    ],
    example: {
      ar: 'في درس «حل نظام مكوَّن من معادلة خطية ومعادلة تربيعية»: بدل «كم حلًّا لهذا النظام؟»، اسأل: «كم نقطة يمكن أن يلتقي فيها مستقيم بقطع مكافئ؟ ولماذا لا تكون ثلاثًا؟» ثم اسأل طالبًا ثانيًا: «هل يمكنك أن ترسم حالة لا يكون فيها للنظام حل؟»',
      en: 'In «solving a system of a linear and a quadratic equation»: instead of "how many solutions does this system have?", ask: "at how many points can a line meet a parabola, and why never three?" Then a second student: "can you sketch a case where the system has no solution?"',
    },
    pitfalls: [
      { ar: 'الإجابة عن سؤالك بنفسك حين يطول الصمت؛ الصمت جزء من التفكير.', en: 'Answering your own question when the silence feels long; silence is part of thinking.' },
      { ar: 'اختيار الطالب قبل طرح السؤال يجعل الباقين يتوقفون عن التفكير.', en: 'Naming the student before asking lets everyone else stop thinking.' },
    ],
    minutes: [1, 10],
    groupSize: 'whole-class',
    source: { cite: 'Rowe, M. B. (1986). Wait times: Slowing down may be a way of speeding up. Journal of Teacher Education, 37(1), 43–50.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'success-criteria',
    category: 'assessment',
    lessonStyle: 'direct',
    title: { ar: 'أهداف واضحة ومعايير نجاح', en: 'Learning intentions and success criteria' },
    summary: {
      ar: 'تقول للطلبة ما سيتعلّمونه وكيف يعرفون أنهم نجحوا، بلغة يفهمونها، في بداية الحصة.',
      en: 'You tell students what they will learn and how they will know they succeeded, in their language, at the start.',
    },
    whenToUse: {
      ar: 'في بداية كل درس جديد، وقبل أي مهمة أو مشروع يُقيَّم.',
      en: 'At the start of every new lesson, and before any assessed task or project.',
    },
    steps: [
      { ar: 'اكتب هدف الحصة بصيغة «سأتعلّم أن…».', en: 'Write the objective as "I am learning to…".' },
      { ar: 'أضف معيارين أو ثلاثة بصيغة «أنجح عندما…» يمكن رؤيتها في عمل الطالب.', en: 'Add 2–3 criteria as "I can tell I succeeded when…", visible in the student’s work.' },
      { ar: 'أرِهم مثالًا لعمل يحقق المعايير ومثالًا لا يحققها، واسألهم عن الفرق.', en: 'Show an example that meets the criteria and one that does not, and ask about the difference.' },
      { ar: 'اختم الحصة بالعودة إلى المعايير: أيّها حققته اليوم؟', en: 'End the lesson by returning to the criteria: which did you meet today?' },
    ],
    example: {
      ar: 'في درس «معادلة الدائرة»: «سأتعلّم أن أجد مركز الدائرة ونصف قطرها من معادلتها.» أنجح عندما: أكتب المعادلة بالصورة (x − h)² + (y − k)² = r² بإكمال المربع، وأقرأ المركز (h, k) بإشارته الصحيحة، وأجد نصف القطر بالجذر التربيعي للعدد في الطرف الأيمن.',
      en: 'In «the equation of a circle»: "I am learning to find a circle’s centre and radius from its equation." I succeed when: I write it as (x − h)² + (y − k)² = r² by completing the square, read the centre (h, k) with the right signs, and take the square root of the right-hand side for the radius.',
    },
    pitfalls: [
      { ar: 'نسخ هدف الكتاب كما هو بلغة لا يفهمها الطلبة.', en: 'Copying the textbook objective word for word in language students do not understand.' },
      { ar: 'معايير عامة مثل «أفهم الدرس» لا يمكن رؤيتها ولا قياسها.', en: 'Vague criteria such as "I understand the lesson" cannot be seen or measured.' },
    ],
    minutes: [3, 5],
    groupSize: 'whole-class',
    source: { cite: 'Wiliam, D. (2011). Embedded Formative Assessment. Bloomington, IN: Solution Tree Press.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'peer-feedback',
    category: 'assessment',
    lessonStyle: 'collaborative',
    title: { ar: 'التغذية الراجعة بين الأقران', en: 'Peer feedback' },
    summary: {
      ar: 'يراجع الطلبة عمل زملائهم وفق معايير محدّدة: نقطتا قوة واقتراح واحد.',
      en: 'Students review each other’s work against set criteria: two strengths and one suggestion.',
    },
    whenToUse: {
      ar: 'بعد مسودّة أولى لحلّ أو تقرير مختبر، قبل أن يسلّم الطلبة النسخة النهائية.',
      en: 'After a first draft of a solution or lab report, before students hand in the final version.',
    },
    steps: [
      { ar: 'ذكّر بمعايير النجاح واكتبها على اللوح.', en: 'Recall the success criteria and write them on the board.' },
      { ar: 'نمذج المراجعة على عمل مجهول الاسم أمام الصف.', en: 'Model a review on an anonymous piece of work in front of the class.' },
      { ar: 'يكتب المراجع: «نجمتان» (ما أُحسن صنعه) و«أمنية» (ما يمكن تحسينه) مرتبطة بالمعايير.', en: 'The reviewer writes "two stars" (what went well) and "a wish" (what to improve), tied to the criteria.' },
      { ar: 'يعدّل صاحب العمل عمله بناءً على الأمنية قبل التسليم.', en: 'The author revises using the wish before handing in.' },
    ],
    example: {
      ar: 'في تقرير «تجربة استهلالية: الطاقة المرافقة للتفاعل»: يراجع الزميل هل ذُكرت الأدوات، وهل جدول درجات الحرارة مرتّب بوحداته، وهل الحكم بأن التفاعل ماصّ للحرارة أو طارد لها مبني على تغيّر درجة الحرارة المقيس، ويكتب أمنية واحدة محدّدة.',
      en: 'For the «opening experiment: energy in a reaction» report: the peer checks whether apparatus is listed, the temperature table has units, and the verdict of endothermic or exothermic follows from the measured temperature change, then writes one specific wish.',
    },
    pitfalls: [
      { ar: 'تعليقات عامة مثل «جيد» أو «مرتّب»: اطلب أن تبدأ كل ملاحظة بمعيار.', en: 'Generic comments like "good" or "neat": ask that every comment starts from a criterion.' },
      { ar: 'إن لم يبقَ وقت للتعديل بعد المراجعة فقدت فائدتها.', en: 'No time to revise after the review makes it pointless.' },
    ],
    minutes: [10, 15],
    groupSize: 'pairs',
    source: { cite: 'Double, K. S., McGrane, J. A. & Hopfenbeck, T. N. (2020). The impact of peer assessment on academic performance: A meta-analysis of control group studies. Educational Psychology Review, 32(2), 481–509.', verifiedOn: SOURCES_CHECKED },
  },

  // ─── Differentiation & class management ──────────────────────────────────
  {
    id: 'tiered-tasks',
    category: 'differentiation',
    title: { ar: 'المهام المتدرّجة', en: 'Tiered tasks' },
    summary: {
      ar: 'هدف واحد للجميع، وثلاثة مستويات من المهمة يختار منها الطالب أو تختارها له.',
      en: 'One objective for everyone, with three levels of the task that a student picks or you assign.',
    },
    whenToUse: {
      ar: 'في صف متباين المستويات، حين يملّ المتقدّمون ويتوه المتعثّرون في المهمة نفسها.',
      en: 'In a mixed-ability class, when the strongest are bored and the weakest are lost on the same task.',
    },
    steps: [
      { ar: 'حدّد الهدف الأساسي الذي يجب أن يحققه الجميع.', en: 'Set the core objective everyone must reach.' },
      { ar: 'اكتب ثلاثة مستويات: «أساسي» بخطوات مساعدة، و«متوسط» كما في الكتاب، و«تحدٍّ» بمسألة مفتوحة.', en: 'Write three levels: "core" with scaffolded steps, "standard" as in the book, and "challenge" with an open problem.' },
      { ar: 'سمِّ المستويات بالألوان أو الرموز لا بكلمات «ضعيف» و«قوي».', en: 'Label levels by colour or symbol, never "weak" and "strong".' },
      { ar: 'اسمح بالانتقال بين المستويات في أثناء الحصة.', en: 'Let students move between levels during the lesson.' },
    ],
    example: {
      ar: 'في درس «حل نظام مكوَّن من معادلة خطية ومعادلة تربيعية»: الأخضر بنظام مثل y = x + 1 وy = x² − 1 وخطوة التعويض محلولة، والأزرق كأسئلة الكتاب، والأحمر بمسألة كلامية عن نقطة التقاء مسار كرة على شكل قطع مكافئ بمنحدر مستقيم، يكتب الطالب فيها النظام بنفسه.',
      en: 'In «solving a system of a linear and a quadratic equation»: green has a system like y = x + 1 and y = x² − 1 with the substitution step done, blue matches the book’s exercises, red is a word problem about where a ball’s parabolic path meets a straight ramp, and the student writes the system.',
    },
    pitfalls: [
      { ar: 'مستوى «التحدي» الذي هو مجرد مسائل أكثر من النوع نفسه.', en: 'A "challenge" level that is just more of the same problems.' },
      { ar: 'تثبيت الطالب في مستوى واحد طوال الفصل.', en: 'Fixing a student to one level all term.' },
    ],
    minutes: [20, 40],
    groupSize: 'individual',
    source: { cite: 'Tomlinson, C. A. (2001). How to Differentiate Instruction in Mixed-Ability Classrooms (2nd ed.). Alexandria, VA: ASCD.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'flexible-grouping',
    category: 'differentiation',
    lessonStyle: 'collaborative',
    title: { ar: 'التجميع المرن', en: 'Flexible grouping' },
    summary: {
      ar: 'تغيّر تكوين المجموعات بحسب الهدف: متجانسة أحيانًا، ومختلطة أحيانًا، واختيارية أحيانًا.',
      en: 'You change how groups are formed by purpose: sometimes by level, sometimes mixed, sometimes by choice.',
    },
    whenToUse: {
      ar: 'حين تلاحظ أن المجموعات الثابتة صار فيها من يعمل ومن يتفرّج.',
      en: 'When you notice fixed groups have settled into workers and watchers.',
    },
    steps: [
      { ar: 'حدّد هدف المهمة: دعم مهارة؟ تبادل أفكار؟ مشروع؟', en: 'Decide the task’s purpose: building a skill? Sharing ideas? A project?' },
      { ar: 'للدعم: مجموعة صغيرة متجانسة تعمل معك ٢٠ دقيقة بينما يعمل الباقون باستقلال.', en: 'For support: a small group of similar level works with you for 20 minutes while the rest work independently.' },
      { ar: 'للنقاش: مجموعات مختلطة من ثلاثة أو أربعة بأدوار (قائد، كاتب، متحدّث، مراقب وقت).', en: 'For discussion: mixed groups of 3–4 with roles (leader, scribe, speaker, timekeeper).' },
      { ar: 'غيّر المجموعات كل أسبوع أو أسبوعين، ودوِّر الأدوار.', en: 'Change groups every week or two, and rotate roles.' },
    ],
    example: {
      ar: 'بعد بطاقات الخروج في درس «احتمالات الحوادث المستقلة والحوادث غير المستقلة»: من أخطأ في عدّ عناصر فضاء العينة يعمل معك على الشجرة البيانية، ومن أتقن يحلّ في مجموعات مختلطة مسائل الحوادث المستقلة.',
      en: 'After exit tickets in probability: students who miscounted the sample space work with you on tree diagrams, while those who mastered it solve independent-events problems in mixed groups.',
    },
    pitfalls: [
      { ar: 'المجموعات المتجانسة الدائمة تصبح «صفوفًا» داخل الصف ويشعر الطلبة بها.', en: 'Permanent same-level groups become "tracks" within the class, and students feel it.' },
      { ar: 'مجموعة كبيرة (٦ فأكثر) تُخفي من لا يشارك.', en: 'A large group (6 or more) hides who is not taking part.' },
    ],
    minutes: [15, 45],
    groupSize: 'groups',
    source: { cite: 'Tomlinson, C. A. (2001). How to Differentiate Instruction in Mixed-Ability Classrooms (2nd ed.). Alexandria, VA: ASCD.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'routines',
    category: 'differentiation',
    title: { ar: 'روتين الصف والانتقالات', en: 'Classroom routines and transitions' },
    summary: {
      ar: 'إجراءات ثابتة لبداية الحصة ونهايتها والانتقال بين الأنشطة، يعرفها الطلبة فلا تحتاج إلى شرح كل مرة.',
      en: 'Fixed routines for starting, ending and moving between activities, which students know without being told each time.',
    },
    whenToUse: {
      ar: 'من أول أسبوع في السنة، ومن جديد كلما شعرت أن الانتقالات تأكل وقت الحصة.',
      en: 'From the first week of the year, and again whenever transitions start eating the lesson.',
    },
    steps: [
      { ar: '«نشاط البداية»: سؤال مراجعة على اللوح يبدأ به الطلبة فور دخولهم دون أن ينتظروك.', en: '"Do now": a review question on the board students start as they walk in, without waiting for you.' },
      { ar: 'إشارة واحدة للانتباه (يد مرفوعة أو عدّ تنازلي من خمسة) تستعملها دائمًا.', en: 'One attention signal (a raised hand or a countdown from five) you always use.' },
      { ar: 'درّب على الروتين: نفّذوه، ثم أعيدوه أسرع، ثم امدح الدقة لا السرعة فقط.', en: 'Practise the routine: do it, redo it faster, then praise accuracy, not only speed.' },
      { ar: 'اختم بدقيقتين ثابتتين: تلخيص، وواجب مكتوب، وترتيب.', en: 'Close with two fixed minutes: summary, homework written down, tidy up.' },
    ],
    example: {
      ar: 'تبدأ كل حصة رياضيات بثلاث مسائل قصيرة على اللوح: واحدة من درس الأمس، وواحدة من الأسبوع الماضي، وواحدة من وحدة سابقة؛ فيبقى ما سبق حاضرًا دون حصة مراجعة خاصة.',
      en: 'Every maths lesson opens with three short problems: one from yesterday, one from last week, one from an earlier unit, keeping old material alive without a separate review lesson.',
    },
    pitfalls: [
      { ar: 'تغيير الإشارة أو الروتين كثيرًا؛ قوّته في ثباته.', en: 'Changing the signal or routine often; its power is in staying the same.' },
      { ar: 'إعلان الروتين دون التدرّب عليه؛ درّبوا عليه في الأسبوع الأول حتى يصير عادة.', en: 'Announcing a routine without practising it; practise it in the first week until it becomes a habit.' },
    ],
    minutes: [5, 10],
    groupSize: 'whole-class',
    source: { cite: 'Marzano, R. J., Marzano, J. S. & Pickering, D. J. (2003). Classroom Management That Works: Research-Based Strategies for Every Teacher. Alexandria, VA: ASCD.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'positive-behaviour',
    category: 'differentiation',
    title: { ar: 'إدارة السلوك الإيجابي', en: 'Positive behaviour management' },
    summary: {
      ar: 'تركّز على ما تريد أن تراه، وتمدحه بدقة، وتتعامل مع المخالفة بهدوء وخصوصية.',
      en: 'You focus on what you want to see, praise it precisely, and handle misbehaviour calmly and privately.',
    },
    whenToUse: {
      ar: 'دائمًا؛ وخاصة مع صف يكثر فيه التوبيخ ويقلّ فيه الانتباه.',
      en: 'Always; especially with a class where scolding is frequent and attention is scarce.',
    },
    steps: [
      { ar: 'اتفق مع الصف على ثلاث قواعد قصيرة مكتوبة بصيغة إيجابية («نستمع حين يتحدّث زميل»).', en: 'Agree three short rules with the class, phrased positively ("we listen when a classmate speaks").' },
      { ar: 'امدح السلوك المحدّد لا الشخص: «شكرًا لأنك بدأت المسألة فورًا».', en: 'Praise the specific behaviour, not the person: "thank you for starting the problem straight away".' },
      { ar: 'للمخالفة البسيطة: نظرة، أو اقتراب، أو ذكر الاسم بهدوء، قبل أي كلام أمام الصف.', en: 'For minor misbehaviour: a look, moving closer, or the name said quietly, before any public words.' },
      { ar: 'للمخالفة المتكررة: حديث خاص قصير بعد الحصة: ماذا حدث؟ ماذا تحتاج؟ ما الاتفاق؟', en: 'For repeated misbehaviour: a short private talk after class: what happened? What do you need? What is our agreement?' },
    ],
    example: {
      ar: 'في حصة مختبر: بدل «لماذا لا تلبس النظارة؟!» تقول للصف: «أرى أن المجموعة الثالثة لبست النظارات قبل أن تفتح الزجاجات، أحسنتم»، ثم تقترب بهدوء من الطالب الذي لم يلبسها.',
      en: 'In a lab lesson: instead of "why aren’t you wearing goggles?!", you tell the class "group three put their goggles on before opening the bottles, well done", then quietly approach the student without them.',
    },
    pitfalls: [
      { ar: 'المدح العام المتكرر («ممتاز» لكل شيء) يفقد قيمته.', en: 'Constant generic praise ("excellent" for everything) loses its value.' },
      { ar: 'المواجهة العلنية تحوّل المخالفة إلى عرض أمام الجمهور.', en: 'A public confrontation turns misbehaviour into a show for an audience.' },
    ],
    minutes: [1, 5],
    groupSize: 'whole-class',
    source: { cite: 'Rhodes, I. & Long, M. (2019). Improving Behaviour in Schools: Guidance Report. London: Education Endowment Foundation.', verifiedOn: SOURCES_CHECKED },
  },

  // ─── Trends & digital tools ──────────────────────────────────────────────
  {
    id: 'ai-in-classroom',
    category: 'trends',
    reviewedOn: REVIEWED,
    title: { ar: 'الذكاء الاصطناعي في الصف، وكيف تستفيد من «إقرأ»', en: 'AI in the classroom, and getting the most from Iqrra' },
    summary: {
      ar: 'استعمل الذكاء الاصطناعي مساعدًا في التحضير، وأبقِ القرار لك: راجع كل ما يُنتجه قبل أن يصل إلى الطلبة.',
      en: 'Use AI as an assistant in preparation and keep the decisions yours: check everything it produces before it reaches students.',
    },
    whenToUse: {
      ar: 'في التحضير: خطط الدروس، وأوراق العمل بمستويات مختلفة، وبنوك الأسئلة، ورسائل أولياء الأمور.',
      en: 'In preparation: lesson plans, worksheets at several levels, question banks and parent messages.',
    },
    steps: [
      { ar: 'ابدأ من الدرس لا من موضوع عام: اختر الصف والمبحث والدرس في «إقرأ» ليُبنى المحتوى على كتاب المنهاج.', en: 'Start from the lesson, not a general topic: pick the grade, subject and lesson in Iqrra so the content is built on the curriculum book.' },
      { ar: 'اطلب أكثر من نسخة: ورقة عمل سهلة وأخرى أصعب للهدف نفسه، ثم راجع النسختين كلتيهما.', en: 'Ask for more than one version: an easy and a harder worksheet for the same objective, then check both.' },
      { ar: 'راجع كل سؤال وكل إجابة بنفسك قبل الطباعة؛ النص العربي المنساب لا يعني أن الإجابة صحيحة.', en: 'Check every question and answer yourself before printing; fluent Arabic does not mean a correct answer.' },
      { ar: 'علّم الطلبة استعمالًا أمينًا: الذكاء الاصطناعي يشرح ويقترح، لكن الحلّ والتفكير لهم.', en: 'Teach students honest use: AI can explain and suggest, but the solving and thinking are theirs.' },
    ],
    example: {
      ar: 'قبل درس «المتتاليات»: تُنشئ في «إقرأ» خطة درس بأسلوب الاستقصاء، ثم ورقتي عمل إحداهما أسهل من الأخرى، ثم تقييمًا قصيرًا من خمسة أسئلة، وتراجع مفتاح الإجابة سؤالًا سؤالًا قبل أن تنشره للشعبة.',
      en: 'Before the «sequences» lesson: in Iqrra you create an inquiry lesson plan, two worksheets one easier than the other, and a five-question evaluation, then check the answer key question by question before publishing it to the class.',
    },
    pitfalls: [
      { ar: 'النشر دون مراجعة: الخطأ في مفتاح الإجابة يصل إلى أربعين طالبًا دفعة واحدة.', en: 'Publishing without checking: a wrong answer key reaches forty students at once.' },
      { ar: 'إدخال أسماء الطلبة أو بياناتهم الشخصية في أي أداة ذكاء اصطناعي عامة.', en: 'Typing students’ names or personal data into any public AI tool.' },
    ],
    minutes: [10, 30],
    groupSize: 'individual',
    source: { cite: 'Office of Educational Technology, U.S. Department of Education (2023). Artificial Intelligence and the Future of Teaching and Learning: Insights and Recommendations. Washington, DC.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'gamification',
    category: 'trends',
    reviewedOn: REVIEWED,
    title: { ar: 'التلعيب: عناصر اللعب في التعلّم', en: 'Gamification: game elements in learning' },
    summary: {
      ar: 'تستعير من الألعاب التحدّي والنقاط والمستويات والتغذية الراجعة الفورية، وتوظّفها في تدريب على هدف الدرس.',
      en: 'You borrow challenge, points, levels and instant feedback from games and put them to work on the lesson’s objective.',
    },
    whenToUse: {
      ar: 'في التدريب والمراجعة، حين يحتاج الطلبة إلى تكرار مهارة دون ملل.',
      en: 'For practice and review, when students need to repeat a skill without boredom.',
    },
    steps: [
      { ar: 'حدّد المهارة التي تحتاج إلى تكرار، فاللعبة وسيلة لا هدف.', en: 'Name the skill that needs repetition; the game is a means, not the goal.' },
      { ar: 'صمّم مستويات متدرّجة يفتح كل منها الذي بعده.', en: 'Design graded levels, each unlocking the next.' },
      { ar: 'كافئ التقدّم والجهد لا الترتيب وحده، كي لا يستسلم المتأخرون.', en: 'Reward progress and effort, not ranking alone, so those behind do not give up.' },
      { ar: 'اختم بنقاش قصير: ما الذي تعلّمناه من الأخطاء في اللعبة؟', en: 'Close with a short discussion: what did we learn from the mistakes in the game?' },
    ],
    example: {
      ar: 'مراجعة قانون الجيوب وقانون جيب التمام بأداة «تحدي الصف» في «إقرأ»: تتنافس المجموعات في جولات، كل جولة أصعب من سابقتها، وتُحسب نقطة إضافية للمجموعة التي تشرح خطأ إجابتها الخاطئة.',
      en: 'Reviewing the sine and cosine rules with Iqrra’s «Class challenge» tool: groups compete in rounds that get harder, with a bonus point for the group that explains why a wrong answer was wrong.',
    },
    pitfalls: [
      { ar: 'منافسة فردية على الترتيب وحدها؛ اجمع المنافسة مع التعاون، كأن تتنافس فرق يعمل أفرادها معًا.', en: 'Individual competition on rank alone; combine competition with collaboration, such as teams whose members work together.' },
      { ar: 'لعبة ممتعة لا تتدرّب فيها على هدف الدرس.', en: 'A fun game that does not practise the lesson’s objective.' },
    ],
    minutes: [10, 25],
    groupSize: 'groups',
    source: { cite: 'Sailer, M. & Homner, L. (2020). The gamification of learning: A meta-analysis. Educational Psychology Review, 32(1), 77–112.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'blended-learning',
    category: 'trends',
    reviewedOn: REVIEWED,
    title: { ar: 'التعلّم المدمج ومحطّات التدوير', en: 'Blended learning and station rotation' },
    summary: {
      ar: 'تدمج العمل الرقمي بالعمل الصفي، فتتنقّل المجموعات بين محطة معك، ومحطة رقمية، ومحطة تعاونية.',
      en: 'You combine digital and classroom work: groups rotate between a station with you, a digital station and a collaborative one.',
    },
    whenToUse: {
      ar: 'حين تتوفر بضعة أجهزة لا جهاز لكل طالب، وتريد وقتًا مع مجموعة صغيرة.',
      en: 'When a few devices are available rather than one per student, and you want time with a small group.',
    },
    steps: [
      { ar: 'جهّز ثلاث محطات: مع المعلم (شرح مركّز)، ورقمية (تدريب أو محاكاة)، وتعاونية (مسألة مشتركة).', en: 'Set three stations: teacher-led (focused teaching), digital (practice or simulation), collaborative (a shared problem).' },
      { ar: 'قسّم الصف إلى ثلاث مجموعات، ومدّة المحطة من ١٢ إلى ١٥ دقيقة.', en: 'Split the class into three groups, 12–15 minutes per station.' },
      { ar: 'اجعل المحطة الرقمية مستقلة تمامًا بتعليمات مكتوبة، كي لا يقاطعك أحد.', en: 'Make the digital station fully independent with written instructions, so nobody interrupts you.' },
      { ar: 'استعمل نتائج المحطة الرقمية لتكوين مجموعات الحصة القادمة.', en: 'Use the digital station’s results to form next lesson’s groups.' },
    ],
    example: {
      ar: 'في درس «المول والكتلة المولية»: محطة معك للتحويل بين الكتلة وعدد المولات بالأمثلة، ومحطة رقمية بتدريب يصحّح فورًا، ومحطة تعاونية تجيب فيها المجموعة: «أيّهما فيه ذرات أكثر: ١٢ غرامًا من الكربون أم ١٢ غرامًا من المغنيسيوم؟ ولماذا؟»',
      en: 'In «the mole and molar mass»: a station with you converting between mass and moles with examples, a digital station with practice that marks instantly, and a collaborative one where the group answers: "which has more atoms, 12 g of carbon or 12 g of magnesium, and why?"',
    },
    pitfalls: [
      { ar: 'محطة رقمية بلا مهمة مكتوبة تتحوّل إلى تصفّح.', en: 'A digital station with no written task turns into browsing.' },
      { ar: 'الانتقال بلا إشارة واضحة يضيع دقائق كل دورة.', en: 'Rotating without a clear signal loses minutes every round.' },
    ],
    minutes: [40, 45],
    groupSize: 'groups',
    source: { cite: 'Means, B., Toyama, Y., Murphy, R. F. & Baki, M. (2013). The effectiveness of online and blended learning: A meta-analysis of the empirical literature. Teachers College Record, 115(3).', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'social-emotional-learning',
    category: 'trends',
    reviewedOn: REVIEWED,
    title: { ar: 'التعلّم الاجتماعي العاطفي', en: 'Social and emotional learning (SEL)' },
    summary: {
      ar: 'تبني في الحصة مهارات إدارة المشاعر والعمل مع الآخرين، جزءًا من تعليم المادة لا حصةً بجانبها.',
      en: 'You build skills for managing emotions and working with others inside the lesson, as part of teaching the subject rather than beside it.',
    },
    whenToUse: {
      ar: 'قبل الاختبارات وفي أوقات الضغط، ومع الطلبة الذين يقولون «أنا لا أفهم الرياضيات».',
      en: 'Before exams and in stressful periods, and with students who say "I’m just bad at maths".',
    },
    steps: [
      { ar: 'ابدأ الحصة أحيانًا بسؤال قصير عن الحال: «من ١ إلى ٥، كيف طاقتك اليوم؟»', en: 'Sometimes open with a short check-in: "from 1 to 5, how is your energy today?"' },
      { ar: 'تحدّث عن الخطأ على أنه جزء من التعلّم، وشارك خطأً وقعت فيه أنت.', en: 'Talk about mistakes as part of learning, and share one you made yourself.' },
      { ar: 'علّم جملًا للنقاش المحترم: «أوافقك لأن…»، «أرى الأمر بطريقة أخرى…».', en: 'Teach phrases for respectful discussion: "I agree because…", "I see it another way…".' },
      { ar: 'قبل الاختبار: دقيقة تنفّس وكتابة ما يقلق الطالب، ثم يبدأ الاختبار.', en: 'Before a test: a minute of breathing and writing down a worry, then the paper.' },
    ],
    example: {
      ar: 'قبل اختبار الوحدة: يكتب الطلبة في دقيقة ما يقلقهم ثم يطوون الورقة، وتقول: «إن علقت في سؤال فانتقل إلى غيره وعد إليه»، وتبدأ ورقة الاختبار بسؤال يستطيع الجميع حلّه.',
      en: 'Before the unit test: students spend a minute writing down a worry and fold the paper; you say "if you get stuck, move on and come back", and the paper opens with a question everyone can do.',
    },
    pitfalls: [
      { ar: 'لحظات متفرّقة بلا خطة؛ البرامج التي ظهر أثرها كانت متسلسلة وتسمّي المهارة التي تعلّمها صراحةً.', en: 'Scattered moments with no plan; the programmes that showed an effect were sequenced and named the skill they taught explicitly.' },
      { ar: 'إجبار الطلبة على مشاركة مشاعرهم أمام الصف.', en: 'Forcing students to share feelings in front of the class.' },
    ],
    minutes: [2, 10],
    groupSize: 'whole-class',
    source: { cite: 'Durlak, J. A., Weissberg, R. P., Dymnicki, A. B., Taylor, R. D. & Schellinger, K. B. (2011). The impact of enhancing students’ social and emotional learning: A meta-analysis of school-based universal interventions. Child Development, 82(1), 405–432.', verifiedOn: SOURCES_CHECKED },
  },
  {
    id: 'steam',
    category: 'trends',
    reviewedOn: REVIEWED,
    lessonStyle: 'inquiry',
    title: { ar: 'منحى STEAM: العلوم والتقنية والهندسة والفنون والرياضيات', en: 'STEAM: science, technology, engineering, arts and maths' },
    summary: {
      ar: 'مشروع يدمج أكثر من مادة لحلّ مشكلة تصميم حقيقية، ينتهي بنموذج يُعرض.',
      en: 'A project that combines several subjects to solve a real design problem, ending in a model that is presented.',
    },
    whenToUse: {
      ar: 'في نهاية وحدة، أو بالتعاون مع معلّم مادة أخرى، أو لنادٍ علمي أو معرض مدرسي.',
      en: 'At the end of a unit, together with another subject’s teacher, or for a science club or school fair.',
    },
    steps: [
      { ar: 'اطرح تحدّي تصميم بقيود واضحة (المواد، والميزانية، والوقت).', en: 'Pose a design challenge with clear constraints (materials, budget, time).' },
      { ar: 'تخطّط المجموعات وترسم وتحسب قبل أن تبني.', en: 'Groups plan, sketch and calculate before they build.' },
      { ar: 'ابنوا واختبروا وحسّنوا: دورة واحدة على الأقل من التجربة والتعديل.', en: 'Build, test, improve: at least one cycle of trying and revising.' },
      { ar: 'تعرض كل مجموعة نموذجها: ما الرياضيات أو العلوم التي استعملتها؟ ماذا ستغيّر؟', en: 'Each group presents its model: which maths or science did you use? What would you change?' },
    ],
    example: {
      ar: 'تحدّي «فلتر ماء» لمدرسة في البادية: تصمّم المجموعات فلترًا من رمل وحصى وفحم، وتقيس عكارة الماء قبل الترشيح وبعده، وتحسب كلفة الفلتر، وترسم ملصقًا يشرح طريقة استعماله.',
      en: 'A "water filter" challenge for a school in the Badia: groups design a filter from sand, gravel and charcoal, measure turbidity before and after, cost the filter, and draw a poster explaining how to use it.',
    },
    pitfalls: [
      { ar: 'مشروع ممتع يغيب فيه محتوى المنهاج؛ اربطه بنتاجات تعلّم محدّدة.', en: 'A fun project with no curriculum content; tie it to specific learning outcomes.' },
      { ar: 'تقييم الشكل النهائي وحده وإهمال التفكير والتحسين.', en: 'Assessing only the final look and ignoring the thinking and iteration.' },
    ],
    minutes: [90, 180],
    groupSize: 'groups',
    source: { cite: 'White, D. & Delaney, S. (2021). Full STEAM ahead, but who has the map for integration? A PRISMA systematic review on the incorporation of interdisciplinary learning into schools. LUMAT, 9(2), 9–32.', verifiedOn: SOURCES_CHECKED },
  },
];
