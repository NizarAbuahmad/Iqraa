/**
 * Per-format activity blueprints.
 *
 * The Activity generator used to build one template and swap a single noun
 * into it, so all five activity types came back byte-identical apart from the
 * title suffix and the group-size label — «لعبة تعليمية» had no rules, no
 * scoring and no win condition, and an `individual` activity still told the
 * teacher to «قسّم الطلبة حسب فردي» and assign roles inside each group.
 *
 * Each format now has its own steps, materials, tips, differentiation and
 * assessment, built around what the format is actually for:
 *
 * | Format       | Structure it exists to create                              |
 * | ------------ | ---------------------------------------------------------- |
 * | `individual` | silent retrieval → worked example → fading → self-explanation |
 * | `group`      | jigsaw: each member owns a part, plus random accountability |
 * | `discussion` | a contestable claim, think-pair-share, re-vote              |
 * | `hands-on`   | measure/construct a physical artefact, then reconcile it    |
 * | `game`       | explicit rules, rounds, scoring, a win condition            |
 * | `warmup`     | short prior-knowledge retrieval, not a compressed lesson    |
 * | `debate`, `role-play`, `presentation` | the speaking formats — see their section below |
 * | `peer-teaching` | pairs teach each other, proved by the partner alone — see its section |
 * | `think-pair-share` | three think → pair → share cycles on rising questions — see its section |
 *
 * `activityBlueprintIds` is the contract `generators.ts` and
 * `activityBlueprints.test.ts` share: every id here must produce a distinct
 * body, which the test asserts field by field.
 */
import type { ActivityStep } from './AIService.ts';
import type { KBLesson } from '../knowledgeBase.ts';
import type { Lang, PracticeWQ } from './mathPractice.ts';
import { arMinutes } from './lessonPlanTypes.ts';
import { sameKind, stemFrame } from '@workspace/math-practice';

export const ACTIVITY_BLUEPRINT_IDS = [
  'individual', 'group', 'discussion', 'hands-on', 'game', 'warmup',
  'debate', 'role-play', 'presentation', 'peer-teaching', 'think-pair-share',
  'press-conference', 'gallery-walk', 'fishbowl', 'numbered-heads', 'reciprocal', 'jigsaw', 'inside-outside', 'solution-chain', 'say-it-back',
] as const;

export type ActivityBlueprintId = typeof ACTIVITY_BLUEPRINT_IDS[number];

export interface ActivityBlueprintContext {
  topic: string;
  lang: Lang;
  /**
   * Whether this is a MATHS lesson specifically.
   *
   * Narrowed 2026-09-16. It used to mean both "maths" and "there are concrete
   * items", which were the same thing while maths was the only bank. Now that
   * chemistry has one, every step that only needs an item with a known answer
   * reads `practice` directly, and this flag is left where the instruction is
   * genuinely geometric — `manipulativeTask` tells students to draw the figure
   * to scale and measure it with a protractor, which is not something to ask
   * of a molar-mass problem. Chemistry takes the build-a-model branch there
   * instead, which is the right one for it anyway.
   */
  math: boolean;
  /**
   * Concrete items already drawn for this activity, from whichever bank the
   * subject has. Empty for a subject with no bank, which is what every step
   * below branches on.
   */
  practice: PracticeWQ[];
  /** The grounded lesson, when the topic resolved to one. */
  kb: KBLesson | null;
  /**
   * The lesson's subject — the catalog id when the lesson resolved to a book,
   * else the caller's subject name. Only the hands-on format reads it, to
   * decide what students build and what they check it against.
   */
  subject?: string;
  /**
   * Which version of the activity this is. 0 — or absent — is the first, and
   * is what every generation produced before Regenerate existed here. A
   * regeneration asks for the next one.
   *
   * Maths and chemistry vary by themselves, because their items are drawn at
   * random from a bank. Every other subject has no bank and nothing here was
   * random, so «إعادة التوليد» returned a byte-identical activity. The
   * variation therefore has to come from the slots a blueprint fills from the
   * lesson: which key concepts lead, and which of a few wordings the retrieval
   * prompt, the claim, the game questions, the jigsaw parts and the hands-on
   * challenge use. Index 0 of every pool is the original text.
   */
  variant?: number;
  /** Total minutes the steps must sum to exactly. */
  duration: number;
  /**
   * What the teacher typed as the activity's objective, if anything. Only the
   * discussion format reads it: a question in it becomes the discussion's
   * question (`teacherQuestion`). The live prompt already received it; the
   * offline path ignored it, so a failed call handed the teacher a discussion
   * that never mentioned the question she had written (2026-11-20).
   */
  objective?: string;
}

/**
 * The question in a teacher's objective, if it asks one: the clause that ends
 * in «؟» / "?", without whatever precedes it up to a colon or sentence break.
 * «يعبّر الطالب عن رأيه: لو كنت وزير التربية ليوم واحد، ماذا تغيّر؟» → «لو كنت
 * وزير التربية ليوم واحد، ماذا تغيّر؟». Null when there is no real question.
 */
export function teacherQuestion(objective?: string): string | null {
  const m = objective?.match(/[^.!:؛;\n]*[؟?]/);
  const q = m?.[0].trim() ?? '';
  return q.replace(/[؟?]/g, '').trim().length >= 8 ? q : null;
}

export interface ActivityBlueprint {
  /** Title suffix — the part after the topic. */
  titleSuffix: string;
  groupSize: string;
  objective: string;
  materials: string[];
  steps: ActivityStep[];
  teacherTips: string[];
  differentiation: string;
  assessment: string;
}

// ─── Duration helpers ────────────────────────────────────────────────────────

/**
 * Split `total` minutes across `weights`, as whole minutes summing to exactly
 * `total` — or to `weights.length` when `total` is smaller than that, since a
 * step of zero minutes is not a step. Callers report the SUM as the activity's
 * duration rather than what was asked for, so the two can never disagree.
 *
 * The old generator hard-coded 5 / stepDur / stepDur / 5 with
 * `stepDur = max(5, (duration - 10) / 2)`, so a 10-minute warm-up came back
 * claiming 10 minutes while its four steps summed to 20. Anything reading
 * `totalDuration` and anything adding up `durationMin` disagreed.
 */
export function distributeMinutes(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const safeTotal = Math.max(n, Math.round(total));
  const sumW = weights.reduce((s, w) => s + w, 0) || n;
  const raw = weights.map(w => (w / sumW) * safeTotal);
  const out = raw.map(v => Math.max(1, Math.floor(v)));
  let drift = safeTotal - out.reduce((s, v) => s + v, 0);
  // Hand the remainder to the steps with the largest fractional part first,
  // and take any overshoot back off the longest steps — never below 1 minute.
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac)
    .map(x => x.i);
  let cursor = 0;
  while (drift > 0) { out[order[cursor % n]] += 1; drift -= 1; cursor += 1; }
  while (drift < 0) {
    const longest = out.indexOf(Math.max(...out));
    if (out[longest] <= 1) break;
    out[longest] -= 1; drift += 1;
  }
  return out;
}

function steps(
  titlesAndBodies: Array<[string, string]>,
  minutes: number[],
): ActivityStep[] {
  return titlesAndBodies.map(([title, description], i) => ({
    stepNumber: i + 1,
    title,
    description,
    durationMin: minutes[i],
  }));
}

// ─── Content helpers ─────────────────────────────────────────────────────────

/** A concrete item, or a topic-shaped placeholder when the bank has none. */
function item(ctx: ActivityBlueprintContext, i: number): PracticeWQ | null {
  return ctx.practice[i] ?? null;
}

/** The variant, as a safe non-negative integer. */
function variantOf(ctx: ActivityBlueprintContext): number {
  const v = Math.floor(ctx.variant ?? 0);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** `list` rotated left by `by` places — the same items, a different one first. */
function rotate<T>(list: readonly T[], by: number): T[] {
  if (list.length === 0) return [];
  const k = by % list.length;
  return [...list.slice(k), ...list.slice(0, k)];
}

/** This variant's entry from a pool whose first entry is the original text. */
function pick<T>(ctx: ActivityBlueprintContext, pool: readonly T[]): T {
  return pool[variantOf(ctx) % pool.length]!;
}

function concepts(ctx: ActivityBlueprintContext, n: number): string[] {
  const list = ctx.lang === 'ar' ? ctx.kb?.keyConceptsAr : ctx.kb?.keyConceptsEn;
  return rotate(list ?? [], variantOf(ctx)).slice(0, n);
}

function rules(ctx: ActivityBlueprintContext, n: number): string[] {
  const list = ctx.lang === 'ar' ? ctx.kb?.rulesAr : ctx.kb?.rulesEn;
  return rotate(list ?? [], variantOf(ctx)).slice(0, n);
}

/**
 * Numbered sub-tasks for the jigsaw, one per home-group member.
 *
 * Math lessons split by problem, concept lessons by key concept — either way
 * each member has to come back with something the others do not have, which
 * is the whole point of the format.
 */
function jigsawParts(ctx: ActivityBlueprintContext): string[] {
  const ar = ctx.lang === 'ar';
  // Eight parts, the first four being the original set; a variant slides the
  // window, so a regeneration hands each member of the group a different task.
  const pool = ar
    ? [
        `عرّف ${ctx.topic} بكلماتك`,
        `أعطِ مثالًا يوضّح ${ctx.topic}`,
        `اذكر خطأً شائعًا في ${ctx.topic}`,
        `اربط ${ctx.topic} بموقف حياتي`,
        `قارن ${ctx.topic} بفكرة قريبة منه، وبيّن أين يختلفان`,
        `ما الشرط الذي يجب أن يتحقق حتى تصحّ فكرة ${ctx.topic}؟`,
        `لخّص ${ctx.topic} في ثلاث جمل لزميل لم يحضر الحصة`,
        `اكتب سؤال امتحان متوقعًا عن ${ctx.topic} مع إجابته`,
      ]
    : [
        `Define ${ctx.topic} in your own words`,
        `Give a worked example of ${ctx.topic}`,
        `Name one common error in ${ctx.topic}`,
        `Link ${ctx.topic} to a real situation`,
        `Compare ${ctx.topic} with a nearby idea and say where they differ`,
        `What must be true for ${ctx.topic} to hold?`,
        `Summarise ${ctx.topic} in three sentences for a classmate who was absent`,
        `Write a likely exam question on ${ctx.topic}, with its answer`,
      ];
  const generic = rotate(pool, variantOf(ctx));
  const cs = concepts(ctx, 4);
  const base = ctx.practice.length >= 2
    ? ctx.practice.map(p => (ar ? `حلّ: ${p.text}` : `Solve: ${p.text}`))
    : cs.length >= 2
      ? cs.map(c => (ar ? `اشرح «${c}» بمثال من الكتاب` : `Explain “${c}” with a textbook example`))
      : generic;
  // The format is built for groups of four — «a number 1–4», «four task
  // cards». A lesson that yields only two or three tasks used to leave the
  // fourth member of every group with nothing, so the answer was complete
  // without them, which is exactly what the jigsaw exists to prevent.
  return [...base, ...generic.slice(base.length)].slice(0, 4);
}

/**
 * The claim the discussion argues about.
 *
 * Deliberately a *misconception stated as an assertion* — a claim that is
 * partly reasonable is what produces a real split in the room. A true
 * statement gives unanimous agreement and no discussion.
 */
function contestableClaim(ctx: ActivityBlueprintContext): string {
  const ar = ctx.lang === 'ar';
  const first = item(ctx, 0);
  if (first?.options?.length) {
    const wrong = first.options.find(o => o !== first.answer);
    if (wrong) {
      return ar
        ? `«الإجابة الصحيحة عن: ${first.text} هي ${wrong}.» — هل توافق؟`
        : `“The answer to: ${first.text} is ${wrong}.” — Do you agree?`;
    }
  }
  const rule = rules(ctx, 1)[0];
  if (rule) {
    const askAr = [
      'هل تنطبق هذه القاعدة دائمًا، أم لها شروط؟',
      'في أي حالة قد تفشل هذه القاعدة؟',
      'هل يكفي أن نحفظ هذه القاعدة لنطبّقها صحيحًا؟',
    ];
    const askEn = [
      'Does this always hold, or does it have conditions?',
      'In what case might this rule fail?',
      'Is memorising this rule enough to apply it correctly?',
    ];
    return ar ? `«${rule}» — ${pick(ctx, askAr)}` : `“${rule}” — ${pick(ctx, askEn)}`;
  }
  const concept = concepts(ctx, 1)[0] ?? ctx.topic;
  const claimsAr = [
    `«يمكن تطبيق ${concept} في كل الحالات دون استثناء.» — هل توافق؟`,
    `«يكفي أن أحفظ ${concept} حتى أتقنه، ولا حاجة لفهم سببه.» — هل توافق؟`,
    `«مثال واحد صحيح يكفي لإثبات ${concept} في كل الحالات.» — هل توافق؟`,
  ];
  const claimsEn = [
    `“${concept} can be applied in every case without exception.” — Do you agree?`,
    `“Memorising ${concept} is enough to master it — there is no need to understand why.” — Do you agree?`,
    `“One correct example is enough to prove ${concept} in every case.” — Do you agree?`,
  ];
  return ar ? pick(ctx, claimsAr) : pick(ctx, claimsEn);
}

/**
 * What a hands-on activity is built around. The format is constant — students
 * make something physical, then check it against the lesson's rule or the book
 * and account for any mismatch — but WHAT they make and check against is not.
 * It was fixed at «ruler, protractor, string; record measured vs computed»,
 * which only fits geometry.
 *
 *  - `measure`: a geometric item — draw it to scale, measure it, compute it.
 *  - `tiles`:   maths with no figure to measure — build the expression or
 *               equation from cards and check the result by the rule.
 *  - `model`:   the sciences — a particle/structure/process model, checked
 *               against the formula or the book's diagram.
 *  - `sort`:    languages, humanities and everything else — cards built from the
 *               lesson's concepts, ordered or matched on a board, checked
 *               against the book's order or definition.
 */
type HandsOnKind = 'measure' | 'tiles' | 'model' | 'sort';

const GEOMETRY = /مثلث|زاوي|زوايا|دائر|نصف قطر|محيط|مساح|متوازي|مستطيل|مربع|مضلع|قطر|ضلع|رباعي|منشور|مجسم|triangle|angle|circle|radius|perimeter|area\b|rectangle|square|polygon|diagonal|\bside\b|\bcm\b|\bmm\b|\bunits?\b|سم\b/i;
const SCIENCE_SUBJECT = /chem|physic|biolog|earth|science|كيمياء|فيزياء|أحياء|علوم/i;

function handsOnKind(ctx: ActivityBlueprintContext): HandsOnKind {
  if (ctx.math) {
    const first = item(ctx, 0);
    return first && GEOMETRY.test(first.text) ? 'measure' : 'tiles';
  }
  return SCIENCE_SUBJECT.test(ctx.subject ?? '') ? 'model' : 'sort';
}

interface HandsOnPlan {
  /** What students make (step 2). */
  task: string;
  /** What they check it against (opens step 3). */
  check: string;
  /** What the record card holds, as a clause that follows «write on the card:». */
  record: string;
  materials: string[];
  objective: string;
  tip: string;
  differentiation: string;
  assessment: string;
}

/** The lesson's own concepts, joined for a card list; the topic when the book has none. */
function conceptList(ctx: ActivityBlueprintContext, n: number): string {
  const cs = concepts(ctx, n);
  return (cs.length ? cs : [ctx.topic]).map(c => `«${c}»`).join(isArCtx(ctx) ? '، ' : ', ');
}
const isArCtx = (ctx: ActivityBlueprintContext) => ctx.lang === 'ar';

function handsOnPlan(ctx: ActivityBlueprintContext): HandsOnPlan {
  const isAr = isArCtx(ctx);
  const kind = handsOnKind(ctx);
  const first = item(ctx, 0);
  const concept = concepts(ctx, 1)[0] ?? ctx.topic;
  const T = ctx.topic;

  if (kind === 'measure' && first) {
    return isAr
      ? {
          task: `ارسم الشكل الوارد في المسألة على ورق مقوى بمقياس رسم 1 سم : 1 وحدة، ثم قصّه:\n${first.text}`,
          check: `قِس الناتج على النموذج بالمسطرة/المنقلة، ثم احسبه بالقاعدة. سجّل القيمتين والفرق بينهما (القيمة المحسوبة: ${first.answer}).`,
          record: 'القيمة المقيسة، القيمة المحسوبة، الفرق بينهما، وسببًا واحدًا محتملًا للفرق (دقة القياس؟ مقياس الرسم؟ التقريب؟)',
          materials: ['ورق مقوّى ومقص', 'مسطرة ومنقلة', 'خيط أو شريط قياس', 'أقلام تحديد وشريط لاصق', 'آلة حاسبة', 'بطاقة تسجيل القياسات لكل ثنائي'],
          objective: `أن ينتج الطالب نموذجًا ملموسًا مرتبطًا بـ${T}، وأن يقارن ما قاسه بما تعطيه القاعدة ويفسّر الفرق`,
          tip: 'الفرق بين القياس والحساب ليس خطأ الطالب — إنه محتوى الحصة. اجعل تفسير الفرق هو السؤال، لا إخفاءه.',
          differentiation: 'للمتعثرين: امنحهم شكلًا مطبوعًا جاهزًا للقص بدل الرسم من الصفر، فيبدأ عملهم من القياس مباشرة. للمتقدمين: اطلب نموذجًا ثانيًا بمقياس رسم مختلف والتحقق من أن النسبة بقيت ثابتة.',
          assessment: 'بطاقة التسجيل هي المنتج المقيَّم: دقة القياس، صحة القيمة المحسوبة، ومعقولية تفسير الفرق. النموذج نفسه دليل على المشاركة لا على الفهم — لا تكتفِ به.',
        }
      : {
          task: `Build the figure from this problem on card stock at 1 cm : 1 unit, then cut it out:\n${first.text}`,
          check: `Measure the result on your model with a ruler/protractor, then compute it with the rule. Record both values and the gap (computed value: ${first.answer}).`,
          record: 'measured value, computed value, the gap, and one plausible cause of the gap (measurement precision? scale? rounding?)',
          materials: ['Card stock and scissors', 'Ruler and protractor', 'String or tape measure', 'Markers and adhesive tape', 'Calculator', 'Measurement record card per pair'],
          objective: `Students produce a physical model tied to ${T}, then compare what they measured with what the rule predicts and account for the gap`,
          tip: 'The gap between measured and computed is not student error — it is the content of the lesson. Make explaining the gap the question rather than hiding it.',
          differentiation: 'Support: give a pre-printed figure to cut out instead of drawing from scratch, so their work starts at measuring. Stretch: require a second model at a different scale and a check that the ratio held.',
          assessment: 'The record card is the assessed product: measurement accuracy, correctness of the computed value, and plausibility of the explanation for the gap. The model itself evidences participation, not understanding — do not stop there.',
        };
  }

  if (kind === 'measure' || kind === 'tiles') {
    // `measure` without an item has nothing to measure either, so it builds too.
    return isAr
      ? {
          task: first
            ? `ابنِ المسألة ببطاقات ورقية: اقصّ بطاقة لكل حدّ أو عدد (مثل x²، x، 6) ولوّن كل نوع بلون، ثم رتّبها على لوح العمل لتمثّل:\n${first.text}`
            : `ابنِ مثالًا من درس «${concept}» ببطاقات ورقية: اقصّ بطاقة لكل حدّ أو عدد أو رمز، ولوّن كل نوع بلون، ثم رتّبها على لوح العمل.`,
          check: first
            ? `حرّك البطاقات وفق خطوات القاعدة (جمع الحدود المتشابهة، التحليل، النقل…) حتى يصل نموذجك إلى ناتجه، ثم حلّ المسألة بالقاعدة كتابةً. قارن الناتجين (ناتج القاعدة: ${first.answer}) وسجّل الفرق إن وُجد.`
            : `حرّك البطاقات وفق القاعدة في الدرس حتى يصل نموذجك إلى ناتجه، ثم حلّ المثال بالقاعدة كتابةً وقارن الناتجين وسجّل الفرق إن وُجد.`,
          record: 'ناتج النموذج، ناتج القاعدة، الفرق بينهما إن وُجد، وخطوة واحدة بدا فيها تحريك البطاقات مختلفًا عن الحل المكتوب',
          materials: ['ورق مقوّى ومقص', 'أقلام تحديد بألوان مختلفة (لون لكل نوع من الحدود)', 'لوح عمل أو ورقة كبيرة لكل ثنائي', 'شريط لاصق أو صمغ', 'آلة حاسبة للتحقق', 'بطاقة تسجيل لكل ثنائي'],
          objective: `أن يبني الطالب نموذجًا ملموسًا لمسألة في ${T}، وأن يقارن ناتجه بناتج القاعدة ويفسّر أي فرق`,
          tip: 'الفرق بين ناتج النموذج وناتج القاعدة ليس خطأ الطالب — إنه محتوى الحصة. اجعل تفسير الفرق هو السؤال، لا إخفاءه.',
          differentiation: 'للمتعثرين: امنحهم البطاقات مقصوصة جاهزة ومرقّمة بالترتيب، فيبدأ عملهم من التحريك والتحقق. للمتقدمين: اطلب منهم تغيير عدد واحد في المسألة وتوقّع كيف سيتغير النموذج قبل بنائه.',
          assessment: 'بطاقة التسجيل هي المنتج المقيَّم: صحة ناتج القاعدة، ومدى تطابق النموذج معه، ومعقولية تفسير أي فرق. النموذج نفسه دليل على المشاركة لا على الفهم — لا تكتفِ به.',
        }
      : {
          task: first
            ? `Build the problem from paper cards: cut one card per term or number (like x², x, 6) and colour each kind, then arrange them on the work board to represent:\n${first.text}`
            : `Build an example from the “${concept}” lesson from paper cards: cut one card per term, number or symbol, colour each kind, then arrange them on the work board.`,
          check: first
            ? `Move the cards by the steps of the rule (collecting like terms, factorising, transposing…) until your model reaches its result, then solve the problem by the rule in writing. Compare the two results (the rule's result: ${first.answer}) and record the gap, if any.`
            : `Move the cards by the lesson's rule until your model reaches its result, then solve the example by the rule in writing, compare the two results and record the gap, if any.`,
          record: 'the model\'s result, the rule\'s result, the gap if there is one, and one step where moving the cards looked different from the written solution',
          materials: ['Card stock and scissors', 'Markers in different colours (one colour per kind of term)', 'A work board or large sheet per pair', 'Adhesive tape or glue', 'Calculator for checking', 'Record card per pair'],
          objective: `Students build a physical model of a problem in ${T}, then compare its result with the rule's and account for any gap`,
          tip: 'A gap between the model\'s result and the rule\'s is not student error — it is the content of the lesson. Make explaining the gap the question rather than hiding it.',
          differentiation: 'Support: hand over the cards already cut and numbered in order, so their work starts at moving and checking. Stretch: have them change one number in the problem and predict how the model will change before building it.',
          assessment: 'The record card is the assessed product: correctness of the rule\'s result, how closely the model matched it, and plausibility of any explanation for a gap. The model itself evidences participation, not understanding — do not stop there.',
        };
  }

  if (kind === 'model') {
    return isAr
      ? {
          task: first
            ? `ابنِ نموذجًا ملموسًا للمادة أو الظاهرة الواردة في المسألة (كرات وعيدان، أو صلصال وأعواد أسنان، أو بطاقات، حسب المتاح) ثم استعمله في حلّ المسألة:\n${first.text}`
            : `ابنِ نموذجًا ملموسًا يمثّل «${concept}» باستخدام المواد المتاحة (كرات وعيدان، أو صلصال وأعواد أسنان، أو بطاقات، أو رسم مجسّم على ورق مقوى).`,
          check: first
            ? `استخرج من النموذج ما تطلبه المسألة (عدّ الذرات أو الروابط أو الأجزاء أو الخطوات)، ثم احسبه بالقاعدة كتابةً. قارن الناتجين (ناتج القاعدة: ${first.answer}) وسجّل الفرق إن وُجد.`
            : `اعرض النموذج وفسّر: أي جزء منه يمثّل أي عنصر في «${concept}»؟ وأين يختلف النموذج عن الواقع؟ ثم قارنه بالشكل أو التعريف في الكتاب وسجّل أي اختلاف.`,
          record: 'ما يُظهره النموذج، ما تنص عليه القاعدة أو الكتاب، موضع الاختلاف بينهما، وسببًا محتملًا له (حدود النموذج؟ تبسيط؟ خطأ في البناء؟)',
          materials: ['كرات وعيدان (أو صلصال وأعواد أسنان)', 'بطاقات ملوّنة وأقلام تحديد', 'ورق مقوّى ومقص', 'شريط لاصق', 'صفحة الكتاب المدرسي للمقارنة', 'بطاقة تسجيل لكل ثنائي'],
          objective: `أن يبني الطالب نموذجًا ملموسًا مرتبطًا بـ${T}، وأن يقارنه بما تنص عليه القاعدة أو الكتاب ويفسّر أي اختلاف`,
          tip: 'اختلاف النموذج عن القاعدة ليس خطأ الطالب — إنه محتوى الحصة، فكل نموذج يبسّط الواقع. اجعل تفسير الاختلاف هو السؤال.',
          differentiation: 'للمتعثرين: امنحهم نصف النموذج مبنيًا ليكملوه، فيبدأ عملهم من المقارنة. للمتقدمين: اطلب منهم تغيير شيء واحد في النموذج (ذرة، رابطة، عنصر) وتوقّع أثر ذلك قبل التحقق.',
          assessment: 'بطاقة التسجيل هي المنتج المقيَّم: صحة ما يُظهره النموذج، ودقة المقارنة بالقاعدة أو الكتاب، ومعقولية تفسير الاختلاف. النموذج نفسه دليل على المشاركة لا على الفهم — لا تكتفِ به.',
        }
      : {
          task: first
            ? `Build a physical model of the substance or phenomenon in the problem (balls and sticks, clay and toothpicks, or cards — whatever is to hand), then use it to solve the problem:\n${first.text}`
            : `Build a physical model of “${concept}” from the available materials (balls and sticks, clay and toothpicks, cards, or a card-stock construction).`,
          check: first
            ? `Read from the model what the problem asks for (count atoms, bonds, parts or steps), then compute it by the rule in writing. Compare the two results (the rule's result: ${first.answer}) and record the gap, if any.`
            : `Present the model and explain: which part represents which element of “${concept}”, and where does the model differ from reality? Then compare it with the diagram or definition in the textbook and record any difference.`,
          record: 'what the model shows, what the rule or textbook says, where they differ, and one plausible reason (limits of the model? simplification? a building error?)',
          materials: ['Balls and sticks (or clay and toothpicks)', 'Coloured cards and markers', 'Card stock and scissors', 'Adhesive tape', 'The textbook page, for comparing', 'Record card per pair'],
          objective: `Students build a physical model tied to ${T}, then compare it with what the rule or textbook says and account for any difference`,
          tip: 'A model that differs from the rule is not student error — it is the content of the lesson, because every model simplifies reality. Make explaining the difference the question.',
          differentiation: 'Support: hand over a half-built model to finish, so their work starts at comparing. Stretch: have them change one thing in the model (an atom, a bond, a component) and predict the effect before checking.',
          assessment: 'The record card is the assessed product: correctness of what the model shows, accuracy of the comparison with the rule or textbook, and plausibility of the explanation for any difference. The model itself evidences participation, not understanding — do not stop there.',
        };
  }

  // sort — languages, humanities, and any subject without a measurable or a model.
  return isAr
    ? {
        task: `حوّلوا ${conceptList(ctx, 5)} من درس «${T}» إلى بطاقات: على كل بطاقة مفهوم أو حدث أو جملة أو مثال من الدرس. ثم رتّبوها ماديًا على لوح الورق المقوى بالطريقة التي يناسبها الدرس (تسلسل زمني، أو خريطة مفاهيم تربطها أسهم ورقية، أو مطابقة مفهوم بمثاله).`,
        check: 'افتحوا الآن صفحة الكتاب وقارنوا ترتيبكم بما فيه: أين اتفقتم وأين اختلفتم؟ لكل بطاقة وضعتموها في غير موضعها اكتبوا السبب.',
        record: 'ترتيبنا، ترتيب الكتاب، البطاقات التي اختلف موضعها، وسببًا لكل اختلاف',
        materials: ['ورق مقوّى ومقص', 'أقلام تحديد ملوّنة', 'ورق لاصق ملوّن وشريط لاصق', 'ورقة كبيرة أو لوح لكل ثنائي لتعليق البطاقات', 'أسهم ورقية لربط المفاهيم', 'صفحة الكتاب المدرسي للمقارنة', 'بطاقة تسجيل لكل ثنائي'],
        objective: `أن ينتج الطالب بطاقات مرتّبة ماديًا تمثّل ${T}، وأن يقارن ترتيبه بما في الكتاب ويفسّر أي اختلاف`,
        tip: 'اختلاف ترتيب الطلبة عن الكتاب ليس خطأً بالضرورة — اسأل عن السبب أولًا؛ كثيرًا ما يكشف فهمًا بديلًا يستحق النقاش.',
        differentiation: 'للمتعثرين: امنحهم البطاقات مكتوبة جاهزة ليركّزوا على الترتيب. للمتقدمين: اطلب منهم إضافة بطاقتين من عندهم تُكمل الصورة، وتبرير موضعهما.',
        assessment: 'بطاقة التسجيل هي المنتج المقيَّم: دقة المقارنة بالكتاب، ومعقولية تفسير كل اختلاف. اللوح نفسه دليل على المشاركة لا على الفهم — لا تكتفِ به.',
      }
    : {
        task: `Turn ${conceptList(ctx, 5)} from the “${T}” lesson into cards: one concept, event, sentence or example from the lesson on each card. Then arrange them physically on the card-stock board in the way the lesson calls for (a timeline, a concept map joined with paper arrows, or matching each concept to its example).`,
        check: 'Now open the textbook page and compare your arrangement with it: where did you agree, and where did you differ? For every card you placed somewhere else, write down why.',
        record: 'our arrangement, the textbook\'s arrangement, the cards whose place differed, and a reason for each difference',
        materials: ['Card stock and scissors', 'Coloured markers', 'Coloured sticky notes and adhesive tape', 'A large sheet or board per pair to arrange the cards on', 'Paper arrows for linking concepts', 'The textbook page, for comparing', 'Record card per pair'],
        objective: `Students produce physically arranged cards representing ${T}, then compare their arrangement with the textbook and account for any difference`,
        tip: 'A pair arranging differently from the textbook is not necessarily wrong — ask why first; it often exposes an alternative understanding worth discussing.',
        differentiation: 'Support: hand over the cards already written, so they can concentrate on arranging. Stretch: have them add two cards of their own that complete the picture, and justify where they go.',
        assessment: 'The record card is the assessed product: accuracy of the comparison with the textbook and plausibility of the reason for each difference. The board itself evidences participation, not understanding — do not stop there.',
      };
}

/** Question deck for the game, with the point value attached to each round. */
function gameQuestions(ctx: ActivityBlueprintContext): string[] {
  const ar = ctx.lang === 'ar';
  if (ctx.practice.length) {
    return ctx.practice.map(p => `${p.text}   ← (${ar ? 'الإجابة' : 'answer'}: ${p.answer})`);
  }
  const cs = concepts(ctx, 3);
  if (cs.length) {
    // One wording per variant for every concept, so a regeneration both leads
    // with different concepts (see `concepts`) and asks about them differently.
    const askAr = [
      (c: string) => `ما المقصود بـ«${c}»؟ وأعطِ مثالًا.`,
      (c: string) => `اشرح «${c}» بكلماتك مع مثال من عندك.`,
      (c: string) => `أين يخطئ الطلبة عادةً في «${c}»؟ ولماذا؟`,
      (c: string) => `ما علاقة «${c}» بموضوع ${ctx.topic}؟`,
    ];
    const askEn = [
      (c: string) => `What is “${c}”? Give an example.`,
      (c: string) => `Explain “${c}” in your own words, with an example of your own.`,
      (c: string) => `Where do students usually go wrong with “${c}”, and why?`,
      (c: string) => `How does “${c}” relate to ${ctx.topic}?`,
    ];
    const ask = ar ? pick(ctx, askAr) : pick(ctx, askEn);
    return cs.map(ask);
  }
  const pool = ar
    ? [
        `عرّف ${ctx.topic}`, `أعطِ مثالًا على ${ctx.topic}`, `ما الخطأ الشائع في ${ctx.topic}؟`,
        `ما الفرق بين ${ctx.topic} وفكرة قريبة منه؟`, `متى لا تصحّ فكرة ${ctx.topic}؟`, `اشرح ${ctx.topic} لطالب أصغر منك سنًّا.`,
      ]
    : [
        `Define ${ctx.topic}`, `Give an example of ${ctx.topic}`, `What is a common error in ${ctx.topic}?`,
        `How does ${ctx.topic} differ from a nearby idea?`, `When does ${ctx.topic} not hold?`, `Explain ${ctx.topic} to a younger student.`,
      ];
  return rotate(pool, variantOf(ctx)).slice(0, 3);
}

/** The prior-knowledge prompt a warm-up retrieves — never today's new content. */
function priorRecallPrompt(ctx: ActivityBlueprintContext): string {
  const ar = ctx.lang === 'ar';
  const objectives = ctx.kb?.objectives ?? [];
  const prior = objectives.length ? objectives[variantOf(ctx) % objectives.length] : undefined;
  if (prior) {
    return pick(ctx, ar
      ? [
          `اكتب من ذاكرتك — الدفاتر مغلقة — ما تتذكره عن: ${prior}`,
          `دوّن بصمت — الدفاتر مغلقة — كل ما تعرفه عن: ${prior}`,
          `أجب كتابةً من الذاكرة دون النظر في الكتاب: ماذا تتذكر عن: ${prior}`,
        ]
      : [
          `From memory, notebooks closed — write what you recall about: ${prior}`,
          `Silently jot down, notebooks closed, everything you know about: ${prior}`,
          `Answer in writing from memory, without looking at the book: what do you recall about: ${prior}`,
        ]);
  }
  return pick(ctx, ar
    ? [
        `اكتب من ذاكرتك — الدفاتر مغلقة — كل ما تتذكره عن ${ctx.topic} من الحصة السابقة (3 نقاط).`,
        `دوّن بصمت — الدفاتر مغلقة — ثلاث أفكار تتذكرها عن ${ctx.topic} من الحصة السابقة.`,
        `أجب كتابةً من الذاكرة: ما أهم ما تعلّمته عن ${ctx.topic} في الحصة السابقة؟ (3 نقاط).`,
      ]
    : [
        `From memory, notebooks closed — write everything you recall about ${ctx.topic} from last lesson (3 points).`,
        `Silently jot down, notebooks closed, three ideas you remember about ${ctx.topic} from last lesson.`,
        `Answer in writing from memory: what was the most important thing you learned about ${ctx.topic} last lesson? (3 points).`,
      ]);
}

// ─── Blueprints ──────────────────────────────────────────────────────────────

function individualAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b, c] = [item(ctx, 0), item(ctx, 1), item(ctx, 2)];
  const mins = distributeMinutes(ctx.duration, [1.2, 1.8, 3, 1.3]);
  const workedBody = a
    ? `اعرض هذا المثال **محلولًا بالكامل** على السبورة. لا يحلّه الطالب — بل يدرسه:\n${a.text}\nالحل خطوة بخطوة، ثم الناتج: ${a.answer}\nيكتب كل طالب بجانب كل خطوة: «لماذا هذه الخطوة؟» بجملة واحدة.`
    : `اعرض شرحًا نموذجيًا مكتملًا لـ«${concepts(ctx, 1)[0] ?? ctx.topic}» (من الكتاب أو من إعدادك). يدرسه الطالب صامتًا ويضع خطًا تحت الجملة التي يعتبرها مفتاح الفكرة، ثم يكتب سبب اختياره.`;
  const fadingBody = b
    ? `يعمل كل طالب بمفرده وبصمت:\n1) أكمل الحل الناقص: ${b.text} — الخطوة الأولى مكتوبة لك على الورقة، أكمل الباقي.\n2) حلّ كاملًا بلا مساعدة: ${c?.text ?? b.text}\n(للمعلم — الإجابات: ${b.answer}${c ? ` ؛ ${c.answer}` : ''})`
    : `يعمل كل طالب بمفرده وبصمت على ورقة العمل: السؤال الأول نصفه محلول (أكمله)، والثاني من دون أي مساعدة. لا نقاش ولا رفع أيدٍ خلال هذه الفترة.`;
  return {
    titleSuffix: 'عمل فردي',
    groupSize: 'فردي — كل طالب بمفرده',
    objective: ctx.practice.length
      ? `أن يحلّ كل طالب مسائل ${ctx.topic} بمفرده وأن يبرّر خطوة واحدة من حله كتابيًا`
      : `أن يستحضر كل طالب مفاهيم ${ctx.topic} من ذاكرته ويشرحها بكلماته كتابيًا`,
    materials: ['دفتر الطالب', 'ورقة الاسترجاع (فارغة)', 'بطاقة المثال المحلول لكل طالب', 'ورقة عمل فردية متدرجة'],
    steps: steps([
      ['استرجاع صامت', `الدفاتر مغلقة. ${priorRecallPrompt(ctx)}\nلا تصحّح ولا تعلّق الآن — الهدف هو محاولة الاستحضار نفسها، وهي ما يثبّت المعلومة.`],
      ['دراسة مثال محلول', workedBody],
      ['تدرّب بتدرّج', fadingBody],
      ['اشرح لنفسك', `على ظهر الورقة يجيب كل طالب بجملتين: «ما أول خطوة قمت بها ولماذا كانت صحيحة؟» ثم «أين كدت أخطئ؟».\nتُجمع الأوراق — هذا هو غلق الدرس.`],
    ], mins),
    teacherTips: [
      'الصمت هنا جزء من النشاط لا خلل فيه: امنع النقاش ورفع الأيدي في خطوتَي 1 و3 حتى ينتهي الوقت.',
      'لا تعطِ الإجابة لطالب متوقف — أعده إلى المثال المحلول في خطوة 2 وأشر إلى الخطوة المقابلة.',
      'تجوّل بورقة فارغة وسجّل أسماء من توقّف وعند أي خطوة؛ هذه قائمة الدعم للحصة القادمة.',
    ],
    differentiation: 'للمتعثرين: امنحهم نسخة يظهر فيها نصف الحل في السؤال الثاني أيضًا (تلاشٍ أبطأ). للمتقدمين: احذف المثال المحلول واطلب منهم بدلًا منه كتابة مثال محلول من عندهم لزميل.',
    assessment: ctx.practice.length
      ? `ورقة الاسترجاع + ورقة التدرّج المصحّحة فرديًا. الإجابات المرجعية: ${ctx.practice.map(p => p.answer).join(' ؛ ') || '—'}. ما يهمّ في غلق الدرس هو جودة التبرير لا صحة الناتج وحده.`
      : 'ورقة الاسترجاع (كم نقطة استحضرها الطالب دون الدفتر) + جملتا التبرير في غلق الدرس.',
  };
}

function groupAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const parts = jigsawParts(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 2.5, 2.5, 1.2]);
  return {
    titleSuffix: 'تعلّم تعاوني (جيقسو)',
    groupSize: 'مجموعات أساسية من 4 طلبة + مجموعات خبراء',
    objective: `أن تنتج كل مجموعة إجابة عن ${ctx.topic} لا تكتمل إلا بمساهمة كل فرد فيها`,
    materials: [
      'أربع بطاقات مهمة مختلفة لكل مجموعة (مرقّمة 1–4)',
      'أوراق مجموعات الخبراء',
      'لوح إجابة واحد لكل مجموعة أساسية',
      'كيس أرقام للمساءلة العشوائية',
    ],
    steps: steps([
      ['توزيع الأدوار والمهام', `قسّم الصف إلى مجموعات أساسية من 4. يأخذ كل فرد رقمًا (1–4) ومعه **مهمة مختلفة عن زملائه**:\n${parts.slice(0, 4).map((p, i) => `${i + 1}. ${p}`).join('\n')}\nأعلن الآن: لوح المجموعة لن يكتمل إن غاب أي جزء.`],
      ['مجموعات الخبراء', 'يترك الطلبة مجموعاتهم الأساسية ويجتمع كل أصحاب الرقم نفسه معًا (كل أصحاب الرقم 1 في مجموعة، وهكذا). يتقنون مهمتهم المشتركة ويتفقون على أفضل طريقة لشرحها — لا على نسخها.'],
      ['العودة والتركيب', 'يعود كل خبير إلى مجموعته الأساسية ويشرح جزءه لزملائه (90 ثانية لكل فرد، بالترتيب). تكتب المجموعة الإجابة الكاملة على اللوح — ولا تُقبل إجابة ينقصها جزء.'],
      ['مساءلة فردية عشوائية', 'اسحب رقمًا من الكيس ثم اسم مجموعة: الطالب صاحب هذا الرقم — وليس مقرّر المجموعة — هو من يعرض إجابة مجموعته كاملة. كرّرها مع 3 مجموعات.'],
    ], mins),
    teacherTips: [
      'المساءلة العشوائية في الخطوة الأخيرة هي ما يجعل الاعتماد المتبادل حقيقيًا؛ إن ألغيتها عاد النشاط طالبًا واحدًا يعمل وثلاثة يشاهدون.',
      'في مرحلة الخبراء تدخّل لتصحيح الفهم فورًا — الخبير الذي يفهم خطأً سينقل الخطأ إلى ثلاثة آخرين.',
      'اضبط مؤقتًا مرئيًا لكل مرحلة؛ أكثر ما يفشل الجيقسو هو تأخّر العودة من مجموعات الخبراء.',
    ],
    differentiation: 'وزّع البطاقات بقصد لا عشوائيًا: البطاقة الأقصر للطالب الذي يحتاج دعمًا (يظل مسؤولًا عن جزء حقيقي)، والبطاقة التي تتطلب ربطًا بين مفهومين للمتقدم. للمجموعات التي تنهي مبكرًا: اطلب منهم صياغة سؤال امتحان واحد يغطي الأجزاء الأربعة معًا.',
    assessment: `تُقيَّم المجموعة بإجابة الفرد الذي سُحب رقمه، لا بأفضل أفرادها. راجع ألواح المجموعات بحثًا عن جزء ناقص أو ضعيف باستمرار — هذا هو الجزء الذي يحتاج إعادة شرح للصف كله.${ctx.practice.length ? ` الإجابات: ${ctx.practice.map(p => p.answer).join(' ؛ ')}` : ''}`,
  };
}

function discussionAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const mins = distributeMinutes(ctx.duration, [1, 1.2, 3.4, 1.4]);
  const question = teacherQuestion(ctx.objective);
  if (question) return discussionQuestionAr(ctx, question, mins);
  // The claim carries its own «…» and its «— هل توافق؟»; the step quotes it as is.
  const claim = contestableClaim(ctx);
  return {
    titleSuffix: 'نقاش صفّي',
    groupSize: 'الصف كامل، مع مرحلة ثنائية',
    objective: `أن يبني الطالب موقفًا مبرّرًا من ادعاء حول ${ctx.topic}، وأن يغيّره أو يثبّته بناءً على حجة زميله`,
    materials: [
      'بطاقتان لكل طالب: «أوافق» / «لا أوافق»',
      'الادعاء مكتوبًا على السبورة أو معروضًا',
      'سبورة لتسجيل الحجج (عمودان)',
      'ورقة صغيرة لتدوين التبرير',
    ],
    steps: steps([
      ['اعرض الادعاء وصوّتوا', `اكتب هذا الادعاء على السبورة واتركه ظاهرًا طوال الحصة:\n${claim}\nتصويت أول برفع البطاقات — سجّل العدد في زاوية السبورة. لا تعلّق ولا تلمّح إلى الإجابة.`],
      ['فكّر بمفردك', `${arMinutes(mins[1]!)} صمتًا تامًا. يكتب كل طالب على ورقته: موقفي (أوافق / لا أوافق) + **سبب واحد**. لا يتكلم أحد بعد — من يتكلم مبكرًا يسرق تفكير من حوله.`],
      ['ناقش: ثنائي ثم الصف', `ثنائيات أولًا (دقيقتان): كل طالب يعرض سببه، ثم يعيد صياغة سبب زميله قبل الردّ عليه.\nثم نقاش صفّي تديره بهذه العبارات — لا بالتصحيح:\n• «من يستطيع إعادة صياغة ما قاله زميله بكلماته؟»\n• «ما الدليل الذي يسند رأيك؟»\n• «هل توجد حالة واحدة يفشل فيها هذا الادعاء؟»\n• «من غيّر رأيه؟ ما الذي غيّره؟»\nسجّل الحجج في عمودين على السبورة دون أن تحكم أيها الصحيح.`],
      ['أعيدوا التصويت واحسموا', 'تصويت ثانٍ بالبطاقات. قارنه بالعدد الأول واجعل التحوّل مرئيًا للصف. عندها فقط احسم الادعاء بدقة، مع تسمية الشرط الذي كان مفقودًا فيه.'],
    ], mins),
    teacherTips: [
      'الادعاء مصمَّم ليكون معقولًا وخاطئًا جزئيًا — لو اتفق الصف كله من أول تصويت فقد سقط النشاط؛ عدّل الادعاء ليصبح أكثر إغراءً.',
      'لا تصحّح أثناء الخطوة 3 مهما كان الخطأ واضحًا. تصحيحك المبكر ينهي النقاش فورًا ويعيد الصف إلى انتظار إجابتك.',
      'انتظر 5 ثوانٍ كاملة بعد كل سؤال قبل أن تنادي على أحد؛ هذه الثواني هي ما يُدخل الطلبة الأبطأ إلى النقاش.',
    ],
    differentiation: 'للمتردّدين في الكلام: امنحهم صيغة جاهزة على بطاقة («أوافق لأن…» / «لا أوافق لأن…» / «أتفق مع زميلي لكن…»). للمتقدمين: كلّفهم بالدفاع عن الموقف المعاكس لموقفهم الأول.',
    assessment: 'ليست الإجابة الصحيحة هي المقياس بل جودة التبرير: اجمع أوراق التبرير وصنّفها إلى (سبب مبني على قاعدة / سبب مبني على مثال / سبب بلا سند). وتحوّل الأصوات بين التصويتين مؤشّر مباشر على أثر النقاش.',
  };
}

/**
 * A challenge added to the build step on a regeneration — a different thing to
 * DO with what students make, which is what changes between versions of a
 * hands-on activity when there is no bank of items to redraw. None for the
 * first version.
 */
function handsOnTwist(ctx: ActivityBlueprintContext): string {
  const v = variantOf(ctx);
  if (v === 0) return '';
  const ar = ctx.lang === 'ar';
  const pool = ar
    ? [
        'تحدٍّ إضافي: بعد البناء، يتبادل الثنائي ما أنتجه مع ثنائي مجاور، ويحدّد الثنائي الآخر موضع أي اختلاف عن القاعدة قبل أن تُفتح بطاقة التسجيل.',
        'قيد إضافي: قبل البدء، يقرّر الثنائي ما الذي سيبسّطه في ما ينتجه وما الذي لا يجوز تبسيطه، ويكتب القرارين على بطاقة التسجيل.',
        'تحدٍّ إضافي: يخفي أحد الشريكين جزءًا من الناتج، ويتوقّع الآخر ما يمثّله ذلك الجزء قبل أن يُكشف.',
        'تحدٍّ إضافي: يضيف الثنائي إلى ما أنتجه عنصرًا واحدًا فيه خطأ شائع مقصود، ثم يتبادل مع ثنائي آخر ليكتشف الخطأ.',
      ]
    : [
        'Extra challenge: after building, swap what you made with a neighbouring pair, who mark where it differs from the rule before the record card is opened.',
        'Extra constraint: before starting, the pair decide what they will simplify in what they make and what they must not, and write both decisions on the record card.',
        'Extra challenge: one partner hides a part of the product and the other predicts what that part represents before it is revealed.',
        'Extra challenge: the pair add one deliberate common error to what they made, then swap with another pair who must find it.',
      ];
  return pool[(v - 1) % pool.length]!;
}

function handsOnAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const plan = handsOnPlan(ctx);
  const twist = handsOnTwist(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 3, 2, 1.2]);
  return {
    titleSuffix: 'نشاط تطبيقي عملي',
    groupSize: 'ثنائيات — يد واحدة تبني ويد تسجّل، ثم يتبادلان',
    objective: plan.objective,
    materials: plan.materials,
    steps: steps([
      ['جهّزوا المواد ووزّعوا الدورين', 'كل ثنائي يأخذ عدّة كاملة. حدّدا من يبني أولًا ومن يسجّل — ستتبادلان الدورين في منتصف الخطوة التالية. راجع قواعد السلامة في استخدام المقص.'],
      ['ابنِ', twist ? `${plan.task}\n${twist}` : plan.task],
      ['من النموذج إلى القاعدة', `${plan.check}\nاكتبا على بطاقة التسجيل: ${plan.record}.`],
      ['اعرضوا وقارنوا', 'علّق الثنائيات نماذجها على الحائط مع بطاقات التسجيل. جولة سريعة: أي ثنائي كان نموذجه الأقرب إلى القاعدة؟ وماذا فعل مختلفًا؟ اختم بالقاعدة مكتوبة على السبورة إلى جانب أحد النماذج.'],
    ], mins),
    teacherTips: [
      plan.tip,
      'جهّز عدّتين إضافيتين: قطعة تتمزّق أو مادة تفسد ستوقف ثنائيًا بالكامل عن النشاط.',
      'صوّر ثلاثة نماذج بالهاتف قبل تفكيكها — تصلح كمرجع بصري في حصة المراجعة.',
    ],
    differentiation: plan.differentiation,
    assessment: plan.assessment,
  };
}

function gameAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const qs = gameQuestions(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 2.4, 2.6, 1.2]);
  return {
    titleSuffix: 'لعبة تعليمية تنافسية',
    groupSize: 'فرق من 4 طلبة — 5 إلى 7 فرق',
    objective: `أن يستدعي الطالب ${ctx.topic} تحت ضغط الوقت ضمن فريق، وأن يقرّر الفريق مستوى ثقته في إجابته`,
    materials: [
      'لوحة نتائج على السبورة (اسم كل فريق + عمود النقاط)',
      'مؤقت مرئي',
      'لوح صغير وقلم لكل فريق (الإجابة تُرفع، لا تُصرخ)',
      'بطاقات أسئلة الجولتين',
      'بطاقات المخاطرة (1 / 2 / 3 نقاط)',
    ],
    steps: steps([
      ['القواعد وتشكيل الفرق', `اكتب القواعد على السبورة قبل البدء:\n• الإجابة تُكتب على اللوح وتُرفع عند انتهاء المؤقت — الصراخ بالإجابة يُلغي نقطة الفريق.\n• كل أفراد الفريق يوقّعون على اللوح؛ الفريق يجيب، لا فرد فيه.\n• الجولة الأولى: كل سؤال بنقطة واحدة.\n• الجولة الثانية: الفريق يراهن 1 أو 2 أو 3 نقاط **قبل** رؤية السؤال — يربحها إن أصاب ويخسرها إن أخطأ.\n• الفائز: أعلى رصيد بعد الجولة الثانية.\nشكّل الفرق بنفسك لتكون متكافئة.`],
      ['الجولة الأولى — نقطة لكل سؤال', `أسئلة سريعة، 60 ثانية لكل سؤال، ترفع الألواح معًا:\n${qs.map((q, i) => `${i + 1}) ${q}`).join('\n')}\nحدّث لوحة النتائج بعد كل سؤال أمام الجميع — الرصيد الظاهر هو ما يبقي الفرق داخل اللعبة.`],
      ['الجولة الثانية — المخاطرة', 'يرفع كل فريق بطاقة رهانه (1 / 2 / 3) **قبل** أن تعرض السؤال. اعرض سؤالًا أصعب من أسئلة الجولة الأولى، 90 ثانية. الإجابة الصحيحة تضيف قيمة الرهان والخاطئة تطرحها. كرّرها مرتين.'],
      ['الحسم ومراجعة الأخطاء', 'أعلن الرصيد النهائي والفريق الفائز. ثم — وهذه أهم خطوة — ارجع إلى السؤال الذي أخطأت فيه أكثر الفرق، واطلب من فريق أصاب أن يشرح طريقته، ثم أعد طرح سؤال مشابه دون نقاط.'],
    ], mins),
    teacherTips: [
      'الرهان في الجولة الثانية ليس زينة: هو ما يجعل الفريق يقيس ثقته بمعرفته، وهو المعلومة الأهم لك.',
      'أعلن قاعدة «اللوح المرفوع بلا توقيع الجميع لا يُحتسب» من البداية، وإلا تحوّلت اللعبة إلى أسرع فرد في كل فريق.',
      'أوقف اللعب فور بدء الجدل حول النقاط: لوحة نتائج ظاهرة ومحدَّثة بعد كل سؤال تمنع هذا كليًا.',
      'اترك آخر 5 دقائق للمراجعة مهما تأخّر الوقت — بدونها تبقى المتعة وتضيع الفائدة.',
    ],
    differentiation: 'وزّع الفرق بحيث يضم كل فريق مستويات مختلفة. للمتعثرين: امنحهم دور «حارس اللوح» المسؤول عن كتابة الإجابة المتفق عليها بوضوح — دور حقيقي بلا ضغط الاستدعاء. للمتقدمين: اجعلهم «فريق التحكيم» في السؤال الأخير يحكمون على صحة الإجابات ويبرّرون حكمهم.',
    assessment: 'لوحة النتائج نفسها هي التقييم التكويني: السؤال الذي أسقط أكثر الفرق هو الذي يحتاج إعادة شرح، ومقدار الرهان يكشف من يعرف أنه يعرف ومن يخمّن بثقة. صوّر اللوحة قبل مسحها.',
  };
}

function warmupAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const first = item(ctx, 0);
  const mins = distributeMinutes(ctx.duration, [2, 2, 1]);
  return {
    titleSuffix: 'تهيئة واسترجاع',
    groupSize: 'فردي ثم الصف كامل',
    objective: `أن يستحضر الطالب ما يلزمه من معرفة سابقة قبل الدخول في ${ctx.topic}`,
    materials: ['ورقة صغيرة لكل طالب', 'السبورة', 'مؤقت'],
    steps: steps([
      ['استرجاع من الذاكرة', `${priorRecallPrompt(ctx)}\nالدفاتر مغلقة تمامًا. المحاولة نفسها هي المقصودة — حتى الاستحضار الناقص يقوّي التثبيت أكثر من إعادة القراءة.`],
      ['تحقّق سريع', first
        ? `سؤال واحد على السبورة، محاولة فردية:\n${first.text}\n(للمعلم — الإجابة: ${first.answer})\nامسح الصف بنظرة: كم طالبًا وصل؟ لا تصحّح فرديًا الآن.`
        : `سؤال واحد على السبورة: «${(ctx.kb?.keyTerms ?? [])[0]?.definitionAr ? `ما المصطلح الذي ينطبق عليه هذا التعريف: ${(ctx.kb!.keyTerms)[0].definitionAr}` : `اذكر مثالًا واحدًا على ${ctx.topic} وسبب اختيارك له`}»\nيكتب الجميع، وامسح الصف بنظرة قبل أن تنتقل.`],
      ['اربط بدرس اليوم', `اكتب على السبورة جملة واحدة تصل ما استرجعه الطلبة بهدف حصة اليوم: «كنّا نعرف … واليوم سنستخدمه لـ ${ctx.topic}». لا تشرح الجديد الآن — هذه تهيئة لا حصة مصغّرة.`],
    ], mins),
    teacherTips: [
      'الدفاتر مغلقة في الخطوة الأولى وإلا تحوّل الاسترجاع إلى نسخ، وأثره التعليمي يسقط بالكامل.',
      'لا تصحّح فرديًا هنا؛ التهيئة تعطيك صورة الصف لا تشخيص كل طالب.',
      'إن لم يستحضر أكثر من نصف الصف الأساسيات، عدّل خطة الحصة الآن لا بعدها.',
    ],
    differentiation: 'للمتعثرين: امنحهم بادئة جملة أو مصطلحًا واحدًا على السبورة كنقطة انطلاق. للمتقدمين: اطلب مثالًا مضادًا بدل الاسترجاع المباشر.',
    assessment: 'نظرة ماسحة على الأوراق: كم طالبًا استحضر الأساس المطلوب؟ الرقم يقرّر إن كنت ستبدأ الدرس الجديد أو تراجع 5 دقائق أولًا.',
  };
}

// ─── English ─────────────────────────────────────────────────────────────────

function individualEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b, c] = [item(ctx, 0), item(ctx, 1), item(ctx, 2)];
  const mins = distributeMinutes(ctx.duration, [1.2, 1.8, 3, 1.3]);
  const workedBody = a
    ? `Put this on the board **fully solved**. Students do not solve it — they study it:\n${a.text}\nStep-by-step working, then the result: ${a.answer}\nEach student writes one sentence beside every step: “why this step?”`
    : `Display a complete model explanation of “${concepts(ctx, 1)[0] ?? ctx.topic}” (from the textbook or your own). Students read it silently, underline the sentence they judge to be the key idea, then write why.`;
  const fadingBody = b
    ? `Everyone works alone, in silence:\n1) Complete the partial solution: ${b.text} — the first step is written for you, finish it.\n2) Solve unaided: ${c?.text ?? b.text}\n(Teacher keys: ${b.answer}${c ? ` ; ${c.answer}` : ''})`
    : 'Everyone works alone and in silence on the worksheet: the first item is half-solved (complete it), the second is unaided. No talking, no hands up during this stretch.';
  return {
    titleSuffix: 'Individual Work',
    groupSize: 'Individual — each student alone',
    objective: ctx.practice.length
      ? `Each student solves ${ctx.topic} problems unaided and justifies one step of their own working in writing`
      : `Each student retrieves ${ctx.topic} from memory and explains it in their own written words`,
    materials: ['Student notebook', 'Blank retrieval slip', 'Worked-example card per student', 'Faded individual worksheet'],
    steps: steps([
      ['Silent retrieval', `Notebooks closed. ${priorRecallPrompt(ctx)}\nDo not mark or comment yet — the attempt itself is the point, and it is what makes the knowledge stick.`],
      ['Study a worked example', workedBody],
      ['Faded practice', fadingBody],
      ['Self-explanation', 'On the back of the sheet, two sentences each: “What was my first step and why was it legal?” then “Where did I nearly go wrong?”\nCollect the sheets — this is the exit ticket.'],
    ], mins),
    teacherTips: [
      'The silence is the activity, not a failure of it: block talking and hands-up in steps 1 and 3 until time is called.',
      'Never hand a stuck student the answer — send them back to the worked example in step 2 and point at the matching step.',
      'Circulate with a blank sheet and note who stalled and at which step; that list is next lesson’s support group.',
    ],
    differentiation: 'Support: give a version where the second item is also half-solved (slower fading). Stretch: remove the worked example and ask them to author one for a classmate instead.',
    assessment: ctx.practice.length
      ? `Retrieval slip plus the individually marked faded worksheet. Keys: ${ctx.practice.map(p => p.answer).join(' ; ') || '—'}. On the exit ticket, judge the quality of the justification, not just a correct result.`
      : 'The retrieval slip (how much was recalled without the notebook) plus the two justification sentences on the exit ticket.',
  };
}

function groupEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const parts = jigsawParts(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 2.5, 2.5, 1.2]);
  return {
    titleSuffix: 'Collaborative Jigsaw',
    groupSize: 'Home groups of 4, plus expert groups',
    objective: `Each group produces one ${ctx.topic} answer that cannot be completed without every member’s part`,
    materials: [
      'Four different task cards per group (numbered 1–4)',
      'Expert-group worksheets',
      'One group answer board per home group',
      'Number draw for random accountability',
    ],
    steps: steps([
      ['Assign roles and parts', `Split the class into home groups of 4. Each member takes a number (1–4) and a **different** task from their teammates:\n${parts.slice(0, 4).map((p, i) => `${i + 1}. ${p}`).join('\n')}\nAnnounce now: the group board cannot be completed if any part is missing.`],
      ['Expert groups', 'Students leave their home groups; everyone holding the same number meets together (all 1s in one group, and so on). They master their shared task and agree how best to teach it — not how to copy it.'],
      ['Regroup and assemble', 'Each expert returns to their home group and teaches their part (90 seconds each, in order). The group writes the full answer on its board — an answer missing a part is not accepted.'],
      ['Random individual accountability', 'Draw a number, then name a group: the student holding that number — not the group’s presenter — reports the group’s whole answer. Repeat with three groups.'],
    ], mins),
    teacherTips: [
      'The random call in the last step is what makes the interdependence real; drop it and the activity reverts to one student working while three watch.',
      'Intervene during the expert stage to correct misunderstandings immediately — an expert who learns it wrong teaches it wrong to three others.',
      'Run a visible timer per stage; the usual failure of a jigsaw is experts returning late.',
    ],
    differentiation: 'Hand out the cards deliberately, not at random: the shortest card to a student who needs support (still a real part they own), the card requiring two concepts to be linked to a stronger student. Early finishers: have them write one exam question covering all four parts at once.',
    assessment: `Grade the group on the answer given by the student whose number was drawn, not on its strongest member. Scan the group boards for a part that is consistently missing or weak — that is the part to re-teach to the whole class.${ctx.practice.length ? ` Keys: ${ctx.practice.map(p => p.answer).join(' ; ')}` : ''}`,
  };
}

function discussionEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const mins = distributeMinutes(ctx.duration, [1, 1.2, 3.4, 1.4]);
  const question = teacherQuestion(ctx.objective);
  if (question) return discussionQuestionEn(ctx, question, mins);
  // The claim carries its own “…” and its “— Do you agree?”; the step quotes it as is.
  const claim = contestableClaim(ctx);
  return {
    titleSuffix: 'Class Discussion',
    groupSize: 'Whole class, with a paired stage',
    objective: `Students build a justified position on a claim about ${ctx.topic}, then hold or change it on the strength of a classmate’s argument`,
    materials: [
      'Two cards per student: “Agree” / “Disagree”',
      'The claim written on the board and left up',
      'Board space for two columns of arguments',
      'Slip for writing the justification',
    ],
    steps: steps([
      ['Post the claim and vote', `Write this claim on the board and leave it visible for the whole lesson:\n${claim}\nFirst vote by raised cards — record the count in the corner of the board. Do not comment or hint at the answer.`],
      ['Think alone', `${enMinutes(mins[1]!)} of complete silence. Each student writes on their slip: my position (agree / disagree) plus **one reason**. Nobody speaks yet — early talkers steal the thinking of everyone around them.`],
      ['Discuss: pairs, then class', `Pairs first (two minutes): each states their reason, then restates their partner’s reason before responding to it.\nThen whole-class discussion, run with these moves — not with corrections:\n• “Who can put what your classmate just said in their own words?”\n• “What evidence supports that?”\n• “Is there a single case where this claim fails?”\n• “Who changed their mind? What changed it?”\nRecord arguments in two columns without ruling on which is right.`],
      ['Re-vote and settle it', 'Second vote by cards. Compare it with the first count and make the shift visible to the class. Only now settle the claim precisely, naming the condition it was missing.'],
    ], mins),
    teacherTips: [
      'The claim is built to be plausible and partly wrong — if the class agrees unanimously on the first vote the activity has failed; make the claim more tempting.',
      'Do not correct during step 3, however obvious the error. An early correction ends the discussion and puts the class back to waiting for your answer.',
      'Wait a full 5 seconds after each question before calling on anyone; those seconds are what bring slower processors into the discussion.',
    ],
    differentiation: 'For reluctant talkers: hand them sentence stems on a card (“I agree because…” / “I disagree because…” / “I agree with my partner but…”). Stretch: assign them to argue the opposite of their own first position.',
    assessment: 'Correctness is not the measure — the quality of justification is: collect the slips and sort them into (reason grounded in a rule / reason grounded in an example / reason with no support). The swing between the two votes is a direct read on what the discussion did.',
  };
}

/** "One minute", "5 minutes" — the start of a step's sentence. */
function enMinutes(n: number): string {
  return n === 1 ? 'One minute' : `${n} minutes`;
}

/**
 * The discussion when the teacher wrote the question. An open question («لو
 * كنت وزير التربية…») has no agree/disagree, so the votes on a claim become a
 * vote on the strongest answers; the think-alone, the paired restating and the
 * talk moves stay, which is what makes it a discussion and not a poll.
 */
function discussionQuestionAr(ctx: ActivityBlueprintContext, question: string, mins: number[]): ActivityBlueprint {
  return {
    titleSuffix: 'نقاش صفّي',
    groupSize: 'الصف كامل، مع مرحلة ثنائية',
    objective: `أن يجيب الطالب عن سؤال النقاش برأي مبرَّر، وأن يستمع إلى آراء زملائه ويبني عليها`,
    materials: [
      'سؤال النقاش مكتوبًا على السبورة أو معروضًا',
      'ورقة صغيرة لكل طالب لتدوين إجابته وسببها',
      'سبورة لتسجيل أفكار الطلبة',
    ],
    steps: steps([
      ['اعرض سؤال النقاش', `اكتب سؤال النقاش على السبورة واتركه ظاهرًا طوال الحصة:\n«${question}»\nاقرأه بصوت واضح، واطلب من الطلبة ألا يجيبوا بعد. وضّح أن كل رأي مقبول ما دام معه سبب.`],
      ['فكّر بمفردك', `${arMinutes(mins[1]!)} صمتًا تامًا. يكتب كل طالب على ورقته إجابته عن السؤال + **سببًا واحدًا** يدعمها. لا يتكلم أحد بعد — من يتكلم مبكرًا يسرق تفكير من حوله.`],
      ['ناقش: ثنائي ثم الصف', `ثنائيات أولًا (دقيقتان): كل طالب يعرض إجابته وسببها، ثم يعيد صياغة فكرة زميله قبل الردّ عليها.\nثم نقاش صفّي تديره بهذه العبارات — لا بالتقييم:\n• «من يستطيع إعادة صياغة ما قاله زميله بكلماته؟»\n• «لماذا اخترت هذا قبل غيره؟»\n• «من سيتأثر بهذه الفكرة؟ وكيف؟»\n• «من يختلف مع هذه الفكرة؟ ولماذا؟»\nسجّل الأفكار على السبورة كما قالها الطلبة، دون أن تحكم أيها أفضل.`],
      ['اختاروا أقوى الأفكار', `يصوّت الصف على أقوى فكرتين على السبورة، ويشرح صاحب كل فكرة سببه في جملة واحدة. اختم بربط ما قيل بدرس «${ctx.topic}».`],
    ], mins),
    teacherTips: [
      'اقبل كل إجابة في البداية واكتبها كما قيلت؛ تقييمك المبكر يجعل الطلبة يبحثون عن «الجواب الذي يريده المعلم» بدل رأيهم.',
      'لا تصحّح ولا تفاضل أثناء الخطوة 3؛ اسأل «لماذا؟» بدل أن تحكم.',
      'انتظر 5 ثوانٍ كاملة بعد كل سؤال قبل أن تنادي على أحد؛ هذه الثواني هي ما يُدخل الطلبة الأبطأ إلى النقاش.',
    ],
    differentiation: 'للمتردّدين في الكلام: امنحهم صيغة جاهزة على بطاقة («أختار … لأن…» / «أتفق مع زميلي لكن…»). للمتقدمين: اطلب منهم أن يذكروا من قد يتضرر من فكرتهم وكيف يعالجون ذلك.',
    assessment: 'ليست هناك إجابة صحيحة واحدة؛ المقياس جودة التبرير: اجمع الأوراق وصنّفها إلى (سبب مدعوم بمثال أو تجربة / سبب عام / بلا سبب). وعدد الطلبة الذين سُجّلت لهم فكرة على السبورة مؤشّر مباشر على اتساع المشاركة.',
  };
}

function discussionQuestionEn(ctx: ActivityBlueprintContext, question: string, mins: number[]): ActivityBlueprint {
  return {
    titleSuffix: 'Class Discussion',
    groupSize: 'Whole class, with a paired stage',
    objective: 'Students answer the discussion question with a justified opinion, and listen to and build on their classmates’ views',
    materials: [
      'The discussion question written on the board or projected',
      'A slip per student for their answer and reason',
      'Board space for recording students’ ideas',
    ],
    steps: steps([
      ['Post the discussion question', `Write the discussion question on the board and leave it visible for the whole lesson:\n“${question}”\nRead it aloud and ask students not to answer yet. Make clear that every opinion is welcome as long as it comes with a reason.`],
      ['Think alone', `${enMinutes(mins[1]!)} of complete silence. Each student writes their answer to the question on their slip, plus **one reason** for it. Nobody speaks yet — early talkers steal the thinking of everyone around them.`],
      ['Discuss: pairs, then class', 'Pairs first (two minutes): each states their answer and reason, then restates their partner’s idea before responding to it.\nThen whole-class discussion, run with these moves — not with judgements:\n• “Who can put what your classmate just said in their own words?”\n• “Why did you choose that over anything else?”\n• “Who would this idea affect? How?”\n• “Who disagrees with this idea? Why?”\nRecord the ideas on the board as students said them, without ruling on which is best.'],
      ['Pick the strongest ideas', `The class votes for the two strongest ideas on the board, and the author of each explains their reason in one sentence. Close by linking what was said to the lesson “${ctx.topic}”.`],
    ], mins),
    teacherTips: [
      'Accept every answer at first and write it as it was said; an early judgement sends students hunting for the answer the teacher wants instead of their own view.',
      'Do not correct or rank during step 3; ask “why?” instead of ruling.',
      'Wait a full 5 seconds after each question before calling on anyone; those seconds are what bring slower processors into the discussion.',
    ],
    differentiation: 'For reluctant talkers: hand them sentence stems on a card (“I would choose … because…” / “I agree with my partner but…”). Stretch: ask them who their idea might harm, and how they would deal with that.',
    assessment: 'There is no single right answer; the measure is the quality of justification: collect the slips and sort them into (reason backed by an example or experience / general reason / no reason). How many students got an idea onto the board is a direct read on how wide participation was.',
  };
}

function handsOnEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const plan = handsOnPlan(ctx);
  const twist = handsOnTwist(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 3, 2, 1.2]);
  return {
    titleSuffix: 'Hands-on Build',
    groupSize: 'Pairs — one builds, one records, then swap',
    objective: plan.objective,
    materials: plan.materials,
    steps: steps([
      ['Set up and split the roles', 'Each pair takes a full kit. Decide who builds first and who records — you will swap halfway through the next step. Review scissor safety.'],
      ['Build', twist ? `${plan.task}\n${twist}` : plan.task],
      ['From model to rule', `${plan.check}\nOn the record card write: ${plan.record}.`],
      ['Display and compare', 'Pairs post their models on the wall with their record cards. Quick tour: which pair\'s model came closest to the rule, and what did they do differently? Close with the rule written on the board next to one of the models.'],
    ], mins),
    teacherTips: [
      plan.tip,
      'Prepare two spare kits: one torn piece or one spoiled material stops a pair completely.',
      'Photograph three models before they are dismantled — they make a useful visual reference in the revision lesson.',
    ],
    differentiation: plan.differentiation,
    assessment: plan.assessment,
  };
}

function gameEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const qs = gameQuestions(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 2.4, 2.6, 1.2]);
  return {
    titleSuffix: 'Competitive Learning Game',
    groupSize: 'Teams of 4 — five to seven teams',
    objective: `Students retrieve ${ctx.topic} under time pressure as a team, and the team decides how confident it is in its own answer`,
    materials: [
      'Scoreboard on the board (team name + points column)',
      'Visible timer',
      'A mini whiteboard and marker per team (answers are raised, not shouted)',
      'Question cards for both rounds',
      'Wager cards (1 / 2 / 3 points)',
    ],
    steps: steps([
      ['Rules and team formation', `Write the rules on the board before starting:\n• Answers are written on the board and raised when the timer ends — shouting an answer costs the team a point.\n• Every team member signs the board; the team answers, not one member.\n• Round 1: one point per question.\n• Round 2: the team wagers 1, 2 or 3 points **before** seeing the question — won if right, lost if wrong.\n• Winner: highest total after round 2.\nForm the teams yourself so they are evenly matched.`],
      ['Round 1 — one point each', `Fast questions, 60 seconds each, boards raised together:\n${qs.map((q, i) => `${i + 1}) ${q}`).join('\n')}\nUpdate the scoreboard after every question in full view — the visible score is what keeps teams in the game.`],
      ['Round 2 — the wager', 'Each team raises its wager card (1 / 2 / 3) **before** you show the question. Show a question harder than round 1, 90 seconds. A correct answer adds the wager; a wrong one subtracts it. Run it twice.'],
      ['Settle and review the misses', 'Announce final scores and the winning team. Then — the most important step — return to the question most teams got wrong, have a team that got it right explain their method, and re-ask a similar question with no points attached.'],
    ], mins),
    teacherTips: [
      'The round-2 wager is not decoration: it forces a team to measure its confidence against its knowledge, and that is the most useful signal you get.',
      'Announce the “a raised board without every signature does not count” rule from the outset, or the game becomes the fastest individual on each team.',
      'Stop play the moment an argument about points starts: a visible scoreboard updated after every question prevents this entirely.',
      'Protect the last 5 minutes for the review however late you are running — without it the fun stays and the learning does not.',
    ],
    differentiation: 'Build mixed-ability teams. Support: give them the “board keeper” role, responsible for writing the agreed answer legibly — a real job without the pressure of recall. Stretch: make them the “adjudication team” on the final question, ruling on whether answers are correct and justifying the ruling.',
    assessment: 'The scoreboard is the formative assessment: the question that took down the most teams is the one to re-teach, and wager size reveals who knows that they know versus who guesses confidently. Photograph the board before wiping it.',
  };
}

function warmupEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const first = item(ctx, 0);
  const mins = distributeMinutes(ctx.duration, [2, 2, 1]);
  const term = (ctx.kb?.keyTerms ?? [])[0];
  return {
    titleSuffix: 'Warm-up & Retrieval',
    groupSize: 'Individual, then whole class',
    objective: `Students retrieve the prior knowledge they need before ${ctx.topic} begins`,
    materials: ['A small slip per student', 'The board', 'Timer'],
    steps: steps([
      ['Retrieve from memory', `${priorRecallPrompt(ctx)}\nNotebooks fully closed. The attempt is the point — even partial recall strengthens retention more than re-reading does.`],
      ['Quick check', first
        ? `One question on the board, individual attempt:\n${first.text}\n(Teacher key: ${first.answer})\nScan the room: how many got there? Do not mark individually yet.`
        : `One question on the board: “${term?.definitionEn ? `Which term matches this definition: ${term.definitionEn}` : `Give one example of ${ctx.topic} and say why you chose it`}”\nEveryone writes; scan the room before moving on.`],
      ['Bridge to today', `Write one sentence on the board joining what they retrieved to today’s objective: “We already knew … and today we use it for ${ctx.topic}.” Do not teach the new content here — this is a warm-up, not a miniature lesson.`],
    ], mins),
    teacherTips: [
      'Notebooks closed in step 1, or retrieval becomes copying and its learning effect disappears entirely.',
      'Do not mark individually here; a warm-up gives you the shape of the class, not a diagnosis of each student.',
      'If more than half the class cannot retrieve the basics, adjust the lesson plan now rather than afterwards.',
    ],
    differentiation: 'Support: give a sentence stem or one key term on the board as a starting point. Stretch: ask for a counter-example instead of straight recall.',
    assessment: 'A scan of the slips: how many students retrieved the required basis? That number decides whether you start the new content or spend five minutes reviewing first.',
  };
}

// ─── Speaking formats: debate, role-play & negotiation, presentation ─────────
//
// Added 2026-12-04, for the skills a teacher asked for by name: arguing a side,
// negotiating, and speaking in front of an audience. Each is its own structure,
// not the discussion with a new title:
//
// | Format         | Structure it exists to create                               |
// | -------------- | ----------------------------------------------------------- |
// | `debate`       | ASSIGNED sides, fixed turns (opening/rebuttal/closing), a judged rubric |
// | `role-play`    | secret role cards with conflicting goals, a timed negotiation, a written agreement |
// | `presentation` | a short talk each, rehearsed in pairs, delivered to an audience scoring public criteria |

/**
 * The motion a debate argues. A debate needs a statement both sides can argue
 * honestly — a question of method or value, not a fact with one right answer,
 * or the side assigned to the wrong answer can only lose. A teacher's own
 * question in the objective wins, as it does for the discussion.
 */
function debateMotion(ctx: ActivityBlueprintContext): string {
  const ar = ctx.lang === 'ar';
  const q = teacherQuestion(ctx.objective);
  if (q) return q;
  // Rule-versus-drawing is a real choice of method for a maths problem; for a
  // chemistry item it is not (drawing the structure IS the method), so only
  // maths argues about an item.
  const first = ctx.math ? item(ctx, 0) : null;
  if (first) {
    const stem = first.text.split('\n\n')[0]!.trim();
    return ar
      ? `يرى هذا الصف أن أفضل طريقة لحل «${stem}» هي تطبيق القاعدة مباشرة، لا الرسم أو التقدير أولًا.`
      : `This class believes the best way to solve “${stem}” is to apply the rule directly, not to draw or estimate first.`;
  }
  const c = concepts(ctx, 1)[0] ?? ctx.topic;
  return pick(ctx, ar
    ? [
        `يرى هذا الصف أن «${c}» أنفع للطالب في حياته اليومية منه في الامتحان.`,
        `يرى هذا الصف أن تعلّم «${c}» بالتجربة والاكتشاف أفضل من تعلّمه بالشرح المباشر.`,
        `يرى هذا الصف أن «${c}» يجب أن يتعلّمه كل الطلبة، لا المتخصصون وحدهم.`,
      ]
    : [
        `This class believes “${c}” is more useful in everyday life than in the exam.`,
        `This class believes “${c}” is better learned by experiment and discovery than by direct explanation.`,
        `This class believes every student should learn “${c}”, not only future specialists.`,
      ]);
}

interface Side { role: string; goal: string; limit: string; secret: string }
interface Negotiation { setting: string; a: Side; b: Side; mustUse: string }

/**
 * Two roles whose goals conflict, and what the agreement must contain from the
 * lesson. The conflict is what makes it a negotiation; the lesson clause is
 * what keeps it a lesson and not a drama exercise.
 */
function negotiation(ctx: ActivityBlueprintContext): Negotiation {
  const ar = ctx.lang === 'ar';
  const t = ctx.topic;
  const c = concepts(ctx, 3);
  const first = item(ctx, 0);
  const mustUse = first
    ? (ar
      ? `قبل التوقيع يحلّ الطرفان معًا هذا السؤال، ويُكتب حلّه في الاتفاق أولَ مهمة في المشروع؛ ولا يُقبل اتفاق حلّه خاطئ: ${first.text.split('\n\n')[0]!.trim()}\n(للمعلم — الإجابة: ${first.answer})`
      : `Before signing, the two sides solve this question together and write the solution into the agreement as the project’s first task; an agreement with a wrong solution does not count: ${first.text.split('\n\n')[0]!.trim()}\n(Teacher key: ${first.answer})`)
    : (ar
      ? `يجب أن يحدّد الاتفاق ما سيطبّقه المشروع من الدرس، بذكر مفهوم واحد على الأقل بالاسم (${c.length ? c.map(x => `«${x}»`).join('، ') : `«${t}»`}) وكيف سيُستعمل.`
      : `The agreement must say what the project applies from the lesson, naming at least one concept (${c.length ? c.map(x => `“${x}”`).join(', ') : `“${t}”`}) and how it will be used.`);
  const scenarios: Array<Omit<Negotiation, 'mustUse'>> = ar
    ? [
        {
          setting: `تريد المدرسة تنفيذ مشروع صفّي عن «${t}»، ويجب أن يتفق ممثل الطلبة والإدارة على شكله.`,
          a: { role: 'ممثل مجلس الطلبة', goal: 'مشروع عملي خارج الصف يستغرق يومًا كاملًا', limit: 'لا تقبل أقل من حصتين متتاليتين', secret: 'تعرف أن ثلاثة معلمين مستعدون للمساعدة دون مقابل' },
          b: { role: 'مدير المدرسة', goal: 'نشاط داخل الصف لا يتجاوز حصة واحدة', limit: 'لا تقبل أكثر من حصتين، وبشرط تقرير مكتوب', secret: 'تعرف أن المديرية ستزور المدرسة الشهر القادم وتبحث عن مشاريع تُعرض' },
        },
        {
          setting: `شركة صغيرة تحتاج حلًا لمشكلة تعتمد على «${t}»، وتتفاوض مع خبير على طريقة الحل وكلفتها.`,
          a: { role: 'مديرة الشركة', goal: 'حل سريع خلال يومين وبأقل كلفة', limit: 'لا تدفع أكثر من نصف ما يطلبه الخبير أولًا', secret: 'تعرف أن خطأً سابقًا في الحل كلّف الشركة ضعف المبلغ' },
          b: { role: 'الخبير', goal: 'وقت كافٍ لحل دقيق لا يختصر أي خطوة', limit: 'لا تقبل حلًا يخالف ما ينص عليه الدرس', secret: 'تعرف أن لديك وقتًا فارغًا هذا الأسبوع فقط' },
        },
        {
          setting: `لجنة الحي تقرّر كيف تُصرف ميزانية صغيرة على مبادرة تتعلق بـ«${t}»، وطرفان يختلفان على الأولوية.`,
          a: { role: 'ممثلة السكان', goal: 'أن تذهب الميزانية كلها إلى ما يراه السكان يوميًا', limit: 'لا تقبل أقل من ثلثي الميزانية', secret: 'تعرف أن عشرين عائلة وقّعت عريضة تؤيد طلبك' },
          b: { role: 'ممثل البلدية', goal: 'أن يُصرف نصف الميزانية على صيانة طويلة الأمد', limit: 'لا تقبل أقل من الثلث للصيانة', secret: 'تعرف أن جزءًا من الميزانية قد يُسحب إن لم يُتفق قبل نهاية الشهر' },
        },
      ]
    : [
        {
          setting: `The school wants a class project on “${t}”, and the student council and the administration must agree on its shape.`,
          a: { role: 'Student council representative', goal: 'a hands-on project outside the classroom, lasting a full day', limit: 'you will not accept less than two consecutive lessons', secret: 'you know three teachers are willing to help for free' },
          b: { role: 'Head teacher', goal: 'an in-class activity of no more than one lesson', limit: 'you will not accept more than two lessons, and only with a written report', secret: 'you know inspectors visit next month looking for projects to showcase' },
        },
        {
          setting: `A small company needs a problem solved that depends on “${t}”, and negotiates the method and the cost with an expert.`,
          a: { role: 'Company manager', goal: 'a fast fix within two days at the lowest cost', limit: 'you will not open by offering more than half the expert’s price', secret: 'you know a past mistake on this cost the company twice the amount' },
          b: { role: 'Expert', goal: 'enough time for an accurate solution that skips no step', limit: 'you will not accept a solution that contradicts the lesson', secret: 'you know you are only free this week' },
        },
        {
          setting: `A neighbourhood committee decides how to spend a small budget on an initiative linked to “${t}”, and two sides disagree on the priority.`,
          a: { role: 'Residents’ representative', goal: 'the whole budget spent on what residents see every day', limit: 'you will not accept less than two thirds of the budget', secret: 'you know twenty families signed a petition backing you' },
          b: { role: 'Council representative', goal: 'half the budget spent on long-term maintenance', limit: 'you will not accept less than a third for maintenance', secret: 'you know part of the budget may be withdrawn if nothing is agreed by the end of the month' },
        },
      ];
  return { ...pick(ctx, scenarios), mustUse };
}

/** One talk topic per speaker in a presentation circle — five, the circle's size. */
function talkTopics(ctx: ActivityBlueprintContext): string[] {
  const ar = ctx.lang === 'ar';
  const t = ctx.topic;
  const generic = rotate(ar
    ? [
        `ما هو «${t}»؟ عرّفه بكلماتك وأعطِ مثالًا واحدًا`,
        `خطأ شائع في «${t}» وكيف نتجنّبه`,
        `أين نرى «${t}» في الحياة خارج المدرسة؟`,
        `خطوات حل سؤال على «${t}» كما تشرحها لزميل غاب`,
        `لماذا نتعلّم «${t}»؟ أقنع جمهورك بسبب واحد`,
        `قارن «${t}» بفكرة قريبة منه درستها من قبل`,
      ]
    : [
        `What is “${t}”? Define it in your own words with one example`,
        `A common mistake with “${t}” and how to avoid it`,
        `Where do we meet “${t}” outside school?`,
        `The steps for a question on “${t}”, as you would explain them to an absent classmate`,
        `Why learn “${t}”? Persuade your audience with one reason`,
        `Compare “${t}” with a nearby idea you studied before`,
      ], variantOf(ctx));
  const own = ctx.practice.length
    ? ctx.practice.map(p => {
      const stem = p.text.split('\n\n')[0]!.trim();
      return ar
        ? `${ctx.math ? 'اشرح كيف تُحل' : 'اشرح الإجابة عن'}: ${stem}`
        : `${ctx.math ? 'Explain how to solve' : 'Explain the answer to'}: ${stem}`;
    })
    : concepts(ctx, 3).map(c => (ar ? `اشرح «${c}» لجمهور لم يسمع به، مع مثال` : `Explain “${c}” to an audience that has never heard of it, with an example`));
  return [...own, ...generic].slice(0, 5);
}

function debateAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const motion = debateMotion(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 2, 3, 1.2, 1]);
  const turn = arMinutes(Math.max(1, Math.floor(mins[2]! / 6)));
  return {
    titleSuffix: 'مناظرة',
    groupSize: 'فريقان (مؤيد ومعارض) من 3–5 طلبة + لجنة تحكيم من 3 + ميقاتي، والبقية جمهور يسجّل الحجج',
    objective: `أن يبني الطالب حجة مدعومة بدليل حول ${ctx.topic}، ويدافع عنها بالدور، ويرد على حجة الفريق الآخر لا على شخصه`,
    materials: [
      'موضوع المناظرة مكتوبًا على السبورة',
      'بطاقات الأدوار: المتحدث الافتتاحي، متحدث الرد، متحدث الختام',
      'ورقة تحضير الحجج لكل فريق (3 حجج + دليل لكل حجة + توقّع حجة الخصم)',
      'استمارة تحكيم بالمعايير لكل محكّم',
      'مؤقت ظاهر وجرس أو إشارة لانتهاء الوقت',
    ],
    steps: steps([
      ['أعلن الموضوع ووزّع الجانبين بالقرعة', `اكتب موضوع المناظرة على السبورة:\n«${motion}»\nوزّع الجانبين **بالقرعة** — لا يختار الطالب الجانب الذي يؤيده؛ الدفاع عن رأي لا تتبنّاه هو المهارة المقصودة. عيّن في كل فريق: متحدثًا افتتاحيًا ومتحدث رد ومتحدث ختام، واختر لجنة التحكيم والميقاتي.`],
      ['حضّروا الحجج', `يكتب كل فريق على ورقة التحضير ثلاث حجج، ولكل حجة **دليل** من الكتاب أو من مثال في الدرس، ثم أقوى حجة يتوقّعها من الفريق الآخر وكيف سيرد عليها.\nفي هذه الأثناء تقرأ لجنة التحكيم المعايير وتتفق على معنى كل درجة. ويجهّز الجمهور ورقة بعمودين: «حجج المؤيدين» و«حجج المعارضين».`],
      ['جولة المناظرة', `بالترتيب، و${turn} تقريبًا لكل متحدث يضبطها الميقاتي:\n1) افتتاح المؤيدين، ثم افتتاح المعارضين.\n2) ردّ المعارضين، ثم ردّ المؤيدين — يبدأ الرد بإعادة صياغة حجة الخصم: «يقول الفريق الآخر إن… لكن…».\n3) ختام المعارضين، ثم ختام المؤيدين.\nقواعد معلنة: لا يتكلم أحد خارج دوره، يُرد على الحجة لا على الشخص، وتنتهي الجملة عند الجرس.`],
      ['التحكيم', 'يمنح كل محكّم كل فريق درجة من 4 على كل معيار: قوة الحجة، الدليل، الرد على الخصم، الإلقاء (الصوت والتواصل البصري). يعلن رئيس اللجنة النتيجة **ويذكر السبب** في جملتين — لا يُعلن فائز بلا سبب.'],
      ['اخرجوا من الأدوار', 'يكتب كل طالب، أيًّا كان جانبه: «أقوى حجة سمعتها من الجانب الآخر هي… لأن…». ثم صحّح أنت أي معلومة غير دقيقة قيلت أثناء المناظرة، واربط أقوى الحجج بما في الدرس.'],
    ], mins),
    teacherTips: [
      'القرعة في توزيع الجانبين أساس النشاط: إن اختار الطلبة جوانبهم تحوّلت المناظرة إلى تأكيد آراء لا إلى بناء حجة.',
      'امنع المقاطعة كليًا: الكلام خارج الدور يُسجَّل على الفريق في استمارة التحكيم، وهذا يكفي ليلتزم الجميع.',
      'لا تتدخّل في المحتوى أثناء الجولة مهما سمعت من خطأ؛ دوّنه وصحّحه في الخطوة الأخيرة.',
      'للجمهور عمل حقيقي: ورقة الحجج التي يسجّلها هي ما يمنع نصف الصف من المشاهدة فقط.',
    ],
    differentiation: 'للمتردّدين: دور متحدث الافتتاح، لأنه يقرأ حجة حضّرها فريقه، مع بطاقة بدايات جمل («نؤيد هذا الرأي لثلاثة أسباب…»). للمتقدمين: دور متحدث الرد، لأنه يرتجل ردًا على حجة لم يسمعها من قبل.',
    assessment: 'استمارات التحكيم بالمعايير الأربعة لكل فريق، وورقة «أقوى حجة من الجانب الآخر» لكل طالب: من استطاع صياغة حجة خصمه بإنصاف فهم الموضوع من جهتيه. وورقة الجمهور تكشف من تابع.',
  };
}

function debateEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const motion = debateMotion(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 2, 3, 1.2, 1]);
  const turn = Math.max(1, Math.floor(mins[2]! / 6));
  return {
    titleSuffix: 'Debate',
    groupSize: 'Two teams (proposition and opposition) of 3–5 + a panel of 3 judges + a timekeeper; everyone else is the audience, recording arguments',
    objective: `Students build an evidence-backed argument about ${ctx.topic}, defend it in turn, and answer the other team’s argument rather than the person`,
    materials: [
      'The motion written on the board',
      'Role cards: opening speaker, rebuttal speaker, closing speaker',
      'An argument-planning sheet per team (3 arguments + evidence for each + the opponents’ expected argument)',
      'A judging rubric for each judge',
      'A visible timer and a bell or signal for time',
    ],
    steps: steps([
      ['Announce the motion and draw the sides', `Write the motion on the board:\n“${motion}”\nAssign the sides **by drawing lots** — students do not choose the side they agree with; defending a view you do not hold is the skill being practised. In each team name an opening, a rebuttal and a closing speaker, and choose the judges and the timekeeper.`],
      ['Prepare the arguments', 'Each team writes three arguments on the planning sheet, each with **evidence** from the textbook or an example from the lesson, then the strongest argument it expects from the other side and how it will answer it.\nMeanwhile the judges read the rubric and agree what each score means, and the audience sets up a sheet with two columns: “For” and “Against”.'],
      ['The debate', `In order, about ${turn} minute${turn === 1 ? '' : 's'} per speaker, kept by the timekeeper:\n1) Proposition opening, then opposition opening.\n2) Opposition rebuttal, then proposition rebuttal — a rebuttal starts by restating the opponent’s argument: “The other team says that… but…”.\n3) Opposition closing, then proposition closing.\nAnnounced rules: nobody speaks out of turn, answer the argument not the person, and the sentence ends at the bell.`],
      ['Judging', 'Each judge scores each team out of 4 on every criterion: strength of argument, evidence, answering the opponent, delivery (voice and eye contact). The chair announces the result **with the reason** in two sentences — no winner is announced without one.'],
      ['Step out of role', 'Every student, whichever side they argued, writes: “The strongest argument I heard from the other side was… because…”. Then correct any inaccurate fact said during the debate, and link the strongest arguments to the lesson.'],
    ], mins),
    teacherTips: [
      'Drawing lots for sides is the heart of it: if students pick their own side, the debate confirms opinions instead of building arguments.',
      'Ban interruptions outright: speaking out of turn is marked against the team on the rubric, which is enough to keep everyone in line.',
      'Do not step in on content during the debate however wrong something is; note it and correct it in the last step.',
      'The audience has real work: the argument sheet they keep is what stops half the class from just watching.',
    ],
    differentiation: 'Support: the opening speaker role, since it delivers an argument the team prepared, with a card of sentence starters (“We support this motion for three reasons…”). Stretch: the rebuttal speaker role, since it improvises an answer to an argument it has not heard before.',
    assessment: 'The judges’ rubrics on the four criteria for each team, and each student’s “strongest argument from the other side” slip: a student who can state the opponent’s case fairly understands the question from both ends. The audience sheets show who followed.',
  };
}

function rolePlayAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const n = negotiation(ctx);
  const mins = distributeMinutes(ctx.duration, [1.2, 1.2, 2.6, 1.2, 1.4]);
  const card = (s: Side) => `«${s.role}» — هدفك: ${s.goal}. حدّك: ${s.limit}. معلومة لا يعرفها غيرك: ${s.secret}.`;
  return {
    titleSuffix: 'لعب أدوار وتفاوض',
    groupSize: 'ثلاثيات: مفاوضان بدورين متعارضين + مراقب يسجّل التنازلات',
    objective: `أن يتفاوض الطالب من دور محدّد للوصول إلى اتفاق مكتوب يستند إلى ${ctx.topic}، وأن يستمع إلى مصلحة الطرف الآخر قبل أن يقدّم تنازلًا`,
    materials: [
      'بطاقتا دور سرّيتان لكل ثلاثي (أ و ب)',
      'ورقة مراقبة للمراقب (العروض، التنازلات، من استمع ومن قاطع)',
      'نموذج اتفاق فارغ للتوقيع',
      'مؤقت ظاهر',
    ],
    steps: steps([
      ['الموقف وبطاقات الأدوار', `اقرأ الموقف على الصف:\n${n.setting}\nوزّع في كل ثلاثي بطاقتين **سرّيتين** لا يرى أحد بطاقة الآخر:\nأ) ${card(n.a)}\nب) ${card(n.b)}\nوالثالث مراقب لا يتكلم أثناء التفاوض.\nالشرط على السبورة: ${n.mustUse}`],
      ['حضّر قبل أن تتكلم', 'يكتب كل مفاوض وحده: ما أريده، وأقل ما أقبل به، وسؤالًا واحدًا أكشف به ما يريده الطرف الآخر فعلًا. ويجهّز المراقب ورقته.'],
      ['جولة التفاوض', 'قواعد معلنة: لا تنازل بلا مقابل، ولا يُقدَّم عرض قبل أن يعيد المتكلم صياغة طلب الطرف الآخر («فهمت أنك تريد… صحيح؟»). يبدأ (أ) بعرضه الأول، ويردّ (ب) بعرض مقابل، ويتبادلان العروض حتى الإشارة. يسجّل المراقب كل عرض وكل تنازل ومن قدّمه.'],
      ['اكتبوا الاتفاق', 'يكتب المفاوضان الاتفاق ويوقّعانه، ويحقق الاتفاق الشرط المكتوب على السبورة ويذكر مفهوم الدرس الذي يطبّقه. إن لم يتفقا يكتبان «لا اتفاق» وأين توقّف التفاوض ولماذا — وهذه نتيجة مقبولة إن كانت مبرَّرة.'],
      ['اخرجوا من الأدوار', 'يعرض مراقبان أو ثلاثة ما سجّلوه: أي تنازل فتح الطريق للاتفاق؟ ومن كشف معلومة سرّية وماذا تغيّر بعدها؟ ثم قارن الصف بين اتفاقين مختلفين، واحسم أنت أي بند خالف ما في الدرس.'],
    ], mins),
    teacherTips: [
      'سرّية البطاقات هي ما يجعل التفاوض حقيقيًا: إن قرأ كل طرف بطاقة الآخر صار النشاط حسابًا لا تفاوضًا.',
      'لا فائز في التفاوض: اتفاق يرضي الطرفين ويستند إلى الدرس أفضل من «انتصار» طرف على آخر، فلا تعلن نقاطًا.',
      'تجوّل وأنصت دون أن تتدخل؛ إن تعطّل ثلاثي تمامًا فاسأل: «ما الذي يحتاجه الطرف الآخر فعلًا؟».',
      'المراقب هو مصدر التقييم في الخطوة الأخيرة؛ اختر للدور طلبة يكتبون بدقة.',
    ],
    differentiation: 'للمتردّدين: دور المراقب في الجولة الأولى مع ورقة مراقبة مقسّمة، ثم دور مفاوض في جولة ثانية إن سمح الوقت، مع بدايات جمل («أقبل إذا…»، «ماذا لو…؟»). للمتقدمين: بطاقة بحد أضيق ومعلومة سرّية إضافية تقرّر متى يكشفها.',
    assessment: 'الاتفاق المكتوب (هل يحقق الشرط على السبورة؟ هل يستعمل مفهوم الدرس استعمالًا صحيحًا؟) وورقة المراقب (هل أعاد المفاوض صياغة طلب الآخر قبل أن يعرض؟ هل كان كل تنازل مقابل شيء؟).',
  };
}

function rolePlayEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const n = negotiation(ctx);
  const mins = distributeMinutes(ctx.duration, [1.2, 1.2, 2.6, 1.2, 1.4]);
  const card = (s: Side) => `“${s.role}” — your goal: ${s.goal}. Your limit: ${s.limit}. Something only you know: ${s.secret}.`;
  return {
    titleSuffix: 'Role-play & Negotiation',
    groupSize: 'Threes: two negotiators in opposing roles + an observer who records concessions',
    objective: `Students negotiate from an assigned role to a written agreement grounded in ${ctx.topic}, and listen for the other side’s interest before conceding anything`,
    materials: [
      'Two secret role cards per three (A and B)',
      'An observer sheet (offers, concessions, who listened and who interrupted)',
      'A blank agreement form to sign',
      'A visible timer',
    ],
    steps: steps([
      ['The situation and the role cards', `Read the situation to the class:\n${n.setting}\nIn each three hand out two **secret** cards — nobody sees the other’s card:\nA) ${card(n.a)}\nB) ${card(n.b)}\nThe third student observes and does not speak during the negotiation.\nThe condition on the board: ${n.mustUse}`],
      ['Plan before you speak', 'Each negotiator writes alone: what I want, the least I will accept, and one question that would reveal what the other side really wants. The observer sets up their sheet.'],
      ['The negotiation', 'Announced rules: no concession without something in return, and no offer until the speaker has restated the other side’s request (“So you want… is that right?”). A makes the first offer, B answers with a counter-offer, and they trade offers until the signal. The observer records every offer, every concession and who made it.'],
      ['Write the agreement', 'The negotiators write and sign the agreement, which meets the condition on the board and names the lesson concept it applies. If they did not agree, they write “no agreement”, where it broke down and why — an acceptable outcome when it is justified.'],
      ['Step out of role', 'Two or three observers report what they recorded: which concession opened the way to agreement? Who revealed their secret, and what changed after? Then the class compares two different agreements, and you rule on any clause that contradicts the lesson.'],
    ], mins),
    teacherTips: [
      'Secret cards are what make it a real negotiation: if each side reads the other’s card, the activity becomes arithmetic, not negotiation.',
      'There is no winner: an agreement both sides can live with and that rests on the lesson beats one side “beating” the other, so announce no points.',
      'Circulate and listen without stepping in; if a three is completely stuck, ask: “What does the other side actually need?”.',
      'The observer is the source of the assessment in the last step; give the role to students who write accurately.',
    ],
    differentiation: 'Support: the observer role in the first round with a sectioned sheet, then a negotiator in a second round if time allows, with sentence starters (“I can accept if…”, “What if…?”). Stretch: a card with a tighter limit and an extra secret they decide when to reveal.',
    assessment: 'The written agreement (does it meet the condition on the board? does it use the lesson concept correctly?) and the observer sheet (did each negotiator restate the other’s request before making an offer? was every concession traded for something?).',
  };
}

function presentationAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const topics = talkTopics(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 1.6, 1.4, 3, 1]);
  return {
    titleSuffix: 'عرض شفهي أمام الصف',
    groupSize: 'دوائر عرض من 5 طلبة يتحدث فيها الجميع، ثم متحدثان أو ثلاثة أمام الصف كله',
    objective: `أن يقدّم كل طالب عرضًا شفهيًا قصيرًا (دقيقة إلى دقيقتين) عن جزء من ${ctx.topic}: بداية تشدّ الانتباه، فكرة واحدة بمثال، وخاتمة واضحة`,
    materials: [
      'معايير العرض مكتوبة على السبورة قبل البدء',
      'بطاقة إلقاء صغيرة لكل طالب (ثلاثة أسطر كحد أقصى)',
      'بطاقة تقييم الجمهور بالمعايير',
      'مؤقت يُرى من مكان المتحدث',
    ],
    steps: steps([
      ['المعايير والمحاور', `اكتب معايير العرض على السبورة واتركها ظاهرة: (1) بداية تشدّ الانتباه — سؤال أو مثال أو رقم، (2) فكرة واحدة واضحة بمثال، (3) صوت مسموع ونظر إلى الجمهور لا إلى الورقة، (4) خاتمة بجملة واحدة، (5) الالتزام بالوقت.\nقسّم الصف إلى دوائر من 5، وأعطِ كل فرد في الدائرة محورًا مختلفًا:\n${topics.map((x, i) => `${i + 1}. ${x}`).join('\n')}`],
      ['حضّر بطاقة الإلقاء', 'يكتب كل طالب بطاقته: ثلاثة أسطر فقط — جملة البداية، الفكرة ومثالها، جملة الختام. لا فقرات: من يقرأ فقرة لا يتحدث إلى جمهوره.'],
      ['تدريب ثنائي', 'كل طالب يلقي عرضه على زميل واحد، والزميل يردّ بـ«نجمتين وأمنية»: شيئان أحسن فيهما وشيء واحد يحسّنه بحسب المعايير على السبورة. ثم يتبادلان. يعدّل كل طالب بطاقته.'],
      ['العروض', 'داخل كل دائرة يقف المتحدث ويلقي عرضه بالترتيب، والأربعة الآخرون جمهور: يملؤون بطاقة التقييم بالمعايير، ويسأل واحد منهم سؤالًا واحدًا يجيب عنه المتحدث. ثم تختار كل دائرة عرضًا يُقدَّم أمام الصف كله في آخر هذه الخطوة.'],
      ['تأمّل المتحدث', 'يكتب كل طالب على ظهر بطاقته: «أكثر ما نجح في عرضي… وما سأغيّره في المرة القادمة…» مستندًا إلى بطاقات التقييم التي تلقّاها. اجمعها.'],
    ], mins),
    teacherTips: [
      'الدوائر الصغيرة تتيح لكل طالب أن يتحدث اليوم؛ عرض كل طالب أمام صف من ثلاثين يحتاج حصصًا، ويُبقي الخجول صامتًا حتى يحين دوره.',
      'المعايير معلنة قبل التحضير لا بعده: الطالب يحضّر لما سيُقيَّم عليه.',
      'امدح السلوك المحدّد («نظرت إلى جمهورك طوال العرض») لا العام («أحسنت»)؛ المحدّد هو ما يتكرر.',
      'اسمح للطالب القلق أن يمسك بطاقته، وامنع قراءة نص كامل.',
    ],
    differentiation: 'للمتردّدين: محور فيه مثال جاهز من الكتاب، وبطاقة بدايات جمل («هل تساءلتم يومًا…؟»، «سأحدّثكم عن…»، «الخلاصة أن…»)، والإلقاء في الدائرة الصغيرة فقط. للمتقدمين: عرض بلا بطاقة، أو محور «أقنع جمهورك»، والإجابة عن سؤالين بدل سؤال.',
    assessment: 'بطاقات تقييم الجمهور بالمعايير الخمسة (لا بالإعجاب العام)، وتأمّل المتحدث على ظهر بطاقته: هل يرى ما رآه جمهوره؟ ودقة المحتوى في كل عرض تحكم عليها أنت.',
  };
}

function presentationEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const topics = talkTopics(ctx);
  const mins = distributeMinutes(ctx.duration, [1, 1.6, 1.4, 3, 1]);
  return {
    titleSuffix: 'Oral Presentation',
    groupSize: 'Presentation circles of 5 where everyone speaks, then two or three speakers to the whole class',
    objective: `Each student gives a short oral presentation (one to two minutes) on part of ${ctx.topic}: an opening that grabs attention, one idea with an example, and a clear close`,
    materials: [
      'The presentation criteria written on the board before starting',
      'A small cue card per student (three lines at most)',
      'An audience feedback card with the criteria',
      'A timer the speaker can see',
    ],
    steps: steps([
      ['Criteria and topics', `Write the criteria on the board and leave them up: (1) an opening that grabs attention — a question, an example or a number, (2) one clear idea with an example, (3) an audible voice and eyes on the audience, not the card, (4) a one-sentence close, (5) keeping to time.\nSplit the class into circles of 5 and give each member of a circle a different topic:\n${topics.map((x, i) => `${i + 1}. ${x}`).join('\n')}`],
      ['Prepare a cue card', 'Each student writes their card: three lines only — the opening sentence, the idea and its example, the closing sentence. No paragraphs: a student reading a paragraph is not talking to their audience.'],
      ['Rehearse in pairs', 'Each student gives their talk to one partner, who answers with “two stars and a wish”: two things done well and one to improve, against the criteria on the board. Then they swap. Everyone revises their card.'],
      ['The presentations', 'In each circle the speaker stands and presents, in turn, while the other four are the audience: they fill in the feedback card against the criteria, and one of them asks a single question the speaker answers. Each circle then picks one talk to give to the whole class at the end of this step.'],
      ['Speaker reflection', 'Each student writes on the back of their card: “What worked best in my talk was… and next time I will change…”, using the feedback cards they received. Collect them.'],
    ], mins),
    teacherTips: [
      'Small circles let every student speak today; presenting one by one to a class of thirty takes several lessons and leaves the shy ones silent until their turn.',
      'Announce the criteria before preparation, not after: students prepare for what they will be assessed on.',
      'Praise the specific behaviour (“you looked at your audience the whole time”) rather than the general (“well done”); the specific is what gets repeated.',
      'Let an anxious student hold their card, but do not allow a full script to be read out.',
    ],
    differentiation: 'Support: a topic with a ready example from the textbook, a card of sentence starters (“Have you ever wondered…?”, “I am going to tell you about…”, “So the key point is…”), and speaking in the small circle only. Stretch: present without a card, or take the “persuade your audience” topic and answer two questions instead of one.',
    assessment: 'The audience feedback cards on the five criteria (not general approval), and the speaker’s reflection on the back of their card: do they see what their audience saw? The accuracy of each talk’s content is yours to judge.',
  };
}

// ─── Peer teaching ───────────────────────────────────────────────────────────
//
// Added 2026-12-04. Not the jigsaw with pairs: the jigsaw pools parts into ONE
// group answer and checks it by asking a random member to present it. Peer
// teaching makes each student the teacher of one item for one partner, and
// proves the teaching by the PARTNER solving a fresh item alone. The tutor's
// result is the learner's success — that is what makes a student explain
// rather than dictate.
//
// | `peer-teaching` | pairs; each learns a different card, teaches it (the learner holds the pen), swaps, then each solves a new item unaided |

interface TeachCard { learn: string; key: string; check: string; checkKey: string | null }

/** Two cards per pair — A's and B's — each a thing to learn and a fresh check. */
function teachCards(ctx: ActivityBlueprintContext): [TeachCard, TeachCard] {
  const ar = ctx.lang === 'ar';
  const stem = (p: PracticeWQ) => p.text.split('\n\n')[0]!.trim();
  // The tutor learns the item from its working when a person wrote and checked
  // one, else from the answer alone — never from a derived solution.
  const keyOf = (p: PracticeWQ) => (p.steps?.length
    ? `${p.steps.join(ar ? ' ← ' : ' → ')}${ar ? ' — الإجابة: ' : ' — answer: '}${p.answer}`
    : (ar ? `الإجابة: ${p.answer}` : `Answer: ${p.answer}`));
  const teachBack = (what: string) => (ar
    ? `اشرح ${what} بكلماتك، وأعطِ مثالًا جديدًا لم يذكره زميلك`
    : `Explain ${what} in your own words, with a new example your partner did not use`);
  if (ctx.practice.length >= 2) {
    const ps = ctx.practice;
    // The proof is only a proof when the check asks the same KIND of question
    // as the card that was taught. The bank's draws are not in kind order (a
    // Law of Sines batch can go side, angle, angle, side), so pair by kind,
    // never by position; a card with no item of its kind is checked by
    // explaining it back instead of by an unrelated question.
    const alike = (i: number, j: number) => sameKind(stemFrame(stem(ps[i]!)), stemFrame(stem(ps[j]!)));
    // Two disjoint same-kind pairs from the whole draw, topped up with unchecked cards.
    const used = new Set<number>();
    const pairs: Array<[number, number | null]> = [];
    for (let i = 0; i < ps.length && pairs.length < 2; i++) {
      const j = used.has(i) ? -1 : ps.findIndex((_, k) => k > i && !used.has(k) && alike(i, k));
      if (j < 0) continue;
      used.add(i).add(j);
      pairs.push([i, j]);
    }
    for (let i = 0; i < ps.length && pairs.length < 2; i++) {
      if (!used.has(i)) pairs.push([i, null]);
    }
    const card = ([i, j]: [number, number | null]): TeachCard => {
      const p = ps[i]!;
      const c = j === null ? null : ps[j]!;
      return {
        learn: stem(p),
        key: keyOf(p),
        check: c ? stem(c) : teachBack(ar ? `طريقة حل «${stem(p)}»` : `how to solve “${stem(p)}”`),
        checkKey: c ? c.answer : null,
      };
    };
    return [card(pairs[0]!), card(pairs[1]!)];
  }
  const cs = concepts(ctx, 2);
  const a = cs[0] ?? ctx.topic;
  const b = cs[1] ?? (ar ? `خطأ شائع في «${ctx.topic}» وكيف نتجنّبه` : `a common mistake with “${ctx.topic}” and how to avoid it`);
  const fromBook = ar ? 'من الكتاب: التعريف، ومثال الدرس، وخطأ يقع فيه الطلبة' : 'from the textbook: the definition, the lesson’s example, and a mistake students make';
  return [
    { learn: ar ? `«${a}»` : `“${a}”`, key: fromBook, check: teachBack(ar ? `«${a}»` : `“${a}”`), checkKey: null },
    { learn: ar ? `«${b}»` : `“${b}”`, key: fromBook, check: teachBack(ar ? `«${b}»` : `“${b}”`), checkKey: null },
  ];
}

function peerTeachingAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.6, 1.8, 1.8, 1.4]);
  const keys = [a, b].filter(c => c.checkKey).map(c => c.checkKey);
  return {
    titleSuffix: 'تعليم الأقران',
    groupSize: 'أزواج: كل طالب معلّم لزميله في بطاقة، ومتعلّم منه في الأخرى',
    objective: `أن يعلّم كل طالب زميله جزءًا من ${ctx.topic} حتى يستطيع الزميل حلّ سؤال جديد عليه وحده`,
    materials: [
      'بطاقتا تعليم لكل زوج (أ و ب)، على كل بطاقة سؤال مع حلّه',
      'بطاقتا تحقّق مغلقتان لكل زوج، في كل منهما مهمة جديدة من نوع ما على بطاقة التعليم، لا تُفتح إلا في الخطوة الأخيرة',
      'قلم واحد وورقة لكل زوج',
    ],
    steps: steps([
      ['الأزواج والبطاقات', `قسّم الصف أزواجًا، وأعطِ الطالب (أ) البطاقة (أ) والطالب (ب) البطاقة (ب)، ولا يرى أحد بطاقة زميله:\nأ) تعلّم لتعلّم: ${a.learn}\n(على البطاقة: ${a.key})\nب) تعلّم لتعلّم: ${b.learn}\n(على البطاقة: ${b.key})\nأعلن القاعدة من الآن: درجتك في هذا النشاط هي ما يستطيع زميلك فعله وحده في النهاية.`],
      ['تعلّم لتعلّم', 'يدرس كل طالب بطاقته وحده، ثم يكتب خطة تعليم من ثلاثة أسطر: الفكرة الأساسية في جملة، وخطأ سيحذّر زميله منه، وسؤالًا يتأكد به أن زميله فهم. يجتمع كل أصحاب البطاقة (أ) دقيقة واحدة ليقارنوا خططهم، وكذلك أصحاب (ب). تجوّل وصحّح أي فهم خاطئ الآن، قبل أن ينتقل إلى زميل.'],
      ['الجولة الأولى: (أ) يعلّم (ب)', 'القلم مع المتعلّم لا مع المعلّم: يشرح (أ) ويسأل، و(ب) هو من يكتب الحل خطوة خطوة. لا يكتب (أ) شيئًا ولا يعطي الإجابة؛ إن أخطأ (ب) يسأله «لماذا كتبت هذا؟» حتى يصل بنفسه. في النهاية يطرح (أ) سؤال خطته، ويجيب (ب) دون النظر إلى الورقة.'],
      ['الجولة الثانية: (ب) يعلّم (أ)', 'تبادلا الدورين بالقواعد نفسها: يشرح (ب) بطاقته، و(أ) يمسك القلم ويكتب، ثم يجيب (أ) عن سؤال التحقق الذي أعدّه (ب).'],
      ['البرهان: كلٌّ وحده', `افتح بطاقتي التحقق: يأخذ (ب) التحقق مما علّمه (أ)، ويأخذ (أ) التحقق مما علّمه (ب) — كلٌّ وحده، بلا كلام ولا ورقة الجولة:\nسؤال (ب): ${a.check}\nسؤال (أ): ${b.check}\nثم يصحّح كل معلّم ورقة زميله أمامه ويشرح له أي خطأ.${keys.length ? `\n(للمعلم — الإجابات: ${keys.join(' ؛ ')})` : ''}`],
    ], mins),
    teacherTips: [
      'قاعدة «القلم مع المتعلّم» هي النشاط كله: إن أمسك المعلّم الصغير القلم صار يحلّ وزميله يتفرّج، ولم يتعلّم أحد.',
      'التحقق في الخطوة الأخيرة بسؤال جديد، لا بالسؤال الذي شُرح: من حفظ خطوات زميله دون أن يفهمها يظهر هنا.',
      'اجعل الأزواج متقاربة المستوى أو متوسطة الفارق؛ الفارق الكبير يحوّل الجولتين إلى طالب يملي وآخر ينسخ.',
      'تدخّل في خطوة «تعلّم لتعلّم» لا في الجولتين: الخطأ الذي يُصحَّح قبل الشرح لا ينتقل إلى زميل.',
    ],
    differentiation: 'للمتردّدين: البطاقة الأقصر، مع بدايات جمل للمعلّم («أول شيء نفعله…»، «انتبه هنا لأن…»، «حاول أنت الآن…»). للمتقدمين: عليهم أن يعلّموا بمثال من عندهم غير الذي على البطاقة، وأن يتوقّعوا خطأً ثانيًا قد يقع فيه زميلهم.',
    assessment: 'سؤالا التحقق في الخطوة الأخيرة: نجاح (ب) في سؤاله دليل على تعليم (أ)، والعكس. سجّل لكل زوج النتيجتين؛ الزوج الذي أخطأ فيه الطرفان يحتاج إعادة شرح منك، والذي أخطأ فيه طرف واحد يكشف أيّ البطاقتين شُرحت ضعيفًا.',
  };
}

function peerTeachingEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.6, 1.8, 1.8, 1.4]);
  const keys = [a, b].filter(c => c.checkKey).map(c => c.checkKey);
  return {
    titleSuffix: 'Peer Teaching',
    groupSize: 'Pairs: each student is the teacher of one card and the learner of the other',
    objective: `Each student teaches a partner part of ${ctx.topic} until the partner can solve a new question on it alone`,
    materials: [
      'Two teaching cards per pair (A and B), each with a question and its solution',
      'Two sealed check cards per pair, each a new task of the same kind as a teaching card, opened only in the last step',
      'One pen and one sheet per pair',
    ],
    steps: steps([
      ['Pairs and cards', `Put the class in pairs and give student A card A and student B card B; nobody sees their partner’s card:\nA) Learn it to teach it: ${a.learn}\n(On the card: ${a.key})\nB) Learn it to teach it: ${b.learn}\n(On the card: ${b.key})\nAnnounce the rule now: your score in this activity is what your partner can do alone at the end.`],
      ['Learn it to teach it', 'Each student studies their card alone, then writes a three-line teaching plan: the key idea in one sentence, a mistake to warn their partner about, and one question to check their partner understood. Everyone holding card A meets for one minute to compare plans, and the same for card B. Circulate and correct any misunderstanding now, before it reaches a partner.'],
      ['Round one: A teaches B', 'The learner holds the pen, not the teacher: A explains and asks, and B writes the solution step by step. A writes nothing and never gives the answer; if B goes wrong, A asks “why did you write that?” until B gets there. At the end A asks the check question from the plan, and B answers without looking at the sheet.'],
      ['Round two: B teaches A', 'Swap roles under the same rules: B explains card B, A holds the pen and writes, then answers the check question B prepared.'],
      ['The proof: each alone', `Open the check cards: B takes the check on what A taught, and A the check on what B taught — each alone, no talking, no round sheet:\nB’s question: ${a.check}\nA’s question: ${b.check}\nThen each teacher marks their partner’s answer in front of them and explains any mistake.${keys.length ? `\n(Teacher key: ${keys.join('; ')})` : ''}`],
    ], mins),
    teacherTips: [
      '“The learner holds the pen” is the whole activity: if the student teacher holds it, they solve while their partner watches, and nobody learns.',
      'The last step checks with a new question, not the one that was taught: a student who memorised the partner’s steps without understanding them shows up here.',
      'Pair students of similar or moderately different levels; a large gap turns both rounds into one student dictating and the other copying.',
      'Step in during “learn it to teach it”, not during the rounds: a mistake corrected before the teaching does not reach a partner.',
    ],
    differentiation: 'Support: the shorter card, with sentence starters for the teacher (“The first thing we do is…”, “Careful here because…”, “Now you try…”). Stretch: teach with an example of their own, not the one on the card, and anticipate a second mistake their partner might make.',
    assessment: 'The two check questions in the last step: B’s success on theirs is the evidence of A’s teaching, and the other way round. Record both results per pair; a pair where both went wrong needs you to reteach, and a pair where one went wrong shows which card was taught weakly.',
  };
}

// ─── Think-pair-share ────────────────────────────────────────────────────────
//
// Added 2026-12-04. The discussion format USES a think-pair-share stage, once,
// around one contestable claim and two votes. This is the routine itself, run
// three times on questions that have answers and climb (do → apply → explain
// why): silent written thinking before anyone talks, a pair that must write
// ONE answer better than either alone, and a share where a drawn name answers
// for the pair, so every pair prepares to be called.
//
// | `think-pair-share` | three timed think → pair → share cycles on rising questions; a joint answer; random calling; no claim, no vote |

/** The three cycle questions, each with the teacher's answer when one is known. */
function tpsQuestions(ctx: ActivityBlueprintContext): Array<{ q: string; key: string | null }> {
  const ar = ctx.lang === 'ar';
  const stem = (p: PracticeWQ) => p.text.split('\n\n')[0]!.trim();
  const ps = ctx.practice;
  if (ps.length >= 2) {
    // The third question asks WHY of the second, so the last cycle is an
    // explanation, not a third calculation — that is the climb.
    // A maths item is solved in steps; a chemistry item is often a description
    // with no step to justify, so it asks why the ANSWER holds.
    const why = ctx.math
      ? (ar
        ? 'لماذا كانت خطوتك الأولى في السؤال الثاني صحيحة؟ اكتب القاعدة التي تبرّرها. وما الذي كان سيتغيّر لو اختلفت المعطيات؟'
        : 'Why was your first step on question two right? Write the rule that justifies it. What would change if the givens were different?')
      : (ar
        ? 'لماذا تصحّ إجابتك عن السؤال الثاني؟ اكتب المفهوم أو القاعدة من الدرس التي تبرّرها.'
        : 'Why is your answer to question two right? Write the idea or rule from the lesson that justifies it.');
    return [
      { q: stem(ps[0]!), key: ps[0]!.answer },
      { q: stem(ps[1]!), key: ps[1]!.answer },
      { q: why, key: null },
    ];
  }
  const cs = concepts(ctx, 2);
  const a = cs[0] ?? ctx.topic;
  const b = cs[1] ?? ctx.topic;
  return ar
    ? [
        { q: `ما المقصود بـ«${a}»؟ اكتبه بجملة واحدة.`, key: null },
        { q: `أعطِ مثالًا على «${b}» لم يرد في الكتاب.`, key: null },
        { q: `لماذا يخطئ الطلبة عادةً في «${a}»؟ وكيف نتجنّب الخطأ؟`, key: null },
      ]
    : [
        { q: `What does “${a}” mean? Write it in one sentence.`, key: null },
        { q: `Give an example of “${b}” that is not in the textbook.`, key: null },
        { q: `Why do students usually go wrong with “${a}”, and how do we avoid it?`, key: null },
      ];
}

function thinkPairShareAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const qs = tpsQuestions(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.6, 1.6, 1.8, 0.8]);
  const cycle = (i: number, m: number) => {
    const think = Math.max(1, Math.round(m * 0.3));
    const pair = Math.max(1, Math.round(m * 0.35));
    return `السؤال ${i + 1} على السبورة:\n${qs[i]!.q}\n• فكّر (${arMinutes(think)}): صمت تام، وكل طالب يكتب إجابته على ورقته قبل أي كلام.\n• زاوج (${arMinutes(pair)}): يقرأ كلٌّ إجابته لزميله، ويكتبان معًا إجابة **واحدة** أفضل من الإجابتين، ويضعان خطًا تحت ما اختلفا فيه.\n• شارك: اسحب عود اسم؛ صاحب الاسم يجيب باسم الزوج («نحن رأينا…»)، والصف يشير بالإبهام: موافق / غير متأكد / مخالف. اسحب اسمًا ثانيًا من زوج خالف، ثم ثبّت الإجابة الصحيحة على السبورة قبل الانتقال.${qs[i]!.key ? `\n(للمعلم — الإجابة: ${qs[i]!.key})` : ''}`;
  };
  return {
    titleSuffix: 'فكّر – زاوج – شارك',
    groupSize: 'أزواج ثابتة طوال النشاط، والمشاركة أمام الصف كله',
    objective: `أن يصوغ الطالب إجابته عن أسئلة في ${ctx.topic} وحده أولًا، ثم يحسّنها مع زميله، ويستطيع عرضها باسم الزوج إن نودي عليه`,
    materials: [
      'الأسئلة الثلاثة معدّة للعرض واحدًا بعد الآخر',
      'ورقة لكل طالب مقسومة ثلاثة أجزاء: إجابتي / إجابتنا / ما تغيّر',
      'أعواد أو بطاقات بأسماء الطلبة للسحب العشوائي',
      'مؤقت ظاهر',
    ],
    steps: steps([
      ['الأزواج والقواعد', 'ثبّت الأزواج (الجار المجاور)، ووزّع الورقة الثلاثية. أعلن القواعد الثلاث قبل السؤال الأول: لا كلام قبل أن تكتب، والإجابة المشتركة يجب أن تكون أفضل من إجابتيكما، ومن يُسحب اسمه يجيب باسم زوجه — فكل طالب يجب أن يستطيع شرح إجابة الزوج.'],
      ['الدورة الأولى', cycle(0, mins[1]!)],
      ['الدورة الثانية', cycle(1, mins[2]!)],
      ['الدورة الثالثة: لماذا؟', cycle(2, mins[3]!)],
      ['ما الذي غيّره زميلك؟', 'يكتب كل طالب وحده في الجزء الثالث من ورقته: إجابة واحدة تغيّرت بعد حديثه مع زميله، وما الذي غيّرها. اجمع الأوراق.'],
    ], mins),
    teacherTips: [
      'الكتابة قبل الكلام هي ما يجعل «فكّر» تفكيرًا: بلاها يسبق الطالب الأسرع ويكتفي الآخر بالموافقة.',
      'اسحب الأسماء دائمًا ولا تنادِ المتطوّعين؛ السحب هو ما يجعل كل زوج يستعدّ، وكل طالب يفهم إجابة زميله.',
      'لا تنتقل إلى السؤال التالي قبل أن تثبت الإجابة الصحيحة على السبورة، فالدورة التالية تبني عليها.',
      'التزم بالمؤقت في «فكّر» حتى لو بدا الصمت طويلًا؛ الطلبة الأبطأ يحتاجون هذه الثواني بالذات.',
    ],
    differentiation: 'للمتردّدين: بداية جملة مطبوعة لكل مرحلة («أظن أن… لأن…»، «اتفقنا على… واختلفنا في…»)، ويُسمح لهم بقراءة إجابة الزوج من الورقة. للمتقدمين: في «زاوج» يكتبون أيضًا إجابة خاطئة شائعة وسبب خطئها.',
    assessment: 'الورقة الثلاثية: الجزء الأول يبيّن ما عرفه الطالب وحده، والثاني ما وصل إليه الزوج، والثالث هل استفاد من زميله. وإجابات الأسماء المسحوبة في «شارك» عيّنة عشوائية من الصف لا من المتطوّعين.',
  };
}

function thinkPairShareEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const qs = tpsQuestions(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.6, 1.6, 1.8, 0.8]);
  const cycle = (i: number, m: number) => {
    const think = Math.max(1, Math.round(m * 0.3));
    const pair = Math.max(1, Math.round(m * 0.35));
    return `Question ${i + 1} on the board:\n${qs[i]!.q}\n• Think (${think} minute${think === 1 ? '' : 's'}): total silence, and every student writes an answer on their sheet before anyone talks.\n• Pair (${pair} minute${pair === 1 ? '' : 's'}): each reads their answer to their partner, they write **one** answer together that is better than both, and underline where they differed.\n• Share: draw a name stick; that student answers for the pair (“We think…”), and the class shows a thumb: agree / unsure / disagree. Draw a second name from a pair that disagreed, then fix the correct answer on the board before moving on.${qs[i]!.key ? `\n(Teacher key: ${qs[i]!.key})` : ''}`;
  };
  return {
    titleSuffix: 'Think-Pair-Share',
    groupSize: 'Fixed pairs for the whole activity, sharing with the whole class',
    objective: `Students form an answer to questions on ${ctx.topic} alone first, improve it with a partner, and can present it for the pair if called`,
    materials: [
      'The three questions ready to show one after another',
      'A sheet per student in three parts: my answer / our answer / what changed',
      'Name sticks or cards for random calling',
      'A visible timer',
    ],
    steps: steps([
      ['Pairs and rules', 'Fix the pairs (the student next to you) and hand out the three-part sheet. Announce the three rules before the first question: no talking until you have written, the joint answer must be better than both of yours, and whoever’s name is drawn answers for their pair — so every student must be able to explain the pair’s answer.'],
      ['Cycle one', cycle(0, mins[1]!)],
      ['Cycle two', cycle(1, mins[2]!)],
      ['Cycle three: why?', cycle(2, mins[3]!)],
      ['What did your partner change?', 'Each student writes alone in the third part of the sheet: one answer that changed after talking to their partner, and what changed it. Collect the sheets.'],
    ], mins),
    teacherTips: [
      'Writing before talking is what makes “think” thinking: without it the faster student goes first and the other just agrees.',
      'Always draw names, never take volunteers; drawing is what makes every pair prepare, and every student understand their partner’s answer.',
      'Do not move to the next question before the correct answer is on the board, since the next cycle builds on it.',
      'Hold the timer in “think” even if the silence feels long; slower students need exactly those seconds.',
    ],
    differentiation: 'Support: printed sentence starters for each stage (“I think… because…”, “We agreed on… and differed on…”), and they may read the pair’s answer from the sheet. Stretch: during “pair” they also write a common wrong answer and why it is wrong.',
    assessment: 'The three-part sheet: part one shows what the student knew alone, part two what the pair reached, part three whether they gained from their partner. The answers of drawn names in “share” are a random sample of the class, not of volunteers.',
  };
}

// ─── Registry ────────────────────────────────────────────────────────────────

// ─── Press conference ────────────────────────────────────────────────────────
//
// Added 2026-12-05. The question-asking format. Not a presentation (the expert
// never gives a talk: the reporters' questions drive every word they say), not
// the debate (nobody takes a side) and not peer teaching (the audience is a
// group of reporters, and what they hand in is a written report, not a solved
// item). The skill it trains is the one the others do not: asking a question,
// listening to the answer, and asking again FROM it.
//
// | `press-conference` | groups of ~5: two experts, each on a different card, and reporters who write a three-rung question ladder, ask in turn, then write a short news report the expert checks |

function pressConferenceAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.4, 3.2, 1.5, 1.1]);
  return {
    titleSuffix: 'مؤتمر صحفي',
    groupSize: 'مجموعات من 5 طلبة: خبيران وثلاثة صحفيين',
    objective: `أن يطرح الطالب أسئلة تتدرّج من التحقّق إلى الفهم إلى المتابعة، وأن يستمع لإجابة زميله ويبني سؤاله التالي عليها، ثم يكتب خبرًا قصيرًا دقيقًا عن ${ctx.topic}`,
    materials: [
      'بطاقتان للخبيرين، على كل بطاقة سؤال من الدرس مع حلّه',
      'سلّم الأسئلة الثلاثة مكتوبًا على السبورة',
      'ورقة لكل صحفي: ثلاثة أسئلة، ثم ثلاثة أسطر ملاحظات، ثم الخبر',
      'مؤقت وقلم «ميكروفون» يمرَّر بين المتحدثين',
    ],
    steps: steps([
      ['الأدوار وسلّم الأسئلة', `قسّم الصف إلى مجموعات من 5: خبيران (أ) و(ب) وثلاثة صحفيين. اكتب سلّم الأسئلة على السبورة:\n(1) سؤال يتحقّق من معلومة: «هل…؟»، «كم…؟»، «ما…؟»\n(2) سؤال يطلب الفهم: «كيف…؟»، «لماذا…؟»\n(3) سؤال متابعة يبدأ من كلام الخبير: «ذكرتَ أنّ… فماذا لو…؟»\nمثّل مع طالب سؤالًا من الدرجة الثالثة ليرى كيف يُبنى على الجواب، لا على ما كتبه الصحفي مسبقًا.\nأعلن مجال كل خبير: الخبير (أ) في «${a.learn}»، والخبير (ب) في «${b.learn}».`],
      ['الخبيران يستعدّان والصحفيون يكتبون', `الخبير (أ) يدرس بطاقته وحده، والخبير (ب) بطاقته، ويستعدّ كل منهما ليجيب بكلماته لا بقراءة البطاقة. الصحفيون لا يرون البطاقتين: يكتب كل صحفي ثلاثة أسئلة لكل خبير بحسب السلّم (واحد من كل درجة، ويترك مكان المتابعة فارغًا لأنها تُكتب أثناء الاستماع).\nبطاقة الخبير (أ):\n${a.learn}\n(للمعلم — ${a.key}.)\nبطاقة الخبير (ب):\n${b.learn}\n(للمعلم — ${b.key}.)`],
      ['المؤتمر الصحفي', 'الجولة الأولى: الخبير (أ) أمام صحفيّي مجموعته. يسأل كل صحفي بالتناوب سؤاله من الدرجة (1) ثم (2)، ثم يسأل سؤال متابعة يبدأ من جملة قالها الخبير. يسجّل في ورقته ثلاثة أسطر مما سمع. الجولة الثانية: الخبير (ب) بالطريقة نفسها.\nقواعد معلنة: الخبير يجيب بكلماته ولا يقرأ بطاقته؛ وإن لم يعرف يقول «لا أعرف بعد» ولا يخمّن؛ ولا يُكرَّر سؤال سبق طرحه؛ ولا يجيب الخبير بنعم أو لا فقط.'],
      ['الخبر', 'يكتب كل صحفي خبرًا من ثلاثة أسطر: عنوان من جملة، وما قاله الخبير مع معلومة واحدة محدّدة، وسؤال بقي بلا جواب. يعطي الخبر لخبيره فيقرأه ويوقّع: «دقيق» أو يصحّح معلومة واحدة بقلم مختلف. وأنت تراجع الأخبار التي صحّحها الخبراء أولًا.'],
      ['أفضل سؤال متابعة', 'تختار كل مجموعة أفضل سؤال متابعة سمعته، فيقرؤه صاحبه مع الجملة التي بُني عليها. اكتب بعضها على السبورة، واذكر لماذا كان جيدًا: لأنه لا يُسأل إلا بعد سماع الجواب. ثم ثبّت الإجابة الصحيحة للبطاقتين.'],
    ], mins),
    teacherTips: [
      'مهارة هذا النشاط هي سؤال المتابعة. مثّل أنت واحدًا قبل البدء؛ فمن لم يرَ كيف يُبنى السؤال على الجواب يكتب ثلاثة أسئلة مستقلة ويقرؤها.',
      'ليس عرضًا: الخبير لا يلقي كلمة، بل يجيب عن سؤال واحد كل مرة، وهذا ما يجعله أسهل على الطالب الخجول من العرض الشفهي.',
      'اختر الخبيرين ممن يفهمون البطاقة، وبدّل الأدوار في الحصة القادمة حتى يمرّ كل طالب بالدورين.',
      'مراجعة الخبير للخبر تعني أن الخبير يعرف ما قاله، فإن وقّع على خبر فيه خطأ فاسأله عن الجواب الصحيح.',
    ],
    differentiation: 'للمتردّدين: بطاقة بدايات أسئلة («كيف…؟»، «لماذا…؟»، «ذكرتَ أنّ…»)، وللخبير بطاقة فيها الخطوة الأولى من الحل مكتوبة. للمتقدمين: سؤال متابعة «متشكّك» يعترض على الجواب أو يطلب مثالًا مضادًّا، وخبر بأربعة أسطر يقارن فيه بين إجابتي الخبيرين.',
    assessment: 'أوراق الصحفيين: هل في كل ورقة سؤال من كل درجة، وهل يبدأ سؤال المتابعة فعلًا من جملة قالها الخبير؟ والأخبار الموقّعة: دقة المعلومة التي وثّقها الخبير. وإجابات الخبيرين بكلماتهما لا بالقراءة، وتحكم أنت على صحتها بمفتاح البطاقتين.',
  };
}

function pressConferenceEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.4, 3.2, 1.5, 1.1]);
  return {
    titleSuffix: 'Press Conference',
    groupSize: 'Groups of 5: two experts and three reporters',
    objective: `Each student asks questions that climb from checking, to understanding, to following up; listens to a classmate’s answer and builds the next question on it; then writes a short, accurate news report on ${ctx.topic}`,
    materials: [
      'Two expert cards, each a question from the lesson with its solution',
      'The three-rung question ladder written on the board',
      'A sheet per reporter: three questions, then three lines of notes, then the report',
      'A timer, and a “microphone” pen passed between speakers',
    ],
    steps: steps([
      ['Roles and the question ladder', `Split the class into groups of 5: two experts, (A) and (B), and three reporters. Write the question ladder on the board:\n(1) a question that checks a fact: “Is…?”, “How many…?”, “What is…?”\n(2) a question that asks for understanding: “How…?”, “Why…?”\n(3) a follow-up that starts from what the expert said: “You said… so what if…?”\nAct out a rung-three question with one student so they see it is built on the answer, not on what the reporter wrote beforehand.\nAnnounce each expert’s beat: Expert (A) on “${a.learn}”, Expert (B) on “${b.learn}”.`],
      ['Experts prepare, reporters write', `Expert (A) studies their card alone, and Expert (B) theirs; each prepares to answer in their own words, not by reading the card. The reporters do not see the cards: each reporter writes three questions for each expert following the ladder (one of each rung, leaving the follow-up blank because it is written while listening).\nExpert (A)’s card:\n${a.learn}\n(For the teacher — ${a.key}.)\nExpert (B)’s card:\n${b.learn}\n(For the teacher — ${b.key}.)`],
      ['The press conference', 'Round one: Expert (A) faces their group’s reporters. Each reporter in turn asks their rung-1 then rung-2 question, then a follow-up that starts from a sentence the expert said. They note three lines of what they heard. Round two: Expert (B), the same way.\nAnnounced rules: the expert answers in their own words and does not read the card; if they do not know they say “I don’t know yet” and do not guess; a question already asked is not repeated; and the expert does not answer with only yes or no.'],
      ['The report', 'Each reporter writes a three-line report: a one-sentence headline, what the expert said with one specific fact, and one question that is still unanswered. They hand it to their expert, who reads it and signs “accurate”, or corrects one fact in a different pen. You check the reports the experts corrected first.'],
      ['The best follow-up', 'Each group picks the best follow-up question it heard, and its asker reads it with the sentence it was built on. Put some on the board and say why they were good: they could only be asked after hearing the answer. Then confirm the correct answer to both cards.'],
    ], mins),
    teacherTips: [
      'The skill here is the follow-up. Model one yourself before starting; a student who has not seen a question built on an answer writes three separate questions and reads them out.',
      'It is not a presentation: the expert gives no speech but answers one question at a time, which makes it easier than an oral presentation for a shy student.',
      'Choose experts who understand the card, and swap roles next lesson so everyone does both.',
      'The expert checking the report means the expert knows what they said; if they sign a report with a mistake in it, ask them the correct answer.',
    ],
    differentiation: 'Support: a card of question starters (“How…?”, “Why…?”, “You said…”), and for the expert a card with the first step of the solution written in. Stretch: a sceptical follow-up that challenges the answer or asks for a counter-example, and a four-line report that compares the two experts’ answers.',
    assessment: 'The reporters’ sheets: is there a question of every rung, and does the follow-up really start from a sentence the expert said? The signed reports: the accuracy of the fact the expert vouched for. The experts’ answers in their own words rather than read out, which you judge against the key to the two cards.',
  };
}

// ─── Gallery walk ────────────────────────────────────────────────────────────
//
// Added 2026-12-06. The feedback format. Not peer teaching (nobody teaches a
// partner one to one and nobody is tested on a fresh item), not the jigsaw
// (the parts are not pooled) and not the press conference (the audience does
// not interview an expert). What it trains is the thing none of the others do:
// reading a classmate's working line by line, saying what is clear and asking
// what is not, in a form that is specific rather than «أحسنت».
//
// | `gallery-walk` | pairs; each pair solves one card on a poster and circles the step they expect others to get wrong; one of the pair hosts it while the other visits another poster and leaves a star (a clear step, and why) and a question (a step they do not see the reason for); then they swap, and each pair fixes one thing |

function galleryWalkAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.8, 3.2, 1.3, 0.9]);
  return {
    titleSuffix: 'جولة المعرض',
    groupSize: 'أزواج، لكل زوج ملصق يقف عنده أحدهما ويزور الآخر ملصقًا غيره',
    objective: `أن يقرأ الطالب حلّ زميله في ${ctx.topic} خطوة خطوة، فيقول أي خطوة واضحة ولماذا، ويسأل عن خطوة لم يفهم سببها، ثم يعدّل حلّه بناءً على ما سمعه`,
    materials: [
      'ورقة كبيرة (ملصق) وقلم عريض لكل زوج',
      'بطاقتان للسؤالين (أ) و(ب) من الدرس',
      'ورقتان لاصقتان لكل زائر في كل محطة: واحدة لـ«نجمة» وواحدة لـ«سؤال»',
      'مؤقت، وقلم بلون مختلف لتعديل الملصق في النهاية',
    ],
    steps: steps([
      ['الأزواج والملصقات وقاعدة التعليق', `قسّم الصف أزواجًا، وأعطِ كل زوج ملصقًا وبطاقة، بالتناوب بين (أ) و(ب) حتى يتجاور زوجان مختلفا البطاقة:\nبطاقة (أ): ${a.learn}\nبطاقة (ب): ${b.learn}\nأعلن قاعدة التعليق قبل أي عمل: يترك الزائر ملاحظتين فقط. «نجمة» لخطوة واضحة مع سبب وضوحها. «سؤال» عن خطوة لم يفهم لماذا حدثت. ولا يكتب «صح» أو «خطأ» ولا «أحسنتم» وحدها.`],
      ['ملصق لكل زوج', `يحلّ كل زوج سؤال بطاقته على الملصق بخط يُقرأ من مترين: كل خطوة في سطر، وبجانبها سبب الخطوة. ثم يضع الزوج دائرة حول الخطوة التي يتوقّع أن يخطئ فيها زملاؤهم، ويعلّق الملصق في محطته.\n(للمعلم — بطاقة (أ): ${a.key}. بطاقة (ب): ${b.key}.) مرّ على الملصقات واسأل أصحاب أي ملصق فيه خطأ سؤالًا لا يعطيهم الجواب.`],
      ['الجولة', 'جولتان، مدة كل منهما بحسب المؤقت. في الجولة الأولى يبقى أحد الزوج مضيفًا عند ملصقه، ويذهب الآخر إلى ملصق زوج غير زوجه. يقرأ الزائر الحل سطرًا سطرًا ويترك نجمة وسؤالًا، ويقول السؤال بصوته. لا يشرح المضيف إلا إذا سُئل، ولا يغيّر الملصق أثناء الزيارة، وإن لم يعرف جوابًا يقول «لا أعرف بعد» ويسجّل السؤال. في الجولة الثانية يتبادل الزوجان الدورين وتنتقل الزيارة إلى ملصق ثالث.'],
      ['العودة إلى ملصقنا', 'يعود الزوجان إلى ملصقهما فيقرآن الملاحظات معًا ويفرزانها: سؤال أجبنا عنه، وسؤال كشف خطأً عندنا. يعدّل الزوج ملصقه في خطوة واحدة على الأقل بقلم بلون مختلف، ويكتب جملة: «غيّرنا… لأنّ زميلنا سأل…».'],
      ['سؤال المعرض', 'اجمع الأسئلة وانظر أيّها تكرّر. اقرأ بصوت عالٍ السؤال الأكثر تكرارًا ودع صاحب الملصق يجيب. ثم اذكر الإجابة الصحيحة للبطاقتين، وبيّن أي نجمة كانت محددة وأيّها كانت عامة.'],
    ], mins),
    teacherTips: [
      'قاعدة «نجمة بسبب وسؤال عن سبب» هي النشاط كله: نجمة بلا سبب هي «أحسنت»، وسؤال عن شيء لا يخص الحل لا يفيد صاحب الملصق. اكتب مثالًا لكل منهما على السبورة قبل البدء.',
      'الدائرة حول الخطوة المتوقّع خطؤها تجعل صاحب الملصق يفكّر في أخطاء غيره قبل أن يُسأل، وتعطي الزائر مكانًا يبدأ منه.',
      'اجعل المضيف صامتًا ما لم يُسأل؛ المضيف الذي يشرح كل شيء يمنع الزائر من أن يقرأ الحل.',
      'لا تصحّح الملصقات أثناء الجولة: الخطأ الذي يكتشفه زميل أقوى أثرًا مما تقوله أنت، وأنت تعلّق في النهاية.',
    ],
    differentiation: 'للمتردّدين: بطاقة بدايات (نجمة: «الخطوة … واضحة لأنّ…»، سؤال: «لماذا … في الخطوة …؟»)، وسؤال مقروء بصوت المعلم إن لزم. للمتقدمين: ملصق بسؤال واحد، ويضيف الزائر ملاحظة ثالثة: طريقة أخرى للحل، أو حالة قد لا يصحّ فيها الحل.',
    assessment: 'الملصقات بعد التعديل: هل خطوة واحدة على الأقل تغيّرت بسبب سؤال، وهل جملة «غيّرنا…» تذكر السؤال؟ والملاحظات اللاصقة: هل لكل نجمة سبب، وهل كل سؤال عن خطوة محددة؟ وصحة حلّ كل ملصق تحكم عليها أنت بمفتاح البطاقتين.',
  };
}

function galleryWalkEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.8, 1.8, 3.2, 1.3, 0.9]);
  return {
    titleSuffix: 'Gallery Walk',
    groupSize: 'Pairs, each with a poster that one of them hosts while the other visits someone else’s',
    objective: `Each student reads a classmate’s working on ${ctx.topic} line by line, says which step is clear and why, asks about a step whose reason they cannot see, and then changes their own working in response`,
    materials: [
      'A large sheet (poster) and a thick marker per pair',
      'Cards for questions (A) and (B) from the lesson',
      'Two sticky notes per visitor at each station: one for a “star” and one for a “question”',
      'A timer, and a pen of another colour for changing the poster at the end',
    ],
    steps: steps([
      ['Pairs, posters and the comment rule', `Split the class into pairs and give each pair a poster and a card, alternating (A) and (B) so that two pairs with different cards sit next to each other:\nCard (A): ${a.learn}\nCard (B): ${b.learn}\nAnnounce the comment rule before any work: a visitor leaves exactly two notes. A “star” for a clear step, with the reason it is clear. A “question” about a step whose reason they cannot see. No “right” or “wrong”, and no “well done” on its own.`],
      ['A poster per pair', `Each pair solves its card on the poster in writing readable from two metres: one step per line with the reason for the step beside it. Then the pair circles the step they expect classmates to get wrong, and hangs the poster at its station.\n(For the teacher — Card (A): ${a.key}. Card (B): ${b.key}.) Walk past the posters and ask the authors of any poster with a mistake a question that does not give the answer away.`],
      ['The walk', 'Two rounds, each as long as the timer says. In round one one of each pair stays as host at their poster and the other goes to the poster of a different pair. The visitor reads the working line by line, leaves a star and a question, and says the question aloud. The host explains only when asked, does not change the poster during the visit, and if they cannot answer says “I don’t know yet” and notes the question. In round two the pair swap roles and the visit moves to a third poster.'],
      ['Back at our poster', 'Each pair returns to its poster, reads the notes together and sorts them: a question we answered, and a question that exposed a mistake of ours. The pair changes at least one step on the poster in a pen of another colour and writes one sentence: “We changed… because our classmate asked…”.'],
      ['The question of the exhibition', 'Gather the questions and see which came up most. Read the most repeated one aloud and let the poster’s authors answer it. Then give the correct answer to both cards and point out which stars were specific and which were general.'],
    ], mins),
    teacherTips: [
      'The rule “a star with a reason and a question about a reason” is the whole activity: a star with no reason is “well done”, and a question about something that is not in the working helps nobody. Write an example of each on the board before you start.',
      'The circle round the step they expect to be got wrong makes the authors think about others’ mistakes before being asked, and gives the visitor somewhere to start.',
      'Keep the host silent unless asked; a host who explains everything stops the visitor reading the working.',
      'Do not correct posters during the walk: a mistake a classmate finds hits harder than one you point out, and you comment at the end.',
    ],
    differentiation: 'Support: a card of starters (star: “Step … is clear because…”, question: “Why … in step …?”), and the question read aloud by you if needed. Stretch: a poster for one question only, and the visitor adds a third note: another way to solve it, or a case where the working might not hold.',
    assessment: 'The posters after the change: has at least one step changed because of a question, and does the “We changed…” sentence name the question? The sticky notes: does every star have a reason and every question name a specific step? Whether each poster’s working is right you judge against the key to the two cards.',
  };
}

// ─── Fishbowl ────────────────────────────────────────────────────────────────
//
// Added 2026-12-06. The listening format. Not the discussion (no contestable
// claim and no vote: the inner circle is solving a lesson question with a
// right answer), not the jigsaw (the answer is not pooled from different
// parts) and not think-pair-share (nobody writes before talking). What it
// trains is the one skill the others assume: hearing what someone said and
// building on it. Half the class talks; the other half watches ONE speaker
// each and tallies three specific listening moves, then tells that speaker
// what it saw.
//
// | `fishbowl` | groups of 8–10: an inner circle of 4 solves a card by talking it through (a talking object, an empty chair), the outer circle tallies listening moves on a card per speaker; the circles swap for the second card; observers tell their speaker one thing that helped |

function fishbowlAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.9, 2.6, 2.6, 1.2, 0.9]);
  return {
    titleSuffix: 'حلقة الحوض',
    groupSize: 'حلقات من 8 إلى 10 طلبة: أربعة في الحلقة الداخلية والباقون يراقبون',
    objective: `أن يصغي الطالب لزميله في ${ctx.topic}، فيعيد قوله بكلماته أو يسأله أو يبني على فكرته قبل أن يضيف فكرته، وأن يلاحظ زميله هذه الحركات ويذكرها له بالدليل`,
    materials: [
      'بطاقتا السؤالين (أ) و(ب) من الدرس',
      'ورقة واحدة وقلم لكل حلقة داخلية يكتب عليهما الحل المتفق عليه',
      'قلم أو كرة صغيرة «أداة الكلام» تنتقل بين المتحدثين',
      'بطاقة ملاحظة لكل مراقب باسم متحدثه وثلاثة صناديق للعدّ',
      'كرسي فارغ واحد في الحلقة الداخلية',
    ],
    steps: steps([
      ['الحلقتان وقواعد الحوار', `قسّم الصف إلى حلقات من 8 إلى 10 طلبة. في كل حلقة: أربعة يجلسون في دائرة داخلية مع كرسي خامس فارغ، والباقون في دائرة خارجية، ويختار كل مراقب متحدثًا واحدًا من الداخلية يراقبه طوال الجولة. اكتب على السبورة حركات الإصغاء الثلاث التي سيعدّها المراقب:\n(1) «أعاد»: قال بكلماته ما قاله زميله قبل أن يضيف.\n(2) «سأل»: سأل زميله «لماذا؟» أو «كيف؟».\n(3) «بنى»: أضاف خطوة تعتمد على فكرة زميله.\nأعلن القواعد: لا يتكلم إلا من بيده أداة الكلام، ولا يتكلم أحد مرتين قبل أن يتكلم الجميع مرة، وللكرسي الفارغ قاعدة: يجلس عليه مراقب ليسأل سؤالًا واحدًا أو يضيف نقطة واحدة ثم يعود إلى مكانه.`],
      ['الجولة الأولى: البطاقة (أ)', `تحلّ الدائرة الداخلية السؤال بالحوار فقط، وتكتب حلًّا واحدًا متفقًا عليه في ورقة واحدة، ولا يكتب أحد خطوة قبل أن يُسمع الجميع:\n${a.learn}\nيعدّ كل مراقب في بطاقته كل مرة يفعل فيها متحدثه إحدى الحركات الثلاث، دون أن يتدخل. ولا تتدخل أنت إلا لتذكّر بقاعدة.\n(للمعلم — الإجابة: ${a.key}.)`],
      ['تبادل الحلقتين: البطاقة (ب)', `تبادل الدائرتان مكانيهما: يجلس المراقبون في الداخل ويصبح المتحدثون مراقبين، ويختار كل مراقب جديد متحدثًا واحدًا. يحلّ الداخل الآن:\n${b.learn}\nبالقواعد نفسها، وتُعدّ الحركات الثلاث في بطاقات جديدة.\n(للمعلم — الإجابة: ${b.key}.)`],
      ['ما رأيته منك', 'يجلس كل مراقب مع متحدثه ويقول له ثلاثة أشياء من بطاقته: كم مرة عدّ كل حركة، ومرة واحدة قال فيها المتحدث شيئًا ساعد الحوار مع ذكر ما قاله تقريبًا، وحركة واحدة يجرّبها في الجولة القادمة. لا يقول المراقب «أحسنت» أو «لم تكن جيدًا»؛ يقول ما رآه وسمعه فقط.'],
      ['ماذا ساعدنا على الحل؟', 'أعلن الإجابة الصحيحة للبطاقتين وقارنها بما كتبته الحلقتان. اسأل: «أيّ حركة إصغاء كانت قبل أن يصحَّ الحل في كل حلقة؟». اكتب على السبورة حركة أو حركتين ذكرتهما الحلقات، واطلب من كل طالب أن يختار حركة واحدة يستعملها في الحصة القادمة.'],
    ], mins),
    teacherTips: [
      'العدّ هو سبب هذه الطريقة: المراقب الذي يعدّ حركات متحدثه يصغي أكثر مما يصغي طالب «يستمع فقط»، والمتحدث الذي يعرف أن أحدًا يعدّ يعيد القول قبل أن يضيف.',
      'اجعل الأداة بيد المتحدث لا في وسط الدائرة؛ فمن لا يحمل الأداة لا يقاطع، ومن لا يريد الكلام يمرّرها.',
      'الكرسي الفارغ يمنع الصامتين من المراقبة طوال الحصة: يجلس مراقب عليه لسؤال واحد، فيدخل الحوار دون أن يتحوّل إلى عضو دائم.',
      'لا تعلّق على الحل أثناء الجولة؛ أنت تقارن في الخطوة الأخيرة بين ما أصابت به الحلقتان وما أخطأتا فيه.',
    ],
    differentiation: 'للمتردّدين: بطاقة بدايات جمل («قلتَ إنّ… وأنا أضيف…»، «لماذا فعلتَ… في الخطوة…؟»)، ويبدأ المتردّد في الحلقة الداخلية بعد أن يكون راقب جولة. للمتقدمين: يراقب متحدثين اثنين ويعدّ حركة رابعة هي «اعترض بأدب»: يذكر خطوة يرى أنها قد لا تصح ولماذا.',
    assessment: 'بطاقات المراقبة (عدد الحركات لكل متحدث) وما قاله كل مراقب في «ما رأيته منك»: هل يعتمد على أمثلة محددة من الحوار؟ والحل المكتوب لكل حلقة داخلية، وصحته تحكم عليها أنت بمفتاح البطاقتين. وحركة الإصغاء التي اختارها كل طالب للحصة القادمة.',
  };
}

function fishbowlEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.9, 2.6, 2.6, 1.2, 0.9]);
  return {
    titleSuffix: 'Fishbowl',
    groupSize: 'Fishbowls of 8–10: four in the inner circle, the rest observing',
    objective: `Each student listens to a classmate on ${ctx.topic}, restates, asks or builds on the classmate’s idea before adding their own, and an observer notices these moves and names them with evidence`,
    materials: [
      'Cards for questions (A) and (B) from the lesson',
      'One sheet and pen per inner circle for the agreed solution',
      'A pen or small ball as the “talking object”, passed between speakers',
      'An observation card per observer, with their speaker’s name and three boxes for tallying',
      'One empty chair in the inner circle',
    ],
    steps: steps([
      ['The two circles and the rules of talk', `Split the class into fishbowls of 8–10. In each: four sit in an inner circle with a fifth, empty chair, and the rest sit in an outer circle, each observer choosing one inner speaker to watch for the whole round. Write the three listening moves the observer will tally on the board:\n(1) “Restated”: said in their own words what a classmate said before adding.\n(2) “Asked”: asked a classmate “why?” or “how?”.\n(3) “Built”: added a step that depends on a classmate’s idea.\nAnnounce the rules: only the person holding the talking object speaks, nobody speaks twice before everyone has spoken once, and the empty chair has a rule: an observer sits in it to ask one question or add one point, then returns to their place.`],
      ['Round one: card (A)', `The inner circle solves the question by talking only, and writes one agreed solution on one sheet, with nobody writing a step before everyone has been heard:\n${a.learn}\nEach observer tallies, on their card, every time their speaker makes one of the three moves, without interrupting. You only step in to remind of a rule.\n(For the teacher — answer: ${a.key}.)`],
      ['The circles swap: card (B)', `The circles trade places: the observers sit inside and the speakers become observers, each new observer choosing one speaker. The inside now solves:\n${b.learn}\nBy the same rules, tallying on fresh cards.\n(For the teacher — answer: ${b.key}.)`],
      ['What I saw you do', 'Each observer sits with their speaker and tells them three things from the card: how many of each move was tallied, one time the speaker said something that helped the talk (roughly what they said), and one move to try next round. The observer does not say “well done” or “that was poor”; they say what they saw and heard.'],
      ['What helped us solve it?', 'Give the correct answer to both cards and compare it with what the circles wrote. Ask: “Which listening move came just before the solution became right in each circle?” Write one or two of the moves the circles name on the board and ask each student to pick one to use next lesson.'],
    ], mins),
    teacherTips: [
      'The tally is the reason for the format: an observer counting a speaker’s moves listens harder than a student told to “just listen”, and a speaker who knows someone is counting restates before adding.',
      'Keep the talking object in the speaker’s hand, not in the middle; whoever does not hold it does not interrupt, and whoever does not want to speak passes it on.',
      'The empty chair stops the quiet ones observing the whole lesson: an observer sits in it for one question, so they join the talk without becoming permanent members.',
      'Do not comment on the solution during the round; you compare in the last step what the circles got right and what they missed.',
    ],
    differentiation: 'Support: a card of sentence starters (“You said… and I add…”, “Why did you… in step…?”), and the hesitant student goes into the inner circle after observing a round. Stretch: observe two speakers and tally a fourth move, “disagreed politely”: naming a step that may not hold, and why.',
    assessment: 'The observation cards (the tally for each speaker) and what each observer said in “What I saw you do”: does it rest on specific examples from the talk? The written solution of each inner circle, whose correctness you judge against the key to the two cards. And the listening move each student chose for next lesson.',
  };
}

// ─── Numbered heads together ─────────────────────────────────────────────────
//
// Added 2026-12-06. The accountability format. Not think-pair-share (pairs,
// each writes alone first), not peer teaching (one teaches one) and not the
// fishbowl (nobody observes). Groups of four, each member a number: the group
// works the card until EVERY member can explain it, then the teacher draws one
// number and THAT member answers for the whole group. The group has no
// spokesperson to hide behind, so the weaker member is the one the group works
// hardest on. The draw must be random: a teacher who picks the number she
// expects to succeed turns it into a performance.
//
// | `numbered-heads` | groups of 4 with numbers 1–4: solve the card together until each member can explain it, then a number is drawn at random and that member explains to the class, in full sentences with the reason for each step, while the group stays silent; another group may ask that speaker one question; two rounds with two cards; the teacher fixes the answer |

function numberedHeadsAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.9, 2.6, 1.6, 2.4, 0.9]);
  return {
    titleSuffix: 'الرؤوس المرقمة',
    groupSize: 'مجموعات من أربعة طلبة، لكل طالب رقم من 1 إلى 4',
    objective: `أن يحلّ كل طالب في ${ctx.topic} مع مجموعته حتى يستطيع أن يشرح الحل وحده، وأن يذكر السبب بعد كل خطوة حين يُنادى رقمه`,
    materials: [
      'بطاقتا السؤالين (أ) و(ب) من الدرس',
      'ورقة واحدة وقلم لكل مجموعة للحل المتفق عليه',
      'بطاقات مرقمة من 1 إلى 4 توضع في كيس أو علبة للسحب',
      'بطاقة رقم صغيرة لكل طالب على طاولته',
    ],
    steps: steps([
      ['المجموعات والأرقام', `قسّم الصف إلى مجموعات من أربعة طلبة، واطلب من كل طالب أن يختار رقمًا من 1 إلى 4 ويضعه على طاولته. أعلن القاعدة قبل أي عمل: «سأسحب رقمًا من الكيس، ومن يحمل هذا الرقم يشرح الحل أمام الصف باسم مجموعته، فلا تنتهي مجموعتكم من الحل حتى يستطيع كل واحد منكم أن يشرحه».`],
      ['الجولة الأولى: البطاقة (أ)', `تحلّ كل مجموعة السؤال معًا، وتكتب حلًّا واحدًا متفقًا عليه في ورقة واحدة:\n${a.learn}\nثم يقول كل طالب الحل بصوت منخفض للطالب بجانبه، خطوةً خطوة مع السبب، حتى يتأكد الأربعة أن كل واحد منهم يستطيع أن يشرحه. تمرّ المجموعات ولا تقول للمجموعة إن حلّها صحيح.\n(للمعلم — الإجابة: ${a.key}.)`],
      ['سحب الرقم ويشرح صاحبه', 'اسحب رقمًا من الكيس عشوائيًا دون أن تنظر، وقل: «الرقم …». يقف صاحب هذا الرقم في كل مجموعة، وتختار منهم واحدًا أو اثنين ليشرحا للصف. تسكت بقية مجموعته ولا تهمس له ولا تشير. يشرح الطالب الواقف الحل بجمل كاملة، ويذكر السبب بعد كل خطوة. بعدها يحق لمجموعة أخرى أن تسأله سؤالًا واحدًا «لماذا…؟» أو «كيف…؟».'],
      ['الجولة الثانية: البطاقة (ب)', `تحلّ المجموعات السؤال التالي معًا بالقواعد نفسها، حتى يستطيع كل واحد أن يشرح، ثم تسحب رقمًا جديدًا غير الرقم الأول:\n${b.learn}\n(للمعلم — الإجابة: ${b.key}.)`],
      ['ماذا فعلتم حتى استطاع كل واحد أن يشرح؟', 'أعلن الإجابة الصحيحة للبطاقتين وقارنها بما قاله صاحبا الرقمين. اسأل: «ماذا فعلت مجموعتكم حتى استطاع الطالب الذي نُودي رقمه أن يشرح؟». اكتب على السبورة فعلين أو ثلاثة ذكرتها المجموعات، واطلب من كل مجموعة أن تختار واحدًا تستعمله في الحصة القادمة.'],
    ], mins),
    teacherTips: [
      'السحب العشوائي هو أساس الطريقة: لو اخترتَ بنفسك الرقم الذي تتوقّع أن ينجح لانتقل جهد المجموعة إلى الطالب الأقوى وحده، ولو عرفوا أنك قد تنادي أي رقم عملوا على الأضعف أكثر.',
      'لا تسمح لمجموعة أن تجيب عن طالبها؛ فإن همست المجموعة له فقد خرجت من الطريقة. اقترب منها وقل «اترك رقمك يشرح».',
      'اسحب رقمًا بعد البطاقة الأولى ثم رقمًا مختلفًا بعد الثانية، حتى لا يتوقّع الطلبة رقمًا بعينه.',
      'لا تقل للطالب «أحسنت» أو «خطأ» وهو يشرح؛ اترك السؤال لمجموعة أخرى، وتكلّم أنت في الخطوة الأخيرة فقط.',
    ],
    differentiation: 'للمتردّدين: بطاقة بدايات جمل («أولًا… لأن…»، «بعد ذلك… لأن…») يقرؤها الطالب وهو يشرح، وله تلميح واحد من زميله قبل أن يبدأ. للمتقدمين: يشرح الحل بالخطوات بدون النظر إلى الورقة، ثم يذكر خطأً شائعًا في هذا السؤال ولماذا يقع فيه زملاؤه.',
    assessment: 'من استطاع من الأرقام المسحوبة أن يشرح كل خطوة مع سببها، وهل تكرّر السبب في الخطوات؛ والحل المكتوب لكل مجموعة، وصحته تحكم عليها أنت بمفتاح البطاقتين؛ وما اختارته كل مجموعة لتفعله في الحصة القادمة.',
  };
}

function numberedHeadsEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.9, 2.6, 1.6, 2.4, 0.9]);
  return {
    titleSuffix: 'Numbered heads together',
    groupSize: 'Groups of four, each student with a number from 1 to 4',
    objective: `Each student solves a question on ${ctx.topic} with their group until they can explain the solution alone, giving the reason after each step when their number is called`,
    materials: [
      'Cards for questions (A) and (B) from the lesson',
      'One sheet and pen per group for the agreed solution',
      'Number cards 1 to 4 in a bag or box to draw from',
      'A small number card on each student’s desk',
    ],
    steps: steps([
      ['Groups and numbers', 'Split the class into groups of four and ask each student to pick a number from 1 to 4 and put it on their desk. Announce the rule before any work: “I will draw a number from the bag, and whoever has that number explains the solution to the class for their group, so your group is not finished until every one of you can explain it.”'],
      ['Round one: card (A)', `Each group solves the question together and writes one agreed solution on one sheet:\n${a.learn}\nThen each student says the solution quietly to the student beside them, step by step with the reason, until all four are sure each of them can explain it. Walk round and do not tell a group its solution is right.\n(For the teacher — answer: ${a.key}.)`],
      ['Drawing the number and explaining', 'Draw a number from the bag at random without looking and say: “Number …”. The student with that number stands in every group, and you pick one or two of them to explain to the class. The rest of their group stays silent and does not whisper to them or point. The standing student explains the solution in full sentences, giving the reason after each step. Then another group may ask them one question: “why…?” or “how…?”.'],
      ['Round two: card (B)', `The groups solve the next question together by the same rules, until each member can explain, and you draw a new number different from the first:\n${b.learn}\n(For the teacher — answer: ${b.key}.)`],
      ['What did you do so everyone could explain?', 'Give the correct answer to both cards and compare it with what the two speakers said. Ask: “What did your group do so that the student whose number was called could explain?” Write two or three of the things the groups name on the board, and ask each group to pick one to use next lesson.'],
    ], mins),
    teacherTips: [
      'The random draw is the whole method: if you pick the number you expect to succeed, the group’s effort goes to the strongest student alone; if they know any number may be called, they work hardest on the weakest.',
      'Do not let a group answer for its student; if they whisper to them they have left the method. Step close and say “let your number explain”.',
      'Draw a number after the first card and a different one after the second, so students cannot expect a number.',
      'Do not say “well done” or “wrong” while the student explains; leave the question to another group and speak yourself only in the last step.',
    ],
    differentiation: 'Support: a card of sentence starters (“First… because…”, “Next… because…”) for the student to read while explaining, and one hint from a teammate before starting. Stretch: explain the steps without looking at the sheet, then name a common mistake on this question and why classmates make it.',
    assessment: 'Whether each called number could explain every step with its reason, and whether the reason repeated across steps; each group’s written solution, whose correctness you judge against the key to the two cards; and what each group chose to do next lesson.',
  };
}

// ─── Reciprocal teaching ─────────────────────────────────────────────────────
//
// Added 2026-12-08. The thinking-aloud format. Four roles, each with one
// question it must say aloud BEFORE anyone calculates: the summariser says what
// the card asks, the questioner says what is known and what is wanted, the
// clarifier names a word or step someone may not see, the predictor says what
// the first step will be and roughly what answer to expect. Then the group
// solves, and the predictor checks the guess against the result. The roles
// move one seat for the second card. Not the numbered heads (nobody is
// drawn: all four speak, in order, every round), not the fishbowl (no
// observers) and not think-pair-share (the talk comes first, not the writing).
//
// | `reciprocal` | groups of 4 with four roles (summariser, questioner, clarifier, predictor): all four speak in order before anyone calculates, then the group solves and writes one agreed solution, and the predictor checks the guess; the roles move one seat for the second card; the teacher fixes the answer |

function reciprocalAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.8, 2.8, 1.0, 0.8]);
  return {
    titleSuffix: 'التدريس التبادلي',
    groupSize: 'مجموعات من أربعة طلبة، لكل طالب دور',
    objective: `أن يقرأ الطالب سؤالًا في ${ctx.topic} قبل أن يحسب، فيقول ما يطلبه السؤال وما المعطى وما الغامض وما يتوقّعه، وأن يقارن توقّعه بالحل`,
    materials: [
      'بطاقتا السؤالين (أ) و(ب) من الدرس',
      'أربع بطاقات أدوار لكل مجموعة، على كل بطاقة سؤال الدور',
      'ورقة واحدة وقلم لكل مجموعة للحل المتفق عليه',
    ],
    steps: steps([
      ['الأدوار الأربعة', `قسّم الصف إلى مجموعات من أربعة طلبة، وأعطِ كل طالب بطاقة دور. اكتب على السبورة سؤال كل دور:\n(1) «الملخِّص»: ماذا يطلب السؤال، بكلماتي؟\n(2) «المتسائل»: ماذا نعرف، وماذا نريد أن نعرف؟\n(3) «الموضِّح»: أيّ كلمة أو خطوة قد لا يراها زميل منّا؟ وما معناها؟\n(4) «المتنبِّئ»: ما الخطوة الأولى، وكم تقريبًا ستكون الإجابة؟\nأعلن القاعدة: يتكلم الأدوار بهذا الترتيب، ولا يحسب أحد ولا يكتب قبل أن يتكلم الأربعة.`],
      ['الجولة الأولى: البطاقة (أ)', `يقرأ أحد الطلبة السؤال بصوت مسموع، ثم يتكلم الأدوار الأربعة بالترتيب، كلٌّ بجملة أو جملتين:\n${a.learn}\nبعدها تحلّ المجموعة معًا وتكتب حلًّا واحدًا متفقًا عليه. ثم يقول المتنبِّئ: «توقّعنا… والجواب…». لا تقل للمجموعة إن حلّها صحيح.\n(للمعلم — الإجابة: ${a.key}.)`],
      ['تتبادل الأدوار: البطاقة (ب)', `ينتقل كل طالب إلى الدور التالي في الترتيب (الملخِّص إلى المتسائل، والمتسائل إلى الموضِّح، والموضِّح إلى المتنبِّئ، والمتنبِّئ إلى الملخِّص). تتكلم الأدوار بالترتيب نفسه على السؤال الثاني قبل أن يحسب أحد:\n${b.learn}\nثم تحلّ المجموعة وتكتب حلًّا متفقًا عليه، ويقارن المتنبِّئ الجديد توقّعه بالجواب.\n(للمعلم — الإجابة: ${b.key}.)`],
      ['أيّ دور أفادنا؟', 'تقول كل مجموعة للصف دورًا واحدًا أفادها أكثر في السؤالين، وما قاله هذا الدور بالتحديد ثم تغيّر بسببه شيء في فهمها أو خطواتها. لا يحكم أحد على الحل في هذه الخطوة.'],
      ['الإجابة الصحيحة', 'أعلن الإجابة الصحيحة للبطاقتين وقارنها بما كتبته المجموعات. اسأل: «أيّ دور أمسك بخطأ أو غموض قبل أن نحسب؟». واطلب من كل طالب أن يذكر الدور الذي سيبدأ به حين يقرأ سؤالًا جديدًا وحده.'],
    ], mins),
    teacherTips: [
      'الغرض من الأدوار أن يتكلم الطلبة قبل الحساب: الطالب الذي يقول ما يطلبه السؤال بكلماته يرى بنفسه إن لم يفهمه، فيُصحَّح الفهم قبل أن يضيع الجهد في حل خاطئ.',
      'التوقّع لا يُحاسَب عليه الطالب: لو كان بعيدًا عن الجواب فهذا ما نريد أن نناقشه، لا أن نعاقب عليه.',
      'تدرّب مع صف كامل على سؤال واحد بصوت مرتفع قبل أن تبدأ المجموعات، فالأدوار الأربعة أول مرة تبدو غريبة.',
      'لا تجب عن أسئلة الأدوار أنت؛ إن سألك الموضِّح عن كلمة فقل «اسأل مجموعتك».',
    ],
    differentiation: 'للمتردّدين: بطاقة الدور تحمل بداية الجملة («السؤال يطلب أن…»، «نعرف أن…»، «لا أرى معنى كلمة…»، «أتوقّع أن…»)، ويبدأ المتردّد بدور المتسائل. للمتقدمين: يضيف الطالب إلى دوره سؤالًا خامسًا هو «ما الخطأ الذي قد يقع فيه زميل في هذا السؤال؟».',
    assessment: 'ما قاله كل دور: هل يرتبط بالسؤال المطروح بدل جملة عامة؟ وهل غيّر توقّع المتنبِّئ شيئًا في طريقة الحل؟ والحل المكتوب لكل مجموعة، وصحته تحكم عليها أنت بمفتاح البطاقتين؛ والدور الذي اختاره كل طالب ليبدأ به وحده.',
  };
}

function reciprocalEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.8, 2.8, 1.0, 0.8]);
  return {
    titleSuffix: 'Reciprocal teaching',
    groupSize: 'Groups of four, each student with a role',
    objective: `Each student reads a question on ${ctx.topic} before calculating, saying what it asks, what is given, what is unclear and what they expect, and then compares the expectation with the solution`,
    materials: [
      'Cards for questions (A) and (B) from the lesson',
      'Four role cards per group, each with its role question',
      'One sheet and pen per group for the agreed solution',
    ],
    steps: steps([
      ['The four roles', `Split the class into groups of four and give each student a role card. Write each role’s question on the board:\n(1) “Summariser”: what does the question ask, in my words?\n(2) “Questioner”: what do we know, and what do we want to find?\n(3) “Clarifier”: which word or step might a teammate not see, and what does it mean?\n(4) “Predictor”: what is the first step, and roughly what will the answer be?\nAnnounce the rule: the roles speak in this order, and nobody calculates or writes until all four have spoken.`],
      ['Round one: card (A)', `One student reads the question aloud, then the four roles speak in order, one or two sentences each:\n${a.learn}\nThen the group solves it together and writes one agreed solution. Then the predictor says: “We expected… and the answer is…”. Do not tell a group its solution is right.\n(For the teacher — answer: ${a.key}.)`],
      ['The roles move: card (B)', `Each student moves to the next role in the order (summariser to questioner, questioner to clarifier, clarifier to predictor, predictor to summariser). The roles speak in the same order on the second question before anyone calculates:\n${b.learn}\nThen the group solves and writes an agreed solution, and the new predictor compares their expectation with the answer.\n(For the teacher — answer: ${b.key}.)`],
      ['Which role helped us?', 'Each group tells the class one role that helped it most across the two questions, what that role said exactly, and what it changed in the group’s understanding or steps. Nobody judges a solution in this step.'],
      ['The correct answer', 'Give the correct answer to both cards and compare it with what the groups wrote. Ask: “Which role caught a mistake or something unclear before we calculated?” and ask each student to name the role they will start with when they read a new question alone.'],
    ], mins),
    teacherTips: [
      'The roles exist so students talk before they calculate: a student who says what the question asks sees for themselves whether they understood it, so the misunderstanding is mended before effort goes into a wrong solution.',
      'Never mark a student down for the prediction: if it is far from the answer, that is what we want to discuss, not to punish.',
      'Practise one question aloud with the whole class before the groups start; the four roles feel odd the first time.',
      'Do not answer the role questions yourself; if the clarifier asks you about a word, say “ask your group”.',
    ],
    differentiation: 'Support: the role card carries the start of the sentence (“The question asks us to…”, “We know that…”, “I do not see what… means”, “I expect that…”), and the hesitant student starts as questioner. Stretch: add a fifth question to your role: “what mistake might a classmate make on this question?”.',
    assessment: 'What each role said: does it tie to the question in front of them rather than a general sentence? Did the predictor’s expectation change anything in the way the group solved it? Each group’s written solution, whose correctness you judge against the key to the two cards; and the role each student chose to start with alone.',
  };
}

// ─── Jigsaw ──────────────────────────────────────────────────────────────────
//
// Added 2026-12-09. The format where the information is split. Groups of four
// at home; two members are given card A and two card B. The A-holders from
// every group meet and solve A together (the B-holders solve B), so each
// leaves as an expert in ONE card. Back home an expert teaches the card to a
// teammate who has never seen it, from memory and with the notes face down; the
// listener then solves that card alone from what they heard. Nobody can finish
// the lesson without listening: the listener's only source for the other card
// is the speaker. Not the numbered heads (no draw), not peer teaching (two
// experts, not one, and the listener is checked), not reciprocal teaching
// (the roles are not symmetrical: only one side knows).
//
// | `jigsaw` | home groups of 4, two members given card A and two card B; the A-holders of every group solve A together (and the B-holders B) as experts; back home each expert teaches their card to a teammate who has not seen it, with the notes face down; the listener solves that card alone and compares it with the key; the teacher fixes the answers |

function jigsawAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.9, 2.6, 3.0, 1.6, 0.9]);
  return {
    titleSuffix: 'الخبراء والعودة',
    groupSize: 'مجموعات منزلية من أربعة طلبة، ثم مجموعات خبراء',
    objective: `أن يصير الطالب خبيرًا في سؤال من ${ctx.topic}، ثم يعلّمه لزميل لم يره من ذاكرته وبكلماته، وأن يحلّ هو السؤال الآخر من كلام زميله وحده`,
    materials: [
      'بطاقتا السؤالين (أ) و(ب) من الدرس، ونسخة لكل طالب من بطاقته فقط',
      'ورقة لكل طالب يكتب فيها ملاحظات خبيره (خطوة وسببها في كل سطر)',
      'ورقة لكل طالب يحلّ فيها السؤال الذي علّمه له زميله',
    ],
    steps: steps([
      ['المجموعات المنزلية والبطاقتان', 'قسّم الصف إلى مجموعات منزلية من أربعة طلبة، واطلب من كل مجموعة أن توزّع نفسها زوجين: زوج يأخذ البطاقة (أ) وزوج يأخذ البطاقة (ب). أعلن القاعدة: «لن ترى بطاقة زميلك. ستعرفها فقط من كلامه، وسيعرفها زميلك من كلامك، فأحسنوا الشرح والاستماع».'],
      ['مجموعات الخبراء', `يجتمع حاملو البطاقة (أ) من كل مجموعة في مجموعة خبراء، ويجتمع حاملو (ب) في مجموعة أخرى. يحلّ كل فريق خبراء بطاقته معًا ويكتب كل طالب ملاحظات خبيره: خطوة وسببها في كل سطر. ليس عليهم أن يتفقوا على جواب فحسب بل على كيفية الشرح لمن لم يرَ السؤال.\nبطاقة الخبراء (أ):\n${a.learn}\n(للمعلم — الإجابة: ${a.key}.)\nبطاقة الخبراء (ب):\n${b.learn}\n(للمعلم — الإجابة: ${b.key}.)`],
      ['العودة وتعليم الزميل', 'يعود كل طالب إلى مجموعته المنزلية. يعلّم خبير (أ) زميله من زوج (ب) بطاقتَه: يقول السؤال بكلماته ثم الخطوات مع السبب، وملاحظاته مقلوبة على الطاولة. للمستمع أن يسأل «لماذا؟» أو «كيف؟» لكنه لا ينظر إلى الورقة ولا يكتب جوابًا قبل أن ينتهي الشرح. ثم يتبادل الزوجان: يعلّم خبير (ب) زميله من زوج (أ).'],
      ['أحلّ ما سمعت', 'يحلّ كل طالب وحده على ورقته السؤال الذي علّمه له زميله، معتمدًا على ما سمعه فقط. بعدها يقارن الاثنان: يقرأ الخبير ملاحظاته على زميله ويقارنها الزميل بحلّه، ويقول المستمع: «الخطوة التي لم تصلني كاملة كانت…».'],
      ['الإجابة الصحيحة', 'أعلن الإجابة الصحيحة للبطاقتين. اسأل: «ما الجملة التي قالها لكم زميلكم وجعلت السؤال الآخر واضحًا؟ وما الذي لم يصل وكيف كان يمكن أن يُقال؟». واطلب من كل طالب أن يذكر شيئًا سيفعله حين يعلّم زميلًا في المرة القادمة.'],
    ], mins),
    teacherTips: [
      'تقوم الطريقة على أن لا أحد يستطيع إكمال الدرس دون زميله: المستمع لا يملك السؤال الآخر، فيصغي بجدّ، والمعلّم يعرف أن زميله سيحلّ من كلامه، فيشرح بوضوح.',
      'لا تعطِ المستمع نسخة من بطاقة زميله ولا تسمح بنقل الحل؛ فالفكرة في أن ما يصل هو ما قيل.',
      'مرّ على مجموعات الخبراء وتأكد أن كل واحد قادر على الشرح قبل أن يعود: اطلب من أحدهم أن يشرح لك الخطوة الأولى فقط.',
      'لا تعلّم أنت البطاقة؛ إن أخطأ خبراء فقد يُصحّح الخطأ في الخطوة الأخيرة، فهذا مما يستحقّ النقاش.',
    ],
    differentiation: 'للمتردّدين: يأخذ المتردّد بطاقته مع زميل أقوى في مجموعة الخبراء، وتحمل ورقة ملاحظاته بداية جمل («السؤال يطلب…»، «الخطوة الأولى…لأن…»). للمتقدمين: يضيف المعلّم إلى شرحه خطأً شائعًا في سؤاله ولماذا يقع فيه الطلبة.',
    assessment: 'ملاحظات كل خبير (هل تذكر الخطوة وسببها؟)، وحلّ كل مستمع للسؤال الذي سمعه وما ضاع من الشرح في الطريق، وصحة الحلّين تحكم عليها أنت بمفتاح البطاقتين، وما قاله كل طالب عن شيء سيفعله في التعليم القادم.',
  };
}

function jigsawEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [0.9, 2.6, 3.0, 1.6, 0.9]);
  return {
    titleSuffix: 'Jigsaw',
    groupSize: 'Home groups of four, then expert groups',
    objective: `Each student becomes an expert in one question on ${ctx.topic}, teaches it from memory and in their own words to a teammate who has not seen it, and solves the other question alone from that teammate’s explanation`,
    materials: [
      'Cards for questions (A) and (B) from the lesson, with each student given only their own card',
      'A sheet per student for their expert notes (one step and its reason per line)',
      'A sheet per student on which to solve the question their teammate taught them',
    ],
    steps: steps([
      ['Home groups and the two cards', 'Split the class into home groups of four and ask each group to divide into two pairs: one pair takes card (A) and the other card (B). Announce the rule: “You will not see your teammate’s card. You will only know it from what they say, and they will only know yours from what you say, so explain well and listen well.”'],
      ['Expert groups', `The holders of card (A) from every home group meet as an expert group, and the holders of (B) meet as another. Each expert group solves its card together and each student writes their expert notes: one step and its reason per line. They need to agree not only on an answer but on how to explain it to someone who has not seen the question.\nExpert card (A):\n${a.learn}\n(For the teacher — answer: ${a.key}.)\nExpert card (B):\n${b.learn}\n(For the teacher — answer: ${b.key}.)`],
      ['Back home: teach a teammate', 'Each student returns to their home group. The (A) expert teaches their teammate from the (B) pair: they say the question in their own words and then the steps with the reasons, their notes face down on the desk. The listener may ask “why?” or “how?” but does not look at the paper or write an answer until the explanation is finished. Then the pairs swap: the (B) expert teaches their (A) teammate.'],
      ['I solve what I heard', 'Each student solves alone on their sheet the question their teammate taught them, using only what they heard. Then the two compare: each reads their teammate’s notes against the solution just written, and they say: “The step that did not reach me fully was…”.'],
      ['The correct answer', 'Give the correct answer to both cards. Ask: “What did your teammate say that made the other question clear? What did not get through, and how could it have been said?” and ask each student to name one thing they will do next time they teach a teammate.'],
    ], mins),
    teacherTips: [
      'The method works because nobody can finish the lesson without a teammate: the listener does not own the other question, so they listen hard, and the teacher knows their teammate will solve from their words, so they explain clearly.',
      'Do not give the listener a copy of the teammate’s card or let them copy the solution; the point is that what arrives is what was said.',
      'Walk round the expert groups and check each student can explain before they go back: ask one of them to explain the first step to you.',
      'Do not teach the card yourself; if the experts get something wrong, it surfaces in the last step, which is worth discussing.',
    ],
    differentiation: 'Support: the hesitant student takes their card with a stronger partner in the expert group, and their notes sheet carries sentence starters (“The question asks…”, “First… because…”). Stretch: the expert adds to their explanation a common mistake on their question and why students make it.',
    assessment: 'Each expert’s notes (does each line give a step and its reason?), each listener’s solution to the question they were taught and what was lost on the way, the correctness of both solutions against the key to the two cards, and what each student said they will do next time they teach.',
  };
}

// ─── Inside-outside circles ──────────────────────────────────────────────────
//
// Added 2026-12-09. The format where the partner changes. Half the class stands
// in an inner circle facing out, half in an outer circle facing in, so everyone
// has a partner. Inner students hold card A, outer students card B. One asks
// their card aloud and the other answers aloud; then they swap. Then the inner
// circle moves two places and every student has a NEW partner for the same two
// questions, with one rule: say something your last partner did not. Nobody
// writes until the circles break up. Not think-pair-share (one fixed pair), not
// peer teaching (two cards taught to one partner, then a written check), not the
// gallery walk (posters move, not people) and not the numbered heads (a group
// answer, no rotation of partners).
//
// | `inside-outside` | two concentric circles facing each other, inner students hold card A and outer students card B; each pair asks its card aloud and answers aloud (nothing written), then the inner circle moves two places for a new partner, and each new answer must add something the last one did not; then each writes alone the best answer they heard; the teacher fixes the answers |

function insideOutsideAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.2, 2.6, 1.6, 0.9]);
  return {
    titleSuffix: 'الدائرتان',
    groupSize: 'دائرتان متقابلتان: داخلية وخارجية، وكل طالب مع شريك يتغيّر',
    objective: `أن يشرح الطالب فكرة من ${ctx.topic} بصوت مسموع لأكثر من شريك، فيحسّن شرحه في كل مرة بإضافة ما لم يقله الشريك السابق`,
    materials: [
      'بطاقتان من الدرس: (أ) للدائرة الداخلية و(ب) للدائرة الخارجية، لكل طالب نسخة من بطاقته',
      'مساحة تتسع لدائرتين متقابلتين (أو صفّان متقابلان إن ضاق المكان)',
      'ورقة وقلم لكل طالب لا يُستعملان إلا في الخطوة الأخيرة',
    ],
    steps: steps([
      ['الدائرتان', 'قسّم الصف نصفين: نصف يقف في دائرة داخلية ووجهه إلى الخارج، ونصف يقف في دائرة خارجية ووجهه إلى الداخل، فيصير لكل طالب شريك أمامه. أعطِ الدائرة الداخلية البطاقة (أ) والخارجية البطاقة (ب). أعلن القاعدة: «الكلام بصوت مسموع فقط، ولا يكتب أحد شيئًا حتى تنتهي الجولات».'],
      ['الجولة الأولى: نسأل ونجيب', `يسأل صاحب البطاقة (أ) سؤاله شريكه، فيجيب الشريك بصوت مسموع وبكلماته. إن أخطأ لا يقول له السائل «خطأ» بل يسأله «كيف عرفت؟» ليعيد التفكير. ثم يتبادلان: يسأل صاحب (ب) ويجيب صاحب (أ).\nبطاقة الدائرة الداخلية (أ):\n${a.learn}\n(للمعلم — الإجابة: ${a.key}.)\nبطاقة الدائرة الخارجية (ب):\n${b.learn}\n(للمعلم — الإجابة: ${b.key}.)`],
      ['شريك جديد', 'تتحرك الدائرة الداخلية مكانين إلى اليمين، فيقف كل طالب أمام شريك جديد، ويعيد الجميع السؤالين نفسيهما. القاعدة في هذه الجولة: «قل شيئًا لم يقله شريكك السابق»: خطوة، أو سببًا، أو مثالًا، أو تحذيرًا من خطأ. ثم تتحرك الدائرة الداخلية مكانين آخرين ونكرر مرة ثالثة. تجوّل بين الأزواج واستمع، ولا تصحّح بصوت عالٍ؛ دوّن ما تسمعه من أفكار غير دقيقة لتعود إليها في الخطوة الأخيرة.'],
      ['أكتب أفضل ما سمعت', 'يعود الطلبة إلى مقاعدهم. يكتب كل طالب وحده الإجابة عن السؤال الأول الذي طُرح عليه، ثم يكتب تحتها جملة واحدة: «أفضل ما سمعته من شريك لي كان…» ومن قاله.'],
      ['الإجابة الصحيحة', 'أعلن الإجابة الصحيحة للبطاقتين. اسأل: «ما الخطأ الذي سمعتموه أكثر من مرة؟ وما الجملة التي جعلت الفكرة أوضح؟». واذكر بعض الأفكار غير الدقيقة التي دوّنتها دون أن تذكر من قالها.'],
    ], mins),
    teacherTips: [
      'تغيير الشريك هو ما يميّز هذه الطريقة: كل طالب يشرح الفكرة نفسها ثلاث مرات، وفي كل مرة يسمع شرحًا مختلفًا، فيتحسن شرحه من غير أن تقف عنده.',
      'اشترط «قل شيئًا جديدًا» من الجولة الثانية، وإلا صارت الجولات الثلاث ترديدًا للجملة الأولى.',
      'حدّد إشارة واضحة (صفارة أو عدّ) لبداية كل جولة ونهايتها، والأزواج التي تنتهي مبكرًا تعيد الشرح بكلمات مختلفة.',
      'إذا كان عدد الطلبة فرديًا فاجلس أنت شريكًا مؤقتًا لطالب، أو اجعل ثلاثة طلبة يتناوبون على مقعد واحد.',
    ],
    differentiation: 'للمتردّدين: تحمل بطاقتهم بداية جملة («أعرف أن…»، «الخطوة الأولى هي…»، «السبب أن…»)، ويقفون في أول الدائرة ليسمعوا شريكًا واثقًا أولًا. للمتقدمين: يُطلب منهم في الجولة الثالثة أن يقولوا خطأً قد يقع فيه زميل وكيف يتجنبه.',
    assessment: 'ما سمعته أثناء التجوّل: هل يضيف الطلبة شيئًا جديدًا مع كل شريك؟ وإجابة كل طالب المكتوبة وصحتها تحكم عليها أنت بمفتاح البطاقتين، والجملة التي اختارها كل طالب بوصفها أفضل ما سمع.',
  };
}

function insideOutsideEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.2, 2.6, 1.6, 0.9]);
  return {
    titleSuffix: 'Inside-outside circles',
    groupSize: 'Two circles facing each other, inner and outer, each student with a partner who keeps changing',
    objective: `Each student explains an idea from ${ctx.topic} aloud to more than one partner, improving the explanation each time by adding what the last partner did not say`,
    materials: [
      'Two cards from the lesson: (A) for the inner circle and (B) for the outer circle, a copy for each student of their own card',
      'Room for two circles facing each other (or two facing rows if space is tight)',
      'A sheet and pen per student, used only in the last step',
    ],
    steps: steps([
      ['The two circles', 'Split the class in half: half stand in an inner circle facing outwards, half in an outer circle facing inwards, so every student has a partner in front of them. Give the inner circle card (A) and the outer circle card (B). Announce the rule: “Talk aloud only, and nobody writes anything until the rounds are over.”'],
      ['Round one: we ask and answer', `The holder of card (A) asks their question to their partner, who answers aloud in their own words. If the partner is wrong, the asker does not say “wrong” but asks “how did you know?” so they think again. Then they swap: the holder of (B) asks and the holder of (A) answers.\nInner circle card (A):\n${a.learn}\n(For the teacher — answer: ${a.key}.)\nOuter circle card (B):\n${b.learn}\n(For the teacher — answer: ${b.key}.)`],
      ['A new partner', 'The inner circle moves two places to the right, so every student faces a new partner, and everyone asks and answers the same two questions again. The rule for this round: “Say something your last partner did not”: a step, a reason, an example, or a warning about a mistake. Then the inner circle moves two more places and we repeat a third time. Walk between the pairs and listen, but do not correct aloud; note any inaccurate ideas you hear to come back to in the last step.'],
      ['I write the best I heard', 'The students return to their seats. Each writes alone the answer to the first question they were asked, then one sentence under it: “The best thing I heard from a partner was…” and who said it.'],
      ['The correct answer', 'Give the correct answer to both cards. Ask: “Which mistake did you hear more than once? Which sentence made the idea clearer?” Mention some of the inaccurate ideas you noted, without naming who said them.'],
    ], mins),
    teacherTips: [
      'Changing partners is what sets this format apart: each student explains the same idea three times and hears a different explanation each time, so their own improves without you standing over them.',
      'Require “say something new” from round two, or the three rounds become a repetition of the first sentence.',
      'Fix a clear signal (a whistle or a count) for the start and end of each round; pairs who finish early repeat the explanation in different words.',
      'If the class is an odd number, sit in as a temporary partner for one student, or have three students share one place.',
    ],
    differentiation: 'Support: their card carries the start of a sentence (“I know that…”, “The first step is…”, “The reason is that…”), and they stand early in the circle so they hear a confident partner first. Stretch: in round three they are asked to name a mistake a classmate might make and how to avoid it.',
    assessment: 'What you heard while walking round: do students add something new with each partner? Each student’s written answer, whose correctness you judge against the key to the two cards, and the sentence each chose as the best they heard.',
  };
}

// ─── Solution chain ──────────────────────────────────────────────────────────
//
// Added 2026-12-10. The format where the solution is built one step per voice.
// Groups of four share one baton (a pen); only its holder speaks, and says ONE
// step with its reason, then passes it on. Anyone may say «قف» to ask why, and
// the speaker must justify the step or change it. Nobody writes until the chain
// has reached the answer. The second card starts the chain from another seat, so
// every student speaks a different step. Not reciprocal teaching (four roles say
// their lines BEFORE anyone calculates; here the calculation itself is spoken),
// not numbered heads (nobody is drawn, one answer is not pooled) and not
// inside-outside (the group stays together, the partner does not change).
//
// | `solution-chain` | groups of 4 sharing one baton; the holder says ONE step of the solution and why, then passes it on, and anyone may say «قف» to ask why, so the speaker must justify the step or change it; nobody writes until the chain reaches the answer; the second card starts from another seat; the teacher fixes the answers |

function solutionChainAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.6, 2.6, 1.4, 0.9]);
  return {
    titleSuffix: 'سلسلة الحل',
    groupSize: 'مجموعات من أربعة طلبة حول عصا كلام واحدة',
    objective: `أن يبني الطلبة حلّ سؤال في ${ctx.topic} بصوت مسموع، كلٌّ منهم يقول خطوة واحدة مع سببها، وأن يسأل بعضهم بعضًا «لماذا؟» قبل قبول أي خطوة`,
    materials: [
      'بطاقتا السؤالين (أ) و(ب) من الدرس',
      'قلم واحد لكل مجموعة يُستعمل عصا للكلام',
      'ورقة وقلم لكل مجموعة لا يُستعملان إلا بعد انتهاء السلسلة',
    ],
    steps: steps([
      ['القاعدتان', 'قسّم الصف إلى مجموعات من أربعة طلبة، وأعطِ كل مجموعة قلمًا واحدًا يكون عصا الكلام. أعلن قاعدتين: (1) لا يتكلم إلا من يمسك العصا، ويقول خطوة واحدة فقط من الحل بجملة «الخطوة… لأن…» ثم يمرّر العصا. (2) لأيّ طالب أن يقول «قف» ويسأل «لماذا؟»، فيجب أن يبرّر صاحب الخطوة خطوته أو يغيّرها قبل أن تكمل السلسلة. ولا يكتب أحد شيئًا حتى تصل السلسلة إلى الجواب.'],
      ['السلسلة الأولى: البطاقة (أ)', `يقرأ طالب السؤال بصوت مسموع، ثم يبدأ صاحب العصا بالخطوة الأولى، وتسير العصا من طالب إلى آخر حتى يقول أحدهم الجواب. بعد ذلك فقط يكتب طالب واحد الحل كاملًا كما قيل في السلسلة، ويراجعه الباقون.\n${a.learn}\n(للمعلم — الإجابة: ${a.key}.)`],
      ['السلسلة الثانية: من مقعد آخر', `تبدأ السلسلة هذه المرة من طالب آخر في المجموعة، فيقول كل طالب خطوة غير التي قالها في الجولة الأولى. والقاعدتان نفسهما: خطوة واحدة مع سببها، و«قف» لمن لم يقتنع، ولا كتابة قبل الجواب.\n${b.learn}\n(للمعلم — الإجابة: ${b.key}.)`],
      ['أين قال أحدهم «قف»؟', 'تحكي كل مجموعة للصف موضعًا قال فيه أحد الطلبة «قف»: ما الخطوة التي سُئل عنها، وماذا كان السبب، وهل بقيت كما هي أم تغيّرت. لا يحكم أحد على صحة الحل في هذه الخطوة.'],
      ['الإجابة الصحيحة', 'أعلن الإجابة الصحيحة للبطاقتين وقارنها بما كتبته المجموعات. اسأل: «أيّ سؤال «لماذا؟» كشف خطوة غير دقيقة قبل أن نصل إلى الجواب؟». واطلب من كل طالب أن يقول سؤالًا سيسأله لنفسه حين يحلّ مسألة وحده.'],
    ], mins),
    teacherTips: [
      'يتعلم الطالب من هذه الطريقة أن كل خطوة لها سبب: من يضطر أن يقول «لأن…» بصوت عالٍ يكتشف بنفسه الخطوة التي حفظها دون أن يفهمها.',
      'علّم الطلبة أن «قف» سؤال وليست اتهامًا؛ ابدأ بنفسك بسؤال «لماذا؟» عن خطوة في مثال على السبورة قبل بدء المجموعات.',
      'لا تؤكد صحة خطوة أثناء السلسلة؛ إن سألتك مجموعة فقل «ما سبب الخطوة؟ اسألوا بعضكم».',
      'إذا كان في المجموعة طالب لا يتكلم، فاجعله يمسك العصا في الخطوة الأخيرة، فهي أقصر الخطوات عادة.',
    ],
    differentiation: 'للمتردّدين: بطاقة تحمل بداية الجملة («الخطوة هي…»، «لأن…»، «قف، لماذا…؟») ويقولون الخطوة الأخيرة. للمتقدمين: يبدؤون السلسلة، وعليهم أن يقولوا خطوتين بسببيهما إن طلبت المجموعة، أو يسألوا «قف» مرة واحدة على الأقل في كل سلسلة.',
    assessment: 'ما سمعته أثناء التجوّل: هل لكل خطوة سبب بعد «لأن»؟ وهل أدّى «قف» إلى تبرير أو تغيير؟ والحل المكتوب لكل مجموعة، وصحته تحكم عليها أنت بمفتاح البطاقتين، والسؤال الذي اختاره كل طالب ليسأله لنفسه.',
  };
}

function solutionChainEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.6, 2.6, 1.4, 0.9]);
  return {
    titleSuffix: 'Solution chain',
    groupSize: 'Groups of four round one speaking baton',
    objective: `Students build the solution to a question on ${ctx.topic} aloud, each saying one step with its reason, and ask one another “why?” before any step is accepted`,
    materials: [
      'Cards for questions (A) and (B) from the lesson',
      'One pen per group, used as the speaking baton',
      'A sheet and pen per group, used only after the chain is finished',
    ],
    steps: steps([
      ['The two rules', 'Split the class into groups of four and give each group one pen as the speaking baton. Announce two rules: (1) only the holder of the baton speaks, and says one step of the solution only, in the form “The step is… because…”, then passes the baton on. (2) Any student may say “Stop” and ask “why?”, and the speaker must justify the step or change it before the chain goes on. Nobody writes anything until the chain reaches the answer.'],
      ['The first chain: card (A)', `A student reads the question aloud, then the holder of the baton says the first step, and the baton goes from student to student until one of them says the answer. Only then does one student write the whole solution as it was said in the chain, and the others check it.\n${a.learn}\n(For the teacher — answer: ${a.key}.)`],
      ['The second chain: from another seat', `This time the chain starts from a different student, so each says a different step from the one they said in the first round. The same two rules: one step with its reason, “Stop” for anyone not convinced, and no writing before the answer.\n${b.learn}\n(For the teacher — answer: ${b.key}.)`],
      ['Where did someone say “Stop”?', 'Each group tells the class one place where a student said “Stop”: which step was questioned, what the reason was, and whether the step stayed as it was or changed. Nobody judges whether a solution is right in this step.'],
      ['The correct answer', 'Give the correct answer to both cards and compare it with what the groups wrote. Ask: “Which “why?” exposed an inexact step before we reached the answer?” and ask each student to say a question they will ask themselves when they solve a problem alone.'],
    ], mins),
    teacherTips: [
      'Students learn from this that every step has a reason: someone who has to say “because…” aloud discovers for themselves the step they had memorised without understanding.',
      'Teach “Stop” as a question, not an accusation; begin by asking “why?” yourself about a step in an example on the board before the groups start.',
      'Do not confirm a step during the chain; if a group asks you, say “What is the reason for the step? Ask each other.”',
      'If a student in the group never speaks, give them the baton for the last step, which is usually the shortest.',
    ],
    differentiation: 'Support: a card carrying the start of the sentence (“The step is…”, “because…”, “Stop, why…?”), and they say the last step. Stretch: they start the chain, and must say two steps with their reasons if the group asks, or call “Stop” at least once in every chain.',
    assessment: 'What you heard while walking round: does every step have a reason after “because”? Did a “Stop” lead to a justification or a change? Each group’s written solution, whose correctness you judge against the key to the two cards, and the question each student chose to ask themselves.',
  };
}

// ─── Say it back ─────────────────────────────────────────────────────────────
//
// Added 2026-12-18. The format that trains LISTENING: a student may not reply to
// their partner until they have said back what they heard («سمعتك تقول…») and
// the speaker has certified it («صحيح») or corrected it. Not think-pair-share
// (no silent thinking round and no sharing with the class in place of the
// restatement), not peer teaching (nobody teaches a partner to solve a fresh
// item; the speaker only says their own way aloud), not inside-outside (the
// partner stays the same) and not the solution chain (one pair, a whole
// explanation, not one step per voice).
//
// | `say-it-back` | pairs; the speaker says their way aloud, the listener may not add or ask anything until they have said it back («سمعتك تقول…») and the speaker has certified it («صحيح») or corrected it; then roles swap on the second card; nothing is written; the teacher fixes the answers |

function sayItBackAr(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.6, 2.6, 1.4, 0.9]);
  return {
    titleSuffix: 'أعِد ما سمعت',
    groupSize: 'أزواج: متكلم ومستمع، ثم يتبادلان',
    objective: `أن يستمع الطالب إلى طريقة زميله في ${ctx.topic} ويعيد ما سمعه بكلماته ويتأكد منه قبل أن يضيف إليه أو يعترض عليه`,
    materials: [
      'بطاقتا السؤالين (أ) و(ب) من الدرس',
      'بلا أوراق ولا أقلام: الكلام وحده',
    ],
    steps: steps([
      ['قاعدة الإعادة', 'قسّم الصف أزواجًا: متكلم ومستمع. أعلن القاعدة الوحيدة: لا يضيف المستمع رأيه ولا يسأل ولا يعترض حتى يعيد ما سمعه بجملة تبدأ بـ«سمعتك تقول…». فإن كانت إعادته صحيحة قال المتكلم «صحيح»، وإن لم تكن قال «لا، قلت…» وأعاد كلامه، ويعيد المستمع من جديد. ولا يكتب أحد شيئًا.'],
      ['الجولة الأولى: البطاقة (أ)', `يقول المتكلم بصوت مسموع كيف يفهم السؤال وكيف سيحلّه، من غير أن يكتب. ثم يعيد المستمع كلامه بقاعدة الإعادة، فإذا قال المتكلم «صحيح» حقّ للمستمع أن يضيف شيئًا أو يسأل سؤالًا واحدًا.\n${a.learn}\n(للمعلم — الإجابة: ${a.key}.)`],
      ['الجولة الثانية: يتبادلان', `يتبادل الزميلان الدورين على البطاقة الثانية، والقاعدة نفسها: إعادة قبل أي رد، و«صحيح» قبل الإضافة.\n${b.learn}\n(للمعلم — الإجابة: ${b.key}.)`],
      ['أين اختلف ما قيل عمّا سُمع؟', 'يحكي كل زوج للصف موضعًا لم تُقبل فيه الإعادة من أول مرة: ما الذي قاله المتكلم وما الذي سمعه المستمع. لا يلوم أحد زميله؛ المقصود أن نرى كيف يتغيّر المعنى حين نسمع بسرعة.'],
      ['الإجابة الصحيحة', 'أعلن الإجابة الصحيحة للبطاقتين. اسأل: «متى غيّرت الإعادةُ ما كنتَ ستقوله؟» واطلب من كل طالب أن يتم جملة واحدة: «حين أسمع زميلي جيدًا، أنتبه إلى…».'],
    ], mins),
    teacherTips: [
      'قاعدة «أعد قبل أن تردّ» هي النشاط كله: يسمع الطالب فعلًا حين يعرف أنه سيُسأل عمّا قاله زميله، لا عمّا سيقوله هو.',
      'ابدأ بنموذج أمام الصف: اطلب من طالب أن يقول جملة وأعدها أنت بخطأ صغير ليقول لك «لا، قلت…»، فيفهم الطلبة أن التصحيح مقصود وليس إحراجًا.',
      'لا تصحّح الحل أثناء الجولتين؛ إن سألك زوج فقل: «أعيدا ما سمعتما أولًا».',
      'إذا طالت الإعادة فاطلب «بجملة واحدة»؛ فالإعادة ليست تسجيلًا حرفيًا.',
    ],
    differentiation: 'للمتردّدين: بطاقة بابتداء الجمل («سمعتك تقول…»، «صحيح»، «لا، قلت…»)، وتُترك لهم البطاقة الأقصر. للمتقدمين: يعيدون كلام زميلهم بجملة واحدة ثم يضيفون سؤالًا يكشف خطوة غير واضحة، أو يعيدون كلامه مع ذكر السبب الذي قاله.',
    assessment: 'ما سمعته أثناء التجوّل: هل تبدأ كل إعادة بـ«سمعتك تقول…»؟ وهل قال المتكلم «صحيح» أو صحّح؟ وهل جاءت الإضافة بعد «صحيح»؟ والجملة التي أتمّها كل طالب عن الاستماع، وصحة الحلّ تحكم عليها أنت بمفتاح البطاقتين.',
  };
}

function sayItBackEn(ctx: ActivityBlueprintContext): ActivityBlueprint {
  const [a, b] = teachCards(ctx);
  const mins = distributeMinutes(ctx.duration, [1.0, 2.6, 2.6, 1.4, 0.9]);
  return {
    titleSuffix: 'Say it back',
    groupSize: 'Pairs: a speaker and a listener, who then swap',
    objective: `Each student listens to a partner’s way of working on ${ctx.topic}, says it back in their own words and checks it, before adding to it or disagreeing with it`,
    materials: [
      'Cards for questions (A) and (B) from the lesson',
      'No paper and no pens: speech only',
    ],
    steps: steps([
      ['The say-it-back rule', 'Split the class into pairs: a speaker and a listener. Announce the one rule: the listener may not add an opinion, ask or disagree until they have said back what they heard in a sentence that begins “I heard you say…”. If it is right, the speaker says “Right”; if not, the speaker says “No, I said…” and repeats it, and the listener says it back again. Nobody writes anything.'],
      ['The first round: card (A)', `The speaker says aloud how they understand the question and how they would solve it, without writing. The listener says it back by the rule, and once the speaker says “Right” the listener may add one thing or ask one question.\n${a.learn}\n(For the teacher — answer: ${a.key}.)`],
      ['The second round: swap', `The partners swap roles on the second card, under the same rule: say it back before any reply, and “Right” before any addition.\n${b.learn}\n(For the teacher — answer: ${b.key}.)`],
      ['Where did what was said differ from what was heard?', 'Each pair tells the class one place where the restatement was not accepted the first time: what the speaker said and what the listener heard. Nobody blames a partner; the point is to see how the meaning changes when we listen quickly.'],
      ['The correct answer', 'Give the correct answer to both cards. Ask: “When did saying it back change what you were going to say?” and ask each student to finish one sentence: “When I listen to my partner well, I notice…”.'],
    ], mins),
    teacherTips: [
      'The rule “say it back before you reply” is the whole activity: students really listen when they know they will be asked about what their partner said, not what they will say themselves.',
      'Start with a model in front of the class: ask a student to say a sentence and say it back yourself with a small mistake so they say “No, I said…”; they see that correcting is intended, not embarrassing.',
      'Do not correct the solution during the two rounds; if a pair asks you, say “Say back what you heard first.”',
      'If a restatement runs long, ask for “one sentence”; saying it back is not a word-for-word recording.',
    ],
    differentiation: 'Support: a card with sentence starters (“I heard you say…”, “Right”, “No, I said…”), and they take the shorter card. Stretch: they say back their partner’s words in one sentence and then add a question that exposes an unclear step, or say back the reason their partner gave.',
    assessment: 'What you heard while walking round: does every restatement begin “I heard you say…”? Did the speaker say “Right” or correct it? Did the addition come after “Right”? The sentence each student finished about listening; the correctness of the solution you judge against the key to the two cards.',
  };
}

const BUILDERS: Record<ActivityBlueprintId, Record<Lang, (ctx: ActivityBlueprintContext) => ActivityBlueprint>> = {
  individual: { ar: individualAr, en: individualEn },
  group: { ar: groupAr, en: groupEn },
  discussion: { ar: discussionAr, en: discussionEn },
  'hands-on': { ar: handsOnAr, en: handsOnEn },
  game: { ar: gameAr, en: gameEn },
  warmup: { ar: warmupAr, en: warmupEn },
  debate: { ar: debateAr, en: debateEn },
  'role-play': { ar: rolePlayAr, en: rolePlayEn },
  presentation: { ar: presentationAr, en: presentationEn },
  'peer-teaching': { ar: peerTeachingAr, en: peerTeachingEn },
  'think-pair-share': { ar: thinkPairShareAr, en: thinkPairShareEn },
  'press-conference': { ar: pressConferenceAr, en: pressConferenceEn },
  'gallery-walk': { ar: galleryWalkAr, en: galleryWalkEn },
  fishbowl: { ar: fishbowlAr, en: fishbowlEn },
  'numbered-heads': { ar: numberedHeadsAr, en: numberedHeadsEn },
  reciprocal: { ar: reciprocalAr, en: reciprocalEn },
  jigsaw: { ar: jigsawAr, en: jigsawEn },
  'inside-outside': { ar: insideOutsideAr, en: insideOutsideEn },
  'solution-chain': { ar: solutionChainAr, en: solutionChainEn },
  'say-it-back': { ar: sayItBackAr, en: sayItBackEn },
};

export function isActivityBlueprintId(value: unknown): value is ActivityBlueprintId {
  return typeof value === 'string'
    && (ACTIVITY_BLUEPRINT_IDS as readonly string[]).includes(value);
}

/**
 * Build the blueprint for one activity format.
 *
 * Unknown ids fall back to `group` rather than throwing: with live AI the
 * request can carry a format the picker never offered, and a cooperative
 * activity is a safer default than a crash — the caller still reports the
 * requested type verbatim, so nothing is mislabelled.
 */
export function buildActivityBlueprint(
  id: string,
  ctx: ActivityBlueprintContext,
): ActivityBlueprint {
  const key: ActivityBlueprintId = isActivityBlueprintId(id) ? id : 'group';
  return BUILDERS[key][ctx.lang](ctx);
}
