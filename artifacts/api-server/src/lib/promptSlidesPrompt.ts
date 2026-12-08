/**
 * Prompts for `/generate/prompt-slides`.
 *
 * Unlike `classroomPrompts.ts`'s 7 activity types — each a rigid, hand-written
 * game/activity template — this is one open-ended builder: the teacher's own
 * free text (carried in `b.additionalContext`, see `routes/generate.ts`) IS the
 * spec, not a topic fed into a fixed template.
 *
 * Open-ended is not the same as unstructured, and the first version of this
 * file confused the two. It named six slide types and defined none of them,
 * set the count rule to "pick a sensible number between 6 and 10", listed only
 * prohibitions under "mandatory rules", modelled `content` as one short string,
 * and told the model not to add anything that was not asked for. The decks that
 * came back were six near-blank cards with a dead teacher-notes button, because
 * every one of those choices removes something the presenter needs:
 *
 *  - `presentation.tsx` gates its whole teacher panel on `!!slide.teacher`, and
 *    a skeleton without that key never gets one back.
 *  - It splits `content` on `\n` and renders `• ` lines as accent cards, so a
 *    single flat sentence is a ~90% empty slide.
 *  - "Do not add content that was not asked for" caps deck richness at the
 *    teacher's own terseness — a two-line description bought a two-line deck.
 *
 * So the arc below is prescribed the way `classroomPrompts.ts` prescribes its
 * formats: fixed positions, per-type substance bars, a literal multi-line
 * bulleted example, and rules that say what a slide must CONTAIN rather than
 * only what it must not be.
 */

import { firstGradeClauseAr, firstGradeClauseEn, usesEarlyFigures } from "./firstGrade.ts";
import { earlyFigureBlockAr, earlyFigureBlockEn } from "./figurePrompt.ts";
import { gateSlideFigure, isEarlyVisualKind } from "./earlyVisuals.ts";

/** Hard ceiling on slide count — also enforced server-side after parsing. */
export const MAX_PROMPT_SLIDES = 20;

/** Floor, so "make me a deck" cannot come back as two slides. */
export const MIN_PROMPT_SLIDES = 6;

/** Slides the deck defaults to when the teacher does not say. */
const DEFAULT_PROMPT_SLIDES = 10;

/**
 * At most this many slides may ask for a picture.
 *
 * `mediaPrompt` is a photo-search query now, not an illustration brief: the
 * client feeds it to the Unsplash lookup the older Slides Maker already uses.
 * `gpt-image-1` is not enabled on this OpenAI project (403), and a deck of
 * stock photos stops being a deck anyway.
 */
export const MAX_PROMPT_SLIDE_IMAGES = 3;

/**
 * The icon names a slide may carry. This is a copy of `DECK_SECTION_ICONS` in
 * `artifacts/mobile/services/deckIcons.ts` — the API server cannot import the
 * app — and `promptSlidesPrompt.test.ts` reads that array out of the app's
 * source and fails if the two differ.
 */
export const DECK_ICON_NAMES = [
  "target", "book", "books", "bulb", "ruler", "flag", "home", "users",
  "help", "pencil", "ticket", "sparkles", "trophy", "bars", "trend", "check",
  "atom", "flask", "leaf", "globe", "calculator", "clock", "pin", "heart", "star", "sun", "drop", "laptop",
] as const;

/**
 * Every shape a slide may ask for — a copy of `SLIDE_LAYOUTS` in the app's `slideLayout.ts`.
 * `concepts` is on the list so a saved deck round-trips, but the prompt does not
 * teach it: only Slides Maker's own builders write that one.
 */
export const DECK_LAYOUT_NAMES = ["statement", "stat", "compare", "steps", "timeline", "stats", "table", "flow", "quote", "photo", "concepts", "cycle", "tree", "venn", "mindmap"] as const;
const LAYOUT_SLIDE_TYPES = ["intro", "summary", "reveal"];

/** Charts the prompt asks for at most; the server keeps three before it cuts. */
export const MAX_PROMPT_SLIDE_CHARTS = 2;
const MAX_CHARTS_KEPT = 3;
/** Built-in drawings (number line, ten frame…) kept per deck. */
const MAX_FIGURES_KEPT = 4;
const MAX_CHART_ITEMS = 8;

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function chartNumber(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string" && /^\s*[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?\s*$/.test(v)) {
    return Number(v.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d))).replace(/[,٫]/, "."));
  }
  return NaN;
}

/** A chart this app can draw, cleaned — or null. The app re-checks with `usableChartVisual`. */
function cleanChart(raw: unknown): Record<string, unknown> | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  if (v.kind !== "chart" || (v.chartType !== "bar" && v.chartType !== "pie")) return null;
  if (!Array.isArray(v.categories) || !Array.isArray(v.values)) return null;
  if (v.categories.length !== v.values.length || v.categories.length < 2 || v.categories.length > MAX_CHART_ITEMS) return null;
  const categories = v.categories.map(c => (typeof c === "string" ? c.trim() : ""));
  if (categories.some(c => !c || c.length > 40) || new Set(categories).size !== categories.length) return null;
  const values = v.values.map(chartNumber);
  if (values.some(n => !Number.isFinite(n) || n < 0) || !values.some(n => n > 0)) return null;
  const caption = typeof v.caption === "string" ? v.caption.trim() : "";
  return { kind: "chart", chartType: v.chartType, categories, values, ...(caption ? { caption } : {}) };
}

/**
 * Keeps the structural fields a model added to its slides — `icon`, a chart
 * `visual` and, for Grade 1–3 maths, a built-in drawing — only where this app can draw them.
 *
 * Both are optional extras, so a bad one is deleted, never a reason to refuse a
 * paid deck: an icon outside the table, a chart with ragged arrays or a
 * negative bar, a chart on a slide whose `layout` already fills the screen.
 * More than three charts is cut to the first three — the prompt asks for two,
 * and a deck of charts is not the deck that was asked for.
 */
export function sanitizeDeckStructure(activity: unknown, opts: { earlyFigures?: boolean } = {}): unknown {
  if (activity === null || typeof activity !== "object" || Array.isArray(activity)) return activity;
  const deck = activity as Record<string, unknown>;
  if (!Array.isArray(deck.slides)) return activity;
  let charts = 0;
  let figures = 0;
  const slides = deck.slides.map(raw => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const slide = { ...(raw as Record<string, unknown>) };
    // A layout fills the screen in every renderer and is drawn before the slide's
    // type is looked at, so one on a question or a challenge would hide its
    // options or its answer. Only prose slides may carry one, and only a name the
    // renderers know. The payload is left for the app to judge: it re-checks every
    // field with the real limits and falls back to the slide's own words.
    // A slide with no `type` at all draws as an ordinary content slide, so only a
    // type that is present and not prose counts against the layout.
    const proseOrUntyped = typeof slide.type !== "string" || LAYOUT_SLIDE_TYPES.includes(slide.type);
    if (slide.layout !== undefined && (!(DECK_LAYOUT_NAMES as readonly string[]).includes(slide.layout as string)
      || !proseOrUntyped)) {
      delete slide.layout;
    }
    if (slide.icon !== undefined && !(DECK_ICON_NAMES as readonly string[]).includes(slide.icon as string)) delete slide.icon;
    if (slide.visual !== undefined && isEarlyVisualKind(slide.visual)) {
      // A built-in drawing: kept only on a request that was offered them, whole and
      // through the shared gate, and not under a layout that fills the screen. A slide that
      // asks gets the question role (a fact triangle must hide a corner). `visualOnReveal` is
      // for a curve that IS the answer; a figure has two views instead, so it never hides one.
      const figure = opts.earlyFigures === true && !slide.layout && figures < MAX_FIGURES_KEPT
        ? gateSlideFigure(slide.visual, slide.type)
        : undefined;
      delete slide.visualOnReveal;
      if (figure) {
        // The app draws a slide figure as `{ kind: 'figure', figure }`; a bare figure is dropped on arrival.
        slide.visual = { kind: "figure", figure };
        figures += 1;
      } else {
        delete slide.visual;
      }
    } else if (slide.visual !== undefined) {
      const chart = slide.layout ? null : cleanChart(slide.visual);
      if (chart && charts < MAX_CHARTS_KEPT) {
        slide.visual = chart;
        charts += 1;
      } else {
        delete slide.visual;
        delete slide.visualOnReveal;
      }
    }
    return slide;
  });
  return { ...deck, slides };
}

function slideCountLine(b: any, isAr: boolean): string {
  const n = Number(b.slideCount);
  if (!Number.isFinite(n) || n <= 0) {
    return isAr
      ? `لم يحدّد المعلّم عدد الشرائح — اجعلها ${DEFAULT_PROMPT_SLIDES} شرائح.`
      : `The teacher did not state a slide count — make it ${DEFAULT_PROMPT_SLIDES} slides.`;
  }
  const capped = Math.max(MIN_PROMPT_SLIDES, Math.min(MAX_PROMPT_SLIDES, Math.floor(n)));
  return isAr
    ? `أنشئ ${capped} شريحة بالضبط.`
    : `Generate exactly ${capped} slides.`;
}

/**
 * The teacher's grade/subject, offered as a hint the description can override.
 *
 * Exported for the clarifying-questions prompt, which used to ignore the
 * grade the screen sent it and so asked the teacher for it — with a list of
 * grades it made up.
 */
export function scopeLine(b: any, isAr: boolean): string {
  const grade = typeof b.grade === 'string' ? b.grade.trim() : '';
  const subject = typeof b.subject === 'string' ? b.subject.trim() : '';
  if (!grade && !subject) return '';
  const both = [subject, grade].filter(Boolean).join(' — ');
  return isAr
    ? `\nهذا المعلّم يدرّس عادةً: ${both}. استرشد بذلك في مستوى اللغة والأمثلة، لكن إن نصّ الوصف على صفٍّ أو مادةٍ أخرى فالوصف هو المرجع.`
    : `\nThis teacher usually teaches: ${both}. Use that to pitch the language and examples, but if the description names a different grade or subject, the description wins.`;
}

/** The four drawn-diagram shapes whose limits both slide prompts state. */
export type DiagramShape = "cycle" | "tree" | "venn" | "mindmap";

/**
 * The limit sentences for the four diagram shapes, in Arabic: what the app's
 * gate (`resolveSlideLayout` in the app's `slideLayout.ts`) accepts, written once.
 *
 * Prompt Slides and the Slides Maker explanation prompt both print these, so a
 * limit changed here moves in both. The app drops, without a word, any drawing
 * over a limit, so a prompt that does not say the limit gets its drawings thrown
 * away. Each sentence is the tail of its shape's bullet (the shape's name and
 * JSON come before it), so it carries no leading label.
 */
export function diagramLimitsAr(): Record<DiagramShape, string> {
  return {
    cycle: "من ٣ إلى ٦ مراحل، واسم المرحلة حتى ٢٤ حرفًا والتوضيح حتى ٦٠؛ أسماء المراحل كلها مختلفة (التكرار يُرفض)",
    tree: "من ٢ إلى ٤ فروع، ولكل فرع حتى ٤ أوراق؛ الأصل حتى ٣٢ حرفًا والفرع والورقة حتى ٢٤؛ أسماء الفروع كلها مختلفة وأوراق الفرع الواحد مختلفة (التكرار يُرفض)",
    venn: "اسم المجموعة حتى ٢٤ حرفًا. في مجموعتين حتى ٤ عناصر لكل منطقة وكل عنصر حتى ٣٢ حرفًا، وفي ثلاث مجموعات حتى ٣ عناصر قصيرة لكل مجموعة وعنصران مشتركان على الأكثر، وكل عنصر حتى ١٦ حرفًا. أسماء المجموعات مختلفة (التكرار يُرفض)، ولا بدّ من عنصر واحد على الأقل في مكان ما",
    mindmap: "من ٣ إلى ٦ عقد، والفكرة والعقدة حتى ٤٠ حرفًا، ونصوص العقد كلها مختلفة (التكرار يُرفض)",
  };
}

/** The same limits as `diagramLimitsAr`, in English. */
export function diagramLimitsEn(): Record<DiagramShape, string> {
  return {
    cycle: "3 to 6 stages; a label up to 24 characters, a note up to 60; all stage labels different (repeats are refused)",
    tree: "2 to 4 branches, up to 4 leaves each; the root up to 32 characters, a branch or leaf up to 24; all branch labels different, and the leaves within one branch different (repeats are refused)",
    venn: "a set label up to 24 characters. With two sets, up to 4 items per region and each item up to 32 characters; with three sets, at most 3 short items per set and 2 shared, each up to 16 characters. Set labels must all be different (repeats are refused), and at least one item must be given somewhere",
    mindmap: "3 to 6 nodes, the centre and each node up to 40 characters, all node texts different (repeats are refused)",
  };
}

export function promptSlidesPromptAr(b: any): string {
  const limits = diagramLimitsAr();
  return `أنت مصمّم عروض تعليمية خبير. معلّم طلب عرضًا شرائحيًا ووصفه بكلماته:

"${b.additionalContext ?? ''}"
${scopeLine(b, true)}

الوصف يحدّد الموضوع والأسلوب وأي متطلّب ذكره المعلّم صراحةً. أكمل أنت كل ما يحتاجه عرض تعليمي متكامل حتى لو لم ينصّ عليه الوصف — لا تكتفِ بحرفية الوصف، ولا تترك شريحة شبه فارغة.
${slideCountLine(b, true)}

قبل أي شيء: حدّد نوع العرض من الوصف نفسه. السؤال الفاصل واحد — هل هناك جمهور يتعلّم مادة سيُقاس إتقانه لها؟

أ) عرض تعليمي: درس أو مراجعة أو شرح مفهوم. الإجابة نعم.
ب) عرض عام: خطة، إحاطة، فعالية، طابور صباحي، لقاء أولياء أمور، احتفال، تعريف بمبادرة. الإجابة لا.

لا تفترض (أ). عرض عن «يوم الأم» أو «خطة رحلة مدرسية» ليس حصة، وكتابة «أهداف الحصة» و«مثال محلول» و«تحقّق سريع» فوقه تجعل العرض يبدو قالبًا مفروضًا على موضوعه. وبالمثل لا تُفرغ درسًا حقيقيًا من مثاله وسؤاله بحجّة أنه «عام».

لا تستخدم كلمة «الحصة» أو «الطالب» إلا في (أ) فعلًا.

بنية (أ) — عرض تعليمي:
1. شريحة غلاف (intro): العنوان + سطر واحد يقول ما الذي سيصبح الطالب قادرًا عليه في نهاية الحصة.
2. شريحة تشويق (intro): سؤال أو موقف واقعي يجعل الموضوع يستحقّ الانتباه. إن كان التشويق سؤالًا واحدًا قويًّا فاجعلها "layout": "statement" والسؤال وحده في "content" — السؤال الكبير على الشاشة أقوى من قائمة.
3. شريحة أهداف (intro): ثلاثة أسطر تبدأ بـ "• "، كل هدف سلوكي قابل للملاحظة (يحسب، يفسّر، يقارن) — لا تكتب "يفهم" أو "يعرف".
4. شريحة فاصلة (divider) واحدة على الأقل بين الأقسام.
5. شرائح الشرح (intro): معظم العرض. كل شريحة فكرة واحدة فقط.
6. دور الصف: لا تتتالَ أكثر من شريحتي شرح. بعد شريحتين على الأكثر تأتي شريحة يعمل فيها الصف — تحقّق (question) أو تحدٍّ (challenge) — ثم الفكرة التالية. عرض يشرح ست شرائح ثم يسأل مرة واحدة في آخره محاضرة لا حصة.
7. شريحة مثال محلول (challenge) بعد الفكرة التي يستعملها، مع الحل الكامل في teacher.expectedAnswer.
8. شريحة تحقّق (question) بأربعة خيارات.
9. في عرض من ١١ شريحة فأكثر: شريحة «اكتشف الخطأ» (challenge) عنوانها «اكتشف الخطأ». في "content" حلّ قصير أو قول لطالب متخيَّل (سلمى، عمر…) فيه خطأ واحد فقط، وهذا الخطأ هو خطأ شائع حقيقي في الموضوع — الذي كتبته في commonMisconceptions لإحدى شرائح الشرح. "hint" يوجّه إلى مكان البحث دون أن يسمّي الخطأ، و"answer" يسمّي الخطوة الخاطئة ويصحّحها. لا تُشِر إلى الخطأ في "content" — اكتشافه هو النشاط.
10. شريحة خلاصة (summary) في النهاية: ثلاثة أسطر "• " + جملة تقول ما الذي يأتي بعد هذه الحصة.

بنية (ب) — عرض عام:
1. شريحة غلاف (intro): العنوان + سطر واحد يقول ما الذي سيخرج به الحضور من هذا العرض.
2. شريحة تشويق (intro): لماذا هذا الموضوع الآن — مناسبة أو موقف أو سؤال حقيقي.
3. شريحة «ما الذي سنغطّيه» (intro): ثلاثة أسطر "• " تصف محتوى العرض نفسه، لا أهدافًا سلوكية. عنوانها من الموضوع («ماذا سنحضّر؟»، «محاور اللقاء»)، لا «أهداف الحصة».
4. شريحة فاصلة (divider) واحدة على الأقل بين الأقسام.
5. شرائح المحتوى (intro): معظم العرض. كل شريحة فكرة واحدة فقط، وعنوانها يقول الفكرة لا يسمّيها.
6. شريحة عملية (challenge) قرب النهاية: خطوات تُنفَّذ أو قائمة تحقّق أو توزيع أدوار — شيء يفعله الحضور، لا مسألة تُحلّ. ضع التفاصيل في teacher.expectedAnswer.
7. شريحة question اختيارية هنا: أضفها فقط إن كان في الموضوع قرار يستحق تصويت الحضور أو رأيًا يُستطلع. إن لم يكن، فلا تضعها — سؤال اختيار من متعدد على خطة احتفال يبدو امتحانًا في غير موضعه.
8. شريحة خلاصة (summary) في النهاية: ثلاثة أسطر "• " + جملة تقول الخطوة التالية العملية.

أعد JSON بالشكل الآتي (كل النصوص بالعربية عدا mediaPrompt):
{
  "activityName": "عنوان العرض",
  "activityType": "prompt-slides",
  "grade": "${b.grade ?? ''}",
  "subject": "${b.subject ?? ''}",
  "lesson": "عنوان مختصر للموضوع",
  "duration": 30,
  "difficulty": "standard",
  "groupType": "whole-class",
  "learningObjective": "الهدف من هذا العرض بجملة واحدة",
  "materials": ["شاشة عرض"],
  "deckPhotoQueries": ["english photo query for the cover", "english photo query for the section break", "english photo query for a content slide", "english photo query for another content slide"],
  "teacherPreparation": "ما يحتاجه المعلّم قبل العرض",
  "slides": [
    {
      "slideNumber": 1, "type": "intro",
      "title": "عنوان العرض",
      "content": "بنهاية هذا العرض ستكون قادرًا على ...",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "كيف تفتتح بهذه الشريحة" }
    },
    {
      "slideNumber": 2, "type": "intro",
      "title": "لماذا يهمّنا هذا؟",
      "content": "• الموقف الواقعي في سطر واحد\\n• السؤال الذي سنجيب عنه اليوم",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "اترك 30 ثانية لتخمينات الطلبة قبل الانتقال", "commonMisconceptions": "ما يظنّه الطلبة عادةً قبل الشرح" }
    },
    {
      "slideNumber": 5, "type": "intro",
      "title": "الفكرة معبَّرًا عنها كجملة خبرية لا كعنوان",
      "content": "• السطر الأول من الشرح\\n• السطر الثاني\\n• مثال قصير أو حالة خاصة",
      "icon": "bulb",
      "mediaPrompt": "short english photo search query",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "ما الذي تؤكّد عليه هنا", "commonMisconceptions": "الخطأ الشائع في هذه الفكرة تحديدًا", "expectedAnswer": "الصياغة الدقيقة للفكرة" }
    },
    {
      "slideNumber": 8, "type": "challenge",
      "title": "مثال محلول",
      "content": "نص المسألة كاملًا بمعطياتها",
      "hint": "تلميح يوجّه دون أن يحلّ",
      "answer": "الإجابة النهائية",
      "durationSeconds": 60,
      "teacher": { "expectedAnswer": "الحل خطوة بخطوة", "commonMisconceptions": "أين يقع الطلبة عادةً", "teachingTips": "اطلب الخطوة الأولى من الصف قبل أن تحلّ" }
    },
    {
      "slideNumber": 9, "type": "question",
      "title": "تحقّق سريع",
      "content": "نص السؤال",
      "options": ["الخيار الأول", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع"],
      "correctIndex": 0,
      "durationSeconds": 45,
      "teacher": { "expectedAnswer": "لماذا هذا الخيار صحيح", "commonMisconceptions": "ما الذي يدفع الطالب لكل خيار خاطئ", "teachingTips": "اقرأ توزيع الأيدي قبل الكشف" }
    },
    {
      "slideNumber": 10, "type": "summary",
      "title": "الخلاصة",
      "icon": "flag",
      "content": "• الفكرة الأولى\\n• الفكرة الثانية\\n• الفكرة الثالثة",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "ما الذي يُبنى على هذا لاحقًا" }
    }
  ],
  "teacherNotes": ["ملاحظة للمعلّم"],
  "answerKey": ["المثال المحلول: الإجابة", "تحقّق سريع: الإجابة"],
  "printables": [],
  "assessment": "كيف يعرف المعلّم أن الهدف تحقّق",
  "extensionChallenge": "امتداد للطلبة المتقدّمين"
}

أشكال الشرائح — استخدمها لتكسر رتابة العرض:
أضف الحقل "layout" إلى شريحة الشرح حين ينطبق شكلها، وإلا اتركه.
- "statement": فكرة واحدة تستحقّ أن تملأ الشاشة. "content" جملة واحدة قصيرة فقط (لا قوائم، لا أسطر متعدّدة).
- "stat": رقم يستحقّ العرض. أضف "stat": {"value":"الرقم","label":"ماذا يعني","source":"المصدر إن وُجد"}. الرقم قصير (٣ خانات أو نحوها).
  لا تخترع إحصاءات. استخدم فقط أرقامًا من صميم الموضوع (عدد القوانين، قيمة ثابت، سنة، نسبة واردة في الوصف). إن لم يكن لديك رقم حقيقي فلا تستخدم هذا الشكل.
- "compare": مقارنة حقيقية بين طرفين (قبل/بعد، صواب/خطأ، طريقتان). أضف "compare": {"leftTitle":"","left":["",""],"rightTitle":"","right":["",""]}. الطرفان ممتلئان دائمًا.
- "steps": خطوات مرتّبة لعملية. "content" أسطر تبدأ بـ "• " بالترتيب، سطران على الأقل.
- "timeline": ٣ إلى ٦ أحداث أو مراحل مرتّبة زمنيًا. أضف "timeline": [{"label":"التاريخ أو المرحلة، قصيرة","text":"ما حدث في جملة واحدة"}, ...]. فقط حين تكون التواريخ والمراحل حقيقية وواردة في الموضوع، لا مخترَعة.
- "stats": ٢ إلى ٤ أرقام حقيقية تُعرض معًا. أضف "stats": [{"value":"الرقم، قصير","label":"ماذا يعني"}, ...]. لا تخترع أرقامًا أبدًا. (رقم واحد فقط؟ استخدم "stat".)
- "table": مقارنة منظّمة بين عدة عناصر على عدة صفات. أضف "table": {"headers":["..",".."],"rows":[["..",".."],["..",".."]]}: من ٢ إلى ٤ أعمدة ومن ٢ إلى ٦ صفوف، وفي كل صف خلية واحدة بالضبط تحت كل عنوان، وكل خلية قصيرة.
- "flow": عملية أو دورة تُرسم صناديقَ وأسهمًا، من ٣ إلى ٦ مراحل. أضف "flow": {"steps":["..","..",".."],"cycle":false}، واجعل "cycle": true حين تعود العملية إلى بدايتها (دورة الماء، دورة الخلية).
الأشكال الأربعة الأخيرة (timeline وstats وtable وflow): "content" فيها جملة واحدة تلخّص الشريحة (تُستعمل إن تعذّر الرسم)، و"type" يبقى "intro" أو "summary"، ولا يُضاف "mediaPrompt" ولا "visual".
- "cycle": مراحل تعود إلى بدايتها (دورة الماء، دورة الصخور، دورة الخلية). أضف "cycle": {"stages":[{"label":"اسم المرحلة، قصير","note":"توضيح اختياري"}, ...]} ${limits.cycle}.
- "tree": تصنيف أو تفرّع (أنواع المادة، مجموعات الأعداد، سلطات الدولة). أضف "tree": {"root":"الأصل","branches":[{"label":"فرع","leaves":["..",".."]}, ...]}: ${limits.tree}.
- "venn": ما تشترك فيه مجموعتان أو ثلاث وما تنفرد به كل منها. أضف "venn": {"sets":[{"label":"..","only":[".."]},{"label":"..","only":[".."]}],"shared":[".."]}؛ ${limits.venn}.
- "mindmap": فكرة في الوسط تحيط بها أسباب أو نتائج أو أفكار فرعية. أضف "mindmap": {"center":"..","nodes":[{"text":"..","role":"cause"},{"text":"..","role":"effect"},{"text":".."}]} ${limits.mindmap}؛ و"role" اختياري: "cause" للسبب و"effect" للنتيجة.
هذه الأشكال الأربعة (cycle وtree وvenn وmindmap) كالتي قبلها: "content" جملة واحدة، و"type" يبقى "intro" أو "summary"، ولا "mediaPrompt" ولا "visual". استعملها فقط حين يكون للمحتوى هذا الشكل فعلًا، وما يزيد على الحدّ أعلاه يُرفض الرسم كله.
- "quote": عبارة أو تعريف أو قاعدة تستحقّ أن تُعرض بخط كبير. أضف "quote": {"text":"العبارة، حتى ٢٠٠ حرف","by":"قائلها أو مصدرها، اختياري"}. لا تنسب كلامًا إلى أحد ما لم يرد في الموضوع. "content" و"type" كما في cycle وtree وvenn وmindmap.
- "photo": صورة تملأ الشاشة ويعلوها العنوان وجملة واحدة، لشريحة يكون المشهد نفسه فيها هو الفكرة (مكان، ظاهرة، تجربة). "content" جملة واحدة قصيرة، و"type" يبقى "intro" أو "summary"، وأضف "mediaPrompt": عبارة إنجليزية قصيرة للبحث عن الصورة. شريحة أو شريحتان على الأكثر في العرض كله، ولا "visual".
لا تُلبس أكثر من نصف شرائح الشرح شكلًا خاصًا — التنويع هو المقصود، لا الفوضى.

الأيقونة والرسم البياني — بنية يختارها العرض نفسه لا قالب واحد لكل الشرائح:
- "icon": اسم أيقونة واحد على كل شريحة شرح وكل شريحة فاصلة وشريحة الخلاصة، وليس على الغلاف. اختر من هذه القائمة فقط: ${DECK_ICON_NAMES.join(", ")}. اختر الأقرب لما تتحدّث عنه الشريحة نفسها لا لمادة العرض كلها (atom لبنية الذرة، leaf للنبات، globe للجغرافيا، calculator للحساب، clock للزمن، drop للماء، pin لمكان، heart للصحة، sun للطاقة، laptop للتقنية، flask للتجربة). لا تكرّر الأيقونة نفسها على شريحتين متتاليتين، ولا تضع إيموجي في العنوان — الأيقونة هي رمز العنوان.
- "visual": رسم بياني، وفقط حين يحوي وصف المعلّم أو نصّه المصدري أرقامًا حقيقية قابلة للمقارنة. شكله: {"kind":"chart","chartType":"bar","categories":["بند","بند"],"values":[10,20]}. من ٢ إلى ٨ بنود، و"values" أرقام غير سالبة (لا نصوص)، وعدد البنود يساوي عدد القيم. "pie" فقط حين تكون القيم أجزاءً من كل (مجموعها نحو ١٠٠ أو نسب مئوية)، وإلا "bar". لا تخترع أرقامًا أبدًا: إن لم تجد في الوصف أو النص أرقامًا حقيقية فلا تضع "visual" في العرض كلّه، وهذا هو الأصل لا الاستثناء. لا يزيد عدد الشرائح ذات الرسم عن ${MAX_PROMPT_SLIDE_CHARTS}، ولا يوضع على شريحة تحمل "layout" أو "mediaPrompt". اكتب في "content" سطرين يقولان ما الذي يُقرأ من الرسم.

قواعد إلزامية:
- كل شريحة بلا استثناء تحمل كائن "teacher" غير فارغ. الشريحة بلا teacher تظهر للمعلّم بزرّ ملاحظات لا يفتح شيئًا.
- "content" متعدّد الأسطر: افصل بـ \\n وابدأ أسطر القوائم بـ "• ". لا تكتب فقرة واحدة متّصلة، ولا تقلّ أي شريحة عن سطرين — إلا شريحة "statement" وشريحة الغلاف وكل شريحة بشكل "timeline" أو "stats" أو "table" أو "flow" أو "quote" أو "photo"، فهذه سطر واحد عمدًا، وكذلك كل شريحة بشكل "cycle" أو "tree" أو "venn" أو "mindmap".
  الشريحة ذات السطر الواحد مرفوضة. إن لم تجد ما تقوله في سطرين فادمج الشريحة مع التي تليها واجعل العرض أقصر — ست شرائح ممتلئة أفضل من عشر أنصاف فارغة.
- لا تضع "mediaPrompt" على شريحة تحمل "layout" إلا إن كان "photo": تلك الشرائح تملأ الشاشة بشكلها الخاص ولا مكان فيها للصورة.
- شريحة الشرح فكرة واحدة فقط. إن كان لديك فكرتان فاجعلهما شريحتين.
- حين يحتاج مثال أو سؤال تشويق أو مسألة إلى سياق، فليكن من حياة الطلبة في الأردن: الدينار الأردني، وأماكن أردنية (عمّان، العقبة، البحر الميت، البتراء، إربد)، والحياة اليومية في البيت والمدرسة. لا تفرض سياقًا على فكرة مجرّدة لا تحتاجه. والأرقام التي تخترعها لمسألة تبقى قيم مسألة — لا تقدّمها حقائق عن مكان حقيقي (سعر، مسافة، عدد سكّان).
- الخيارات الثلاثة الخاطئة في شريحة question أخطاء شائعة حقيقية، لا حشوًا ولا أرقامًا عشوائية. "correctIndex" فهرس مُصفَّر (0 يعني الخيار الأول)، لا ترتيب الخيار كما يعدّه الإنسان.
- "deckPhotoQueries" مصفوفة من أربع عبارات بحث بالإنجليزية (٢-٥ كلمات لكل واحدة) تصف موضوع العرض نفسه، كلها مختلفة عن بعضها: الأولى لخلفية الغلاف، والثانية للشريحة الفاصلة، والثالثة والرابعة احتياط لشرائح المحتوى. الأربع مطلوبة. بالإنجليزية دائمًا مهما كانت لغة العرض — فهرس الصور إنجليزي، والبحث بالعربية يعود فارغًا. صِفْ الموضوع لا المادة الدراسية: عرض عن يوم الأم عبارته "mother and child hands" لا "mathematics classroom".
- "type" واحد من: intro, divider, challenge, question, summary. لا تستخدم أي نوع آخر.
- "mediaPrompt" مطلوب على ثلاث شرائح بالضبط — هذا شرط لا خيار. اخترها من شرائح الشرح/المحتوى التي تستفيد فعلًا من صورة، واكتب في كل واحدة عبارة بحث **بالإنجليزية** (2-5 كلمات) تصف ما يجب أن تُظهره الصورة. لأن هذه هي الطريقة الوحيدة لوصول صورة إلى شريحة محتوى: الغلاف والشريحة الفاصلة تأخذان خلفيتيهما من "deckPhotoQueries"، وكل شريحة أخرى تبقى نصًا خالصًا ما لم تحمل "mediaPrompt". عرض بلا واحدة منها هو عرض بصورتين فقط من عشر شرائح. لا تكتب "mediaUrl" إطلاقًا.
- لا تستعمل LaTeX ولا شرطة مائلة عكسية (\\frac، \\theta، \\times) في أي حقل؛ اكتب x^2 و3/4 و×.
- اكتب المعادلات بالحرفين اللاتينيين x و y حتى داخل النص العربي، فالتطبيق يرسم المنحنى من المعادلة الواردة في النص.
- "durationSeconds": صفر لشرائح الشرح، و45-60 لشرائح السؤال.
- لا تُضِف حقل "verified" أو "verifiedBy" إطلاقًا.${firstGradeClauseAr(b, "visual", { ifLesson: true, figures: usesEarlyFigures("prompt-slides", b) })}${usesEarlyFigures("prompt-slides", b) ? earlyFigureBlockAr("slide") : ""}`;
}

export function promptSlidesPromptEn(b: any): string {
  const limits = diagramLimitsEn();
  return `You are an expert instructional slide designer. A teacher asked for a deck and described it in their own words:

"${b.additionalContext ?? ''}"
${scopeLine(b, false)}

The description sets the topic, the tone and any requirement the teacher stated outright. You fill in everything a complete teaching deck needs even where the description did not spell it out — do not stop at the literal words, and never leave a slide near-empty.
${slideCountLine(b, false)}

First, decide which kind of deck the description is asking for. One question settles it: is there an audience learning material they will be assessed on?

A) A teaching deck: a lesson, a revision session, an explanation of a concept. The answer is yes.
B) A general deck: a plan, a briefing, an event, a morning assembly, a parents' evening, a celebration, an introduction to an initiative. The answer is no.

Do not assume (A). A deck about Mother's Day or a school trip plan is not a lesson, and putting "lesson objectives", a "worked example" and a "quick check" on top of it makes the deck look like a template forced onto its subject. Equally, do not strip a real lesson of its example and its check by calling it "general".

Use the words "lesson", "class" and "student" only when (A) is actually true.

Structure for (A) — a teaching deck:
1. Cover slide (intro): the title + one line naming what a student will be able to do by the end.
2. Hook slide (intro): a question or real situation that makes the topic worth attention. When the hook is one strong question, make it "layout": "statement" with that question alone in "content" — one big question on screen beats a list.
3. Objectives slide (intro): three lines starting "• ", each an observable outcome (calculates, explains, compares) — never "understands" or "knows".
4. At least one divider slide between sections.
5. Concept slides (intro): the bulk of the deck. Exactly one idea per slide.
6. The class's turn: Never more than two concept slides in a row. After at most two, the next slide is one the class acts on — a check (question) or a challenge — and only then the next idea. A deck that explains for six slides and asks once at the end is a lecture, not a lesson.
7. A worked example (challenge) after the idea it uses, with the full solution in teacher.expectedAnswer.
8. A check slide (question) with four options.
9. In a deck of 11 slides or more: a "Spot the mistake" slide (challenge) titled "Spot the mistake". "content" shows a short solution or claim by an imaginary student (Salma, Omar…) with exactly one error, and that error is a real common misconception in this topic — the one you wrote in a concept slide's commonMisconceptions. "hint" says where to look without naming the error; "answer" names the wrong step and corrects it. Never mark the error in "content" — finding it is the activity.
10. A summary slide at the end: three "• " lines + a sentence naming what comes next.

Structure for (B) — a general deck:
1. Cover slide (intro): the title + one line naming what the audience leaves with.
2. Hook slide (intro): why this topic now — an occasion, a situation, or a real question.
3. A "what we'll cover" slide (intro): three "• " lines describing the deck's own content, not behavioural objectives. Title it from the subject ("What we're preparing", "What we'll go through") — never "lesson objectives".
4. At least one divider slide between sections.
5. Content slides (intro): the bulk of the deck. One idea per slide, and the title states the idea rather than labelling it.
6. A practical slide (challenge) near the end: steps to carry out, a checklist, or who does what — something the audience does, not a problem to solve. Put the detail in teacher.expectedAnswer.
7. A question slide is OPTIONAL here: add one only if the topic holds a decision worth putting to the room or an opinion worth polling. Otherwise leave it out — a multiple-choice question about a celebration plan reads as an exam in the wrong place.
8. A summary slide at the end: three "• " lines + a sentence naming the practical next step.

Return JSON in this exact shape (all text in English; mediaPrompt is English too):
{
  "activityName": "Deck title",
  "activityType": "prompt-slides",
  "grade": "${b.grade ?? ''}",
  "subject": "${b.subject ?? ''}",
  "lesson": "Short topic label",
  "duration": 30,
  "difficulty": "standard",
  "groupType": "whole-class",
  "learningObjective": "What this deck is for, in one sentence",
  "materials": ["Projector"],
  "deckPhotoQueries": ["english photo query for the cover", "english photo query for the section break", "english photo query for a content slide", "english photo query for another content slide"],
  "teacherPreparation": "What the teacher needs before presenting",
  "slides": [
    {
      "slideNumber": 1, "type": "intro",
      "title": "Deck title",
      "content": "By the end of this deck you will be able to ...",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "How to open on this slide" }
    },
    {
      "slideNumber": 2, "type": "intro",
      "title": "Why this matters",
      "content": "• The real situation in one line\\n• The question we answer today",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "Leave 30 seconds for guesses before moving on", "commonMisconceptions": "What students usually assume beforehand" }
    },
    {
      "slideNumber": 5, "type": "intro",
      "title": "The idea stated as a claim, not a label",
      "content": "• First line of the explanation\\n• Second line\\n• A short example or special case",
      "icon": "bulb",
      "mediaPrompt": "short english photo search query",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "What to stress here", "commonMisconceptions": "The specific error on this idea", "expectedAnswer": "The precise statement of the idea" }
    },
    {
      "slideNumber": 8, "type": "challenge",
      "title": "Worked example",
      "content": "The full problem with its given values",
      "hint": "A hint that guides without solving",
      "answer": "The final answer",
      "durationSeconds": 60,
      "teacher": { "expectedAnswer": "The step-by-step solution", "commonMisconceptions": "Where students usually slip", "teachingTips": "Ask the class for step one before you solve" }
    },
    {
      "slideNumber": 9, "type": "question",
      "title": "Quick check",
      "content": "The question text",
      "options": ["First option", "Second option", "Third option", "Fourth option"],
      "correctIndex": 0,
      "durationSeconds": 45,
      "teacher": { "expectedAnswer": "Why that option is right", "commonMisconceptions": "What pulls a student to each wrong option", "teachingTips": "Read the spread of hands before revealing" }
    },
    {
      "slideNumber": 10, "type": "summary",
      "title": "Summary",
      "icon": "flag",
      "content": "• First takeaway\\n• Second takeaway\\n• Third takeaway",
      "durationSeconds": 0,
      "teacher": { "teachingTips": "What gets built on this afterwards" }
    }
  ],
  "teacherNotes": ["A note for the teacher"],
  "answerKey": ["Worked example: the answer", "Quick check: the answer"],
  "printables": [],
  "assessment": "How the teacher knows the objective was met",
  "extensionChallenge": "An extension for advanced students"
}

Slide shapes — use them so the deck does not read as one card repeated:
Add a "layout" field to a concept slide when its shape fits; otherwise leave it out.
- "statement": one idea worth filling the screen. "content" is a single short sentence — no lists, no multiple lines.
- "stat": a figure worth projecting. Add "stat": {"value":"the figure","label":"what it means","source":"where it is from, if any"}. Keep the figure short (about three characters).
  Never invent statistics. Use only numbers intrinsic to the subject (how many laws, the value of a constant, a year, a percentage the teacher's description supplied). With no real number, do not use this shape.
- "compare": a genuine two-sided contrast (before/after, right/wrong, two methods). Add "compare": {"leftTitle":"","left":["",""],"rightTitle":"","right":["",""]}. Both sides always filled.
- "steps": the ordered stages of a process. "content" is "• " lines in order, at least two.
- "timeline": 3 to 6 events or stages in time order. Add "timeline": [{"label":"the date or stage, short","text":"what happened, one sentence"}, ...]. Only when the dates and stages are real and part of the topic — never invented.
- "stats": 2 to 4 real figures shown together. Add "stats": [{"value":"the figure, short","label":"what it means"}, ...]. Never invent a figure. (Only one figure? Use "stat".)
- "table": a structured comparison of several things across several attributes. Add "table": {"headers":["..",".."],"rows":[["..",".."],["..",".."]]}: 2 to 4 columns and 2 to 6 rows, exactly one cell under every header in every row, every cell short.
- "flow": a process or cycle drawn as boxes and arrows, 3 to 6 stages. Add "flow": {"steps":["..","..",".."],"cycle":false}, and set "cycle": true when the process returns to its start (the water cycle, the cell cycle).
For the last four shapes (timeline, stats, table, flow): "content" is ONE sentence that sums the slide up (it is what shows if the shape cannot be drawn), "type" stays "intro" or "summary", and there is no "mediaPrompt" and no "visual".
- "cycle": stages that return to the start (the water cycle, the rock cycle, the cell cycle). Add "cycle": {"stages":[{"label":"stage name, short","note":"optional one-line note"}, ...]}, ${limits.cycle}.
- "tree": a classification or breakdown (types of matter, number sets, branches of government). Add "tree": {"root":"..","branches":[{"label":"..","leaves":["..",".."]}, ...]}: ${limits.tree}.
- "venn": what two or three sets share and what each has alone. Add "venn": {"sets":[{"label":"..","only":[".."]},{"label":"..","only":[".."]}],"shared":[".."]}; ${limits.venn}.
- "mindmap": one idea in the middle with causes, effects or sub-ideas around it. Add "mindmap": {"center":"..","nodes":[{"text":"..","role":"cause"},{"text":"..","role":"effect"},{"text":".."}]}, ${limits.mindmap}; "role" is optional: "cause" or "effect".
These four (cycle, tree, venn, mindmap) work like the ones above: "content" is one sentence, "type" stays "intro" or "summary", no "mediaPrompt" and no "visual". Use one only when the content really has that shape; going over a limit above gets the whole drawing refused.
- "quote": a phrase, definition or rule worth setting in large type. Add "quote": {"text":"the phrase, up to 200 characters","by":"who said it or where it is from, optional"}. Never attribute words to someone the topic does not name. "content" and "type" as for cycle, tree, venn and mindmap.
- "photo": a full-screen picture with the title and ONE sentence over it, for a slide whose scene is the idea (a place, a phenomenon, an experiment). "content" is one short sentence, "type" stays "intro" or "summary", and add "mediaPrompt": a short English phrase to search the picture by. One or two in the whole deck, and no "visual".
Give a special shape to no more than half the concept slides — the point is variety, not chaos.

Icons and charts — structure the deck chooses for itself, not one template for every slide:
- "icon": one icon name on every concept slide, every section break and the summary — not the cover. Choose from this list only: ${DECK_ICON_NAMES.join(", ")}. Pick the one closest to what THAT slide is about, not to the deck's subject as a whole (atom for atomic structure, leaf for plants, globe for geography, calculator for arithmetic, clock for time, drop for water, pin for a place, heart for health, sun for energy, laptop for technology, flask for an experiment). Never the same icon on two consecutive slides, and no emoji in a title — the icon is the title's symbol.
- "visual": a chart, and only when the teacher's description or pasted source contains real, comparable figures. Shape: {"kind":"chart","chartType":"bar","categories":["item","item"],"values":[10,20]}. 2 to 8 items; "values" are non-negative numbers (never strings); as many items as values. Use "pie" only when the values are parts of one whole (they sum to about 100, or are percentages), otherwise "bar". Never invent figures: if the description and source hold no real numbers, put no "visual" anywhere in the deck — that is the default, not the exception. At most ${MAX_PROMPT_SLIDE_CHARTS} slides, and never on a slide that carries a "layout" or a "mediaPrompt". Write two lines of "content" saying what the chart shows.

Mandatory rules:
- Every slide without exception carries a non-empty "teacher" object. A slide without one shows the teacher a notes button that opens nothing.
- "content" is multi-line: separate with \\n and start list lines with "• ". Never one unbroken paragraph, and never fewer than two lines on any slide — except a "statement" slide, the cover, and a slide shaped "timeline", "stats", "table", "flow", "quote" or "photo", which are one line on purpose, as is a slide shaped "cycle", "tree", "venn" or "mindmap".
  A one-line slide is rejected. If you cannot find two lines worth saying, merge that slide into the next one and make the deck shorter — six full slides beat ten half-empty ones.
- Never put "mediaPrompt" on a slide that carries a "layout" unless it is "photo": any other shape fills the screen with its own drawing and has nowhere to put a picture.
- A concept slide carries exactly one idea. If you have two ideas, make two slides.
- When an example, a hook or a problem needs a setting, set it in the students' own Jordan: Jordanian dinars (JD), Jordanian places (Amman, Aqaba, the Dead Sea, Petra, Irbid), everyday life at home and at school. Do not force a setting onto an abstract idea that needs none. Numbers you make up for a problem stay problem values — never as facts about a real place (a price, a distance, a population).
- The three wrong options on a question slide are real, plausible misconceptions — not filler, not random numbers. "correctIndex" is 0-based (0 means the first option), never the option's position as a person would count it.
- "deckPhotoQueries" is FOUR English search phrases (2-5 words each) describing the deck's own subject, all different from each other: the first backs the cover, the second the section break, and the third and fourth are spares for content slides. All four are required. Always English whatever language the deck is in — the photo index is English and an Arabic query comes back empty. Describe the TOPIC, not the school subject: a Mother's Day deck wants "mother and child hands", never "mathematics classroom".
- "type" is one of: intro, divider, challenge, question, summary. Never any other type.
- "mediaPrompt" is REQUIRED on exactly three slides — a requirement, not an option. Choose the three concept/content slides that genuinely gain from a picture, and give each one an **English** search phrase (2-5 words) describing what the picture should show. This is the only way a picture ever reaches a content slide: the cover and the section break take their backgrounds from "deckPhotoQueries", and every other slide stays pure text unless it carries a "mediaPrompt". A deck with none is a deck with two pictures in ten slides. Never write "mediaUrl".
- Never write LaTeX or a backslash (\\frac, \\theta, \\times) in any field: write x^2, 3/4 and ×.
- Write equations with latin x and y even inside other prose — the app plots the curve from the equation stated in the text.
- "durationSeconds": zero for teaching slides, 45-60 for question slides.
- Never add a "verified" or "verifiedBy" field.${firstGradeClauseEn(b, "visual", { ifLesson: true, figures: usesEarlyFigures("prompt-slides", b) })}${usesEarlyFigures("prompt-slides", b) ? earlyFigureBlockEn("slide") : ""}`;
}

/** Fields that only mean something when a verifier actually ran. */
const UNEARNED_VERIFICATION_FIELDS = ['verified', 'verifiedBy', 'computedAnswer'] as const;

/**
 * Strips any `verified` / `verifiedBy` / `computedAnswer` a live model invented
 * on its own output. Same reasoning as the identically named helper in
 * `classroomPrompts.ts`: nothing ran a verifier over this deck, so the badge
 * would vouch for text nobody checked.
 */
export function stripUnearnedPromptSlideVerification(activity: unknown): unknown {
  if (activity === null || typeof activity !== 'object' || Array.isArray(activity)) {
    return activity;
  }
  const deck = activity as Record<string, unknown>;
  if (!Array.isArray(deck.slides)) return activity;
  const slides = deck.slides.map(raw => {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const slide = { ...(raw as Record<string, unknown>) };
    for (const field of UNEARNED_VERIFICATION_FIELDS) delete slide[field];
    return slide;
  });
  return { ...deck, slides };
}
