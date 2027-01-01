/**
 * Grade 8 grammar for the English corner: the authored Semester 1 and Semester 2 lessons (specs:
 * docs/superpowers/specs/2026-11-04-english-corner-grammar-g8-s1-design.md and
 * docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md), each a unit of hand-written items from
 * `englishGrammarG8Items.ts` or `englishGrammarG8S2Items.ts`. Nothing is pictured. Every unit ships `reviewedBy: null`: offered to nobody until a teacher
 * signs the printed form (`docs/english-grammar-g8-review.html`). `NOT_COVERED_G8` is what the form says is left out.
 *
 * Imports only types from the engine, and the hub (which does not import the engine): `englishGrammar.ts` imports this file.
 */
import type { GrammarUnit } from './englishGrammar.ts';
import { G8_ITEM_LESSONS } from './englishGrammarG8Items.ts';
import { G8S2_ITEM_LESSONS } from './englishGrammarG8S2Items.ts';
import { hubLessonsForGrade } from './englishHub.ts';

const HUB_ORDER = new Map(hubLessonsForGrade(8).map((l, i) => [l.id, i]));

const UNITS_G8: GrammarUnit[] = [...G8_ITEM_LESSONS, ...G8S2_ITEM_LESSONS].map(l => ({ lessonId: l.lessonId, reviewedBy: null, patterns: [], slots: {}, items: l.items }) satisfies GrammarUnit);

/** In the book's order, so the sheet reads unit by unit. */
export const GRAMMAR_UNITS_G8: GrammarUnit[] = [...UNITS_G8].sort((a, b) => HUB_ORDER.get(a.lessonId)! - HUB_ORDER.get(b.lessonId)!);

const SHARED = [
  'لا صور ولا «نعم أم لا» في هذا الدرس: الجملة تُحدِّد الصيغة، والأسئلة عن القواعد لا عن المعلومات.',
  '«صح أم خطأ» صامت عمدًا: الجملة الخاطئة غير سليمة لغويًا فلا نُسمعها. «اختر الكلمة» و«رتّب الجملة» يقرآن الجملة الصحيحة بعد الإجابة.',
];

const L = (s: string) => `kbl-g8-eng-s1-nccd-${s}`;
const L2 = (s: string) => `kbl-g8-eng-s2-nccd-${s}`;

/** What a Grade 8 lesson does not cover, and why — printed on the teacher's form. One bullet per item, no `"`, `&`, `<` or `>`. */
export const NOT_COVERED_G8: Record<string, string[]> = {
  [L('u1_l1')]: [...SHARED, 'المضارع البسيط للروتين اليومي: -s أو -es مع he و she و it، والنفي بـ doesn\'t أو don\'t مع المصدر؛ الخيارات الخاطئة كلها في الشكل. المضارع المستمر غير مشمول هنا لأنه موضوع الوحدة الرابعة.'],
  [L('u1_l3')]: [...SHARED, 'أسئلة do و does وكلمات الاستفهام وموضع ظرف التكرار (she always eats breakfast لا she eats always breakfast)؛ الخيارات الخاطئة كلها في الشكل أو الترتيب. وكلمة sometimes غير مشمولة لأنها تقبل أكثر من موضع في الجملة.'],
  [L('u2_l1')]: [...SHARED, 'there is مع المفرد وغير المعدود و there are مع الجمع، و some في الإثبات و any في النفي والسؤال. جملة مثل Would you like some tea? غير مشمولة لأن some تأتي فيها في سؤال.'],
  [L('u2_l3')]: [...SHARED, 'can للقدرة والمساعدة في أعمال المنزل: الفعل بعد can بلا to وبلا -s، وفي السؤال تأتي Can أولًا ثم الفاعل. في صفوف can و can\'t الخيار الخاطئ سليم لغويًا لكن الجزء الأول من الجملة، قبل so أو but، يستبعده، وهي أحكام يراجعها المعلم.'],
  [L('u3_l1')]: [...SHARED, 'المعدود (an apple، three eggs) وغير المعدود (some rice، water) ولا جمع لغير المعدود في الجمل. لا تُستخدم أسماء لها جمع مقبول مثل sugar أو fruit أو paper.'],
  [L('u3_l4')]: [...SHARED, 'much و many و a few و a little و how much و how many: العدّ يُحدِّد الخيار. صفوف much و many في النفي والسؤال فقط، فجملة مثل I have much money غير مشمولة لأن a lot of أنسب منها في الإثبات.'],
  [L('u4_l1')]: [...SHARED, 'المضارع المستمر: am أو is أو are مع -ing، والتهجئة (running، making)، والسؤال والنفي. الخيارات الخاطئة كلها في الشكل؛ والمقابلة بين البسيط والمستمر في الدرس التالي.'],
  [L('u4_l3')]: [...SHARED, 'البسيط مع كلمات العادة (every day، every morning، often، usually، rarely) والمستمر مع now أو Look! أو at the moment؛ وكلمتا this week و always غير مشمولتين لأنهما تقبلان الصيغتين. أفعال الحالة (like، know) لا تأتي بصيغة المستمر. في صفوف العادة تختار كلمة العادة المعنى المعتاد، والخيار المستمر هو المعنى المؤقت الذي تستبعده تلك الكلمة، وهو حكم يراجعه المعلم.'],
  [L('u5_l1')]: [...SHARED, 'الماضي البسيط: -ed للمنتظمة (وتهجئة studied و stopped) والصيغة الثانية للشاذة (went لا goed). وكلمات yesterday و last week و ago تستبعد المضارع في صفوف الزمن؛ والخيار الخاطئ فيها سليم لغويًا لكن الكلمة تستبعده.'],
  [L('u5_l4')]: [...SHARED, 'هذا الدرس بلا أنشطة كلمات أو قراءة لأنه بلا مفردات؛ لن يظهر للطلاب إلا بعد توقيعكم.', 'Did في السؤال والنفي يأخذ المصدر بلا -ed (Did you see لا Did you saw، didn\'t go لا didn\'t went)؛ والإجابات القصيرة (Yes, I did) غير مشمولة.'],
  [L2('u6_l1')]: [...SHARED, 'الصفات القصيرة تأخذ er و est (colder و the tallest) والطويلة تأخذ more و most (more interesting)؛ الخيار الخاطئ في الأولى more أو most قبل الصفة القصيرة، وفي الثانية er أو est بعد الصفة الطويلة. لم نستخدم صفات تقبل الصيغتين مثل clever و quiet و simple و happy.', 'الصيغ الشاذة better و worse و best و worst مقابل gooder و goodest و worser و more better و most best و more worse و most worst. لم نستخدم farther ولا further، ولا more good أو more bad لأنهما تقبلان في بعض الجمل، ولا badder ولا baddest لأن العامية تستعملهما. في جمل المقارنة كلمة than وفي جمل التفضيل كلمة the.'],
  [L2('u6_l4')]: [...SHARED, 'too much مع اسم غير معدود و too many مع جمع، والاسم يلي الكلمتين مباشرة؛ الخيار الخاطئ هو الأخرى. enough قبل الاسم مباشرة (enough chairs لا enough of chairs، فبعد of يلزم تعريف مثل enough of the chairs)، وبعد الصفة (tall enough لا enough tall)، و too قبل الصفة مقابل too much. الصفة في هذه الصفوف تلي is أو are أو am أو was أو were مباشرة. لم نستخدم very ولا much too ولا had enough of.', 'لم نستخدم أسماء مثل time و room و money و space و reason و courage لأن enough تأتي بعدها في تعبيرات ثابتة (time enough).'],
  [L2('u7_l1')]: [...SHARED, 'am أو is أو are أو isn\'t أو aren\'t مع going to ثم الفعل بصيغة المصدر، وبعد going to فعل لا مكان. الخيارات الخاطئة: be لا يطابق الفاعل (I is و We am و It are)، أو فعل مُفسَد بعد going to (-s أو -ing أو -ed أو ماضٍ شاذ أو to زائدة قبله)، أو Do أو Does أو don\'t أو doesn\'t بدل be في السؤال والنفي. لا مقابلة مع will ولا gonna، ولا going to بمعنى الذهاب إلى مكان (going to school).'],
  [L2('u7_l4')]: [...SHARED, 'المضارع المستمر للمستقبل: am أو is أو are مع فعل -ing وكلمة زمن مستقبل (tomorrow و tonight و this weekend و next week و on Friday وأمثالها). الخيارات الخاطئة: be لا يطابق الفاعل، أو be الصحيحة مع الفعل بصيغة المصدر (am bake). في الأسئلة والنفي الخيار الخاطئ Do أو Does أو don\'t أو doesn\'t مع فعل -ing، أو be لا يطابق الفاعل. لم نستخدم المضارع البسيط مموِّهًا لأنه مقبول للمواعيد المحددة، ولم نحذف be لأن حذفها يُسمع في بعض اللهجات.', 'في صفوف meaning تستبعد كلمة tomorrow أو next week أو next month أو next year أو next summer أو next Friday أو next weekend صيغة الماضي البسيط أو المضارع التام للفعل نفسه؛ والخيار الخاطئ سليم من حيث الشكل، وهو حكم يراجعه المعلم. لم نستخدم on Saturday في هذه الصفوف لأن الماضي يقبلها.'],
  [L2('u8_l1')]: [...SHARED, 'will و won\'t مع المصدر؛ الخيار الخاطئ يُبقي will أو won\'t ويُفسد الفعل نفسه (will rains و will to arrive و won\'t being). في الأسئلة الجواب هو الفعل لا will، لأن حذف will أو استبدالها بـ do قد يعطي سؤالًا سليمًا آخر، والخيار الخاطئ فيها يُبقي will وترتيب الكلمات ويُفسد الفعل بـ -s أو -ed أو ماضٍ شاذ أو to قبله، بلا صيغة -ing. لم نستخدم المضارع البسيط ولا going to ولا would مموِّهًا، ولم ترد going to ولا would في أي جملة؛ وفي جمل If يأتي المضارع البسيط في جملة الشرط فقط ويقع الاختيار في جملة الجواب.'],
  [L2('u8_l3')]: [...SHARED, 'ظروف الحال بـ ly (carefully) والخيار الخاطئ الصفة (careful)؛ والشاذة well و fast مقابل good و fastly. الخياران good بدل well و fastly بدل fast لا يصحان في الإنجليزية الفصيحة، لكنهما ليسا كلمتين غير موجودتين: good تُسمع ظرفًا في الكلام الدارج، و fastly ترد في المعاجم على أنها غير قياسية. لذلك تبقى صفوف well و fast حكمًا يراجعه المعلم. لم نستخدم hard لأن خيارها الخاطئ hardly كلمة حقيقية بمعنى آخر، ولا lately ولا nearly لأن لهما معنى مختلفًا، ولا early لأن earlily مُدرجة في بعض المعاجم. في صفوف well تأتي الكلمة بعد very أو so أو how أو as فقط.', 'يقع الظرف في معظم صفوف ly (12 من 14) قبل الفعل مباشرة (carefully crossed) حيث لا تقع الصفة، وفي صفين فقط بعد الفعل والمفعول مع صفة لا تصح هناك في الإنجليزية الفصيحة (patiently و gracefully). ولم نضع بعد الفعل صفة تُستعمل ظرفًا في الكلام الدارج مثل slow و quick؛ وترد careful و neat و polite قبل الفعل فقط.', 'في صفوف الصفة أو الظرف تأتي الصفة بعد be أو بعد a أو an وقبل اسم، والخيار الخاطئ الظرف؛ ولا يأتي بعد الصفة إلا نهاية الجملة أو about أو of أو اسمها. لم نستخدم أفعالًا رابطة مثل look و feel و taste لأن الصفة والظرف قد يأتيان بعدها بمعنيين مختلفين.'],
};
