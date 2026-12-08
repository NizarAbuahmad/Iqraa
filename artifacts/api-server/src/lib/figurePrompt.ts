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

// ─── Built-in drawings for Grade 1–3 maths ────────────────────────────────────

/** Tested against the gate as question figures (earlyFigurePrompt.test.ts). */
export const EARLY_EXAMPLES = [
  '{"kind":"number-line","from":0,"to":20,"step":1,"start":5,"jumps":[{"from":5,"by":3}]}',
  '{"kind":"ten-frame","frames":[{"filled":6,"added":4}]}',
  '{"kind":"hundred-chart","startRow":2,"rows":2,"hidden":[],"shaded":[],"arrows":[{"from":23,"by":10}]}',
  '{"kind":"fact-triangle","top":9,"left":4,"right":5,"op":"add","hidden":"top"}',
] as const;

export function earlyFigureFormatEn(): string {
  return [
    "A drawing may be one of four kinds. Give the WHOLE figure, including the answer: the app hides the answer from the student, so never hide it yourself. A drawing outside these limits is dropped whole and the question is kept as text, so write every question so that it still works without the drawing.",
    `- "number-line": {"kind","from","to","step" (1, 2, 5 or 10; from and to are whole numbers from 0 to ${L.lineMaxValue} and (to - from) / step + 1 is ${L.lineMinTicks} to ${L.lineMaxTicks} ticks), optional "start" (a tick), optional "jumps":[{"from","by"}] (at most ${L.lineMaxJumps}; each starts where the previous one landed, "by" is not 0 and every jump lands on a tick)}.`,
    `- "ten-frame": {"kind","frames":[{"filled","added"}]} (1 to ${L.frameMaxFrames} frames; filled + added at most 10 in each; "added" is shown only in the answer).`,
    `- "hundred-chart": {"kind","startRow","rows"} ("startRow" is the 0-based first row and "rows" is how many rows; each row holds 10 numbers, so startRow 0 starts at 1; startRow + rows at most ${L.chartMaxRows}), optional "hidden":[numbers] (at most ${L.chartMaxHidden}), "shaded":[numbers] (at most ${L.chartMaxShaded}), "arrows":[{"from","by"}] (at most ${L.chartMaxArrows}; "by" is 1, -1, 10 or -10; every number lies inside the rows shown).`,
    `- "fact-triangle": {"kind","top","left","right","op" ("add": top = left + right, or "mul": top = left × right; numbers 0 to ${L.triangleMax}),"hidden" ("top", "left" or "right")}. A question's triangle must name the hidden corner.`,
    "Also: every frame carries both \"filled\" and \"added\" (0 if none); in a number line with a \"start\" the first jump begins at it; the numbers in \"hidden\" and in \"shaded\" are all different; in a \"mul\" triangle left and right are at least 1; a drawing is at most 1500 characters. Use no other key in a drawing; a drawing with an unknown key is dropped whole. All numbers are plain Latin digits. Examples:",
    ...EARLY_EXAMPLES,
  ].join("\n");
}

export function earlyFigureFormatAr(): string {
  return [
    "يجوز أن يكون الرسم من أربعة أنواع. اكتب الرسم كاملًا بما فيه الإجابة: التطبيق يُخفي الإجابة عن الطالب، فلا تُخفِها أنت. والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا ويبقى السؤال نصًّا، فاكتب كل سؤال بحيث يصحّ حتى دون الرسم.",
    `- "number-line": {"kind","from","to","step" (1 أو 2 أو 5 أو 10؛ from و to عددان صحيحان من 0 إلى ${L.lineMaxValue}، وعدد العلامات (to - from) / step + 1 بين ${L.lineMinTicks} و ${L.lineMaxTicks})، و"start" اختياري (علامة على الخط)، و"jumps":[{"from","by"}] اختياري (حتى ${L.lineMaxJumps}؛ تبدأ كل قفزة من حيث انتهت السابقة، و"by" لا يساوي 0، وتقع كل قفزة على علامة)}.`,
    `- "ten-frame": {"kind","frames":[{"filled","added"}]} (من 1 إلى ${L.frameMaxFrames} إطارًا؛ filled + added لا يزيد على 10 في الإطار؛ لا يظهر "added" إلا في الإجابة).`,
    `- "hundred-chart": {"kind","startRow","rows"} (startRow رقم الصف الأول ويبدأ من 0، وrows عدد الصفوف؛ وفي كل صف 10 أعداد، فالصف 0 يبدأ من 1؛ وstartRow + rows لا يزيد على ${L.chartMaxRows})، و"hidden":[أعداد] اختياري (حتى ${L.chartMaxHidden})، و"shaded":[أعداد] (حتى ${L.chartMaxShaded})، و"arrows":[{"from","by"}] (حتى ${L.chartMaxArrows}؛ "by" يساوي 1 أو -1 أو 10 أو -10؛ وكل عدد داخل الصفوف المعروضة).`,
    `- "fact-triangle": {"kind","top","left","right","op" ("add": top = left + right، أو "mul": top = left × right؛ الأعداد من 0 إلى ${L.triangleMax}),"hidden" ("top" أو "left" أو "right")}. ومثلث السؤال يجب أن يحدّد الزاوية المخفية.`,
    "وأيضًا: يحمل كل إطار \"filled\" و\"added\" معًا (0 إن لم يكن شيء)؛ وفي خط الأعداد الذي له \"start\" تبدأ القفزة الأولى منه؛ والأعداد في \"hidden\" وفي \"shaded\" مختلفة كلها؛ وفي مثلث \"mul\" يكون left وright 1 على الأقل؛ ولا يزيد الرسم على 1500 حرف. ولا تستعمل في الرسم مفتاحًا غير هذه؛ فالرسم الذي فيه مفتاح غير معروف يُحذف كاملًا. والأعداد كلها بالأرقام اللاتينية. أمثلة:",
    ...EARLY_EXAMPLES,
  ].join("\n");
}

/** Where the model puts a drawing, by the kind of paper it is writing. */
export type EarlyFigureHome = "question" | "slide" | "teaching";

const PLACE_EN: Record<EarlyFigureHome, string> = {
  question: 'Drawings (Grade 1–3 maths only): a question may carry one optional "visual" field, next to its "text", holding one of the drawings below. Never put a drawing in the answer key.',
  slide: 'Drawings (Grade 1–3 maths only): a slide may carry one optional "visual" field holding one of the drawings below — at most 4 in the whole deck, never on a slide with a "layout", and never with "visualOnReveal". On a question or challenge slide the app hides the answer until the teacher reveals it, and a fact triangle there must name its hidden corner, as in a question.',
  teaching: 'Drawings (Grade 1–3 maths only): a "concept" or the "workedExample" may carry one optional "visual" holding one of the drawings below, in the whole section at most the number above. The worked example is attempt-then-reveal: the app hides its answer until the reveal, so a fact triangle in it must name its hidden corner, as in a question.',
};
const PLACE_AR: Record<EarlyFigureHome, string> = {
  question: 'الرسوم (رياضيات الصفوف الأول إلى الثالث فقط): يجوز أن يحمل السؤال حقلًا اختياريًّا واحدًا اسمه "visual" بجانب "text" فيه أحد الرسوم الآتية. ولا تضع رسمًا في مفتاح الإجابات.',
  slide: 'الرسوم (رياضيات الصفوف الأول إلى الثالث فقط): يجوز أن تحمل الشريحة حقلًا اختياريًّا واحدًا اسمه "visual" فيه أحد الرسوم الآتية، وبحدٍّ أقصى 4 في العرض كلّه، ولا على شريحة لها "layout"، ولا مع "visualOnReveal". وفي شريحة السؤال أو التحدّي يُخفي التطبيق الإجابة حتى يكشفها المعلّم، ويجب أن يحدّد مثلث الحقائق فيها الزاوية المخفية كما في السؤال.',
  teaching: 'الرسوم (رياضيات الصفوف الأول إلى الثالث فقط): يجوز أن يحمل "concept" أو "workedExample" حقلًا اختياريًّا واحدًا اسمه "visual" فيه أحد الرسوم الآتية، وبالحدّ الأقصى المذكور أعلاه في القسم كلّه. والمثال المحلول يُحاوَل ثم تُكشف إجابته: يُخفيها التطبيق حتى الكشف، ويجب أن يحدّد مثلث الحقائق فيه الزاوية المخفية كما في السؤال.',
};

/** The placement line and the format, for a prompt whose request `usesEarlyFigures`. */
export const earlyFigureBlockEn = (home: EarlyFigureHome): string => `\n${PLACE_EN[home]}\n${earlyFigureFormatEn()}`;
export const earlyFigureBlockAr = (home: EarlyFigureHome): string => `\n${PLACE_AR[home]}\n${earlyFigureFormatAr()}`;
