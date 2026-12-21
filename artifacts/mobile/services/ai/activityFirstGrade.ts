/**
 * Offline classroom activities and quick checks for a Grade 1 lesson.
 *
 * The six activity formats in `activityBlueprints.ts` are written for a class
 * that reads and writes: swept on 2026-11-13, a Grade 1 «حرف الباء» activity
 * opened with «استرجاع صامت: الدفاتر مغلقة. اكتب من ذاكرتك…», its discussion
 * asked six-year-olds to defend «يمكن تطبيق حرف الباء في كل الحالات دون
 * استثناء» with a written justification, and its game asked teams to «عرّف حرف
 * الباء» on a whiteboard and bet points. The quick check a slide deck places
 * («اشرح بكلماتك… اكتب إجابتك على لوحك») had the same problem.
 *
 * So a Grade 1 lesson gets its own version of each format, built from the same
 * per-kind content as its lesson plan (`firstGradeContent` in
 * `lessonPlanFirstGrade.ts`): short teacher-led steps with objects, pictures,
 * songs and movement; children answer by pointing, saying, colouring or
 * copying. The formats still differ in what defines them — alone, small groups
 * with one job each, a whole-class circle that votes with thumbs, making with
 * the hands, a game with rounds and a winner, a short warm-up.
 *
 * Maths keeps its concrete items (now the lesson's own, `earlyG1Ops`), read
 * aloud and answered with fingers or number cards. The live prompt carries the
 * same rule (`artifacts/api-server/src/lib/firstGrade.ts`).
 */
import type { ActivitySlide } from './AIService.ts';
import type { KBLesson } from '../knowledgeBase.ts';
import type { Lang, PracticeWQ } from './mathPractice.ts';
import { distributeMinutes, type ActivityBlueprint, type ActivityBlueprintId } from './activityBlueprints.ts';
import { ANSWER, WRITING_LIMIT, arabicLessonType, firstGradeContent, isPunctuation, titleDetail, type EarlyGrade } from './lessonPlanFirstGrade.ts';
import type { LessonKind } from './lessonPlanKinds.ts';

export interface FirstGradeActivityContext {
  topic: string;
  lang: Lang;
  kind: LessonKind;
  kb: KBLesson | null;
  /** Concrete items already drawn (maths); empty for every other subject. */
  practice: PracticeWQ[];
  duration: number;
  variant?: number;
  /** A unit or semester review: its warm-up looks back over the units, not at «yesterday's lesson». */
  revision?: boolean;
  /** Grade 1 (the default), 2 or 3 — see `EarlyGrade` in `lessonPlanFirstGrade.ts`. */
  grade?: EarlyGrade;
}

type Pair = { ar: string; en: string };

/** A quiz item's stem without its options or answer lines, to be read aloud. */
function spoken(item: PracticeWQ | undefined): string | null {
  if (!item) return null;
  return item.text.split('\n\n')[0]!.trim() || null;
}

/** One round of the game per kind: what the teacher says and how the children answer. */
function gameRound(ctx: FirstGradeActivityContext): Pair {
  const t = ctx.topic;
  switch (ctx.kind) {
    case 'arabic': {
      const lesson = arabicLessonType(ctx.kb?.titleAr ?? t);
      if (lesson.type === 'letter') {
        return {
          ar: `سأقول كلمات مألوفة واحدة بعد الأخرى: إذا كان فيها صوت حرف ${lesson.letter} يقف الفريق، وإن لم يكن يبقى جالسًا.`,
          en: `I will say familiar words one at a time: if a word has the sound of ${lesson.letter}, the team stands up; if not, they stay seated.`,
        };
      }
      const detail = titleDetail(ctx.kb?.titleAr ?? t);
      if (lesson.type === 'write' && isPunctuation(detail)) {
        return {
          ar: `سأقرأ جملة بلا علامات ترقيم، ويرفع الفريق بطاقة العلامة التي تحتاجها من «${detail}»، ثم يكتبها طفل من الفريق في موضعها على السبورة.`,
          en: `I will read a sentence with no punctuation; the team holds up the card of the mark it needs from “${detail}”, then one child writes it in place on the board.`,
        };
      }
      if ((ctx.grade ?? 1) >= 2 && lesson.type === 'write' && detail) {
        return {
          ar: `سأقول كلمة، ويرفع الفريق بطاقة «نعم» إذا كانت فيها «${detail}» وبطاقة «لا» إذا لم تكن، ثم يكتبها طفل من الفريق على السبورة.`,
          en: `I will say a word; the team holds up “yes” if it has “${detail}” and “no” if not, then one child from the team writes it on the board.`,
        };
      }
      if ((ctx.grade ?? 1) >= 2 && lesson.type === 'read') {
        return {
          ar: `سأقرأ جملة من ${detail ? `نص «${detail}»` : 'النص'} وأتوقف قبل كلمة، ويكمل الفريق الكلمة بصوت واحد.`,
          en: `I will read a sentence from ${detail ? `“${detail}”` : 'the text'} and stop before a word; the team finishes it together.`,
        };
      }
      return {
        ar: 'سأرفع بطاقة كلمة أو صورة، ويقرؤها الفريق أو يسمّيها بصوت واحد.',
        en: 'I will hold up a word or picture card, and the team reads or names it together.',
      };
    }
    case 'english':
      return {
        ar: 'لعبة «Simon says»: أقول كلمة من الدرس مع «Simon says» فيؤدّي الفريق حركتها، ومن دونها لا يتحرك أحد.',
        en: 'A “Simon says” game: when I say a lesson word with “Simon says” the team does its action; without it, nobody moves.',
      };
    case 'recitation':
      return {
        ar: `سأبدأ مقطعًا مما تعلّمناه في «${t}»، ويكمله الفريق بصوت واحد.`,
        en: `I will start a part of what we learned in “${t}”, and the team finishes it together.`,
      };
    case 'movement':
      return {
        ar: `سباق تتابع قصير: يؤدّي كل طفل في الفريق حركة «${t}» إلى القمع ويعود ويلمس يد زميله.`,
        en: `A short relay: each child in the team does “${t}” to the cone, comes back and touches the next child’s hand.`,
      };
    case 'making':
      return {
        ar: 'سأؤدّي إيقاعًا أو حركة أو أعرض لونًا، ويقلّده الفريق كما هو.',
        en: 'I will play a rhythm, do a movement or show a colour, and the team copies it exactly.',
      };
    case 'science':
    case 'social':
      return {
        ar: 'سأرفع صورة من الدرس، ويركض طفل من الفريق ليضعها في الصندوق الصحيح من صندوقين.',
        en: 'I will hold up a picture from the lesson, and one child from the team runs to put it in the right one of two boxes.',
      };
    case 'calc':
    default: {
      const q = spoken(ctx.practice[0]);
      if ((ctx.grade ?? 1) === 3) {
        return {
          ar: `سأقرأ مسألة أو أكتبها على السبورة${q ? ` (مثل: «${q}»)` : ''}، ويحلّها الفريق معًا، ويكتب أحدهم الناتج على لوح الفريق ويرفعه.`,
          en: `I will read or write a problem on the board${q ? ` (like: “${q}”)` : ''}; the team solves it together and one child writes the answer on the team board and holds it up.`,
        };
      }
      return {
        ar: `سأقرأ سؤالًا بصوت عالٍ${q ? ` (مثل: «${q}»)` : ''}، ويرفع الفريق بطاقة العدد الصحيح أو يُظهره بالأصابع.`,
        en: `I will read a question aloud${q ? ` (like: “${q}”)` : ''}, and the team holds up the right number card or shows it with fingers.`,
      };
    }
  }
}

/** A hands-on task per kind: something the children make or handle. */
function handsOnTask(ctx: FirstGradeActivityContext): Pair {
  const t = ctx.topic;
  switch (ctx.kind) {
    case 'arabic': {
      const lesson = arabicLessonType(ctx.kb?.titleAr ?? t);
      if (lesson.type === 'letter') {
        return {
          ar: `يشكّل كل طفل حرف ${lesson.letter} بالصلصال أو بالخيط على ورقة، ثم يتتبّعه بإصبعه وهو ينطق صوته.`,
          en: `Each child shapes the letter ${lesson.letter} with clay or string on paper, then traces it with a finger while saying its sound.`,
        };
      }
      if ((ctx.grade ?? 1) >= 2) {
        return {
          ar: 'يصنع كل طفل بطاقات لكلمات من الدرس، ويرتّبها في جملة قصيرة على ورقة ويلصقها، ثم يقرؤها لي ويكتبها تحتها.',
          en: 'Each child makes word cards from the lesson, arranges them into a short sentence on a sheet and sticks them down, then reads it to me and writes it underneath.',
        };
      }
      return {
        ar: 'يقصّ كل طفل صورًا ويلصقها بجانب الكلمة المناسبة على ورقة، ثم يقرأ الكلمات لي.',
        en: 'Each child cuts out pictures and sticks them next to the right word on a sheet, then reads the words to me.',
      };
    }
    case 'english':
      return {
        ar: 'يصنع كل طفل بطاقة صورة لكلمة من الدرس (يرسمها ويلوّنها)، ثم يرفعها ويقول كلمتها بالإنجليزية.',
        en: 'Each child makes a picture card for a lesson word (draws and colours it), then holds it up and says the word.',
      };
    case 'calc':
      if ((ctx.grade ?? 1) === 3) {
        return {
          ar: `يمثّل كل طفل مثالًا على «${t}» بالأدوات (قطع العشرات والمئات، أو مصفوفة من الأزرار، أو أشكال، أو شرائط كسور)، ثم يكتبه بالأرقام على لوحه، ويقارنه بما أكتبه على السبورة.`,
          en: `Each child builds an example of “${t}” with materials (tens and hundreds blocks, a button array, shapes or fraction strips), writes it in numbers on their board, and checks it against what I write on the board.`,
        };
      }
      return {
        ar: `يمثّل كل طفل «${t}» بالمكعبات أو الحبات على الطاولة، ثم يعدّ ويقول الناتج، ويقارنه بما أمثّله أنا على السبورة.`,
        en: `Each child builds “${t}” with cubes or beads on the table, counts and says the answer, and checks it against what I show on the board.`,
      };
    case 'science':
      return {
        ar: 'يتفحّص الأطفال أشياء حقيقية من الدرس بالعدسة واللمس، ويصنّفونها في صحنين، ثم يقول كل طفل لماذا وضع شيئه هنا.',
        en: 'The children examine real objects from the lesson with a magnifying glass and by touch, sort them onto two plates, and each says why they put theirs there.',
      };
    case 'social':
      return {
        ar: 'يصنع الأطفال من الورق المقوّى نموذجًا بسيطًا لما في الدرس (إشارة مرور، علم، بيت في الحي) ويلوّنونه، ثم يحكي كل طفل عنه بجملة.',
        en: 'The children make a simple card model of something in the lesson (a traffic light, a flag, a house in the neighbourhood) and colour it, then each says one sentence about it.',
      };
    case 'recitation':
      return {
        ar: `يلوّن كل طفل بطاقة صغيرة تعبّر عن «${t}» ليعلّقها في الصف أو في البيت، ويقول ما تذكّره به.`,
        en: `Each child colours a small card about “${t}” to hang in the class or at home, and says what it reminds them of.`,
      };
    case 'movement':
      return {
        ar: 'يرتّب الأطفال مع المعلم مسارًا بالأقماع والأطواق، ثم يمرّ كل طفل فيه مؤدّيًا الحركة.',
        en: 'The children set out a course of cones and hoops with me, then each child goes through it doing the movement.',
      };
    case 'making':
    default:
      return {
        ar: 'يصنع كل طفل عمله الصغير بالمواد المتاحة (رسمًا أو قصًّا ولصقًا أو آلة إيقاع بسيطة)، ويعرضه على زميله.',
        en: 'Each child makes their own small piece with the materials (a drawing, a cut-and-paste or a simple rhythm instrument) and shows it to a classmate.',
      };
  }
}

const TIPS: Pair[] = [
  { ar: 'تعليمات قصيرة، جملة واحدة في كل مرة، مع نموذج أؤدّيه قبل أن يبدأ الأطفال.', en: 'Short instructions, one sentence at a time, with a model I do before the children start.' },
  { ar: 'الإجابة بالإشارة أو بصوت واحد أو بالإبهام تشرك الصف كله.', en: 'Answers by pointing, in one voice or with thumbs involve the whole class.' },
  { ar: 'أمدح المحاولة باسم الطفل، وأصحّح بإعادة النموذج لا بقول «خطأ».', en: 'Praise the try by the child’s name, and correct by repeating the model rather than saying “wrong”.' },
];

const L = (ctx: FirstGradeActivityContext, p: Pair) => (ctx.lang === 'ar' ? p.ar : p.en);

/**
 * A review covers several lessons, so everything it says names them all
 * («مفردات الدروس», never «مفردات الدرس»). The specific phrases go first; the
 * last rule of each language catches the rest («من الدرس» → «من الدروس»).
 */
const REVIEW_WORDING: Array<[RegExp, string]> = [
  [/أنشودة الدرس أو تسجيلها/g, 'أناشيد الدروس أو تسجيلاتها'],
  [/أنشودة الدرس/g, 'أناشيد الدروس'],
  [/الدرس/g, 'الدروس'],
  [/The lesson song or its recording/g, 'The lessons’ songs or their recordings'],
  [/as the lesson needs/g, 'as the lessons need'],
  [/the lesson words/g, 'the lessons’ words'],
  [/\b([Tt])he lesson\b(?![s’])/g, '$1he lessons'],
];
const forReview = (x: string) => REVIEW_WORDING.reduce((y, [re, to]) => y.replace(re, to), x);

export function buildFirstGradeActivity(id: ActivityBlueprintId, ctx: FirstGradeActivityContext): ActivityBlueprint {
  const b = oneLesson(id, ctx);
  if (!ctx.revision) return b;
  return {
    ...b,
    titleSuffix: forReview(b.titleSuffix), groupSize: forReview(b.groupSize), objective: forReview(b.objective),
    materials: b.materials.map(forReview), teacherTips: b.teacherTips.map(forReview),
    differentiation: forReview(b.differentiation), assessment: forReview(b.assessment),
    steps: b.steps.map(st => ({ ...st, title: forReview(st.title), description: forReview(st.description) })),
  };
}

function oneLesson(id: ActivityBlueprintId, ctx: FirstGradeActivityContext): ActivityBlueprint {
  const grade = ctx.grade ?? 1;
  const c = firstGradeContent(ctx.kind, ctx.topic, ctx.kb?.titleAr ?? ctx.topic, grade);
  const ar = ctx.lang === 'ar';
  const t = ctx.topic;
  const limit = WRITING_LIMIT[grade];
  const say = ANSWER[grade];
  // The second tip carries the grade's writing limit (Grade 1 copies; Grade 2 writes a short sentence).
  const tip = (i: number) => {
    const k = (i + (ctx.variant ?? 0)) % TIPS.length;
    return L(ctx, TIPS[k]!) + (k === 1 ? ` ${ar ? limit.ar : limit.en}` : '');
  };
  const mk = (pairs: Array<[string, string]>, weights: number[]) => {
    const minutes = distributeMinutes(ctx.duration, weights);
    return pairs.map(([title, description], i) => ({ stepNumber: i + 1, title, description, durationMin: minutes[i]! }));
  };
  const materials = ar ? c.materials.ar : c.materials.en;

  switch (id) {
    case 'individual':
      return {
        titleSuffix: ar ? 'عمل فردي' : 'Individual work',
        groupSize: ar ? 'فردي — كل طفل مع أشيائه' : 'Individual — each child with their own materials',
        objective: ar ? `أن يجرّب كل طفل «${t}» بنفسه بأشياء محسوسة` : `Each child tries “${t}” on their own with concrete materials`,
        materials: [...materials, ar ? 'سلة صغيرة من الأشياء لكل طفل' : 'A small tray of materials for each child'],
        steps: mk(ar ? [
          ['أعرض النموذج', c.show.ar],
          ['كل طفل يجرّب', c.alone.ar],
          ['أمرّ على كل طفل', `سأمرّ على الأطفال واحدًا واحدًا، وأسأل كل طفل سؤالًا قصيرًا عمّا يفعله، ويجيب ${say.ar}.`],
          ['يُري الطفل عمله', 'يرفع كل طفل عمله أو يُريه لي، وأمدح محاولته باسمه.'],
        ] : [
          ['I show the model', c.show.en],
          ['Each child tries', c.alone.en],
          ['I visit each child', `I will go round the children one by one and ask each a short question about what they are doing; they answer ${say.en}.`],
          ['The child shows their work', 'Each child holds up or shows me their work, and I praise the try by name.'],
        ], [3, 4, 3, 2]),
        teacherTips: [tip(0), tip(1)],
        differentiation: ar
          ? 'دعم: أجلس قرب من يحتاج وأعطيه أشياء أقل ومثالًا أسهل. تحدٍّ: أعطي من ينهي مبكرًا مثالًا ثانيًا أصعب قليلًا.'
          : 'Support: I sit near children who need it and give fewer objects and an easier example. Challenge: early finishers get a second, slightly harder example.',
        assessment: ar
          ? 'ملاحظتي لكل طفل وهو يعمل، وإجابته الشفوية عن سؤالي، أسجّلهما في قائمة الصف.'
          : 'What I see each child do and their spoken answer to my question, noted on the class list.',
      };
    case 'group':
      return {
        titleSuffix: ar ? 'عمل في مجموعات صغيرة' : 'Small-group work',
        groupSize: ar ? 'مجموعات من 3 أطفال، لكل طفل دور واحد' : 'Groups of 3, one job per child',
        objective: ar ? `أن يتعاون الأطفال في «${t}» ولكل منهم دور واضح` : `Children work together on “${t}”, each with a clear job`,
        materials: [...materials, ar ? 'بطاقة دور مصوّرة لكل طفل (يحمل، يقول، يشير)' : 'A picture role card for each child (holds, says, points)'],
        steps: mk(ar ? [
          ['أعرض وأوزّع الأدوار', `${c.show.ar}\nثم سأوزّع الأطفال في مجموعات ثلاثية، وأعطي كل طفل بطاقة دور مصوّرة: «أحمل البطاقات»، «أقول»، «أشير».`],
          ['تعمل المجموعة', `في كل مجموعة: ${c.pairRoles.ar}، والطفل الثالث يشير إلى الصورة الصحيحة. يتبادلون الأدوار عند صفّارتي.`],
          ['كل مجموعة تُرينا', 'تقف كل مجموعة وتُري الصف شيئًا واحدًا فعلته، ويصفّق الصف لها.'],
          ['سؤال لكل طفل', 'سأسأل طفلًا من كل مجموعة سؤالًا شفويًا قصيرًا، وأختار كل مرة طفلًا مختلفًا.'],
        ] : [
          ['I show and hand out jobs', `${c.show.en}\nThen I will put the children in groups of three and give each child a picture job card: “I hold the cards”, “I say”, “I point”.`],
          ['The group works', `In each group: ${c.pairRoles.en}, and the third child points to the right picture. They swap jobs at my whistle.`],
          ['Each group shows us', 'Each group stands and shows the class one thing they did, and the class claps.'],
          ['A question for each child', 'I will ask one child from each group a short spoken question, choosing a different child each time.'],
        ], [3, 5, 3, 2]),
        teacherTips: [tip(1), ar ? 'أشكّل المجموعات بنفسي، وأضع في كل مجموعة طفلًا يقرأ وطفلًا يحتاج إلى دعم.' : 'I form the groups myself, with a confident reader and a child who needs support in each.'],
        differentiation: ar
          ? 'دعم: الطفل الذي يحتاج دعمًا يأخذ دور «أشير» أولًا. تحدٍّ: الطفل المتمكّن يأخذ دور «أقول» ويساعد زميليه.'
          : 'Support: the child who needs help takes the “I point” job first. Challenge: a confident child takes “I say” and helps the other two.',
        assessment: ar
          ? 'أقيّم كل طفل وحده بسؤالي الشفوي في الخطوة الأخيرة، لا المجموعة.'
          : 'I assess each child alone through my spoken question in the last step, not the group.',
      };
    case 'discussion':
      return {
        titleSuffix: ar ? 'حلقة حوار' : 'Talking circle',
        groupSize: ar ? 'الصف كله في دائرة' : 'The whole class in a circle',
        objective: ar ? `أن يتحدث الأطفال عن «${t}» بجمل قصيرة ويصوّتوا بالإبهام` : `Children talk about “${t}” in short sentences and vote with thumbs`,
        materials: [...materials, ar ? 'صورة كبيرة من الدرس' : 'A large picture from the lesson'],
        steps: mk(ar ? [
          ['نجلس في دائرة', 'سأجلس مع الأطفال في دائرة، وأضع الصورة الكبيرة في الوسط، وأسأل: «ماذا ترون؟» ويقول كل طفل كلمة.'],
          ['صح أم خطأ؟', 'سأقول جملة قصيرة عن الدرس، صحيحة مرة وخاطئة مرة، ويرفع الأطفال الإبهام للأعلى إن كانت صحيحة وللأسفل إن كانت خاطئة.'],
          ['لماذا؟', 'سأسأل طفلين أو ثلاثة: «لماذا؟» ويجيب كل منهم بكلمة أو جملة قصيرة تبدأ بـ«لأنّ…»، وأساعد من يتوقف.'],
          ['نصوّت مرة ثانية', 'نعيد التصويت بالإبهام على الجملة نفسها، ثم سأقول الجملة الصحيحة ويردّدها الأطفال معي.'],
        ] : [
          ['We sit in a circle', 'I will sit with the children in a circle, put the large picture in the middle and ask “What do you see?”; each child says one word.'],
          ['True or false?', 'I will say a short sentence about the lesson, sometimes true and sometimes false; the children show thumbs up for true and thumbs down for false.'],
          ['Why?', 'I will ask two or three children “Why?”; each answers with a word or a short sentence starting “Because…”, and I help anyone who stops.'],
          ['We vote again', 'We vote again with thumbs on the same sentence, then I say the right sentence and the children repeat it with me.'],
        ], [3, 3, 4, 2]),
        teacherTips: [tip(2), ar ? 'أنتظر ثلاث ثوانٍ بعد كل سؤال قبل أن أختار طفلًا ليجيب.' : 'I wait three seconds after each question before choosing a child to answer.'],
        differentiation: ar
          ? 'دعم: أعطي الطفل المتردّد بداية الجملة («أرى…»، «لأنّ…»). تحدٍّ: أطلب من طفل أن يقول جملة صحيحة جديدة عن الصورة.'
          : 'Support: I give a hesitant child a sentence starter (“I see…”, “Because…”). Challenge: I ask a child to say a new true sentence about the picture.',
        assessment: ar
          ? 'الإبهام في التصويتين يُظهر لي من فهم، وأسجّل من أجاب عن «لماذا؟».'
          : 'The thumbs in the two votes show me who understood, and I note who answered “Why?”.',
      };
    case 'hands-on': {
      const task = handsOnTask(ctx);
      return {
        titleSuffix: ar ? 'نشاط عملي' : 'Hands-on activity',
        groupSize: ar ? 'ثنائيات، ولكل طفل عمله' : 'Pairs, each child with their own piece',
        objective: ar ? `أن يصنع الأطفال أو يحرّكوا بأيديهم ما يتعلّق بـ«${t}»` : `Children make or handle with their hands what “${t}” is about`,
        materials: [...materials, ar ? 'صلصال أو مكعبات أو ورق مقوّى ومقص آمن وصمغ حسب الدرس' : 'Clay, cubes, or card with safe scissors and glue, as the lesson needs'],
        steps: mk(ar ? [
          ['أُري المواد', 'سأعرض المواد على الطاولة وأسمّي كل واحدة، وأذكّر بقاعدة السلامة: «نستعمل المقص والصمغ بهدوء».'],
          ['نصنع بأيدينا', task.ar],
          ['نقارن بالنموذج', 'يضع كل طفل عمله بجانب النموذج الذي صنعته أنا، ويقول ما المتشابه.'],
          ['نرتّب ونعرض', 'يرتّب الأطفال المكان، ونضع الأعمال على طاولة العرض.'],
        ] : [
          ['I show the materials', 'I will lay out the materials and name each one, with the safety rule: “We use scissors and glue calmly.”'],
          ['We make it with our hands', task.en],
          ['We compare with the model', 'Each child puts their piece next to the model I made and says what is the same.'],
          ['We tidy and display', 'The children tidy up, and we put the work on the display table.'],
        ], [2, 6, 3, 2]),
        teacherTips: [tip(0), ar ? 'أجهّز المواد في سلال قبل الحصة، سلة لكل ثنائي.' : 'I prepare the materials in trays before the lesson, one per pair.'],
        differentiation: ar
          ? 'دعم: أعطي الطفل نموذجًا جاهزًا نصفه ليكمله. تحدٍّ: يصنع الطفل قطعة ثانية مختلفة.'
          : 'Support: I give the child a half-finished model to complete. Challenge: the child makes a second, different piece.',
        assessment: ar
          ? 'ما صنعه كل طفل وما قاله عنه في المقارنة، وأسجّل ملاحظتي في قائمة الصف.'
          : 'What each child made and what they said about it in the comparison, noted on the class list.',
      };
    }
    case 'game': {
      const round = gameRound(ctx);
      return {
        titleSuffix: ar ? 'لعبة تعليمية' : 'Learning game',
        groupSize: ar ? 'فريقان أو ثلاثة فرق' : 'Two or three teams',
        objective: ar ? `أن يتذكّر الأطفال «${t}» في لعبة بجولات وفريق فائز` : `Children recall “${t}” in a game with rounds and a winning team`,
        materials: [...materials, ar ? 'لوحة نقاط بالنجوم على السبورة' : 'A star score board on the board'],
        steps: mk(ar ? [
          ['القواعد بمثال', 'سأقسم الصف إلى فرق، وأؤدّي جولة تجريبية أمامهم لأُريهم كيف نلعب، وأعلن: «كل إجابة صحيحة نجمة للفريق».'],
          ['الجولة الأولى', round.ar],
          ['الجولة الثانية — أسرع', 'نعيد اللعبة بأمثلة جديدة وبسرعة أكبر، وأضيف نجمة للفريق الذي يجيب كله معًا.'],
          ['الفائز ونشيد', 'نعدّ النجوم معًا بصوت واحد، ونصفّق للفريق الفائز ولكل الفرق، ثم نردّد ما تعلّمناه بجملة.'],
        ] : [
          ['Rules by example', 'I will split the class into teams and play a practice round in front of them to show how we play: “Every right answer is a star for the team.”'],
          ['Round one', round.en],
          ['Round two — faster', 'We play again with new examples and faster, with an extra star for a team that answers all together.'],
          ['The winner and a song', 'We count the stars together aloud, clap for the winning team and for every team, then say what we learned in one sentence.'],
        ], [2, 5, 4, 2]),
        teacherTips: [tip(2), ar ? 'أحدّث النجوم على السبورة بعد كل سؤال أمام الجميع، وأنهي اللعبة والجميع فرِح.' : 'I update the stars on the board after every question, and end the game with everyone happy.'],
        differentiation: ar
          ? 'دعم: أوزّع الفرق متكافئة، وأعطي كل طفل دورًا في الإجابة. تحدٍّ: يقرأ طفل متمكّن سؤال الجولة الثانية بدلًا مني.'
          : 'Support: I make balanced teams and give every child a turn to answer. Challenge: a confident child reads a round-two question instead of me.',
        assessment: ar
          ? 'الأمثلة التي أخطأت فيها الفرق هي التي أعيدها مع الصف في الحصة القادمة.'
          : 'The examples the teams got wrong are the ones I go over with the class next lesson.',
      };
    }
    // The speaking formats (2026-12-04), as a young child does them: no drawn
    // sides or judges, no secret written cards, no cue card — the same line
    // the live prompt carries (`SPEAKING_AR` in the API's `firstGrade.ts`).
    case 'debate':
      return {
        titleSuffix: ar ? 'ركنا الرأي' : 'Two corners',
        groupSize: ar ? 'الصف كله في ركنين من الغرفة' : 'The whole class, in two corners of the room',
        objective: ar ? `أن يختار الطفل بين أمرين من «${t}» ويقول سببًا بجملة تبدأ بـ«لأنّ»` : `Each child chooses between two things from “${t}” and gives a reason starting “Because…”`,
        materials: [...materials, ar ? 'صورتان كبيرتان، واحدة في كل ركن من الصف' : 'Two large pictures, one in each corner of the room'],
        steps: mk(ar ? [
          ['خياران', `${c.show.ar}\nثم سأعلّق صورتين من الدرس في ركنين، وأسأل: «أيّ الصورتين تختار؟ ولماذا؟»`],
          ['اذهب إلى ركنك', 'يمشي كل طفل بهدوء إلى ركن الصورة التي يختارها. سأعدّ الأطفال في كل ركن بصوت عالٍ مع الصف.'],
          ['أختار… لأنّ…', `أعطي الكلمة لطفلين أو ثلاثة من كل ركن بالتناوب، ويقول كل منهم «أختار… لأنّ…»، ويستمع الركن الآخر دون مقاطعة.`],
          ['من غيّر ركنه؟', 'أسأل: «من سمع سببًا جعله يغيّر رأيه؟» ويمشي من يريد إلى الركن الآخر، ثم أشكر الركنين وأقول ما تعلّمناه بجملة يردّدها الأطفال.'],
        ] : [
          ['Two choices', `${c.show.en}\nThen I will hang two pictures from the lesson in two corners and ask: “Which picture do you choose, and why?”`],
          ['Go to your corner', 'Each child walks calmly to the corner of the picture they choose. I count the children in each corner aloud with the class.'],
          ['I choose… because…', `I give the turn to two or three children from each corner in turn; each says “I choose… because…”, and the other corner listens without interrupting.`],
          ['Who changed corners?', 'I ask: “Who heard a reason that changed their mind?” and anyone who wants walks to the other corner; then I thank both corners and say what we learned in one sentence the children repeat.'],
        ], [3, 2, 5, 2]),
        teacherTips: [tip(1), ar ? 'لا يوجد ركن خاطئ: أمدح السبب الذي يقوله الطفل، لا الركن الذي اختاره.' : 'There is no wrong corner: I praise the reason a child gives, not the corner they chose.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («أختار هذه لأنّ…») ليكملها بكلمة. تحدٍّ: يعيد طفل متمكّن سبب زميله من الركن الآخر قبل أن يقول سببه.'
          : 'Support: I start the sentence for a hesitant child (“I choose this because…”) and they finish it with a word. Challenge: a confident child repeats a reason from the other corner before giving their own.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من قال سببًا بـ«لأنّ»، ومن غيّر ركنه بعد أن سمع زميله.'
          : 'I note on the class list who gave a reason with “because”, and who changed corners after hearing a classmate.',
      };
    case 'role-play':
      return {
        titleSuffix: ar ? 'نمثّل ونتّفق' : 'Act it out and agree',
        groupSize: ar ? 'ثنائيات، طفل في كل دور' : 'Pairs, one child in each role',
        objective: ar ? `أن يمثّل الأطفال موقفًا قصيرًا بكلمات «${t}» ويتّفقوا على حل بالكلام` : `Children act out a short scene with the words of “${t}” and agree on a solution by talking`,
        materials: [...materials, ar ? 'قبعة أو بطاقة مصوّرة لكل دور (بائع ومشترٍ)' : 'A hat or picture card for each role (seller and buyer)'],
        steps: mk(ar ? [
          ['أمثّل أمامكم', 'سأمثّل المشهد مع طفل أمام الصف: أنا البائع في «سوق الصف» وعندي أشياء من الدرس، والطفل مشترٍ يطلبها باسمها.'],
          ['نمثّل في ثنائيات', `يأخذ كل ثنائي دوري البائع والمشتري، ويطلب المشتري كل شيء باسمه من الدرس، ولا يعطيه البائع إلا ما سمّاه صحيحًا. يتبادلان الدورين عند صفّارتي.`],
          ['نتّفق', 'سأعطي كل ثنائي عددًا من الأشياء لا يكفي ليأخذ كل طفل ما يريد، ويتّفقان بالكلام: «أنا آخذ… وأنت تأخذ…»، ثم يقولان اتفاقهما لي.'],
          ['ماذا اتفقتم؟', 'يقف ثنائيان أو ثلاثة ويقولون كيف اتفقوا، ونصفّق لكل اتفاق فيه الطرفان راضيان.'],
        ] : [
          ['I act it out for you', 'I will act the scene with one child in front of the class: I am the seller in the “class market” with things from the lesson, and the child is a buyer who asks for them by name.'],
          ['We act in pairs', `Each pair takes the seller and buyer roles, and the buyer asks for each thing by its name from the lesson; the seller hands over only what was named correctly. They swap roles at my whistle.`],
          ['We agree', 'I give each pair too few things for each child to have everything they want, and they agree by talking: “I take… and you take…”, then tell me their agreement.'],
          ['What did you agree?', 'Two or three pairs stand and say how they agreed, and we clap for every agreement both children are happy with.'],
        ], [3, 4, 3, 2]),
        teacherTips: [tip(0), ar ? 'أمدح الطفل الذي يسأل زميله «ماذا تريد أنت؟» قبل أن يقرّر.' : 'I praise a child who asks their partner “What do you want?” before deciding.'],
        differentiation: ar
          ? 'دعم: أعطي الطفل جملة جاهزة يكرّرها («أريد… من فضلك»). تحدٍّ: يضيف الطفل المتمكّن شيئًا ثالثًا يقترحه حتى يرضى الاثنان.'
          : 'Support: I give the child a ready sentence to repeat (“I would like… please”). Challenge: a confident child suggests a third thing so both are happy.',
        assessment: ar
          ? 'أمرّ على الثنائيات وأسجّل من استعمل كلمات الدرس في دوره، ومن وصل مع زميله إلى اتفاق بالكلام.'
          : 'I visit the pairs and note who used the lesson’s words in their role, and who reached an agreement with their partner by talking.',
      };
    case 'presentation':
      return {
        titleSuffix: ar ? 'أُري وأقول' : 'Show and tell',
        groupSize: ar ? 'مجموعات من 4، ثم بعض الأطفال أمام الصف' : 'Groups of 4, then a few children in front of the class',
        objective: ar ? `أن يقف الطفل أمام زملائه ويُريهم شيئًا من «${t}» ويقول عنه كلمة أو جملة قصيرة` : `Each child stands in front of classmates, shows something from “${t}” and says a word or a short sentence about it`,
        materials: [...materials, ar ? 'شيء أو صورة من الدرس لكل طفل' : 'An object or picture from the lesson for each child'],
        steps: mk(ar ? [
          ['أُريكم أولًا', 'سأقف أمام الصف وأرفع شيئًا من الدرس، وأقول جملة عنه وأنا أنظر إلى الأطفال وبصوت واضح: «هذا… وهو…».'],
          ['اختر شيئك', 'يختار كل طفل شيئًا أو صورة من الدرس، ويهمس بجملته لزميله مرة واحدة ليتدرّب.'],
          ['أُري وأقول في المجموعة', `يقف كل طفل في مجموعته بدوره، ويرفع شيئه ويقول عنه كلمة أو جملة، وتصفّق المجموعة له.`],
          ['أمام الصف', 'يقف ثلاثة أو أربعة أطفال أمام الصف كله ويُرون أشياءهم، وأسأل كل واحد سؤالًا قصيرًا، ونصفّق لكل متحدث.'],
        ] : [
          ['I show you first', 'I will stand in front of the class, hold up something from the lesson and say a sentence about it, looking at the children and speaking clearly: “This is… and it…”.'],
          ['Choose your thing', 'Each child chooses an object or picture from the lesson and whispers their sentence to a classmate once to practise.'],
          ['Show and tell in the group', `Each child stands in turn in their group, holds up their thing and says a word or a sentence about it, and the group claps.`],
          ['In front of the class', 'Three or four children stand in front of the whole class and show their things; I ask each a short question, and we clap for every speaker.'],
        ], [2, 2, 5, 3]),
        teacherTips: [tip(2), ar ? 'أذكّر المتحدث بأمرين فقط: «ارفع صوتك» و«انظر إلى أصدقائك».' : 'I remind the speaker of two things only: “speak up” and “look at your friends”.'],
        differentiation: ar
          ? 'دعم: يقول الطفل الخجول جملته في مجموعته فقط، ويمكنه أن يقف بجانب زميل. تحدٍّ: يقول الطفل المتمكّن جملتين ويجيب عن سؤال من زميل.'
          : 'Support: a shy child speaks in their group only, and may stand next to a friend. Challenge: a confident child says two sentences and answers a classmate’s question.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من وقف وتكلّم بصوت مسموع، ومن قال جملة صحيحة عن شيء من الدرس.'
          : 'I note on the class list who stood and spoke audibly, and who said a correct sentence about something from the lesson.',
      };
    // Peer teaching (2026-12-04) at this age: a picture card instead of a
    // written one, and the proof is the partner showing ME, not a check sheet.
    case 'peer-teaching':
      return {
        titleSuffix: ar ? 'المعلّم الصغير' : 'Little teacher',
        groupSize: ar ? 'ثنائيات، يتبادل الطفلان دور المعلّم' : 'Pairs; the two children take turns being the teacher',
        objective: ar ? `أن يُري الطفل زميله شيئًا من «${t}» حتى يفعله الزميل بنفسه` : `Each child shows a partner something from “${t}” until the partner can do it themselves`,
        materials: [...materials, ar ? 'بطاقتان مصوّرتان لكل ثنائي (نجمة وقمر)، على كل منهما شيء من الدرس' : 'Two picture cards per pair (a star and a moon), each showing something from the lesson'],
        steps: mk(ar ? [
          ['أعلّمكم أولًا', `${c.show.ar}\nثم سأُري الصف كيف يكون المعلّم الصغير: أشير وأسأل، ولا أفعل الشيء عن الطفل.`],
          ['معلّم النجمة', 'يأخذ طفل في كل ثنائي بطاقة النجمة، ويُري زميله ما عليها ويقول له كلمتها، ثم يقول «جرّب أنت». يفعلها الزميل بيده، والمعلّم الصغير يشير ويساعد بالكلام فقط.'],
          ['معلّم القمر', 'عند صفّارتي يتبادلان: يأخذ الطفل الآخر بطاقة القمر ويعلّم زميله بالطريقة نفسها.'],
          ['أرني ما تعلّمت', 'أمرّ على الثنائيات وأطلب من كل طفل أن يُريني ما علّمه إياه زميله، وحده. ثم يقف ثنائيان أمام الصف، ونصفّق للمعلّم الصغير الذي نجح زميله.'],
        ] : [
          ['I teach you first', `${c.show.en}\nThen I will show the class what a little teacher does: I point and ask, and I do not do it for the child.`],
          ['The star teacher', 'In each pair one child takes the star card, shows their partner what is on it and says its word, then says “You try.” The partner does it with their own hands; the little teacher only points and helps with words.'],
          ['The moon teacher', 'At my whistle they swap: the other child takes the moon card and teaches their partner the same way.'],
          ['Show me what you learned', 'I visit the pairs and ask each child to show me, alone, what their partner taught them. Then two pairs stand in front of the class, and we clap for the little teacher whose partner did it.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(0), ar ? 'أذكّر المعلّم الصغير بقاعدة واحدة: «أشِر ولا تفعلها عنه».' : 'I remind the little teacher of one rule: “point, don’t do it for them”.'],
        differentiation: ar
          ? 'دعم: أعطي الطفل المتردّد البطاقة الأسهل، وأقف بجانبه في دوره معلّمًا. تحدٍّ: يعلّم الطفل المتمكّن زميله شيئين بدل شيء واحد.'
          : 'Support: I give a hesitant child the easier card and stand next to them while they teach. Challenge: a confident child teaches their partner two things instead of one.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من فعل الشيء وحده بعد أن علّمه زميله، ومن علّم بالإشارة والكلام دون أن يفعله عن زميله.'
          : 'I note on the class list who could do it alone after their partner taught them, and who taught by pointing and talking without doing it for their partner.',
      };
    // Think-pair-share (2026-12-04) at this age: thinking is silent with a
    // signal, not written; the pair whispers; a drawn name says it aloud.
    case 'think-pair-share':
      return {
        titleSuffix: ar ? 'فكّر – همس – قل' : 'Think, whisper, say',
        groupSize: ar ? 'ثنائيات متجاورة، والمشاركة أمام الصف' : 'Pairs side by side, sharing with the class',
        objective: ar ? `أن يفكّر الطفل وحده في سؤال عن «${t}» ثم يهمس بإجابته لزميله ثم يقولها للصف` : `Each child thinks alone about a question on “${t}”, whispers the answer to a partner, then says it to the class`,
        materials: [...materials, ar ? 'أعواد بأسماء الأطفال، وصورة لكل سؤال' : 'Name sticks, and a picture for each question'],
        steps: mk(ar ? [
          ['أُريكم كيف', `${c.show.ar}\nثم سأُري الأطفال الإشارات: إصبع على الذقن «أفكّر»، وإبهام مرفوع «وجدت الإجابة».`],
          ['السؤال الأول', 'أعرض صورة وأسأل سؤالًا واحدًا عنها. يفكّر كل طفل بصمت وإصبعه على ذقنه حتى يرفع إبهامه، ثم يهمس بإجابته في أذن زميله، ويهمس زميله بإجابته. أسحب عودين، ويقول صاحب كل اسم إجابته للصف.'],
          ['السؤال الثاني', 'أعيد الخطوات نفسها بسؤال يبدأ بـ«لماذا؟»: يفكّر، يهمس، ثم يقول الطفل المسحوب اسمه «لأنّ…»، ونصفّق للإجابة.'],
          ['من غيّر إجابته؟', 'أسأل: «من سمع من زميله شيئًا جعله يغيّر إجابته؟» ويقول طفلان ما سمعاه، وأعيد الإجابة الصحيحة بجملة يردّدها الصف.'],
        ] : [
          ['I show you how', `${c.show.en}\nThen I will show the children the signals: a finger on the chin for “I’m thinking”, and a thumb up for “I’ve got it”.`],
          ['Question one', 'I show a picture and ask one question about it. Each child thinks silently, finger on chin, until they put a thumb up, then whispers the answer in their partner’s ear, and the partner whispers theirs. I draw two sticks, and each named child says their answer to the class.'],
          ['Question two', 'I repeat the same steps with a question starting “Why?”: think, whisper, then the named child says “Because…”, and we clap for the answer.'],
          ['Who changed their answer?', 'I ask: “Who heard something from their partner that changed their answer?” Two children say what they heard, and I repeat the right answer in a sentence the class repeats.'],
        ], [2, 4, 4, 2]),
        teacherTips: [tip(1), ar ? 'أنتظر حتى ترتفع أكثر الإبهامات قبل «همس»، ولا أقبل الإجابة بصوت عالٍ في وقت التفكير.' : 'I wait until most thumbs are up before “whisper”, and I do not accept answers called out during thinking time.'],
        differentiation: ar
          ? 'دعم: أُري الطفل المتردّد صورتين ليختار الإجابة منهما. تحدٍّ: يقول الطفل المتمكّن إجابة زميله ثم إجابته هو.'
          : 'Support: I show a hesitant child two pictures to choose the answer from. Challenge: a confident child says their partner’s answer and then their own.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من أجاب حين سُحب اسمه، ومن قال سببًا يبدأ بـ«لأنّ».'
          : 'I note on the class list who answered when their name was drawn, and who gave a reason starting “because”.',
      };
    // Press conference (2026-12-05) at this age: the guest is an object the
    // class asks about, one spoken question at a time; nothing is written.
    case 'press-conference':
      return {
        titleSuffix: ar ? 'ضيف الصف' : 'Guest of the class',
        groupSize: ar ? 'الصف كله في حلقة، ثم ثنائيات' : 'The whole class in a circle, then pairs',
        objective: ar ? `أن يسأل الطفل سؤالًا عن «${t}» ويستمع للجواب ثم يسأل سؤالًا ثانيًا عنه` : `Each child asks a question about “${t}”, listens to the answer, then asks a second question about it`,
        materials: [...materials, ar ? 'صورة أو شيء من الدرس يكون «الضيف»، ولعبة صغيرة تُمرَّر مثل الميكروفون' : 'A picture or object from the lesson to be the “guest”, and a small toy passed round as a microphone'],
        steps: mk(ar ? [
          ['أُقدّم لكم الضيف', `${c.show.ar}\nثم أُري الصف الضيف وأقول: «هذا ضيفنا. سنسأله ونستمع لجوابه». أُري كيف نسأل: «ماذا…؟» «أين…؟» «لماذا…؟».`],
          ['نسأل الضيف', 'أُمرّر «الميكروفون» وأجيب أنا باسم الضيف بجملة قصيرة. يسأل كل طفل سؤالًا واحدًا يبدأ بـ«ماذا» أو «أين» أو «لماذا»، ويستمع الجميع لجوابي.'],
          ['سؤال ثانٍ من الجواب', 'أقول: «الضيف قال…». ثم أسأل: «ما الذي تريدون أن تعرفوه بعد؟» فيسأل طفلان سؤالًا يبدأ من الجواب: «وهل…؟».'],
          ['أنا الضيف والصحفي', 'في ثنائيات، يرفع أحد الطفلين الصورة ويكون الضيف، ويسأله الآخر سؤالًا ثم سؤالًا ثانيًا من جوابه، ثم يتبادلان. أمرّ عليهم وأصفّق لمن سأل سؤالًا من الجواب.'],
        ] : [
          ['I introduce the guest', `${c.show.en}\nThen I show the class the guest and say: “This is our guest. We will ask it questions and listen to its answers.” I show how we ask: “What…?” “Where…?” “Why…?”.`],
          ['We ask the guest', 'I pass the “microphone” and answer for the guest in one short sentence. Each child asks one question starting “what”, “where” or “why”, and everyone listens to my answer.'],
          ['A second question from the answer', 'I say: “The guest said…”. Then I ask: “What else do you want to know?” and two children ask a question that starts from the answer: “And does…?”.'],
          ['I am the guest, you are the reporter', 'In pairs, one child holds up the picture and is the guest, and the other asks one question and then a second one from the answer, then they swap. I visit them and clap for a child who asked a question from the answer.'],
        ], [3, 4, 3, 4]),
        teacherTips: [tip(1), ar ? 'أكرّر جواب الضيف بصوت واضح قبل السؤال الثاني؛ فالطفل لا يبني سؤالًا على جواب لم يسمعه.' : 'I repeat the guest’s answer clearly before the second question; a child cannot build a question on an answer they did not hear.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («ماذا يأكل…؟»)، ويكملها هو. تحدٍّ: يسأل الطفل المتمكّن ثلاثة أسئلة، وكل سؤال يبدأ من الجواب السابق.'
          : 'Support: I start the sentence for a hesitant child (“What does… eat?”) and they finish it. Challenge: a confident child asks three questions, each starting from the previous answer.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من سأل سؤالًا يبدأ بـ«ماذا» أو «أين» أو «لماذا»، ومن سأل سؤالًا ثانيًا بدأ من الجواب.'
          : 'I note on the class list who asked a question starting “what”, “where” or “why”, and who asked a second question that started from the answer.',
      };
    // Gallery walk (2026-12-06) at this age: big pictures on the walls, a walk in
    // pairs, one spoken «I like…» and one «I wonder…» at each; nothing is written.
    case 'gallery-walk':
      return {
        titleSuffix: ar ? 'جولة الصور' : 'Picture walk',
        groupSize: ar ? 'ثنائيات تتجوّل بين الصور' : 'Pairs walking between pictures',
        objective: ar ? `أن يقول الطفل ما يعجبه في صورة عن «${t}» وما يتساءل عنه، ويستمع لزميله` : `Each child says what they like in a picture about “${t}” and what they wonder about it, and listens to their partner`,
        materials: [...materials, ar ? 'ثلاث صور كبيرة من الدرس معلّقة في زوايا الغرفة، وملصقات دائرية' : 'Three large pictures from the lesson on the walls in different corners, and round stickers'],
        steps: mk(ar ? [
          ['الصور على الجدران', `${c.show.ar}
ثم أعلّق الصور وأقول: «سنمشي معًا ونزور كل صورة». أُري كيف نقول: «يعجبني…» و«أتساءل…».`],
          ['نمشي في ثنائيات', 'عند إشارتي «ننتقل» يمشي كل ثنائي إلى صورة. يشير الطفل الأول إلى ما يعجبه ويقول «يعجبني…»، ويقول الثاني «أتساءل…» عن شيء في الصورة. يضع كل منهما ملصقًا دائريًا على الجزء الذي تحدّث عنه.'],
          ['ننتقل مرة ثانية', 'أقول «ننتقل» فيذهب كل ثنائي إلى صورة أخرى ويتبادل الطفلان الجملتين، ثم أمرّ عليهم وأردّد جملة جميلة سمعتها بصوت عالٍ.'],
          ['نعود إلى الحلقة', 'نعود إلى الحلقة، ويقول ثلاثة أطفال أو أربعة: «سألتُ… وقال لي زميلي…». أختار سؤالًا تساءل عنه الأطفال وأجيب عنه أمامهم.'],
        ] : [
          ['Pictures on the walls', `${c.show.en}
Then I hang the pictures and say: “We will walk together and visit each picture.” I show how we say: “I like…” and “I wonder…”.`],
          ['We walk in pairs', 'When I say “let us move”, each pair walks to a picture. The first child points to what they like and says “I like…”, and the second says “I wonder…” about something in the picture. Each puts a round sticker on the part they talked about.'],
          ['We move again', 'I say “let us move” and each pair goes to a different picture and the two children swap sentences; I visit them and say aloud a lovely sentence I heard.'],
          ['Back in the circle', 'We return to the circle, and three or four children say: “I wondered… and my partner told me…”. I choose a question the children wondered about and answer it in front of them.'],
        ], [3, 4, 3, 4]),
        teacherTips: [tip(1), ar ? 'أضع الصور على ارتفاع نظر الطفل، وأبعدها عن بعضها حتى لا يتزاحم الأطفال عند صورة واحدة.' : 'I hang the pictures at a child’s eye level and far apart, so the children do not crowd at one picture.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («يعجبني اللون…») وهو يكملها. تحدٍّ: يزور الطفل المتمكّن صورة ثالثة ويقول جملتين عن صورة زميله.'
          : 'Support: I start the sentence for a hesitant child (“I like the colour…”) and they finish it. Challenge: a confident child visits a third picture and says two sentences about a classmate’s picture.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من قال «يعجبني…» عن جزء محدّد من الصورة، ومن سأل سؤالًا عن شيء في الصورة.'
          : 'I note on the class list who said “I like…” about a specific part of the picture, and who asked a question about something in it.',
      };
    // Fishbowl (2026-12-06) at this age: a few children talk about a picture in
    // the middle with a talking object, the rest watch and listen; nothing is
    // written and nobody tallies.
    case 'fishbowl':
      return {
        titleSuffix: ar ? 'حلقة الاستماع' : 'Listening circle',
        groupSize: ar ? 'حلقة صغيرة في الوسط وحلقة كبيرة حولها' : 'A small circle in the middle and a big circle around it',
        objective: ar ? `أن يتحدّث الطفل عن «${t}» وهو يمسك أداة الكلام، وأن يستمع لزميله ثم يقول «سمعتُ زميلي يقول…»` : `Each child talks about “${t}” while holding the talking object, and listens to a classmate and then says “I heard my friend say…”`,
        materials: [...materials, ar ? 'صورة كبيرة من الدرس، ولعبة صغيرة «أداة الكلام»، وإشارة «أذن الاستماع» من الورق' : 'A large picture from the lesson, a small toy as the talking object, and a paper “listening ear” sign'],
        steps: mk(ar ? [
          ['حلقتان وأداة الكلام', `${c.show.ar}
ثم أجلس أربعة أطفال في حلقة صغيرة في الوسط والباقين حولهم، وأُري الصورة وأقول: «من يمسك اللعبة يتكلم، ومن لا يمسكها يستمع بأذنه».`],
          ['الحلقة الصغيرة تتحدّث', 'أُمرّر اللعبة في الحلقة الصغيرة، فيقول كل طفل جملة واحدة عما يراه في الصورة. يستمع الأطفال حولهم برفع «أذن الاستماع»، وأردّد كل جملة بصوت عالٍ.'],
          ['سمعتُ زميلي يقول', 'أختار طفلًا من الحلقة الكبيرة لكل طفل في الوسط، فيقول: «سمعتُ زميلي يقول…» ثم يكرّر جملته. يصفّق الجميع لمن سمع جملة زميله كما قيلت.'],
          ['نتبادل الأماكن', 'يجلس الأطفال الذين كانوا حولنا في الوسط، ويتبادلون الأدوار مع صورة أخرى ولعبة مرة ثانية.'],
        ] : [
          ['Two circles and the talking object', `${c.show.en}
Then I sit four children in a small circle in the middle and the rest around them, and show the picture and say: “Whoever holds the toy talks, and whoever does not hold it listens with their ears.”`],
          ['The small circle talks', 'I pass the toy round the small circle and each child says one sentence about what they see in the picture. The children around hold up the “listening ear” sign, and I repeat each sentence aloud.'],
          ['I heard my friend say', 'I choose a child from the big circle for each child in the middle, and they say: “I heard my friend say…” and repeat the sentence. Everyone claps for a child who heard a friend’s sentence as it was said.'],
          ['We swap places', 'The children who were around us sit in the middle, and swap roles with another picture and the toy once more.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(1), ar ? 'أُبقي الجملة الواحدة قصيرة؛ فالطفل الصغير لا يكرّر ما سمعه إن طالت الجملة.' : 'I keep each sentence short; a young child cannot repeat what they heard if the sentence is long.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («أرى في الصورة…») وهو يكملها. تحدٍّ: يكرّر الطفل المتمكّن جملتين لزميلين مختلفين بالترتيب.'
          : 'Support: I start the sentence for a hesitant child (“I see in the picture…”) and they finish it. Challenge: a confident child repeats two sentences from two different friends in order.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من تكلّم جملة واضحة حين أمسك اللعبة، ومن كرّر جملة زميله كما قيلت.'
          : 'I note on the class list who spoke a clear sentence when holding the toy, and who repeated a friend’s sentence as it was said.',
      };
    // Numbered heads together (2026-12-06) at this age: three children round one
    // picture each hold a number; the group whispers one sentence, then the
    // teacher draws a number and that child says the group's sentence aloud.
    // Nothing is written and nobody is scored.
    case 'numbered-heads':
      return {
        titleSuffix: ar ? 'من يحمل الرقم؟' : 'Who has the number?',
        groupSize: ar ? 'مجموعات من ثلاثة أطفال، لكل طفل رقم من 1 إلى 3' : 'Groups of three children, each with a number from 1 to 3',
        objective: ar ? `أن يقول الطفل جملة عن «${t}» مع مجموعته، وأن يقولها وحده حين يُنادى رقمه` : `Each child says a sentence about “${t}” with their group, and says it alone when their number is called`,
        materials: [...materials, ar ? 'صورة من الدرس لكل مجموعة، وبطاقات أرقام من 1 إلى 3 في كيس، وبطاقة رقم لكل طفل' : 'A picture from the lesson for each group, number cards 1 to 3 in a bag, and a number card for each child'],
        steps: mk(ar ? [
          ['الأرقام', `${c.show.ar}
ثم أجلس الأطفال في مجموعات من ثلاثة حول صورة، وأعطي كل طفل بطاقة رقمه، وأقول: «سأسحب رقمًا من الكيس، ومن يحمل هذا الرقم يقول جملتنا للصف».`],
          ['نهمس معًا', 'تهمس كل مجموعة بجملة واحدة عما ترى في الصورة، ويقولها الأطفال الثلاثة معًا بصوت منخفض مرتين حتى يحفظها كل واحد منهم. أمرّ بين المجموعات وأردّد الجملة معهم.'],
          ['من يحمل الرقم؟', 'أسحب رقمًا من الكيس وأقول: «الرقم …». يقف صاحب هذا الرقم في كل مجموعة، ويقول جملة مجموعته بصوت عالٍ. يصفّق الجميع، وتبتسم مجموعته ولا أقول لأي طفل إنه أخطأ.'],
          ['نختار صورة أخرى', 'أعطي كل مجموعة صورة جديدة، ونكرّر مع رقم جديد غير الرقم الأول.'],
        ] : [
          ['The numbers', `${c.show.en}
Then I sit the children in groups of three round a picture, give each child their number card, and say: “I will draw a number from the bag, and whoever has that number says our sentence to the class.”`],
          ['We whisper together', 'Each group whispers one sentence about what they see in the picture, and the three children say it together quietly twice so that each of them remembers it. I walk between the groups and say the sentence with them.'],
          ['Who has the number?', 'I draw a number from the bag and say: “Number …”. The child with that number stands in every group and says their group’s sentence aloud. Everyone claps, their group smiles, and I never tell a child they got it wrong.'],
          ['Another picture', 'I give each group a new picture, and we repeat with a new number different from the first.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(1), ar ? 'أسحب الرقم دون أن أنظر؛ فلا يعرف الأطفال من سيُنادى، فيحرص كل طفل على أن يحفظ الجملة.' : 'I draw the number without looking, so the children cannot tell who will be called, and each makes sure to remember the sentence.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («أرى في الصورة…») وهو يكملها. تحدٍّ: يقول الطفل المتمكّن جملة مجموعته ثم جملة أخرى من عنده.'
          : 'Support: I start the sentence for a hesitant child (“I see in the picture…”) and they finish it. Challenge: a confident child says the group’s sentence and then another of their own.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من قال جملة مجموعته كاملة حين نُودي رقمه، ومن احتاج أن أبدأ له الجملة.'
          : 'I note on the class list who said their group’s whole sentence when their number was called, and who needed me to start it for them.',
      };
    // Reciprocal teaching (2026-12-08) at this age: three children round a
    // picture each hold a role card (eye, question mark, arrow) and say one
    // thing each, in turn; the roles move one place. Nothing is written.
    case 'reciprocal':
      return {
        titleSuffix: ar ? 'أرى وأسأل وأتوقّع' : 'I see, I ask, I guess',
        groupSize: ar ? 'مجموعات من ثلاثة أطفال، لكل طفل بطاقة' : 'Groups of three children, each with a card',
        objective: ar ? `أن يقول الطفل عن صورة في «${t}» ما يراه، وسؤالًا واحدًا، وما يظنّ أنه سيحدث بعد ذلك` : `Each child says what they see in a picture about “${t}”, one question, and what they think will happen next`,
        materials: [...materials, ar ? 'صورة من الدرس لكل مجموعة، وثلاث بطاقات: «عين» و«علامة سؤال» و«سهم»' : 'A picture from the lesson for each group, and three cards: an “eye”, a “question mark” and an “arrow”'],
        steps: mk(ar ? [
          ['ثلاث بطاقات', `${c.show.ar}
ثم أجلس الأطفال في مجموعات من ثلاثة حول صورة، وأعطي كل طفل بطاقة، وأقول: «العين تقول ما ترى، وعلامة السؤال تسأل سؤالًا، والسهم يقول ما سيحدث بعد ذلك».`],
          ['كلٌّ بدوره', 'يقول الطفل صاحب «العين» جملة عمّا يراه في الصورة، ثم يسأل صاحب «علامة السؤال» سؤالًا واحدًا عنها، ثم يقول صاحب «السهم» ما يظنّ أنه سيحدث بعد ذلك. أمرّ بين المجموعات وأردّد الجمل معهم.'],
          ['نتبادل البطاقات', 'يمرّر كل طفل بطاقته إلى الطفل الذي بجانبه، ونكرّر مع الصورة نفسها، فيقول كل واحد شيئًا جديدًا بدوره الجديد.'],
          ['صورة جديدة', 'أعطي كل مجموعة صورة أخرى، ونكرّر مرة أخيرة. أقول لهم في النهاية ما حدث فعلًا في الصورة، ويصفّق الجميع لمن ظنّ ظنًّا قريبًا ولمن سأل سؤالًا جميلًا.'],
        ] : [
          ['Three cards', `${c.show.en}
Then I sit the children in groups of three round a picture, give each child a card, and say: “The eye says what it sees, the question mark asks a question, and the arrow says what will happen next.”`],
          ['Each in turn', 'The child with the “eye” says a sentence about what they see in the picture, then the child with the “question mark” asks one question about it, then the child with the “arrow” says what they think will happen next. I walk between the groups and say the sentences with them.'],
          ['We swap cards', 'Each child passes their card to the child beside them, and we repeat with the same picture, so each says something new in their new role.'],
          ['A new picture', 'I give each group another picture and we repeat one last time. At the end I tell them what really happened in the picture, and everyone claps for a close guess and for a lovely question.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(1), ar ? 'أُبقي كل جملة قصيرة، وأقبل أي ظنّ؛ فالطفل الصغير يتعلّم أن يظنّ قبل أن يعرف.' : 'I keep each sentence short and accept any guess; a young child is learning to guess before they know.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («أرى في الصورة…» أو «أظنّ أن…») وهو يكملها. تحدٍّ: يقول الطفل المتمكّن ظنّه ثم يقول لماذا ظنّ ذلك.'
          : 'Support: I start the sentence for a hesitant child (“I see in the picture…” or “I think that…”) and they finish it. Challenge: a confident child says their guess and then why they guessed it.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من قال جملة واضحة عمّا يرى، ومن سأل سؤالًا عن الصورة، ومن ظنّ ظنًّا يرتبط بالصورة.'
          : 'I note on the class list who said a clear sentence about what they see, who asked a question about the picture, and who made a guess that fits the picture.',
      };
    // Jigsaw (2026-12-09) at this age: two pictures, half the group sees one and
    // half the other, then each tells a partner who saw the other picture one
    // sentence about what they saw. Nothing is written.
    case 'jigsaw':
      return {
        titleSuffix: ar ? 'أخبرك بما رأيت' : 'Tell you what I saw',
        groupSize: ar ? 'مجموعات من أربعة أطفال، زوجان في كل مجموعة' : 'Groups of four children, two pairs in each group',
        objective: ar ? `أن يقول الطفل جملة عمّا رأى في صورة من «${t}»، وأن يسمع ما رآه زميله في الصورة الأخرى` : `Each child says a sentence about what they saw in a picture about “${t}”, and hears what a friend saw in the other picture`,
        materials: [...materials, ar ? 'صورتان مختلفتان من الدرس لكل مجموعة' : 'Two different pictures from the lesson for each group'],
        steps: mk(ar ? [
          ['صورتان لا تتشابهان', `${c.show.ar}
ثم أجلس الأطفال في مجموعات من أربعة، وأعطي زوجًا في كل مجموعة صورة، والزوج الآخر صورة مختلفة، وأقول: «انظروا جيدًا، فصديقكم لن يرى صورتكم».`],
          ['ننظر ونتكلم معًا', 'يتكلم الطفلان اللذان معهما الصورة نفسها عمّا يريانه، وكلٌّ منهما يقول جملة قصيرة، وأمرّ بينهما وأردّد الجمل معهم.'],
          ['أخبرك بما رأيت', 'يجلس كل طفل بجانب طفل من الزوج الآخر، ويقول له: «رأيتُ…»، ثم يقول الثاني: «وأنا رأيتُ…». يخبر كلٌّ منهما صاحبه بما لم يره.'],
          ['نقارن', 'أُظهر الصورتين أمام الجميع، ويشير الأطفال إلى ما أخبروا به أصدقاءهم. أقول لهم في النهاية ما يجمع الصورتين، ويصفّق الجميع لمن أخبر صاحبه جيدًا.'],
        ] : [
          ['Two different pictures', `${c.show.en}
Then I sit the children in groups of four, give one pair in each group a picture and the other pair a different one, and say: “Look carefully, because your friend will not see your picture.”`],
          ['We look and talk together', 'The two children with the same picture talk about what they see, each saying a short sentence, and I walk between them and say the sentences with them.'],
          ['I tell you what I saw', 'Each child sits beside a child from the other pair and says: “I saw…”, then the other says: “And I saw…”. Each one tells their friend what that friend did not see.'],
          ['We compare', 'I show both pictures to everyone, and the children point to what they told their friends. At the end I say what the two pictures have in common, and everyone claps for a child who told their friend well.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(1), ar ? 'أُبقي كل جملة قصيرة، وأساعد الطفل الذي لا يتذكّر بأن أشير إلى ما يريد قوله.' : 'I keep each sentence short, and help a child who cannot remember by pointing to what they want to say.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («رأيتُ…») وهو يكملها. تحدٍّ: يخبر الطفل المتمكّن صاحبه بجملتين.'
          : 'Support: I start the sentence for a hesitant child (“I saw…”) and they finish it. Challenge: a confident child tells their friend two sentences.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من أخبر صاحبه بجملة واضحة عمّا رأى، ومن أعاد ما سمعه من صاحبه.'
          : 'I note on the class list who told a friend a clear sentence about what they saw, and who repeated what they heard from a friend.',
      };
    // Inside-outside circles (2026-12-09) at this age: two circles of children
    // face each other, each says one sentence about a picture to the child in
    // front, then the inner circle moves one place. Nothing is written.
    case 'inside-outside':
      return {
        titleSuffix: ar ? 'أقول لك وتقول لي' : 'I tell you, you tell me',
        groupSize: ar ? 'دائرتان متقابلتان، وكل طفل مع صديق يتغيّر' : 'Two circles facing each other, each child with a friend who changes',
        objective: ar ? `أن يقول الطفل جملة قصيرة عن صورة من «${t}» لأكثر من صديق، وأن يسمع جملة كل صديق` : `Each child says a short sentence about a picture about “${t}” to more than one friend, and hears each friend’s sentence`,
        materials: [...materials, ar ? 'بطاقة صورة من الدرس لكل طفل' : 'A picture card from the lesson for each child'],
        steps: mk(ar ? [
          ['دائرتان', `${c.show.ar}
ثم أقف الأطفال في دائرتين متقابلتين، دائرة صغيرة في الداخل ووجوههم إلى الخارج ودائرة كبيرة في الخارج ووجوههم إلى الداخل، وأعطي كل طفل بطاقة صورة، وأقول: «أنظر إلى صورتي وأقول جملة لصديقي».`],
          ['أقول لك وتقول لي', 'يقول كل طفل جملة قصيرة عن صورته للطفل الذي أمامه، ثم يقول الصديق جملة عن صورته. أمرّ بين الأطفال وأردّد الجمل معهم.'],
          ['صديق جديد', 'أقول: «الدائرة الصغيرة تتحرك خطوة»، فيقف كل طفل أمام صديق جديد، ويقول جملته مرة أخرى، ويحاول أن يقول شيئًا جديدًا إن استطاع. نكرّر ثلاث مرات.'],
          ['ماذا سمعنا؟', 'يعود الأطفال إلى أماكنهم، وأسأل: «ماذا قال لك صديقك عن صورته؟». يرفع الأطفال أيديهم ويقول كل واحد جملة سمعها، ويصفّق الجميع.'],
        ] : [
          ['Two circles', `${c.show.en}
Then I stand the children in two circles facing each other, a small circle inside facing out and a bigger circle outside facing in, give each child a picture card, and say: “I look at my picture and say a sentence to my friend.”`],
          ['I tell you, you tell me', 'Each child says a short sentence about their picture to the child in front of them, then the friend says a sentence about theirs. I walk between the children and say the sentences with them.'],
          ['A new friend', 'I say: “The small circle takes one step”, and each child stands in front of a new friend and says their sentence again, trying to say something new if they can. We repeat three times.'],
          ['What did we hear?', 'The children go back to their places and I ask: “What did your friend say about their picture?” The children put up their hands and each says a sentence they heard, and everyone claps.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(1), ar ? 'أُبقي كل جملة قصيرة، وأقبل أي جملة صادقة عن الصورة؛ فالطفل الصغير يتعلّم أن يقول ما يرى ثم يسمع غيره.' : 'I keep each sentence short and accept any true sentence about the picture; a young child is learning to say what they see and then hear someone else.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («أرى في الصورة…») وهو يكملها. تحدٍّ: يقول الطفل المتمكّن جملتين مع كل صديق.'
          : 'Support: I start the sentence for a hesitant child (“I see in the picture…”) and they finish it. Challenge: a confident child says two sentences to each friend.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من قال جملة واضحة عن صورته، ومن أعاد جملة سمعها من صديق.'
          : 'I note on the class list who said a clear sentence about their picture, and who repeated a sentence they heard from a friend.',
      };
    // Solution chain (2026-12-10) at this age: the children sit in a circle and
    // pass a soft toy; whoever holds it adds one short sentence about a picture,
    // and the next child adds another. Nothing is written.
    case 'solution-chain':
      return {
        titleSuffix: ar ? 'نكمل معًا' : 'We add one more',
        groupSize: ar ? 'مجموعات من أربعة أطفال حول لعبة صغيرة' : 'Groups of four children round a small toy',
        objective: ar ? `أن يضيف كل طفل جملة قصيرة عن صورة من «${t}» بعد جملة صديقه` : `Each child adds one short sentence about a picture about “${t}” after their friend’s sentence`,
        materials: [...materials, ar ? 'صورة من الدرس لكل مجموعة، ولعبة صغيرة ناعمة' : 'A picture from the lesson for each group, and a small soft toy'],
        steps: mk(ar ? [
          ['اللعبة تمشي', `${c.show.ar}
ثم أجلس الأطفال في مجموعات من أربعة حول صورة، وأعطي كل مجموعة لعبة صغيرة، وأقول: «من يمسك اللعبة يقول جملة واحدة عن الصورة، ثم يعطيها لصديقه».`],
          ['جملة بعد جملة', 'يقول الطفل الأول جملة قصيرة عن الصورة ويمرّر اللعبة، فيضيف الثاني جملة جديدة، ثم الثالث، ثم الرابع. أمرّ بين المجموعات وأردّد الجمل معهم.'],
          ['من جديد من طفل آخر', 'يبدأ هذه المرة الطفل الجالس بجانب الأول، ونكرّر الدور مع صورة أخرى. وإن أراد طفل أن يسأل صديقه «ماذا رأيت؟» فله ذلك.'],
          ['نحكي القصة كاملة', 'تقول كل مجموعة للصف الجمل التي قالتها بالترتيب، ويصفّق الجميع. أقول لهم في النهاية ما حدث في الصورة.'],
        ] : [
          ['The toy goes round', `${c.show.en}
Then I sit the children in groups of four round a picture, give each group a small toy, and say: “Whoever holds the toy says one sentence about the picture, then gives it to a friend.”`],
          ['One sentence after another', 'The first child says a short sentence about the picture and passes the toy, then the second adds a new sentence, then the third, then the fourth. I walk between the groups and say the sentences with them.'],
          ['Again, from another child', 'This time the child sitting beside the first begins, and we repeat with another picture. If a child wants to ask a friend “What did you see?”, they may.'],
          ['We tell the whole story', 'Each group tells the class the sentences it said, in order, and everyone claps. At the end I tell them what happened in the picture.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(1), ar ? 'أُبقي كل جملة قصيرة وأقبل أي جملة صادقة عن الصورة؛ فالطفل الصغير يتعلّم أن ينتظر دوره ويسمع صديقه.' : 'I keep each sentence short and accept any true sentence about the picture; a young child is learning to wait their turn and listen to a friend.'],
        differentiation: ar
          ? 'دعم: أبدأ الجملة للطفل المتردّد («أرى في الصورة…») وهو يكملها. تحدٍّ: يقول الطفل المتمكّن جملتين قبل أن يمرّر اللعبة.'
          : 'Support: I start the sentence for a hesitant child (“I see in the picture…”) and they finish it. Challenge: a confident child says two sentences before passing the toy.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من قال جملة جديدة بعد جملة صديقه، ومن انتظر دوره حتى جاءته اللعبة.'
          : 'I note on the class list who said a new sentence after a friend’s, and who waited for the toy to come to them.',
      };
    // Say it back (2026-12-18) at this age: two friends; one says a short sentence
    // about a picture, the other says it back («سمعتك تقول…») and the first nods
    // or says it again. Nothing is written.
    case 'say-it-back':
      return {
        titleSuffix: ar ? 'أقولها بعدك' : 'I say it after you',
        groupSize: ar ? 'أزواج من الأصدقاء' : 'Pairs of friends',
        objective: ar ? `أن يسمع الطفل جملة صديقه عن «${t}» ويقولها بعده قبل أن يقول جملته` : `Each child hears a friend’s sentence about “${t}” and says it after them before saying their own`,
        materials: [...materials, ar ? 'صورة من الدرس لكل زوج' : 'A picture from the lesson for each pair'],
        steps: mk(ar ? [
          ['أقولها بعدك', `${c.show.ar}
ثم أجلس الأطفال أزواجًا حول صورة وأقول: «يقول صديقك جملة عن الصورة، وأنت تقولها بعده: سمعتك تقول…. ثم تقول جملتك».`],
          ['الدور الأول', 'يقول الطفل الأول جملة قصيرة عن الصورة، فيقولها صديقه بعده. إن كانت كما قالها هزّ رأسه وقال «نعم»، وإن لم تكن قالها من جديد ببطء. بعد «نعم» يقول الصديق جملته هو.'],
          ['نتبادل', 'يتبادل الصديقان الدورين مع صورة أخرى. أمرّ بين الأزواج وأقول الجمل معهم بصوت منخفض.'],
          ['نحكي ما سمعنا', 'يقول كل طفل للصف جملة صديقه بصوت عالٍ، ويصفّق الجميع له. أقول لهم في النهاية ما في الصورة.'],
        ] : [
          ['I say it after you', `${c.show.en}
Then I sit the children in pairs round a picture and say: “Your friend says a sentence about the picture, and you say it after them: I heard you say…. Then you say your own sentence.”`],
          ['The first turn', 'The first child says a short sentence about the picture and their friend says it after them. If it is how they said it they nod and say “Yes”, and if not they say it again slowly. After “Yes” the friend says their own sentence.'],
          ['We swap', 'The two friends swap turns with another picture. I walk among the pairs and say the sentences quietly with them.'],
          ['We tell what we heard', 'Each child tells the class their friend’s sentence in a loud voice, and everyone claps for them. At the end I tell them what is in the picture.'],
        ], [3, 4, 4, 3]),
        teacherTips: [tip(1), ar ? 'أقبل أي إعادة قريبة من الجملة؛ فالطفل الصغير يتعلّم أن يستمع إلى صديقه قبل أن يتكلم.' : 'I accept any restatement close to the sentence; a young child is learning to listen to a friend before speaking.'],
        differentiation: ar
          ? 'دعم: أبدأ الإعادة للطفل المتردّد («سمعتك تقول…») وهو يكملها. تحدٍّ: يعيد الطفل المتمكّن جملتين متتاليتين من كلام صديقه.'
          : 'Support: I begin the restatement for a hesitant child (“I heard you say…”) and they finish it. Challenge: a confident child says back two sentences in a row from their friend.',
        assessment: ar
          ? 'أسجّل في قائمة الصف من أعاد جملة صديقه قبل أن يقول جملته، ومن انتظر حتى قال صديقه «نعم».'
          : 'I note on the class list who said their friend’s sentence back before their own, and who waited until their friend said “Yes”.',
      };
    case 'warmup':
    default:
      if (ctx.revision) {
        return {
          titleSuffix: ar ? 'تهيئة' : 'Warm-up',
          groupSize: ar ? 'الصف كله' : 'The whole class',
          objective: ar ? `أن يتهيّأ الأطفال لمراجعة «${t}» بنشيد وصور مما تعلّموه` : `Children get ready to review “${t}” with a song and pictures of what they learned`,
          materials: ar ? ['أنشودة قصيرة', 'صور من الدروس التي نراجعها'] : ['A short song', 'Pictures from the lessons we are reviewing'],
          steps: mk(ar ? [
            ['نشيد وحركة', 'سننشد معًا أنشودة قصيرة مع حركات، ليقف الأطفال ويتحركوا.'],
            ['ماذا نتذكّر؟', 'سأرفع صورًا مما تعلّمناه في هذه الدروس واحدة بعد واحدة، وأسأل: «ماذا تذكرون؟» ويجيب طفلان أو ثلاثة بكلمة.'],
            ['إلى المراجعة', 'سأقول للأطفال إننا سنلعب اليوم ونتذكّر معًا ما تعلّمناه، وأرتّب الصور على السبورة لنعود إليها.'],
          ] : [
            ['A song and actions', 'We will sing a short song with actions, so the children stand and move.'],
            ['What do we remember?', 'I will hold up pictures of what we learned in these lessons one by one and ask “What do you remember?”; two or three children answer with a word.'],
            ['Into the review', 'I will tell the children that today we play and remember together what we learned, and put the pictures up on the board to come back to.'],
          ], [2, 2, 2]),
          teacherTips: [tip(1)],
          differentiation: ar
            ? 'أعطي الطفل المتردّد فرصة الإجابة بالإشارة إلى الصورة.'
            : 'I let a hesitant child answer by pointing at the picture.',
          assessment: ar
            ? 'الصور التي لم يتذكّرها الأطفال هي التي أبدأ بها المراجعة.'
            : 'The pictures the children did not remember are where I start the review.',
        };
      }
      return {
        titleSuffix: ar ? 'تهيئة' : 'Warm-up',
        groupSize: ar ? 'الصف كله' : 'The whole class',
        objective: ar ? `أن يتهيّأ الأطفال لـ«${t}» بنشيد وسؤال من الدرس السابق` : `Children get ready for “${t}” with a song and a question from the last lesson`,
        materials: ar ? ['أنشودة قصيرة', 'صورة من الدرس السابق'] : ['A short song', 'A picture from the last lesson'],
        steps: mk(ar ? [
          ['نشيد وحركة', 'سننشد معًا أنشودة قصيرة مع حركات، ليقف الأطفال ويتحركوا.'],
          ['ماذا تعلّمنا أمس؟', 'سأرفع صورة من الدرس السابق، وأسأل: «ماذا تذكرون؟» ويجيب طفلان أو ثلاثة بكلمة.'],
          ['إلى درس اليوم', `${c.intro.ar}`],
        ] : [
          ['A song and actions', 'We will sing a short song with actions, so the children stand and move.'],
          ['What did we learn last time?', 'I will hold up a picture from the last lesson and ask “What do you remember?”; two or three children answer with a word.'],
          ['Into today’s lesson', `${c.intro.en}`],
        ], [2, 2, 2]),
        teacherTips: [tip(1)],
        differentiation: ar
          ? 'أعطي الطفل المتردّد فرصة الإجابة بالإشارة إلى الصورة.'
          : 'I let a hesitant child answer by pointing at the picture.',
        assessment: ar
          ? 'من تذكّر الدرس السابق ومن لم يتذكّره، لأبدأ به اليوم.'
          : 'Who remembered the last lesson and who did not, so I start with them today.',
      };
  }
}

/** Spoken quick-check prompts for a Grade 1 lesson with no question bank. */
export function firstGradeCheckPrompts(kind: LessonKind, topic: string, titleAr: string, lang: Lang, grade: EarlyGrade = 1): Array<{ prompt: string; expected: string }> {
  const ar = lang === 'ar';
  const out = (rows: Array<[string, string, string, string]>) => rows.map(([pa, ea, pe, ee]) => (ar ? { prompt: pa, expected: ea } : { prompt: pe, expected: ee }));
  if (kind === 'arabic') {
    const lesson = arabicLessonType(titleAr || topic);
    const detail = titleDetail(titleAr || topic);
    if (grade >= 2 && lesson.type === 'read') {
      const text = detail ? `نص «${detail}»` : 'النص';
      return out([
        [`من الشخصيات في ${text}؟ قولوا بصوت واحد.`, 'يسمّي الأطفال شخصيات النص.', `Who is in ${detail ? `“${detail}”` : 'the text'}? Say it together.`, 'The children name the characters.'],
        ['صح أم خطأ؟ ارفعوا الإبهام للصح وأنزلوه للخطأ. (أقول جملة عن النص)', 'الإبهام للأعلى للجملة الصحيحة عن النص وللأسفل للخاطئة.', 'True or false? Thumbs up for true, down for false. (I say a sentence about the text)', 'Thumbs up for a true sentence about the text, down for a false one.'],
        ['أكملوا الجملة من النص: (أقرأ بدايتها وأتوقف)', 'يكمل الأطفال الجملة كما في النص.', 'Finish the sentence from the text: (I read its start and stop)', 'The children finish the sentence as in the text.'],
      ]);
    }
    if (lesson.type === 'write' && isPunctuation(detail)) {
      return out([
        [`أين نضع علامة الترقيم في هذه الجملة؟ أشيروا. (أكتب جملة بلا علامة)`, `يشير الأطفال إلى موضع العلامة الصحيح من «${detail}».`, `Where does the punctuation mark go in this sentence? Point. (I write a sentence with no mark)`, `The children point to where the right mark from “${detail}” goes.`],
        ['ارفعوا بطاقة العلامة الصحيحة. (أقرأ جملة)', 'يرفع الأطفال بطاقة العلامة التي تحتاجها الجملة.', 'Hold up the right mark. (I read a sentence)', 'The children hold up the mark the sentence needs.'],
        ['قولوا جملة نحتاج فيها إلى إحدى العلامتين.', 'جملة صحيحة تحتاج إحدى علامتي الدرس.', 'Say a sentence that needs one of the marks.', 'A right sentence that needs one of the lesson’s marks.'],
      ]);
    }
    if (grade >= 2 && lesson.type === 'write' && detail) {
      return out([
        [`ارفعوا الإبهام إذا كانت الكلمة فيها «${detail}». (أقول كلمة)`, `الإبهام للأعلى للكلمات التي فيها «${detail}» فقط.`, `Thumbs up if the word has “${detail}”. (I say a word)`, `Thumbs up only for words with “${detail}”.`],
        ['أين تقع القاعدة في الكلمة؟ أشيروا إليها. (أكتب كلمة على السبورة)', 'يشير الأطفال إلى موضع القاعدة في الكلمة.', 'Where is the rule in the word? Point to it. (I write a word on the board)', 'The children point to where the rule is in the word.'],
        ['قولوا كلمة أخرى فيها القاعدة نفسها.', 'كلمة صحيحة فيها قاعدة الدرس.', 'Say another word with the same rule.', 'A right word with the lesson’s rule.'],
      ]);
    }
    if (lesson.type === 'letter') {
      const l = lesson.letter;
      return out([
        [`قولوا كلمة تبدأ بصوت حرف ${l}.`, `أي كلمة مألوفة تبدأ بصوت ${l}.`, `Say a word that starts with the sound of ${l}.`, `Any familiar word starting with ${l}.`],
        [`صفّقوا عندما تسمعون صوت حرف ${l} في الكلمة.`, `يصفّق الأطفال للكلمات التي فيها ${l} فقط.`, `Clap when you hear the sound of ${l} in the word.`, `The children clap only for words with ${l}.`],
        [`أين حرف ${l} في الكلمة: في أولها أم في وسطها أم في آخرها؟ أشيروا.`, 'يشير الأطفال إلى موضع الحرف في كلمة أكتبها على السبورة.', `Where is ${l} in the word: at the start, the middle or the end? Point.`, 'The children point to where the letter is in a word I write on the board.'],
      ]);
    }
    return out([
      ['ماذا ترون في الصورة؟ قولوا كلمة واحدة.', 'كلمة صحيحة من موضوع الدرس.', 'What do you see in the picture? Say one word.', 'A right word from the lesson’s theme.'],
      ['اقرؤوا الكلمة معي بصوت واحد.', 'يقرأ الأطفال كلمة من الدرس أشير إليها.', 'Read the word with me together.', 'The children read a lesson word I point to.'],
      ['أشيروا إلى الصورة التي تناسب الكلمة.', 'يشير الأطفال إلى الصورة الصحيحة.', 'Point to the picture that matches the word.', 'The children point to the right picture.'],
    ]);
  }
  if (kind === 'english') {
    return out([
      ['What’s this? (أرفع بطاقة صورة)', 'يقول الأطفال اسم الصورة بالإنجليزية.', 'What’s this? (I hold up a picture card)', 'The children say the picture’s name in English.'],
      ['Point to … (أقول كلمة من الدرس)', 'يشير الأطفال إلى الصورة الصحيحة.', 'Point to … (I say a lesson word)', 'The children point to the right picture.'],
      ['Show me! (أقول كلمة ويؤدّون حركتها)', 'يؤدّي الأطفال حركة الكلمة.', 'Show me! (I say a word and they do its action)', 'The children do the word’s action.'],
    ]);
  }
  if (kind === 'recitation' && /سوره|سورة/.test(titleAr)) {
    return out([
      [`لنتلُ معًا ${topic}.`, 'يتلو الأطفال ما حفظوه بصوت واحد.', `Let’s recite ${topic} together.`, 'The children recite what they have learned in one voice.'],
      ['أكملوا ما أبدؤه من الآيات.', 'يكمل الأطفال المقطع الذي أبدؤه.', 'Finish the part I start.', 'The children finish the part I start.'],
      ['ارفعوا أيديكم: من يتلوها وحده؟', 'يتلو طفلان أو ثلاثة أمام الصف.', 'Hands up: who can recite it alone?', 'Two or three children recite to the class.'],
    ]);
  }
  return out([
    ['ما اسم هذا؟ (أعرض صورة من الدرس)', 'يقول الأطفال اسم الصورة بكلمة.', 'What is this called? (I show a picture from the lesson)', 'The children name the picture in a word.'],
    ['صح أم خطأ؟ ارفعوا الإبهام للصح وأنزلوه للخطأ. (أقول جملة عن الدرس)', 'الإبهام للأعلى للجملة الصحيحة وللأسفل للخاطئة.', 'True or false? Thumbs up for true, down for false. (I say a sentence about the lesson)', 'Thumbs up for a true sentence, down for a false one.'],
    ['أشيروا إلى الصورة الصحيحة.', 'يشير الأطفال إلى الصورة التي تناسب الدرس.', 'Point to the right picture.', 'The children point to the picture that fits the lesson.'],
  ]);
}

/** The quick-check slides for a Grade 1 lesson with no bank: spoken, answered all together, no writing. */
export function firstGradeCheckSlides(kind: LessonKind, topic: string, titleAr: string, lang: Lang, grade: EarlyGrade = 1): ActivitySlide[] {
  const ar = lang === 'ar';
  const prompts = firstGradeCheckPrompts(kind, topic, titleAr, lang, grade);
  return [
    {
      slideNumber: 1,
      type: 'intro',
      title: ar ? '🙋 تحقق سريع' : '🙋 Quick Check',
      content: ar
        ? `${topic}\n\nكيف نلعب:\n• أسأل سؤالًا\n• نجيب كلنا معًا: بالإشارة أو بصوت واحد أو بالإبهام\n• لا نكتب شيئًا`
        : `${topic}\n\nHow we play:\n• I ask a question\n• We all answer together: by pointing, in one voice or with thumbs\n• No writing`,
      durationSeconds: 0,
    },
    ...prompts.map((p, i) => ({
      slideNumber: i + 2,
      type: 'challenge' as const,
      title: ar ? `سؤال ${i + 1}` : `Question ${i + 1}`,
      content: p.prompt,
      durationSeconds: 30,
      teacher: {
        expectedAnswer: p.expected,
        teachingTips: ar
          ? 'أنظر إلى الصف كله وهو يجيب: من أشار أو قال الإجابة الصحيحة، ومن ينتظر غيره.'
          : 'Watch the whole class answer: who points to or says the right answer, and who waits for others.',
      },
    })),
    {
      slideNumber: prompts.length + 2,
      type: 'summary',
      title: ar ? '🎉 أحسنتم!' : '🎉 Well done!',
      content: ar ? `أجبنا كلنا عن ${topic}. نصفّق لأنفسنا!` : `We all answered about ${topic}. Let’s clap for ourselves!`,
      durationSeconds: 0,
    },
  ];
}
