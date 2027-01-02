/**
 * Parse a slide line into renderable math structure.
 *
 * The projector used to draw equations as flat strings — "3x^2/4" projected
 * with a caret and a slash reads as typing, not mathematics, and Grade 10 is
 * exactly where fractions, powers and roots become the whole lesson. This
 * parser finds those constructs so MathText can draw them properly (stacked
 * fraction bars, raised exponents, a real radical with an overline).
 *
 * Deliberately conservative: anything not confidently recognized stays plain
 * text, rendered exactly as before. A parser that guesses wrong on prose
 * would corrupt every non-math line it touches, so the failure mode here is
 * always "looks like today", never "looks mangled".
 *
 * Pure logic, no React — node:test covers it directly.
 */

export type MathNode =
  | { kind: 'text'; text: string }
  | { kind: 'sup'; base: string; exp: string }
  | { kind: 'frac'; num: MathNode[]; den: MathNode[] }
  | { kind: 'root'; body: MathNode[] };

/** Letters that act as variables in this curriculum: latin plus س ص ع ن. */
const VAR = 'a-zA-Zسصعن';
/** Latin and Arabic-Indic digits — slides may carry either at display time. */
const DIGIT = '0-9٠-٩';

const SIMPLE_TOKEN = new RegExp(`^(?:[${DIGIT}]+(?:[.,][${DIGIT}]+)?|[${VAR}])$`, 'u');
const EXP_TOKEN = new RegExp(`^[+-]?[${DIGIT}${VAR}]+$`, 'u');

/** Match a balanced parenthesized group starting at `i` (must be '('). */
function matchParen(s: string, i: number): string | null {
  if (s[i] !== '(') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '(') depth++;
    else if (s[j] === ')') {
      depth--;
      if (depth === 0) return s.slice(i + 1, j);
    }
  }
  return null;
}

function isTokenChar(c: string): boolean {
  return new RegExp(`[${DIGIT}${VAR}]`, 'u').test(c);
}

function isDigitChar(c: string | undefined): boolean {
  return c !== undefined && new RegExp(`[${DIGIT}]`, 'u').test(c);
}

/**
 * A decimal separator inside a number: a point or comma with a digit on BOTH sides. «13.6» is one
 * number; the point in «x = 5. 6/n» ends a sentence and the one in «a.6» follows a letter, so
 * neither joins. Without this a numerator «13.6» was read as «6».
 */
function isDecimalSeparatorAt(s: string, i: number): boolean {
  return (s[i] === '.' || s[i] === ',') && isDigitChar(s[i - 1]) && isDigitChar(s[i + 1]);
}

/** Read a maximal digit/letter run (a decimal counts as one run) ending at position `end` (exclusive). */
function tokenEndingAt(s: string, end: number): string {
  let start = end;
  while (start > 0 && (isTokenChar(s[start - 1]) || isDecimalSeparatorAt(s, start - 1))) start--;
  return s.slice(start, end);
}

/** Unicode superscript digits and signs — the form the question banks write a power in («n²»). */
const SUPERSCRIPT = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/u;

/**
 * The exponent's base in `12x^3` is `x`, not `12x` — a trailing variable
 * letter binds tighter than its coefficient. Only when the run is all digits
 * (`2^10`) does the digit run itself become the base.
 */
function supBaseEndingAt(s: string, end: number): string {
  if (end === 0) return '';
  const last = s[end - 1];
  if (new RegExp(`[${VAR}]`, 'u').test(last)) return last;
  let start = end;
  while (start > 0 && new RegExp(`[${DIGIT}]`, 'u').test(s[start - 1])) start--;
  return s.slice(start, end);
}

function pushText(nodes: MathNode[], buf: string): void {
  if (buf) nodes.push({ kind: 'text', text: buf });
}

/** «10 m/s²» is a unit, not the fraction m over s². */
const isSpeedUnit = (num: string, den: string) => num === 'm' && /^s[²³]?$/.test(den);

/**
 * Parse one line. Returns a flat list of nodes; `frac` and `root` bodies are
 * parsed recursively so `√(x^2 + 1)` nests a superscript under the radical.
 */
export function parseMathLine(line: string): MathNode[] {
  const nodes: MathNode[] = [];
  let buf = '';
  let i = 0;
  const s = line ?? '';

  while (i < s.length) {
    // ── Root: √(...) / sqrt(...) / √25 / √x ──────────────────────────────
    const rootLead = s.startsWith('sqrt', i) ? 4 : (s[i] === '√' ? 1 : 0);
    if (rootLead > 0) {
      let j = i + rootLead;
      while (s[j] === ' ') j++;
      const paren = matchParen(s, j);
      if (paren !== null) {
        pushText(nodes, buf); buf = '';
        nodes.push({ kind: 'root', body: parseMathLine(paren) });
        i = j + paren.length + 2;
        continue;
      }
      // Bare √ before a token: take the whole digit/letter run.
      if (s[i] === '√' && j < s.length && isTokenChar(s[j])) {
        let k = j;
        while (k < s.length && isTokenChar(s[k])) k++;
        pushText(nodes, buf); buf = '';
        nodes.push({ kind: 'root', body: [{ kind: 'text', text: s.slice(j, k) }] });
        i = k;
        continue;
      }
    }

    // ── Parenthesized group followed by ^ or / ────────────────────────────
    if (s[i] === '(') {
      const group = matchParen(s, i);
      if (group !== null) {
        const after = i + group.length + 2;
        if (s[after] === '^') {
          const exp = readExponent(s, after + 1);
          if (exp) {
            pushText(nodes, buf); buf = '';
            nodes.push({ kind: 'sup', base: `(${group})`, exp: exp.text });
            i = exp.end;
            continue;
          }
        }
        if (s[after] === '/') {
          const denParen = matchParen(s, after + 1);
          if (denParen !== null) {
            pushText(nodes, buf); buf = '';
            nodes.push({ kind: 'frac', num: parseMathLine(group), den: parseMathLine(denParen) });
            i = after + denParen.length + 3;
            continue;
          }
        }
        // Plain group — emit as text and move past it, so its contents are
        // not re-scanned for a stray '/' that belongs to prose.
        buf += `(${group})`;
        i = after;
        continue;
      }
    }

    // ── Superscript: token^exp ────────────────────────────────────────────
    if (s[i] === '^' && buf.length > 0) {
      const base = supBaseEndingAt(buf, buf.length);
      if (base) {
        const exp = readExponent(s, i + 1);
        if (exp) {
          const before = buf.slice(0, buf.length - base.length);
          pushText(nodes, before); buf = '';
          nodes.push({ kind: 'sup', base, exp: exp.text });
          i = exp.end;
          continue;
        }
      }
    }

    // ── Simple fraction: token/token (3/4, x/2) ───────────────────────────
    if (s[i] === '/' && buf.length > 0) {
      const num = tokenEndingAt(buf, buf.length);
      if (num && SIMPLE_TOKEN.test(num)) {
        let k = i + 1;
        while (k < s.length && (isTokenChar(s[k]) || isDecimalSeparatorAt(s, k))) k++;
        const core = s.slice(i + 1, k);
        // A power written as Unicode («n²») belongs to the denominator, but only on a real base.
        while (core && k < s.length && SUPERSCRIPT.test(s[k]!)) k++;
        const den = s.slice(i + 1, k);
        if (core && SIMPLE_TOKEN.test(core) && !isSpeedUnit(num, den)) {
          const before = buf.slice(0, buf.length - num.length);
          pushText(nodes, before); buf = '';
          nodes.push({
            kind: 'frac',
            num: [{ kind: 'text', text: num }],
            den: [{ kind: 'text', text: den }],
          });
          i = k;
          continue;
        }
      }
    }

    buf += s[i];
    i++;
  }

  pushText(nodes, buf);
  return nodes;
}

/** Match a balanced `{...}` group starting at `i` (must be '{'). */
function matchBrace(s: string, i: number): string | null {
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') depth++;
    else if (s[j] === '}') {
      depth--;
      if (depth === 0) return s.slice(i + 1, j);
    }
  }
  return null;
}

/**
 * Read an exponent after '^': signed token, parenthesized expression, or the
 * bank's own `{...}` form (`3^{2x}`, `2^{x+3}`). An empty or unclosed brace
 * is not an exponent, so the line stays plain text.
 */
function readExponent(s: string, i: number): { text: string; end: number } | null {
  const paren = matchParen(s, i);
  if (paren !== null) return { text: paren, end: i + paren.length + 2 };
  const brace = matchBrace(s, i);
  if (brace !== null && brace.trim() !== '') return { text: brace.trim(), end: i + brace.length + 2 };
  let k = i;
  if (s[k] === '+' || s[k] === '-') k++;
  let start = k;
  while (k < s.length && isTokenChar(s[k])) k++;
  if (k === start) return null;
  const text = s.slice(i, k);
  return EXP_TOKEN.test(text) ? { text, end: k } : null;
}

/**
 * Does this line READ as Arabic? A leading list marker — «1)», «2.», «(3)»,
 * «-» — is skipped: «1) نكتب 27 بالأساس 3» is an Arabic sentence that happens
 * to start with a digit. Judged on the first letter alone it counted as a
 * left-to-right line and the browser's bidi reordered it.
 */
const ARABIC_LED = /^[\s\d٠-٩().\-–•]*[؀-ۿ]/u;
export function isArabicLed(line: string): boolean {
  return ARABIC_LED.test(line ?? '');
}

/**
 * A line with no Arabic in it that is not maths — a URL, an English credit —
 * reads left to right even inside an Arabic bubble. Laid out right-to-left it
 * reordered: «https:» moved to the end of a link, and a credit's
 * comma-separated parts came out in reverse. Maths is excluded because it has
 * its own layout (`MathParagraph`).
 */
const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/u;
export function isLatinProseLine(line: string): boolean {
  const s = line ?? '';
  return HAS_LATIN.test(s) && !ARABIC_LETTER.test(s) && !hasRenderableMath(s);
}

/** One visual unit of a line: a phrase of prose, or one equation. */
export type LineSegment =
  | { kind: 'prose'; text: string }
  | { kind: 'math'; nodes: MathNode[] };

/**
 * An Arabic phrase: Arabic letters (with the spaces and Arabic commas between
 * them), plus one trailing colon or stop so «المعادلة:» keeps its colon on the
 * Arabic side of the equation instead of leading it.
 */
const ARABIC_PHRASE = /[؀-ۿ](?:[؀-ۿ\s،؛]*[؀-ۿ])?[:،؛؟!]?/gu;

/**
 * Split an Arabic-led line into prose phrases and whole equations.
 *
 * MathText draws such a line with `row-reverse` so the prose reads right to
 * left. Applied node by node that also reversed the pieces of ONE equation —
 * «أوجد حل المعادلة: 3^x = 27» came out as «= 27 | 3ˣ | prose», the equation
 * back to front (seen running the worksheet screen, 2026-10-05). Everything
 * that is not Arabic prose is gathered into a single group here, so the caller
 * can reverse between phrases and equations but keep each equation left to
 * right.
 *
 * A group's edge spaces are trimmed: in a left-to-right group a leading space
 * sits on the wrong side, away from the Arabic it separates from. The caller
 * spaces groups with a margin instead.
 */
export function groupRtlSegments(nodes: MathNode[]): LineSegment[] {
  const segs: LineSegment[] = [];
  const pushMath = (n: MathNode) => {
    const last = segs[segs.length - 1];
    if (last && last.kind === 'math') last.nodes.push(n);
    else segs.push({ kind: 'math', nodes: [n] });
  };

  for (const n of nodes) {
    if (n.kind !== 'text') { pushMath(n); continue; }
    let at = 0;
    for (const m of n.text.matchAll(ARABIC_PHRASE)) {
      const idx = m.index ?? 0;
      if (idx > at) pushMath({ kind: 'text', text: n.text.slice(at, idx) });
      segs.push({ kind: 'prose', text: m[0] });
      at = idx + m[0].length;
    }
    if (at < n.text.length) pushMath({ kind: 'text', text: n.text.slice(at) });
  }

  const out: LineSegment[] = [];
  for (const g of segs) {
    if (g.kind === 'prose') { out.push(g); continue; }
    const ns = g.nodes.slice();
    const first = ns[0];
    if (first && first.kind === 'text') ns[0] = { kind: 'text', text: first.text.replace(/^\s+/, '') };
    const last = ns[ns.length - 1];
    if (last && last.kind === 'text') ns[ns.length - 1] = { kind: 'text', text: last.text.replace(/\s+$/, '') };
    const kept = ns.filter(x => !(x.kind === 'text' && x.text === ''));
    if (kept.length) out.push({ kind: 'math', nodes: kept });
  }
  return out;
}

/**
 * A token that belongs to an equation rather than a sentence: it carries a
 * digit or an operator («32», «=», «2:», «x+1»), or it is a lone variable.
 * «a» and «I» are English words, not variables.
 */
function isMathToken(tok: string): boolean {
  if (/[0-9٠-٩]/.test(tok)) return true;
  if (/^[=+\-×÷<>≤≥≠±:,.()/]+$/.test(tok)) return true;
  return /^[b-hj-zB-HJ-Z]$/.test(tok);
}

/**
 * Split a left-to-right line into prose and whole equations, so a flex-wrap
 * row can break between the two but never inside an equation.
 *
 * `parseMathLine` hands back «Solve the equation: » · 2ˣ · « = 32» — three
 * nodes, and a wrapping row breaks wherever it runs out of width, so on a
 * phone-width projector the exponent sat alone with « = 32» on the next line.
 * The numbers and operators touching a raised exponent, fraction or radical
 * are part of that equation: they are moved into its group, up to the first
 * ordinary word. A pure equation comes back as one group.
 */
export function groupLtrSegments(nodes: MathNode[]): LineSegment[] {
  type Piece = { math: boolean; node: MathNode };
  const pieces: Piece[] = [];

  nodes.forEach((n, k) => {
    if (n.kind !== 'text') { pieces.push({ math: true, node: n }); return; }
    const toks = n.text.match(/\s+|\S+/g) ?? [];
    const isWord = (t: string) => !/^\s+$/.test(t);
    let lo = 0;
    let hi = toks.length;
    if (k > 0 && nodes[k - 1].kind !== 'text') {
      while (lo < hi && (!isWord(toks[lo]) || isMathToken(toks[lo]))) lo++;
    }
    if (k < nodes.length - 1 && nodes[k + 1].kind !== 'text') {
      while (hi > lo && (!isWord(toks[hi - 1]) || isMathToken(toks[hi - 1]))) hi--;
    }
    const head = toks.slice(0, lo).join('');
    const mid = toks.slice(lo, hi).join('');
    const tail = toks.slice(hi).join('');
    if (head) pieces.push({ math: true, node: { kind: 'text', text: head } });
    if (mid) pieces.push({ math: false, node: { kind: 'text', text: mid } });
    if (tail) pieces.push({ math: true, node: { kind: 'text', text: tail } });
  });

  const out: LineSegment[] = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (p.math) {
      if (last && last.kind === 'math') last.nodes.push(p.node);
      else out.push({ kind: 'math', nodes: [p.node] });
    } else {
      const text = (p.node as { text: string }).text;
      if (last && last.kind === 'prose') last.text += text;
      else out.push({ kind: 'prose', text });
    }
  }

  return out
    .map((g): LineSegment => {
      if (g.kind === 'prose') return { kind: 'prose', text: g.text.trim() };
      const ns = g.nodes.slice();
      const first = ns[0];
      if (first && first.kind === 'text') ns[0] = { kind: 'text', text: first.text.replace(/^\s+/, '') };
      const last = ns[ns.length - 1];
      if (last && last.kind === 'text') ns[ns.length - 1] = { kind: 'text', text: last.text.replace(/\s+$/, '') };
      return { kind: 'math', nodes: ns.filter(x => !(x.kind === 'text' && x.text === '')) };
    })
    .filter(g => (g.kind === 'prose' ? g.text !== '' : g.nodes.length > 0));
}

/**
 * Make the spaces around an operator non-breaking, so a plain-text line can
 * wrap between words but not inside «x = 3». Hyphens are left alone — a spaced
 * hyphen is punctuation in prose. For lines with no structured math to group
 * (see `groupLtrSegments`), which is where the projector otherwise drew «x» on
 * one line and «= 3» on the next.
 */
export function bindOperators(line: string): string {
  return (line ?? '').replace(/(\S) ([=+×÷<>≤≥≠≈±−]) (?=\S)/gu, '$1\u00A0$2\u00A0');
}

/**
 * True when the line contains something worth structured rendering — the
 * caller keeps the plain-text path otherwise, so prose never risks re-layout.
 */
export function hasRenderableMath(line: string): boolean {
  return parseMathLine(line).some(n => n.kind !== 'text');
}

/**
 * Wrap runs of Latin letters, digits and math symbols in Unicode
 * directional isolates (LRI `⁦` ... PDI `⁩`) so the platform's own
 * bidi algorithm keeps each run in place instead of reordering it against
 * the surrounding Arabic — "f(x) = 2x + 3" embedded in «إذا كان f(x) = 2x +
 * 3 و g(x) = x²، فإن...» rendered with the equation and the Arabic clauses
 * scrambled relative to each other until this ran, on any plain RN `<Text>`
 * with `writingDirection: 'rtl'`.
 *
 * Deliberately broader than `hasRenderableMath` above: plain function
 * notation like "f(x) = 2x + 3" has no `^`, `/` or `√` for that parser to
 * catch, so a line built entirely from prose plus notation like that never
 * routes to MathText and fell straight through to a bare `<Text>` with no
 * bidi protection at all. This runs on that fallback text instead.
 *
 * A run may contain single interior spaces ("2x + 3") so "2x", "+" and "3"
 * isolate together rather than each getting its own isolate; a run never
 * starts or ends on a space, so it never eats into the Arabic word-spacing
 * around it.
 */
// Subscripts and comparison operators belong to the run for the same reason
// the superscripts do: «قيمة x₁ ≤ 5» split into three isolates renders its
// pieces in three different places. Deliberately excluded: `,` (Arabic prose
// uses the latin comma), and `*` / `_` (markdown emphasis, which would change
// already-shipped chat rendering to no benefit here).
//
// U+2212 `−` is in the class on purpose: the curriculum data writes every minus
// as U+2212, not the ASCII hyphen. With only `-` here «y = 2x−5» was cut at the
// sign, and bidi then reordered the pieces — the worked example
// «x²−7x+12=0» reached the projector as «7x+12=0−x²».
//
// Greek letters and `°` are in the class too: a trigonometry question
// «cos²θ + sin²θ» was cut at every θ, and the take and review screens showed it
// as «θ + sin²θcos²» (found 2026-10-09). A run may not END on `.`, though — the
// sentence's own full stop belongs to the Arabic flow; inside the isolate it sat
// between the equation and the Arabic before it. An interior `.` («3.5»,
// «CO₂. (C») is unaffected.
const FOREIGN_GREEK = 'α-ωΑ-Ωϑϕϵ';
// The maths bank writes a missing number as «؟» («7 + ؟ = 15»). Next to an
// operator it is a blank in the equation, not the sentence's question mark,
// so it is swapped for a private-use stand-in that the run class accepts, and
// swapped back before the line is returned. A «؟» after a digit («ما ناتج 3 + 4؟») ends the
// sentence and stays in the Arabic flow.
const BLANK = '\uE000';
const BLANK_RE = /؟(?=[ ]*[=+\-−×÷])|(?<=[=+\-−×÷][ ]*)؟/g;
// The books write the blank as a rule or an empty box: «17 − ____ = 10», «26 ☐ 35». Neither is in the run class, so
// the equation was cut there and an Arabic page printed «10 = ____ − 17» (found 2026-12-30). Next to an operator, or
// between two numbers, it is part of the equation and gets a stand-in the run class accepts, swapped back before the line
// is returned. A rule elsewhere («الاسم: ____», a date «__ / __») stays in the Arabic flow. No override is needed, unlike
// «؟»: these are neutral characters, so the isolate alone keeps the order.
const RULE_STAND_IN: Record<string, string> = {
  _: String.fromCodePoint(0xe011),
  '☐': String.fromCodePoint(0xe012),
  '□': String.fromCodePoint(0xe013),
};
const RULE_CHARS = Object.values(RULE_STAND_IN).join('');
const HAS_RULE = new RegExp(`[${RULE_CHARS}]`);
const RULE = '(?:_{2,}|[☐□])';
const RULE_RE = new RegExp(`${RULE}(?= *[=+\\-−×÷<>])|(?<=[=+\\-−×÷<>] *)${RULE}|(?<=[0-9] +)${RULE}(?= +[0-9])`, 'g');
function protectRule(m: string): string {
  return [...m].map(c => RULE_STAND_IN[c] ?? c).join('');
}
// A coordinate pair «(1, 3)» — or a list of them, «(1, 3), (2, 5)» — has digits,
// brackets and a comma but no operator. The latin comma is not in the run class
// (prose uses it), so the pair was cut into «(1» and «3)», neither of which earned
// an isolate, and bidi printed «(3 ,1)» (found 2026-11-26 on a lesson whose
// options are ordered pairs). Only a comma INSIDE a bracketed tuple of plain
// maths atoms, or between two such tuples, is swapped for this stand-in, which
// the run class accepts and which marks the run as worth isolating; it is swapped
// back before the line is returned. A list with no brackets is `LIST_RE`'s.
//
// A pair written with the ARABIC comma is left alone: in prose «،» separates
// numbers an Arabic reader reads right to left — a Quran citation «(79 ،78)»,
// an outcome code «(2 ،3)», «المواد المرقمة (3،2،1)» — and forcing those left
// to right reverses them. An interval is different (below).
const PAIR_COMMA = String.fromCodePoint(0xe001);
const PAIR_COMMA_AR = String.fromCodePoint(0xe006);
// An atom may be infinity, and the books space a sign off it: «( - ∞, 3]».
const PAIR_ATOM = `[+−-]? *[A-Za-z0-9.^√/′'¹²³⁰⁴-⁹⁺⁻ⁿ₀-₉°∞${FOREIGN_GREEK}]+`;
const PAIR_TUPLE = `[(] *${PAIR_ATOM} *(?:, *${PAIR_ATOM} *)+[)]`;
const PAIR_RE = new RegExp(`${PAIR_TUPLE}(?: *, *${PAIR_TUPLE})*`, 'g');
// An interval may use either comma: the question banks write «(−∞ ، 5]» and
// «[−3 ، ∞)», which displayed as right-to-left notation beside left-to-right
// equations and options (product decision 2026-11-26: intervals read left to
// right, like the books). A square bracket or «∞» is never prose, so the
// Arabic comma is safe there; it gets a stand-in of its own and comes back as «،».
const COMMA = '[,،]';
// An interval — «[1, 3]», «[5, ∞)», «(-∞, -2]», «]1, 3[» — is a pair with at
// least one square bracket. «[» and «]» are not in the run class (a chat's
// markdown link «[نص](…)» passes through here), and a half-open interval has a
// «)» with no partner, which `isolateRun` would cut out of it. So inside an
// interval all four bracket characters become stand-ins too, which the run
// class accepts and the pairing does not see, and the comma becomes
// `PAIR_COMMA`. All are swapped back before the line is returned. A run of two
// parentheses only is left to `PAIR_RE`.
const INTERVAL_RE = new RegExp(`[[(\\]] *${PAIR_ATOM} *${COMMA} *${PAIR_ATOM} *[\\])[]`, 'g');
const INTERVAL_STAND_IN: Record<string, string> = {
  '[': String.fromCodePoint(0xe002),
  ']': String.fromCodePoint(0xe003),
  '(': String.fromCodePoint(0xe004),
  ')': String.fromCodePoint(0xe005),
};
const INTERVAL_CHARS = Object.values(INTERVAL_STAND_IN).join('');
// A vector «⟨3, 4⟩» (found 2026-11-27): «⟨» and «⟩» are not in the run class
// and its comma cut it in two, so it was never isolated. Angle brackets are
// never prose, so either comma is safe (saved papers carry «⟨3 ، 4⟩»), and a
// component may be an expression — the worked solutions write «⟨4 − 1, 6 − 2⟩»
// and «⟨1 + 3, 2 + (−1)⟩». Brackets and commas become stand-ins, as for an interval.
// The books' text layer and math_formulas.json write the same brackets as «〈 〉»
// (U+3008/3009): «a + b = 〈x1 +x2 , y1 +y2〉».
const VECTOR_STAND_IN: Record<string, string> = {
  '⟨': String.fromCodePoint(0xe007),
  '⟩': String.fromCodePoint(0xe008),
  '〈': String.fromCodePoint(0xe00b),
  '〉': String.fromCodePoint(0xe00c),
};
const VECTOR_CHARS = Object.values(VECTOR_STAND_IN).join('');
const VEC_COMPONENT = `[A-Za-z0-9.^√/′'¹²³⁰⁴-⁹⁺⁻ⁿ₀-₉°∞${FOREIGN_GREEK}+−×÷() -]+`;
const VECTOR_RE = new RegExp(`[⟨〈] *${VEC_COMPONENT}(?:${COMMA} *${VEC_COMPONENT})+[⟩〉]`, 'g');
function protectVector(m: string): string {
  return [...m].map(c => COMMA_STAND_IN[c] ?? VECTOR_STAND_IN[c] ?? c).join('');
}
// The arrow over a vector's name, «AB⃗» — a combining mark, so it must ride in the
// run with its letters or «AB» is isolated and the arrow is left behind.
const COMBINING_ARROW = String.fromCodePoint(0x20d7);
// Magnitude / absolute-value bars «|v|», «|x − 3|» (found 2026-11-27). «|» is
// not in the run class, so «|v| = 5» split at each bar. But «|» is also a
// separator — a chat's markdown table «| x | 5 |», «الصف العاشر | الرياضيات»,
// set-builder «{x | x ≤ 3}» — so a bar joins a run only as one of a PAIR around
// maths (`protectBars`), which becomes stand-ins like an interval's brackets.
const BAR_STAND_IN = String.fromCodePoint(0xe00d);
// A single «|» inside set-builder braces or a conditional probability (see
// SET_BUILDER_RE / COND_PROB_RE).
const SEP_STAND_IN = String.fromCodePoint(0xe00e);
// «…» inside a roster set «{11, 13, 15, …}» (see ROSTER_RE).
const ELLIPSIS_STAND_IN = String.fromCodePoint(0xe00f);
const COMMA_STAND_IN: Record<string, string> = { ',': PAIR_COMMA, '،': PAIR_COMMA_AR };
// A spaced number list «2, 8, 1» (an electron arrangement, a sequence) or ratio
// «3 : 2», «N₂ : H₂» (found 2026-12-27): the space splits it into one run per
// number, and the right-to-left paragraph prints them last first — «1 ,8 ,2»,
// «2 : 3». Latin commas only: a «،» list is Arabic prose. A colon counts only
// with a space on BOTH sides, so a label «السؤال 1: 5 علامات» is left alone.
const RATIO_COLON = String.fromCodePoint(0xe010);
const LIST_NUM = '[+−-]?[0-9]+(?:\\.[0-9]+)?';
const LIST_RE = new RegExp(`(?<![A-Za-z0-9.^_])${LIST_NUM}(?:, ${LIST_NUM})+(?:, …)?`, 'g');
const RATIO_ATOM = '[A-Za-z0-9₀-₉.]+';
const RATIO_RE = new RegExp(`${RATIO_ATOM}(?: : ${RATIO_ATOM})+`, 'g');
function protectList(m: string): string {
  return m.replaceAll(',', PAIR_COMMA).replaceAll(':', RATIO_COLON).replaceAll('…', ELLIPSIS_STAND_IN);
}
function protectPair(m: string): string {
  return [...m].map(c => COMMA_STAND_IN[c] ?? c).join('');
}
function protectInterval(m: string): string {
  // «(−∞ ، 5)» has no square bracket but is no less an interval.
  if (!m.includes('[') && !m.includes(']') && !m.includes('∞')) return m;
  return [...m].map(c => COMMA_STAND_IN[c] ?? INTERVAL_STAND_IN[c] ?? c).join('');
}
/** The run holds a tuple's, interval's or list's comma, or a ratio's colon. */
function hasPairComma(run: string): boolean {
  return run.includes(PAIR_COMMA) || run.includes(PAIR_COMMA_AR) || run.includes(RATIO_COLON);
}
function restoreStandIns(s: string): string {
  let out = s.replaceAll(BLANK, '؟');
  for (const map of [COMMA_STAND_IN, INTERVAL_STAND_IN, VECTOR_STAND_IN, DOT_STAND_IN, RULE_STAND_IN]) {
    for (const [real, standIn] of Object.entries(map)) out = out.replaceAll(standIn, real);
  }
  out = out.replaceAll(BAR_STAND_IN, '|').replaceAll(SEP_STAND_IN, '|').replaceAll(ELLIPSIS_STAND_IN, '…').replaceAll(RATIO_COLON, ':');
  return out;
}
const FOREIGN_CHAR = `A-Za-z0-9(){}=+\\-\\u2212./^√×÷∘◦′'¹²³⁰⁴-⁹⁺⁻ⁿ₀-₉<>≤≥≠≈±∞°${FOREIGN_GREEK}${BLANK}${PAIR_COMMA}${PAIR_COMMA_AR}${INTERVAL_CHARS}${VECTOR_CHARS}${COMBINING_ARROW}${BAR_STAND_IN}${SEP_STAND_IN}${ELLIPSIS_STAND_IN}${RATIO_COLON}${RULE_CHARS}`;
const FOREIGN_END = FOREIGN_CHAR.replace('.', '');

/**
 * Pair each «|» with the next one, and keep the pair only when what lies between
 * is maths: no Arabic letter, nothing outside the run class, not empty, at most
 * one space against each bar («| v | = …» is how the books' text layer writes a
 * magnitude), and balanced brackets — so «P(B|A) + |x|» does not pair the bar of
 * «B|A» with the first bar of «|x|». A failed pair moves on to the next bar. A
 * markdown table row (a line that starts and ends with «|») is left alone.
 */
const BAR_CONTENT = new RegExp(`^ ?[${FOREIGN_CHAR}](?:[${FOREIGN_CHAR} ]*[${FOREIGN_CHAR}])? ?$`);
function balanced(s: string): boolean {
  let depth = 0;
  for (const c of s) {
    if (c === '(') depth++;
    else if (c === ')' && --depth < 0) return false;
  }
  return depth === 0;
}
function protectBars(s: string): string {
  // A markdown row opens «| cell», «|:-:» or «|---»; «|a| · |b|» opens on a symbol.
  const t = s.trim();
  if (/^\|[ :-]/.test(t) && t.endsWith('|')) return s;
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '|') {
      const j = s.indexOf('|', i + 1);
      const inner = j > i ? s.slice(i + 1, j) : '';
      // Two Latin words is prose, not a magnitude: an English book's text layer
      // reads the pronoun «I» as «|» — «Well... | had it when | went to…».
      const words = inner.match(/[A-Za-z]{2,}/g)?.length ?? 0;
      if (j > i && BAR_CONTENT.test(inner) && balanced(inner) && words < 2) {
        out += BAR_STAND_IN + inner + BAR_STAND_IN;
        i = j + 1;
        continue;
      }
    }
    out += s[i];
    i++;
  }
  return out;
}

// Reaction and implication arrows. They may sit INSIDE a run but never at its
// edge. Left out of the run, «N₂ + H₂ → NH₃» became two isolates with the arrow
// stranded between them in the page's RTL flow, and the three pieces laid out
// right to left — the printed equation read «NH₃ → N₂ + H₂», the reverse
// reaction, on every chemistry paper the HTML export produced. Keeping the
// arrow interior-only is deliberate: «Wi-Fi → الإعدادات» has an arrow at the
// edge of a Latin word and Arabic prose, and pulling it into the isolate would
// change layout that was already right.
const FOREIGN_ARROW = '→←↔⇒⇐⇔⇌⇄⟶⟵⟷';
// Set symbols sit inside a run for the same reason and on the same terms:
// «(-∞, 0) ∪ [5, ∞)» and «x ∈ [1, 3]» split at the symbol laid their two halves
// out right to left. Never at the edge, so «الرمز ∪ يعني الاتحاد» is untouched.
const FOREIGN_SET_OP = '∪∩∈∉';

// Set-builder notation «{x | x ≤ 3}», «{x | x = 6k, k ∈ W, 0 < x < 5}» (found
// 2026-11-27): its «|» and the commas inside split it, and bidi reordered the
// pieces. Braces are never prose, so a «{…|…}» whose content is maths (no Arabic
// letter, only the Arabic comma) has its separator and commas turned into
// stand-ins. The content class leaves the braces out, so a match cannot run from
// one set into the next.
const SET_CONTENT = `[${FOREIGN_CHAR.replace('{}', '')}${FOREIGN_SET_OP} ,،]*`;
const SET_BUILDER_RE = new RegExp(`[{]${SET_CONTENT}[|]${SET_CONTENT}[}]`, 'g');
function protectSet(m: string): string {
  return [...m].map(c => (c === '|' ? SEP_STAND_IN : COMMA_STAND_IN[c] ?? c)).join('');
}
// A set in roster form «{1, 2, 3}», «{…, -2, -1, 0, 1, 2, …}», «{4, 8, … , 24}»
// (found 2026-11-27) split at every comma. Braces are never prose, so a «{…}» of
// comma-separated maths atoms, either comma (the bank's `setStr` writes «{−2 ، 0 ،
// 3}»), has its commas and ellipses turned into stand-ins. An element may not hold
// a bracket, so a code template «{pt(x, y)}» never matches; a set of points is
// already joined by PAIR_RE.
const ROSTER_ATOM = `[+−-]? *[A-Za-z0-9.^√/′'¹²³⁰⁴-⁹⁺⁻ⁿ₀-₉°∞${FOREIGN_GREEK}…]+`;
const ROSTER_RE = new RegExp(`[{] *${ROSTER_ATOM}(?: *[,،] *${ROSTER_ATOM})+ *[}]`, 'g');
// A set of points with the Arabic comma between them, «{(1, 2) ، (5, 7)}» — how the
// bank wrote a function as a relation before 2026-11-27, so saved papers carry it.
// Runs after PAIR_RE, so each point's own comma is already a stand-in and a point
// holds no bracket, space-free or not; no Arabic letter may appear.
const POINT_SET_RE = /[{] *[(][^(){}؀-ۿ]*[)](?: *[,،] *[(][^(){}؀-ۿ]*[)])+ *[}]/g;
function protectRoster(m: string): string {
  return [...m].map(c => (c === '…' ? ELLIPSIS_STAND_IN : COMMA_STAND_IN[c] ?? c)).join('');
}
// Conditional probability «P(A|B)», «P(B | A)», «P(A′|B)»: a bracket holding two
// event letters around one bar. Nothing else has that shape.
const COND_PROB_RE = /[(] *[A-Z][′'ᶜ]? *[|] *[A-Z][′'ᶜ]? *[)]/g;
function protectCondProb(m: string): string {
  return m.replace('|', SEP_STAND_IN);
}

// A multiplication dot «·» / «⋅» (2026-11-27): «⟨a, b⟩ · ⟨c, d⟩», «q = m·c·ΔT» and
// «2^x · 2^2» split at it, and bidi reordered the halves. But «·» also separates
// words in a list — «(PDF · Word · PowerPoint · صور · نص)», «Mathematics teacher ·
// About» — and joining those reorders the list for an Arabic reader. So a dot joins
// a run only when it is maths: unspaced between two run characters («m·c»,
// «2bc·cos A»), or spaced with a number, superscript, bracket or vector on one side
// («4 · 2^x», «⟩ · ⟨»). Two words either side of « · » are left alone.
const DOT_STAND_IN: Record<string, string> = {
  '·': String.fromCodePoint(0xe009),
  '⋅': String.fromCodePoint(0xe00a),
};
const DOT_CHARS = Object.values(DOT_STAND_IN).join('');
const MATH_NEIGHBOUR = `0-9¹²³⁰⁴-⁹⁺⁻₀-₉°∞()^′'${INTERVAL_CHARS}${VECTOR_CHARS}${BAR_STAND_IN}`;
const DOT_RE = new RegExp(
  `(?<=[${FOREIGN_CHAR}])[·⋅](?=[${FOREIGN_CHAR}])` +
    `|(?<=[${MATH_NEIGHBOUR}]) [·⋅] (?=[${FOREIGN_CHAR}])` +
    `|(?<=[${FOREIGN_CHAR}]) [·⋅] (?=[${MATH_NEIGHBOUR}])`,
  'g',
);
function protectDot(m: string): string {
  return [...m].map(c => DOT_STAND_IN[c] ?? c).join('');
}

/**
 * Whether a line holds an Arabic LETTER — the test for "this line reads
 * right-to-left". Arabic-Indic digits and «؟» are Script=Arabic too, but they
 * do not make a line Arabic prose: «(٠، ٤)» or «٢» alone is a value.
 *
 * The exports use it to lay a letter-free line out left-to-right. Inside a
 * right-to-left paragraph the bidi algorithm reverses a coordinate pair —
 * «(2, 0)» printed as «(0 ,2)», a different point from the answer key — and
 * puts a minus on the wrong side of a number («-2» as «2-»).
 */
const ARABIC_LETTER_RE = /(?=\p{L})\p{Script=Arabic}/u;
export function hasArabicLetter(line: string): boolean {
  return ARABIC_LETTER_RE.test(line ?? '');
}

// س ص ع ن are this curriculum's variables (see VAR). They join a run only when
// they stand alone — «عند» or «سيارة» must never be pulled in. Without them
// «ص = 2س» was cut at the letters, the «= 2» isolated on its own, and an Arabic
// reader saw «ص 2 =س».
const VAR_NEIGHBOUR = '\\u0621-\\u064A\\u0671-\\u06D3';
const VAR_ATOM = `(?<![${VAR_NEIGHBOUR}])[سصعن](?![${VAR_NEIGHBOUR}])`;
/** The «_» of a named quantity («g_Moon»), never a fill-in blank: it has a Latin letter before it and a name after. */
const SUBSCRIPT_NAME = '(?<=[A-Za-z])_(?=[A-Za-z0-9])';
const FOREIGN_RUN_RE = new RegExp(
  `(?:[${FOREIGN_CHAR}]|${VAR_ATOM})(?:(?:[${FOREIGN_CHAR}${FOREIGN_ARROW}${FOREIGN_SET_OP}${DOT_CHARS} ]|${VAR_ATOM}|${SUBSCRIPT_NAME})*(?:[${FOREIGN_END}]|${VAR_ATOM}))?`,
  'gu',
);

/**
 * A run only earns an isolate if it could actually be reordered against the
 * Arabic around it: it holds a Latin letter, or a number *and* an operator.
 *
 * Without this test the pass wraps a lone `.` or a bare «ص 45» page number,
 * because `.` and the digits are in the class above. That is not merely
 * useless — it broke the abjad option marker «أ.» into «أ⁦.⁩» and split the
 * page citation, which is how it was caught. A standalone number or a
 * standalone punctuation mark is laid out correctly by the bidi algorithm on
 * its own; only a mixed run of them needs help.
 */
const HAS_LATIN = /[A-Za-zα-ωΑ-Ωϑϕϵ]/;
const HAS_DIGIT = /[0-9₀-₉¹²³⁰⁴-⁹]/;
const HAS_OPERATOR = /[=+\-−/^√×÷∘◦<>≤≥≠≈±∞]/;

/** An equation's shape: an operator, or the comma of a coordinate pair. */
function isEquationLike(run: string): boolean {
  return HAS_OPERATOR.test(run) || hasPairComma(run) || (HAS_RULE.test(run) && HAS_DIGIT.test(run));
}

function worthIsolating(run: string): boolean {
  // A tuple or interval always is — even «(-∞, ∞)», which has no digit.
  if (HAS_LATIN.test(run) || hasPairComma(run)) return true;
  return (HAS_DIGIT.test(run) || HAS_VAR.test(run) || HAS_RULE.test(run)) && isEquationLike(run);
}

const HAS_VAR = /[سصعن]/;
/**
 * Arabic-side maths — no Latin letter — keeps a dangling operator in the Arabic
 * flow: «د و = 5 سم» isolated as «= 5» read «5 =» to an Arabic eye, because the
 * «=» belongs to the Arabic operand before it. A sign glued to its number
 * («-2») is not dangling and stays inside.
 */
function trimDangling(run: string): string {
  if (HAS_LATIN.test(run) || HAS_VAR.test(run)) return run;
  return run.replace(/^(?:[=+×÷/^] *|[-−–] +)+/, '').replace(/(?: *[=+×÷/^]| +[-−–])+$/, '');
}

export function isolateForeignRuns(line: string): string {
  const out = protectBars(
    (line ?? '')
      .replace(BLANK_RE, BLANK)
      .replace(RULE_RE, protectRule)
      .replace(VECTOR_RE, protectVector)
      .replace(INTERVAL_RE, protectInterval)
      .replace(PAIR_RE, protectPair)
      .replace(SET_BUILDER_RE, protectSet)
      .replace(ROSTER_RE, protectRoster)
      .replace(POINT_SET_RE, protectRoster)
      .replace(COND_PROB_RE, protectCondProb)
      // After the bracketed shapes, whose commas are already stand-ins.
      .replace(LIST_RE, protectList)
      .replace(RATIO_RE, protectList),
  )
    .replace(DOT_RE, protectDot)
    .replace(FOREIGN_RUN_RE, m => {
    // A run with the bank's blank in it is overridden left-to-right, not just
    // isolated: «؟» is an Arabic letter to the bidi algorithm, and inside a bare
    // isolate it turned the digits after it Arabic too (rule W2), so
    // «88 × ؟ = 1056» still printed «1056 = ؟ × 88». The override is safe
    // because the run holds no Arabic word to reverse, only the one-glyph blank.
    if (m.includes(BLANK)) return `⁦\u202D${m.replaceAll(BLANK, '؟')}\u202C⁩`;
    // A sentence's closing full stop is not part of an equation before it:
    // inside the isolate it printed on the wrong side, «3x − 3.» read
    // «.3x − 3». So when the run ENDS in dots and holds an operator (or is a
    // coordinate pair), those dots go back to the flow («x = 3.» → isolate
    // «x = 3», then «.»).
    // Only that case. A run with no operator keeps its dot inside — a label
    // such as «A.» (wanted), but also a sentence ending in a latin-only run,
    // «x.» or «CO₂.», whose dot can still print on the wrong side. And a dot
    // followed by more latin on the same run («x = 3. y = 4») is mid-run, so
    // it stays inside too.
    const [, body, dots] = /^(.*?)(\s*\.*)$/su.exec(m)!;
    if (dots && isEquationLike(body!)) return worthIsolating(body!) ? isolateRun(body!) + dots : m;
    const core = trimDangling(m);
    return core !== m ? m.replace(core, c => (worthIsolating(c) ? isolateRun(c) : c)) : worthIsolating(m) ? isolateRun(m) : m;
  });
  return restoreStandIns(out);
}

/**
 * An isolate is laid out on its own, so a bracket inside it cannot pair with
 * its partner outside it. Chemistry stems hit this constantly:
 * «(الكتلة المولية 44 g/mol)» opens in the Arabic and closes in the run, and
 * «CO₂. (C = 12، O = 16)» is cut in two by the Arabic comma — printed as
 * «O = 16) ،CO₂. (C = 12». An unpaired bracket is left in the surrounding
 * flow, where the bidi algorithm pairs and mirrors it correctly, and the
 * pieces between are isolated on their own. Balanced runs are unchanged.
 */
function isolateRun(run: string): string {
  const unpaired = new Set<number>();
  const open: number[] = [];
  for (let i = 0; i < run.length; i++) {
    if (run[i] === '(') open.push(i);
    else if (run[i] === ')') {
      if (open.length) open.pop();
      else unpaired.add(i);
    }
  }
  for (const i of open) unpaired.add(i);
  if (!unpaired.size) return `⁦${run}⁩`;

  let out = '';
  let piece = '';
  const flush = () => {
    // Spaces at a piece's edge belong to the flow, as they do for a whole run.
    const [, lead, body, trail] = /^(\s*)(.*?)(\s*)$/su.exec(piece)!;
    out += lead + (body && worthIsolating(body) ? `⁦${body}⁩` : body) + trail;
    piece = '';
  };
  for (let i = 0; i < run.length; i++) {
    if (unpaired.has(i)) {
      flush();
      out += run[i];
    } else piece += run[i];
  }
  flush();
  return out;
}

/**
 * SymPy prints `3*x**2`; a projector should show `3x²`-style math. Turn the
 * verifier's raw syntax into the notation the parser above renders: `**`
 * becomes `^`, and the explicit `*` between a coefficient and a variable (or
 * a closing paren and an opening one) disappears. A `*` between two numbers
 * is real multiplication and is kept as ×.
 */
export function prettifySymPy(s: string): string {
  return (s ?? '')
    .replace(/\*\*/g, '^')
    .replace(new RegExp(`([${DIGIT}${VAR})])\\s*\\*\\s*(?=[${VAR}(√])`, 'gu'), '$1')
    .replace(/\*/g, '×')
    .trim();
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Render a math line as static HTML/CSS — same AST as MathText.tsx, but for
 * contexts with no React tree: the printed/PDF export. CSS handles the
 * fraction bar and raised exponent natively, so this needs no measurement
 * tricks the RN version does.
 */
export function mathLineToHtml(line: string): string {
  return parseMathLine(line).map(nodeToHtml).join('');
}

function nodeToHtml(node: MathNode): string {
  if (node.kind === 'text') return escapeHtml(node.text);
  if (node.kind === 'sup') {
    return `${escapeHtml(node.base)}<sup>${escapeHtml(node.exp)}</sup>`;
  }
  if (node.kind === 'frac') {
    const num = node.num.map(nodeToHtml).join('');
    const den = node.den.map(nodeToHtml).join('');
    return `<span class="mfrac"><span class="mfrac-n">${num}</span><span class="mfrac-d">${den}</span></span>`;
  }
  // root
  const body = node.body.map(nodeToHtml).join('');
  return `<span class="mroot">√<span class="mroot-body">${body}</span></span>`;
}

/** Shared with every HTML export that calls mathLineToHtml. */
export const MATH_HTML_STYLES = `
.mfrac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 2px; font-size: 0.85em; }
.mfrac-n, .mfrac-d { line-height: 1.3; }
.mfrac-n { border-bottom: 1.5px solid currentColor; padding: 0 3px 1px; }
.mfrac-d { padding: 1px 3px 0; }
.mroot-body { border-top: 1.5px solid currentColor; padding: 0 2px; margin-inline-start: 1px; }
sup { font-size: 0.62em; }
`;

/** Unicode superscript digits/signs — covers every exponent this curriculum actually uses. */
const SUP_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', 'n': 'ⁿ',
};

/**
 * Plain-text fallback for surfaces with no rich layout at all (PPTX text
 * runs). Numeric/`n` exponents become real Unicode superscripts; anything
 * else keeps its `^exp` notation rather than guess at a shape. Fractions and
 * roots print as `(a)/(b)` and `√(...)` — readable, and the teacher can
 * still reformat it once the file is open in PowerPoint.
 */
export function mathLineToUnicode(line: string): string {
  return parseMathLine(line).map(nodeToUnicode).join('');
}

function nodeToUnicode(node: MathNode): string {
  if (node.kind === 'text') return node.text;
  if (node.kind === 'sup') {
    const supers = [...node.exp].map(c => SUP_MAP[c]);
    const exp = supers.every(Boolean) ? supers.join('') : `^${node.exp}`;
    return `${node.base}${exp}`;
  }
  if (node.kind === 'frac') {
    return `(${node.num.map(nodeToUnicode).join('')})/(${node.den.map(nodeToUnicode).join('')})`;
  }
  return `√(${node.body.map(nodeToUnicode).join('')})`;
}

/**
 * Print exponents the way the question stems already do.
 *
 * The bank keeps maths in a canonical, computer-friendly form — `2^7 = 128`,
 * `5^{10}`, `a^{-2}`, `8^{2/3}` — and its `promptAr` carries the display form,
 * `2³ · 2⁴`. The convention is to convert at display time, and the app does
 * (`parseMathLine`). The HTML export did not, so one printed worksheet mixed
 * both: stems in real superscripts, options and the whole answer key in raw
 * `5^{10}` and `3^6 = 729`, with LaTeX braces leaking into a distractor.
 *
 * Deliberately NOT `mathLineToUnicode`, which also rewrites fractions and would
 * turn a key entry «1/2» into «(1)/(2)». This touches exponents and nothing
 * else. A numeric, `n`, `+` or `-` exponent becomes real superscripts; one that
 * cannot (`2/3`) keeps a plain `^(2/3)` — the same convention the stems use,
 * since no Unicode superscript exists for a slash.
 *
 * Idempotent, and a no-op on text with no caret.
 */
export function normalizeExponents(line: string): string {
  const toSup = (e: string): string | null => {
    const sup = [...e].map(c => SUP_MAP[c]);
    return sup.every(Boolean) ? sup.join('') : null;
  };
  return (line ?? '')
    // ^{...} — braces are LaTeX, never something to print.
    .replace(/\^\{([^{}]+)\}/g, (_m, e: string) => toSup(e) ?? `^(${e})`)
    // ^12, ^-2, ^n — bare exponents. `^(` is left for the fractional case.
    .replace(/\^([+-]?[0-9]+|n)/g, (m, e: string) => toSup(e) ?? m);
}
