import type { Figure } from './types.ts';

/** Maths is Latin `x` everywhere; «س» appears only when it is shown in Arabic. */
const show = (expr: string, lang: 'ar' | 'en'): string =>
  lang === 'ar' ? expr.replace(/(?<![A-Za-z])x(?![A-Za-z])/g, 'س') : expr;

const pt = (p: [number, number]) => `(${p[0]}, ${p[1]})`;

/** A text alternative generated from the spec, for screen readers. */
export function figureAltText(figure: Figure, lang: 'ar' | 'en'): string {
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
