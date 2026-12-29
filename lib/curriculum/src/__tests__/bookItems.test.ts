/**
 * Book items: the committed data's invariants, and the reader.
 *
 * These read the REAL committed JSON and the real exercise index. The data is a
 * script's output, so a fixture would agree with itself while the books did not.
 *
 * Run: node --experimental-strip-types --test src/__tests__/bookItems.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LESSONS } from '../catalog.ts';
import { G10_SOURCES } from '../sources.ts';
import { usePolicy } from '../bank.ts';
import {
  SERVED_STATUSES,
  bookCitation,
  bookItemsForLesson,
  bookStatusLabel,
  displayMath,
  takeBookItem,
  type BookItem,
} from '../bookItems.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => JSON.parse(readFileSync(join(HERE, rel), 'utf8'));
const SOURCES = ['math-s1-exercise-book', 'math-s2-exercise-book', 'math-s1-teacher-guide', 'math-s2-student-book'];
const items: BookItem[] = SOURCES.flatMap(id => read(`../data/book-items/${id}.json`).items);
const report = read('../data/book-items/report.json') as {
  counts: Record<string, number>;
  unmatchedPrinted: string[];
  notes: Record<string, string>;
  quarantined: { id: string; reason: string }[];
};
const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
/** The one Arabic answer the data may hold: what the guide prints for a system with no real solution. */
const NO_SOLUTION = 'لا يوجد حل';
/** The max/min family's labels (`EXTREMA_*_AR` in scripts/extract_book_items.py). Keep the two in step. */
const EXTREMA_PHRASES = new Set([
  'قيمة عظمى محلية:',
  'قيمة صغرى محلية:',
  'لا توجد قيمة عظمى محلية',
  'لا توجد قيمة صغرى محلية',
  'لا توجد قيم عظمى أو صغرى محلية',
]);
/** A sequence's class (`SEQ_LABELS` in scripts/extract_book_items.py), the other Arabic a key may hold. */
const SEQUENCE_CLASSES = new Set(['خطية', 'تربيعية', 'تكعيبية']);
/** Lesson 5.1's labels (`POLY_LABELS` in scripts/extract_book_items.py), each a whole key line. */
const POLY_LABELS = new Set(['الصورة القياسية:', 'المعامل الرئيس:', 'الدرجة:', 'الحد الثابت:', 'ليس كثير حدود']);
/** Lesson 5.2's labels (`DIVISION_LABELS`, `DOMAIN_ALL_AR` in scripts/extract_book_items.py), each a whole key line. */
const RATIONAL_LABELS = new Set(['ناتج القسمة:', 'الباقي:', 'جميع الأعداد الحقيقية']);
/** Lesson 7.3's verdict (`PERP_LABELS` in scripts/extract_book_items.py): item 10's two whole-line labels. */
const PERP_LABELS = new Set(['متعامدان', 'غير متعامدين']);

/**
 * The extractor's `flat` (scripts/extract_book_items.py): the fraction bar becomes a gap and
 * every gap goes EXCEPT one between two digits. The text layer splits `-11/3` into «- 11» over
 * «3», so both spellings meet at `-11 3`, while `12` and `1/2` stay apart (deleting the bar made
 * `(12, 3)` equal `(1/2, 3)`). Keep the two in step.
 */
const flat = (s: string) => s.replace(/\//g, ' ').replace(/\s+/g, ' ').replace(/(?<![0-9])\s+|\s+(?![0-9])/g, '');
/** A list of `(a,b)` points as a sorted set; the book prints its points in its own order. */
const points = (s: string): string[] | null => {
  const f = flat(s);
  const pts = f.match(/\([^()]*\)/g) ?? [];
  return pts.length > 0 && pts.join(',') === f ? [...pts].sort() : null;
};
/**
 * A printed or computed derivative, `g '(x) = 27x8 )15` or `g'(x) = 27x^8`, as its name and
 * its polynomial's coefficients by power, or null when it is not one. Written separately from
 * the extractor's SymPy check on purpose: the guide prints the terms in its own order
 * (`-2 + 2x` for `2x - 2`) and drops the `^` (`27x8`, or `8x 7` with a gap), so only a
 * comparison of coefficients can tell agreement from a misreading. It reads polynomials with
 * integer or decimal coefficients (`1.5x 2`, p.69 item 16) and nothing else.
 */
const derivative = (s: string): { name: string; terms: string; label: number | null } | null => {
  const m = /^([a-z])\s*'\s*\(x\)\s*=\s*(.+?)(?:\s*\)\s*(\d{1,2}))?$/.exec(s.trim());
  if (!m) return null;
  const coef = new Map<number, number>();
  const body = m[2]!.replace(/x\s*\^?\s*(\d+)/g, 'x^$1').replace(/\s+/g, '');
  const pieces = body.match(/[+-]?[^+-]+/g) ?? [];
  if (pieces.join('') !== body) return null; // a lone or doubled sign: a cut-off or misread entry
  for (const term of pieces) {
    const t = /^([+-]?)(\d*(?:\.\d+)?)(x(?:\^(\d+))?)?$/.exec(term);
    if (!t || (t[2] === '' && !t[3])) return null;
    const power = t[3] ? Number(t[4] ?? 1) : 0;
    const value = (t[1] === '-' ? -1 : 1) * (t[2] === '' ? 1 : Number(t[2]));
    coef.set(power, (coef.get(power) ?? 0) + value);
  }
  const terms = [...coef].filter(([, c]) => c !== 0).sort(([a], [b]) => a - b).map(([p, c]) => `${c}x^${p}`).join(' ');
  return { name: m[1]!, terms, label: m[3] === undefined ? null : Number(m[3]) };
};
/** An exact rational as «p/q» in lowest terms: «2.5» and «5/2» meet; «1.296» never meets 35/27. */
const rational = (s: string): string | null => {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:\/(\d+))?$/.exec(s.replace(/\s+/g, ''));
  if (!m || (m[3] && m[4])) return null;
  let p = BigInt(m[2]! + (m[3] ?? '')) * (m[1] ? -1n : 1n);
  let q = m[3] ? 10n ** BigInt(m[3].length) : BigInt(m[4] ?? '1');
  const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
  const g = gcd(p, q);
  return `${p / g}/${q / g}`;
};
/**
 * A max/min answer as a sorted list of «kind x y», or null. Reads both the computed key (the
 * extractor's fixed labels, then `f(a) = v` lines) and the guide's printed line
 * («: صغرى.(2.5, -0.25) )22», «لا توجد قيم عظمى وقيم صغرى. )20»). Exact rationals only, so a
 * rounded or surd value never matches. Written apart from the extractor on purpose.
 */
const extrema = (s: string): { points: string[]; label: number | null } | null => {
  const label = /\)\s*(\d{1,2})\s*$/.exec(s);
  const body = label ? s.slice(0, label.index) : s;
  if (body.replace(/[.:\s]/g, '') === 'لاتوجدقيمعظمىوقيمصغرى' || body === 'لا توجد قيم عظمى أو صغرى محلية') {
    return { points: [], label: label ? Number(label[1]) : null };
  }
  const points: string[] = [];
  if (label) {
    // the guide's line: whole «kind (x, y)» points and punctuation, nothing else
    const re = /(عظمى|صغرى)\s*\.?\s*\(([^()]*)\)/g;
    if (body.replace(re, '').replace(/[.:\s،]/g, '') !== '') return null;
    for (const [, kind, pair] of body.matchAll(re)) {
      const [x, y, more] = pair!.split(',').map(t => rational(t!));
      if (!x || !y || more !== undefined) return null;
      points.push(`${kind === 'عظمى' ? 'max' : 'min'} ${x} ${y}`);
    }
    return points.length ? { points: points.sort(), label: Number(label[1]) } : null;
  }
  let kind: string | null = null;
  for (const line of s.split('\n')) {
    if (line === 'قيمة عظمى محلية:' || line === 'قيمة صغرى محلية:') kind = line.includes('عظمى') ? 'max' : 'min';
    else if (line === 'لا توجد قيمة عظمى محلية' || line === 'لا توجد قيمة صغرى محلية') kind = null;
    else {
      const m = /^[a-z]\((.+)\) = (.+)$/.exec(line);
      const x = m && rational(m[1]!);
      const y = m && rational(m[2]!);
      if (!kind || !x || !y) return null;
      points.push(`${kind} ${x} ${y}`);
    }
  }
  return { points: points.sort(), label: null };
};
/**
 * A word problem's answer, part by part: `v(2) = 4 m/s, t = 3 s` (computed, «, »-joined) or
 * `4 m/s | t = 3 s` (the printed entries the extractor matched, «|»-joined), each part
 * `[name =] value [unit]` with an exact value of the form (p/q)·√r. «√50» meets «5√2»;
 * «942.8» never meets 2000√2/3. A printed part may leave the name out, never the unit.
 */
const surd = (s: string): string | null => {
  const m = /^(-?)(\d+(?:\.\d+)?)?(?:√(\d+))?(?:\/(\d+))?$/.exec(s.replace(/\s+/g, ''));
  if (!m || (!m[2] && !m[3])) return null;
  const r0 = rational(`${m[1]}${m[2] ?? '1'}${m[4] ? `/${m[4]}` : ''}`);
  if (!r0) return null;
  let [p, q] = r0.split('/').map(BigInt) as [bigint, bigint];
  let r = BigInt(m[3] ?? '1');
  for (let k = 2n; k * k <= r; k++) while (r % (k * k) === 0n) { r /= k * k; p *= k; }
  const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
  const g = gcd(p, q);
  return `${p / g}/${q / g}√${r}`;
};
/**
 * Plain arithmetic in x and y (`9(x-1)`, `-98 + 147`), evaluated; null for anything else.
 * Test-only and fed only the committed data: the character class admits no names.
 */
const arith = (e: string, x = 0, y = 0): number | null => {
  if (!/^[\dxy+*/(). -]+$/.test(e)) return null;
  const js = e.replace(/(\d|\))\s*(?=[xy(])/g, '$1*').replace(/([xy])\s*(?=[\d(xy])/g, '$1*');
  try {
    const v = Function('x', 'y', `return (${js});`)(x, y) as unknown;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
};
/** A straight line in x and y, any arrangement, as its y at x = 0, 1, 2; null when it is not one. */
const line = (s: string): string | null => {
  const sides = s.split('=');
  if (sides.length !== 2 || !/x/.test(s) || !/y/.test(s) || /x\s+\d/.test(s)) return null;
  const f = (x: number, y: number) => {
    const l = arith(sides[0]!, x, y);
    const r = arith(sides[1]!, x, y);
    return l === null || r === null ? null : l - r;
  };
  const ys: number[] = [];
  for (const x of [0, 1, 2]) {
    const a = f(x, 0);
    const b = f(x, 1);
    if (a === null || b === null || b === a) return null;
    ys.push(-a / (b - a));
  }
  // linear in x too: equal steps
  if (Math.abs(ys[2]! - 2 * ys[1]! + ys[0]!) > 1e-9) return null;
  return `line ${ys.map(v => v.toFixed(9)).join(' ')}`;
};
const UNIT = /\s*(m\/s ?\^?2|m\/s|cm ?\^?3|m ?\^?2|m|s)$/;
const unitOf = (u: string | undefined) => {
  if (!u) return null;
  const k = u.replace(/[\s^]/g, '');
  return ({ 'm/s2': 'm/s^2', cm3: 'cm^3', m2: 'm^2' } as Record<string, string>)[k] ?? k;
};
const answerParts = (s: string, sep: RegExp) =>
  s.split(sep).map(raw => {
    const part = raw.trim();
    const asLine = line(part);
    if (asLine) return { name: 'y', value: asLine, unit: null };
    let steps = part.split('=').map(t => t.trim());
    if (steps.length > 2) {
      // a worked line, `v(10) = -98 + 147 = 49 m/s`: every middle step must equal the last value
      const last = steps[steps.length - 1]!.replace(UNIT, '');
      const want = arith(last);
      if (want === null || steps.slice(1, -1).some(mid => arith(mid) === null || Math.abs(arith(mid)! - want) > 1e-9)) {
        return null;
      }
      steps = [steps[0]!, steps[steps.length - 1]!];
    }
    const m = /^(?:([A-Za-z]'?(?:\([^()=]*\))?)\s*=\s*)?(.+?)$/.exec(steps.join(' = '));
    if (!m) return null;
    const unit = UNIT.exec(m[2]!);
    const value = surd(unit ? m[2]!.slice(0, unit.index) : m[2]!);
    return value ? { name: m[1] ?? null, value, unit: unitOf(unit?.[1]) } : null;
  });
const sameParts = (printed: string, computed: string) => {
  if (!printed.includes('|') && !UNIT.test(printed) && !/=/.test(printed)) return false;
  const p = answerParts(printed, /\s*\|\s*/);
  const c = answerParts(computed, /,\s+/);
  return p.length === c.length && p.every((pp, i) => {
    const cc = c[i];
    if (!pp || !cc || pp.value !== cc.value || (pp.name !== null && pp.name !== cc.name)) return false;
    // a printed part that names the answer may leave its unit out (`t = 2` for `t = 2 s`)
    return pp.unit === cc.unit || (pp.unit === null && pp.name !== null);
  });
};
/** A list of numbers, `0.5, 4, 13.5` or `0.5,4,13.5`, as exact rationals; null for anything else. */
const numberList = (s: string): string[] | null => {
  const parts = s.split(',').map(t => rational(t.trim()));
  return parts.length >= 3 && parts.every(Boolean) ? (parts as string[]) : null;
};
/**
 * A sequence's five terms with its class: the key `4, 5, 6, 7, 8` + a line `خطية`, or the guide's
 * `: خطية. 4,5,6,7,8`. Written apart from the extractor's reader.
 */
const classedTerms = (s: string): string | null => {
  const key = /^([^\n]+)\n(خطية|تربيعية|تكعيبية)$/.exec(s);
  const printed = /^:?\s*(خطية|تربيعية|تكعيبية)\s*\.\s*(.+)$/.exec(s);
  const [label, list] = key ? [key[2], key[1]] : printed ? [printed[1], printed[2]] : [null, null];
  const terms = list ? numberList(list) : null;
  return label && terms ? `${label} ${terms.join(' ')}` : null;
};
/**
 * A general term `T(n) = 0.5n2 - 3` (printed, its exponent flattened) or `T(n) = 0.5n^2 - 3`
 * (computed), as its coefficients by power; null for anything else.
 */
const generalTerm = (s: string): string | null => {
  const m = /^T\(n\)\s*=\s*(.+)$/.exec(s.trim());
  if (!m) return null;
  const body = m[1]!.replace(/n\s*\^?\s*(\d+)/g, 'n^$1').replace(/\s+/g, '');
  const pieces = body.match(/[+-]?[^+-]+/g) ?? [];
  if (pieces.join('') !== body) return null;
  const coef = new Map<number, string>();
  for (const term of pieces) {
    const t = /^([+-]?)(\d*(?:\.\d+)?)(n(?:\^(\d+))?)?$/.exec(term);
    if (!t || (t[2] === '' && !t[3])) return null;
    const value = rational(`${t[1] === '-' ? '-' : ''}${t[2] === '' ? '1' : t[2]}`);
    const power = t[3] ? Number(t[4] ?? 1) : 0;
    if (!value || coef.has(power)) return null;
    coef.set(power, value);
  }
  return [...coef].sort(([a], [b]) => a - b).map(([p, c]) => `${c}n^${p}`).join(' ');
};
/** A polynomial in `v` (`2x3 - 3` flattened, or `2x^3 - 3`) as coefficients by power; null for anything else. */
const polyIn = (body: string, v: string): string | null => {
  const flatExp = new RegExp(`${v}\\s*\\^?\\s*(\\d+)`, 'g');
  const b = body.replace(flatExp, `${v}^$1`).replace(/\s+/g, '');
  const pieces = b.match(/[+-]?[^+-]+/g) ?? [];
  if (pieces.join('') !== b) return null;
  const coef = new Map<number, string>();
  const term = new RegExp(`^([+-]?)(\\d*(?:\\.\\d+)?)(${v}(?:\\^(\\d+))?)?$`);
  for (const piece of pieces) {
    const t = term.exec(piece);
    if (!t || (t[2] === '' && !t[3])) return null;
    const value = rational(`${t[1] === '-' ? '-' : ''}${t[2] === '' ? '1' : t[2]}`);
    const power = t[3] ? Number(t[4] ?? 1) : 0;
    if (!value || coef.has(power)) return null;
    coef.set(power, value);
  }
  return [...coef].sort(([a], [c]) => a - c).map(([pw, c]) => `${c}${v}^${pw}`).join(' ');
};
/** A polyIn string's value at x (`5/1x^0 -3/1x^2` at 2 is -7). */
const polyAt = (p: string, x: number) =>
  p.split(' ').reduce((sum, term) => {
    const [c, pw] = term.split(/[a-z]\^/);
    const [a, b] = c!.split('/');
    return sum + (Number(a) / Number(b)) * x ** Number(pw);
  }, 0);
const COMPOSED = /^\(\s*([a-zA-Z](?:\s*◦\s*[a-zA-Z])+)\s*\)\s*\(\s*([^()]+?)\s*\)/;
/**
 * One of lesson 5.3's answers, as the guide prints it or the extractor keys it: a value
 * (`(f◦g)(4) = 9`, or a bare `9`), a rule (`(d◦c)(x) = 2x3 - 3`), a domain set (`{x|x ≠ -7, x ≠ -2}`)
 * or a composition named on its own (`(f◦g)(x)`, or the key's `h(x) = (f◦g)(x)`). Null for anything else.
 */
const composed = (s: string): string | null => {
  const t = s.trim();
  const set = /^\{\s*x\s*\|(.+)\}$/.exec(t);
  if (set) {
    const pts = set[1]!.split(',').map(p => /^\s*x\s*≠\s*(-?[\d./]+)\s*$/.exec(p)?.[1]).map(v => (v ? rational(v) : null));
    return pts.every(Boolean) ? `domain ${[...pts].sort().join(' ')}` : null;
  }
  if (rational(t)) return `value ${rational(t)}`;
  const named = /^h\(x\) = (.+)$/.exec(t);
  const m = COMPOSED.exec(named ? named[1]! : t);
  if (!m) return null;
  const name = `${m[1]!.replace(/\s+/g, '')}(${m[2]})`;
  const rest = (named ? named[1]! : t).slice(m[0].length).trim();
  if (rest === '') return `name ${name}`;
  const eq = /^=\s*(.+)$/.exec(rest);
  if (!eq) return null;
  const value = rational(eq[1]!);
  if (value) return `value ${value}`;
  const poly = polyIn(eq[1]!, m[2]!);
  return poly ? `rule ${name} ${poly}` : null;
};
/**
 * A guide line `13) h(x) +g(x) = x4 -2x3 +3x-2` (its item number, then a polynomial in x with its
 * exponents flattened), as its label and coefficients; null for anything else.
 */
const labelledPoly = (s: string): { label: number; poly: string } | null => {
  const m = /^(\d{1,2})\)\s*.+=\s*([^=]+)$/.exec(s.trim());
  const poly = m ? polyIn(m[2]!, 'x') : null;
  return m && poly ? { label: Number(m[1]), poly } : null;
};
/**
 * One of lesson 5.4's inverses, as the guide prints it (`f -1 (x) = 2(x-6)`, its `x3` an exponent
 * flattened; `h-1 = {(0, 0), (16, 2)}`) or the extractor keys it (`f⁻¹(x) = 2x - 12`, `h⁻¹ = {…}`):
 * its name with the rule's values at fixed points and its written domain (`, x ≥ 0`, compared as
 * written), or with the set's pairs. Null for anything else, and for a root above all (the guide's √
 * loses its bracket).
 */
const inverseOf = (s: string): string | null => {
  const m = /^([a-zA-Z])\s*(?:-1|⁻¹)\s*(\(\s*x\s*\))?\s*=\s*(.+)$/.exec(s.trim());
  if (!m) return null;
  const set = /^\{(.+)\}$/.exec(m[3]!);
  if (set && !m[2]) {
    const pts = points(set[1]!);
    return pts ? `set ${m[1]} ${pts.join('|')}` : null;
  }
  const [, body, cond] = /^(.+?)(?:\s*,\s*(x\s*[≤≥≠]\s*-?[\d./]+))?$/.exec(m[3]!)!;
  if (!m[2] || !/^[\dx+\-*/(). ^]+$/.test(body!)) return null;
  const js = body!.replace(/x\^?(\d+)/g, '(x**$1)').replace(/(\d|\))\s*(?=[x(])/g, '$1*').replace(/x\s*(?=\()/g, 'x*');
  try {
    const f = Function('x', `return (${js});`) as (x: number) => unknown;
    const values = [-2, 0.5, 3, 7].map(x => f(x));
    return values.every(v => typeof v === 'number' && Number.isFinite(v))
      ? `rule ${m[1]} ${values.map(v => (v as number).toFixed(9)).join(' ')} ${cond?.replace(/\s+/g, '') ?? 'everywhere'}`
      : null;
  } catch {
    return null;
  }
};
/**
 * One of lesson 5.2's answers, as the guide prints it or the extractor keys it: a division (the guide's
 * «r ، والباقي: q الناتج:», in visual order; the key's two labelled lines), the asymptotes with the
 * domain and range (the guide's sentence, then its two sets; the key's four lines), or a simplest form
 * with its hole (`f(x) = 3x2 , x ≠ -1`). Null for anything else. Written apart from the extractor's.
 */
const rationalOf = (s: string): string | null => {
  const t = s.normalize('NFKC').replace(/[ً-ْٰـ\x00-\x08]/g, '').replace(/[–−]/g, '-').trim();
  // the unit test's division (guide p.65): `dividend = quotient + remainder / divisor`, the fraction
  // bars flattened; read only where dividend = quotient · divisor + remainder
  const eq = /^(.+?) = (.+) \+ (-?\d+) \/ (.+)$/.exec(t);
  if (eq) {
    const [a, q, r, d] = [eq[1], eq[2], eq[3], eq[4]].map(e => polyIn(e!, 'x'));
    const holds = a && q && r && d &&
      [-2, 0.5, 3, 7].every(x => Math.abs(polyAt(a, x) - (polyAt(q, x) * polyAt(d, x) + polyAt(r, x))) < 1e-9);
    return holds ? `division ${q} rem ${r}` : null;
  }
  const setOf = (u: string) => (/^\{\s*[xy]\s*\|[^{}]+\}$/.test(u.trim()) ? u.replace(/\s+/g, '') : null);
  const div = /^(.+?) ، والباقي: (.+?) الناتج:$/.exec(t) ?? (() => {
    const k = /^ناتج القسمة:\n(.+)\nالباقي:\n(.+)$/.exec(t);
    return k ? [k[0], k[2], k[1]] : null;
  })();
  if (div) {
    const q = polyIn(div[2]!, 'x');
    const r = polyIn(div[1]!, 'x');
    return q && r ? `division ${q} rem ${r}` : null;
  }
  const hole = /^([a-z])\(x\) = ([^,]+?)\s*,\s*x ≠ (-?[\d./]+)$/.exec(t);
  if (hole) {
    const rule = polyIn(hole[2]!, 'x');
    const at = rational(hole[3]!);
    return rule && at ? `hole ${hole[1]} ${rule} at ${at}` : null;
  }
  // the sets close a sentence on p.65 (`.{x|x ≠ 2} ؛ أي`), and the sentence there says «لهذا الاقتران»
  const printed =
    /^(y = -?[\d./]+) ، وخط تقارب أفقي هو\s*(x = -?[\d./]+) (?:له|لهذا الاقتران) خط تقارب رأسي هو \| \.?(\{[^{}]*\})(?: ؛ أي)? \| \.?(\{[^{}]*\})(?: ؛ أي)?$/.exec(t);
  const keyed = /^(x = -?[\d./]+)\n(y = -?[\d./]+)\n(.+)\n(.+)$/.exec(t);
  const [vx, hy, dom, rng] = printed ? [printed[2], printed[1], printed[3], printed[4]] : keyed ? keyed.slice(1) : [];
  if (vx && hy && dom && rng) {
    const v = rational(vx.slice(4));
    const h = rational(hy.slice(4));
    const d = setOf(dom);
    const r = setOf(rng);
    return v && h && d && r && d.startsWith('{x') && r.startsWith('{y') ? `asymptotes ${v} ${h} ${d} ${r}` : null;
  }
  return null;
};
/** A number as the guide or a key writes it: `2 √10`, `√145 / 3`, `1 / 3`, `-6`. Null for anything else. */
const radicalValue = (s: string): number | null => {
  const t = s.replace(/[–−]/g, '-').replace(/\s+/g, '');
  const m = /^(-?\d*(?:\.\d+)?)(?:√(\d+))?(?:\/(\d+))?$/.exec(t);
  if (!m || (!m[1] && !m[2]) || m[1] === '-') return null;
  const coef = m[1] ? Number(m[1]) : 1;
  return (coef * (m[2] ? Math.sqrt(Number(m[2])) : 1)) / (m[3] ? Number(m[3]) : 1);
};
/**
 * Lesson 7.1's answers as one signature, written apart from the extractor: a vector with its
 * magnitude (the guide's `〈2 , -6〉 |u| = 2 √10`, the key's `AB = 〈2, -6〉` / `|AB| = 2√10`), a
 * named point set (the guide's «إحداثيا B هما: (3, 5)، أو (3,-1)», the key's `B(3, -1)` / `B(3, 5)`),
 * or a named value set (`b = ±3`, `b = -3, b = 3`). Null for anything else.
 */
const vectorOf = (s: string): string | null => {
  const t = s.replace(/[–−]/g, '-').replace(/〈/g, '〈').replace(/〉/g, '〉');
  const vm = /〈([^,〈〉]+),([^〈〉]+)〉\s*\|[A-Za-z]+\|\s*=\s*(.+)$/.exec(t.replace(/\n/g, ' '));
  if (vm) {
    const [x, y, mag] = [vm[1]!, vm[2]!, vm[3]!].map(radicalValue);
    if (x === null || y === null || mag === null) return null;
    return `vec:${x.toFixed(9)},${y.toFixed(9)},${mag.toFixed(9)}`;
  }
  const pts = [...t.matchAll(/\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/g)].map(m => `${Number(m[1])},${Number(m[2])}`);
  const printedName = /هما:\s*([A-Z])\s/.exec(t)?.[1];
  const keyNames = [...t.matchAll(/([A-Z])\(/g)].map(m => m[1]);
  const name = printedName ?? (keyNames.length === pts.length && new Set(keyNames).size === 1 ? keyNames[0] : undefined);
  if (pts.length >= 2 && name) return `points:${name}:${[...pts].sort().join('|')}`;
  const pm = /^([a-z]) = ±(\d+)$/.exec(t.trim());
  if (pm) return `values:${pm[1]}:${[-Number(pm[2]), Number(pm[2])].sort((a, b) => a - b).join('|')}`;
  const vals = t.split(', ').map(p => /^([a-z]) = (-?\d+)$/.exec(p.trim()));
  if (vals.length > 0 && vals.every(Boolean) && new Set(vals.map(v => v![1])).size === 1) {
    return `values:${vals[0]![1]}:${vals.map(v => Number(v![2])).sort((a, b) => a - b).join('|')}`;
  }
  return null;
};
/**
 * Lesson 7.3's answers as one signature, written apart from the extractor: a dot product with its
 * verdict (the guide's one line «… غير متعامدين … a . e = 1», the key's `a • e = 1` over its label), a
 * value the line ends in (`-b = 8 , b = -8`, the key's `b = -8`), or an angle (the guide's worked
 * `θ = cos -1 (46 / 408000) ≈ 89.9935°`, read only where its arithmetic holds to the digits it prints;
 * the key's `θ ≈ 89.9935°`). Null for anything else.
 */
const dotOf = (s: string): string | null => {
  const t = s.normalize('NFKC').replace(/[ً-ْٰـ]/g, '').replace(/[–−]/g, '-').replace(/÷/g, '/').trim();
  const verdict = /([a-z]) [.•] ([a-z]) = (-?\d+)\s*$/m.exec(t);
  if (verdict && t.includes('متعامد')) return `verdict:${verdict[1]},${verdict[2]}:${verdict[3]}:${t.includes('غير متعامد') ? 'no' : 'yes'}`;
  const key = /^θ ≈ (\d+\.\d+)°$/.exec(t);
  if (key) return `angle:${key[1]}`;
  const worked = /^θ = cos -1 \(\s*(\d+) \/ (\d+)\s*\) ≈ (\d+\.(\d+))°$/.exec(t);
  if (worked) {
    const [n, d] = [Number(worked[1]), Number(worked[2])];
    return n <= d && ((Math.acos(n / d) * 180) / Math.PI).toFixed(worked[4]!.length) === worked[3] ? `angle:${worked[3]}` : null;
  }
  const value = /(?:^|,)\s*([a-z]) = (-?\d+)\s*$/.exec(t);
  return value ? `value:${value[1]}:${value[2]}` : null;
};
const sameValue = (printed: string, computed: string) => {
  if (flat(printed) === flat(computed)) return true;
  const dp = dotOf(printed);
  const dc = dotOf(computed);
  if (dp && dc) return dp === dc;
  const vp = vectorOf(printed);
  const vc = vectorOf(computed);
  if (vp && vc) return vp === vc;
  const ip = inverseOf(printed);
  const ic = inverseOf(computed);
  if (ip && ic) return ip === ic;
  const rp = rationalOf(printed);
  const rc = rationalOf(computed);
  if (rp && rc) return rp === rc;
  // a whole polynomial line, with no left side (guide p.65's 10-11): the key's right side, by coefficients
  const line = !printed.includes('=') && /x/.test(printed) ? polyIn(printed.replace(/[–−]/g, '-'), 'x') : null;
  if (line && computed.includes(' = ')) return line === polyIn(computed.split(' = ').pop()!, 'x');
  const labelled = labelledPoly(printed);
  if (labelled) return labelled.poly === polyIn(computed.split(' = ').pop()!, 'x');
  const kp = composed(printed);
  const kc = composed(computed);
  if (kp && kc) return kp === kc;
  const lp = numberList(printed);
  const lc = numberList(computed);
  if (lp && lc) return lp.join(' ') === lc.join(' ');
  const cp = classedTerms(printed);
  const cc = classedTerms(computed);
  if (cp && cc) return cp === cc;
  const gp = generalTerm(printed);
  const gc = generalTerm(computed);
  if (gp && gc) return gp === gc;
  if (sameParts(printed, computed)) return true;
  const ep = extrema(printed);
  const ec = extrema(computed);
  if (ep && ec) return ep.points.join('|') === ec.points.join('|');
  const p = derivative(printed);
  const c = derivative(computed);
  if (p && c) return p.name === c.name && p.terms === c.terms;
  const a = points(printed);
  const b = points(computed);
  return a !== null && b !== null && a.join('|') === b.join('|');
};
/** The ids of verified items whose printed answer is not their computed answer, by value. */
const verifiedDisagreements = (list: BookItem[]) =>
  list
    .filter(i => {
      if (i.status !== 'verified') return false;
      const printed = i.printedAnswer ?? '';
      const label = derivative(printed)?.label ?? extrema(printed)?.label ?? labelledPoly(printed)?.label ?? null;
      // a printed item number must be this item's own
      return !sameValue(printed, i.computedAnswer) || (label !== null && label !== i.source.number);
    })
    .map(i => i.id);

describe('book items — comparing a printed answer by value', () => {
  it('keeps values apart that only collide once the fraction bar is deleted', () => {
    for (const [printed, computed] of [
      ['(12, 3)', '(1/2, 3)'],
      ['c < -13', 'c < -1/3'],
      ['( - 1 13 , 0)', '(-11/3, 0)'],
      ['( - 11 3 , 0)', '(-1/13, 0)'],
      ['(1 2, 3)', '(12, 3)'],
    ]) {
      assert.equal(sameValue(printed, computed), false, `${printed} vs ${computed}`);
      assert.equal(sameValue(computed, printed), false, `${computed} vs ${printed}`);
    }
  });

  it('still matches a split printed fraction to its value', () => {
    assert.equal(sameValue('(3, 1), ( - 11 3 , - 7 3 )', '(-11/3, -7/3), (3, 1)'), true);
    assert.equal(sameValue('c < - 1 3', 'c < -1/3'), true);
    assert.equal(flat('( - 11 3 , - 7 3 )'), '(-11 3,-7 3)');
    assert.equal(flat('(-11/3, -7/3)'), '(-11 3,-7 3)');
  });

  it('does not take a duplicated point for a single point', () => {
    assert.equal(sameValue('(1, 4), (1, 4)', '(1, 4)'), false);
    assert.equal(sameValue('(1, 4)', '(1, 4), (1, 4)'), false);
  });

  it('matches a printed derivative in the guide’s own term order and spelling', () => {
    assert.equal(sameValue("t '(x) = -2 + 2x", "t'(x) = 2x - 2"), true);
    assert.equal(sameValue("f '(x) = -10x + 3x 2 )19", "f'(x) = 3x^2 - 10x"), true);
    assert.equal(sameValue("g '(x) = 27x8", "g'(x) = 27x^8"), true);
    assert.equal(sameValue("f '(x) = 0", "f'(x) = 0"), true);
  });

  it('keeps a derivative apart when the name, a power or a coefficient differs', () => {
    for (const [printed, computed] of [
      ["r '(x) = 27x8", "g'(x) = 27x^8"],
      ["g '(x) = 27x7", "g'(x) = 27x^8"],
      ["g '(x) = 2x8", "g'(x) = 27x^8"],
      ["f '(x) = 2x + 7", "f'(x) = 2x - 7"],
      ["f '(x) = 3x 2", "f'(x) = 3x^2 - 10x"],
      ["f '(x) = m", "f'(x) = 0"],
      ["f '(x) = 3x 2 -", "f'(x) = 3x^2"], // a cut-off entry
      ["f '(x) = 2x - -3", "f'(x) = 2x - 3"], // a lone sign is not dropped
    ]) {
      assert.equal(sameValue(printed, computed), false, `${printed} vs ${computed}`);
    }
  });
});

describe('book items — the committed data', () => {
  it('has enough items that a run which quarantines everything fails here', () => {
    assert.ok(items.length >= 30, `only ${items.length} served items`);
  });

  it('joins every item to a real curriculum lesson', () => {
    const lessons = new Set(LESSONS.map(l => l.id));
    for (const i of items) assert.ok(lessons.has(i.lessonId), `${i.id} → ${i.lessonId}`);
  });

  it('cites the page and number the exercise index says exist', () => {
    for (const source of ['math-s1-exercise-book', 'math-s2-exercise-book']) {
      const index = read(`../../../../knowledge-base/grade-10-math/exercises/${source}/index.json`) as {
        lessons: { page: number; unit: number; lesson: number; exerciseCount: number }[];
      };
      for (const i of items.filter(x => x.source.sourceId === source)) {
        const [, unit, lesson] = /-u(\d+)l(\d+)-\d+$/.exec(i.id)!.map(Number);
        const row = index.lessons.find(l => l.unit === unit && l.lesson === lesson);
        assert.ok(row, `${i.id}: no index row`);
        assert.equal(i.source.page, row.page, i.id);
        assert.ok(i.source.number >= 1 && i.source.number <= row.exerciseCount, i.id);
      }
    }
  });

  it('keeps every stem Latin and every id unique', () => {
    assert.equal(new Set(items.map(i => i.id)).size, items.length);
    for (const i of items) {
      assert.ok(i.stem.length > 0 && !ARABIC.test(i.stem), `${i.id}: ${i.stem}`);
      assert.ok(i.computedAnswer.length > 0, i.id);
      if (i.computedAnswer === NO_SOLUTION) {
        // the sentinel is allowed on a unit-test open question only, where the book prints it
        assert.equal(i.kind, 'unit-test', `${i.id}: «${NO_SOLUTION}» on a ${i.kind}`);
        assert.equal(i.printedAnswer, NO_SOLUTION, i.id);
      } else {
        // The only other Arabic a key may hold: the max/min family's labels, each a whole line,
        // never sharing a line with maths (bidi scrambles a mixed line on web).
        for (const line of i.computedAnswer.split('\n')) {
          assert.ok(EXTREMA_PHRASES.has(line) || SEQUENCE_CLASSES.has(line) || POLY_LABELS.has(line) || RATIONAL_LABELS.has(line) || PERP_LABELS.has(line) || !ARABIC.test(line),
            `${i.id}: «${line}»`);
        }
      }
    }
  });

  it('never claims verified without the book’s printed answer, and never carries a check otherwise', () => {
    for (const i of items) {
      if (i.status === 'verified') assert.ok(i.printedAnswer, `${i.id}: verified with no printed answer`);
      if (i.status === 'verified') assert.equal(i.verificationSource, 'sympy+book', i.id);
      if (i.status !== 'verified') assert.equal(i.printedAnswer, null, `${i.id}: a ${i.status} item has no printed answer`);
      if (i.status !== 'verified') assert.equal(i.check, null, `${i.id}: a ${i.status} item must not reach the verification pass`);
      assert.ok(SERVED_STATUSES.includes(i.status), `${i.id}: ${i.status} is not servable`);
    }
  });

  it('verifies only where the printed answer is the computed one, compared by value', () => {
    const verified = items.filter(i => i.status === 'verified');
    assert.ok(verified.length >= 5, `only ${verified.length} verified`);
    assert.deepEqual(verifiedDisagreements(items), []);
    for (const i of verified) {
      // the printed text is the book’s own, whitespace-normalised and nothing else
      assert.equal(i.printedAnswer, i.printedAnswer!.replace(/\s+/g, ' ').trim(), i.id);
    }
  });

  it('catches a data edit that makes a verified item disagree with its printed answer', () => {
    const edit = (id: string, over: Partial<BookItem>) => items.map(i => (i.id === id ? { ...i, ...over } : i));
    const ten = items.find(i => i.id === 'bi-math-s1-teacher-guide-u1l2-10')!;
    const eleven = items.find(i => i.id === 'bi-math-s1-teacher-guide-u1l2-11')!;
    assert.equal(ten.status, 'verified');
    assert.equal(eleven.status, 'verified');
    // the fraction bar read as nothing: -11/3 printed as -113
    assert.deepEqual(
      verifiedDisagreements(edit(ten.id, { printedAnswer: '(3, 1), (-113, -73)' })),
      [ten.id],
    );
    // 1/3 computed as the integer 13 against a printed «- 1 3»
    assert.deepEqual(
      verifiedDisagreements(edit(eleven.id, { computedAnswer: 'c < -13' })),
      [eleven.id],
    );
    // the unmodified data is untouched by the helper
    assert.deepEqual(verifiedDisagreements(items), []);
  });

  it('keeps the page-47 item whose printed answer disagrees as computed, and says so', () => {
    const eight = items.find(i => i.id === 'bi-math-s1-teacher-guide-u1l3-8')!;
    assert.deepEqual([eight.status, eight.printedAnswer, eight.computedAnswer], ['computed', null, '(0, 5), (2, 1)']);
    assert.deepEqual(report.unmatchedPrinted, ['(0, 5), (2. 1)']);
    // and the s2 unit test's item 23, whose maximum the guide prints only rounded (1.296 for 35/27)
    // and the word problems no printed entry answers whole (5, 7: «see margin»; 6: half a sentence; 10: rounded);
    // lesson 6.1's whose answer the guide prints bare (14, 16) or inside a sentence (25, 26)
    assert.deepEqual(Object.keys(report.notes), [
      eight.id,
      // lesson 5.1's: 21's time is in Arabic prose, 23's polynomial only in working
      'bi-math-s2-student-book-u5l1-21', 'bi-math-s2-student-book-u5l1-23',
      // lesson 5.2's: 19's a only inside a sentence, 8's ½ split, 9's domain in Arabic prose
      ...[19, 8, 9].map(n => `bi-math-s2-student-book-u5l2-${n}`),
      // lesson 5.3's answers the guide splits, or prints only as working
      ...[11, 12, 13, 20, 23, 26, 3, 9].map(n => `bi-math-s2-student-book-u5l3-${n}`),
      // the unit-5 test's 20, whose rule the guide splits over two lines
      'bi-math-s2-student-book-u5l3-t20',
      // lesson 5.4's: bare values beside a diagram (5-8), split fractions and roots, working
      ...[10, 12, 13, 14, 15, 16, 18, 21, 22, 5, 6, 7, 8].map(n => `bi-math-s2-student-book-u5l4-${n}`),
      // the unit-5 test's 18 (a split fraction), and 14, 16, 17, which the guide prints as bare numbers
      'bi-math-s2-student-book-u5l4-t18',
      ...[14, 16, 17].map(n => `bi-math-s2-student-book-u5l5-t${n}`),
      'bi-math-s2-student-book-u6l1-14', 'bi-math-s2-student-book-u6l1-16',
      'bi-math-s2-student-book-u6l1-25', 'bi-math-s2-student-book-u6l1-26',
      // the lessons' own word problems no printed entry answers whole
      'bi-math-s2-student-book-u6l2-10', 'bi-math-s2-student-book-u6l2-11', 'bi-math-s2-student-book-u6l2-14',
      'bi-math-s2-student-book-u6l2-21', 'bi-math-s2-student-book-u6l2-28',
      'bi-math-s2-student-book-u6l2-t5', 'bi-math-s2-student-book-u6l2-t6', 'bi-math-s2-student-book-u6l2-t7',
      'bi-math-s2-student-book-u6l3-t10', 'bi-math-s2-student-book-u6l3-t23',
      // lesson 7.1's answers the guide prints only bare
      ...[14, 15, 16, 17, 18, 19, 22, 24, 25, 26, 27, 28].map(n => `bi-math-s2-student-book-u7l1-${n}`),
      // lesson 7.2: bare in the guide, or in an answer appendix the source has no text for
      ...[12, 13, 14, 15, 20, 21, 22, 23, 25, 27, 33].map(n => `bi-math-s2-student-book-u7l2-${n}`),
      // lesson 7.3: bare numbers in the guide (1-9), 16's slip («≈ 740»), an answer appendix with no text (22, 23)
      ...[1, 16, 2, 22, 23, 3, 4, 5, 6, 7, 8, 9].map(n => `bi-math-s2-student-book-u7l3-${n}`),
    ]);
    for (const [id, note] of Object.entries(report.notes)) {
      assert.equal(items.find(i => i.id === id)?.status, 'computed', id);
      assert.ok(note.length > 0, id);
    }
  });

  it('cites a unit-test open question as the unit test, from the guide page that prints it', () => {
    const open = items.filter(i => i.kind === 'unit-test' && i.source.sourceId === 'math-s1-teacher-guide');
    assert.deepEqual(open.map(i => i.source.number).sort((a, b) => a - b), [6, 7, 8, 9, 10, 11]);
    for (const i of open) {
      assert.deepEqual([i.source.sourceId, i.source.page, i.source.bookPage, i.source.unit], ['math-s1-teacher-guide', 47, 34, 1], i.id);
      assert.equal(bookCitation(i, 'ar'), `اختبار نهاية الوحدة ١، س ${String(i.source.number).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])}`, i.id);
      assert.equal(bookCitation(i, 'en'), `Unit 1 test, Q${i.source.number}`, i.id);
      assert.deepEqual([i.tier, i.tierSource, i.check], ['medium', 'default', null], i.id);
      assert.equal(i.lessonId, [8, 9].includes(i.source.number) ? 'kbl-math-s1-nccd-u1_l2' : 'kbl-math-s1-nccd-u1_l1', i.id);
    }
  });

  it('gives a unit-test question four options with its key among them', () => {
    for (const i of items.filter(x => x.kind === 'unit-test-mcq')) {
      assert.equal(i.options?.length, 4, i.id);
      assert.ok(i.options!.includes(i.computedAnswer), i.id);
    }
  });

  it('comes only from sources that may be quoted', () => {
    for (const id of SOURCES) {
      const source = G10_SOURCES.find(s => s.id === id);
      assert.ok(source, id);
      assert.equal(usePolicy(source), 'quotable', id);
    }
  });

  it('agrees with its own report', () => {
    for (const status of ['computed', 'verified', 'book-key'] as const) {
      assert.equal(items.filter(i => i.status === status).length, report.counts[status] ?? 0, status);
    }
    assert.equal(report.counts['quarantined'], report.quarantined.length);
    for (const q of report.quarantined) assert.ok(q.reason.length > 0, q.id);
  });
});

describe('book items — the reader', () => {
  const lessonId = 'kbl-math-s1-nccd-u1_l1';

  it('serves nothing for a lesson without items, and for no lesson', () => {
    assert.deepEqual(bookItemsForLesson('kbl-g5-math-s1-nccd-u2_l3'), []);
    assert.deepEqual(bookItemsForLesson(null), []);
    assert.equal(takeBookItem({ lessonId: undefined, session: new Set() }), null);
  });

  it('spends each item once per session', () => {
    const session = new Set<string>();
    const seen = new Set<string>();
    for (let n = 0; n < bookItemsForLesson(lessonId).length; n++) {
      const got = takeBookItem({ lessonId, session });
      assert.ok(got);
      assert.ok(!seen.has(got.id));
      seen.add(got.id);
    }
    assert.equal(takeBookItem({ lessonId, session }), null);
  });

  it('filters by kind and prefers the requested tier', () => {
    const mcq = takeBookItem({ lessonId, kind: 'unit-test-mcq', session: new Set() });
    assert.equal(mcq?.kind, 'unit-test-mcq');
    const hard = takeBookItem({ lessonId, kind: 'exercise', tier: 'hard', session: new Set(), rng: () => 0 });
    assert.equal(hard?.tier, 'hard');
  });

  it('is deterministic for a given rng', () => {
    const a = takeBookItem({ lessonId, kind: 'exercise', session: new Set(), rng: () => 0.5 });
    const b = takeBookItem({ lessonId, kind: 'exercise', session: new Set(), rng: () => 0.5 });
    assert.equal(a?.id, b?.id);
  });

  it('cites in Arabic digits at display time only', () => {
    const exercise = items.find(i => i.id === 'bi-math-s1-exercise-book-u1l2-3')!;
    assert.equal(bookCitation(exercise, 'ar'), 'كتاب التمارين ص ١١، س ٣');
    assert.equal(bookCitation(exercise, 'en'), 'Exercise book p. 11, Q3');
    const test = items.find(i => i.id === 'bi-math-s1-teacher-guide-u1l2-1')!;
    assert.equal(bookCitation(test, 'ar'), 'اختبار نهاية الوحدة ١، س ١');
  });

  it('cites a student-book exercise as the student book, never the exercise book', () => {
    const exercise = items.find(i => i.id === 'bi-math-s2-student-book-u6l2-2')!;
    assert.equal(bookCitation(exercise, 'ar'), 'كتاب الطالب ص ٦٨، س ٢');
    assert.equal(bookCitation(exercise, 'en'), 'Student book p. 68, Q2');
    // the page too: an older printing numbers this test's questions one higher
    const test = items.find(i => i.id === 'bi-math-s2-student-book-u6l2-t15')!;
    assert.equal(bookCitation(test, 'ar'), 'كتاب الطالب ص ٧٧، اختبار نهاية الوحدة ٦، س ١٥');
    assert.equal(bookCitation(test, 'en'), 'Student book p. 77, unit 6 test, Q15');
  });

  it('verifies the unit test’s max/min only where its own printed line holds the whole answer', () => {
    const t = (n: number) => items.find(i => i.id === `bi-math-s2-student-book-u6l3-t${n}`)!;
    assert.deepEqual([20, 21, 22, 23].map(n => t(n).status), ['verified', 'verified', 'verified', 'computed']);
    // the same reader, fed edits: a rounded value, a missing point, another item's label
    const edit = (over: Partial<BookItem>) => verifiedDisagreements([{ ...t(22), ...over }]);
    assert.deepEqual(edit({ printedAnswer: ': صغرى.(2.5, -0.3) )22' }), [t(22).id]);
    assert.deepEqual(edit({ printedAnswer: 'لا توجد قيم عظمى وقيم صغرى. )22' }), [t(22).id]);
    assert.deepEqual(edit({ printedAnswer: ': صغرى.(2.5, -0.25) )21' }), [t(22).id]);
    assert.deepEqual(edit({}), []);
  });

  it('catches a printed derivative labelled for another item', () => {
    const t15 = items.find(i => i.id === 'bi-math-s2-student-book-u6l2-t15')!;
    assert.equal(t15.status, 'verified');
    const edited = items.map(i => (i.id === t15.id ? { ...i, printedAnswer: "f '(x) = 8x 7 )16" } : i));
    assert.deepEqual(verifiedDisagreements(edited), [t15.id]);
  });

  it('serves the semester-2 student book’s derivatives to lesson 6.2, every one verified', () => {
    const fromStudentBook = bookItemsForLesson('kbl-math-s2-nccd-u6_l2').filter(
      // the derivatives: p.68-69's practice and the unit test's 14-19 (not its word problems)
      i => i.source.sourceId === 'math-s2-student-book' && i.kind !== 'unit-test-mcq' && !i.visual
        && (i.source.page !== 77 || (i.source.number >= 14 && i.source.number <= 19)) && i.source.page !== 76
        // p.68-69's practice is 1-9 and 24-26; 10-30 are its word problems
        && (i.source.page === 77 || i.source.number <= 9 || (i.source.number >= 24 && i.source.number <= 26)),
    );
    assert.equal(fromStudentBook.length, 13); // 14 verified minus t17, a near-duplicate (see the extractor's TABLE)
    for (const i of fromStudentBook) assert.equal(i.status, 'verified', i.id);
  });

  it('serves p.74’s max/min exercises to lesson 6.3 as computed, every label from the fixed set', () => {
    const extrema = bookItemsForLesson('kbl-math-s2-nccd-u6_l3').filter(
      // 11-13 are p.74's word problems
      i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'exercise' && i.source.number <= 10,
    );
    // 1 and 3-10: item 2 is a near-duplicate of item 1 (see the extractor's TABLE)
    assert.deepEqual(extrema.map(i => i.source.number).sort((a, b) => a - b), [1, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const i of extrema) {
      assert.deepEqual([i.status, i.printedAnswer, i.check], ['computed', null, null], i.id);
      const labels = i.computedAnswer.split('\n').filter(l => ARABIC.test(l));
      assert.ok(labels.length > 0 && labels.every(l => EXTREMA_PHRASES.has(l)), i.id);
    }
    const eight = extrema.find(i => i.source.number === 8)!;
    assert.equal(eight.computedAnswer, 'لا توجد قيم عظمى أو صغرى محلية'); // 2x³ + 7: f′ does not change sign
    assert.equal(bookCitation(eight, 'ar'), 'كتاب الطالب ص ٧٤، س ٨');
  });

  it('verifies a word problem only where every part of its key is printed, by exact value and unit', () => {
    const t = (id: string) => items.find(i => i.id === `bi-math-s2-student-book-${id}`)!;
    assert.deepEqual(
      ['u6l3-t9', 'u6l2-t11', 'u6l2-t12', 'u6l2-t24', 'u6l3-t25'].map(id => t(id).status),
      ['verified', 'verified', 'verified', 'verified', 'verified'],
    );
    assert.deepEqual(['u6l2-t5', 'u6l2-t6', 'u6l2-t7', 'u6l3-t10'].map(id => t(id).status), ['computed', 'computed', 'computed', 'computed']);
    // the same re-check, fed edits: a rounded value, another unit, a missing part, another name
    const edit = (id: string, printedAnswer: string) => verifiedDisagreements([{ ...t(id), printedAnswer }]);
    assert.deepEqual(edit('u6l3-t9', 'x = √51'), [t('u6l3-t9').id]);
    assert.deepEqual(edit('u6l2-t12', '-16 s'), [t('u6l2-t12').id]);
    assert.deepEqual(edit('u6l2-t11', '4 m/s'), [t('u6l2-t11').id]);
    assert.deepEqual(edit('u6l3-t25', 'c = 3'), [t('u6l3-t25').id]);
    assert.deepEqual(['u6l3-t9', 'u6l2-t11', 'u6l2-t12'].flatMap(id => verifiedDisagreements([t(id)])), []);
  });

  it('re-derives every lesson 6.1 key from its own stem, and verifies only what the guide prints', () => {
    // A polynomial in one letter with decimal coefficients, as power → coefficient: written
    // apart from the extractor on purpose, so a SymPy slip and a reading slip are not the same slip.
    const poly = (s: string): Map<number, number> => {
      const body = s.replace(/\s+/g, '');
      const pieces = body.match(/[+-]?[^+-]+/g) ?? [];
      assert.equal(pieces.join(''), body, s);
      const c = new Map<number, number>();
      for (const term of pieces) {
        const t = /^([+-]?)(\d*(?:\.\d+)?)(?:[a-z](?:\^(\d+))?)?$/.exec(term);
        assert.ok(t && (t[2] !== '' || term.replace(/^[+-]/, '') !== ''), `${s}: «${term}»`);
        const power = /[a-z]/.test(term) ? Number(t![3] ?? 1) : 0;
        c.set(power, (c.get(power) ?? 0) + (t![1] === '-' ? -1 : 1) * (t![2] === '' ? 1 : Number(t![2])));
      }
      return c;
    };
    const value = (c: Map<number, number>, x: number) => [...c].reduce((s, [p, k]) => s + k * x ** p, 0);
    const slope = (c: Map<number, number>, x: number) => [...c].reduce((s, [p, k]) => s + (p ? p * k * x ** (p - 1) : 0), 0);
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
    const row = (line: string) => line.split(':')[1]!.split(',').map(Number);
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u6_l1').filter(
      i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'exercise',
    );
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b), [10, 11, 12, 13, 14, 15, 16, 21, 24, 25, 26]);
    for (const i of lesson) {
      const [curve, ...rest] = i.stem.split('\n') as [string, ...string[]];
      const n = i.source.number;
      if (n <= 16) {
        const c = poly(curve.split('=')[1]!);
        const [px, py] = /^\((.+), (.+)\)$/.exec(rest[0]!)!.slice(1).map(Number) as [number, number];
        near(value(c, px), py, `${i.id}: the point is on the curve`);
        near(slope(c, px), Number(i.computedAnswer), i.id);
      } else if (n === 21) {
        const [t, s] = [row(curve), row(rest[0]!)];
        const [a, b] = rest[1]!.slice(1, -1).split(',').map(Number) as [number, number];
        assert.equal(i.computedAnswer, `${(s[t.indexOf(b)]! - s[t.indexOf(a)]!) / (b - a)} m/s`);
      } else if (n === 24) {
        const [t, s] = [row(rest[0]!), row(rest[1]!)];
        assert.equal(i.computedAnswer, 'a = 4, b = 1');
        t.forEach((tt, k) => near(4 * tt + tt ** 2, s[k]!, `${i.id}: t = ${tt}`));
      } else if (n === 25) {
        assert.equal(i.computedAnswer, `v(2) = ${slope(poly(curve.split('=')[1]!), 2)} m/s`);
      } else {
        const c = poly(curve.split('=')[1]!);
        for (const part of i.computedAnswer.split(', ')) {
          const [, x, k] = /^f'\((-?\d+)\) = (-?\d+)$/.exec(part)!;
          near(slope(c, Number(x)), Number(k), `${i.id}: ${part}`);
          if (x !== '0') near(value(c, Number(x)), 0, `${i.id}: ${x} is where it meets the x axis`);
        }
      }
    }
    const verified = lesson.filter(i => i.status === 'verified').map(i => i.source.number);
    assert.deepEqual(verified.sort((a, b) => a - b), [10, 11, 12, 13, 15, 21, 24]);
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(12, '4'), [t(12).id]);                // a dropped sign
    assert.deepEqual(edit(10, '1.3'), [t(10).id]);
    assert.deepEqual(edit(21, '8 s'), [t(21).id]);              // another unit
    assert.deepEqual(edit(24, 'a = 4 | b = 2'), [t(24).id]);
    assert.deepEqual(verifiedDisagreements(lesson), []);
    assert.equal(bookCitation(t(11), 'ar'), 'كتاب الطالب ص ٦١، س ١١');
  });

  it('verifies the lessons’ own word problems where the guide prints the answer, and catches each corruption', () => {
    const t = (id: string) => items.find(i => i.id === `bi-math-s2-student-book-${id}`)!;
    const verified = ['u6l2-13', 'u6l2-15', 'u6l2-16', 'u6l2-17', 'u6l2-19', 'u6l2-20', 'u6l2-22', 'u6l2-27',
      'u6l2-29', 'u6l2-30', 'u6l3-11', 'u6l3-12', 'u6l3-13'];
    assert.deepEqual(verified.map(id => t(id).status), verified.map(() => 'verified'));
    assert.deepEqual(['u6l2-10', 'u6l2-11', 'u6l2-14', 'u6l2-21', 'u6l2-28'].map(id => t(id).status),
      ['computed', 'computed', 'computed', 'computed', 'computed']);
    for (const n of [12, 18, 23]) assert.ok(!items.some(i => i.id === `bi-math-s2-student-book-u6l2-${n}`), String(n));
    const edit = (id: string, printedAnswer: string) => verifiedDisagreements([{ ...t(id), printedAnswer }]);
    assert.deepEqual(edit('u6l2-13', 't = 3'), [t('u6l2-13').id]);                    // another value
    assert.deepEqual(edit('u6l2-13', '2'), [t('u6l2-13').id]);                        // bare: no name to stand for the unit
    assert.deepEqual(edit('u6l2-15', '30 m/s'), [t('u6l2-15').id]);                   // m/s for m/s²
    assert.deepEqual(edit('u6l3-13', '625 m'), [t('u6l3-13').id]);                    // m for m²
    assert.deepEqual(edit('u6l2-19', 'y - 5 = 9(x+1)'), [t('u6l2-19').id]);           // another line
    assert.deepEqual(edit('u6l2-19', 'y = 9x 2 - 4'), [t('u6l2-19').id]);             // a flattened exponent
    assert.deepEqual(edit('u6l2-30', 'v(10) = -98 + 140 = 49 m/s | v(20) = -196 + 147 = -49 m/s'), [t('u6l2-30').id]);
    assert.deepEqual(edit('u6l2-16', "f '(x) = 1.5x 2 - 6x + 5"), [t('u6l2-16').id]);
    assert.deepEqual(edit('u6l2-17', "f'(0) = 4 | f'(2) = 2 | f'(4) = 4"), [t('u6l2-17').id]);
    assert.deepEqual(verified.flatMap(id => verifiedDisagreements([t(id)])), []);
  });

  it('re-derives lesson 5.5’s sequences from their own stems, and catches each corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u5_l5').filter(
      i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'exercise',
    );
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 31]);
    assert.deepEqual(lesson.map(i => i.status), lesson.map(() => 'verified'));
    const num = (t: string) => { const [a, b] = t.trim().split('/'); return Number(a) / Number(b ?? 1); };
    const terms = (stem: string) => stem.replace(/,?\s*\.\.\.$/, '').split(',').map(num);
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
    /** T(n) as a function: `n^3/2`, `3n - 1`, `200 - n^2`; written apart from the extractor. */
    const rule = (body: string) => (n: number) => {
      const js = body.replace(/(\d)n/g, '$1*n').replace(/\^/g, '**');
      return Function('n', `return (${js});`)(n) as number;
    };
    for (const i of lesson.filter(x => x.source.number <= 9)) {
      const t = terms(i.stem);
      const d1 = t.slice(1).map((v, k) => v - t[k]!);
      const d2 = d1.slice(1).map((v, k) => v - d1[k]!);
      const ratio = t[1]! / t[0]!;
      let next: number[];
      if (d1.every(d => d === d1[0])) next = [1, 2, 3].map(k => t[3]! + k * d1[0]!);
      else if (d2.every(d => d === d2[0])) {
        next = [];
        let [last, step] = [t[3]!, d1[2]!];
        for (let k = 0; k < 3; k++) { step += d2[0]!; last += step; next.push(last); }
      } else {
        assert.ok(t.every((v, k) => k === 0 || Math.abs(v / t[k - 1]! - ratio) < 1e-12), `${i.id}: no pattern`);
        next = [1, 2, 3].map(k => t[3]! * ratio ** k);
      }
      i.computedAnswer.split(', ').forEach((v, k) => near(Number(v), next[k]!, `${i.id} term ${k + 5}`));
    }
    const CLASS = ['', 'خطية', 'تربيعية', 'تكعيبية'];
    for (const i of lesson.filter(x => x.source.number >= 10 && x.source.number <= 18)) {
      const body = i.stem.replace(/^T\(n\) = /, '');
      const f = rule(body);
      const [values, label] = i.computedAnswer.split('\n') as [string, string];
      values.split(', ').forEach((v, k) => near(Number(v), f(k + 1), `${i.id} T(${k + 1})`));
      const degree = Math.max(...[...body.matchAll(/n(?:\^(\d))?/g)].map(m => Number(m[1] ?? 1)));
      assert.equal(label, CLASS[degree], i.id);
    }
    for (const i of lesson.filter(x => x.source.number >= 19 && x.source.number <= 24)) {
      const f = rule(i.computedAnswer.replace(/^T\(n\) = /, ''));
      terms(i.stem).forEach((v, k) => near(f(k + 1), v, `${i.id} T(${k + 1})`));
    }
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(1, '26, 31, 37'), [t(1).id]);                       // one term off
    assert.deepEqual(edit(3, '5.5, 6.5'), [t(3).id]);                         // a term missing
    assert.deepEqual(edit(13, ': خطية. 0, 3, 8, 15, 24'), [t(13).id]);         // another class
    assert.deepEqual(edit(17, ': تكعيبية. 0.5,4,13.5,32,63'), [t(17).id]);
    assert.deepEqual(edit(21, 'T(n) = n2 + 8'), [t(21).id]);
    assert.deepEqual(edit(22, 'T(n) = 0.5n - 3'), [t(22).id]);                // an exponent lost
    assert.deepEqual(edit(31, 'a = 4 | b = 3'), [t(31).id]);
    assert.deepEqual(verifiedDisagreements(lesson), []);
    assert.equal(bookCitation(t(17), 'ar'), 'كتاب الطالب ص ٤٨، س ١٧');
  });

  it('re-derives lesson 5.1’s polynomials from their own stems, and catches each corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u5_l1').filter(
      i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'exercise',
    );
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 13, 15, 17, 19, 20, 21, 23, 29]);
    assert.deepEqual(lesson.filter(i => i.status === 'verified').map(i => i.source.number).sort((a, b) => a - b),
      [13, 15, 17, 19, 20, 29]);
    // Each stem as a JavaScript function, written apart from the extractor's SymPy.
    const js = (e: string) =>
      e.replace(/√(\d+)/g, 'Math.sqrt($1)').replace(/(\d|\))\s*(?=[a-zA-Z(])/g, '$1*')
        .replace(/(?<![A-Za-z.])([a-z])\s*\(/g, '$1*(').replace(/\^/g, '**');
    const fn = (v: string, body: string) => Function(v, `return (${js(body)});`) as (x: number) => number;
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} ≠ ${b}`);
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    for (const n of [1, 3, 4, 5, 8]) {
      const i = t(n);
      const [, v, body] = /^[A-Za-z]\(([a-z])\) = (.+)$/.exec(i.stem)!;
      const lines = i.computedAnswer.split('\n');
      assert.deepEqual([lines[0], lines[2], lines[4], lines[6]], ['الصورة القياسية:', 'المعامل الرئيس:', 'الدرجة:', 'الحد الثابت:'], i.id);
      const original = fn(v!, body!);
      const standard = fn(v!, lines[1]!.split(' = ')[1]!);
      for (const x of [-1.5, 0.5, 2]) near(standard(x), original(x), `${i.id} at ${x}`);
      near(original(0), Number(lines[7]), `${i.id} constant term`);
      // leading coefficient and degree: a degree-d polynomial's d-th finite difference is d!
      // times its leading coefficient, and its (d+1)-th is zero
      const d = Number(lines[5]);
      const diff = (k: number) => {
        let sum = 0;
        for (let j = 0, c = 1; j <= k; c = (c * (k - j)) / (j + 1), j++) sum += (-1) ** (k - j) * c * original(j);
        return sum;
      };
      let fact = 1;
      for (let j = 2; j <= d; j++) fact *= j;
      near(diff(d) / fact, Number(lines[3]), `${i.id} leading coefficient`);
      near(diff(d + 1), 0, `${i.id} degree`);
    }
    for (const n of [2, 6, 7]) assert.equal(t(n).computedAnswer, 'ليس كثير حدود', String(n));
    const defs: Record<string, (x: number) => number> = {
      f: x => 2 * x + 1, g: x => 5 * x ** 2 - 2 * x ** 3 + 4, h: x => x ** 4 - 5 * x ** 2 + 3 * x - 6,
    };
    const asked: Record<number, (x: number) => number> = {
      13: x => defs.h!(x) + defs.g!(x), 15: x => defs.f!(x) * defs.h!(x), 17: x => defs.f!(x) ** 2 - defs.g!(x),
    };
    for (const n of [13, 15, 17]) {
      const key = fn('x', t(n).computedAnswer.split(' = ')[1]!);
      for (const x of [-2, 0.5, 3]) near(key(x), asked[n]!(x), `${n} at ${x}`);
    }
    const s = (x: number) => x ** 3 - 3 * x ** 2 + 2 * x - 6;
    assert.equal(t(19).computedAnswer, `s(0) = ${s(0)} m`);
    assert.equal(t(20).computedAnswer, `s(4) = ${s(4)} m`);
    near(s(3), 0, '21');
    const volume = fn('x', t(23).computedAnswer.split(' = ')[1]!);
    for (const x of [1, 2.5]) near(volume(x), (2 * x + 1) ** 3 - x ** 2 * (2 * x + 1), `23 at ${x}`);
    for (const z of [-2, 1, 2]) near(z ** 3 - z ** 2 - 4 * z + 4, 0, `29 at ${z}`);
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(13, '13) h(x) +g(x) = x4 -2x3'), [t(13).id]);                 // the tail lost
    assert.deepEqual(edit(15, '14) f(x) ∙ h(x) = 2x5 + x4 - 10x3 + x2 - 9x -6'), [t(15).id]); // another item's label
    assert.deepEqual(edit(17, '17) (f(x))2 - g(x) = 2x3 -x2 + 4x+3'), [t(17).id]);
    assert.deepEqual(edit(19, '-6 s'), [t(19).id]);
    assert.deepEqual(edit(29, 'x = -2 | x = 1 | x = 3'), [t(29).id]);
    assert.deepEqual(verifiedDisagreements(lesson), []);
  });

  it('re-derives lesson 5.3’s compositions from their own stems, and catches each corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u5_l3').filter(
      i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'exercise',
    );
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 20, 22, 23, 26, 27]);
    assert.deepEqual(lesson.filter(i => i.status === 'verified').map(i => i.source.number).sort((a, b) => a - b),
      [1, 2, 4, 5, 8, 10, 14, 22, 27]);
    // The stems' definitions as JavaScript functions, written apart from the extractor's SymPy.
    const js = (e: string) => e.replace(/(\d|\))\s*(?=[a-zA-Z(])/g, '$1*').replace(/\^/g, '**');
    const defs = (stem: string) => {
      const out: Record<string, (v: number) => number> = {};
      for (const line of stem.split('\n')) {
        const d = /^([A-Za-z])\(([A-Za-z])\) = (.+)$/.exec(line);
        if (d) out[d[1]!] = Function(d[2]!, `return (${js(d[3]!)});`) as (v: number) => number;
      }
      return out;
    };
    const RING = '◦';
    const chain = (fs: Record<string, (v: number) => number>, names: string) => (v: number) =>
      names.split(RING).reverse().reduce((acc, n) => fs[n.trim()]!(acc), v);
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    for (const n of [1, 2, 3, 4, 5]) {
      const i = t(n);
      const [, names, at] = /\(([^)]+)\)\((-?\d+)\)$/.exec(i.stem)!;
      near(chain(defs(i.stem), names!)(Number(at)), Number(i.computedAnswer.split(' = ')[1]), i.id);
    }
    for (const n of [8, 20, 23]) {
      const i = t(n);
      const names = /\(([^)]+)\)\([a-z]\)$/.exec(i.stem)![1]!;
      const rule = i.computedAnswer.split(' = ')[1]!;
      const v = /\(([a-z])\) = /.exec(i.computedAnswer)![1]!;
      const f = Function(v, `return (${js(rule)});`) as (x: number) => number;
      for (const x of [0.5, 2, 3.25]) near(chain(defs(i.stem), names)(x), f(x), `${i.id} at ${x}`);
    }
    // 10's domain: f∘g is undefined exactly at its two points (stage by stage: in JavaScript
    // g(-7) = 5/0 is Infinity, and f(Infinity) = 0 would pass for a value)
    const tenDefs = defs(t(10).stem);
    const defined = (x: number) => {
      const inner = tenDefs.g!(x);
      return Number.isFinite(inner) && Number.isFinite(tenDefs.f!(inner));
    };
    for (const x of [-7, -2]) assert.ok(!defined(x), `10 at ${x}`);
    for (const x of [-6, 0, 3]) assert.ok(defined(x), `10 at ${x}`);
    // 14: h is f∘g, and not g∘f
    const fourteen = defs(t(14).stem);
    near(chain(fourteen, `f${RING}g`)(2.5), fourteen.h!(2.5), '14');
    assert.ok(Math.abs(chain(fourteen, `g${RING}f`)(2.5) - fourteen.h!(2.5)) > 1e-6, '14 is not g∘f');
    // 22: with a = 4, b = -3, f∘f is 16x - 15
    const f22 = (x: number) => 4 * x - 3;
    for (const x of [0, 1, 7]) near(f22(f22(x)), 16 * x - 15, `22 at ${x}`);
    // 27: (f∘g)(5) = -4
    near(chain(defs(t(27).stem), `f${RING}g`)(5), -4, '27');
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(1, '10'), [t(1).id]);
    assert.deepEqual(edit(2, '5'), [t(2).id]);
    assert.deepEqual(edit(8, `(d${RING}c)(x) = 2x2 - 3`), [t(8).id]);       // an exponent lost
    assert.deepEqual(edit(8, `(c${RING}d)(x) = 2x3 - 3`), [t(8).id]);       // another composition
    assert.deepEqual(edit(10, '{x|x ≠ -7, x ≠ 2}'), [t(10).id]);
    assert.deepEqual(edit(14, `(g${RING}f)(x)`), [t(14).id]);
    assert.deepEqual(edit(22, 'a = 4 | b = 3'), [t(22).id]);
    assert.deepEqual(verifiedDisagreements(lesson), []);
  });

  it('re-derives lesson 5.2’s division and rational functions from their own stems, and catches each corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u5_l2').filter(
      i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'exercise',
    );
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 19]);
    assert.deepEqual(lesson.filter(i => i.status === 'verified').map(i => i.source.number).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 15]);
    // Each expression as a JavaScript function, written apart from the extractor's SymPy.
    const js = (e: string) =>
      e.replace(/([a-zA-Z])\^(\d+)/g, '($1**$2)').replace(/\)\^(\d+)/g, ')**$1').replace(/(\d|\))\s*(?=[a-zA-Z(])/g, '$1*');
    const fn = (v: string, body: string) => Function(v, `return (${js(body)});`) as (x: number) => number;
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a} ≠ ${b}`);
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    // the highest power with a nonzero coefficient (polyIn writes `5/1x^0 -3/1x^2`); -1 for zero
    const degree = (p: string) =>
      Math.max(-1, ...polyIn(p, 'x')!.split(' ').filter(term => !term.startsWith('0/')).map(term => Number(term.split('^')[1])));
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const i = t(n);
      const [, num, den] = /^\((.+)\) ÷ \((.+)\)$/.exec(i.stem)!;
      const [, q, r] = /^ناتج القسمة:\n(.+)\nالباقي:\n(.+)$/.exec(i.computedAnswer)!;
      const [P, D, Q, R] = [num!, den!, q!, r!].map(e => fn('x', e));
      for (const x of [-2.5, -1, 0, 0.5, 3, 7]) near(D!(x) * Q!(x) + R!(x), P!(x), `${i.id} at ${x}`);
      assert.ok(degree(r!) < degree(den!), `${i.id}: the remainder's degree is below the divisor's`);
    }
    const undefinedAt = (f: (x: number) => number, x: number) => !Number.isFinite(f(x));
    const domains: Record<number, number[]> = { 7: [0], 8: [0.5, 1], 9: [] };
    for (const n of [7, 8, 9]) {
      const i = t(n);
      const f = fn('x', /= (.+)$/.exec(i.stem)![1]!);
      for (const x of domains[n]!) assert.ok(undefinedAt(f, x), `${i.id} at ${x}`);
      for (const x of [-3, -0.5, 0.25, 2, 4.5]) assert.ok(!undefinedAt(f, x), `${i.id} at ${x}`);
    }
    assert.equal(t(9).computedAnswer, 'جميع الأعداد الحقيقية');
    for (const n of [10, 11, 12]) {
      const i = t(n);
      const f = fn('x', /= (.+)$/.exec(i.stem)![1]!);
      const [, c, d] = /^x = (-?[\d.]+)\ny = (-?[\d.]+)\n/.exec(i.computedAnswer)!;
      assert.ok(undefinedAt(f, Number(c)) && Math.abs(f(Number(c) + 1e-6)) > 1e5, `${i.id}: vertical at ${c}`);
      for (const big of [1e7, -1e7]) assert.ok(Math.abs(f(big) - Number(d)) < 1e-5, `${i.id}: horizontal y = ${d}`);
    }
    // ranges: 10 and 12 take every value but the asymptote's, 11 only negatives
    for (const y of [-5, -0.1, 0.1, 5]) near(fn('x', '2/(x - 3)')(3 + 2 / y), y, `10 reaches ${y}`);
    for (const x of [-4, 0, 0.9, 1.1, 6]) assert.ok(fn('x', '-2/(x - 1)^2')(x) < 0, `11 at ${x}`);
    for (const y of [-6, -1.5, -0.5, 4]) near(fn('x', '4/(x + 2) - 1')(4 / (y + 1) - 2), y, `12 reaches ${y}`);
    for (const n of [13, 15]) {
      const i = t(n);
      const f = fn('x', /= (.+)$/.exec(i.stem)![1]!);
      const [, rule, hole] = /^f\(x\) = (.+), x ≠ (-?[\d.]+)$/.exec(i.computedAnswer)!;
      const g = fn('x', rule!);
      for (const x of [-3, 0, 0.5, 2, 5]) near(g(x), f(x), `${i.id} at ${x}`);
      assert.ok(Number.isNaN(f(Number(hole))) && Number.isFinite(g(Number(hole))), `${i.id}: a hole at ${hole}, not an asymptote`);
    }
    // 19: with a = 20, x = -2 is a double zero of the area, so (x + 2)^2 divides it
    const area = (a: number) => (x: number) => 3 * x ** 3 + 14 * x ** 2 + a * x + 8;
    assert.equal(t(19).computedAnswer, 'a = 20');
    near(area(20)(-2), 0, '19 at -2');
    const slope = (area(20)(-2 + 1e-4) - area(20)(-2 - 1e-4)) / 2e-4;     // a central difference: ~1e-8 off
    assert.ok(Math.abs(slope) < 1e-6, `19 slope at -2: ${slope}`);
    assert.ok(Math.abs(area(19)(-2)) > 1, '19: another a leaves a remainder');
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(1, '6 ، والباقي: x + 6 الناتج:'), [t(1).id]);              // a remainder misread
    assert.deepEqual(edit(4, '11 ، والباقي: 3x2 - 2x +6 الناتج:'), [t(4).id]);
    assert.deepEqual(edit(6, '2x2 - 3 ، والباقي: 3x - 1 الناتج:'), [t(6).id]);        // quotient and remainder swapped
    assert.deepEqual(edit(7, '{x|x ≠ 1}'), [t(7).id]);
    assert.deepEqual(edit(10, 'y = 3 ، وخط تقارب أفقي هوx = 0 له خط تقارب رأسي هو | {x | x ≠ 3} | {y | y ≠ 0}'), [t(10).id]);
    assert.deepEqual(edit(11, 'y = 0 ، وخط تقارب أفقي هوx = 1 له خط تقارب رأسي هو | {x | x ≠ 1} | {y | y > 0}'), [t(11).id]);
    assert.deepEqual(edit(13, 'f(x) = x-1, x ≠ 4'), [t(13).id]);
    assert.deepEqual(edit(15, 'f(x) = 3x , x ≠ -1'), [t(15).id]);                      // an exponent lost
    assert.deepEqual(verifiedDisagreements(lesson), []);
  });

  it('re-derives lesson 5.4’s inverses from their own stems, and catches each corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u5_l4').filter(
      i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'exercise',
    );
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b),
      [2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 21, 22, 25, 28]);
    assert.deepEqual(lesson.filter(i => i.status === 'verified').map(i => i.source.number).sort((a, b) => a - b),
      [2, 9, 11, 25, 28]);
    // Each rule as a JavaScript function, written apart from the extractor's SymPy.
    const js = (e: string) =>
      e.replace(/√/g, 'Math.sqrt').replace(/∛([a-zA-Z])/g, 'Math.cbrt($1)').replace(/∛/g, 'Math.cbrt')
        .replace(/([a-zA-Z])\^(\d+)/g, '($1**$2)').replace(/\^/g, '**').replace(/(\d|\))\s*(?=[a-zA-Z(])/g, '$1*');
    const fn = (v: string, body: string) => Function(v, `return (${js(body)});`) as (x: number) => number;
    const num = (s: string) => Function(`return (${s});`)() as number;
    const holds = (cond: string | undefined, x: number) => {
      if (!cond) return true;
      const two = /^(-?[\d./]+) ≤ x ≤ (-?[\d./]+)$/.exec(cond);
      if (two) return num(two[1]!) <= x + 1e-12 && x <= num(two[2]!) + 1e-12;
      const [, op, b] = /^x ([≤≥≠]) (-?[\d./]+)$/.exec(cond)!;
      return op === '≤' ? x <= num(b!) + 1e-12 : op === '≥' ? x >= num(b!) - 1e-12 : Math.abs(x - num(b!)) > 1e-12;
    };
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    const SAMPLES = [-3, -2.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 3, 4, 4.5, 5, 7, 9, 12, 20];
    for (const n of [9, 10, 11, 12, 13, 14, 15, 16, 21, 25]) {
      const i = t(n);
      const [, name, v, body, cond] = /^([a-zA-Z])\(([a-z])\) = ([^,]+)(?:, (.+))?$/.exec(i.stem)!;
      const [, iname, iv, ibody, icond] = /^([a-zA-Z])⁻¹\(([a-z])\) = ([^,]+)(?:, (.+))?$/.exec(i.computedAnswer)!;
      assert.equal(iname, name, i.id);
      const f = fn(v!, body!);
      const g = fn(iv!, ibody!);
      // the inverse undoes f on f's whole domain, and f's values all lie in the inverse's domain ...
      const xs = SAMPLES.filter(x => holds(cond, x) && Number.isFinite(f(x)));
      assert.ok(xs.length >= 3, `${i.id}: ${xs.length} samples`);
      for (const x of xs) {
        near(g(f(x)), x, `${i.id} at ${x}`);
        assert.ok(holds(icond, f(x)), `${i.id}: f(${x}) = ${f(x)} outside ${icond}`);
      }
      // ... and f undoes the inverse on the inverse's whole domain, so that domain is not too wide
      const ys = SAMPLES.filter(y => holds(icond, y) && Number.isFinite(g(y)));
      assert.ok(ys.length >= 3, `${i.id}: ${ys.length} samples`);
      for (const y of ys) near(f(g(y)), y, `${i.id} back at ${y}`);
    }
    const five = fn('x', '3(x/2 + 4)');
    for (const n of [5, 6]) {
      const [, at, value] = /^f\((-?\d+)\) = (-?\d+)$/.exec(t(n).computedAnswer)!;
      near(five(Number(at)), Number(value), String(n));
    }
    for (const n of [7, 8]) {
      const [, at, value] = /^f⁻¹\((-?\d+)\) = (-?\d+)$/.exec(t(n).computedAnswer)!;
      near(five(Number(value)), Number(at), String(n));
    }
    const eighteen = fn('x', 'x/(x - 1)');
    assert.equal(t(18).computedAnswer, '(f◦f)(x) = x');
    for (const x of [-2, 0.5, 3, 7]) near(eighteen(eighteen(x)), x, `18 at ${x}`);
    const C = fn('n', '(25 + 0.6n)/(100 + n)');
    const [, rule] = /^n\(C\) = (.+), n\(0\.5\) = 250 mL$/.exec(t(22).computedAnswer)!;
    const n22 = fn('C', rule!);
    for (const c of [0.3, 0.5, 0.55]) near(C(n22(c)), c, `22 at ${c}`);
    near(C(250), 0.5, '22 at 250 mL');
    // 28: f(g(x)) = g⁻¹(34) = 7 for x > 0
    near((5 * 0.6 - 1) ** 2 + 3, (34 + 1) / 5, '28');
    // 2: the inverse of a set of pairs swaps each pair
    const swapped = t(2).stem.replace(/\((-?\d+), (-?\d+)\)/g, '($2, $1)').replace(/^h =/, 'h⁻¹ =');
    const pairs = (s: string) => points(/\{(.+)\}/.exec(s)![1]!)!.join('|');
    assert.ok(t(2).computedAnswer.startsWith('h⁻¹ = {'));
    assert.equal(pairs(t(2).computedAnswer), pairs(swapped));
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(9, 'f -1 (x) = x + 7'), [t(9).id]);
    assert.deepEqual(edit(11, 'f -1 (x) = 2(x-3)'), [t(11).id]);
    assert.deepEqual(edit(11, 'g -1 (x) = 2(x-6)'), [t(11).id]);          // another function's inverse
    assert.deepEqual(edit(25, 'f -1 (x) = x2'), [t(25).id]);              // an exponent misread
    assert.deepEqual(edit(25, 'f -1 (x) = √x'), [t(25).id]);              // a root is never read
    assert.deepEqual(edit(2, 'h-1 = {(0, 0), (1, 1), (2, 16), (81, 3)}'), [t(2).id]);
    assert.deepEqual(edit(28, 'x = -0.2'), [t(28).id]);                   // the root x > 0 excludes
    assert.deepEqual(verifiedDisagreements(lesson), []);
  });

  it('re-derives the unit-5 test from its own stems, each item in its lesson, and catches each corruption', () => {
    const test = ['u5_l1', 'u5_l2', 'u5_l3', 'u5_l4', 'u5_l5'].flatMap(l =>
      bookItemsForLesson(`kbl-math-s2-nccd-${l}`).filter(i => /-u5l\d-t\d+$/.test(i.id)),
    );
    const t = (n: number) => test.find(i => i.source.number === n)!;
    assert.deepEqual(test.map(i => i.source.number).sort((a, b) => a - b),
      [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
    assert.deepEqual(test.filter(i => i.status === 'verified').map(i => i.source.number).sort((a, b) => a - b),
      [10, 11, 12, 13, 15, 19, 21]);
    const lessonOf: Record<number, number> = {
      1: 5, 2: 1, 3: 1, 5: 3, 6: 4, 7: 2, 8: 5, 9: 2, 10: 1, 11: 1, 12: 2, 13: 2,
      14: 5, 15: 5, 16: 5, 17: 5, 18: 4, 19: 3, 20: 3, 21: 4,
    };
    for (const i of test) {
      assert.equal(i.lessonId, `kbl-math-s2-nccd-u5_l${lessonOf[i.source.number]}`, i.id);
      assert.equal(i.kind, i.options ? 'unit-test-mcq' : 'unit-test', i.id);
      assert.equal(i.check, null, i.id);
    }
    assert.equal(bookCitation(t(1), 'ar'), 'كتاب الطالب ص ٥٠، اختبار نهاية الوحدة ٥، س ١');
    // Each expression as a JavaScript function, written apart from the extractor's SymPy.
    const js = (e: string) =>
      e.replace(/√/g, 'Math.sqrt').replace(/([a-zA-Z])\^(\d+)/g, '($1**$2)').replace(/\)\^(\d+)/g, ')**$1')
        .replace(/(\d|\))\s*(?=[a-zA-Z(√])/g, '$1*').replace(/x\s*(?=\()/g, 'x*');
    const fn = (v: string, body: string) => Function(v, `return (${js(body)});`) as (x: number) => number;
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a} ≠ ${b}`);
    const defs = (stem: string) => Object.fromEntries(stem.split('\n').flatMap(l => {
      const m = /^([a-z])\(x\) = ([^,]+)/.exec(l);
      return m ? [[m[1]!, fn('x', m[2]!)]] : [];
    }));
    const XS = [-2.5, -1.5, 0, 0.5, 3, 7];
    // the multiple choice: the key is the one option that holds, by a computation of its own
    const key = (n: number) => t(n).computedAnswer;
    for (const opt of t(1).options!) {
      const T = fn('n', opt.split(' = ')[1]!);
      assert.equal([1, 2, 3, 4].every((n, k) => T(n) === [11, 20, 35, 56][k]), opt === key(1), `1: ${opt}`);
    }
    assert.equal(key(2), String(defs(t(2).stem)['f']!(-2)));
    const f3 = defs(t(3).stem);
    for (const opt of t(3).options!) {
      const o = fn('x', opt.replace(/–/g, '-'));
      assert.equal(XS.every(x => Math.abs(o(x) - (f3['f']!(x) - f3['g']!(x))) < 1e-9), opt === key(3), `3: ${opt}`);
    }
    const f5 = defs(t(5).stem);
    assert.equal(key(5), String(f5['h']!(f5['f']!(3))));
    assert.equal(defs(t(6).stem)['f']!(Number(key(6))), 4);
    const r7 = fn('x', t(7).stem.split(' = ')[1]!);
    near(r7(1e9), Number(key(7).slice(4)), '7 at infinity');
    assert.equal(key(8), String(10 * 9));                                  // 0, 2, 6, 12, 20: n(n - 1)
    const f9 = fn('x', t(9).stem.split(' = ')[1]!);
    assert.ok(!Number.isFinite(f9(-2)) && !Number.isFinite(f9(5)) && Number.isFinite(f9(3)), '9');
    assert.equal(key(9), '{x | x ≠ -2, x ≠ 5}');
    // 10-11: the asked expression in the definitions, by value
    const rhs = (n: number) => fn('x', key(n).split(' = ')[1]!);
    const d10 = defs(t(10).stem);
    for (const x of XS) near(rhs(10)(x), x ** 2 * d10['f']!(x) + d10['g']!(x), `10 at ${x}`);
    const d11 = defs(t(11).stem);
    for (const x of XS) near(rhs(11)(x), d11['h']!(x) * d11['j']!(x), `11 at ${x}`);
    // 12: dividend = divisor · quotient + remainder, and the printed line names this division
    const [, num, den] = /^\((.+)\) ÷ \((.+)\)$/.exec(t(12).stem)!;
    const [, q, r] = /^ناتج القسمة:\n(.+)\nالباقي:\n(.+)$/.exec(key(12))!;
    for (const x of XS) near(fn('x', den!)(x) * fn('x', q!)(x) + Number(r), fn('x', num!)(x), `12 at ${x}`);
    const [left, , divisor] = t(12).printedAnswer!.replace(/–/g, '-').split(/ = | \/ /);
    assert.equal(polyIn(left!, 'x'), polyIn(num!.replace(/\^/g, ''), 'x'));
    assert.equal(polyIn(divisor!, 'x'), polyIn(den!, 'x'));
    // 13: vertical at 2, horizontal y = 0, every other value taken
    const f13 = fn('x', t(13).stem.split(' = ')[1]!);
    assert.ok(!Number.isFinite(f13(2)) && Math.abs(f13(2 + 1e-7)) > 1e6, '13 vertical');
    near(f13(1e12), 0, '13 horizontal');
    for (const y of [-3, -0.5, 0.5, 8]) near(f13(2 - 4 / y), y, `13 reaches ${y}`);
    // 14-17: 3n + 2 fits the table, and the asked terms and count follow from it
    const T = (n: number) => 3 * n + 2;
    assert.deepEqual([1, 2, 3].map(T), [5, 8, 11]);
    assert.equal(key(15), 'T(n) = 3n + 2');
    assert.equal(key(14), `T(4) = ${T(4)}, T(5) = ${T(5)}`);
    assert.equal(key(16), `T(13) = ${T(13)}`);
    assert.ok(T(66) >= 200 && T(65) < 200, '17');
    assert.equal(key(17), 'n = 66');
    // 18, 21: the inverse undoes the function on its domain, and the written domain is the range
    const g = defs(t(18).stem)['g']!;
    const g18 = fn('x', /= ([^,]+),/.exec(key(18))![1]!);
    for (const x of [-3, -0.5, 0.5, 4]) near(g18(g(x)), x, `18 at ${x}`);
    assert.ok(key(18).endsWith(', x ≠ 2'));
    const f21 = defs(t(21).stem)['f']!;
    const i21 = fn('x', /= ([^,]+),/.exec(key(21))![1]!);
    for (const x of [-5, 0, 3, 4]) near(i21(f21(x)), x, `21 at ${x}`);
    for (const y of [0, 1, 2.5, 6]) near(f21(i21(y)), y, `21 back at ${y}`);
    assert.ok(key(21).endsWith(', x ≥ 0'));
    // 19-20: the compositions, right to left
    const d20 = defs(t(20).stem);
    for (const x of XS) {
      near(fn('x', key(19).split(' = ')[1]!)(x), d20['f']!(d20['f']!(x)), `19 at ${x}`);
      if (x !== 0.5) near(fn('x', key(20).split(' = ')[1]!)(x), d20['g']!(d20['f']!(x)), `20 at ${x}`);
    }
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(10, '2x4 + 2x3 + x2 -7x + 4'), [t(10).id]);               // a constant off
    assert.deepEqual(edit(11, '12x5 -16x4 + 6x3 + 7x2 -20'), [t(11).id]);           // an x lost
    assert.deepEqual(edit(12, '8x3 + 12x – 5 = 4x2 -6x + 15 + -49 / 2x + 3'), [t(12).id]);   // arithmetic fails
    assert.deepEqual(edit(12, '8x3 + 12x – 4 = 4x2 -6x + 15 + -49 / 2x + 3'), [t(12).id]);   // another division
    assert.deepEqual(edit(13, 'y = 0 ، وخط تقارب أفقي هوx = -2 لهذا الاقتران خط تقارب رأسي هو | .{x|x ≠ 2} ؛ أي | .{y|y ≠ 0} ؛ أي'), [t(13).id]);
    assert.deepEqual(edit(15, 'T(n) = 3n + 5'), [t(15).id]);
    assert.deepEqual(edit(19, '(f◦f )(x) = 16x -12'), [t(19).id]);
    assert.deepEqual(edit(21, 'f -1 (x) = -x2 + 4, x ≤ 0'), [t(21).id]);           // the domain flipped
    assert.deepEqual(edit(21, 'f -1 (x) = -x2 + 4'), [t(21).id]);                  // the domain lost
    assert.deepEqual(verifiedDisagreements(test), []);
  });

  it('re-derives lesson 7.1’s vectors from their own stems, and catches each corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u7_l1');
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 14, 15, 16, 17, 18, 19, 22, 24, 25, 26, 27, 28, 29, 30]);
    assert.deepEqual(lesson.filter(i => i.status === 'verified').map(i => i.source.number).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 29, 30]);
    for (const i of lesson) {
      assert.deepEqual([i.kind, i.check], ['exercise', null], i.id);
      assert.equal(ARABIC.test(i.stem), false, i.id);
    }
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
    const num = (s: string) => {
      const v = radicalValue(s);
      assert.notEqual(v, null, s);
      return v!;
    };
    const vec = (s: string) => {
      const m = /〈(.+?),\s*(.+)〉/.exec(s)!;
      return [num(m[1]!), num(m[2]!)] as const;
    };
    const pointsIn = (stem: string) => Object.fromEntries(
      [...stem.matchAll(/([A-Z])\((-?[\d./]+), (-?[\d./]+|[a-z])\)/g)].map(m => [m[1]!, [m[2]!, m[3]!]]));
    // 1-6: AB = B - A from the stem's points, and its length by Pythagoras
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const p = pointsIn(t(n).stem);
      const [, vector, mag] = /^AB = (〈.+〉)\n\|AB\| = (.+)$/.exec(t(n).computedAnswer)!;
      const want = [num(p['B']![0]!) - num(p['A']![0]!), num(p['B']![1]!) - num(p['A']![1]!)];
      const [vx, vy] = vec(vector!);
      near(vx, want[0]!, `${n} x`);
      near(vy, want[1]!, `${n} y`);
      near(num(mag!), Math.hypot(want[0]!, want[1]!), `${n} |AB|`);
    }
    // 14-19: the length of the written vector
    for (const n of [14, 15, 16, 17, 18, 19]) {
      const [x, y] = vec(t(n).stem);
      near(num(t(n).computedAnswer.replace('|v| = ', '')), Math.hypot(x, y), `${n}`);
    }
    // 22: M is the midpoint of F(4, 2) and G(2, 6); OM is its position vector
    assert.match(t(22).instruction, /M نقطة منتصف FG/);
    assert.equal(t(22).computedAnswer, `OM = 〈${(4 + 2) / 2}, ${(2 + 6) / 2}〉`);
    assert.equal(t(24).computedAnswer, 'v = 〈27, 25〉 km/h');
    // 25-27: r(cos θ, sin θ), to two places where the book's angle is not a right angle's multiple
    const polar = (r: number, deg: number) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
    for (const [n, r, deg] of [[25, 350, 63], [27, 10, 320]] as const) {
      const approx = /≈ 〈(.+), (.+)〉/.exec(t(n).computedAnswer)!;
      const [x, y] = polar(r, deg);
      assert.equal(approx[1], x!.toFixed(2), `${n} x`);
      assert.equal(approx[2], y!.toFixed(2), `${n} y`);
    }
    assert.ok(t(25).computedAnswer.endsWith(' N'));
    const [x26, y26] = polar(27, 90);
    assert.equal(t(26).computedAnswer, `v = 〈${Math.round(x26!)}, ${Math.round(y26!)}〉`);
    near(x26!, 0, '26 x');
    // 28: 248 m east then 562 m south, from the start
    assert.match(t(28).instruction, /شرقًا \(E\).*جنوبًا \(S\)/);
    assert.equal(t(28).computedAnswer, `〈${248}, ${-562}〉 m`);
    // 29: B(3, y) is √13 from A(1, 2) for exactly the keyed y; 30: |〈4, b〉| = 5 for exactly the keyed b
    const ys = [...t(29).computedAnswer.matchAll(/B\(3, (-?\d+)\)/g)].map(m => Number(m[1]));
    assert.deepEqual(ys, [-1, 5]);
    for (const y of ys) near(Math.hypot(3 - 1, y - 2), Math.sqrt(13), `29 y = ${y}`);
    for (let y = -20; y <= 20; y++) if (!ys.includes(y)) assert.ok(Math.abs(Math.hypot(2, y - 2) - Math.sqrt(13)) > 1e-9);
    const bs = t(30).computedAnswer.split(', ').map(p => Number(p.split(' = ')[1]));
    assert.deepEqual(bs, [-3, 3]);
    for (const b of bs) near(Math.hypot(4, b), 5, `30 b = ${b}`);
    const edit = (n: number, printedAnswer: string) => verifiedDisagreements([{ ...t(n), printedAnswer }]);
    assert.deepEqual(edit(1, '〈2 , -6〉 |u| = 2 √11'), [t(1).id]);                 // another magnitude
    assert.deepEqual(edit(3, '〈3, 2〉 |u| = √13'), [t(3).id]);                     // the components swapped
    assert.deepEqual(edit(4, '〈1 , 4〉 |u| = √17'), [t(4).id]);                    // a sign lost
    assert.deepEqual(edit(6, '〈4, 1 / 2 〉 |u| = √145 / 3'), [t(6).id]);            // another fraction
    assert.deepEqual(edit(29, '.(3,-1) ، أو(3, 4) هما: B إذن، إحداثيا'), [t(29).id]);
    assert.deepEqual(edit(29, '.(3,-1) ، أو(3, 5) هما: A إذن، إحداثيا'), [t(29).id]);   // another point
    assert.deepEqual(edit(30, 'b = ±4'), [t(30).id]);
    assert.deepEqual(verifiedDisagreements([...lesson]), []);
    assert.equal(bookCitation(t(1), 'ar'), 'كتاب الطالب ص ٨٦، س ١');
    assert.equal(bookCitation(t(29), 'ar'), 'كتاب الطالب ص ٨٧، س ٢٩');
  });

  it('re-derives lesson 7.2’s vector sums, lengths, system and trip from their own stems, and catches corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u7_l2');
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b),
      [12, 13, 14, 15, 20, 21, 22, 23, 25, 27, 33]);
    for (const i of lesson) {
      // nothing here is verified: the guide prints 12-15 bare and sends the rest to an appendix with no text
      assert.deepEqual([i.kind, i.status, i.check, i.printedAnswer], ['exercise', 'computed', null, null], i.id);
      assert.equal(ARABIC.test(i.stem), false, i.id);
    }
    const num = (s: string) => {
      const v = radicalValue(s);
      assert.notEqual(v, null, s);
      return v!;
    };
    /** Evaluate `4d - 3e` (or `1/3 e`) over the stem's written vectors, by splitting at the signs. */
    const evalExpr = (expr: string, defs: Record<string, readonly [number, number]>) => {
      let x = 0;
      let y = 0;
      for (const term of expr.replace(/\s+/g, '').match(/[+-]?[^+-]+/g)!) {
        const m = /^([+-]?)([\d./]*)([a-z])$/.exec(term)!;
        const k = (m[1] === '-' ? -1 : 1) * (m[2] ? num(m[2]) : 1);
        x += k * defs[m[3]!]![0];
        y += k * defs[m[3]!]![1];
      }
      return [x, y] as const;
    };
    const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);
    /** The answer of an `ops` item recomputed from its stem; the list of the lines that disagree with the key. */
    const opsDisagreements = (stem: string, key: string) => {
      const defs: Record<string, readonly [number, number]> = {};
      const wants: string[] = [];
      for (const line of stem.split('\n')) {
        const m = /^([a-z]) = 〈(.+?), (.+)〉$/.exec(line);
        if (m) defs[m[1]!] = [num(m[2]!), num(m[3]!)];
        else wants.push(line);
      }
      const keyLines = key.split('\n');
      const bad: string[] = [];
      if (keyLines.length !== wants.length) return ['lines'];
      wants.forEach((w, i) => {
        const bars = /^\|.*\|$/.test(w);
        const [x, y] = evalExpr(bars ? w.slice(1, -1) : w, defs);
        const got = keyLines[i]!;
        if (!got.startsWith(`${w} = `)) return void bad.push(w);
        const rhs = got.slice(w.length + 3);
        if (bars) {
          if (Math.abs(num(rhs) - Math.hypot(x, y)) > 1e-9) bad.push(w);
        } else {
          const m = /^〈(.+?), (.+)〉$/.exec(rhs);
          if (!m || Math.abs(num(m[1]!) - x) > 1e-9 || Math.abs(num(m[2]!) - y) > 1e-9) bad.push(w);
        }
      });
      return bad;
    };
    for (const n of [12, 13, 14, 15, 21, 22, 23, 25, 27]) {
      assert.deepEqual(opsDisagreements(t(n).stem, t(n).computedAnswer), [], String(n));
    }
    // a stem keeps only the vectors its expressions use
    for (const n of [12, 13, 14, 15, 21, 22, 23, 25, 27]) {
      const lines = t(n).stem.split('\n');
      const rest = lines.filter(l => !l.includes('〈')).join('');
      for (const l of lines.filter(l => l.includes('〈'))) assert.ok(rest.includes(l[0]!), `${n}: ${l}`);
    }
    // the book's own data, read straight from the stems
    assert.equal(t(12).computedAnswer, 'a + c = 〈43, -87〉');
    assert.equal(t(15).computedAnswer, 'a + b - 2c = 〈-49, -67〉');
    assert.equal(t(27).computedAnswer, '|1/3 e| = √185/3\n|4d - 3e| = √3769');
    // each corruption is caught: a sign, a swapped component, another coefficient, another length, a missing line
    assert.deepEqual(opsDisagreements(t(13).stem, 'b - a = 〈-99, -103〉'), ['b - a']);
    assert.deepEqual(opsDisagreements(t(13).stem, 'b - a = 〈103, -99〉'), ['b - a']);
    assert.deepEqual(opsDisagreements(t(14).stem, '3c + b = 〈-38, 29〉'), ['3c + b']);
    assert.deepEqual(opsDisagreements(t(27).stem, '|1/3 e| = √185/3\n|4d - 3e| = √3770'), ['|4d - 3e|']);
    assert.deepEqual(opsDisagreements(t(27).stem, '|1/3 e| = √185'), ['lines']);
    assert.deepEqual(opsDisagreements(t(23).stem, 'f - e = 〈5, 6〉'), ['e - f']);      // the wrong expression
    // 24 is 23 with its operands swapped and 26 repeats 21's givens: both left out, as near-duplicates
    assert.ok(!lesson.some(i => [24, 26].includes(i.source.number)));
    // 20: the two pairs solve both equations, and they are every real solution (y = 3x - 7, x² - 3x + 2 = 0)
    const pairs = t(20).computedAnswer.split('\n').map(l => {
      const m = /^x = (-?\d+), y = (-?\d+)$/.exec(l)!;
      return [Number(m[1]), Number(m[2])] as const;
    });
    for (const [x, y] of pairs) {
      near(3 * x - y, 7, `20: 3x - y at ${x}`);
      near(y - x * x, -5, `20: y - x² at ${x}`);
    }
    assert.deepEqual(pairs.map(p => p[0]), [(3 - Math.sqrt(9 - 8)) / 2, (3 + Math.sqrt(9 - 8)) / 2]);
    assert.match(t(20).stem, /〈7, -5〉 = 〈3x - y, y - x\^2〉/);
    // 33: 40 km south then 70 km east is 〈70, -40〉, and its length is √(70² + 40²) = 10√65
    assert.match(t(33).instruction, /40 km جنوبًا \(S\).*70 km.*\(E\)/);
    assert.equal(t(33).stem, 'S 40 km\nE 70 km');
    assert.equal(t(33).computedAnswer, '〈70, -40〉 km\n|v| = 10√65 km');
    near(10 * Math.sqrt(65), Math.hypot(70, 40), '33 |v|');
    assert.equal(bookCitation(t(12), 'ar'), 'كتاب الطالب ص ٩٤، س ١٢');
    assert.equal(bookCitation(t(33), 'ar'), 'كتاب الطالب ص ٩٥، س ٣٣');
    assert.deepEqual(verifiedDisagreements([...lesson]), []);
  });

  it('re-derives lesson 7.3’s dot products, angles, verdict, unknowns, work and triangle from their stems, and catches corruption', () => {
    const lesson = bookItemsForLesson('kbl-math-s2-nccd-u7_l3');
    const t = (n: number) => lesson.find(i => i.source.number === n)!;
    assert.deepEqual(lesson.map(i => i.source.number).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 22, 23]);
    // verified only where the guide names or works out the value: 10, 11 and 12
    assert.deepEqual(lesson.filter(i => i.status === 'verified').map(i => i.source.number).sort((a, b) => a - b), [10, 11, 12]);
    for (const i of lesson) {
      assert.deepEqual([i.kind, i.check], ['exercise', null], i.id);
      assert.equal(ARABIC.test(i.stem), false, i.id);
    }
    const near = (a: number, b: number, what: string, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${what}: ${a} ≠ ${b}`);
    const deg = (r: number) => (r * 180) / Math.PI;
    const dot = (u: readonly number[], v: readonly number[]) => u[0]! * v[0]! + u[1]! * v[1]!;
    const norm = (u: readonly number[]) => Math.hypot(u[0]!, u[1]!);
    const angle = (u: readonly number[], v: readonly number[]) => deg(Math.acos(dot(u, v) / (norm(u) * norm(v))));
    /** `a = 〈x, y〉` lines of a stem as numbers. */
    const defs = (stem: string) => {
      const out: Record<string, readonly [number, number]> = {};
      for (const m of stem.matchAll(/^([a-z]) = 〈(-?[\d.]+), (-?[\d.]+)〉$/gm)) out[m[1]!] = [Number(m[2]), Number(m[3])];
      return out;
    };
    const tenth = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

    // 1-4: a • b of the two written vectors, each recomputed from its stem
    for (const n of [1, 2, 3, 4]) {
      const d = defs(t(n).stem);
      const [p, q] = Object.keys(d);
      assert.equal(t(n).stem.split('\n')[2], `${p} • ${q}`, String(n));
      assert.equal(t(n).computedAnswer, `${p} • ${q} = ${dot(d[p!]!, d[q!]!)}`, String(n));
    }
    assert.deepEqual([1, 2, 3, 4].map(n => Number(t(n).computedAnswer.split(' = ')[1])), [0, 71, 338, 359]);
    // 5, 6: |a||b|cos θ
    for (const [n, ra, rb, th] of [[5, 9, 6, 42], [6, 34, 76, 120]] as const) {
      assert.equal(t(n).stem, `|a| = ${ra}\n|b| = ${rb}\nθ = ${th}°`);
      const v = ra * rb * Math.cos((th * Math.PI) / 180);
      const tail = t(n).computedAnswer.split(' ').slice(-1)[0]!;
      near(Number(tail), Math.round(v * 100) / 100, `${n}: a • b`, 1e-9);
    }
    assert.equal(t(6).computedAnswer, 'a • b = 34 × 76 × cos 120° = -1292');      // cos 120° = -1/2: an exact value
    // 7, 8, 9: the angle between the written vectors, to a tenth (9 and 8 are exactly perpendicular)
    {
      const d = defs(t(7).stem);
      assert.equal(t(7).computedAnswer, `θ ≈ ${tenth(angle(d.a!, d.b!))}°`);
    }
    for (const n of [8, 9]) {
      const d = defs(t(n).stem);
      const [p, q] = Object.keys(d);
      assert.equal(dot(d[p!]!, d[q!]!), 0, `${n} is perpendicular`);
      assert.equal(t(n).computedAnswer, `${p} • ${q} = 0\nθ = 90°`);
    }
    // 10: a • e = 1, not zero, so not perpendicular: one of two whole-line labels
    {
      const d = defs(t(10).stem);
      assert.equal(dot(d.a!, d.e!), 1);
      assert.equal(t(10).computedAnswer, 'a • e = 1\nغير متعامدين');
      assert.equal(t(10).printedAnswer?.includes('a . e = 1'), true);
    }
    // 11: r ⊥ s, 3b - 4(b + 2) = 0, so b = -8, and then r • s really is 0
    assert.equal(t(11).stem, 'r = 〈3, -4〉\ns = 〈b, b + 2〉\nr ⊥ s');
    assert.equal(t(11).computedAnswer, 'b = -8');
    near(dot([3, -4], [-8, -8 + 2]), 0, '11: r • s at b = -8');
    // 12: cos θ = W / (|F||d|) with the distance in metres, and the guide's own worked line holds
    assert.equal(t(12).stem, '|F| = 34 N\n|d| = 12 km\nW = 46 J');
    near(46 / (34 * 12000), 46 / 408000, '12: cos θ');
    assert.equal(t(12).computedAnswer, `θ ≈ ${deg(Math.acos(46 / 408000)).toFixed(4)}°`);
    assert.equal(t(12).computedAnswer, 'θ ≈ 89.9935°');
    // 16: W = 70 × 18 × cos 54° = 740.6 J, and the guide's printed «≈ 740» is not it, so it is not verified
    near(70 * 18 * Math.cos((54 * Math.PI) / 180), 740.6, '16: W', 0.05);
    assert.equal(t(16).computedAnswer, 'W = 70 × 18 × cos 54° ≈ 740.6 J');
    assert.equal(t(16).status, 'computed');
    // 22: two equal sides and every angle, from the vertices (the three angles add up to 180°)
    {
      const P = { A: [6, -2], B: [1, 5], C: [-4, -2] } as const;
      const e = (p: readonly number[], q: readonly number[]) => [q[0]! - p[0]!, q[1]! - p[1]!] as const;
      near(norm(e(P.A, P.B)), Math.sqrt(74), '22: |AB|');
      near(norm(e(P.B, P.C)), Math.sqrt(74), '22: |BC|');
      near(norm(e(P.A, P.C)), 10, '22: |AC|');
      const A = angle(e(P.A, P.B), e(P.A, P.C));
      const B = angle(e(P.B, P.A), e(P.B, P.C));
      const C = angle(e(P.C, P.A), e(P.C, P.B));
      near(A + B + C, 180, '22: angle sum');
      assert.equal(t(22).computedAnswer, `|AB| = √74\n|BC| = √74\n|AC| = 10\nA ≈ ${tenth(A)}°\nB ≈ ${tenth(B)}°\nC ≈ ${tenth(C)}°`);
    }
    // 23: a ∥ b, -1 · -3 - r · 2 = 0, so r = 3/2
    assert.equal(t(23).computedAnswer, 'r = 3/2');
    near(-1 * -3 - 1.5 * 2, 0, '23: cross product');
    // each corruption is caught by the same recomputation
    assert.notEqual(`a • b = ${dot([6, 8], [4, 3])}`, t(1).computedAnswer);                    // a sign dropped
    assert.notEqual(`θ ≈ ${tenth(180 - angle([7, 10], [4, -10]))}°`, t(7).computedAnswer);   // the supplement
    assert.notEqual('b = 8', t(11).computedAnswer);                                              // the sign of b
    assert.notEqual(`θ ≈ ${deg(Math.acos(46 / 408)).toFixed(4)}°`, t(12).computedAnswer);       // km read as m
    assert.notEqual(dot([11, -8], [3, 4]), 0);                                                   // 10 is not perpendicular
    assert.equal(bookCitation(t(10), 'ar'), 'كتاب الطالب ص ١٠٠، س ١٠');
    assert.equal(bookCitation(t(12), 'ar'), 'كتاب الطالب ص ١٠١، س ١٢');
    assert.deepEqual(verifiedDisagreements([...lesson]), []);
    // the comparison of the three verified items by value: each corruption of the key or the printed line is caught
    const edit = (n: number, over: Partial<BookItem>) => [{ ...t(n), ...over }];
    assert.deepEqual(verifiedDisagreements(edit(10, { computedAnswer: 'a • e = 1\nمتعامدان' })), [t(10).id]);
    assert.deepEqual(verifiedDisagreements(edit(10, { computedAnswer: 'a • e = 2\nغير متعامدين' })), [t(10).id]);
    assert.deepEqual(verifiedDisagreements(edit(10, { computedAnswer: 'e • a = 1\nغير متعامدين' })), [t(10).id]);
    assert.deepEqual(verifiedDisagreements(edit(11, { computedAnswer: 'b = 8' })), [t(11).id]);
    assert.deepEqual(verifiedDisagreements(edit(11, { computedAnswer: 'r = -8' })), [t(11).id]);
    assert.deepEqual(verifiedDisagreements(edit(12, { computedAnswer: 'θ ≈ 89.9936°' })), [t(12).id]);
    assert.deepEqual(verifiedDisagreements(edit(12, { printedAnswer: 'θ = cos -1 (46 / 408000) ≈ 89.9936°' })), [t(12).id]);
    assert.deepEqual(verifiedDisagreements(edit(12, { printedAnswer: 'θ = cos -1 (47 / 408000) ≈ 89.9935°' })), [t(12).id]);
  });

  it('draws only the graph questions whose curve the question fixes, and never verifies them', () => {
    const drawn = items.filter(i => i.visual);
    assert.deepEqual(drawn.map(i => i.id).sort(), [
      'bi-math-s2-student-book-u6l1-t29',
      'bi-math-s2-student-book-u6l2-t32',
      'bi-math-s2-student-book-u6l2-t33',
      'bi-math-s2-student-book-u6l3-t34',
    ]);
    for (const i of drawn) {
      assert.equal(i.visual!.kind, 'function-graph', i.id);
      assert.deepEqual([i.kind, i.status, i.check], ['unit-test', 'computed', null], i.id);
    }
    // 26-28's curve has no formula: no drawing, no item
    for (const n of [26, 27, 28]) assert.ok(!items.some(i => i.id === `bi-math-s2-student-book-u6l3-t${n}`), String(n));
  });

  it('serves the unit-6 test’s six multiple choice as computed, across lessons 6.1-6.3', () => {
    const choices = ['u6_l1', 'u6_l2', 'u6_l3'].flatMap(l =>
      bookItemsForLesson(`kbl-math-s2-nccd-${l}`).filter(
        i => i.source.sourceId === 'math-s2-student-book' && i.kind === 'unit-test-mcq',
      ),
    );
    assert.deepEqual(choices.map(i => i.source.number).sort((a, b) => a - b), [1, 2, 3, 4, 30, 31]);
    for (const i of choices) {
      // the guide circles its key, which the text layer does not carry: never verified
      assert.deepEqual([i.status, i.printedAnswer, i.check], ['computed', null, null], i.id);
      assert.equal(bookStatusLabel(i, 'ar'), 'الحل محسوب من نص السؤال');
    }
    const three = choices.find(i => i.source.number === 3)!;
    assert.equal(bookCitation(three, 'ar'), 'كتاب الطالب ص ٧٦، اختبار نهاية الوحدة ٦، س ٣');
  });

  it('labels what is not verified, and says nothing about what is', () => {
    const computed = items.find(i => i.status === 'computed')!;
    assert.equal(bookStatusLabel(computed, 'ar'), 'الحل محسوب من نص السؤال');
    assert.equal(bookStatusLabel({ ...computed, status: 'verified' }, 'ar'), null);
  });
});

describe('displayMath — typing notation to display notation', () => {
  it('turns ^digits into superscripts', () => {
    assert.equal(displayMath('x^2'), 'x²');
    assert.equal(displayMath('x^12'), 'x¹²');
    assert.equal(displayMath('y^2 = 0.5x^2'), 'y² = 0.5x²');
    assert.equal(displayMath('a^0 b^3 c^45 d^6789'), 'a⁰ b³ c⁴⁵ d⁶⁷⁸⁹');
  });

  it('turns every ASCII hyphen into a minus sign', () => {
    assert.equal(displayMath('y = x^2 - 3x + 2'), 'y = x² − 3x + 2');
    assert.equal(displayMath('y = -x^2 -5x- 6'), 'y = −x² −5x− 6');
    assert.equal(displayMath('(1, 4), (-5, -20)'), '(1, 4), (−5, −20)');
  });

  it('closes the gap in f (x)', () => {
    assert.equal(displayMath('f (x) = -6x'), 'f(x) = −6x');
    assert.equal(displayMath('f (x) = 3.2x'), 'f(x) = 3.2x');
  });

  it('leaves everything else alone', () => {
    for (const same of ["√2 + 3", "x/2 = 0.75", "f'(x) = 2x", "2x + y = 7", "x ^ y", "x^", "g (x)", ""]) {
      assert.equal(displayMath(same), same);
    }
    assert.equal(displayMath('x^2\ny = 3'), 'x²\ny = 3');
  });

  it('is idempotent', () => {
    const once = displayMath('f (x) = -x^2 - 3');
    assert.equal(displayMath(once), once);
  });
});

/** A synthetic unit-test short-answer item, so the reader can be tested apart from the served data. */
const unitTestOpen = (id: string, over: Partial<BookItem> = {}): BookItem => ({
  id,
  lessonId: 'kbl-synthetic-lesson',
  source: { sourceId: 'math-s1-teacher-guide', page: 47, bookPage: 47, unit: 1, number: 6 },
  kind: 'unit-test',
  instruction: 'أحل نظام المعادلتين الآتي',
  stem: 'y = 4x\ny = 5 - x^2',
  printedAnswer: '(1, 4), (-5, -20)',
  computedAnswer: '(1, 4), (-5, -20)',
  check: null,
  tier: 'medium',
  tierSource: 'default',
  status: 'verified',
  verificationSource: 'sympy+book',
  ...over,
});

describe('book items — the unit-test short-answer kind', () => {
  it('cites like the unit-test multiple choice, not like the exercise book', () => {
    const open = unitTestOpen('syn-1');
    assert.equal(bookCitation(open, 'ar'), 'اختبار نهاية الوحدة ١، س ٦');
    assert.equal(bookCitation(open, 'en'), 'Unit 1 test, Q6');
    const mcq = items.find(i => i.kind === 'unit-test-mcq')!;
    const sameSlot = { ...mcq, source: { ...mcq.source, ...open.source } };
    assert.equal(bookCitation(open, 'ar'), bookCitation(sameSlot, 'ar'));
    assert.equal(bookCitation(open, 'en'), bookCitation(sameSlot, 'en'));
  });

  it('is taken by kind from an injected pool, once, and not by the other kinds', () => {
    const pool = [
      unitTestOpen('syn-a'),
      unitTestOpen('syn-b'),
      unitTestOpen('syn-ex', { kind: 'exercise' }),
    ];
    const session = new Set<string>();
    const lessonId = 'kbl-synthetic-lesson';
    const first = takeBookItem({ lessonId, kind: 'unit-test', session, rng: () => 0, pool });
    assert.equal(first?.id, 'syn-a');
    const second = takeBookItem({ lessonId, kind: 'unit-test', session, rng: () => 0, pool });
    assert.equal(second?.id, 'syn-b');
    assert.equal(takeBookItem({ lessonId, kind: 'unit-test', session, pool }), null);
    assert.equal(takeBookItem({ lessonId, kind: 'unit-test-mcq', session: new Set(), pool }), null);
  });

  it('accepts a list of kinds, drawing from their union', () => {
    const pool = [
      unitTestOpen('syn-ex', { kind: 'exercise' }),
      unitTestOpen('syn-ut'),
      unitTestOpen('syn-mcq', { kind: 'unit-test-mcq' }),
    ];
    const lessonId = 'kbl-synthetic-lesson';
    const got = new Set<string>();
    const session = new Set<string>();
    for (let n = 0; n < 3; n++) {
      const item = takeBookItem({ lessonId, kind: ['exercise', 'unit-test'], session, rng: () => 0, pool });
      if (item) got.add(item.id);
    }
    assert.deepEqual([...got].sort(), ['syn-ex', 'syn-ut']);
  });

  it('a one-element list draws exactly what the single kind draws', () => {
    const lessonId = 'kbl-math-s1-nccd-u1_l1';
    for (const r of [0, 0.3, 0.5, 0.99]) {
      const single = takeBookItem({ lessonId, kind: 'exercise', session: new Set(), rng: () => r });
      const list = takeBookItem({ lessonId, kind: ['exercise'], session: new Set(), rng: () => r });
      assert.equal(list?.id, single?.id);
    }
  });

  it('a pool given explicitly replaces the lesson lookup', () => {
    assert.equal(takeBookItem({ lessonId: null, kind: 'unit-test', session: new Set(), pool: [unitTestOpen('x')] })?.id, 'x');
  });
});
