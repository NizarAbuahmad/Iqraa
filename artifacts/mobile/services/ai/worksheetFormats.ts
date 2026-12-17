/**
 * Worksheet question formats — صِل، رتّب، أين الخطأ؟، ارسم (spec 2026-10-11).
 *
 * Turns a bank pick (`pickForFormat`, lib/math-practice) into a one-question
 * section. Bank only: when the lesson's family cannot supply a format the
 * builder answers null and the caller reports it in `missingFormats`, rather
 * than inventing an item. Maths stays latin; only the labels («١)», «أ)») are
 * Arabic, since they are labels, not maths.
 */
import { pickForFormat, formatSupported, currentSession, type FormatKind } from '@workspace/math-practice';
import type { AIRequest, MissingKind, WorksheetOutput, WorksheetSection, WorksheetQuestionFormat } from './AIService.ts';
import { getLessonById, resolveGroundedKbLesson, type KBLesson } from '../knowledgeBase.ts';
import { parseDocumentGrounding } from '../documents/grounding.ts';
import { samplePlot } from '../deckVisuals.ts';

export const FORMAT_KINDS: readonly FormatKind[] = ['match', 'order', 'spot_error', 'graph'];

export function isFormatKind(t: string): t is FormatKind {
  return (FORMAT_KINDS as readonly string[]).includes(t);
}

type Lang = 'ar' | 'en';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const AR_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const EN_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const num = (n: number, lang: Lang) =>
  lang === 'ar' ? String(n).replace(/\d/g, d => AR_DIGITS[+d]!) : String(n);
const letter = (i: number, lang: Lang) => (lang === 'ar' ? AR_LETTERS : EN_LETTERS)[i] ?? String(i + 1);

const TITLES: Record<FormatKind, { ar: string; en: string }> = {
  match: { ar: 'صِل', en: 'Match' },
  order: { ar: 'رتّب الخطوات', en: 'Put in order' },
  spot_error: { ar: 'أين الخطأ؟', en: 'Spot the mistake' },
  graph: { ar: 'ارسم', en: 'Draw the graph' },
};

export function formatSectionTitle(kind: FormatKind, lang: Lang): string {
  return TITLES[kind][lang];
}

export function formatAvailability(topic: string, kb: KBLesson | null, subject?: string): Record<FormatKind, boolean> {
  return {
    match: formatSupported('match', topic, kb, subject),
    order: formatSupported('order', topic, kb, subject),
    spot_error: formatSupported('spot_error', topic, kb, subject),
    graph: formatSupported('graph', topic, kb, subject),
  };
}

/** The bank writes «x² − 4»; the plotter reads «x^2 - 4». */
export function normalizePlotExpr(e: string): string {
  return e.replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/×/g, '*');
}

/**
 * The graph's equations a stem does not already state, as «y = …». A system
 * item's problem lists its equations, so appending every expression showed
 * each one twice. Compared with spacing and notation removed («y=x^2-2x» is
 * «y = x² − 2x»). The api-server converter keeps its own copy of this rule.
 */
export function exprsMissingFromStem(stem: string, exprs: string[]): string[] {
  const text = normalizePlotExpr(stem);
  return exprs.filter(e => !statedIn(text, normalizePlotExpr(`y = ${e}`).replace(/\s+/g, ''))).map(e => `y = ${e}`);
}

/**
 * `eq` (spacing removed) appears in `text` as a whole equation: what follows
 * the match is the end, or something that cannot continue the expression — so
 * «y=x» is not found inside «y = x + 1», while «y = x² − 2x» on one line and
 * «y = x» on the next are still two equations.
 */
function statedIn(text: string, eq: string): boolean {
  const chars: string[] = [];
  const spaceBefore: boolean[] = [];
  let pending = false;
  for (const ch of text.split('')) {
    if (/\s/.test(ch)) { pending = true; continue; }
    chars.push(ch);
    spaceBefore.push(pending);
    pending = false;
  }
  const have = chars.join('');
  for (let i = have.indexOf(eq); i >= 0; i = have.indexOf(eq, i + 1)) {
    const k = i + eq.length;
    const next = have[k];
    if (next === undefined) return true;
    if (/[+\-*/^]/.test(next)) continue; // an operator continues it
    if (next === '.' && /\d/.test(have[k + 1] ?? '')) continue; // so does a decimal point
    if (spaceBefore[k] || !/[0-9A-Za-z(_√]/.test(next)) return true;
  }
  return false;
}

type Win = { xMin: number; xMax: number; yMin: number; yMax: number };

/**
 * Widen a bank window so it holds the curves, not only the answer points —
 * the window for y = x² − 4 stops at −3 while the vertex sits at −4.
 * Never shrinks; clamped to ±10 like the bank's own windows.
 */
export function fitGraphWindow(exprs: string[], window: Win): Win {
  const clamp = (v: number) => Math.max(-10, Math.min(10, v));
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of exprs) {
    const pts = samplePlot(normalizePlotExpr(e), { from: window.xMin, to: window.xMax, steps: 120 });
    for (const p of pts ?? []) {
      if (p.y < lo) lo = p.y;
      if (p.y > hi) hi = p.y;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { ...window };
  return {
    ...window,
    yMin: clamp(Math.min(window.yMin, Math.floor(lo) - 1)),
    yMax: clamp(Math.max(window.yMax, Math.ceil(hi) + 1)),
  };
}

const shuffle = <T,>(xs: T[]): T[] => xs.map(x => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(p => p[1]);

/** Shuffle indices 0..n-1, retrying so the result is not the identity when it can avoid it. */
function shuffledIndices(n: number): number[] {
  const id = Array.from({ length: n }, (_, i) => i);
  if (n < 2) return id;
  for (let t = 0; t < 8; t++) {
    const s = shuffle(id);
    if (s.some((v, i) => v !== i)) return s;
  }
  return [...id].reverse();
}

export interface FormatCtx {
  topic: string;
  kb: KBLesson | null;
  lang: Lang;
  subject?: string;
  session?: Set<string>;
  points: number;
}

export function buildFormatQuestion(
  kind: FormatKind,
  ctx: FormatCtx,
): { section: WorksheetSection; key: { answer: string; solution?: string[] } } | null {
  const { topic, kb, lang, subject, points } = ctx;
  const session = ctx.session ?? currentSession();
  const pick = pickForFormat(kind, topic, kb, lang, session, subject);
  if (!pick) return null;

  let format: WorksheetQuestionFormat;
  let text: string;
  let key: { answer: string; solution?: string[] };

  if (kind === 'match' && 'pairs' in pick) {
    const stem = lang === 'ar'
      ? 'صِل كل سؤال في العمود الأول بإجابته في العمود الثاني.'
      : 'Match each problem with its answer.';
    const left = pick.pairs.map(p => p.problem);
    const perm = shuffledIndices(pick.pairs.length); // right[j] = answer of pair perm[j]
    const right = perm.map(i => pick.pairs[i]!.answer);
    const pairs = left.map((_, i) => perm.indexOf(i));
    format = { kind: 'match', stem, left, right, pairs };
    text = [
      stem, '',
      ...left.map((l, i) => `${num(i + 1, lang)}) ${l}`), '',
      ...right.map((r, j) => `${letter(j, lang)}) ${r}`),
    ].join('\n');
    key = { answer: pairs.map((p, i) => `${num(i + 1, lang)}-${letter(p, lang)}`).join(lang === 'ar' ? '، ' : ', ') };
  } else if (kind === 'order' && 'steps' in pick && !('wrongStep' in pick)) {
    const stem = (lang === 'ar' ? 'رتّب خطوات حل المسألة الآتية:' : 'Put the steps of this solution in order:') + '\n' + pick.problem;
    const n = pick.steps.length;
    const perm = shuffledIndices(n - 1); // steps[j] = true step perm[j]
    const steps = [...perm.map(i => pick.steps[i]!), pick.steps[n - 1]!];
    const order = pick.steps.map((_, k) => (k === n - 1 ? n - 1 : perm.indexOf(k)));
    format = { kind: 'order', stem, steps, order };
    text = [stem, ...steps.map((s, j) => `${letter(j, lang)}) ${s}`)].join('\n');
    key = { answer: order.map(i => letter(i, lang)).join(lang === 'ar' ? '، ' : ', '), solution: [...pick.steps] };
  } else if (kind === 'spot_error' && 'wrongStep' in pick) {
    const stem = (lang === 'ar'
      ? 'في الحل الآتي خطوة واحدة خاطئة. حدّدها واكتبها صحيحة.'
      : 'One step in this solution is wrong. Find it and correct it.') + '\n' + pick.problem;
    format = { kind: 'spot_error', stem, steps: pick.steps, wrongStep: pick.wrongStep, fix: pick.correctLine, why: pick.why };
    text = [stem, ...pick.steps.map((s, i) => `${num(i + 1, lang)}) ${s}`)].join('\n');
    const real = pick.steps.map((s, i) => (i === pick.wrongStep ? pick.correctLine : s));
    // The reason belongs to the answer, not to the working: listed as the
    // working's first line it shifted every number by one, so «الخطوة ٤»'s fix
    // sat at item 5 of the key. `solution[i]` is now step i+1 of the paper.
    key = {
      answer: `${lang === 'ar' ? 'الخطوة' : 'Step'} ${num(pick.wrongStep + 1, lang)}: ${pick.correctLine}\n${pick.why}`,
      solution: real,
    };
  } else if (kind === 'graph' && 'exprs' in pick) {
    const stem = (lang === 'ar' ? 'ارسم في المستوى الإحداثي ثم أجب:' : 'Draw on the grid, then answer:') + '\n' + pick.problem;
    format = { kind: 'graph', stem, exprs: pick.exprs, window: fitGraphWindow(pick.exprs, pick.window) };
    text = stem;
    key = { answer: pick.answer };
  } else if (kind === 'graph' && 'finished' in pick) {
    // ارسم on paper: the blank goes on the student's paper, the finished figure only in the key. Both live in
    // `format`, never in `question.visual`. Nothing here is verified by anything, so the key carries no
    // `solution`, `check` or `verified`: marking a drawing stays with the teacher.
    format = { kind: 'draw', stem: pick.problem, blank: pick.blank, finished: pick.finished };
    text = pick.problem;
    key = { answer: pick.answer };
  } else {
    return null;
  }

  return {
    section: {
      type: kind,
      // «ارسم» fits both a graph and a drawing; the English «Draw the graph» does not sit over «Draw angle AOB…».
      title: format.kind === 'draw' && lang === 'en' ? 'Draw' : formatSectionTitle(kind, lang),
      questions: [{ text, points, fromBank: true, format }],
    },
    key,
  };
}

/**
 * Whether a request has no single bank lesson to build formats from: a
 * teacher's own document, or a unit / semester / book (`req.scope`). A format
 * question is one lesson's bank items, so neither path builds one then — and
 * every ticked kind is reported in `missingFormats`, never dropped silently.
 *
 * Read from `scope` alone, like `isRevisionRequest`: a scoped request with no
 * lesson table still has no lesson, and its topic is a label («الفصل الأول
 * كاملًا») that must not be grounded to whichever lesson it happens to match.
 * A document used to build formats whenever its title routed to a family.
 */
export function formatsHaveNoLesson(req: Pick<AIRequest, 'scope' | 'additionalContext'>): boolean {
  return !!req.scope || parseDocumentGrounding(req.additionalContext).present;
}

/** Pull the format kinds out of a ticked question-type list. */
export function splitFormatTypes(types: string[]): { formats: FormatKind[]; rest: string[] } {
  return {
    formats: types.filter(isFormatKind),
    rest: types.filter(t => !isFormatKind(t)),
  };
}

/**
 * The paper's total — the picker's own range (5–30, `ALL_QUESTION_COUNTS` in
 * `wideScopeRequest.ts`; 25 and 30 are offered on a wide scope only). One
 * clamp for the offline and the live path, so they cannot disagree on it.
 */
export function worksheetTotal(req: { numQuestions?: number }): number {
  return Math.min(30, Math.max(5, req.numQuestions ?? 8));
}

/**
 * How many format questions fit in a paper of `totalQ`. Room is what is left
 * after the worked example, the half-solved item, at least one ordinary
 * question and the word problem (when ticked); asking for more would overshoot
 * the total the teacher picked. Shared by both paths.
 */
export function formatRoom(totalQ: number, wantsWordProblem: boolean): number {
  return Math.max(0, totalQ - 3 - (wantsWordProblem ? 1 : 0));
}

/** Points per format question — the offline generator's `saPts`, shared so live agrees. */
export function formatPoints(difficulty: 'easy' | 'medium' | 'hard' | undefined): number {
  return difficulty === 'easy' ? 4 : difficulty === 'hard' ? 10 : 6;
}

/** Split the ticked formats into those that fit the total and those trimmed to keep it. */
export function fitFormats(
  formats: FormatKind[],
  rest: string[],
  totalQ: number,
): { taken: FormatKind[]; trimmed: FormatKind[] } {
  const room = formatRoom(totalQ, rest.includes('word_problem'));
  return { taken: formats.slice(0, room), trimmed: formats.slice(room) };
}

/**
 * The request the live model sees. It is never asked for a format kind — the
 * bank builds those (see `appendFormats`, and the filter in the api-server's
 * `worksheetPromptAr/En`) — and the count it is asked for is the teacher's
 * total minus the formats that fit, so formats count INSIDE the number picked.
 * A request with no single lesson (`formatsHaveNoLesson`) gets no formats, so
 * the model is asked for the whole total.
 */
export function requestWithoutFormats(req: AIRequest): AIRequest {
  const { formats, rest } = splitFormatTypes(req.questionTypes ?? []);
  if (formats.length === 0) return req;
  const totalQ = worksheetTotal(req);
  const taken = formatsHaveNoLesson(req) ? [] : fitFormats(formats, rest, totalQ).taken;
  return {
    ...req,
    questionTypes: (rest.length ? rest : ['short_answer']) as AIRequest['questionTypes'],
    numQuestions: totalQ - taken.length,
  };
}

type BuiltFormat = NonNullable<ReturnType<typeof buildFormatQuestion>>;

/** Scarcest bank first: «أين الخطأ؟» and «ارسم» have a couple of candidates a lesson, «صِل» takes five. */
const BUILD_ORDER: readonly FormatKind[] = ['spot_error', 'graph', 'order', 'match'];

/**
 * Build several formats against ONE session set. They are built scarcest-first
 * so «صِل», which takes five items, cannot leave «أين الخطأ؟» without its two,
 * and the results come back in the order ticked (the order the paper shows
 * them). A kind that cannot be built, or whose build throws, is `missing` —
 * a format bug must never cost the paper around it.
 */
export function buildFormatSet(kinds: FormatKind[], ctx: FormatCtx): { built: BuiltFormat[]; missing: FormatKind[] } {
  const results = new Map<FormatKind, BuiltFormat>();
  const session = ctx.session ?? currentSession();
  for (const kind of [...kinds].sort((a, b) => BUILD_ORDER.indexOf(a) - BUILD_ORDER.indexOf(b))) {
    try {
      const r = buildFormatQuestion(kind, { ...ctx, session });
      if (r) results.set(kind, r);
    } catch {
      /* reported as missing below */
    }
  }
  return {
    built: kinds.flatMap(k => (results.has(k) ? [results.get(k)!] : [])),
    missing: kinds.filter(k => !results.has(k)),
  };
}

/**
 * Add the bank-built format questions to a live paper, numbered on from its
 * last question. Kinds beyond `formatRoom` are trimmed (the model was asked for
 * the full remainder), and a kind the lesson's bank cannot supply — or whose
 * build throws — is reported in `missingFormats`, never invented and never
 * allowed to discard a good paper. One session set covers the whole paper so
 * two formats cannot draw the same worked item.
 */
export function appendFormats(ws: WorksheetOutput, req: AIRequest, formats: FormatKind[]): WorksheetOutput {
  if (formats.length === 0) return ws;
  // No single lesson (a document, or a wide scope): nothing to build from.
  if (formatsHaveNoLesson(req)) return { ...ws, missingFormats: [...(ws.missingFormats ?? []), ...formats] };
  const lang: Lang = req.language === 'arabic' ? 'ar' : 'en';
  // Same grounding as the offline paper: a teacher's own file has no bank lesson.
  const docs = parseDocumentGrounding(req.additionalContext);
  const topic = docs.present && docs.title ? docs.title : req.topic;
  const kb = docs.present ? null : ((req.lessonId ? getLessonById(req.lessonId) : null) ?? resolveGroundedKbLesson(topic, lang));
  const points = formatPoints(req.difficulty === 'easy' || req.difficulty === 'hard' ? req.difficulty : 'medium');
  const rest = (req.questionTypes ?? []).filter(t => !isFormatKind(t));
  const { taken, trimmed } = fitFormats(formats, rest, worksheetTotal(req));
  const sections = [...ws.sections];
  const answerKey = [...ws.answerKey];
  const missing: MissingKind[] = [...(ws.missingFormats ?? []), ...trimmed];
  // Numbered from the paper's flat question count: every consumer resolves a
  // key by flat position, so a short or gapped model key must not shift it.
  let num = ws.sections.reduce((n, s) => n + s.questions.length, 0) + 1;
  const { built, missing: unbuilt } = buildFormatSet(taken, { topic, kb, lang, subject: req.subject, session: new Set<string>(), points });
  missing.push(...unbuilt);
  for (const b of built) {
    sections.push(b.section);
    answerKey.push({ num: num++, ...b.key });
  }
  return { ...ws, sections, answerKey, ...(missing.length ? { missingFormats: missing } : {}) };
}
