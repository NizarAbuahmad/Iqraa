/**
 * The drawing format, as the exam and lesson prompts describe it to the model.
 * Every number comes from `FIGURE_LIMITS`, so the prompt cannot drift from the
 * gate; the examples are tested against the gate.
 */
import { FIGURE_LIMITS as L, PICTURE_KINDS, SLIDE_FIGURE_KINDS, type SlideFigureKind } from "@workspace/figure";
import { isFirstGrade, isSecondGrade, isThirdGrade } from "./firstGrade.ts";
import { chartMoreFormatAr, chartMoreFormatEn, moreChartModesIn } from "./chartMorePrompt.ts";

const EXAMPLES = [
  '{"kind":"function-graph","functions":[{"expr":"x^2 - 4","label":"f"}],"x":[-3,3],"points":[{"at":1,"label":"A"}]}',
  '{"kind":"vectors","vectors":[{"from":[0,0],"to":[3,2],"label":"u"},{"from":[0,0],"to":[-1,2.5],"label":"v"}],"components":true}',
];

export function figureFormatEn(): string {
  return [
    "A drawing is one of two kinds. A drawing outside these limits is dropped whole and the text stands alone:",
    `- "function-graph": {"kind","functions":[{"expr","label"}] (1 to ${L.maxFunctions}; expr is Latin, in x, using numbers only (no pi, no e), + - * / ^ ( ) and sin/cos/tan in radians, at most ${L.maxExprChars} characters, values below ${L.maxSampleAbs} in magnitude), "x":[from,to] (width ${L.minXWidth} to ${L.maxXWidth}), optional "y":[from,to] (height ${L.minYHeight} to ${L.maxYHeight}), optional "points":[{"at": an x value inside "x","label"}] (at most ${L.maxPoints}; the point is placed on the FIRST function's curve, you give only x, and it must fall inside "y" when "y" is given; mark only a point the question names, never the answer: not a root, vertex or intercept the question asks for)}.`,
    `- "vectors": {"kind","vectors":[{"from":[x,y],"to":[x,y],"label"}] (1 to ${L.maxVectors}; every coordinate a multiple of 0.5 with absolute value at most ${L.maxCoord}), optional "components": true (dashed horizontal and vertical parts)}.`,
    "Never repeat a function (the same expr) or a vector (the same from and to) in one drawing, and never reuse a label.",
    "A label is 1 to 3 letters, optionally followed by one digit or a prime (A, u, f, v1, B'). Never put a value, coordinates or an equation in a label, and never a word that names a number (six, ten): the drawing is shown to the student and must not give the answer away.",
    "Examples:",
    ...EXAMPLES,
  ].join("\n");
}

export function figureFormatAr(): string {
  return [
    "الرسم من نوعين، والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:",
    `- "function-graph": {"kind","functions":[{"expr","label"}] (من 1 إلى ${L.maxFunctions}؛ expr بالأحرف اللاتينية بدلالة x وتستعمل + - * / ^ ( ) و sin/cos/tan بالراديان وبأعداد فقط (دون pi أو e)، بحدٍّ أقصى ${L.maxExprChars} حرفًا، وقيمها أقل من ${L.maxSampleAbs} بالقيمة المطلقة)، "x":[من,إلى] (العرض من ${L.minXWidth} إلى ${L.maxXWidth})، و"y":[من,إلى] اختياري (الارتفاع من ${L.minYHeight} إلى ${L.maxYHeight})، و"points":[{"at": قيمة x داخل "x","label"}] اختياري (حتى ${L.maxPoints}؛ تُوضع النقطة على منحنى الاقتران الأول وأنت تعطي x فقط، ويجب أن تقع داخل "y" إن ذُكر؛ علّم نقطةً ذكرها السؤال فقط ولا تعلّم الإجابة: لا جذرًا ولا رأسًا ولا نقطة تقاطع يطلبها السؤال)}.`,
    `- "vectors": {"kind","vectors":[{"from":[x,y],"to":[x,y],"label"}] (من 1 إلى ${L.maxVectors}؛ كل إحداثي من مضاعفات 0.5 وقيمته المطلقة ${L.maxCoord} على الأكثر)، و"components": true اختياري (الجزآن الأفقي والرأسي بخط متقطع)}.`,
    "لا تكرّر اقترانًا (expr نفسه) ولا متجهًا (from و to نفسهما) في الرسم الواحد، ولا تستعمل الوسم نفسه مرتين.",
    "الوسم من 1 إلى 3 أحرف، ويجوز أن يليها رقم واحد أو شرطة عليا (A، u، f، v1، B'). لا تكتب في الوسم قيمةً أو إحداثيات أو معادلة، ولا كلمة تدل على عدد (ستة، عشر، six): الرسم يُعرض على الطالب ويجب ألّا يكشف الإجابة.",
    "أمثلة:",
    ...EXAMPLES,
  ].join("\n");
}

/**
 * Off unless exactly "true", like `BOOK_ITEMS_LIVE`, and read per request. Live angle drawings have not
 * been compared with a real model's output, and a figure-bearing paper must not enter the shared pool
 * until a teacher has reviewed a sample, so merging changes nothing in production until it is set.
 */
export function isQuestionFiguresLiveOn(): boolean {
  return process.env["QUESTION_FIGURES_LIVE"] === "true";
}

export type FigureKind = "angles" | "shape" | "triangles" | "function-graph" | "number-line" | "counters" | "hundred-chart" | "fact-triangle" | "chart";
// The grade reaches the request as `grade` (a name, or a number), `gradeId`, or inside a lesson / unit id —
// the same fields `isFirstGrade` / `isSecondGrade` read, so one grade rule serves the Grade 1-2 prompt clauses too.
type FigureBody = {
  subject?: unknown;
  topic?: unknown;
  figures?: unknown;
  grade?: unknown;
  gradeId?: unknown;
  lessonId?: unknown;
  unitId?: unknown;
} | null | undefined;

// «زاوية / زاويتان» and the plural «الزوايا» (the lesson is «العلاقات بين الزوايا»). The English "angle" must
// not be the tail of "triangle" or "rectangle", which are shape topics, so a letter before it rules it out.
const ANGLES_TOPIC = /زاو|زوا|(?<![a-z])angle/i;
// The Jordanian books say «متطابق الضلعين» for isosceles and «متطابق الأضلاع» for equilateral; «حساب المثلثات» (trigonometry) is not a triangle drawing.
const TRIANGLES_TOPIC = /تطابق المثلثات|المثلثات المتطابق|مجموع زوايا المثلث|زوايا المثلث|تصنيف المثلثات|congruent triangles|classifying triangles|isosceles|equilateral triangle|angles? (?:of|in) a triangle|triangle angle sum/i;
// The Grade 8 lessons about lines on the coordinate plane: solving a system by GRAPHING (not by substitution or elimination), slope, the two
// line-equation forms, and parallel / perpendicular lines. Tested against the real titles (`figureTopicKinds.test.ts`), folded of harakat.
const GRAPH_TOPIC = /نظام.*معادلتين.*بيانيا|ميل المستقيم|معادلة المستقيم بصيغة|المستقيمات المتوازية والمتعامدة|system of two linear equations by graphing|slope of a line|equation of a line in|parallel and perpendicular lines/i;
const SHAPE_TOPIC = /مستطيل|مربع|مثلث|دائرة|دائره|محيط|مساحة|مساحه|فيثاغورس|rectangle|triangle|circle|perimeter|area|pythagor/i;
// Lessons whose title carries a shape word that is not a drawable shape: the square OF A NUMBER and the square root (not a square), and
// volumes and prisms (a solid, which the shape kind cannot draw). They are tested against the real Grade 1-10 titles (`figureTopicKinds.test.ts`).
const NOT_SHAPE_TOPIC = /مربع العدد|الجذر التربيعي|المنشور|حجم/i;
// Grades 1-2 only (see `figureKindsFor`), which is what keeps the broad counters words («الجمع», "add") harmless.
const LINE_TOPIC = /خط الأعداد|خط الاعداد|القفز|number line|skip count|jump/i;
const COUNTERS_TOPIC = /العشرات|الآحاد|الاحاد|القيمة المنزلية|مكونات العدد|الطرح|الجمع|tens|ones|place value|ten frame|take away|add/i;
// A counter holds at most 20 objects, so the Grade 2 lessons that add and subtract 2- and 3-digit numbers (estimating, regrouping,
// zeros, counting in hundreds) take none, whatever their «الجمع» / «الطرح». The Grade 1 mental-addition and doubling lessons stay.
const NOT_COUNTERS_TOPIC = /تقدير|أصفار|اصفار|[إا]عادة التجميع|الواحدات والعشرات والمئات/i;
// The Grade 1 lesson «لوحة الأعداد» (the 1-100 board), written with either ta marbuta or ha in the curriculum files, and the English title.
const HUNDRED_TOPIC = /لوح[ةه] ال[أا]عداد|number chart|hundred chart|hundreds chart/i;
// The lesson «الحقائق المترابطة» (Grade 1: addition and subtraction, Grade 3: multiplication and division), and its English title.
// Not «مثلث», which is a shape topic: the lesson title never names the triangle.
const FACT_TOPIC = /الحقائق المترابطة|الحقائق المترابطه|related facts|fact famil/i;
// The data lessons that are drawn as a bar graph, a picture graph, a dot plot or a stem-and-leaf plot, any grade. «بالصور» is
// «with pictures»: «بالصورة» (in the form of: «بالصورة العشرية», «بالصورة القياسية») is not, hence the lookahead. The other charts
// (double bar, line graph, histogram, sector, box plot, and since slice 4c the G6 class-interval histogram, the G9 frequency-density
// histogram and the G10 cumulative frequency curve) are other drawings with a clause of their own (`chartMorePrompt.ts`): a
// single-series bar clause would contradict their lesson, so NOT_CHART_TOPIC keeps THIS four-mode clause off them. Scatter plots
// are in neither: no lesson of Grades 1-10 draws one, and nothing serves it.
// «الأعمدة» alone is not a chart («الجمع بالأعمدة» is column addition): it must follow the word that makes it a data lesson, with or without the
// hamza. «data … with pictures» is the English Grade 2 pair («Representing Data with Pictures», «Interpreting Data Represented with Pictures»).
const CHART_TOPIC = /(?:تمثيل|التمثيل|الممثلة).*(?:الأعمدة|الاعمدة)|بالصور(?!ة)|الممثلة بالصور|بالنقاط|الساق والورقة|bar (graph|chart)|pictograph|picture graph|data .*with pictures|dot plot|stem.and.leaf/i;
const NOT_CHART_TOPIC = /المزدوج|الخطوط|المدرج|القطاع|الانتشار|الصندوق|double bar|line graph|histogram|\bpie\b|scatter|box plot/i;
// Harakat and tatweel, stripped from the topic before any kind's regex is tested (`figureKindsFor`).
const TASHKEEL = /[\u064B-\u065F\u0670\u0640]/g;

/**
 * Which drawings does this worksheet / homework / quiz request take? ONE predicate for the three
 * places that must agree: the prompt clause, the pool key and the `visual` gate (`sanitizeWorksheetExtras`).
 * Empty unless all of: the env flag is on, the request is maths, and it carries `figures === true`
 * (strictly boolean, set by the screens that draw it). Then by topic: angles for an angles topic, shape for a
 * plane-shape topic (a topic that is both gets both, a game, a chat or a fractions paper gets none, and its key
 * and prompt are untouched). With the flag off, which is the default, every request's prompt, key and stored
 * output is exactly what it was before the feature.
 *
 * Number lines and counters are for Grades 1 and 2 ONLY: they are drawn for six- and seven-year-olds, and the
 * words that name them («الجمع», "add") mean nothing in a Grade 7 request. A request whose grade cannot be read
 * (`isFirstGrade` / `isSecondGrade`: name, `gradeId`, lesson or unit id) gets neither. A topic that names the
 * number line (جمع على خط الأعداد) takes the line alone: its «الجمع» is not a request for counters.
 *
 * A chart is for a data lesson of any grade (and a request without a grade): bar graph, picture graph, dot plot, stem-and-leaf plot,
 * and (slice 4b) tally chart, line graph, double bar graph, pie chart, quartiles (box plot) and histogram, each named by its own
 * lesson title (`chartMorePrompt.ts`); and (slice 4c) the G6 class-interval histogram «الجداول والمخططات التكرارية ذات الفئات», the
 * G9 frequency-density half of «المدرجات التكرارية» and the G10 cumulative frequency curve «المنحنى التكراري التراكمي», all served
 * by `chartMorePrompt.ts` through `moreChartModesIn`; never a lesson no template draws (scatter plots, the frequency tables).
 * A topic that is a chart AND names counters words (الجمع والتمثيل بالصور) takes both.
 */
export function figureKindsFor(b: FigureBody): FigureKind[] {
  if (!b || b.figures !== true || !isQuestionFiguresLiveOn()) return [];
  if (!/math|رياضيات/i.test(String(b.subject ?? ""))) return [];
  // Folded once for every kind: the curriculum files write Grades 1-6 with harakat, and the topic is the lesson title.
  const topic = String(b.topic ?? "").replace(TASHKEEL, "");
  const kinds: FigureKind[] = [];
  if (ANGLES_TOPIC.test(topic)) kinds.push("angles");
  if (SHAPE_TOPIC.test(topic) && !NOT_SHAPE_TOPIC.test(topic)) kinds.push("shape");
  if (TRIANGLES_TOPIC.test(topic)) kinds.push("triangles");
  if (GRAPH_TOPIC.test(topic)) kinds.push("function-graph");
  const grade = { grade: b.grade, gradeId: b.gradeId, lessonId: b.lessonId, unitId: b.unitId };
  if (isFirstGrade(grade) || isSecondGrade(grade)) {
    if (LINE_TOPIC.test(topic)) kinds.push("number-line");
    else if (COUNTERS_TOPIC.test(topic) && !NOT_COUNTERS_TOPIC.test(topic)) kinds.push("counters");
    if (HUNDRED_TOPIC.test(topic)) kinds.push("hundred-chart");
  }
  // The fact triangle is for Grades 1-3 (the related-facts lesson is Grade 1 addition and Grade 3 multiplication).
  if ((isFirstGrade(grade) || isSecondGrade(grade) || isThirdGrade(grade)) && FACT_TOPIC.test(topic)) kinds.push("fact-triangle");
  // Charts are named by their lesson, not by an age: no grade gate (a Grade 1 picture graph and a Grade 7 stem-and-leaf plot alike).
  if (isLegacyChartTopic(topic) || moreChartModesIn(topic).length > 0) kinds.push("chart");
  return kinds;
}

const isLegacyChartTopic = (folded: string): boolean => CHART_TOPIC.test(folded) && !NOT_CHART_TOPIC.test(folded);
const foldTopic = (topic: unknown): string => String(topic ?? "").replace(TASHKEEL, "");

/**
 * The chart modes a topic's lesson draws, in the order its clause lists them: slice 4's four (bar, picto, dot, stem-leaf) when the
 * topic is one of those lessons, then the tally, line, double-bar, pie, histogram, box, density-histogram and ogive modes
 * (slices 4b and 4c) for the lesson that names each. The clause lists ONLY these, so a Grade 5 line-graph request is not offered a pie chart it would misuse.
 */
export function chartModesFor(topic: unknown): string[] {
  const folded = foldTopic(topic);
  return [...(isLegacyChartTopic(folded) ? ["bar", "picto", "dot", "stem-leaf"] : []), ...moreChartModesIn(folded)];
}

/**
 * The chart clause of a topic. A topic of slice 4's lessons gets `chartFormatAr/En` byte for byte; the new lessons get the clause of
 * just their modes; a topic that is both (not a real lesson title) gets the four-mode clause and then the other.
 */
export function chartClauseFor(topic: unknown, lang: "ar" | "en"): string {
  const folded = foldTopic(topic);
  const more = moreChartModesIn(folded);
  const legacy = isLegacyChartTopic(folded) ? (lang === "ar" ? chartFormatAr() : chartFormatEn()) : "";
  const added = more.length > 0 ? (lang === "ar" ? chartMoreFormatAr(more) : chartMoreFormatEn(more)) : "";
  return legacy && added ? `${legacy}\n${added}` : legacy || added;
}

/** Does this request take any drawing at all? */
export const wantsFigures = (b: FigureBody): boolean => figureKindsFor(b).length > 0;

/** Does this request take the angles drawing? Kept for slice 1a's call sites and tests, which mean angles. */
export const wantsAnglesFigures = (b: FigureBody): boolean => figureKindsFor(b).includes("angles");

/**
 * The drawing clauses of a request's prompt, each led by a newline, in a fixed order (angles, shape, number-line,
 * counters, hundred-chart, fact-triangle, chart): empty when it takes none, so a request with no drawing is byte for byte what it was.
 */
export function figureClausesAr(b: FigureBody): string {
  return clausesByKindAr(figureKindsFor(b), b?.topic);
}
export function figureClausesEn(b: FigureBody): string {
  return clausesByKindEn(figureKindsFor(b), b?.topic);
}

function clausesByKindAr(kinds: readonly FigureKind[], topic: unknown): string {
  return (
    (kinds.includes("angles") ? `\n${anglesFormatAr()}` : "") +
    (kinds.includes("shape") ? `\n${shapeFormatAr()}` : "") +
    (kinds.includes("triangles") ? `\n${trianglesFormatAr()}` : "") +
    (kinds.includes("function-graph") ? `\n${graphFormatAr()}` : "") +
    (kinds.includes("number-line") ? `\n${lineFormatAr()}` : "") +
    (kinds.includes("counters") ? `\n${countersFormatAr()}` : "") +
    (kinds.includes("hundred-chart") ? `\n${hundredFormatAr()}` : "") +
    (kinds.includes("fact-triangle") ? `\n${triangleFormatAr()}` : "") +
    (kinds.includes("chart") ? `\n${chartClauseFor(topic, "ar")}` : "")
  );
}
function clausesByKindEn(kinds: readonly FigureKind[], topic: unknown): string {
  return (
    (kinds.includes("angles") ? `\n${anglesFormatEn()}` : "") +
    (kinds.includes("shape") ? `\n${shapeFormatEn()}` : "") +
    (kinds.includes("triangles") ? `\n${trianglesFormatEn()}` : "") +
    (kinds.includes("function-graph") ? `\n${graphFormatEn()}` : "") +
    (kinds.includes("number-line") ? `\n${lineFormatEn()}` : "") +
    (kinds.includes("counters") ? `\n${countersFormatEn()}` : "") +
    (kinds.includes("hundred-chart") ? `\n${hundredFormatEn()}` : "") +
    (kinds.includes("fact-triangle") ? `\n${triangleFormatEn()}` : "") +
    (kinds.includes("chart") ? `\n${chartClauseFor(topic, "en")}` : "")
  );
}

/** Where a slide drawing is asked for: the lesson explanation (a lesson title picks the kinds) or a teacher's own deck. */
export type SlideFigureSource = "lesson-teaching" | "prompt-slides";

// The picture kinds (clock, coins, fraction...) are drawn from book packs on the client; the model is not told about them.
type PromptedSlideKind = Exclude<SlideFigureKind, (typeof PICTURE_KINDS)[number]>;
const PROMPTED_SLIDE_KINDS = SLIDE_FIGURE_KINDS.filter((k): k is PromptedSlideKind => !(PICTURE_KINDS as readonly string[]).includes(k));

/**
 * Which of the four early drawings (number line, counters, hundred chart, fact triangle) may a SLIDE carry?
 * Empty unless the env flag is on, the request is maths and the grade reads as 1-3, so with the flag off (the
 * default) a request's prompt, key and stored output are exactly what they were. The slide is never told by the
 * client: the server decides, from what it already holds.
 *
 * A lesson explanation takes what the lesson's title takes for a question (`figureKindsFor`: a number-line lesson
 * gets the line, a place-value lesson gets counters...). A teacher's free-text deck has no lesson title, only prose
 * (matching words in prose would fire on any «الجمع»), so it is offered every drawing its grade has, and the gate
 * and the teacher, who reads the deck before projecting it, decide which stay.
 */
export function slideFigureKindsFor(source: SlideFigureSource, b: FigureBody): PromptedSlideKind[] {
  if (!b || !isQuestionFiguresLiveOn()) return [];
  if (!/math|رياضيات/i.test(String(b.subject ?? ""))) return [];
  if (source === "lesson-teaching") {
    const kinds = figureKindsFor({ ...b, figures: true });
    return PROMPTED_SLIDE_KINDS.filter(k => kinds.includes(k));
  }
  const grade = { grade: b.grade, gradeId: b.gradeId, lessonId: b.lessonId, unitId: b.unitId };
  const lowGrades = isFirstGrade(grade) || isSecondGrade(grade);
  return PROMPTED_SLIDE_KINDS.filter(k => (k === "fact-triangle" ? lowGrades || isThirdGrade(grade) : lowGrades));
}

/** The most slide drawings a deck keeps (a deck of drawings is not the deck asked for). */
export const MAX_SLIDE_FIGURES = 4;

/**
 * The slide-drawing block of a prompt, led by a newline; empty when the request is offered none, so such a prompt is
 * byte for byte what it was. The per-kind clauses are the question ones (`lineFormatAr`...) and are read with
 * «slide» for «question»; the two rules that are the slide's own are that an explanation draws nothing to find, and
 * that the drawing never goes in the slide's text.
 */
export function slideFigureBlockAr(kinds: readonly PromptedSlideKind[], source: SlideFigureSource): string {
  if (kinds.length === 0) return "";
  const where = source === "lesson-teaching"
    ? 'يجوز أن يحمل "concept" أو "workedExample" الحقل "visual" واحدًا من هذه الرسوم أيضًا (ضمن الحدّ الأقصى نفسه للرسوم في القسم كله)'
    : `يجوز أن تحمل الشريحة الواحدة الحقل "visual" واحدًا من هذه الرسوم (لا داخل نصها)، ولا يزيد عدد الشرائح ذات الرسم في العرض كله على ${MAX_SLIDE_FIGURES}، ولا يوضع على شريحة تحمل "layout" أو "mediaPrompt" أو رسمًا بيانيًّا`;
  const asks = source === "lesson-teaching" ? '"workedExample"' : 'شريحة السؤال أو التحدي';
  const teaches = source === "lesson-teaching" ? '"concept"' : 'أي شريحة غيرها';
  return [
    "",
    `رسوم مدمجة لصفوف الرياضيات الأولى. ${where}. الرسم هو الكائن نفسه كما يصفه كل بند أدناه، واقرأ كلمة «سؤال» فيه بمعنى «شريحة».`,
    `${asks} تحمل الرسم كما وُصف، أمّا ${teaches} فتشرح، فلا تحمل إلا رسمًا كاملًا ليس فيه شيء يُطلب إيجاده: لا نقطة "unknown" على خط الأعداد، ولا خانة في "hidden" على لوحة الأعداد، ولا مثلث حقائق (فله دائمًا زاوية فارغة). والرسم الذي يخالف ذلك يُحذف وتبقى الشريحة بنصها. والرسم يوضّح ولا يحمل المعلومة وحده: اكتب في نص الشريحة كل ما يلزم لفهمها.`,
    clausesByKindAr(kinds, undefined).replace(/^\n/, ""),
  ].join("\n");
}

export function slideFigureBlockEn(kinds: readonly PromptedSlideKind[], source: SlideFigureSource): string {
  if (kinds.length === 0) return "";
  const where = source === "lesson-teaching"
    ? 'A "concept" or the "workedExample" may also carry one of these as its "visual" (within the same limit on drawings for the whole section)'
    : `A slide may carry one of these as its "visual" (never inside its text); at most ${MAX_SLIDE_FIGURES} slides in the whole deck carry one, and never a slide that has a "layout", a "mediaPrompt" or a chart`;
  const asks = source === "lesson-teaching" ? 'the "workedExample"' : "a question or challenge slide";
  const teaches = source === "lesson-teaching" ? 'a "concept"' : "any other slide";
  return [
    "",
    `Built-in drawings for early maths grades. ${where}. The drawing is the object each item below describes; read «question» in them as «slide».`,
    `${asks[0]!.toUpperCase()}${asks.slice(1)} carries the drawing as described. ${teaches[0]!.toUpperCase()}${teaches.slice(1)} explains, so it carries only a complete drawing with nothing left to find: no "unknown" point on a number line, no cell in "hidden" on a hundred chart, and never a fact triangle (it always has an empty corner). A drawing that breaks this is dropped and the slide keeps its words. The drawing illustrates and never carries the information alone: write everything the slide needs in its text.`,
    clausesByKindEn(kinds, undefined).replace(/^\n/, ""),
  ].join("\n");
}

export const ANGLES_EXAMPLES = [
  '{"kind":"angles","vertex":"O","rays":[{"deg":0,"label":"A"},{"deg":50,"label":"B"},{"deg":180,"label":"C"}],"arcs":[{"from":0,"to":1,"given":50},{"from":1,"to":2,"unknown":"x"}]}',
  '{"kind":"angles","vertex":"O","rays":[{"deg":20,"label":"A"},{"deg":130,"label":"B"},{"deg":200,"label":"C"},{"deg":310,"label":"D"}],"arcs":[{"from":0,"to":1,"given":110},{"from":1,"to":2,"unknown":"x"}]}',
  '{"kind":"angles","vertex":"O","rays":[{"deg":0,"label":"A"},{"deg":50,"label":"B"},{"deg":180,"label":"C"}],"arcs":[{"from":0,"to":1,"expr":"3x+5"},{"from":1,"to":2,"expr":"x+115"}]}',
];

export function anglesFormatEn(): string {
  return [
    'A question about angles at one point may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"angles","vertex":"O" (optional label),"rays":[{"deg","label"}] (${L.minRays} to ${L.maxRays} rays from the vertex; deg is a whole number 0-359, counter-clockwise from the right; two rays 180 apart make a straight line; any two rays at least ${L.minRaySep} apart),"arcs":[{"from","to", ONE mark}] (1 to ${L.maxArcs} arcs; from and to are ray indices; the arc runs counter-clockwise from the first ray to the second, spans ${L.minRaySep} to 180 and has no other ray inside it — except a right-angle mark)}.`,
    'The ONE mark of an arc is exactly one of: "given": the measure in whole degrees (it MUST equal the drawn angle: the drawing is to scale), "expr": a linear expression in x such as "3x+5" or "x-10" (coefficient 1 to ' + L.maxCoefficient + ', constant at most ' + L.maxConstant + '; every expression must solve to the same whole x), "unknown": a letter or "?" the student solves for, or "right": true (a 90 degree arc).',
    'An unknown has no value: never put a number, a measure or an expression in "unknown", and never give the unknown arc "given" or "expr". The drawing is shown to the student and must not give the answer away; the number you want them to find is the arc you mark "unknown" (or the x of the expressions), and your answer key must be that number.',
    'A label is 1 to 3 letters, optionally followed by one digit or a prime (A, B, O, C1). Never reuse a label.',
    'Examples:',
    ...ANGLES_EXAMPLES,
  ].join('\n');
}

export function anglesFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن زوايا عند نقطة واحدة رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"angles","vertex":"O" (وسم اختياري),"rays":[{"deg","label"}] (من ${L.minRays} إلى ${L.maxRays} أشعة من الرأس؛ deg عدد صحيح من 0 إلى 359 عكس اتجاه عقارب الساعة ابتداءً من اليمين؛ شعاعان بينهما 180 يكوّنان مستقيمًا؛ وبين كل شعاعين ${L.minRaySep} على الأقل),"arcs":[{"from","to", علامة واحدة}] (من 1 إلى ${L.maxArcs} أقواس؛ from و to رقما شعاعين؛ يمتد القوس عكس عقارب الساعة من الشعاع الأول إلى الثاني ومقداره من ${L.minRaySep} إلى 180 ولا يقع بينهما شعاع آخر، إلا علامة الزاوية القائمة)}.`,
    `علامة القوس الواحدة هي واحدة بالضبط من: "given" قياس الزاوية بدرجات صحيحة (ويجب أن يساوي الزاوية المرسومة لأن الرسم بمقياس)، أو "expr" مقدار خطي بدلالة x مثل "3x+5" أو "x-10" (المعامل من 1 إلى ${L.maxCoefficient} والثابت ${L.maxConstant} على الأكثر؛ ويجب أن تعطي كل المقادير قيمة x صحيحة واحدة)، أو "unknown" حرف أو "?" يطلب السؤال إيجاده، أو "right": true (قوس قياسه 90).`,
    'لا قيمة للمجهول: لا تكتب في "unknown" رقمًا أو قياسًا أو مقدارًا، ولا تعطِ القوس المجهول "given" أو "expr". الرسم يُعرض على الطالب ويجب ألّا يكشف الإجابة؛ والعدد المطلوب هو قياس القوس المعلَّم "unknown" (أو قيمة x في المقادير)، ويجب أن يكون مفتاح الإجابة هذا العدد نفسه.',
    'الوسم من 1 إلى 3 أحرف ويجوز أن يليها رقم واحد أو شرطة عليا (A، B، O، C1)، ولا يُستعمل وسم مرتين.',
    'أمثلة:',
    ...ANGLES_EXAMPLES,
  ].join('\n');
}

export const SHAPE_EXAMPLES = [
  '{"kind":"shape","shape":"rectangle","unit":"cm","w":{"value":8,"show":"given"},"h":{"value":5,"show":"given"},"vertices":["A","B","C","D"]}',
  '{"kind":"shape","shape":"triangle","unit":"cm","base":{"value":10,"show":"given"},"height":{"value":6,"show":"given"},"foot":40}',
  '{"kind":"shape","shape":"right-triangle","unit":"cm","a":{"value":6,"show":"given"},"b":{"value":8,"show":"given"},"c":{"value":10,"show":"unknown","letter":"x"}}',
  '{"kind":"shape","shape":"circle","unit":"m","measure":"radius","len":{"value":7,"show":"given"},"center":"O"}',
];

const UNITS = L.shapeUnits.map(u => `"${u}"`).join(" | ");

export function shapeFormatEn(): string {
  return [
    'A question about a rectangle, a triangle, a right triangle (Pythagoras) or a circle may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"shape","shape": "rectangle" | "triangle" | "right-triangle" | "circle","unit": ${UNITS}, ...}. Every length is {"value","show", optional "letter"}: "value" is a whole number 1 to ${L.maxShapeLen} and sizes the drawing, which is to scale; "show" is "given" (the drawing prints the value), "unknown" (it prints only the letter, never the value; "letter" is then required and is one Latin letter or "?") or "none" (nothing is printed). Only an "unknown" has a "letter". At most one length is "unknown" and at least one is "given".`,
    `- "rectangle": "w" (along the bottom) and "h" (up the side); the longer is at most ${L.maxShapeRatio} times the shorter; optional "vertices": 4 distinct labels, counter-clockwise from the bottom left.`,
    `- "triangle": "base" and "height" (the height is dashed from the apex with a right-angle mark); the longer is at most ${L.maxShapeRatio} times the shorter; optional "foot": a whole number 0 to ${L.maxFoot}, the percentage along the base where the height lands (default 50); optional "vertices": 3 distinct labels (bottom left, bottom right, apex).`,
    `- "right-triangle": legs "a" (horizontal) and "b" (vertical) with the right angle at the bottom left, and the hypotenuse "c"; a*a + b*b must equal c*c exactly (a Pythagorean triple such as 3-4-5, 6-8-10, 5-12-13) and the longer leg is at most ${L.maxShapeRatio} times the shorter; optional "vertices": 3 distinct labels (right angle, bottom right, top).`,
    `- "circle": "measure" is "radius" or "diameter", "len" is that length (always "given"); optional "center": a label.`,
    'A label is 1 to 3 letters, optionally followed by a prime (A, B, O, B\'); never a digit, and never reused, and never the letter of the unknown.',
    'The drawing is shown to the student and must not give the answer away. The number you want them to find is either the length you mark "unknown" or something computed from the given lengths (an area, a perimeter, a circumference); never put the unknown\'s value in the question stem or in any label. Your answer key must be that number: the unknown\'s own value when there is an unknown, and otherwise a computed number that is not one of the printed lengths. The stem must still say everything the question needs, so the drawing only illustrates.',
    'Examples:',
    ...SHAPE_EXAMPLES,
  ].join('\n');
}

export function shapeFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن مستطيل أو مثلث أو مثلث قائم الزاوية (فيثاغورس) أو دائرة رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"shape","shape": "rectangle" | "triangle" | "right-triangle" | "circle","unit": ${UNITS}, ...}. كل طول هو {"value","show", و"letter" اختياري}: "value" عدد صحيح من 1 إلى ${L.maxShapeLen} ويحدد حجم الرسم لأنه بمقياس؛ و"show" إما "given" (يكتب الرسم القيمة) أو "unknown" (يكتب الحرف فقط ولا يكتب القيمة أبدًا؛ ويلزم عندئذ "letter" وهو حرف لاتيني واحد أو "?") أو "none" (لا يكتب شيئًا). الطول "unknown" وحده له "letter". طول واحد على الأكثر "unknown" وطول واحد على الأقل "given".`,
    `- "rectangle": "w" (على القاعدة) و"h" (الضلع الرأسي)؛ وأكبرهما لا يزيد على ${L.maxShapeRatio} أمثال أصغرهما؛ و"vertices" اختياري: 4 أوسمة مختلفة عكس عقارب الساعة ابتداءً من أسفل اليسار.`,
    `- "triangle": "base" و"height" (يُرسم الارتفاع متقطعًا من الرأس بعلامة زاوية قائمة)؛ وأكبرهما لا يزيد على ${L.maxShapeRatio} أمثال أصغرهما؛ و"foot" اختياري: عدد صحيح من 0 إلى ${L.maxFoot} هو النسبة المئوية على القاعدة التي يقع عندها الارتفاع (الافتراضي 50)؛ و"vertices" اختياري: 3 أوسمة مختلفة (أسفل اليسار، أسفل اليمين، الرأس).`,
    `- "right-triangle": الضلعان القائمان "a" (أفقي) و"b" (رأسي) والزاوية القائمة أسفل اليسار، والوتر "c"؛ ويجب أن يكون a*a + b*b = c*c تمامًا (ثلاثية فيثاغورسية مثل 3-4-5 و6-8-10 و5-12-13) وأكبر الضلعين القائمين لا يزيد على ${L.maxShapeRatio} أمثال أصغرهما؛ و"vertices" اختياري: 3 أوسمة مختلفة (الزاوية القائمة، أسفل اليمين، الأعلى).`,
    '- "circle": "measure" هو "radius" أو "diameter"، و"len" ذلك الطول (دائمًا "given")؛ و"center" اختياري: وسم.',
    'الوسم من 1 إلى 3 أحرف ويجوز أن تليها شرطة عليا (A، B، O، B\')؛ ولا يحتوي رقمًا، ولا يُستعمل وسم مرتين، ولا يكون حرف المجهول.',
    'الرسم يُعرض على الطالب ويجب ألّا يكشف الإجابة. والعدد المطلوب هو إما الطول الذي تعلّمه "unknown" أو ناتج يُحسب من الأطوال المعطاة (مساحة أو محيط)؛ فلا تكتب قيمة المجهول في نص السؤال ولا في أي وسم. ويجب أن يكون مفتاح الإجابة هذا العدد: قيمة المجهول نفسها إن وُجد مجهول، وإلا فعددًا محسوبًا ليس أحد الأطوال المكتوبة على الرسم. ويجب أن يذكر نص السؤال كل ما يلزم لحله فيكون الرسم للتوضيح فقط. واكتب في الحقل "letter" الحرف x ويُرسم x؛ وفي نص السؤال اكتب x أيضًا.',
    'أمثلة:',
    ...SHAPE_EXAMPLES,
  ].join('\n');
}

// Congruence, isosceles and angle-sum questions. Each example is one that the gate returns unchanged (trianglesFigurePrompt.test.ts).
export const TRIANGLES_EXAMPLES = [
  '{"kind":"triangles","triangles":[{"vertices":["M","L","O"],"angles":{"a":{"unknown":"y"},"b":{"given":63},"c":{"right":true}}}]}',
  '{"kind":"triangles","triangles":[{"vertices":["A","B","C"],"sides":{"ab":{"ticks":1},"ca":{"ticks":1}},"angles":{"a":{"unknown":"x"},"b":{"given":65},"c":{"arcs":1}}}]}',
  '{"kind":"triangles","unit":"cm","triangles":[{"vertices":["A","B","C"],"sides":{"ab":{"ticks":1,"given":5},"bc":{"ticks":2},"ca":{"ticks":3,"given":4}}},{"vertices":["D","E","F"],"sides":{"ab":{"ticks":1,"given":5},"bc":{"ticks":2},"ca":{"ticks":3}}}]}',
];

/** A system of two lines (the intersection is the answer, so it is never marked) and one line with a given point. */
export const GRAPH_EXAMPLES = [
  '{"kind":"function-graph","functions":[{"expr":"x - 1","label":"f"},{"expr":"-2*x + 5","label":"g"}],"x":[-2,6]}',
  '{"kind":"function-graph","functions":[{"expr":"0.5*x + 2","label":"f"}],"x":[-4,4],"y":[-3,6],"points":[{"at":0,"label":"A","on":0}]}',
];

// The "function-graph" bullet is the one the exam prompt already states (second line of `figureFormatEn/Ar`), so the two cannot drift.
export function graphFormatEn(): string {
  return [
    'A question about lines on the coordinate plane (graphing a line, a slope, the equation of a line, parallel or perpendicular lines, solving a system of two linear equations by graphing) may carry ONE drawing of its lines, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    figureFormatEn().split("\n")[1]!,
    'Write each equation in the question itself, in Latin x and y (y = 2x + 1), because the student works from the equation and the drawing only shows it. "expr" is that same line solved for y, written with * for multiplication ("-2*x + 5"). A vertical line (x = 3) cannot be drawn, so do not draw one. Choose "x" (and "y") so every line, and for a system the point where the lines meet, falls inside the window.',
    'The drawing is shown to the student and must not give the answer away: never mark the point where the lines meet, an intercept or any value the question asks for. "points" may carry only a point the question gives. Your answer key must agree with the drawing.',
    "Examples:",
    ...GRAPH_EXAMPLES,
  ].join("\n");
}

export function graphFormatAr(): string {
  return [
    'يجوز أن يحمل السؤال عن المستقيمات في المستوى الإحداثي (تمثيل مستقيم، الميل، معادلة المستقيم، المستقيمان المتوازيان أو المتعامدان، حلّ نظام من معادلتين خطيتين بيانيًّا) رسمًا واحدًا لمستقيماته في الحقل "visual" على ذلك السؤال (لا داخل نصه، ولا يسمّي شكلًا من الكتاب). الرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    figureFormatAr().split("\n")[1]!,
    'اكتب كل معادلة في نص السؤال نفسه بالحرفين اللاتينيين x و y (y = 2x + 1)، فالطالب يعمل من المعادلة ولا يفعل الرسم سوى أن يُريه إياها. و"expr" هو المستقيم نفسه محلولًا بدلالة y ومكتوبًا بالرمز * للضرب ("-2*x + 5"). المستقيم الرأسي (x = 3) لا يُرسم فلا ترسمه. اختر "x" (و"y") بحيث يقع كل مستقيم داخل النافذة، وفي النظام تقع فيها نقطة تقاطع المستقيمين.',
    'يُعرض الرسم على الطالب ويجب ألّا يكشف الإجابة: لا تعلّم نقطة التقاطع ولا مقطعًا ولا أي قيمة يطلبها السؤال، و"points" لا تحمل إلا نقطة يعطيها السؤال. ويجب أن يتفق مفتاح الإجابة مع الرسم.',
    "أمثلة:",
    ...GRAPH_EXAMPLES,
  ].join("\n");
}

export function trianglesFormatEn(): string {
  return [
    'A question about triangles (congruence, isosceles or equilateral, the angle sum, a right triangle) may carry ONE drawing of one or two labelled triangles, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"triangles","unit": ${UNITS} (only when a side prints a length),"triangles":[{"vertices":[a,b,c],"sides":{...},"angles":{...}}]}: 1 to ${L.maxTriangles} triangles. "vertices" are 3 labels; side "ab" joins the first two, "bc" the last two, "ca" the third and the first; corner "a" is the first vertex, opposite "bc".`,
    `- "sides": a key "ab", "bc" or "ca" with {"ticks": 1 to ${L.maxMarkCount} (sides with the same number of ticks are equal), "given": a whole length 1 to ${L.maxShapeLen}}; at least one of the two.`,
    `- "angles": a key "a", "b" or "c" with {"arcs": 1 to ${L.maxMarkCount} (corners with the same number of arcs are equal)} and at most ONE of "right": true (a right angle: use it, never "given": 90), "given": a whole measure 1 to ${L.maxTriangleAngle}, "unknown": one letter or "?".`,
    'Each triangle is drawn to scale from its marks, so the marks must agree: three angles sum to 180, equal sides (same ticks) have equal opposite angles, equal printed lengths take the same ticks. Contradicting marks drop the drawing. At most one corner in the whole drawing is "unknown", and the marks must decide it (the other two angles known, or fixed by equal arcs or ticks), so the answer is the measure the angle sum gives.',
    'Name the vertices with Latin capitals, as the textbook does (M, N, O; A, B, C); a label has no digit, is never reused across the two triangles and is never the unknown\'s letter. The drawing is shown to the student and must not give the answer away: never write the unknown\'s value in the stem or a label. Your answer key must be that measure when there is an unknown. State in the question text every given the drawing shows, so the drawing only illustrates.',
    'Examples:',
    ...TRIANGLES_EXAMPLES,
  ].join('\n');
}

export function trianglesFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن المثلثات (تطابق، متطابق الضلعين أو الأضلاع، مجموع الزوايا، مثلث قائم) رسمًا واحدًا لمثلث أو مثلثين موسومين في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"triangles","unit": ${UNITS} (فقط إذا كتب ضلع طوله),"triangles":[{"vertices":[a,b,c],"sides":{...},"angles":{...}}]}: من 1 إلى ${L.maxTriangles} مثلثات. "vertices" ثلاثة أوسمة؛ الضلع "ab" يصل الأول بالثاني، و"bc" الثاني بالثالث، و"ca" الثالث بالأول؛ والزاوية "a" عند الرأس الأول وتقابل الضلع "bc".`,
    `- "sides": المفتاح "ab" أو "bc" أو "ca" مع {"ticks": من 1 إلى ${L.maxMarkCount} (الأضلاع التي لها العدد نفسه من العلامات متساوية), "given": طول صحيح من 1 إلى ${L.maxShapeLen}}؛ وواحد منهما على الأقل.`,
    `- "angles": المفتاح "a" أو "b" أو "c" مع {"arcs": من 1 إلى ${L.maxMarkCount} (الزوايا التي لها العدد نفسه من الأقواس متساوية)} وواحد على الأكثر من: "right": true (زاوية قائمة: استعمله ولا تكتب "given": 90)، أو "given": قياس صحيح من 1 إلى ${L.maxTriangleAngle}، أو "unknown": حرف واحد أو "?".`,
    'يُرسم كل مثلث بمقياس رسم من علاماته، فيجب أن تتفق العلامات: مجموع الزوايا الثلاث 180، والأضلاع المتساوية (العدد نفسه من العلامات) تقابلها زوايا متساوية، والأطوال المكتوبة المتساوية تأخذ العدد نفسه من العلامات. والعلامات المتناقضة يُحذف بها الرسم. زاوية واحدة على الأكثر في الرسم كله "unknown"، ويجب أن تحدّدها العلامات (الزاويتان الأخريان معلومتان أو مثبتتان بأقواس أو علامات متساوية)، فيكون الجواب القياس الذي يعطيه مجموع الزوايا.',
    'سمِّ الرؤوس بحروف لاتينية كبيرة كما في الكتاب المدرسي (M, N, O؛ A, B, C)؛ والوسم بلا رقم ولا يتكرر بين المثلثين ولا يكون حرف المجهول. والرسم يُعرض على الطالب ويجب ألّا يكشف الإجابة: فلا تكتب قيمة المجهول في نص السؤال ولا في أي وسم، ويكون مفتاح الإجابة ذلك القياس إن وُجد مجهول. واذكر في نص السؤال كل معطى يظهر في الرسم فيكون الرسم للتوضيح فقط.',
    'أمثلة:',
    ...TRIANGLES_EXAMPLES,
  ].join('\n');
}

// Grades 1-2. Each example is one that the gate returns unchanged (earlyFigurePrompt.test.ts).
export const LINE_EXAMPLES = [
  '{"kind":"number-line","from":0,"to":20,"step":1,"labels":"ends","points":[{"at":6,"show":"given"},{"at":11,"show":"unknown","letter":"?"}],"jumps":[{"from":6,"to":7},{"from":7,"to":8},{"from":8,"to":9},{"from":9,"to":10},{"from":10,"to":11}]}',
  '{"kind":"number-line","from":200,"to":300,"step":10,"labels":"ends","points":[{"at":240,"show":"unknown","letter":"?"}]}',
  '{"kind":"number-line","from":0,"to":20,"step":1,"labels":"ends","points":[{"at":4,"show":"given"},{"at":9,"show":"given"}],"jumps":[{"from":4,"to":5},{"from":5,"to":6},{"from":6,"to":7},{"from":7,"to":8},{"from":8,"to":9}]}',
];

// Read at call time, like every other limit the clauses print: a constant computed at import would go stale.
const lineSteps = () => L.lineSteps.join(", ");
const lineLabels = () => L.lineLabels.map(l => `"${l}"`).join(" | ");

export function lineFormatEn(): string {
  return [
    'A question about adding, subtracting, skip counting or placing a number on a number line may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"number-line","from","to","step","labels", optional "points", optional "jumps"}. "from" and "to" are whole numbers with 0 <= from < to <= ${L.maxLineValue}; "step" is the gap between ticks and is one of ${lineSteps()}; to - from is a multiple of step and the line has at most ${L.maxLineIntervals} intervals; "labels" is ${lineLabels()}: which ticks print their number ("ends": only the first and the last; "every": all of them; "none": no tick).`,
    `- "points": 1 to ${L.maxLinePoints} marked points, each {"at","show"} with "at" a tick (from + a whole number of steps) and no two at the same tick. "show":"given" prints the point's value under it. "show":"unknown" prints only a question mark above the dot, never its value: it needs "letter":"?" (the question mark only, never a letter), at most one point is "unknown", it is never on an end tick (the first or the last), and a line whose "labels" is "every" has no unknown point. A "given" point has no "letter".`,
    `- "jumps": 1 to ${L.maxLineJumps} arcs {"from","to"} above the line, each end on a tick, "from" different from "to"; they are chained (each starts where the one before ended) and all go in one direction (all right to add, all left to subtract).`,
    'Omit "points" or "jumps" when you have none: an empty array is refused, and a line with neither is refused.',
    'The drawing is shown to the student and must not give the answer away. The number you want them to find is the unknown point (its value), or how many jumps there are, or how long one jump is, or the total length of the chain; never write that number in the question stem and never put it in a "given" point or an end label. Your answer key must be a number the drawing itself produces: the unknown point\'s value, a marked point\'s value, where the chain of jumps starts or ends, the number of jumps, the length of a jump or of the whole chain, or the number of intervals of the line; any other number disagrees with the drawing and the drawing is dropped. A key equal to a number the drawing prints that nothing in the working produces gives the answer away and the drawing is dropped too: the two ends of the line count as printed even when "labels" is "none". The stem must still say everything the question needs, so the drawing only illustrates; write the unknown in the stem as a question mark (?).',
    'Examples:',
    ...LINE_EXAMPLES,
  ].join('\n');
}

export function lineFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن الجمع أو الطرح أو العد القفزي أو تمثيل عدد على خط الأعداد رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"number-line","from","to","step","labels", و"points" اختياري، و"jumps" اختياري}. "from" و "to" عددان صحيحان حيث 0 <= from < to <= ${L.maxLineValue}؛ و"step" المسافة بين العلامتين وهي واحدة من ${lineSteps()}؛ ويكون to - from من مضاعفات step وعدد الفترات على الخط ${L.maxLineIntervals} على الأكثر؛ و"labels" هي ${lineLabels()}: أي العلامات تكتب عددها ("ends" الأولى والأخيرة فقط، "every" كلها، "none" لا شيء).`,
    `- "points": من 1 إلى ${L.maxLinePoints} نقاط معلَّمة، كل منها {"at","show"} وتقع "at" على علامة (from مضافًا إليه عدد صحيح من الخطوات) ولا تشترك نقطتان في علامة. "show":"given" يكتب قيمة النقطة تحتها. و"show":"unknown" لا يكتب إلا «؟» فوق النقطة ولا يكتب قيمتها أبدًا؛ ويلزمه "letter":"?" (علامة الاستفهام وحدها، لا حرف)، ونقطة واحدة على الأكثر "unknown"، ولا تقع على علامة طرفية (الأولى أو الأخيرة)، وإذا كانت "labels" هي "every" فلا نقطة مجهولة. والنقطة "given" ليس لها "letter".`,
    `- "jumps": من 1 إلى ${L.maxLineJumps} أقواس {"from","to"} فوق الخط، كل طرف منها على علامة و"from" يخالف "to"؛ وهي متتابعة (يبدأ كل قوس حيث انتهى الذي قبله) وكلها في اتجاه واحد (كلها إلى اليمين للجمع، أو إلى اليسار للطرح).`,
    'احذف "points" أو "jumps" إن لم يكن عندك منهما شيء: المصفوفة الفارغة تُرفض، والخط الذي لا يحمل أيًّا منهما يُرفض.',
    'الرسم يُعرض على الطالب ويجب ألّا يكشف الإجابة. والعدد المطلوب هو قيمة النقطة المجهولة، أو عدد القفزات، أو طول قفزة، أو طول السلسلة كلها؛ فلا تكتب هذا العدد في نص السؤال ولا في نقطة "given" ولا في عدد طرفي الخط. ويجب أن يكون مفتاح الإجابة عددًا يُنتجه الرسم نفسه: قيمة النقطة المجهولة، أو قيمة نقطة معلَّمة، أو بداية سلسلة القفزات أو نهايتها، أو عدد القفزات، أو طول قفزة أو طول السلسلة كلها، أو عدد فترات الخط؛ وأي عدد آخر لا يوافق الرسم ويُحذف الرسم. وإذا ساوى المفتاح عددًا يكتبه الرسم ولا يُنتجه الحل فقد كشف الإجابة ويُحذف الرسم أيضًا، وطرفا الخط مكتوبان دائمًا حتى لو كانت "labels" هي "none". ويجب أن يذكر نص السؤال كل ما يلزم لحله فيكون الرسم للتوضيح فقط؛ واكتب المجهول في نص السؤال «؟».',
    'أمثلة:',
    ...LINE_EXAMPLES,
  ].join('\n');
}

export const COUNTERS_EXAMPLES = [
  '{"kind":"counters","mode":"base-ten","tens":3,"ones":4}',
  '{"kind":"counters","mode":"ten-frame","filled":6}',
  '{"kind":"counters","mode":"groups","shape":"circle","groups":[{"n":15,"crossed":6}]}',
];

const counterShapes = () => L.counterShapes.map(s => `"${s}"`).join(" | ");

export function countersFormatEn(): string {
  return [
    'A question about place value (tens and ones), making ten, or adding and taking away small numbers may carry ONE drawing of objects to count, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"counters","mode":"base-ten","tens","ones"}: tens rods and ones cubes; "tens" and "ones" are whole numbers 0 to ${L.maxCounterDigit}, at least one object in all.`,
    `- {"kind":"counters","mode":"ten-frame","filled", optional "frames"}: "frames" is ${L.counterFrames.join(" or ")} (default 1) frames of ${L.frameCells} cells each; "filled" is a whole number from 0 to ${L.frameCells} times "frames".`,
    `- {"kind":"counters","mode":"groups","shape": ${counterShapes()},"groups":[{"n", optional "crossed"}]}: 1 to ${L.maxGroups} groups of objects, "n" a whole number 1 to ${L.maxGroupN} (at most ${L.maxGroupTotal} objects in all), and "crossed" (0 to n) how many of that group are crossed out, for taking away.`,
    'The drawing prints no number and no text at all, and it never states how many: the student counts. So the question stem must never state the number of objects to count or read (not the tens, the ones, the filled cells, a group\'s size, the total, or how many are crossed out); it asks for it, and says everything else the question needs. A student who cannot see the drawing needs the question read aloud.',
    'Your answer key must be a number the drawing determines: for "base-ten" the whole number (10 * tens + ones), the tens or the ones; for "ten-frame" the filled cells or the empty ones; for "groups" a group\'s size, how many are crossed out, how many are left, or the totals of these over all the groups. A key that is any other number drops the drawing and keeps the question.',
    'Examples:',
    ...COUNTERS_EXAMPLES,
  ].join('\n');
}

export function countersFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن القيمة المنزلية (العشرات والآحاد) أو تكوين العدد عشرة أو جمع الأعداد الصغيرة وطرحها رسمًا واحدًا لأشياء تُعدّ في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"counters","mode":"base-ten","tens","ones"}: أعمدة عشرات ومكعبات آحاد؛ و"tens" و"ones" عددان صحيحان من 0 إلى ${L.maxCounterDigit}، وشيء واحد على الأقل في المجموع.`,
    `- {"kind":"counters","mode":"ten-frame","filled", و"frames" اختياري}: "frames" هي ${L.counterFrames.join(" أو ")} (الافتراضي 1) من الإطارات في كل إطار ${L.frameCells} خانات؛ و"filled" عدد صحيح من 0 إلى ${L.frameCells} في "frames".`,
    `- {"kind":"counters","mode":"groups","shape": ${counterShapes()},"groups":[{"n", و"crossed" اختياري}]}: من 1 إلى ${L.maxGroups} مجموعات من الأشياء، و"n" عدد صحيح من 1 إلى ${L.maxGroupN} (وبحدٍّ أقصى ${L.maxGroupTotal} شيئًا في المجموع)، و"crossed" (من 0 إلى n) عدد المشطوب منها للطرح.`,
    'الرسم لا يكتب أي عدد ولا أي نص، ولا يذكر كم شيئًا فيه: الطالب هو الذي يعدّ. لذلك يجب ألّا يذكر نص السؤال عدد الأشياء المطلوب عدّها أو قراءتها (لا العشرات ولا الآحاد ولا الخانات الممتلئة ولا حجم مجموعة ولا المجموع ولا عدد المشطوب)؛ بل يطلبه، ويذكر كل ما سواه مما يلزم السؤال. والطالب الذي لا يرى الرسم يحتاج أن يُقرأ له السؤال.',
    'ويجب أن يكون مفتاح الإجابة عددًا يحدده الرسم: في "base-ten" العدد كله (10 * tens + ones) أو العشرات أو الآحاد؛ وفي "ten-frame" الخانات الممتلئة أو الفارغة؛ وفي "groups" حجم مجموعة أو عدد المشطوب أو عدد الباقي أو مجاميعها على المجموعات كلها. وأي عدد آخر يُحذف به الرسم ويبقى السؤال.',
    'أمثلة:',
    ...COUNTERS_EXAMPLES,
  ].join('\n');
}

// Grade 1 «لوحة الأعداد». Each example is one that the gate returns unchanged (hundredFigurePrompt.test.ts).
export const HUNDRED_EXAMPLES = [
  '{"kind":"hundred-chart","startRow":4,"rows":2,"hidden":[46],"shaded":[]}',
  '{"kind":"hundred-chart","startRow":0,"rows":3,"hidden":[25],"shaded":[5,10,15,20]}',
  '{"kind":"hundred-chart","startRow":3,"rows":2,"hidden":[44],"shaded":[34]}',
];

export function hundredFormatEn(): string {
  return [
    'A question about the 1-100 number chart (which number is missing, which number continues a coloured pattern, which number is one or ten more or less than a coloured one) may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"hundred-chart","startRow","rows","hidden","shaded"}: the chart has rows of ten, row 0 holds 1 to 10, row 1 holds 11 to 20, and so on. "startRow" is the first row shown (a whole number 0 to ${L.hundredRows - 1}) and "rows" how many rows are shown (1 to ${L.hundredRows}, startRow + rows at most ${L.hundredRows}); show the rows around the numbers the question is about, not always the whole chart. "hidden": 0 to ${L.hundredMaxHidden} numbers drawn as EMPTY cells; "shaded": 0 to ${L.hundredMaxShaded} numbers drawn highlighted, and still printed. Every number is a whole number inside the rows shown, none repeats, none is in both lists, and at least one cell is hidden or shaded. Write both keys every time; any other key refuses the drawing. Grade 1 never goes above 99, so show at most the first nine rows (up to 90).`,
    'The drawing prints every number of the rows shown except the empty cells, and it is shown to the student: the number you want them to find is an empty cell, which is printed nowhere, so never write it in the question stem and never leave it out of "hidden". The stem must still say what to do (which number belongs in the empty cell, what completes the pattern, which number is one or ten more or less than the coloured one), so the drawing only illustrates.',
    'Your answer key must be a number the drawing determines: the number of an empty cell, or how many cells are empty or coloured; when nothing is empty (only coloured cells) it may also be a coloured number or one that is one or ten away from one. When something is empty, a key equal to any number the chart prints gives the answer away and the drawing is dropped.',
    'Examples:',
    ...HUNDRED_EXAMPLES,
  ].join('\n');
}

export function hundredFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن لوحة الأعداد من 1 إلى 100 (أي عدد ناقص، وأي عدد يكمل نمطًا ملوّنًا، وأي عدد يزيد أو يقل بواحد أو بعشرة عن عدد ملوّن) رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"hundred-chart","startRow","rows","hidden","shaded"}: في اللوحة صفوف من عشرة أعداد؛ الصف 0 فيه من 1 إلى 10، والصف 1 فيه من 11 إلى 20، وهكذا. "startRow" أول صف يظهر (عدد صحيح من 0 إلى ${L.hundredRows - 1}) و"rows" عدد الصفوف الظاهرة (من 1 إلى ${L.hundredRows}، ومجموع startRow و rows لا يزيد على ${L.hundredRows})؛ أظهر الصفوف المحيطة بالأعداد التي يدور عليها السؤال لا اللوحة كلها دائمًا. و"hidden": من 0 إلى ${L.hundredMaxHidden} أعداد تُرسم خانات فارغة؛ و"shaded": من 0 إلى ${L.hundredMaxShaded} عددًا تُرسم مظلّلة وتبقى مكتوبة. كل عدد صحيح يقع في الصفوف الظاهرة، ولا يتكرر، ولا يكون في القائمتين معًا، وتكون خانة واحدة على الأقل مخفية أو مظلّلة. اكتب المفتاحين دائمًا؛ وأي مفتاح آخر يُحذف به الرسم. وصف الأول لا يتجاوز العدد 99، فأظهر الصفوف التسعة الأولى على الأكثر (حتى 90).`,
    'الرسم يكتب كل أعداد الصفوف الظاهرة إلا الخانات الفارغة، ويُعرض على الطالب: فالعدد المطلوب هو خانة فارغة لا تُكتب في أي موضع، فلا تكتبه في نص السؤال ولا تتركه خارج "hidden". ويجب أن يقول نص السؤال ما المطلوب (أي عدد يوضع في الخانة الفارغة، أو ما يكمل النمط، أو أي عدد يزيد أو يقل بواحد أو بعشرة عن العدد الملوّن) فيكون الرسم للتوضيح فقط.',
    'ويجب أن يكون مفتاح الإجابة عددًا يحدده الرسم: عدد خانة فارغة، أو عدد الخانات الفارغة أو الملوّنة؛ وإذا لم يكن فيه خانة فارغة (ملوّنة فقط) جاز أن يكون عددًا ملوّنًا أو عددًا يبعد عنه بواحد أو بعشرة. وإذا كان في الرسم خانة فارغة فإن مفتاحًا يساوي أي عدد تكتبه اللوحة يكشف الإجابة ويُحذف الرسم.',
    'أمثلة:',
    ...HUNDRED_EXAMPLES,
  ].join('\n');
}

// The related-facts lesson. Each example is one that the gate returns unchanged (factTriangleFigurePrompt.test.ts).
export const TRIANGLE_EXAMPLES = [
  '{"kind":"fact-triangle","top":9,"left":4,"right":5,"op":"add","hidden":"top"}',
  '{"kind":"fact-triangle","top":13,"left":6,"right":7,"op":"add","hidden":"right"}',
  '{"kind":"fact-triangle","top":24,"left":4,"right":6,"op":"mul","hidden":"left"}',
  '{"kind":"fact-triangle","top":56,"left":7,"right":8,"op":"mul","hidden":"top"}',
];

export function triangleFormatEn(): string {
  return [
    'A question about related facts (the three numbers of an addition or a multiplication fact family) may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"fact-triangle","top","left","right","op","hidden"}: a triangle with a number in each corner (top, bottom-left, bottom-right). "op" is "add" (top = left + right) or "mul" (top = left × right). The three numbers are whole numbers 0 to ${L.triangleMax} and must obey the operation; in a "mul" triangle left and right are at least 1. "hidden" is "top", "left" or "right": the ONE corner drawn empty. Write all six keys every time; any other key refuses the drawing.`,
    'The drawing is shown to the student and prints every corner except the empty one, so the number in the empty corner is printed nowhere: it is the answer. Never write it in the question stem; leave all the numbers out of the stem (they are in the drawing) and say only what to do, such as which number goes in the empty corner. Your answer key must be exactly the number of the empty corner.',
    'Examples:',
    ...TRIANGLE_EXAMPLES,
  ].join('\n');
}

export function triangleFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ عن الحقائق المترابطة (الأعداد الثلاثة في عائلة حقائق للجمع أو للضرب) رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"fact-triangle","top","left","right","op","hidden"}: مثلث في كل زاوية منه عدد (العليا، والسفلية اليسرى، والسفلية اليمنى). و"op" إما "add" (top = left + right) أو "mul" (top = left × right). الأعداد الثلاثة صحيحة من 0 إلى ${L.triangleMax} وتخضع للعملية؛ وفي مثلث "mul" يكون left و right أكبر من أو يساويان 1. و"hidden" هي "top" أو "left" أو "right": الزاوية الوحيدة التي تُرسم فارغة. اكتب المفاتيح الستة كلها دائمًا؛ وأي مفتاح آخر يُحذف به الرسم.`,
    'الرسم يُعرض على الطالب ويكتب كل الزوايا إلا الفارغة، فالعدد في الزاوية الفارغة لا يُكتب في أي موضع: هو الإجابة. فلا تكتبه في نص السؤال؛ واترك الأعداد كلها خارج نص السؤال (هي في الرسم) وقل فقط ما المطلوب، كأي عدد يوضع في الزاوية الفارغة. ويجب أن يكون مفتاح الإجابة هو عدد الزاوية الفارغة تمامًا.',
    'أمثلة:',
    ...TRIANGLE_EXAMPLES,
  ].join('\n');
}

// Bar, picture graph, dot plot, stem-and-leaf plot: one worked example per mode, each one the gate returns unchanged
// (chartFigurePrompt.test.ts). The names are Arabic; a lesson in English may use Latin ones.
export const CHART_EXAMPLES = [
  '{"kind":"chart","mode":"bar","step":2,"items":[{"name":"تفاح","value":6},{"name":"موز","value":10},{"name":"برتقال","value":4},{"name":"عنب","value":6}]}',
  '{"kind":"chart","mode":"picto","symbol":"star","each":2,"items":[{"name":"قطط","n":4},{"name":"كلاب","n":3},{"name":"طيور","n":5}]}',
  '{"kind":"chart","mode":"dot","from":4,"to":10,"counts":[1,0,3,3,4,2,1]}',
  '{"kind":"chart","mode":"stem-leaf","rows":[{"stem":1,"leaves":[2,5,8]},{"stem":2,"leaves":[0,3,3,4,7]},{"stem":3,"leaves":[1,4]},{"stem":4,"leaves":[2,9]}]}',
];

// Read at call time, like every other limit the clauses print: a constant computed at import would go stale.
const chartSteps = () => L.chartSteps.join(", ");
const chartEach = () => L.chartEach.join(", ");
const chartSymbols = () => L.chartSymbols.map(s => `"${s}"`).join(" | ");

export function chartFormatEn(): string {
  return [
    'A question that reads a bar graph, a picture graph (pictograph), a dot plot or a stem-and-leaf plot may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:',
    `- {"kind":"chart","mode":"bar","step","items":[{"name","value"}]}: ${L.chartBarMin} to ${L.chartBarMax} columns; "step" (the gridline spacing) is one of ${chartSteps()}; every "value" is a whole number from 0 to ${L.chartValueMax} and a multiple of "step"; the tallest column is at most ${L.chartMaxIntervals - 1} steps high (the scale always has one gridline above it) and the columns are not all 0. The drawing prints the scale's numbers and no value on any column: the student reads the column against the scale.`,
    `- {"kind":"chart","mode":"picto","symbol","each","items":[{"name","n"}]}: "symbol" is ${chartSymbols()}; "each" is what one symbol stands for, one of ${chartEach()} (the drawing prints it in a key, such as one star = 2); ${L.chartPictoMin} to ${L.chartPictoMax} rows; "n" is the number of symbols in a row, a whole number from 0 to ${L.chartPictoN}; at least 1 and at most ${L.chartPictoTotal} symbols in all. The drawing prints the key and never a count.`,
    `- {"kind":"chart","mode":"dot","from","to","counts"}: "from" and "to" are whole numbers from 0 to ${L.chartDotAxisMax} with ${L.chartDotSpanMin} <= to - from <= ${L.chartDotSpanMax}; every whole number from "from" to "to" is labelled on the axis; "counts" has one whole number for each of them, in order (to - from + 1 numbers), each from 0 to ${L.chartDotCount}, with at least 1 and at most ${L.chartDotTotal} dots in all. Each dot is one item of data.`,
    `- {"kind":"chart","mode":"stem-leaf","rows":[{"stem","leaves"}]}: ${L.chartStemMin} to ${L.chartStemMax} rows; "stem" is a whole number from 0 to ${L.chartStemValueMax}, and the stems are consecutive and increasing (a stem with no leaf in the middle is written with "leaves":[], never skipped); "leaves" are digits from 0 to ${L.chartLeafMax} in order from smallest to largest (a digit may repeat), at most ${L.chartLeavesPerRow} in a row, and at least 1 and at most ${L.chartLeafTotal} in all. A datum is 10 * stem + leaf. The drawing prints the stems and the leaves under the heading Stem | Leaf (two words either side of the rule), with no bar character drawn, and has no key line, so the question text says what a stem and a leaf stand for (such as tens and ones) but never gives an example datum.`,
    `A category name (the "name" of a column or a row) is 1 to ${L.chartNameMax} letters, Arabic or Latin as the lesson is, with single spaces between words, and at most ${L.chartBarNameMax} characters in a bar graph; it has no digit, no operator, no punctuation, no vowel marks (harakat) and no standalone x, and the names of one drawing are all different. A name is never a number or a measure.`,
    'The drawing is shown to the student, who reads the answer from it. So the question text must never state the data or any number the student is meant to read off the drawing: ask "How many cats are there?", never "There are 4 cats, so how many ...". The text still says everything else the question needs (what is counted, which categories to compare). Never ask for the smallest value, the largest value or the range of a dot plot, nor for the number of stems of a stem-and-leaf plot: the drawing\'s text description already states the axis range and the number of stems. A student who cannot see the drawing needs the question read aloud.',
    'In an English paper the question text is English, while the names inside the drawing may be Arabic or Latin as the lesson is; when the answer is a name, say it is written as in the drawing.',
    'Your answer key must be a bare number the drawing determines (no unit, no words; a decimal written like "23.5"). A bar graph determines: the value of a column, the total, the tallest or the shortest value, their difference, the sum or difference of two columns, the mean when it is a whole number, the number of columns. A picture graph: the number of symbols in a row, the value of a row (its symbols * "each"), what one symbol stands for, the total of the rows in symbols or in what they stand for, the sum or difference of two rows, the number of rows. A dot plot: the number of dots above a value, a value that has dots, the total number of dots, the value with the most dots, the median (it may end in .5), the mean when it is exact to one decimal, the number of different values, the sum or difference of the dots on two values. A stem-and-leaf plot: the number of leaves in a row, the number of values, a value (10 * stem + leaf), the smallest, the largest, the range, the mode, the median (it may end in .5), the mean when it is exact to one decimal. Any other number drops the drawing and keeps the question; a key that is a word or a name (the category with the most) is not judged.',
    'Examples:',
    ...CHART_EXAMPLES,
  ].join('\n');
}

export function chartFormatAr(): string {
  return [
    'يجوز أن يحمل سؤالٌ يقرأ تمثيلًا بالأعمدة أو تمثيلًا بالصور أو تمثيلًا بالنقاط أو تمثيلًا بالساق والورقة رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:',
    `- {"kind":"chart","mode":"bar","step","items":[{"name","value"}]}: من ${L.chartBarMin} إلى ${L.chartBarMax} أعمدة؛ و"step" (المسافة بين خطوط الشبكة) واحدة من ${chartSteps()}؛ وكل "value" عدد صحيح من 0 إلى ${L.chartValueMax} ومن مضاعفات "step"؛ وأطول عمود ارتفاعه ${L.chartMaxIntervals - 1} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقه) ولا تكون الأعمدة كلها 0. يكتب الرسم أعداد التدريج ولا قيمة على أي عمود: الطالب يقرأ العمود على التدريج.`,
    `- {"kind":"chart","mode":"picto","symbol","each","items":[{"name","n"}]}: "symbol" هو ${chartSymbols()}؛ و"each" ما يمثله الرمز الواحد وهو واحدة من ${chartEach()} (يكتبه الرسم في مفتاح مثل: نجمة = 2)؛ من ${L.chartPictoMin} إلى ${L.chartPictoMax} صفوف؛ و"n" عدد الرموز في الصف وهو عدد صحيح من 0 إلى ${L.chartPictoN}؛ ورمز واحد على الأقل و${L.chartPictoTotal} رمزًا على الأكثر في المجموع. يكتب الرسم المفتاح ولا يكتب أي عدد.`,
    `- {"kind":"chart","mode":"dot","from","to","counts"}: "from" و"to" عددان صحيحان من 0 إلى ${L.chartDotAxisMax} حيث ${L.chartDotSpanMin} <= to - from <= ${L.chartDotSpanMax}؛ وكل عدد صحيح من "from" إلى "to" مكتوب على المحور؛ و"counts" فيها عدد صحيح لكل منها بالترتيب (to - from + 1 عددًا)، كل واحد من 0 إلى ${L.chartDotCount}، ونقطة واحدة على الأقل و${L.chartDotTotal} نقطة على الأكثر في المجموع. وكل نقطة تمثل قيمة واحدة من البيانات.`,
    `- {"kind":"chart","mode":"stem-leaf","rows":[{"stem","leaves"}]}: من ${L.chartStemMin} إلى ${L.chartStemMax} صفوف؛ و"stem" عدد صحيح من 0 إلى ${L.chartStemValueMax}، والسيقان متتالية ومتزايدة (الساق التي لا ورقة لها في الوسط تُكتب "leaves":[] ولا تُترك)؛ و"leaves" أرقام من 0 إلى ${L.chartLeafMax} مرتبة من الأصغر إلى الأكبر، ويجوز تكرار الرقم، و${L.chartLeavesPerRow} في الصف على الأكثر، وورقة واحدة على الأقل و${L.chartLeafTotal} في المجموع على الأكثر. والقيمة هي 10 * stem + leaf. يكتب الرسم السيقان والأوراق تحت عنوان فيه «الساق» و«الورقة» على جانبي الخط الفاصل وليس فيه سطر مفتاح، فيذكر نص السؤال ما تمثله الساق والورقة (كالعشرات والآحاد) ولا يعطي قيمة مثالًا.`,
    `اسم الفئة (الحقل "name" للعمود أو الصف) من 1 إلى ${L.chartNameMax} حرفًا، بأحرف عربية أو لاتينية بحسب الدرس تفصل بين كلماته مسافة واحدة، و${L.chartBarNameMax} أحرف على الأكثر في التمثيل بالأعمدة؛ ولا يحتوي رقمًا ولا رمز عملية ولا علامة ترقيم ولا الحرف x منفردًا، وهو بلا حركات (تشكيل)، ولا يتكرر اسم في الرسم الواحد. والاسم ليس عددًا ولا مقدارًا أبدًا.`,
    'الرسم يُعرض على الطالب وهو يقرأ الإجابة منه. لذلك يجب ألّا يذكر نص السؤال البيانات ولا أي عدد يُراد من الطالب أن يقرأه من الرسم: اسأل «كم عدد القطط؟» ولا تكتب «القطط ٤ فكم…». ويذكر النص كل ما سوى ذلك مما يلزم السؤال (ما الذي يُعدّ، وأي الفئات تُقارن). ولا تطلب أصغر قيمة أو أكبر قيمة أو مدى التمثيل بالنقاط، ولا عدد السيقان في التمثيل بالساق والورقة: فالوصف النصي للرسم يذكر مدى المحور وعدد السيقان. والطالب الذي لا يرى الرسم يحتاج أن يُقرأ له السؤال.',
    'في ورقة بالإنجليزية يكون نص السؤال بالإنجليزية، وتبقى الأسماء داخل الرسم عربية أو لاتينية بحسب الدرس؛ وإذا كانت الإجابة اسمًا فاذكر أنها تُكتب كما في الرسم.',
    'ويجب أن يكون مفتاح الإجابة عددًا مجردًا يحدده الرسم (بلا وحدة ولا كلمات، والكسر العشري يُكتب هكذا "23.5"). يحدد التمثيل بالأعمدة: قيمة عمود، والمجموع، وأطول قيمة أو أقصرها والفرق بينهما، ومجموع عمودين أو الفرق بينهما، والوسط الحسابي إذا كان عددًا صحيحًا، وعدد الأعمدة. ويحدد التمثيل بالصور: عدد الرموز في صف، وقيمة الصف (رموزه * "each")، وما يمثله الرمز الواحد، ومجموع الصفوف بالرموز أو بما تمثله، ومجموع صفين أو الفرق بينهما، وعدد الصفوف. ويحدد التمثيل بالنقاط: عدد النقاط فوق قيمة، وقيمة فوقها نقاط، وعدد النقاط كلها، والقيمة التي فوقها أكبر عدد من النقاط، والوسيط (وقد ينتهي بـ .5)، والوسط الحسابي إذا كان دقيقًا إلى منزلة عشرية واحدة، وعدد القيم المختلفة، ومجموع نقاط قيمتين أو الفرق بينهما. ويحدد التمثيل بالساق والورقة: عدد الأوراق في صف، وعدد القيم، وقيمة (10 * stem + leaf)، وأصغر قيمة وأكبرها والمدى والمنوال، والوسيط (وقد ينتهي بـ .5)، والوسط الحسابي إذا كان دقيقًا إلى منزلة عشرية واحدة. وأي عدد آخر يُحذف به الرسم ويبقى السؤال؛ والمفتاح الذي هو كلمة أو اسم (الفئة الأكثر) لا يُحكم عليه.',
    'أمثلة:',
    ...CHART_EXAMPLES,
  ].join('\n');
}
