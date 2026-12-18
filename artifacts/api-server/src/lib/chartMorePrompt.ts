/**
 * The drawing format for the data lessons slice 4b adds to the chart kind: tally chart (Grade 2), line graph and
 * double bar graph (Grade 5), pie chart (Grade 6), quartiles / box plot (Grade 8) and histogram (Grade 9), and, since slice 4c,
 * the histogram of the Grade 6 class-interval lesson, the unequal-class histogram (frequency density) of the Grade 9 histogram
 * lesson and the cumulative frequency curve (ogive) of Grade 10.
 *
 * Slice 4's four modes (bar, picture graph, dot plot, stem-and-leaf plot) keep their one clause in `figurePrompt.ts`, byte for
 * byte. These six are described here, and a topic is told ONLY the modes its lesson draws (a Grade 5 line-graph lesson is not
 * offered a pie chart it would then misuse): `moreChartModesIn` picks them from the lesson title, `chartMoreFormatAr/En` print
 * them. Every number in a clause comes from `FIGURE_LIMITS` at call time, so the prompt cannot drift from the gate, and every
 * worked example is one the gate returns unchanged (`chartMoreFigurePrompt.test.ts`).
 */
import { FIGURE_LIMITS as L } from "@workspace/figure";

export type MoreChartMode = "tally" | "line" | "double-bar" | "pie" | "histogram" | "box" | "density-histogram" | "ogive";

/** The clause order, and the order modes are listed in whatever the topic names first. */
export const MORE_CHART_MODES: readonly MoreChartMode[] = ["tally", "line", "double-bar", "pie", "histogram", "box", "density-histogram", "ogive"];

/**
 * Which lesson title draws which mode. The topic is already folded (harakat and tatweel stripped, `figureKindsFor`), and each
 * pattern is the lesson's own title, in both languages. Not here, on purpose, because no template draws them: scatter plots (G10)
 * and the frequency TABLES of Grades 6 and 9 («الجداول التكرارية», «الجداول التكرارية ذات الفئات»: the G6 histogram lesson is
 * «الجداول والمخططات التكرارية ذات الفئات», which names the diagram, and only it is matched), nor the bare vocabulary word
 * «الكثافة التكرارية».
 * «القطاعات الدائرية» is Grade 6 only when it STARTS a word: Grade 10's «الأقواس والقطاعات الدائرية» is arcs and sectors of a circle (geometry).
 */
const MODE_TOPIC: readonly [MoreChartMode, RegExp][] = [
  // English words need a word boundary on BOTH sides: «Mentally» (Grade 2) holds «tally», and no English alternative may match inside another word.
  ["tally", /جدول الإشارات|جدول الاشارات|جداول الإشارات|جداول الاشارات|\btally\b/i],
  ["line", /التمثيل بالخطوط|\bline graphs?\b/i],
  ["double-bar", /الأعمدة المزدوجة|الاعمدة المزدوجة|\bdouble bar\b/i],
  ["pie", /(?<!\S)القطاعات الدائرية|\bpie\b/i],
  // G9 «المدرجات التكرارية» and (slice 4c) G6 «الجداول والمخططات التكرارية ذات الفئات», whose histogram is of equal classes. Not G9's
  // «الجداول التكرارية ذات الفئات» nor G6's «الجداول التكرارية» (tables): the G6 pattern requires «المخططات».
  ["histogram", /المدرجات التكرارية|المدرج التكراري|المخططات التكرارية ذات الفئات|\bhistograms?\b|\bfrequency tables and diagrams with class intervals\b/i],
  ["box", /الربيعيات|\bquartiles?\b|\bbox plots?\b|\bbox.and.whisker\b/i],
  // slice 4c: the G9 histogram lesson teaches unequal classes too (frequency density); the G10 cumulative frequency curve.
  ["density-histogram", /المدرجات التكرارية|\bhistograms?\b/i],
  ["ogive", /المنحنى التكراري التراكمي|المنحني التكراري التراكمي|\bcumulative frequency\b|\bogives?\b/i],
];

/** The new modes a (folded) topic names, in clause order. */
export function moreChartModesIn(foldedTopic: string): MoreChartMode[] {
  return MORE_CHART_MODES.filter(m => MODE_TOPIC.find(([k]) => k === m)![1].test(foldedTopic));
}

// One worked example per mode, each one the gate returns unchanged. The names are Arabic; a lesson in English may use Latin ones.
export const MORE_CHART_EXAMPLES: Record<MoreChartMode, string> = {
  tally: '{"kind":"chart","mode":"tally","items":[{"name":"حمراء","n":7},{"name":"زرقاء","n":12},{"name":"بيضاء","n":5},{"name":"سوداء","n":3}]}',
  line: '{"kind":"chart","mode":"line","step":5,"items":[{"name":"الأحد","value":10},{"name":"الاثنين","value":15},{"name":"الثلاثاء","value":25},{"name":"الأربعاء","value":20},{"name":"الخميس","value":30}]}',
  "double-bar": '{"kind":"chart","mode":"double-bar","step":5,"series":["أولاد","بنات"],"items":[{"name":"كرة","a":20,"b":10},{"name":"سباحة","a":15,"b":25},{"name":"جري","a":30,"b":5}]}',
  pie: '{"kind":"chart","mode":"pie","unit":"percent","items":[{"name":"كرة","value":40},{"name":"سباحة","value":25},{"name":"جري","value":20},{"name":"تنس","value":15}],"unknown":2}',
  histogram: '{"kind":"chart","mode":"histogram","step":5,"from":140,"width":10,"counts":[5,15,30,20,10]}',
  box: '{"kind":"chart","mode":"box","from":0,"to":50,"tick":5,"min":5,"q1":15,"median":25,"q3":35,"max":45}',
  "density-histogram": '{"kind":"chart","mode":"density-histogram","step":1,"edges":[0,10,20,40,60],"densities":[2,5,4,1]}',
  ogive: '{"kind":"chart","mode":"ogive","step":10,"from":15,"width":10,"cum":[20,30,40,60,80]}',
};

// Read at call time, like every other limit the clauses print: a constant computed at import would go stale.
const steps = () => L.chartSteps.join(", ");
const ticks = () => L.chartBoxTicks.join(", ");
const high = () => L.chartMaxIntervals - 1;
const nounsEn = (m: readonly MoreChartMode[]) => m.map(k => ({ tally: "a tally chart", line: "a line graph", "double-bar": "a double bar graph", pie: "a pie chart", histogram: "a histogram", box: "a box plot (the quartiles)", "density-histogram": "a histogram of unequal classes (frequency density)", ogive: "a cumulative frequency curve" })[k]);
const nounsAr = (m: readonly MoreChartMode[]) => m.map(k => ({ tally: "جدول إشارات", line: "تمثيلًا بالخطوط", "double-bar": "تمثيلًا بالأعمدة المزدوجة", pie: "تمثيلًا بالقطاعات الدائرية", histogram: "مدرجًا تكراريًا", box: "مخطط الصندوق (الربيعيات)", "density-histogram": "مدرجًا تكراريًا لفئات غير متساوية الطول (الكثافة التكرارية)", ogive: "منحنى تكراريًا تراكميًا" })[k]);
const listEn = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);
const listAr = (xs: string[]) => xs.join(" أو ");

const MODE_LINES_EN: Record<MoreChartMode, () => string> = {
  tally: () => `- {"kind":"chart","mode":"tally","items":[{"name","n"}]}: ${L.chartTallyMin} to ${L.chartTallyMax} rows; "n" is the number of tally strokes in a row, a whole number from 0 to ${L.chartTallyN}; at least 1 and at most ${L.chartTallyTotal} strokes in all; a row's name is at most ${L.chartTallyNameMax} characters. The drawing marks the strokes in groups of five (four strokes crossed by a fifth) and prints no number at all: the student counts.`,
  line: () => `- {"kind":"chart","mode":"line","step","items":[{"name","value"}]}: ${L.chartLineMin} to ${L.chartLineMax} points, in order (such as days or months); "step" (the gridline spacing) is one of ${steps()}; every "value" is a whole number from 0 to ${L.chartValueMax} and a multiple of "step"; the highest point is at most ${high()} steps high (the scale always has one gridline above it) and the values are not all equal; a point's name is at most ${L.chartLineNameMax} characters. The drawing prints the scale's numbers and no value on any point: the student reads the point against the scale.`,
  "double-bar": () => `- {"kind":"chart","mode":"double-bar","step","series":[first,second],"items":[{"name","a","b"}]}: ${L.chartDbarMin} to ${L.chartDbarMax} categories; "series" is two different names (the legend), each at most ${L.chartDbarSeriesMax} characters, the first for the "a" column of every category and the second for the "b" column; "step" is one of ${steps()}; every "a" and "b" is a whole number from 0 to ${L.chartValueMax} and a multiple of "step"; the highest column is at most ${high()} steps high (the scale always has one gridline above it) and the two columns are not equal in every category (at least one category differs); a category's name is at most ${L.chartDbarNameMax} characters. The drawing prints the legend and the scale's numbers and no value on any column.`,
  pie: () => `- {"kind":"chart","mode":"pie","unit","items":[{"name","value"}], optional "unknown", optional "total"}: "unit" is "percent" or "degree"; ${L.chartPieMin} to ${L.chartPieMax} sectors, a sector's name at most ${L.chartPieNameMax} characters; with "percent" every "value" is a whole number from 1 to ${L.chartPiePercent - 1} and the values add up to exactly ${L.chartPiePercent}; with "degree" every "value" is a multiple of ${L.chartPieDegreeStep} from ${L.chartPieDegreeStep} to ${L.chartPieDegrees - L.chartPieDegreeStep} and the values add up to exactly ${L.chartPieDegrees}; "unknown" (optional) is the index, counting from 0, of the ONE sector whose label is drawn as a question mark; "total" (optional) is a whole number from 1 to ${L.chartPieTotalMax}, printed as a caption (Total: N): it is given, not something to read. The sectors are drawn to scale.`,
  histogram: () => `- {"kind":"chart","mode":"histogram","step","from","width","counts"}: ${L.chartHistMin} to ${L.chartHistMax} classes of the same "width" (a whole number from 1 to ${L.chartHistWidthMax}), the first starting at "from" (a whole number from 0 to ${L.chartHistFromMax}): class i covers from + i * width to from + (i + 1) * width - 1 (such as 140-149, 150-159), and from + classes * width is at most ${L.chartHistEnd}; "counts" has one number for each class, in order; "step" (the gridline spacing) is one of ${steps()}; every count is a whole number from 0 to ${L.chartValueMax} and a multiple of "step"; the tallest bar is at most ${high()} steps high (the scale always has one gridline above it) and the counts are not all 0. The drawing prints the scale's numbers and the class limits and no count on any bar.`,
  box: () => `- {"kind":"chart","mode":"box","from","to","tick","min","q1","median","q3","max"}: the axis runs from "from" to "to", whole numbers from 0 to ${L.chartBoxAxisMax} with from < to, and every tick is labelled; "tick" is one of ${ticks()}; "from" and "to" are multiples of "tick" and the axis has at most ${L.chartBoxMaxIntervals} intervals; the five marks are whole numbers on the axis, each a multiple of "tick", with min <= q1 <= median <= q3 <= max and min < max. The drawing prints the axis and no value on the five marks: the student reads each mark against the axis.`,
  "density-histogram": () => `- {"kind":"chart","mode":"density-histogram","step","edges","densities"}: ${L.chartDensityMin} to ${L.chartDensityMax} classes of DIFFERENT widths; "edges" is the class boundaries in increasing order, one more than the classes, whole numbers from 0 to ${L.chartDensityEnd} (class i runs from edges[i] up to, not including, edges[i + 1]); the widths are not all equal and the widest is at most ${L.chartDensityWidthRatio} times the narrowest; "densities" has one number for each class, in order: the bar's height, the frequency density (the class's frequency divided by its width); "step" (the gridline spacing) is one of ${steps()}; every density is a whole number from 0 to ${L.chartValueMax} and a multiple of "step", never a fraction such as 6.5; the tallest bar is at most ${high()} steps high (the scale always has one gridline above it) and the densities are not all 0; the total frequency (the sum of density times width) is at most ${L.chartDensityTotalMax}. The drawing prints the density scale, the caption "Frequency density" and every boundary, and no density or frequency on any bar.`,
  ogive: () => `- {"kind":"chart","mode":"ogive","step","from","width","cum"}: ${L.chartOgiveMin} to ${L.chartOgiveMax} classes of the same "width" (a whole number from 1 to ${L.chartOgiveWidthMax}), the first starting at "from" (a whole number from 0 to ${L.chartOgiveFromMax}), and from + classes * width is at most ${L.chartOgiveEnd}; "cum" has one number for each class, in order: the cumulative frequency at that class's upper boundary, from + (i + 1) * width, so the curve starts at (from, 0); "step" (the gridline spacing) is one of ${steps()}; every value is a whole number from 0 to ${L.chartOgiveValueMax}, a multiple of "step" and never smaller than the one before it, and the last (the total) is at least one step and at most ${high()} steps high (the scale always has one gridline above it). The drawing prints the scale's numbers, the caption "Cumulative frequency" and every class boundary, and no cumulative value: the student reads each point against the scale.`,
};

const MODE_LINES_AR: Record<MoreChartMode, () => string> = {
  tally: () => `- {"kind":"chart","mode":"tally","items":[{"name","n"}]}: من ${L.chartTallyMin} إلى ${L.chartTallyMax} صفوف؛ و"n" عدد خطوط العدّ في الصف وهو عدد صحيح من 0 إلى ${L.chartTallyN}؛ وخط واحد على الأقل و${L.chartTallyTotal} خطًّا على الأكثر في المجموع؛ واسم الصف ${L.chartTallyNameMax} أحرف على الأكثر. يرسم الرسم الخطوط في مجموعات من خمسة (أربعة خطوط يقطعها خط خامس) ولا يكتب أي عدد: الطالب هو الذي يعدّ.`,
  line: () => `- {"kind":"chart","mode":"line","step","items":[{"name","value"}]}: من ${L.chartLineMin} إلى ${L.chartLineMax} نقاط بالترتيب (كالأيام أو الأشهر)؛ و"step" (المسافة بين خطوط الشبكة) واحدة من ${steps()}؛ وكل "value" عدد صحيح من 0 إلى ${L.chartValueMax} ومن مضاعفات "step"؛ وأعلى نقطة ارتفاعها ${high()} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقها) ولا تكون القيم كلها متساوية؛ واسم النقطة ${L.chartLineNameMax} أحرف على الأكثر. يكتب الرسم أعداد التدريج ولا قيمة على أي نقطة: الطالب يقرأ النقطة على التدريج.`,
  "double-bar": () => `- {"kind":"chart","mode":"double-bar","step","series":["الأول","الثاني"],"items":[{"name","a","b"}]}: من ${L.chartDbarMin} إلى ${L.chartDbarMax} فئات؛ و"series" اسمان مختلفان (دليل الرسم)، كل منهما ${L.chartDbarSeriesMax} أحرف على الأكثر، الأول للعمود "a" في كل فئة والثاني للعمود "b"؛ و"step" واحدة من ${steps()}؛ وكل "a" و"b" عدد صحيح من 0 إلى ${L.chartValueMax} ومن مضاعفات "step"؛ وأعلى عمود ارتفاعه ${high()} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقه) ولا يتساوى العمودان في كل الفئات (تختلف فئة واحدة على الأقل)؛ واسم الفئة ${L.chartDbarNameMax} أحرف على الأكثر. يكتب الرسم دليل الرسم وأعداد التدريج ولا قيمة على أي عمود.`,
  pie: () => `- {"kind":"chart","mode":"pie","unit","items":[{"name","value"}], و"unknown" اختياري، و"total" اختياري}: "unit" هي "percent" أو "degree"؛ من ${L.chartPieMin} إلى ${L.chartPieMax} قطاعات، واسم القطاع ${L.chartPieNameMax} أحرف على الأكثر؛ ومع "percent" كل "value" عدد صحيح من 1 إلى ${L.chartPiePercent - 1} ومجموع القيم ${L.chartPiePercent} بالضبط؛ ومع "degree" كل "value" من مضاعفات ${L.chartPieDegreeStep} من ${L.chartPieDegreeStep} إلى ${L.chartPieDegrees - L.chartPieDegreeStep} ومجموع القيم ${L.chartPieDegrees} بالضبط؛ و"unknown" (اختياري) رقم القطاع الواحد الذي يُكتب عليه «؟» بدل نسبته، ويبدأ العدّ من 0؛ و"total" (اختياري) عدد صحيح من 1 إلى ${L.chartPieTotalMax} يُكتب في عنوان فرعي (المجموع: N): هو معطى وليس شيئًا يُقرأ. وتُرسم القطاعات بمقياس.`,
  histogram: () => `- {"kind":"chart","mode":"histogram","step","from","width","counts"}: من ${L.chartHistMin} إلى ${L.chartHistMax} فئات لها "width" نفسه (عدد صحيح من 1 إلى ${L.chartHistWidthMax}) وتبدأ الأولى عند "from" (عدد صحيح من 0 إلى ${L.chartHistFromMax}): تغطي الفئة ذات الرقم i الأعداد من «from + i * width» إلى «from + (i + 1) * width - 1» (مثل 140-149 ثم 150-159)، ويكون «from + classes * width» ${L.chartHistEnd} على الأكثر؛ و"counts" فيها عدد لكل فئة بالترتيب؛ و"step" (المسافة بين خطوط الشبكة) واحدة من ${steps()}؛ وكل تكرار عدد صحيح من 0 إلى ${L.chartValueMax} ومن مضاعفات "step"؛ وأطول عمود ارتفاعه ${high()} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقه) ولا تكون التكرارات كلها 0. يكتب الرسم أعداد التدريج وحدود الفئات ولا تكرارًا على أي عمود.`,
  box: () => `- {"kind":"chart","mode":"box","from","to","tick","min","q1","median","q3","max"}: يمتد المحور من "from" إلى "to"، عددان صحيحان من 0 إلى ${L.chartBoxAxisMax} حيث «from < to»، وكل علامة على المحور مكتوبة؛ و"tick" واحدة من ${ticks()}؛ و"from" و"to" من مضاعفات "tick" وللمحور ${L.chartBoxMaxIntervals} فترة على الأكثر؛ والعلامات الخمس أعداد صحيحة على المحور، كل منها من مضاعفات "tick"، حيث «min <= q1 <= median <= q3 <= max» و«min < max». يكتب الرسم المحور ولا يكتب قيمة على أي من العلامات الخمس: الطالب يقرأ كل علامة على المحور.`,
  "density-histogram": () => `- {"kind":"chart","mode":"density-histogram","step","edges","densities"}: من ${L.chartDensityMin} إلى ${L.chartDensityMax} فئات أطوالها مختلفة؛ و"edges" حدود الفئات بترتيب تصاعدي، عددها أكثر من عدد الفئات بواحد، أعداد صحيحة من 0 إلى ${L.chartDensityEnd} (تبدأ الفئة ذات الرقم i عند «edges[i]» وتمتد إلى أقل من «edges[i + 1]»)؛ ولا تكون الأطوال كلها متساوية، وأطول فئة ${L.chartDensityWidthRatio} أمثال أقصرها على الأكثر؛ و"densities" فيها عدد لكل فئة بالترتيب: ارتفاع العمود، وهو الكثافة التكرارية (تكرار الفئة مقسومًا على طولها)؛ و"step" (المسافة بين خطوط الشبكة) واحدة من ${steps()}؛ وكل كثافة عدد صحيح من 0 إلى ${L.chartValueMax} ومن مضاعفات "step"، ولا تكون كسرًا مثل 6.5 أبدًا؛ وأطول عمود ارتفاعه ${high()} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقه) ولا تكون الكثافات كلها 0؛ ومجموع التكرارات (مجموع الكثافة في الطول) ${L.chartDensityTotalMax} على الأكثر. يكتب الرسم تدريج الكثافة وعنوان المحور «الكثافة التكرارية» وكل الحدود، ولا يكتب كثافةً ولا تكرارًا على أي عمود.`,
  ogive: () => `- {"kind":"chart","mode":"ogive","step","from","width","cum"}: من ${L.chartOgiveMin} إلى ${L.chartOgiveMax} فئات لها "width" نفسه (عدد صحيح من 1 إلى ${L.chartOgiveWidthMax}) وتبدأ الأولى عند "from" (عدد صحيح من 0 إلى ${L.chartOgiveFromMax})، ويكون «from + classes * width» ${L.chartOgiveEnd} على الأكثر؛ و"cum" فيها عدد لكل فئة بالترتيب: التكرار التراكمي عند الحد الأعلى لتلك الفئة «from + (i + 1) * width»، فيبدأ المنحنى من النقطة (from, 0)؛ و"step" (المسافة بين خطوط الشبكة) واحدة من ${steps()}؛ وكل قيمة عدد صحيح من 0 إلى ${L.chartOgiveValueMax} ومن مضاعفات "step" ولا تقل عن التي قبلها، وآخرها (المجموع) خطوة واحدة على الأقل و${high()} خطوات على الأكثر (في التدريج دائمًا خط شبكة واحد فوقه). يكتب الرسم أعداد التدريج وعنوان المحور «التكرار التراكمي» وكل حدود الفئات، ولا يكتب أي تكرار تراكمي: الطالب يقرأ كل نقطة على التدريج.`,
};

const KEY_EN: Record<MoreChartMode, () => string> = {
  tally: () => "A tally chart determines: the number of strokes in a row, the total, the largest or the smallest row and the difference between them, the sum or difference of two rows, the number of full groups of five in a row, and the strokes left over after the groups of five.",
  line: () => "A line graph determines: the value of a point, the highest or the lowest value and the difference between them, the sum or difference of two points, and the largest rise between two neighbouring points (a number).",
  "double-bar": () => "A double bar graph determines: the value of any column, the sum or the difference of the two columns of a category, the total of one series, the largest difference between the two columns of a category, the highest or the lowest column, and the sum or difference of any two columns.",
  pie: () => `A pie chart determines: the value of the unknown sector (the whole, ${L.chartPiePercent} for "percent" or ${L.chartPieDegrees} for "degree", less the shares shown), the sum or difference of two printed shares, and, when a "total" is printed, the count a sector stands for (its share times the total, divided by the whole) when that is a whole number.`,
  histogram: () => "A histogram of equal classes determines: the count of a class, the total, the highest or the lowest count and the difference between them, the sum or difference of two counts, the number of items from the first class up to a class or from a class upward (a running sum), and the number of classes. For a histogram of equal classes, a question about WHICH class is answered with the class's own label, written exactly as the drawing prints it: \"lo-hi\" with lo = from + i * width and hi = lo + width - 1 (for example \"140-149\", a hyphen or an en dash between the two numbers, nothing else); any other range, or a class that is not drawn, drops the drawing.",
  box: () => "A box plot determines: each of the five marks, the range (max - min), the interquartile range (q3 - q1), median - min, max - median, q1 - min, max - q3, the sum or difference of two marks, and the number of labelled ticks.",
  "density-histogram": () => "A histogram of unequal classes determines ONLY: the frequency of a class (its density times its width), the total frequency (the sum of those), and which class has the greatest density. For a histogram of unequal classes, a question about WHICH class is answered with the class's two boundaries as the drawing prints them, \"lo-hi\" with lo and hi two neighbouring edges, so hi is the next edge, never the edge less 1 (for example \"10-20\", a hyphen or an en dash, nothing else); it agrees only for the class with the greatest density. A density on its own is not a key the drawing keeps.",
  ogive: () => "A cumulative frequency curve determines ONLY: the total (the last point), the cumulative frequency at a class boundary the drawing prints (a point of the curve), and the frequency of one class (the difference between two neighbouring points). A median, a quartile, a percentile or any value read between the points is an estimate the drawing does not determine: ask it in words without the drawing, never with it.",
};

const KEY_AR: Record<MoreChartMode, () => string> = {
  tally: () => "ويحدد جدول الإشارات: عدد الخطوط في صف، والمجموع، وأكبر صف أو أصغره والفرق بينهما، ومجموع صفين أو الفرق بينهما، وعدد المجموعات الكاملة من خمسة في صف، والخطوط المتبقية بعد مجموعات الخمسة.",
  line: () => "ويحدد التمثيل بالخطوط: قيمة نقطة، وأعلى قيمة أو أدناها والفرق بينهما، ومجموع نقطتين أو الفرق بينهما، وأكبر ارتفاع بين نقطتين متجاورتين (عددًا).",
  "double-bar": () => "ويحدد التمثيل بالأعمدة المزدوجة: قيمة أي عمود، ومجموع عمودي فئة أو الفرق بينهما، ومجموع سلسلة واحدة، وأكبر فرق بين عمودي فئة، وأعلى عمود أو أدناه، ومجموع أي عمودين أو الفرق بينهما.",
  pie: () => `ويحدد التمثيل بالقطاعات الدائرية: قيمة القطاع المجهول (الكل، ${L.chartPiePercent} في "percent" و${L.chartPieDegrees} في "degree"، مطروحًا منه النسب المكتوبة)، ومجموع نسبتين مكتوبتين أو الفرق بينهما، وعند كتابة "total" العدد الذي يمثله قطاع (نسبته في المجموع مقسومًا على الكل) إذا كان عددًا صحيحًا.`,
  histogram: () => "ويحدد المدرج التكراري ذو الفئات المتساوية: تكرار فئة، والمجموع، وأعلى تكرار أو أدناه والفرق بينهما، ومجموع تكرارين أو الفرق بينهما، وعدد العناصر من الفئة الأولى حتى فئة أو من فئة فصاعدًا (مجموع تراكمي)، وعدد الفئات. والسؤال عن أي فئة في المدرج ذي الفئات المتساوية جوابه تسمية الفئة نفسها مكتوبة كما يكتبها الرسم تمامًا: «lo-hi» حيث «lo = from + i * width» و«hi = lo + width - 1» (مثل «140-149»، بشرطة أو شرطة قصيرة بين العددين ولا شيء غير ذلك)؛ وأي مدى آخر أو فئة غير مرسومة يُحذف به الرسم.",
  box: () => "ويحدد مخطط الصندوق: كل علامة من العلامات الخمس، والمدى (أي «max - min»)، والمدى الربيعي (أي «q3 - q1»)، والفرق بين الوسيط وأصغر قيمة («median - min»)، والفرق بين أكبر قيمة والوسيط («max - median»)، والفرق بين الربيع الأول وأصغر قيمة («q1 - min»)، والفرق بين أكبر قيمة والربيع الثالث («max - q3»)، ومجموع علامتين أو الفرق بينهما، وعدد العلامات المكتوبة على المحور.",
  "density-histogram": () => "ويحدد المدرج التكراري ذو الفئات غير المتساوية فقط: تكرار فئة (كثافتها في طولها)، ومجموع التكرارات (مجموع ذلك)، وأي فئة لها أكبر كثافة. والسؤال عن أي فئة في المدرج ذي الفئات غير المتساوية جوابه حدّا الفئة كما يكتبهما الرسم: «lo-hi» حيث lo وhi حدّان متجاوران، فـ hi الحدّ التالي لا «الحدّ - 1» (مثل «10-20»، بشرطة أو شرطة قصيرة ولا شيء غير ذلك)، ولا يُقبل إلا للفئة ذات أكبر كثافة. والكثافة وحدها ليست مفتاحًا يبقى معه الرسم.",
  ogive: () => "ويحدد المنحنى التكراري التراكمي فقط: المجموع (آخر نقطة)، والتكرار التراكمي عند حد فئة يكتبه الرسم (نقطة على المنحنى)، وتكرار فئة واحدة (الفرق بين نقطتين متجاورتين). أما الوسيط أو الربيع أو المئين أو أي قيمة تُقرأ بين النقاط فتقدير لا يحدده الرسم: اسأل عنه بالكلمات دون رسم، لا معه.",
};

/**
 * The name limits of the modes a clause lists, as the gate enforces them (`FIGURE_LIMITS`, read at call time): not the general
 * `chartNameMax` (14), which no mode reaches, because a model that follows a 14 writes a 9-letter row name the drawing then drops.
 * A mode with no names (the histogram, the box plot) has none.
 */
const NAME_LIMITS_EN: Record<MoreChartMode, (() => string) | null> = {
  tally: () => `tally rows at most ${L.chartTallyNameMax}`,
  line: () => `line graph points at most ${L.chartLineNameMax}`,
  "double-bar": () => `double bar graph categories at most ${L.chartDbarNameMax} and series at most ${L.chartDbarSeriesMax}`,
  pie: () => `pie chart sectors at most ${L.chartPieNameMax}`,
  histogram: null,
  box: null,
  "density-histogram": null,
  ogive: null,
};
const NAME_LIMITS_AR: Record<MoreChartMode, (() => string) | null> = {
  tally: () => `صفوف جدول الإشارات ${L.chartTallyNameMax} على الأكثر`,
  line: () => `نقاط التمثيل بالخطوط ${L.chartLineNameMax} على الأكثر`,
  "double-bar": () => `فئات الأعمدة المزدوجة ${L.chartDbarNameMax} على الأكثر وسلسلتاها ${L.chartDbarSeriesMax} على الأكثر`,
  pie: () => `قطاعات التمثيل الدائري ${L.chartPieNameMax} على الأكثر`,
  histogram: null,
  box: null,
  "density-histogram": null,
  ogive: null,
};
const nameLimits = (modes: readonly MoreChartMode[], table: Record<MoreChartMode, (() => string) | null>, sep: string) =>
  modes.flatMap(m => (table[m] ? [table[m]!()] : [])).join(sep);

/** The rule only a pie needs: it is the one chart that prints numbers, so a key can be read straight off it. */
const PIE_RULE_EN = 'A pie chart is the one drawing that prints numbers on its sectors: every sector prints its share (a percent or a number of degrees) except the "unknown" one, which prints a question mark, and at most one sector is unknown. So the number you want is the unknown sector\'s value (the whole less the shares shown) or, with a "total", a count; your answer key must never equal a share the drawing prints, or it gives the answer away and the drawing is dropped. For "percent" the key is the bare number ("20", never "20%"); for "degree" it is the bare number of degrees, without the degree sign.';
const PIE_RULE_AR = 'القطاعات الدائرية هي الرسم الوحيد الذي يكتب أعدادًا على قطاعاته: يكتب كل قطاع نسبته (نسبة مئوية أو عدد درجات) إلا القطاع "unknown" فيكتب عليه «؟»، وقطاع واحد على الأكثر مجهول. فالعدد المطلوب هو قيمة القطاع المجهول (الكل مطروحًا منه النسب المكتوبة) أو، مع "total"، عدد؛ ويجب ألّا يساوي مفتاح الإجابة نسبةً يكتبها الرسم وإلا كشف الإجابة ويُحذف الرسم. وفي "percent" يكون المفتاح عددًا مجردًا ("20" لا "20%")، وفي "degree" عدد الدرجات مجردًا بلا علامة الدرجة.';
/** The rule only a box plot needs: the marks are the answer, and the drawing prints none. */
const BOX_RULE_EN = "A box plot prints no value on its five marks, so the question text never states a mark (the minimum, the quartiles, the median or the maximum) and never the range or the interquartile range: those are what the student reads off the axis.";
const BOX_RULE_AR = "ومخطط الصندوق لا يكتب قيمة على علاماته الخمس، فلا يذكر نص السؤال أي علامة (أصغر قيمة أو الربيعين أو الوسيط أو أكبر قيمة) ولا المدى ولا المدى الربيعي: فهذه ما يقرؤه الطالب من المحور.";

/** The rules a cumulative frequency curve and a histogram of unequal classes need: neither prints a datum, so the stem must not state one. */
const OGIVE_RULE_EN = "A cumulative frequency curve prints no cumulative value, so the question text never states a cumulative frequency, a class frequency or the total; it may name a class boundary (a number printed on the axis).";
const OGIVE_RULE_AR = "والمنحنى التكراري التراكمي لا يكتب أي تكرار تراكمي، فلا يذكر نص السؤال تكرارًا تراكميًا ولا تكرار فئة ولا المجموع؛ ويجوز أن يذكر حدّ فئة (عددًا مكتوبًا على المحور).";
const DENSITY_RULE_EN = "In a histogram of unequal classes the heights are densities, not frequencies: the question text never states a density, a frequency or the total; it may name a class by its two boundaries (printed on the axis).";
const DENSITY_RULE_AR = "وفي المدرج التكراري ذي الفئات غير المتساوية تكون الارتفاعات كثافات لا تكرارات: فلا يذكر نص السؤال كثافةً ولا تكرارًا ولا المجموع؛ ويجوز أن يذكر الفئة بحدّيها (المكتوبين على المحور).";

export function chartMoreFormatEn(modes: readonly MoreChartMode[]): string {
  return [
    `A question that reads ${listEn(nounsEn(modes))} may carry ONE drawing, as "visual" on that question (never inside its text, never naming a textbook figure). A drawing outside these limits is dropped whole and the text stands alone:`,
    ...modes.map(m => MODE_LINES_EN[m]()),
    ...(nameLimits(modes, NAME_LIMITS_EN, "") === ""
      ? []
      : [`A name (a row, a point, a category, a series or a sector) is 1 to its drawing's limit in letters (${nameLimits(modes, NAME_LIMITS_EN, ", ")}; a longer name drops the drawing), Arabic or Latin as the lesson is, with single spaces between words; it has no digit, no operator, no punctuation, no vowel marks (harakat) and no standalone x, and the names of one drawing are all different. A name is never a number or a measure.`]),
    ...(modes.includes("pie") ? [PIE_RULE_EN] : []),
    ...(modes.includes("box") ? [BOX_RULE_EN] : []),
    ...(modes.includes("density-histogram") ? [DENSITY_RULE_EN] : []),
    ...(modes.includes("ogive") ? [OGIVE_RULE_EN] : []),
    'The drawing is shown to the student, who reads the answer from it. So the question text must never state the data or any number the student is meant to read off the drawing: ask "How many cars are there?", never "There are 4 cars, so how many ...". The text still says everything else the question needs (what is counted or compared, the unit, which categories). A student who cannot see the drawing needs the question read aloud.',
    'In an English paper the question text is English, while the names inside the drawing may be Arabic or Latin as the lesson is; when the answer is a name, say it is written as in the drawing.',
    `Your answer key must be a bare number the drawing determines (no unit, no words; a decimal written like "23.5"). ${modes.map(m => KEY_EN[m]()).join(" ")} Any other number drops the drawing and keeps the question; a key that is a word or a name (the category with the most) is not judged.`,
    "Examples:",
    ...modes.map(m => MORE_CHART_EXAMPLES[m]),
  ].join("\n");
}

export function chartMoreFormatAr(modes: readonly MoreChartMode[]): string {
  return [
    `يجوز أن يحمل سؤالٌ يقرأ ${listAr(nounsAr(modes))} رسمًا واحدًا في الحقل "visual" لذلك السؤال (لا داخل نصه، ولا يشير إلى شكل في الكتاب). والرسم الذي يتجاوز هذه الحدود يُحذف كاملًا فيبقى النص وحده:`,
    ...modes.map(m => MODE_LINES_AR[m]()),
    ...(nameLimits(modes, NAME_LIMITS_AR, "") === ""
      ? []
      : [`الاسم (لصف أو نقطة أو فئة أو سلسلة أو قطاع) من 1 إلى حدّ رسمه من الأحرف (${nameLimits(modes, NAME_LIMITS_AR, "، ")}؛ والاسم الأطول يُحذف به الرسم)، بأحرف عربية أو لاتينية بحسب الدرس تفصل بين كلماته مسافة واحدة؛ ولا يحتوي رقمًا ولا رمز عملية ولا علامة ترقيم ولا الحرف x منفردًا، وهو بلا حركات (تشكيل)، ولا يتكرر اسم في الرسم الواحد. والاسم ليس عددًا ولا مقدارًا أبدًا.`]),
    ...(modes.includes("pie") ? [PIE_RULE_AR] : []),
    ...(modes.includes("box") ? [BOX_RULE_AR] : []),
    ...(modes.includes("density-histogram") ? [DENSITY_RULE_AR] : []),
    ...(modes.includes("ogive") ? [OGIVE_RULE_AR] : []),
    'الرسم يُعرض على الطالب وهو يقرأ الإجابة منه. لذلك يجب ألّا يذكر نص السؤال البيانات ولا أي عدد يُراد من الطالب أن يقرأه من الرسم: اسأل «كم عدد السيارات؟» ولا تكتب «السيارات ٤ فكم…». ويذكر النص كل ما سوى ذلك مما يلزم السؤال (ما الذي يُعدّ أو يُقارن، والوحدة، وأي الفئات). والطالب الذي لا يرى الرسم يحتاج أن يُقرأ له السؤال.',
    'في ورقة بالإنجليزية يكون نص السؤال بالإنجليزية، وتبقى الأسماء داخل الرسم عربية أو لاتينية بحسب الدرس؛ وإذا كانت الإجابة اسمًا فاذكر أنها تُكتب كما في الرسم.',
    `ويجب أن يكون مفتاح الإجابة عددًا مجردًا يحدده الرسم (بلا وحدة ولا كلمات، والكسر العشري يُكتب هكذا "23.5"). ${modes.map(m => KEY_AR[m]()).join(" ")} وأي عدد آخر يُحذف به الرسم ويبقى السؤال؛ والمفتاح الذي هو كلمة أو اسم (الفئة الأكثر) لا يُحكم عليه.`,
    "أمثلة:",
    ...modes.map(m => MORE_CHART_EXAMPLES[m]),
  ].join("\n");
}
