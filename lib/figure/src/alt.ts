import { isPictureFigure, pictureAlt } from './pictures.ts';
import type { FigureSide } from './answerView.ts';
import type { ChartFigure, CountersFigure, Figure, Len, NumberLineFigure, ShapeFigure, TrianglesFigure } from './types.ts';

/** Maths is Latin `x` everywhere; «س» appears only when it is shown in Arabic. */
const show = (expr: string, lang: 'ar' | 'en'): string =>
  lang === 'ar' ? expr.replace(/(?<![A-Za-z])x(?![A-Za-z])/g, 'س') : expr;

const pt = (p: [number, number]) => `(${p[0]}, ${p[1]})`;

const UNIT_WORD = { ar: { cm: 'سم', m: 'م' }, en: { cm: 'cm', m: 'm' } } as const;

/** What a shape's alt says about one length: the value only for a given, only the letter for an unknown, nothing for a hidden one. */
function lenPhrase(name: string, len: Len, unit: 'cm' | 'm', lang: 'ar' | 'en'): string | null {
  if (len.show === 'given') return lang === 'ar' ? `${name} ${len.value} ${UNIT_WORD.ar[unit]}` : `${name} ${len.value} ${UNIT_WORD.en[unit]}`;
  if (len.show === 'none') return null;
  const l = len.letter === '?' ? (lang === 'ar' ? '؟' : '?') : show(len.letter ?? '?', lang);
  return lang === 'ar' ? `${name} مجهول ويُرمز له بـ ${l}` : `${name} is unknown and marked ${l}`;
}

function shapeAlt(f: ShapeFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  const parts: (string | null)[] = [];
  let title: string;
  if (f.shape === 'rectangle') {
    title = ar ? 'مستطيل' : 'Rectangle';
    parts.push(lenPhrase(ar ? 'الضلع الأفقي' : 'width', f.w, f.unit, lang), lenPhrase(ar ? 'الضلع الرأسي' : 'height', f.h, f.unit, lang));
  } else if (f.shape === 'triangle') {
    title = ar ? 'مثلث' : 'Triangle';
    parts.push(lenPhrase(ar ? 'القاعدة' : 'base', f.base, f.unit, lang), lenPhrase(ar ? 'الارتفاع' : 'height', f.height, f.unit, lang));
  } else if (f.shape === 'right-triangle') {
    title = ar ? 'مثلث قائم الزاوية' : 'Right triangle';
    parts.push(lenPhrase(ar ? 'الضلع القائم الأفقي' : 'horizontal leg', f.a, f.unit, lang), lenPhrase(ar ? 'الضلع القائم الرأسي' : 'vertical leg', f.b, f.unit, lang), lenPhrase(ar ? 'الوتر' : 'hypotenuse', f.c, f.unit, lang));
  } else {
    title = ar ? 'دائرة' : 'Circle';
    if (f.center) title += ar ? ` مركزها ${f.center}` : ` with centre ${f.center}`;
    parts.push(lenPhrase(f.measure === 'radius' ? (ar ? 'نصف القطر' : 'radius') : ar ? 'القطر' : 'diameter', f.len, f.unit, lang));
  }
  if (f.shape !== 'circle' && f.vertices) title += ar ? ` رؤوسه ${f.vertices.join('، ')}` : ` with vertices ${f.vertices.join(', ')}`;
  const body = parts.filter((p): p is string => p !== null);
  if (body.length === 0) return title;
  return ar ? `${title}: ${body.join('، ')}` : `${title}: ${body.join(', ')}`;
}

/**
 * A triangles figure's alt: each triangle by its vertices, what is printed at its corners and sides, and which sides and
 * corners are marked equal. An unknown angle is said to be unknown and named by its letter; its measure is never said.
 */
function trianglesAlt(f: TrianglesFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  const unit = UNIT_WORD[lang][f.unit ?? 'cm'];
  const each = f.triangles.map(t => {
    const [a, b, c] = t.vertices;
    const v = [a, b, c];
    const parts: string[] = [];
    (['a', 'b', 'c'] as const).forEach((k, i) => {
      const m = t.angles?.[k];
      if (!m) return;
      if (m.right) parts.push(ar ? `الزاوية ${v[i]} قائمة` : `angle ${v[i]} is a right angle`);
      else if (m.given !== undefined) parts.push(ar ? `الزاوية ${v[i]} قياسها ${num(m.given, lang)}°` : `angle ${v[i]} measures ${m.given}°`);
      else if (m.unknown !== undefined) {
        const u = m.unknown === '?' ? (ar ? '؟' : '?') : show(m.unknown, lang);
        parts.push(ar ? `الزاوية ${v[i]} مجهولة ويُرمز لها بـ ${u}` : `angle ${v[i]} is unknown and marked ${u}`);
      }
    });
    const ends: Record<'ab' | 'bc' | 'ca', string> = { ab: `${a}${b}`, bc: `${b}${c}`, ca: `${c}${a}` };
    (['ab', 'bc', 'ca'] as const).forEach(k => {
      const m = t.sides?.[k];
      if (m?.given !== undefined) parts.push(ar ? `الضلع ${ends[k]} طوله ${num(m.given, lang)} ${unit}` : `side ${ends[k]} is ${m.given} ${unit}`);
    });
    // Equal marks, grouped by count.
    const eq = (label: (k: string) => string, marks: [string, number | undefined][]) => {
      const byCount = new Map<number, string[]>();
      for (const [k, n] of marks) if (n !== undefined) byCount.set(n, [...(byCount.get(n) ?? []), label(k)]);
      for (const names of byCount.values()) {
        if (names.length > 1) parts.push(ar ? `${names.join(' و')} متساوية` : `${names.join(' and ')} are marked equal`);
      }
    };
    eq(k => (ar ? `الضلع ${ends[k as 'ab']}` : `side ${ends[k as 'ab']}`), (['ab', 'bc', 'ca'] as const).map(k => [k, t.sides?.[k]?.ticks]));
    eq(k => (ar ? `الزاوية ${v['abc'.indexOf(k)]}` : `angle ${v['abc'.indexOf(k)]}`), (['a', 'b', 'c'] as const).map(k => [k, t.angles?.[k]?.arcs]));
    const name = `${a}${b}${c}`;
    const head = ar ? `المثلث ${name}` : `triangle ${name}`;
    return parts.length > 0 ? `${head}: ${parts.join(ar ? '، ' : ', ')}` : head;
  });
  return ar ? `رسم ${f.triangles.length === 1 ? 'مثلث' : 'مثلثين'}: ${each.join('؛ ')}` : `Drawing of ${f.triangles.length === 1 ? 'a triangle' : 'two triangles'}: ${each.join('; ')}`;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/** A number as the alt text says it: Arabic-Indic in Arabic, Latin in English. No bidi isolate — a screen reader does not need one. */
const num = (v: number, lang: 'ar' | 'en'): string => (lang === 'ar' ? String(v).replace(/[0-9]/g, d => AR_DIGITS[Number(d)]!) : String(v));
/**
 * A number line's alt: the range, the given points, that there are jumps and which way, and that an unknown point exists.
 * It NEVER states how many jumps there are (not in digits, not in words, not by singular or dual): for «how many jumps?» that is the answer.
 * The unknown's value is never said (the gate keeps it off both ends, so the range cannot say it either).
 */
function numberLineAlt(f: NumberLineFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  const given = (f.points ?? []).filter(p => p.show === 'given').map(p => num(p.at, lang));
  const parts: string[] = [];
  if (given.length > 0) {
    const list = given.join(ar ? ' و' : ' and ');
    parts.push(ar ? `${given.length === 1 ? 'نقطة معلومة' : 'نقاط معلومة'} عند ${list}` : `${given.length === 1 ? 'a given point' : 'given points'} at ${list}`);
  }
  if (f.jumps) {
    const up = f.jumps[0]!.to > f.jumps[0]!.from;
    // One neutral plural for one jump or ten, so neither the number nor the grammar gives the count away.
    parts.push(ar ? `قفزات ${up ? 'نحو الأعداد الأكبر' : 'نحو الأعداد الأصغر'}` : `jumps towards ${up ? 'larger' : 'smaller'} numbers`);
  }
  if ((f.points ?? []).some(p => p.show === 'unknown')) parts.push(ar ? 'نقطة مجهولة' : 'an unknown point');
  const head = ar ? `خط أعداد من ${num(f.from, lang)} إلى ${num(f.to, lang)}` : `Number line from ${f.from} to ${f.to}`;
  if (parts.length === 0) return head;
  return ar ? `${head}، عليه ${parts.join('، و')}` : `${head}, with ${parts.slice(0, -1).join(', ')}${parts.length > 1 ? ', and ' : ''}${parts[parts.length - 1]}`;
}

const COUNTER_SHAPE = { circle: { ar: 'الدوائر', en: 'circles' }, square: { ar: 'المربعات', en: 'squares' }, star: { ar: 'النجوم', en: 'stars' } } as const;
/**
 * A counters figure's alt names what is drawn and NEVER how many: the count is the question's data (for «how many?»
 * it is the answer). So no digit and no number word, and nothing whose grammar changes with the count: one plural
 * for one rod or nine, «مجموعات» for one group or four, and «some … may be crossed out» whether or not any is. The
 * cost is that a reader who cannot see the figure needs the question read aloud.
 */
function countersAlt(f: CountersFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  if (f.mode === 'base-ten' && f.hundreds) return ar ? 'عدد ممثل بألواح المئات وأعمدة العشرات ومكعبات الآحاد' : 'Number shown with flats for hundreds, rods for tens and cubes for ones';
  if (f.mode === 'base-ten') return ar ? 'عدد ممثل بأعمدة العشرات ومكعبات الآحاد' : 'Number shown with rods for tens and cubes for ones';
  if (f.mode === 'ten-frame') return ar ? 'إطار عدّ من خانات ممتلئة أو فارغة' : 'Counting frame of cells, filled or empty';
  const shape = COUNTER_SHAPE[f.shape][lang];
  return ar ? `مجموعات من ${shape}، وقد يُشطب بعضها` : `Groups of ${shape}, some of which may be crossed out`;
}

const CHART_SYMBOL = { star: { ar: 'نجمة', en: 'star' }, circle: { ar: 'دائرة', en: 'circle' }, square: { ar: 'مربع', en: 'square' } } as const;
/**
 * A chart's alt names what it is, the categories, and the scale or key — the numbers the chart itself prints — and NEVER a
 * value or a count: for «how many?» that is the answer. So the categories are listed without how many there are, a bar's
 * scale is its step and a picture graph's key is what one symbol stands for, a dot plot's is its axis range and a
 * stem-and-leaf plot's the number of stems, and nothing else carries a digit. A tally chart has no scale and so no digit at
 * all; a line graph states its step like a bar chart and a double bar graph its step and its legend (the two series names).
 * A pie states its names, which sector is unknown and the total its caption prints (a given), never a share; a histogram its span and step, a box plot its tick, an ogive its axis and step, a density histogram its axis span and density step.
 * The cost is that a reader who cannot see the figure needs the question read aloud.
 */
function chartAlt(f: ChartFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  // A dot plot states its axis (the numbers it is read against) and a stem-and-leaf plot how many stems it has, as its header
  // does; neither says a dot count, a leaf, or a datum.
  if (f.mode === 'dot') return ar ? `مخطط نقاط على خط أعداد من ${num(f.from, lang)} إلى ${num(f.to, lang)}` : `Dot plot on a number line from ${f.from} to ${f.to}`;
  if (f.mode === 'stem-leaf') return ar ? `مخطط الساق والورقة؛ عدد السيقان ${num(f.rows.length, lang)}` : `Stem-and-leaf plot; the number of stems is ${f.rows.length}`;
  // A histogram states the span of its classes (from the first lower bound to the last upper one) and its vertical scale, never a count,
  // the number of classes or their width; a box plot states only how its axis is marked, never its ends (an end can be a mark).
  if (f.mode === 'histogram') {
    const last = f.from + f.counts.length * f.width - 1;
    return ar
      ? `مدرج تكراري للفئات من ${num(f.from, lang)} إلى ${num(last, lang)}. تدريج المحور الرأسي ${num(f.step, lang)}`
      : `Histogram of the classes from ${f.from} to ${last}. The vertical scale goes up in steps of ${f.step}`;
  }
  // A cumulative frequency curve states its axis (the first lower and the last upper boundary) and its vertical scale, never a
  // cumulative value, a class frequency or the number of classes.
  if (f.mode === 'ogive') {
    const end = f.from + f.cum.length * f.width;
    return ar
      ? `منحنى تكراري تراكمي على محور من ${num(f.from, lang)} إلى ${num(end, lang)}. تدريج المحور الرأسي ${num(f.step, lang)}`
      : `Cumulative frequency curve on an axis from ${f.from} to ${end}. The vertical scale goes up in steps of ${f.step}`;
  }
  // A density histogram says it draws frequency density over unequal classes, its axis span and its density scale; never a density,
  // a frequency, an edge in between or the number of classes.
  if (f.mode === 'density-histogram') {
    const a = f.edges[0]!;
    const b = f.edges[f.edges.length - 1]!;
    return ar
      ? `مدرج تكراري بالكثافة التكرارية لفئات غير متساوية الطول على محور من ${num(a, lang)} إلى ${num(b, lang)}. تدريج الكثافة ${num(f.step, lang)}`
      : `Frequency density histogram of unequal classes on an axis from ${a} to ${b}. The density scale goes up in steps of ${f.step}`;
  }
  if (f.mode === 'box') return ar ? `مخطط الصندوق والعارضتين على محور تدريجه ${num(f.tick, lang)}` : `Box-and-whisker plot on an axis marked in steps of ${f.tick}`;
  const names = f.items.map(i => i.name).join(ar ? '، ' : ', ');
  // A pie names its sectors, which one is unknown, and its printed total (a given the caption prints: «المجموع ٧٢», not an answer); it
  // states no share and no count (a share is the answer to «what is it?»).
  if (f.mode === 'pie') {
    const unknown = f.unknown === undefined ? null : f.items[f.unknown]?.name;
    const head = ar ? `مخطط دائري للقطاعات: ${names}` : `Pie chart of the sectors: ${names}`;
    const parts = [head];
    if (unknown) parts.push(ar ? `القطاع المجهول: ${unknown}` : `The unknown sector is ${unknown}`);
    if (f.total !== undefined) parts.push(ar ? `المجموع ${num(f.total, lang)}` : `Total ${f.total}`);
    return parts.join('. ');
  }
  if (f.mode === 'tally') return ar ? `تمثيل بجدول الإشارات للفئات: ${names}` : `Tally chart of the categories: ${names}`;
  if (f.mode === 'line') return ar ? `تمثيل بالخطوط للفئات: ${names}. تدريج الخط ${num(f.step, lang)}` : `Line graph of the categories: ${names}. The scale goes up in steps of ${num(f.step, lang)}`;
  if (f.mode === 'double-bar') {
    const [a, b] = f.series;
    return ar
      ? `تمثيل بالأعمدة المزدوجة للفئات: ${names}. مفتاح الرسم: ${a} و${b}. تدريج الأعمدة ${num(f.step, lang)}`
      : `Double bar graph of the categories: ${names}. The key: ${a} and ${b}. The scale goes up in steps of ${num(f.step, lang)}`;
  }
  if (f.mode === 'bar') return ar ? `تمثيل بالأعمدة للفئات: ${names}. تدريج الأعمدة ${num(f.step, lang)}` : `Bar chart of the categories: ${names}. The scale goes up in steps of ${num(f.step, lang)}`;
  const sym = CHART_SYMBOL[f.symbol][lang];
  // The verb agrees with the noun: «مربع» is masculine, «نجمة» and «دائرة» are feminine.
  const verb = f.symbol === 'square' ? 'يمثل' : 'تمثل';
  return ar ? `تمثيل بالصور للفئات: ${names}. كل ${sym} ${verb} ${num(f.each, lang)}` : `Picture graph of the categories: ${names}. Each ${sym} stands for ${num(f.each, lang)}`;
}

/**
 * A hundred chart's alt names what is drawn and NEVER a number: the blank cell's number is the answer, and even the range the
 * window runs over («from 41 to 50») would hand it over when a blank is an end cell. One neutral sentence whether or not
 * anything is blank or shaded, so neither the grammar nor a digit gives a count away. The cost is that a reader who cannot
 * see the figure needs the question read aloud.
 */
function hundredChartAlt(lang: 'ar' | 'en'): string {
  return lang === 'ar' ? 'لوحة أعداد في صفوف من عشرة، وقد تكون بعض خاناتها فارغة أو ملوّنة' : 'Number chart in rows of ten, in which some cells may be blank or highlighted';
}

const TRIANGLE_POS = {
  ar: { top: 'العليا', left: 'السفلية اليسرى', right: 'السفلية اليمنى' },
  en: { top: 'top', left: 'bottom-left', right: 'bottom-right' },
} as const;

/**
 * A fact triangle's alt names the operation, the two corners that are PRINTED with their numbers, and which corner is empty,
 * and never the empty corner's number (it is the answer). The given numbers are in the stem of no question (the figure is the
 * data), so a reader who cannot see the drawing needs them here.
 */
function factTriangleAlt(f: Extract<Figure, { kind: 'fact-triangle' }>, lang: 'ar' | 'en'): string {
  const pos = TRIANGLE_POS[lang];
  const given = (['top', 'left', 'right'] as const).filter(c => c !== f.hidden);
  const op = f.op === 'mul' ? (lang === 'ar' ? 'للضرب' : 'for multiplication') : lang === 'ar' ? 'للجمع' : 'for addition';
  const printed = given.map(c => (lang === 'ar' ? `الزاوية ${pos[c]} فيها ${num(f[c], lang)}` : `the ${pos[c]} corner holds ${num(f[c], lang)}`));
  return lang === 'ar'
    ? `مثلث حقائق ${op}: ${printed.join('، ')}، والزاوية ${pos[f.hidden]} فارغة`
    : `A fact triangle ${op}: ${printed.join(', ')}, and the ${pos[f.hidden]} corner is empty`;
}

/** The key's copy of a hundred chart: the blank cells are named, because on the teacher's page they ARE the answer. */
function hundredChartAnswerAlt(f: Extract<Figure, { kind: 'hundred-chart' }>, lang: 'ar' | 'en'): string {
  const filled = [...f.hidden].sort((a, b) => a - b).map(c => num(c, lang));
  return lang === 'ar'
    ? `لوحة أعداد في صفوف من عشرة، وقد كُتبت الأعداد في الخانات التي كانت فارغة: ${filled.join(' و')}`
    : `Number chart in rows of ten, with the blank cells filled in: ${filled.join(', ')}`;
}

/** The key's copy of a fact triangle: the corner that was empty now holds its number. */
function factTriangleAnswerAlt(f: Extract<Figure, { kind: 'fact-triangle' }>, lang: 'ar' | 'en'): string {
  const pos = TRIANGLE_POS[lang];
  const op = f.op === 'mul' ? (lang === 'ar' ? 'للضرب' : 'for multiplication') : lang === 'ar' ? 'للجمع' : 'for addition';
  const corners = (['top', 'left', 'right'] as const).map(c => (lang === 'ar' ? `الزاوية ${pos[c]} فيها ${num(f[c], lang)}` : `the ${pos[c]} corner holds ${num(f[c], lang)}`));
  return lang === 'ar'
    ? `مثلث حقائق ${op}: ${corners.join('، ')}، والزاوية ${pos[f.hidden]} هي المطلوبة`
    : `A fact triangle ${op}: ${corners.join(', ')}, the ${pos[f.hidden]} corner being the one asked`;
}

/**
 * A text alternative generated from the spec, for screen readers. `side` is only ever `'answer'` for the teacher's key
 * (`hasAnswerView`); every other figure, and every question view, says what `figureAltText(figure, lang)` always said.
 */
export function figureAltText(figure: Figure, lang: 'ar' | 'en', side: FigureSide = 'question'): string {
  if (side === 'answer' && figure.kind === 'hundred-chart' && figure.hidden.length > 0) return hundredChartAnswerAlt(figure, lang);
  if (side === 'answer' && figure.kind === 'fact-triangle') return factTriangleAnswerAlt(figure, lang);
  if (figure.kind === 'shape') return shapeAlt(figure, lang);
  if (figure.kind === 'triangles') return trianglesAlt(figure, lang);
  if (figure.kind === 'number-line') return numberLineAlt(figure, lang);
  if (figure.kind === 'counters') return countersAlt(figure, lang);
  if (figure.kind === 'chart') return chartAlt(figure, lang);
  if (figure.kind === 'hundred-chart') return hundredChartAlt(lang);
  if (figure.kind === 'fact-triangle') return factTriangleAlt(figure, lang);
  if (isPictureFigure(figure)) return pictureAlt(figure, lang);
  if (figure.kind === 'angles') {
    const name = (i: number) => {
      const l = figure.rays[i]?.label;
      return lang === 'ar' ? (l ? `الشعاع ${l}` : `الشعاع ${i + 1}`) : l ? `ray ${l}` : `ray ${i + 1}`;
    };
    const where = figure.vertex ?? (lang === 'ar' ? 'نقطة' : 'a point');
    if (figure.arcs.length === 0) {
      // A blank: the vertex and its one ray, nothing measured.
      return lang === 'ar' ? `رأس زاوية ${figure.vertex ?? ''} ويخرج منه ${name(0)}`.replace('  ', ' ') : `Angle vertex ${figure.vertex ?? ''} with ${name(0)} drawn from it`.replace('  ', ' ');
    }
    const parts = figure.arcs.map(a => {
      const between = lang === 'ar' ? `الزاوية بين ${name(a.from)} و${name(a.to)}` : `the angle between ${name(a.from)} and ${name(a.to)}`;
      if (a.right) return lang === 'ar' ? `${between} قائمة` : `${between} is a right angle`;
      if (a.given !== undefined) return lang === 'ar' ? `${between} قياسها ${a.given}°` : `${between} measures ${a.given}°`;
      if (a.expr !== undefined) {
        const e = show(a.expr, lang);
        return lang === 'ar' ? `${between} قياسها (${e})°` : `${between} measures (${e})°`;
      }
      const u = a.unknown === '?' ? (lang === 'ar' ? '؟' : '?') : show(a.unknown ?? '?', lang);
      return lang === 'ar' ? `${between} مجهولة ويُرمز لها بـ ${u}` : `${between} is unknown and marked ${u}`;
    });
    return lang === 'ar'
      ? `رسم زوايا عند ${where}: ${parts.join('؛ ')}`
      : `Angles at ${where}: ${parts.join('; ')}`;
  }
  if (figure.kind === 'function-graph') {
    const list = figure.functions.map(f => `${f.label ? `${f.label}: ` : ''}${show(f.expr, lang)}`).join(lang === 'ar' ? '، ' : ', ');
    return lang === 'ar' ? `رسم بياني للاقتران: ${list}` : `Graph of: ${list}`;
  }
  const list = figure.vectors
    .map(v => (lang === 'ar'
      ? `${v.label ? `المتجه ${v.label}` : 'متجه'} من ${pt(v.from)} إلى ${pt(v.to)}`
      : `${v.label ? `vector ${v.label}` : 'vector'} from ${pt(v.from)} to ${pt(v.to)}`))
    .join(lang === 'ar' ? '؛ ' : '; ');
  return lang === 'ar' ? `رسم متجهات على المستوى الإحداثي: ${list}` : `Vectors on the coordinate plane: ${list}`;
}
