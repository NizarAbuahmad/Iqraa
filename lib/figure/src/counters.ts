/**
 * The `counters` figure: its gate and its answer-key check. Never repairs; every rule that fails returns null and
 * the caller shows words. Counters PRINT NOTHING (`layoutCounters` draws no text, `figureAltText` states no count):
 * the count is the question's data, so there is no printed number a key could leak, and no unknown to hide.
 * What the gate does guard is the shape of the data: every key is allow-listed per mode (a base-ten figure with
 * `filled`, a ten-frame with `tens`, a groups figure with `frames` are all refused) and the output is rebuilt.
 *
 * Callers must plan for: `groups` is never empty (the gate refuses `[]`, so an emitter omits the figure), a count
 * is a whole number and `-0` is refused (it would not survive a JSON round trip unchanged), and `frames` / a
 * group's `crossed` are kept only when the input carried them.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isNum, isRec, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { CountersFigure } from './types.ts';

const BASE_TEN_KEYS = new Set(['kind', 'mode', 'tens', 'ones', 'hundreds']);
const FRAME_KEYS = new Set(['kind', 'mode', 'filled', 'frames']);
const GROUPS_KEYS = new Set(['kind', 'mode', 'shape', 'groups', 'paired', 'icon']);
const GROUP_KEYS = new Set(['n', 'crossed']);

const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && !Object.is(v, -0);
const isDigit = (v: unknown): v is number => isInt(v) && v >= 0 && v <= L.maxCounterDigit;
const onlyKeys = (o: Rec, allowed: Set<string>): boolean => Object.keys(o).every(k => allowed.has(k));

export function resolveCounters(raw: Rec): CountersFigure | null {
  const mode = raw['mode'];

  if (mode === 'base-ten') {
    if (!onlyKeys(raw, BASE_TEN_KEYS)) return null;
    const { tens, ones, hundreds } = raw;
    if (!isDigit(tens) || !isDigit(ones) || (hundreds !== undefined && !isDigit(hundreds))) return null;
    if (tens + ones + (hundreds ?? 0) < 1) return null;
    return { kind: 'counters', mode, tens, ones, ...(hundreds !== undefined ? { hundreds } : {}) };
  }

  if (mode === 'ten-frame') {
    if (!onlyKeys(raw, FRAME_KEYS)) return null;
    const { filled, frames } = raw;
    if (frames !== undefined && frames !== 1 && frames !== 2) return null;
    if (!isInt(filled) || filled < 0 || filled > L.frameCells * (frames ?? 1)) return null;
    return { kind: 'counters', mode, filled, ...(frames !== undefined ? { frames } : {}) };
  }

  if (mode === 'groups') {
    if (!onlyKeys(raw, GROUPS_KEYS)) return null;
    const shape = raw['shape'];
    if (shape !== 'circle' && shape !== 'square' && shape !== 'star') return null;
    const list = raw['groups'];
    const paired = raw['paired'];
    if (paired !== undefined && paired !== true) return null;
    const icon = raw['icon'];
    if (icon !== undefined && (typeof icon !== 'string' || !/^\p{Extended_Pictographic}\uFE0F?$/u.test(icon))) return null;
    // An empty list is a figure that draws nothing: refused, not quietly dropped.
    if (!Array.isArray(list) || list.length < 1 || list.length > L.maxGroups) return null;
    const groups: { n: number; crossed?: number }[] = [];
    let total = 0;
    for (const g of list) {
      if (!isRec(g) || !onlyKeys(g, GROUP_KEYS)) return null;
      const n = g['n'];
      const crossed = g['crossed'];
      if (!isInt(n) || n < 1 || n > L.maxGroupN) return null;
      if (crossed !== undefined && (!isInt(crossed) || crossed < 0 || crossed > n)) return null;
      total += n;
      groups.push(crossed === undefined ? { n } : { n, crossed });
    }
    if (total > L.maxGroupTotal) return null;
    return { kind: 'counters', mode, shape, groups, ...(paired ? { paired: true as const } : {}), ...(icon !== undefined ? { icon } : {}) };
  }

  return null;
}

/** A key with exactly one «=» («x = 34») is judged by what follows it; anything else is left whole (as the number line reads it). */
const rhs = (a: string): string => {
  const p = a.split('=');
  return p.length === 2 ? p[1]! : a;
};

/** The numbers a counters figure's own counts determine, and nothing else. */
function determined(f: CountersFigure): Set<number> {
  const ok = new Set<number>();
  if (f.mode === 'base-ten') {
    const h = f.hundreds ?? 0;
    ok.add(100 * h + 10 * f.tens + f.ones).add(f.tens).add(f.ones);
    if (h) ok.add(h);
  } else if (f.mode === 'ten-frame') {
    const cap = L.frameCells * (f.frames ?? 1);
    ok.add(f.filled).add(cap - f.filled);
  } else {
    let n = 0;
    let crossed = 0;
    let anyCrossed = false;
    for (const g of f.groups) {
      const c = g.crossed ?? 0;
      ok.add(g.n).add(g.n - c);
      if (g.crossed !== undefined) { ok.add(c); anyCrossed = true; }
      n += g.n;
      crossed += c;
    }
    ok.add(n).add(n - crossed);
    if (anyCrossed) ok.add(crossed);
  }
  return ok;
}

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged and
 * passes. A number must be one the figure's counts determine: base-ten the whole number and each digit;
 * a ten-frame the filled cells and the empty ones; groups each n, each crossed and each remainder, and the three
 * sums. There is no «no unknown, nothing to disagree with» exit: a counters question always asks about its counts.
 */
export function countersAnswerAgrees(f: CountersFigure, answer: string): boolean {
  const n = numberIn(rhs(answer));
  if (n === null) return true;
  return determined(f).has(n);
}
