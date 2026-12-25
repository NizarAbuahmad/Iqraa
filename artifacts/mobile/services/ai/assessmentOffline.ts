/**
 * The offline assessment sheet: what the app shows in demo mode and when the
 * live route fails. Pure (no react-native / expo imports) so tests load it.
 *
 * Model answers are generic on purpose. An offline generator knows no fact of
 * the lesson, so it never asserts one: the answer describes what a good reply
 * contains, and the teacher fills in the rest.
 */
import {
  methodRow,
  usesLevels,
  type AssessmentMethodId,
  type AssessmentMethodRequest,
  type AssessmentSheet,
  type SheetCriterion,
  type SheetItem,
} from '@workspace/assessment-methods';

// «الثاني عشر» / «الأول الثانوي» are not early grades: «عشر» and «الثانوي» are excluded.
const EARLY = /(?:الأول|الثاني|الثالث)(?!\s*(?:عشر|الثانوي))|grade 1\b|grade 2\b|grade 3\b|first grade|second grade|third grade/i;
const isEarly = (grade: string) => EARLY.test(grade);

/** An objective without its closing punctuation or stray spacing: nearly every book prints one as a sentence. */
function bare(objective: string): string {
  const text = objective.replace(/\s+/g, ' ').trim();
  return text.replace(/[\s.…،؛:؟!,;?]+$/, '') || text;
}

/**
 * The objective(s) as one phrase: "a" or "a، وb". Templates put it last, after a label («الهدف: …»), because a book
 * writes one as a masdar, a first-person verb or a clause, and no single sentence frame reads right around all three.
 */
function phrase(objectives: string[], ar: boolean): string {
  const list = objectives.map(bare).filter(Boolean);
  return list.length > 1 ? list.join(ar ? '، و' : '; and ') : (list[0] ?? '');
}

type ItemTemplate = (o: string) => SheetItem;
const q = (text: (o: string) => string, modelAnswer?: string): ItemTemplate =>
  (o) => ({ text: text(o), ...(modelAnswer ? { modelAnswer } : {}) });

interface MethodCopy {
  title: (label: string, o: string) => string;
  note: string;
  items: ItemTemplate[];
  /** Shorter wording for grades 1-3; same count as `items` is not required, only the max. */
  earlyItems?: ItemTemplate[];
  criteria: string[];
  reteach?: (o: string) => string;
}

// The key asks for no more than its question does: an example is expected only where the question asks for one.
const GOOD_AR = 'إجابة جيدة تذكر الفكرة الأساسية للدرس بوضوح، لا عنوانه فقط.';
const GOOD_EARLY_AR = 'إجابة جيدة تعبّر عن الفكرة بكلمات بسيطة.';
const GOOD_EN = 'A good answer states the main idea of the lesson clearly, not just its title.';
const GOOD_EARLY_EN = 'A good answer says the idea in simple words.';

const AR: Record<AssessmentMethodId, MethodCopy> = {
  observation: {
    title: (l, o) => `${l} — ${o}`,
    note: 'سأراقب الطلبة أثناء العمل دون مقاطعتهم، وأضع علامة في القائمة كلما ظهر السلوك أمامي.',
    items: [
      q((o) => `ما الأخطاء المتكررة أثناء العمل؟ الهدف: ${o}.`),
      q(() => 'هل يبدأ الطلبة العمل دون تذكير؟'),
      q(() => 'كيف يتعامل الطلبة مع الصعوبة حين تظهر؟ هل يحاولون قبل طلب المساعدة؟'),
      q(() => 'هل يشارك الطلبة في النقاش، أم يقتصر الحديث على قلة منهم؟'),
      q(() => 'هل يستخدم الطلبة أدوات الدرس ومصطلحاته بشكل صحيح؟'),
    ],
    criteria: [
      'يبدأ المهمة دون تذكير',
      'يستخدم المصطلحات الصحيحة',
      'يشرح خطواته لزميله',
      'يراجع عمله قبل التسليم',
      'يتعاون مع زملائه باحترام',
      'يطرح أسئلة مرتبطة بالدرس',
      'يصحّح خطأه حين ينتبه له',
      'يبقى منتبهًا حتى نهاية المهمة',
    ],
  },
  oral: {
    title: (l, o) => `${l} — ${o}`,
    note: 'سأطرح الأسئلة بالتدريج وأمنح كل طالب/ة وقتًا للتفكير قبل الإجابة، ثم أسجّل التقدير في السلم.',
    items: [
      q((o) => `اشرح بكلماتك ما تعلمته. الهدف: ${o}.`, GOOD_AR),
      q(() => 'ما أهم فكرة تعلمتها في هذا الدرس، ولماذا هي مهمة؟', 'إجابة جيدة تذكر الفكرة الأساسية وتعلّل أهميتها.'),
      q(() => 'أعطِ مثالًا من عندك يوضّح الفكرة.', 'إجابة جيدة تقدّم مثالًا مناسبًا للدرس وتربطه بالفكرة الأساسية.'),
      q(() => 'ما أصعب خطوة واجهتك، وكيف تغلبت عليها؟', 'إجابة جيدة تحدد الخطوة بوضوح وتصف طريقة التعامل معها.'),
      q(() => 'كيف تتأكد من أن إجابتك صحيحة؟', 'إجابة جيدة تذكر طريقة للتحقق أو المراجعة، مثل إعادة الحل أو المقارنة.'),
      q(() => 'ماذا يحدث لو غيّرنا معطى واحدًا في المسألة أو الفكرة؟', 'إجابة جيدة تتوقع أثر التغيير وتعلّله.'),
      q(() => 'اشرح الفكرة لزميل لم يحضر الحصة.', GOOD_AR),
      q(() => 'أين يمكن أن نستفيد من هذه الفكرة خارج الصف؟', 'إجابة جيدة تربط الفكرة بموقف واقعي معقول.'),
    ],
    earlyItems: [
      q((o) => `احكِ لي عن الدرس. الهدف: ${o}.`, GOOD_EARLY_AR),
      q(() => 'ماذا تعلمت اليوم؟', GOOD_EARLY_AR),
      q(() => 'أعطني مثالًا.', 'إجابة جيدة تعطي مثالًا مناسبًا للدرس.'),
      q(() => 'ما الشيء الصعب؟', 'إجابة جيدة تحدد الشيء الصعب بكلمات بسيطة.'),
      q(() => 'كيف عرفت أن إجابتك صحيحة؟', 'إجابة جيدة تذكر طريقة بسيطة للتأكد.'),
      q(() => 'ماذا لو غيّرنا شيئًا واحدًا؟', 'إجابة جيدة تقول ما سيتغير ولو بجملة قصيرة.'),
      q(() => 'اشرح لصديقك ما تعلمته.', GOOD_EARLY_AR),
      q(() => 'أين نستعمل هذا في البيت؟', 'إجابة جيدة تذكر موقفًا بسيطًا من الحياة.'),
    ],
    criteria: ['دقة المحتوى', 'وضوح العبارة', 'استخدام المصطلحات', 'الثقة في الحديث', 'تقديم مثال أو دليل'],
  },
  performance: {
    title: (l, o) => `${l} — ${o}`,
    note: 'سأوزّع المهمة وأترك الطلبة ينفّذونها بأنفسهم، ثم أقيّم عملهم بالسلم اللفظي بعد التسليم.',
    items: [
      q((o) => `مهمة قصيرة: طبّق ما تعلمته. الهدف: ${o}.`),
      q(() => 'اختر طريقة للحل أو للتنفيذ، واكتب لماذا اخترتها.'),
      q(() => 'وثّق خطواتك بالترتيب.'),
      q(() => 'اعرض النتيجة على زميل، واستمع إلى ملاحظته.'),
      q(() => 'فسّر النتيجة التي وصلت إليها بجملتين.'),
      q(() => 'راجع عملك وعدّل ما يحتاج إلى تعديل.'),
    ],
    criteria: ['صحة التنفيذ', 'تنظيم الخطوات', 'استخدام المصطلحات', 'تفسير النتيجة', 'إتمام المهمة في الوقت', 'مراجعة العمل'],
  },
  'self-peer': {
    title: (l, o) => `${l} — ${o}`,
    note: 'سأوزّع البطاقة في نهاية الحصة وأشرح للطلبة كيف يملؤونها بصدق، ثم أجمعها وأقرأ ملاحظاتهم.',
    items: [
      q((o) => `ما الذي أتقنته اليوم؟ الهدف: ${o}.`),
      q(() => 'ما الذي ما زال صعبًا عليّ؟'),
      q(() => 'ما الذي ساعدني على التعلم اليوم؟'),
      q(() => 'ما الذي سأفعله لأتحسن في الحصة القادمة؟'),
      q(() => 'ما ملاحظتي لزميلي بعد أن شاهدت عمله؟'),
    ],
    earlyItems: [
      q((o) => `ما الشيء الذي أحسنته اليوم؟ الهدف: ${o}.`),
      q(() => 'ما الشيء الصعب عليّ؟'),
      q(() => 'من ساعدني اليوم؟'),
      q(() => 'ماذا سأفعل في المرة القادمة؟'),
      q(() => 'ماذا أقول لزميلي عن عمله؟'),
    ],
    criteria: [
      'أفهم الفكرة',
      'أستطيع شرح الفكرة لغيري',
      'أنجز المهمة بنفسي',
      'أطلب المساعدة عند الحاجة',
      'أستمع إلى زملائي',
      'أراجع عملي قبل التسليم',
    ],
  },
  'exit-ticket': {
    title: (l, o) => `${l} — ${o}`,
    note: 'سأوزّع البطاقة في آخر خمس دقائق وأجمعها عند الخروج، ثم أراجع الإجابات لأقرر ما أعيد تدريسه.',
    items: [
      q((o) => `اكتب جملة تلخّص ما تعلمته. الهدف: ${o}.`, GOOD_AR),
      q(() => 'أعطِ مثالًا واحدًا على ما تعلمته اليوم.', 'إجابة جيدة تقدّم مثالًا مناسبًا للدرس.'),
      q(() => 'ما السؤال الذي ما زال عندك؟', 'لا إجابة واحدة صحيحة؛ أقرأ الأسئلة لأعرف أين يحتاج الطلبة إلى مزيد من الشرح.'),
    ],
    earlyItems: [
      q((o) => `اكتب أو ارسم ما تعلمته. الهدف: ${o}.`, 'إجابة جيدة تُظهر الفكرة بكلمات بسيطة أو برسم.'),
      q(() => 'أعطني مثالًا.', 'إجابة جيدة تعطي مثالًا مناسبًا للدرس.'),
      q(() => 'ما الذي لم أفهمه؟', 'لا إجابة واحدة صحيحة؛ أقرأ الإجابات لأعرف ما يحتاج إلى إعادة.'),
    ],
    criteria: [],
    reteach: (o) => `أعيد تدريس هذا الهدف إذا أخطأ أكثر من ثلث الطلبة في السؤال الأول. الهدف: ${o}.`,
  },
};

const EN: Record<AssessmentMethodId, MethodCopy> = {
  observation: {
    title: (l, o) => `${l}: ${o}`,
    note: 'I will watch the class while they work without interrupting, and tick the checklist whenever I see the behaviour.',
    items: [
      q((o) => `Which mistakes keep coming back while students work? Objective: ${o}.`),
      q(() => 'Do students start working without a reminder?'),
      q(() => 'How do students handle a difficulty? Do they try on their own before asking?'),
      q(() => 'Does the whole class join the discussion, or only a few students?'),
      q(() => 'Do students use the lesson tools and terms correctly?'),
    ],
    criteria: [
      'Starts the task without a reminder',
      'Uses the right terms',
      'Explains their steps to a classmate',
      'Checks their work before handing in',
      'Works with classmates respectfully',
      'Asks questions linked to the lesson',
      'Corrects a mistake when they notice it',
      'Stays focused until the end of the task',
    ],
  },
  oral: {
    title: (l, o) => `${l}: ${o}`,
    note: 'I will ask the questions one at a time, give each student time to think, and record the rating on the scale.',
    items: [
      q((o) => `Explain in your own words what you learned. Objective: ${o}.`, GOOD_EN),
      q(() => 'What is the most important idea you learned in this lesson, and why does it matter?', 'A good answer states the main idea and says why it matters.'),
      q(() => 'Give an example of your own that shows the idea.', 'A good answer gives a fitting example and links it to the main idea.'),
      q(() => 'Which step was hardest, and how did you get past it?', 'A good answer names the step clearly and describes how it was handled.'),
      q(() => 'How do you check that your answer is right?', 'A good answer names a way to check, such as redoing the work or comparing.'),
      q(() => 'What happens if we change one thing in the problem or the idea?', 'A good answer predicts the effect of the change and gives a reason.'),
      q(() => 'Explain the idea to a classmate who missed the lesson.', GOOD_EN),
      q(() => 'Where could we use this idea outside the classroom?', 'A good answer links the idea to a believable real situation.'),
    ],
    earlyItems: [
      q((o) => `Tell me about the lesson. Objective: ${o}.`, GOOD_EARLY_EN),
      q(() => 'What did you learn today?', GOOD_EARLY_EN),
      q(() => 'Give me an example.', 'A good answer gives an example that fits the lesson.'),
      q(() => 'What was hard?', 'A good answer names the hard part in simple words.'),
      q(() => 'How did you know you were right?', 'A good answer names a simple way to check.'),
      q(() => 'What if we change one thing?', 'A good answer says what would change, even in a short sentence.'),
      q(() => 'Tell a friend what you learned.', GOOD_EARLY_EN),
      q(() => 'Where do we use this at home?', 'A good answer names a simple situation from daily life.'),
    ],
    criteria: ['Accuracy of content', 'Clarity of expression', 'Use of terms', 'Confidence in speaking', 'Gives an example or evidence'],
  },
  performance: {
    title: (l, o) => `${l}: ${o}`,
    note: 'I will hand out the task, let students carry it out on their own, and mark their work with the rubric after they hand in.',
    items: [
      q((o) => `Short task: apply what you learned. Objective: ${o}.`),
      q(() => 'Choose a method, and write why you chose it.'),
      q(() => 'Record your steps in order.'),
      q(() => 'Show the result to a classmate and listen to their comment.'),
      q(() => 'Explain the result you reached in two sentences.'),
      q(() => 'Review your work and change what needs changing.'),
    ],
    criteria: ['Correct execution', 'Organised steps', 'Use of terms', 'Explaining the result', 'Finishing in time', 'Reviewing the work'],
  },
  'self-peer': {
    title: (l, o) => `${l}: ${o}`,
    note: 'I will hand out the card at the end of the lesson, explain how to fill it in honestly, then collect it and read the comments.',
    items: [
      q((o) => `What did I master today? Objective: ${o}.`),
      q(() => 'What is still hard for me?'),
      q(() => 'What helped me learn today?'),
      q(() => 'What will I do to improve in the next lesson?'),
      q(() => 'What is my comment for my classmate after seeing their work?'),
    ],
    earlyItems: [
      q((o) => `What did I do well today? Objective: ${o}.`),
      q(() => 'What is hard for me?'),
      q(() => 'Who helped me today?'),
      q(() => 'What will I do next time?'),
      q(() => 'What do I tell my friend about their work?'),
    ],
    criteria: [
      'I understand the idea',
      'I can explain the idea to others',
      'I finish the task myself',
      'I ask for help when I need it',
      'I listen to my classmates',
      'I check my work before handing in',
    ],
  },
  'exit-ticket': {
    title: (l, o) => `${l}: ${o}`,
    note: 'I will hand out the card in the last five minutes and collect it at the door, then read the answers to decide what to reteach.',
    items: [
      q((o) => `Write one sentence that sums up what you learned. Objective: ${o}.`, GOOD_EN),
      q(() => 'Give one example of what you learned today.', 'A good answer gives an example that fits the lesson.'),
      q(() => 'What question do you still have?', 'There is no single right answer; I read the questions to see where students need more explanation.'),
    ],
    earlyItems: [
      q((o) => `Write or draw what you learned. Objective: ${o}.`, 'A good answer shows the idea in simple words or a drawing.'),
      q(() => 'Give me an example.', 'A good answer gives an example that fits the lesson.'),
      q(() => 'What did I not understand?', 'There is no single right answer; I read the answers to see what needs repeating.'),
    ],
    criteria: [],
    reteach: (o) => `I will reteach this objective if more than a third of the students miss the first question. Objective: ${o}.`,
  },
};

/**
 * One descriptor per level, in LEVELS order. Each reads alone in its cell: the criterion is already printed at the
 * head of the row. The teacher's scales describe the work; the self and peer card speaks as the student filling it in,
 * in frequencies only, since "alone" or "with help" would contradict «أطلب المساعدة عند الحاجة». The teacher's Arabic
 * cells avoid a verb that must agree with the criterion: «دقة المحتوى» is feminine, «وضوح العبارة» masculine.
 */
const LEVELS_AR = {
  teacher: ['بشكل كامل ودون مساعدة', 'بشكل كبير مع مساعدة بسيطة', 'بشكل جزئي ومع توجيه', 'لم يظهر ذلك بعد'],
  student: ['أفعل ذلك دائمًا', 'أفعله غالبًا', 'أفعله أحيانًا', 'لم أبدأ بعد'],
};
const LEVELS_EN = {
  teacher: ['Shown fully, without help', 'Mostly shown, with a little help', 'Partly shown, with guidance', 'Not shown yet'],
  student: ['I always do this', 'I do this most of the time', 'I do this sometimes', 'I have not started yet'],
};

/** `count` entries from `list`, starting `variant` places in, wrapping round. */
function rotate<T>(list: readonly T[], count: number, variant: number): T[] {
  const out: T[] = [];
  for (let i = 0; i < count; i++) out.push(list[(i + variant) % list.length]!);
  return out;
}

/**
 * The offline sheet for a request. `variant` 0 is the first version; a higher
 * one rotates the items and changes how many are shown, so a regenerate differs.
 */
export function buildOfflineAssessmentSheet(req: AssessmentMethodRequest, variant = 0): AssessmentSheet {
  const row = methodRow(req.methodId);
  if (!row) throw new Error(`unknown assessment method: ${req.methodId}`);
  const ar = req.language === 'arabic';
  const copy = (ar ? AR : EN)[row.id];
  const o = phrase(req.objectives, ar);
  const early = isEarly(req.gradeLevel ?? req.grade);

  const itemSpan = row.items.max - row.items.min + 1;
  const itemCount = row.items.min + (variant % itemSpan);
  const templates = early && copy.earlyItems ? copy.earlyItems : copy.items;
  // The first item names the objective: it is the task the later steps work on, and the question an exit ticket's
  // reteach line points at. It stays first and the rest rotate, then go back into the order they are written in, so a
  // performance task never asks for a method after the review.
  const later = rotate(templates.map((_, i) => i).slice(1), itemCount - 1, variant).sort((a, b) => a - b);
  const items = [0, ...later].map((i) => templates[i]!(o));

  const critSpan = row.criteria.max - row.criteria.min + 1;
  const critCount = row.criteria.min + (variant % critSpan);
  const levelled = usesLevels(row.instrument);
  const levels = (ar ? LEVELS_AR : LEVELS_EN)[row.instrument === 'criteria-grid' ? 'student' : 'teacher'];
  const criteria: SheetCriterion[] = rotate(copy.criteria, critCount, variant).map((c) =>
    levelled ? { text: c, levels: [...levels] } : { text: c },
  );

  return {
    methodId: row.id,
    task: { title: copy.title(ar ? row.ar : row.en, o), teacherNote: copy.note, items },
    instrument: {
      kind: row.instrument,
      criteria,
      ...(row.needsReteach && copy.reteach ? { reteach: copy.reteach(o) } : {}),
    },
  };
}
