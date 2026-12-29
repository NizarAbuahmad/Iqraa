/**
 * Bank items picked for the worksheet formats (صِل، رتّب، أين الخطأ؟، ارسم).
 * Same family routing and the same per-pass `session` set as every other
 * worksheet question, so a format never reuses an item the sheet already spent.
 * Bank only — nothing here is generated or guessed (spec 2026-10-11).
 */
import {
  MATH_BANK, CHEM_BANK, matchMathFamily, detectChemFamily, lessonTextBlob, isChemContext, itemStem,
  itemSpent, markShown, spendItem, takeElementaryMath,
  type ConcreteItem, type KBLesson, type Lang,
} from './index.ts';
import { stepsFor } from './steps.ts';
import { misstepsFor } from './missteps.ts';
import { ORDER_SAFE } from './orderSafe.ts';
import { drawAnglesLesson, pickDraw, type DrawPick } from './drawBank.ts';

export type FormatKind = 'match' | 'order' | 'spot_error' | 'graph';
export interface MatchPick { pairs: { problem: string; answer: string }[] }
export interface OrderPick { problem: string; steps: string[]; answer: string }
export interface SpotErrorPick { problem: string; steps: string[]; wrongStep: number; correctLine: string; why: string; answer: string }
export interface GraphPick {
  problem: string; exprs: string[]; answer: string;
  window: { xMin: number; xMax: number; yMin: number; yMax: number };
}

function pool(topic: string, kb: KBLesson | null, subject?: string): { items: ConcreteItem[]; maths: boolean } {
  if (isChemContext(topic, kb, subject)) {
    const fam = detectChemFamily(lessonTextBlob(topic, kb));
    return { items: CHEM_BANK.filter(i => i.family === fam), maths: false };
  }
  const fam = matchMathFamily(topic, kb);
  return { items: fam ? MATH_BANK.filter(i => i.family === fam) : [], maths: true };
}

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
const shuffle = <T,>(xs: T[]): T[] => xs.map(x => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(p => p[1]);

function matchCandidates(items: ConcreteItem[], used: Set<string>): ConcreteItem[] {
  const seen = new Set<string>();
  // One equation is one pair, however its items ask it (`spendItem`).
  const taken = new Set(used);
  return shuffle(items.filter(i => !itemSpent(i, used) && i.answer.length <= 24)).filter(i => {
    const k = norm(i.answer);
    if (seen.has(k) || itemSpent(i, taken)) return false;
    seen.add(k);
    spendItem(i, taken);
    return true;
  });
}
/** Only the hand-audited items whose steps have one valid order (`orderSafe.ts`). */
const orderCandidates = (items: ConcreteItem[], used: Set<string>) =>
  items.filter(i => !itemSpent(i, used) && ORDER_SAFE.has(i.id)
    && (stepsFor(i.id)?.ar.length ?? 0) >= 3 && (stepsFor(i.id)?.ar.length ?? 0) <= 6);
const spotCandidates = (items: ConcreteItem[], used: Set<string>, maths: boolean) =>
  maths ? items.filter(i => !itemSpent(i, used) && stepsFor(i.id) && misstepsFor(i.id).length > 0) : [];
/** A point list on the ±10 grid: what a student can read off their own drawing. */
function onGrid(answer: string): boolean {
  const nums = answer.match(/\(\s*[-−]?\d+\s*[،,]\s*[-−]?\d+\s*\)/g)?.join(' ').match(/\d+/g);
  return !!nums && nums.every(n => Number(n) <= 10);
}
/** Graph items, and the systems whose two equations are both «y = …» curves. */
const drawable = (i: ConcreteItem) =>
  i.kind === 'graph' || (i.kind === 'system' && [i.eq, i.eq2].every(e => /^\s*y\s*=/.test(e ?? '')) && onGrid(i.answer));
const graphCandidates = (items: ConcreteItem[], used: Set<string>, maths: boolean) =>
  maths ? items.filter(i => !itemSpent(i, used) && drawable(i)) : [];

/**
 * «صِل» for a Grade 1–9 maths lesson, which has no banked family: pairs from the
 * lesson's own generator, the same one its other questions come from. «رتّب» and
 * «أين الخطأ؟» need hand-checked working, so they stay unavailable there.
 */
function generatedPairs(topic: string, kb: KBLesson | null, lang: Lang, session: Set<string>): MatchPick['pairs'] {
  const grade = Number(/^kbl-g([1-9])-math-/.exec(kb?.id ?? '')?.[1]);
  const pairs: MatchPick['pairs'] = [];
  const answers = new Set<string>();
  for (let t = 0; grade && t < 40 && pairs.length < 5; t++) {
    const q = takeElementaryMath('short_answer', topic, kb, grade, 'medium', lang, 1, session);
    if (!q) break;
    const problem = q.text.split('\n')[0]!.trim();
    if (q.text.includes('\n') || q.answer.length > 24 || answers.has(norm(q.answer))
      // Two identical stems with different answers cannot be matched.
      || pairs.some(p => norm(p.problem) === norm(problem))) continue;
    answers.add(norm(q.answer));
    pairs.push({ problem, answer: q.answer });
  }
  return pairs;
}

/** Pure availability check: marks nothing used. */
export function formatSupported(kind: FormatKind, topic: string, kb: KBLesson | null, subject?: string): boolean {
  const { items, maths } = pool(topic, kb, subject);
  const none = new Set<string>();
  if (kind === 'match') return matchCandidates(items, none).length >= 4 || (maths && generatedPairs(topic, kb, 'ar', none).length >= 4);
  if (kind === 'order') return orderCandidates(items, none).length > 0;
  if (kind === 'spot_error') return spotCandidates(items, none, maths).length > 0;
  return graphCandidates(items, none, maths).length > 0 || drawAnglesLesson(topic, kb, subject);
}

function windowFor(answer: string): GraphPick['window'] {
  const pts = [...answer.matchAll(/\(\s*([-−]?\d+(?:\.\d+)?)\s*[،,]\s*([-−]?\d+(?:\.\d+)?)\s*\)/g)]
    .map(m => [Number(m[1]!.replace('−', '-')), Number(m[2]!.replace('−', '-'))] as const);
  if (pts.length === 0) return { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };
  const clamp = (v: number) => Math.max(-10, Math.min(10, v));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return {
    xMin: clamp(Math.floor(Math.min(...xs, 0) - 3)), xMax: clamp(Math.ceil(Math.max(...xs, 0) + 3)),
    yMin: clamp(Math.floor(Math.min(...ys, 0) - 3)), yMax: clamp(Math.ceil(Math.max(...ys, 0) + 3)),
  };
}

export function pickForFormat(
  kind: FormatKind, topic: string, kb: KBLesson | null, lang: Lang, session: Set<string>, subject?: string,
): MatchPick | OrderPick | SpotErrorPick | GraphPick | DrawPick | null {
  const { items, maths } = pool(topic, kb, subject);
  const ar = lang === 'ar';
  if (kind === 'match') {
    const c = matchCandidates(items, session);
    if (c.length < 4) {
      const pairs = maths ? generatedPairs(topic, kb, lang, session) : [];
      return pairs.length >= 4 ? { pairs } : null;
    }
    const take = c.slice(0, 5);
    take.forEach(i => spendItem(i, session));
    return { pairs: take.map(i => ({ problem: itemStem(i, ar), answer: i.answer })) };
  }
  if (kind === 'order') {
    const c = shuffle(orderCandidates(items, session))[0];
    if (!c) return null;
    spendItem(c, session);
    // Every step is printed, so what they state is answered on the page.
    markShown(stepsFor(c.id)![lang], session);
    return { problem: itemStem(c, ar), steps: [...stepsFor(c.id)![lang]], answer: c.answer };
  }
  if (kind === 'spot_error') {
    const c = shuffle(spotCandidates(items, session, maths))[0];
    if (!c) return null;
    spendItem(c, session);
    const m = shuffle(misstepsFor(c.id))[0]!;
    const real = [...stepsFor(c.id)![lang]];
    // The steps around the wrong one are printed as they are.
    markShown(real.filter((_, i) => i !== m.stepIndex), session);
    const steps = real.map((s, i) => (i === m.stepIndex ? (ar ? m.wrongAr : m.wrongEn) : s));
    return { problem: itemStem(c, ar), steps, wrongStep: m.stepIndex, correctLine: real[m.stepIndex]!, why: ar ? m.whyAr : m.whyEn, answer: c.answer };
  }
  const c = shuffle(graphCandidates(items, session, maths))[0];
  // The coordinate graph wins whenever the lesson has a graph item; the two are disjoint in practice.
  if (!c) return drawAnglesLesson(topic, kb, subject) ? pickDraw(topic, kb, lang, session) : null;
  spendItem(c, session);
  const exprs = [c.eq, c.eq2].filter((e): e is string => !!e).map(e => e.replace(/^\s*y\s*=\s*/, ''));
  return { problem: itemStem(c, ar), exprs, answer: c.answer, window: windowFor(c.answer) };
}
