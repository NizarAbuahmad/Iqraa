/**
 * Per-teaching-style lesson phases.
 *
 * `teachingStyle` used to reach exactly ONE of the plan's eleven fields:
 * `mainActivity`. Everything around it stayed the direct-instruction
 * I-Do / We-Do / You-Do shape, so a `collaborative` plan opened with group
 * task cards and presentations and then, two sections later, told students
 * «المناقشة بين الطلبة مؤجّلة» / "peer discussion is not [permitted]". The plan
 * contradicted itself inside one document.
 *
 * Measured before this module existed, generating all three styles for one
 * lesson: `mainActivity` was the only field that varied. `introduction`,
 * `closure`, `assessment` and `homework` looked like they varied too, but they
 * vary identically WITHIN a single style — that is the `pick()` helper, not the
 * style.
 *
 * What each style is actually for:
 *
 * | Style | The shape it commits to |
 * | --- | --- |
 * | `direct` | I do → we do → you do. Worked examples, faded to solo practice. |
 * | `inquiry` | Students meet the phenomenon BEFORE the rule is stated, and test their conclusion on a new case. |
 * | `collaborative` | Interdependent group work, then individual accountability — so assessment does not contradict the grouping. |
 *
 * `homework`, `objectives`, `title` and `introduction` stay style-blind on
 * purpose: the curriculum outcomes and the hook do not change because the
 * delivery does, and pretending otherwise would be the same defect in reverse.
 */
import type { Lang } from './mathPractice.ts';
import type { LessonKind } from './lessonPlanKinds.ts';
import { nativeDirectBlueprint } from './lessonPlanNative.ts';
import { collaborativeAr1, directAr1, inquiryAr1, nativeDirectVariant1 } from './lessonPlanVariantsAr.ts';
import { collaborativeEn1, directEn1, inquiryEn1, nativeDirectVariant1En } from './lessonPlanVariantsEn.ts';
import {
  concepts, firstConcept, fromDoc, phaseMinutes, term,
  type LessonStyleBlueprint, type LessonStyleContext,
} from './lessonPlanTypes.ts';
import { arPrefixed } from './lessonPlanKinds.ts';

import { BLEND_SEQUENCE, isLessonBlendId, isLessonStyleId, type LessonBlendId, type LessonStyleId } from '@workspace/lesson-style';
export { LESSON_STYLE_IDS, isLessonStyleId, type LessonStyleId } from '@workspace/lesson-style';

export type { LessonDocContext, LessonStyleBlueprint, LessonStyleContext } from './lessonPlanTypes.ts';
export { lessonKindFor } from './lessonPlanKinds.ts';

/** The noun the inquiry style asks students to find — «القاعدة» is for maths and language lessons. */
const IDEA_AR: Partial<Record<LessonKind, string>> = {
  science: 'الفكرة', recitation: 'الفكرة', social: 'الفكرة', movement: 'الطريقة', making: 'الطريقة',
};
const IDEA_EN: Partial<Record<LessonKind, string>> = {
  science: 'idea', recitation: 'idea', social: 'idea', movement: 'method', making: 'method',
};

/** What `inquiry` and `collaborative` say about «the rule» only makes sense for rules. */
function forKind(bp: LessonStyleBlueprint, ctx: LessonStyleContext): LessonStyleBlueprint {
  const kind = ctx.kind ?? 'calc';
  const swap = (text: string): string => {
    if (ctx.lang === 'ar') {
      const idea = IDEA_AR[kind];
      return idea
        ? text.split('«ما الذي يحكم ').join('«ما الذي نستنتجه عن ').split('القاعدة').join(idea)
        : text;
    }
    const idea = IDEA_EN[kind];
    return idea
      ? text.split('What governs ').join('What can we conclude about ').split('the rule').join(`the ${idea}`).split('our rule').join(`our ${idea}`)
      : text;
  };
  return {
    materials: bp.materials.map(swap),
    mainActivity: swap(bp.mainActivity),
    guidedPractice: swap(bp.guidedPractice),
    independentPractice: swap(bp.independentPractice),
    assessment: swap(bp.assessment),
    differentiation: swap(bp.differentiation),
  };
}

// ─── Arabic ──────────────────────────────────────────────────────────────────

function directAr(ctx: LessonStyleContext): LessonStyleBlueprint {
  const cs = concepts(ctx, 3);
  const body = cs.length
    ? cs.map((c, i) => `${i + 1}. سأشرح «${c}» مع مثال محلول واضح.`).join('\n')
    : `1. سأشرح المفهوم الرئيسي ${arPrefixed('ل', ctx.topic)}.\n2. سأقدّم 2-3 أمثلة متدرجة الصعوبة.\n3. سأكتب الخطوات على السبورة مع التفكير الصوتي.`;
  return {
    materials: ['الكتاب المدرسي', 'السبورة وأقلام ملوّنة', 'بطاقة المثال المحلول لكل طالب', 'أوراق تدريب فردية'],
    mainActivity: `(${phaseMinutes(ctx, 0.3)}) – شرح مباشر – نموذج «أنا أفعل»${fromDoc(ctx)}:\n\n${body}`,
    guidedPractice: `(${phaseMinutes(ctx, 0.22)}) – «نحن نفعل»:\n\n• سأحلّ مثالًا مشتركًا على ${term(ctx)} والطلبة يوجّهون كل خطوة.\n• سأطرح أسئلة استرشادية: «ماذا نفعل أولًا؟ لماذا هذه الخطوة صحيحة؟»\n• وسأصحّح المفاهيم الخاطئة فور ظهورها.`,
    independentPractice: `(${phaseMinutes(ctx, 0.18)}) – «أنت تفعل»:\n\n• يعمل كل طالب بمفرده على التمارين المحددة.\n• يُسمح بمراجعة الملاحظات؛ هذه المرحلة فردية بحكم النموذج.\n• سأتجوّل وأقدّم تلميحات مكتوبة دون أن أعطي الحل.\n• من ينهي مبكرًا ينتقل إلى تمرين التحدي.`,
    assessment: `تكويني: سأراقب مرحلة «نحن نفعل» — من يقود الخطوة ومن ينتظر.\nختامي: سأصحّح ورقة العمل الفردية؛ نسبة من أنهى بلا مساعدة هي المؤشر.\nغلق الدرس: خطوة واحدة من حل اليوم مع سبب صحتها.`,
    differentiation: `دعم: سأقدّم مثالًا محلولًا إضافيًا وأُبطئ التلاشي (نصف الحل مكتوب في السؤال الثاني أيضًا).\nتحدٍّ: سأحذف المثال المحلول وأطلب منهم كتابة واحد لزميل.\nالمبدأ: سأقلّل الحمل المعرفي بالأمثلة المحلولة أولًا، ثم أزيلها تدريجيًا — ولن أعطي الجميع الدرجة نفسها من السقالة.`,
  };
}

function inquiryAr(ctx: LessonStyleContext): LessonStyleBlueprint {
  const c0 = firstConcept(ctx);
  return {
    materials: ['بطاقات بيانات أو أمثلة للاستكشاف', 'ورق كبير وأقلام لتسجيل الملاحظات', 'الكتاب المدرسي (يُفتح بعد الاستكشاف لا قبله)', 'مسطرة/آلة حاسبة حسب الحاجة'],
    mainActivity: `(${phaseMinutes(ctx, 0.3)}) – تعلّم استقصائي${fromDoc(ctx)}:\n\n1. سأطرح سؤال التحقيق دون أن أعطي القاعدة: «ما الذي يحكم ${ctx.topic}؟»\n2. مجموعات ثلاثية تفحص الأمثلة/البيانات المتاحة حول «${c0}» وتبحث عن نمط.\n3. تكتب كل مجموعة **تخمينها** (القاعدة كما تظن أنها تعمل) على ورقة كبيرة.\n4. ثم سأعرض التخمينات جنبًا إلى جنب — دون حكم بعد.`,
    guidedPractice: `(${phaseMinutes(ctx, 0.22)}) – اختبار التخمينات:\n\n• لن أشرح القاعدة. سأضغط على التخمينات بالأسئلة: «ما دليلك؟» «هل ينطبق هذا على هذه الحالة أيضًا؟»\n• وسأقدّم حالة واحدة مصممة لتكسر تخمينًا شائعًا، وأدع المجموعة تعدّله بنفسها.\n• بعد أن يستقر الصف على صياغة، سأكتبها على السبورة وأسمّيها بالمصطلح العلمي (${term(ctx)}) — التسمية تأتي في النهاية لا في البداية.`,
    independentPractice: `(${phaseMinutes(ctx, 0.18)}) – اختبر استنتاجك على حالة جديدة:\n\n• يعمل كل طالب بمفرده على حالة لم تُناقَش.\n• يكتب: هل صمدت القاعدة التي توصّلنا إليها؟ وإن لم تصمد، ما الشرط الناقص؟\n• الإجابة «لم تصمد» مقبولة تمامًا إن كان التبرير سليمًا.`,
    assessment: `المقياس هو جودة الاستدلال لا سرعة الوصول للقاعدة.\nتكويني: سأصنّف تخمينات المجموعات — مبنية على نمط في البيانات، أم على تذكّر سابق، أم على تخمين بلا سند.\nختامي: ورقة «الحالة الجديدة» — سأنظر هل طبّق الطالب القاعدة أم فحصها؟\nغلق الدرس: «ما الدليل الذي غيّر رأيي اليوم؟»`,
    differentiation: `دعم: سأضيّق سؤال التحقيق وأعطيهم مجموعة بيانات أصغر ومرتبة، مع بادئة جملة للتخمين.\nتحدٍّ: سأعطيهم حالة مصممة لتكسر القاعدة، وأطلب صياغة الشرط الذي يجعلها تصمد.\nالمبدأ: الجميع يستقصي — سأراعي الفروق الفردية في ضيق السؤال ومقدار البيانات، لا في من يُسمح له بالتفكير.`,
  };
}

/** The four task cards of a collaborative activity — one per member of a group of four. */
function collabCardsAr(ctx: LessonStyleContext): string {
  const cs = concepts(ctx, 4);
  return cs.length >= 2
    ? cs.map((c, i) => `   بطاقة ${i + 1}: «${c}»`).join('\n')
    : `   بطاقة 1: تعريف ${ctx.topic} بمثال\n   بطاقة 2: خطوات التطبيق\n   بطاقة 3: خطأ شائع وكيف نتجنّبه\n   بطاقة 4: ربط الموضوع بموقف حياتي`;
}

function collaborativeAr(ctx: LessonStyleContext): LessonStyleBlueprint {
  const cards = collabCardsAr(ctx);
  return {
    materials: ['بطاقات مهمة مختلفة لكل مجموعة (مرقّمة 1–4)', 'لوح إجابة واحد لكل مجموعة', 'أقلام ملوّنة وشريط لاصق', 'كيس أرقام للمساءلة العشوائية', 'ورقة تقييم فردية قصيرة'],
    mainActivity: `(${phaseMinutes(ctx, 0.3)}) – تعلّم تعاوني (مجموعات 3-4)${fromDoc(ctx)}:\n\n1. سأوزّع على كل مجموعة أربع بطاقات مهمة **مختلفة**، بطاقة لكل فرد:\n${cards}\n2. يتقن كل فرد بطاقته ثم يشرحها لمجموعته (90 ثانية لكل فرد).\n3. تكتب المجموعة إجابة واحدة كاملة على اللوح — ولن أقبل إجابة ينقصها جزء.\n4. تعرض مجموعتان أو ثلاث، وسألخّص وأصحّح.`,
    guidedPractice: `(${phaseMinutes(ctx, 0.22)}) – نقد متبادل بين المجموعات:\n\n• ستتبادل كل مجموعتين لوحيهما وتكتبان على ورقة منفصلة: نقطة قوية واحدة، وسؤالًا واحدًا حقيقيًا.\n• تردّ كل مجموعة على سؤال الأخرى أمام الصف في 60 ثانية.\n• دوري هنا إدارة الحوار لا تقديم الإجابة، وسأسأل: «هل أقنعك ردّهم؟ لماذا؟»`,
    independentPractice: `(${phaseMinutes(ctx, 0.18)}) – مساءلة فردية:\n\n• الآن فقط يعمل كل طالب بمفرده وبصمت، على ورقة قصيرة تغطي **كل** البطاقات الأربع لا بطاقته وحدها.\n• هذه هي الخطوة التي تكشف من تعلّم فعلًا ومن اتّكل على مجموعته — وهي جزء من التعلّم التعاوني، لا خروج عنه.\n• وسأسحب رقمًا: صاحبه يعرض إجابة مجموعته كاملة شفويًا.`,
    assessment: `سأقيّم المجموعة بورقة الفرد الذي سُحب رقمه، لا بأفضل أفرادها.\nتكويني: سأراجع ألواح المجموعات بحثًا عن بطاقة ضعيفة باستمرار — تلك هي التي سأعيد شرحها للصف كله.\nملاحظة مشاركة: سأسجّل من شرح ومن اكتفى بالاستماع فقط، وسأعالجها في توزيع البطاقات القادم.`,
    differentiation: `سأوزّع البطاقات بقصد لا عشوائيًا: البطاقة الأقصر لمن يحتاج دعمًا — يظل مسؤولًا عن جزء حقيقي تعتمد عليه مجموعته.\nتحدٍّ: البطاقة التي تتطلب الربط بين مفهومين، أو صياغة سؤال امتحان يغطي البطاقات الأربع معًا.\nالمبدأ: الاعتماد المتبادل يعني أن لكل فرد جزءًا لا غنى عنه — لا أن يعمل واحد ويشاهد ثلاثة.`,
  };
}

// ─── English ─────────────────────────────────────────────────────────────────

function directEn(ctx: LessonStyleContext): LessonStyleBlueprint {
  const cs = concepts(ctx, 3);
  const body = cs.length
    ? cs.map((c, i) => `${i + 1}. Explain "${c}" with a clear worked example.`).join('\n')
    : `1. Introduce the key concept of ${ctx.topic}.\n2. Present 3 worked examples of increasing difficulty.\n3. Think aloud as you solve each on the board.`;
  return {
    materials: ['Textbook', 'Board and coloured markers', 'Worked-example card per student', 'Individual practice sheets'],
    mainActivity: `(${phaseMinutes(ctx, 0.3)}) – Direct instruction, I-Do model${fromDoc(ctx)}:\n\n${body}`,
    guidedPractice: `(${phaseMinutes(ctx, 0.22)}) – We Do:\n\n• Work a shared example on ${term(ctx)} with students directing each step.\n• Guiding questions: "What do we do first? Why is that step legal?"\n• Correct misconceptions the moment they surface.`,
    independentPractice: `(${phaseMinutes(ctx, 0.18)}) – You Do:\n\n• Each student works the assigned exercises alone.\n• Notes are permitted; this stage is individual by the model's design.\n• Circulate with written hints rather than answers.\n• Early finishers move to the extension problem.`,
    assessment: `Formative: watch the We-Do stage — who is directing a step and who is waiting.\nSummative: mark the individual sheet; the share who finished unaided is the signal.\nExit ticket: one step from today's solution and why it was legal.`,
    differentiation: `Support: one extra worked example and slower fading (second item also half-solved).\nStretch: remove the worked example and have them author one for a classmate.\nThe principle: cut cognitive load with worked examples first, then withdraw them — not the same scaffold for everyone.`,
  };
}

function inquiryEn(ctx: LessonStyleContext): LessonStyleBlueprint {
  const c0 = firstConcept(ctx);
  return {
    materials: ['Data or example cards to explore', 'Chart paper and markers for recording', 'Textbook (opened after the exploration, not before)', 'Ruler / calculator as needed'],
    mainActivity: `(${phaseMinutes(ctx, 0.3)}) – Inquiry${fromDoc(ctx)}:\n\n1. Pose the investigation question without giving the rule: "What governs ${ctx.topic}?"\n2. Groups of three examine the available examples/data on "${c0}" and hunt for a pattern.\n3. Each group writes its **conjecture** — the rule as they think it works — on chart paper.\n4. Post the conjectures side by side. No verdict yet.`,
    guidedPractice: `(${phaseMinutes(ctx, 0.22)}) – Testing the conjectures:\n\n• Do not explain the rule. Press on the conjectures: "What is your evidence?" "Does it hold for this case too?"\n• Offer one case built to break a common conjecture, and let the group revise it themselves.\n• Once the class settles on a wording, write it up and attach the formal term (${term(ctx)}) — naming comes last, not first.`,
    independentPractice: `(${phaseMinutes(ctx, 0.18)}) – Test your conclusion on a new case:\n\n• Each student works alone on a case that was not discussed.\n• They write: did our rule hold? If not, what condition was missing?\n• "It did not hold" is a fully acceptable answer when the reasoning is sound.`,
    assessment: `The measure is the quality of the reasoning, not the speed of reaching the rule.\nFormative: sort the groups' conjectures — grounded in a pattern in the data, in prior recall, or in unsupported guessing.\nSummative: the new-case sheet — did the student apply the rule, or interrogate it?\nExit ticket: "What evidence changed my mind today?"`,
    differentiation: `Support: narrow the investigation question, give a smaller ordered data set and a sentence stem for the conjecture.\nStretch: hand them a case designed to break the rule and ask them to state the condition that rescues it.\nThe principle: everyone investigates — differentiate the narrowness of the question and the amount of data, never who is allowed to think.`,
  };
}

function collabCardsEn(ctx: LessonStyleContext): string {
  const cs = concepts(ctx, 4);
  return cs.length >= 2
    ? cs.map((c, i) => `   Card ${i + 1}: "${c}"`).join('\n')
    : `   Card 1: define ${ctx.topic} with an example\n   Card 2: the steps to apply it\n   Card 3: a common error and how to avoid it\n   Card 4: link it to a real situation`;
}

function collaborativeEn(ctx: LessonStyleContext): LessonStyleBlueprint {
  const cards = collabCardsEn(ctx);
  return {
    materials: ['Four different task cards per group (numbered 1–4)', 'One answer board per group', 'Coloured markers and tape', 'Number draw for random accountability', 'Short individual assessment sheet'],
    mainActivity: `(${phaseMinutes(ctx, 0.3)}) – Collaborative learning, groups of 3-4${fromDoc(ctx)}:\n\n1. Each group takes four **different** task cards, one per member:\n${cards}\n2. Each member masters their card, then teaches it to the group (90 seconds each).\n3. The group writes one complete answer on its board — an answer missing a part is not accepted.\n4. Two or three groups present; the teacher summarises and corrects.`,
    guidedPractice: `(${phaseMinutes(ctx, 0.22)}) – Group-to-group critique:\n\n• Groups swap boards in pairs and write on a separate sheet: one genuine strength, one genuine question.\n• Each group answers the other's question in front of the class, in 60 seconds.\n• Your job here is to run the exchange, not to supply the answer: "Did their reply convince you? Why?"`,
    independentPractice: `(${phaseMinutes(ctx, 0.18)}) – Individual accountability:\n\n• Only now does each student work alone and in silence, on a short sheet covering **all four** cards — not just their own.\n• This is the step that separates who learned from who leaned on the group, and it is part of collaborative learning rather than a departure from it.\n• Draw a number: that student reports the group's whole answer aloud.`,
    assessment: `Grade the group on the sheet of the student whose number was drawn, not on its strongest member.\nFormative: scan the boards for a card that is consistently weak — that is the one to re-teach to the whole class.\nParticipation note: record who taught and who only listened, and act on it in the next card allocation.`,
    differentiation: `Hand out the cards deliberately, not at random: the shortest card to a student who needs support — they still own a real part their group depends on.\nStretch: the card requiring two concepts to be linked, or writing an exam question covering all four cards at once.\nThe principle: interdependence means every member holds an indispensable part — not one working while three watch.`,
  };
}

// ─── Blends ──────────────────────────────────────────────────────────────────

/** «From conjecture to rule»: the teacher consolidates what the groups explored, then a shared example. */
function discoverConsolidateGuided(ctx: LessonStyleContext): string {
  const minutes = phaseMinutes(ctx, 0.22);
  if (ctx.lang === 'ar') {
    return `(${minutes}) – من التخمين إلى القاعدة:\n\n• سأعرض تخمينات المجموعات جنبًا إلى جنب وأسأل: «ما الذي يتفق فيه تخمينان؟ وأين يختلفان؟»\n• وسأقدّم حالة واحدة مصمّمة لتكسر تخمينًا شائعًا، وأدع المجموعة تعدّله بنفسها.\n• بعد أن يستقر الصف على صياغة، سأكتبها على السبورة وأسمّيها بالمصطلح (${term(ctx)}) — فالتسمية تأتي بعد الاستكشاف لا قبله.\n• ثم نحلّ معًا مثالًا واحدًا بهذه الصياغة، والطلبة يوجّهون كل خطوة: «ماذا نفعل أولًا؟ ولماذا هذه الخطوة صحيحة؟»\n• وسأصحّح المفاهيم الخاطئة فور ظهورها.`;
  }
  return `(${minutes}) – From conjecture to rule:\n\n• Post the groups' conjectures side by side and ask: "What do two of these agree on? Where do they differ?"\n• Offer one case built to break a common conjecture, and let the group revise it themselves.\n• Once the class settles on a wording, write it up and attach the formal term (${term(ctx)}) — naming comes after the exploring, not before.\n• Work one shared example with that wording, students directing each step: "What do we do first? Why is that step legal?"\n• Correct misconceptions the moment they surface.`;
}

/** Groups work on what was just taught, then critique each other's boards. */
function teachCollaborateGuided(ctx: LessonStyleContext): string {
  const minutes = phaseMinutes(ctx, 0.22);
  if (ctx.lang === 'ar') {
    return `(${minutes}) – تعلّم تعاوني بعد الشرح (مجموعات 3-4):\n\n1. سأوزّع على كل مجموعة أربع بطاقات مهمة **مختلفة** حول ما شرحناه للتو، بطاقة لكل فرد:\n${collabCardsAr(ctx)}\n2. يتقن كل فرد بطاقته ثم يشرحها لمجموعته (60 ثانية لكل فرد).\n3. تكتب المجموعة إجابة واحدة كاملة على اللوح — ولن أقبل إجابة ينقصها جزء.\n4. تتبادل كل مجموعتين لوحيهما وتكتبان على ورقة منفصلة: نقطة قوية واحدة، وسؤالًا واحدًا حقيقيًا، وتردّ كل مجموعة على سؤال الأخرى أمام الصف.\n5. دوري هنا إدارة الحوار لا تقديم الإجابة، وسأسأل: «هل أقنعك ردّهم؟ لماذا؟»`;
  }
  return `(${minutes}) – Collaborative learning after the explanation (groups of 3-4):\n\n1. Give each group four **different** task cards on what was just taught, one per member:\n${collabCardsEn(ctx)}\n2. Each member masters their card, then teaches it to the group (60 seconds each).\n3. The group writes one complete answer on its board — an answer missing a part is not accepted.\n4. Groups swap boards in pairs and write on a separate sheet one genuine strength and one genuine question; each group answers the other's question in front of the class.\n5. Your job here is to run the exchange, not to supply the answer: "Did their reply convince you? Why?"`;
}

const unique = (xs: string[]): string[] => [...new Set(xs)];

/**
 * A blend runs one style, then the other. Main activity is the first style's;
 * independent practice, assessment and differentiation are the second's (the
 * style that owns the independent phase owns how it is judged); the guided
 * phase is written for the blend, because it is where the hand-over happens.
 *
 * Built from variant 0 on purpose: variant 1 of collaborative is «one rich
 * task, fixed roles», which has no four cards for this blend to lean on.
 */
function blend(id: LessonBlendId, ctx: LessonStyleContext): LessonStyleBlueprint {
  const base: LessonStyleContext = { ...ctx, variant: 0 };
  const [first, second] = BLEND_SEQUENCE[id];
  const a = buildLessonStyleBlueprint(first, base);
  const b = buildLessonStyleBlueprint(second, base);
  return forKind({
    materials: unique([...a.materials, ...b.materials]),
    mainActivity: a.mainActivity,
    guidedPractice: id === 'discover-consolidate' ? discoverConsolidateGuided(base) : teachCollaborateGuided(base),
    independentPractice: b.independentPractice,
    assessment: b.assessment,
    differentiation: b.differentiation,
  }, ctx);
}

// ─── Registry ────────────────────────────────────────────────────────────────

const BUILDERS: Record<LessonStyleId, Record<Lang, (ctx: LessonStyleContext) => LessonStyleBlueprint>> = {
  direct: { ar: directAr, en: directEn },
  inquiry: { ar: inquiryAr, en: inquiryEn },
  collaborative: { ar: collaborativeAr, en: collaborativeEn },
};

/** The alternatives, per language and style (the kinds with their own direct plan are in `nativeDirectVariant1[En]`). */
const VARIANT_1: Record<Lang, Record<LessonStyleId, (ctx: LessonStyleContext) => LessonStyleBlueprint>> = {
  ar: { direct: directAr1, inquiry: inquiryAr1, collaborative: collaborativeAr1 },
  en: { direct: directEn1, inquiry: inquiryEn1, collaborative: collaborativeEn1 },
};

/**
 * Phases for one teaching style, or for one of the two blends.
 *
 * Unknown styles fall back to `direct` rather than throwing — with live AI a
 * request can name a style the picker never offered, and direct instruction is
 * the safe default.
 */
export function buildLessonStyleBlueprint(
  style: string,
  ctx: LessonStyleContext,
): LessonStyleBlueprint {
  if (isLessonBlendId(style)) return blend(style, ctx);
  const key: LessonStyleId = isLessonStyleId(style) ? style : 'direct';
  // The alternative wording a regenerate may ask for, in either language.
  // Variant 0 (what every first generation gets) never reaches it.
  const alternative = ctx.variant === 1;
  // Direct instruction is the routine each subject is actually taught with:
  // mathematics keeps its worked examples, every other kind gets its own.
  if (key === 'direct') {
    const native = alternative
      ? (ctx.lang === 'ar' ? nativeDirectVariant1(ctx) : nativeDirectVariant1En(ctx))
      : nativeDirectBlueprint(ctx);
    if (native) return native;
  }
  const build = alternative ? VARIANT_1[ctx.lang][key] : BUILDERS[key][ctx.lang];
  return forKind(build(ctx), ctx);
}
