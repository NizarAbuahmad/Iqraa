/**
 * The drawing format, as the exam and lesson prompts describe it to the model.
 * Every number comes from `FIGURE_LIMITS`, so the prompt cannot drift from the
 * gate; the examples are tested against the gate.
 */
import { FIGURE_LIMITS as L } from "@workspace/figure";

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

/**
 * Does this worksheet / homework / quiz request take the angles drawing? ONE predicate for the three
 * places that must agree: the prompt clause, the pool key and the `visual` gate (`sanitizeWorksheetExtras`).
 * All of: the env flag is on, the request is maths, it carries `figures === true` (strictly boolean, set
 * by the screens that draw it) and its topic is about angles (a game, a chat or a fractions paper never
 * gets a drawing, and its key and prompt are untouched). With the flag off, which is the default, every
 * request's prompt, key and stored output is exactly what it was before the feature.
 */
export function wantsAnglesFigures(b: { subject?: unknown; topic?: unknown; figures?: unknown } | null | undefined): boolean {
  if (!b || b.figures !== true || !isQuestionFiguresLiveOn()) return false;
  if (!/math|رياضيات/i.test(String(b.subject ?? ""))) return false;
  // «زاوية / زاويتان» and the plural «الزوايا» (the lesson is «العلاقات بين الزوايا»).
  return /زاو|زوا|angle/i.test(String(b.topic ?? ""));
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
