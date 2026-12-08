import type { Figure, Len, NumberLineFigure, ShapeFigure } from './types.ts';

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

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/** A number as the alt text says it: Arabic-Indic in Arabic, Latin in English. No bidi isolate — a screen reader does not need one. */
const num = (v: number, lang: 'ar' | 'en'): string => (lang === 'ar' ? String(v).replace(/[0-9]/g, d => AR_DIGITS[Number(d)]!) : String(v));
/** The number of jumps is said in WORDS (never a digit run), so it can never read as the value of a point on the line. */
const JUMP_COUNT = {
  ar: ['قفزة واحدة', 'قفزتان', 'ثلاث قفزات', 'أربع قفزات', 'خمس قفزات', 'ست قفزات', 'سبع قفزات', 'ثماني قفزات', 'تسع قفزات', 'عشر قفزات'],
  en: ['one jump', 'two jumps', 'three jumps', 'four jumps', 'five jumps', 'six jumps', 'seven jumps', 'eight jumps', 'nine jumps', 'ten jumps'],
} as const;

/**
 * A number line's alt: the range, the given points, how many jumps and which way, and that an unknown point exists.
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
    const count = JUMP_COUNT[lang][f.jumps.length - 1]!;
    parts.push(ar ? `${count} ${up ? 'نحو الأعداد الأكبر' : 'نحو الأعداد الأصغر'}` : `${count} towards ${up ? 'larger' : 'smaller'} numbers`);
  }
  if ((f.points ?? []).some(p => p.show === 'unknown')) parts.push(ar ? 'نقطة مجهولة' : 'an unknown point');
  const head = ar ? `خط أعداد من ${num(f.from, lang)} إلى ${num(f.to, lang)}` : `Number line from ${f.from} to ${f.to}`;
  if (parts.length === 0) return head;
  return ar ? `${head}، عليه ${parts.join('، و')}` : `${head}, with ${parts.slice(0, -1).join(', ')}${parts.length > 1 ? ', and ' : ''}${parts[parts.length - 1]}`;
}

/** A text alternative generated from the spec, for screen readers. */
export function figureAltText(figure: Figure, lang: 'ar' | 'en'): string {
  if (figure.kind === 'shape') return shapeAlt(figure, lang);
  if (figure.kind === 'number-line') return numberLineAlt(figure, lang);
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
