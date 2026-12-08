/**
 * The drawing format, as the exam and lesson prompts describe it to the model.
 * Every number comes from `FIGURE_LIMITS`, so the prompt cannot drift from the
 * gate; the examples are tested against the gate.
 */
import { FIGURE_LIMITS as L } from "@workspace/figure";
import { isFirstGrade, isSecondGrade } from "./firstGrade.ts";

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

export type FigureKind = "angles" | "shape" | "number-line" | "counters";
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
const SHAPE_TOPIC = /مستطيل|مربع|مثلث|دائرة|دائره|محيط|مساحة|مساحه|فيثاغورس|rectangle|triangle|circle|perimeter|area|pythagor/i;
// Grades 1-2 only (see `figureKindsFor`), which is what keeps the broad counters words («الجمع», "add") harmless.
const LINE_TOPIC = /خط الأعداد|خط الاعداد|القفز|number line|skip count|jump/i;
const COUNTERS_TOPIC = /العشرات|الآحاد|الاحاد|القيمة المنزلية|مكونات العدد|الطرح|الجمع|tens|ones|place value|ten frame|take away|add/i;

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
 */
export function figureKindsFor(b: FigureBody): FigureKind[] {
  if (!b || b.figures !== true || !isQuestionFiguresLiveOn()) return [];
  if (!/math|رياضيات/i.test(String(b.subject ?? ""))) return [];
  const topic = String(b.topic ?? "");
  const kinds: FigureKind[] = [];
  if (ANGLES_TOPIC.test(topic)) kinds.push("angles");
  if (SHAPE_TOPIC.test(topic)) kinds.push("shape");
  const grade = { grade: b.grade, gradeId: b.gradeId, lessonId: b.lessonId, unitId: b.unitId };
  if (isFirstGrade(grade) || isSecondGrade(grade)) {
    if (LINE_TOPIC.test(topic)) kinds.push("number-line");
    else if (COUNTERS_TOPIC.test(topic)) kinds.push("counters");
  }
  return kinds;
}

/** Does this request take any drawing at all? */
export const wantsFigures = (b: FigureBody): boolean => figureKindsFor(b).length > 0;

/** Does this request take the angles drawing? Kept for slice 1a's call sites and tests, which mean angles. */
export const wantsAnglesFigures = (b: FigureBody): boolean => figureKindsFor(b).includes("angles");

/**
 * The drawing clauses of a request's prompt, each led by a newline, in a fixed order (angles, shape, number-line,
 * counters): empty when it takes none, so a request with no drawing is byte for byte what it was.
 */
export function figureClausesAr(b: FigureBody): string {
  const kinds = figureKindsFor(b);
  return (
    (kinds.includes("angles") ? `\n${anglesFormatAr()}` : "") +
    (kinds.includes("shape") ? `\n${shapeFormatAr()}` : "") +
    (kinds.includes("number-line") ? `\n${lineFormatAr()}` : "") +
    (kinds.includes("counters") ? `\n${countersFormatAr()}` : "")
  );
}
export function figureClausesEn(b: FigureBody): string {
  const kinds = figureKindsFor(b);
  return (
    (kinds.includes("angles") ? `\n${anglesFormatEn()}` : "") +
    (kinds.includes("shape") ? `\n${shapeFormatEn()}` : "") +
    (kinds.includes("number-line") ? `\n${lineFormatEn()}` : "") +
    (kinds.includes("counters") ? `\n${countersFormatEn()}` : "")
  );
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
    'الرسم يُعرض على الطالب ويجب ألّا يكشف الإجابة. والعدد المطلوب هو إما الطول الذي تعلّمه "unknown" أو ناتج يُحسب من الأطوال المعطاة (مساحة أو محيط)؛ فلا تكتب قيمة المجهول في نص السؤال ولا في أي وسم. ويجب أن يكون مفتاح الإجابة هذا العدد: قيمة المجهول نفسها إن وُجد مجهول، وإلا فعددًا محسوبًا ليس أحد الأطوال المكتوبة على الرسم. ويجب أن يذكر نص السؤال كل ما يلزم لحله فيكون الرسم للتوضيح فقط. واكتب في الحقل "letter" الحرف x ويُرسم «س»؛ وفي نص السؤال اكتب «س» حيث يرسم الشكل المجهول.',
    'أمثلة:',
    ...SHAPE_EXAMPLES,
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
