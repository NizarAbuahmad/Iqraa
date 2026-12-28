/**
 * The `number-line` figure: its gate and the two answer-key checks. Never repairs; every rule that fails
 * returns null and the caller shows words. The picture is to scale, so an unknown point can be read off with
 * a ruler — the gate stops its value being *printed*: the unknown never sits on an end tick (an end label,
 * and the alt text's «from … to …», would print it), a line that labels every tick may not carry one, and
 * `layoutNumberLine` / `figureAltText` never write its number.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isNum, isRec, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { LinePoint, NumberLineFigure } from './types.ts';

const LINE_KEYS = new Set(['kind', 'from', 'to', 'step', 'labels', 'points', 'jumps']);
const POINT_KEYS = new Set(['at', 'show', 'letter']);
const JUMP_KEYS = new Set(['from', 'to']);

// `-0` is refused: it compares equal to 0 but is not `Object.is`-equal, so a figure holding it would not survive a JSON round trip unchanged.
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && !Object.is(v, -0);
const onlyKeys = (o: Rec, allowed: Set<string>): boolean => Object.keys(o).every(k => allowed.has(k));

/*
 * Two rules callers must plan for. (1) An unknown point may never sit on an end tick (`from` or `to`): an end label,
 * or the alt text's «from … to …», would print it. A bank that lands an unknown on the last tick must pick a window
 * with the landing strictly inside it (a landing on 20: draw 1 to 21, not 0 to 20). (2) `points` and `jumps` are
 * either absent or non-empty: an emitter must omit an empty array, because the gate refuses it rather than drop it.
 */
export function resolveNumberLine(raw: Rec): NumberLineFigure | null {
  if (!onlyKeys(raw, LINE_KEYS)) return null;
  const { from, to, step, labels } = raw;
  if (!isInt(from) || !isInt(to) || from < L.minLineValue || to > L.maxLineValue || to <= from) return null;
  if (!isInt(step) || !(L.lineSteps as readonly number[]).includes(step)) return null;
  if ((to - from) % step !== 0 || (to - from) / step > L.maxLineIntervals) return null;
  if (labels !== 'ends' && labels !== 'every' && labels !== 'none') return null;
  const onTick = (v: unknown): v is number => isInt(v) && v >= from && v <= to && (v - from) % step === 0;

  let points: LinePoint[] | undefined;
  if (raw['points'] !== undefined) {
    const list = raw['points'];
    // An empty list is a figure that says nothing: refused, not quietly dropped.
    if (!Array.isArray(list) || list.length < 1 || list.length > L.maxLinePoints) return null;
    const seen = new Set<number>();
    let unknowns = 0;
    points = [];
    for (const p of list) {
      if (!isRec(p) || !onlyKeys(p, POINT_KEYS)) return null;
      const at = p['at'];
      if (!onTick(at) || seen.has(at)) return null;
      seen.add(at);
      if (p['show'] === 'given') {
        if (p['letter'] !== undefined) return null;
        points.push({ at, show: 'given' });
      } else if (p['show'] === 'unknown') {
        // Only «?»: a Grade 1–2 line never names an unknown with a letter. Never on an end tick, where an end label or the alt's range would print it.
        if (p['letter'] !== '?' || at === from || at === to) return null;
        unknowns++;
        points.push({ at, show: 'unknown', letter: '?' });
      } else {
        return null;
      }
    }
    // A question asks one thing; and a line that labels every tick would print the unknown's neighbours.
    if (unknowns > 1 || (unknowns === 1 && labels === 'every')) return null;
  }

  let jumps: { from: number; to: number }[] | undefined;
  if (raw['jumps'] !== undefined) {
    const list = raw['jumps'];
    if (!Array.isArray(list) || list.length < 1 || list.length > L.maxLineJumps) return null;
    jumps = [];
    for (const j of list) {
      if (!isRec(j) || !onlyKeys(j, JUMP_KEYS)) return null;
      const a = j['from'];
      const b = j['to'];
      if (!onTick(a) || !onTick(b) || a === b) return null;
      const prev = jumps[jumps.length - 1];
      if (prev) {
        // Chained, and all one way: a mixed chain is no longer «add» or «subtract».
        if (prev.to !== a || Math.sign(b - a) !== Math.sign(prev.to - prev.from)) return null;
      }
      jumps.push({ from: a, to: b });
    }
  }
  // Nothing marked and nothing jumped: there is nothing to ask about.
  if (!points && !jumps) return null;

  return { kind: 'number-line', from, to, step, labels, ...(points ? { points } : {}), ...(jumps ? { jumps } : {}) };
}

/** A number as a line prints it: a negative with the real minus sign (U+2212), as the books and `mathRender` write it, never a hyphen. */
export const lineNumber = (v: number): string => (v < 0 ? `\u2212${-v}` : String(v));

/** A key with exactly one «=» («x = 11», «? = 11») is judged by what follows it; anything else is left whole. */
const rhs = (a: string): string => {
  const p = a.split('=');
  return p.length === 2 ? p[1]! : a;
};
/** «11», «١١», «x = 11», «11 » → the number; words → null. */
const answerNumber = (answer: string): number | null => numberIn(rhs(answer));

/** The numbers the line's own working produces: the unknown point, how many jumps, how long each is (in units, not ticks), and the whole chain's net. */
function produced(f: NumberLineFigure): Set<number> {
  const out = new Set<number>();
  const unknown = f.points?.find(p => p.show === 'unknown');
  if (unknown) out.add(unknown.at);
  if (f.jumps) {
    out.add(f.jumps.length);
    for (const j of f.jumps) out.add(Math.abs(j.to - j.from));
    out.add(Math.abs(f.jumps[f.jumps.length - 1]!.to - f.jumps[0]!.from));
  }
  return out;
}

/**
 * Every quantity a line with NO unknown point produces: the points' values, where the chain of jumps starts and
 * where it ends, how long a jump is (in units), how many jumps there are, the whole chain's length, and how many
 * intervals the line has. A «how many jumps» or «where do they end» question's key is one of these; anything else
 * disagrees with the drawing. A stop between two jumps is deliberately not one: in a chain of unit jumps every
 * number between the ends would be, and a wrong key would keep its picture.
 */
function determined(f: NumberLineFigure): Set<number> {
  const out = produced(f);
  for (const p of f.points ?? []) out.add(p.at);
  if (f.jumps) { out.add(f.jumps[0]!.from); out.add(f.jumps[f.jumps.length - 1]!.to); }
  out.add((f.to - f.from) / f.step);
  return out;
}

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged and
 * passes. With an unknown point, the number must be one the line determines: the unknown's value, the number of
 * jumps, a jump's length or the chain's net, or the value of a point on it. Without one (jumps or points only),
 * it must be a quantity the line itself produces (`determined`), or the drawing is dropped: a wrong key for «how
 * many jumps» must not keep its picture.
 */
export function lineAnswerAgrees(f: NumberLineFigure, answer: string): boolean {
  const n = answerNumber(answer);
  if (n === null) return true;
  if (!f.points?.some(p => p.show === 'unknown')) return !(f.points || f.jumps) || determined(f).has(n);
  const ok = produced(f);
  for (const p of f.points ?? []) ok.add(p.at);
  return ok.has(n);
}

/**
 * The numbers the line PRINTS: its two ends always (a `none` line has no tick labels, but the alt text, the svg's
 * aria-label and the text export open with «from X to Y»), every tick's for `every`, and each given point. An
 * unknown point's value is never one.
 */
function printed(f: NumberLineFigure): Set<number> {
  const out = new Set<number>([f.from, f.to]);
  if (f.labels === 'every') for (let v = f.from; v <= f.to; v += f.step) out.add(v);
  for (const p of f.points ?? []) if (p.show === 'given') out.add(p.at);
  return out;
}

/**
 * A bare-number key equal to a number the line PRINTS, when nothing in the line's working produces that number
 * (the unknown, the jump count, a jump's length, the net), is the answer on the page: the student reads it off
 * instead of working it out. A key the working does produce is the counter-case that stays: the jump of 20 units
 * on a line that prints «٢٠» at its end is still a question about the jump.
 */
export function lineLeaksAnswer(f: NumberLineFigure, answer: string): boolean {
  const n = answerNumber(answer);
  if (n === null) return false;
  return printed(f).has(n) && !produced(f).has(n);
}
