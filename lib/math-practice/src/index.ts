/**
 * Shared concrete math practice.
 *
 * Worksheet / quiz / homework / activity all pull from here so math never
 * falls back to abstract meta-prompts ("اشرح كيف يساعدك فهم X"). Since
 * 2026-09-13 the evaluation generator on the API server draws from it too,
 * which is why this lives in `lib/` rather than in the mobile bundle: an exam
 * that marks itself needs items whose answers are known, and the only two
 * sources of those are a real model and this bank.
 *
 * **It deliberately does not import the knowledge base.** `knowledgeBase.ts` is
 * 3,000 lines pulling in every curriculum catalog the app ships, and it only
 * ever supplied two things here: a lesson type, and one `getBookForLesson`
 * lookup for a subject id. Both are now parameters — the caller already knows
 * its own subject, and dragging the catalogs onto the server to re-derive it
 * would have made this package unusable there.
 */

/**
 * The fields this bank actually reads off a lesson.
 *
 * Structural on purpose: the mobile app's `KBLesson` satisfies it without
 * either side importing the other, and nothing here can quietly start
 * depending on a field the API server has no way to supply.
 */
import type { Figure } from '@workspace/figure';
import { CHEM_BANK, detectChemFamily, type ChemFamily } from './chemistry.ts';
import { subjectIdFromName } from './subjects.ts';
import { stepsFor } from './steps.ts';
import { elementaryOpsForTitle, makeElementaryItem } from './elementary.ts';
import { makeTopicItem, reserveStems, topicFor } from './topics.ts';
import { G10_LESSON_FIRST } from './grade10.ts';
import { servedFrames, spreadScore, stemFrame } from './stemFrame.ts';
import { ITEM_FOCUS, SPLIT_FAMILIES, focusForTitles, type LessonFocus } from './lessonFocus.ts';

export type { LessonFocus } from './lessonFocus.ts';

import { isUnlistedPick } from './picks.ts';
export { isChemContext, detectChemFamily, CHEM_BANK } from './chemistry.ts';
export type { ChemFamily } from './chemistry.ts';
export { subjectIdFromName } from './subjects.ts';
export { stepsFor, solvedItemIds, completionSplit } from './steps.ts';
export type { SolutionSteps } from './steps.ts';
export { MISSTEPS, misstepsFor } from './missteps.ts';
export { ORDER_SAFE } from './orderSafe.ts';
export { pickForFormat, formatSupported } from './formatsBank.ts';
export type { FormatKind, MatchPick, OrderPick, SpotErrorPick, GraphPick } from './formatsBank.ts';
export { drawAnglesLesson, pickDraw } from './drawBank.ts';
export type { DrawPick, DrawKind } from './drawBank.ts';
export type { Misstep } from './missteps.ts';
export { detectElementaryOp, elementaryOpsForTitle } from './elementary.ts';
export { topicFor } from './topics.ts';
export { sameKind, stemFrame } from './stemFrame.ts';
export { isPick, isUnlistedPick } from './picks.ts';
export { difficultyLoad } from './earlyDifficulty.ts';

export interface PracticeLesson {
  id: string;
  titleAr: string;
  titleEn: string;
  objectives: string[];
  keyConceptsAr: string[];
  keyConceptsEn: string[];
}

/** Retained name so the mobile call sites read unchanged after the move. */
export type KBLesson = PracticeLesson;

export type Lang = 'ar' | 'en';
export type QType = 'multiple_choice' | 'short_answer' | 'fill_blank' | 'true_false' | 'word_problem';
export type DiffTier = 'easy' | 'medium' | 'hard';

export interface PracticeWQ {
  text: string;
  options?: string[];
  answer: string;
  points: number;
  /**
   * The checked working for this item, in the question's language — present
   * only when a person wrote and verified it (`steps.ts`). A worksheet shows it
   * in the teacher's key; absent means the key shows the answer alone, never a
   * derived solution.
   */
  steps?: string[];
  /**
   * True when the item is a real-life story (`ConcreteItem.story`). A worksheet's
   * «مسألة حياتية» needs one; an equation with «اكتب الحل» under it is not.
   * Absent for everything else, including the word-problem slot of a lesson
   * whose family has no story left.
   */
  story?: boolean;
  /** A drawing the question is about (`@workspace/figure`); present only where the bank built it from the same numbers as the answer. */
  visual?: Figure;
}

/**
 * Chemistry sits alongside maths rather than in its own package: the take,
 * dedupe and format machinery below is subject-agnostic, and a second copy of
 * it would be 150 lines duplicated to hold a different array. The package name
 * is now narrower than its contents — `takeConcreteMath` and the maths bank
 * behave exactly as before, and `takeConcreteChem` is the same code over
 * `CHEM_BANK`.
 */
type MathFamily =
  | 'exp_eq'
  | 'system_graph'
  | 'linear_quad'
  | 'quad_system'
  | 'simplify_exp'
  | 'circle'
  | 'trig'
  | 'trig_apps'
  | 'functions'
  | 'sequences'
  | 'derivative'
  | 'vectors'
  | 'stats'
  | 'algebra'
  /** Grades 1–6, generated per lesson — see `./elementary.ts`. */
  | 'arith'
  /** Computed per lesson title for the lessons neither of the above covers — see `./topics.ts`. */
  | 'topic';

/** A bank family: maths (below) or chemistry (`./chemistry.ts`). */
export type Family = MathFamily | ChemFamily;

export interface ConcreteItem {
  id: string;
  family: Family;
  diff: DiffTier;
  /** Canonical problem (short-answer / solve stem). */
  eq: string;
  answer: string;
  wrongs: string[];
  eq2?: string;
  kind?: 'single' | 'system' | 'word' | 'simplify' | 'graph';
  wordAr?: string;
  wordEn?: string;
  /** Optional stem overrides */
  promptAr?: string;
  promptEn?: string;
  /** Which of the book's lessons the item practises, in a family that holds several — `./lessonFocus.ts`. */
  focus?: LessonFocus;
  /**
   * A real-life situation, which a worksheet's «مسألة حياتية» may print. Set by
   * hand: `kind: 'word'` only says the item has its own wording, and holds a
   * GeoGebra task (`g-h3`) and a number puzzle (`lq-w1`) as well.
   */
  story?: true;
  /** A drawing the question is about; copied onto the `PracticeWQ` by `takeFromBank`. */
  visual?: Figure;
}

// ─── Session dedupe (one generation pass) ────────────────────────────────────

const usedIds = new Set<string>();

export function beginMathPracticeSession(): void {
  usedIds.clear();
}

/** The module-level used-id set, so offline worksheet formats dedupe against the same set as every other question on the sheet. */
export function currentSession(): Set<string> { return usedIds; }

/**
 * An expression as it can be compared: no spaces or braces, superscript digits
 * and the minus sign written plainly. «81 = 3^4», «81=3⁴» and «81 = 3^{4}» are one.
 */
function normMath(s: string): string {
  const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
  let out = '';
  let inSup = false;
  for (const ch of s) {
    const d = SUP[ch];
    if (d !== undefined) { out += (inSup ? '' : '^') + d; inSup = true; continue; }
    inSup = false;
    if (/\s|[{}]/.test(ch)) continue;
    out += ch === '−' ? '-' : ch;
  }
  return out.toLowerCase();
}

/**
 * The equation an item is about. Two items with one equation are one question
 * asked two ways — `exp-m4` «أوجد حل 9^x = 27» and `exp-v2` «هل x = 2 حل
 * للمعادلة 9^x = 27؟» — and one paper printed both (2026-11-13).
 *
 * Maths only. A chemistry item's `eq` is a context tag — a reaction, a
 * formula, «أمثلة» — that different questions share (the bond type in Cl₂ and
 * the shared pairs in Cl₂), so keying on it would drop real questions.
 */
function eqKey(item: ConcreteItem): string | null {
  if (!MATH_ITEMS.has(item)) return null;
  return `eq:${normMath(item.eq)}${item.eq2 ? `|${normMath(item.eq2)}` : ''}`;
}

/** Spend an item in a pass: its id and, for maths, its equation. */
export function spendItem(item: ConcreteItem, used: Set<string>): void {
  used.add(item.id);
  const key = eqKey(item);
  if (key) used.add(key);
}

/** `spendItem` by id, for a caller holding a `SolvedItem` — maths or chemistry. */
export function spendItemById(id: string, used: Set<string>): void {
  const item = MATH_BANK.find(i => i.id === id) ?? CHEM_BANK.find(i => i.id === id);
  if (item) spendItem(item, used);
  else used.add(id);
}

/**
 * Working the page prints — a worked example's steps, a half-solved question's
 * given steps. A maths item whose answer that working states is answered on the
 * page: «81 = 3^4» printed in a half-solved question, then «اكتب العدد 81 على
 * صورة قوة أساسها 3» as question 3 (2026-11-13).
 */
export function markShown(lines: readonly string[], used: Set<string>): void {
  for (const line of lines) used.add(`shown:${normMath(line)}`);
}

/**
 * Whether `needle` stands in `hay` as a whole expression, not inside a longer
 * one: «2^x=8» is not in «32^x=8» nor in «3·2^x=8», and «x^2» is not in «x^2-1».
 */
function standsIn(hay: string, needle: string): boolean {
  const edge = /[0-9a-z.^_+\-*/·×÷(]/;
  for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + 1)) {
    const before = hay[at - 1];
    const after = hay[at + needle.length];
    if ((before === undefined || !edge.test(before)) && (after === undefined || !edge.test(after))) return true;
  }
  return false;
}

/** Spent in this pass: the item itself, another asking its equation, or working on the page that states its answer. */
export function itemSpent(item: ConcreteItem, used: Set<string>): boolean {
  const key = eqKey(item);
  if (used.has(item.id) || (key !== null && used.has(key))) return true;
  if (key === null) return false;
  // Only an equation that holds the item's own answer is answered by stating
  // it: «81 = 3^4» answers «اكتب 81 كقوة أساسها 3» (answer 3⁴), while
  // «f(x) = x²» printed in working answers nothing about its derivative, and
  // «n = 2 mol» or «a=7, b=7, C=60°» are givens.
  const eq = normMath(item.eq);
  const answer = normMath(item.answer);
  if (!eq.includes('=') || item.eq2 || !answer || !eq.includes(answer)) return false;
  for (const k of used) {
    if (k.startsWith('shown:') && standsIn(k.slice(6), eq)) return true;
  }
  return false;
}

/**
 * The lesson's name and nothing else — what routing reads. See `elementaryOpsForTitle`.
 * Each distinct name once: the topic is usually the lesson's own Arabic title, and
 * joining it twice let a pattern match across the seam («…والقسمة الكسور والقسمة»
 * read as dividing fractions).
 */
export function lessonTitleBlob(topic: string, kb: KBLesson | null): string {
  return [...new Set([topic, kb?.titleAr ?? '', kb?.titleEn ?? ''].filter(Boolean))].join(' ');
}

/**
 * The topic generator for a lesson. Each name is tried on its own — the
 * generators' patterns are anchored to a whole title, which the joined blob
 * above is not.
 */
function topicForLesson(topic: string, kb: KBLesson | null, grade: number) {
  for (const t of [topic, kb?.titleAr ?? ''].filter(Boolean)) {
    const gen = topicFor(t, grade);
    if (gen) return gen;
  }
  return null;
}

/**
 * The lesson's own generator when it is one of the thin Grade 10 lessons in
 * `G10_LESSON_FIRST` (see `./grade10.ts`), else null. Read by title, exactly as
 * `topicForLesson`, so every other lesson — including every other Grade 10
 * lesson — goes on to its bank family unchanged.
 */
function g10LessonFirst(topic: string, kb: KBLesson | null) {
  const gen = topicForLesson(topic, kb, 10);
  return gen && G10_LESSON_FIRST.has(gen.id) ? gen : null;
}

export function lessonTextBlob(topic: string, kb: KBLesson | null): string {
  return [
    topic,
    kb?.id ?? '',
    kb?.titleAr ?? '',
    kb?.titleEn ?? '',
    ...(kb?.objectives ?? []),
    ...(kb?.keyConceptsAr ?? []),
    ...(kb?.keyConceptsEn ?? []),
  ].join(' ');
}

const MATH_TEXT_RE = /رياضيات|math|kbl-math|kbu-math|kb-math|معادل|أسي|أسس|دائر|مثلث|جيوب|جيب|اقتران|مشتق|متجه|احتمال|إحصاء|جيوجبرا|geogebra|quadratic|trigon|derivative|vector|circle|exponent|polynomial|sequence|statistic|probabilit/i;

/**
 * Is this generation for a maths lesson?
 *
 * Subject is authoritative, not additive: a chemistry lesson on «المعادلة
 * الكيميائية» (chemical *equation*) or a finance lesson mentioning «تراكم
 * أسي» (exponential growth) used to still flip this to `true`, because the
 * old version only ever appended `subject` to the same blob it ran one regex
 * over — the topic/lesson text could still out-vote a correctly-passed
 * non-math subject. See CLAUDE.md: "Generators branch on the subject NAME."
 *
 * `kb`, when present, is the ground truth — its own book's `subjectId` is
 * looked up directly rather than trusting the caller's `subject` string a
 * second time. `subject` is the fallback for an ungrounded topic (no KB
 * lesson resolved) where nothing else names the subject. Only when neither
 * gives a real answer does this fall back to the old topic/lesson-text
 * heuristic, which is still what free-text topics with no picked lesson need.
 *
 * A caller whose `subject` disagrees with the resolved lesson loses, by
 * design — `mathPractice.test.ts` pins that in both directions. What stops
 * that becoming "«اللغة العربية» returns systems of equations" is not this
 * function: it is `groundedSubjectConflict` on the generator screens, which
 * refuses a topic whose grounded lesson belongs to another subject before any
 * generation starts. That guard is the reason the precedence here is safe, so
 * a new generator screen that skips it re-opens the hole — see CLAUDE.md,
 * "Generators branch on the subject NAME".
 */
export function isMathContext(
  topic: string,
  kb: KBLesson | null,
  subject?: string,
  /**
   * The lesson's own subject id, when the caller can resolve one. Passed in
   * rather than looked up: on mobile it comes from `getBookForLesson`, and on
   * the server the evaluation already stores its `subjectId`.
   */
  lessonSubjectId?: string,
): boolean {
  if (lessonSubjectId) return lessonSubjectId === 'mathematics';

  const named = subjectIdFromName(subject);
  if (named) return named === 'mathematics';

  return MATH_TEXT_RE.test(lessonTextBlob(topic, kb));
}

/**
 * Which bank family a lesson belongs to, or null when none of them is about it.
 *
 * Routing reads the lesson's TITLE (and its catalog id for the unit-1 codes),
 * not its summary and concepts. The old version ran one ordered list of regexes
 * over everything, so incidental words in a lesson's body outvoted its name:
 * «النسب المثلثية» served circles (its summary mentions a hypotenuse), «جمع
 * المتجهات» served triangles, «أشكال الانتشار» served graph-intersection items.
 *
 * Each pattern names only what the family's items actually practise, so a
 * lesson the bank has no items for — «تمثيل الاقترانات المثلثية», «قسمة كثيرات
 * الحدود», «مقاييس التشتت» — returns null and is refused, instead of being
 * handed «algebra».
 */
// Grade 10 semester 1 only, anchored: every book has a unit 1, and a bare «u1_l1»
// served Grade 10 systems to Grade 3 place value and to Arabic listening.
const FAMILY_BY_ID: Array<[RegExp, MathFamily]> = [
  [/^kbl-math-s1-nccd-u1_l4$/, 'exp_eq'],
  [/^kbl-math-s1-nccd-u1_lab$/, 'system_graph'],
  [/^kbl-math-s1-nccd-u1_l1$/, 'linear_quad'],
  [/^kbl-math-s1-nccd-u1_l2$/, 'quad_system'],
  [/^kbl-math-s1-nccd-u1_l3$/, 'simplify_exp'],
];

const FAMILY_BY_TITLE: Array<[RegExp, MathFamily]> = [
  [/معادل(?:ة|ات)\s*(?:ال)?أسية|exponential\s*equation/i, 'exp_eq'],
  [/ميل\s*(?:ال)?منحنى|ميل\s*مماس|مماس\s*المنحنى|اشتقاق|مشتق|القيم\s*(?:ال)?(?:عظمى|صغرى)|derivative/i, 'derivative'],
  [/خطية\s*ومعادلة\s*تربيعية|linear.*quadratic|quadratic.*linear/i, 'linear_quad'],
  [/معادلتين\s*تربيعيتين|two\s*quadratic/i, 'quad_system'],
  [/جيوجبرا|geogebra|بيانيا|graphically/i, 'system_graph'],
  [/تبسيط.*أسي|مقادير\s*أسية|simplify.*exponent|rational\s*exponent/i, 'simplify_exp'],
  [/قانون\s*الجيوب|جيو?ب\s*(?:ال)?تمام|law\s*of\s*(?:sines|cosines)/i, 'trig_apps'],
  [/معادلة\s*الدائرة|الدائرة\s*ومعادلتها|الأقواس|القطاعات?|محيط\s*الدائرة|مساحة\s*الدائرة|^\s*(?:ال)?دائرة\s*$|equation\s*of\s*a\s*circle/i, 'circle'],
  [/متجه|vector|الضرب\s*القياسي/i, 'vectors'],
  [/النسب\s*المثلثية|المعادلات\s*المثلثية|trigonometric\s*(?:ratio|equation)/i, 'trig'],
  [/احتمال|الوسط\s*الحسابي|الوسيط|النزعة\s*المركزية|probabilit|measures?\s*of\s*central/i, 'stats'],
  [/المتتاليات?|sequence|series/i, 'sequences'],
  [/الاقتران\s*العكسي|تركيب\s*الاقترانات|inverse\s*function|composition/i, 'functions'],
  // Linear and quadratic equations, for a typed topic or an older lesson title.
  [/المعادل(?:ة|ات)\s*(?:ال)?(?:خطية|تربيعية|من\s*الدرجة)|quadratic|linear\s*equation|حل\s*المعادلات|^\s*(?:ال)?معادل(?:ة|ات)\s*$/i, 'algebra'],
];

export function matchMathFamily(topic: string, kb: KBLesson | null): MathFamily | null {
  const id = kb?.id ?? '';
  for (const [re, family] of FAMILY_BY_ID) if (re.test(id)) return family;
  // A digital-skills «GeoGebra» lesson is about the tool, not about systems of equations.
  if (/-digital-/.test(id)) return null;
  // «قسمة كثيرات الحدود» is polynomial division, which no item practises.
  const titles = [topic, kb?.titleAr ?? '', kb?.titleEn ?? ''].filter(Boolean);
  for (const [re, family] of FAMILY_BY_TITLE) {
    if (titles.some(t => re.test(t) && !/قسمة\s*كثيرات/.test(t))) return family;
  }
  return null;
}

/**
 * The item lessons this lesson accepts, when its family holds several of the
 * book's lessons — `./lessonFocus.ts`. Null for a one-lesson family, or a title
 * that names none of them (a typed «المتجهات» takes the whole family).
 */
export function lessonFocus(topic: string, kb: KBLesson | null): LessonFocus[] | null {
  const family = matchMathFamily(topic, kb);
  if (!family || !(SPLIT_FAMILIES as readonly string[]).includes(family)) return null;
  return focusForTitles([topic, kb?.titleAr ?? '', kb?.titleEn ?? ''].filter(Boolean));
}

/**
 * Kept for callers that want a family no matter what (the premade-sheet
 * builder); the question generators use `matchMathFamily` and refuse on null.
 */
export function detectMathFamily(topic: string, kb: KBLesson | null): MathFamily {
  return matchMathFamily(topic, kb) ?? 'algebra';
}

/**
 * Does the maths bank have items that are ABOUT this lesson?
 *
 * Grades 1–6 are generated per lesson (`elementaryOpsForTitle`); Grade 10 has
 * the banked families; Grades 7–9 have neither, and used to be served the
 * Grade 10 bank — proportion got quadratics, counting outcomes got medians.
 * `grade` is null for a free-typed topic with no lesson behind it, which can
 * only be matched against the banked families.
 */
export function mathBankCovers(topic: string, kb: KBLesson | null, grade: number | null): boolean {
  if (grade !== null && grade >= 1 && grade <= 9) {
    const title = lessonTitleBlob(topic, kb);
    return (grade <= 6 && elementaryOpsForTitle(title).length > 0) || topicForLesson(topic, kb, grade) !== null;
  }
  // Grade 10 has the banked families; a lesson none of them is about may still have a generator
  return matchMathFamily(topic, kb) !== null || g10LessonFirst(topic, kb) !== null || (grade === 10 && topicForLesson(topic, kb, grade) !== null);
}

function placeCorrect(correct: string, wrongs: string[]): string[] {
  const pos = Math.floor(Math.random() * (wrongs.length + 1));
  return [...wrongs.slice(0, pos), correct, ...wrongs.slice(pos)];
}

/**
 * A leading `label = ` on an answer: `f'(x) = 2x`, `|v| = 5`, `الميل = 6`.
 *
 * The label must be a single token — no spaces — so this cannot mistake the
 * `=` inside «متعامدان (الضرب القياسي = 0)» or «قيم حرجة عند x = ±1» for a
 * prefix and slice the answer in half.
 */
const ANSWER_LABEL = /^([^\s=]{1,12})\s*=\s*(.+)$/u;

/**
 * Make all four options the same shape.
 *
 * The bank stores answers labelled and distractors bare — answer
 * `f'(x) = 3x² − 4` against wrongs `3x²`, `x² − 4`, `3x − 4`. Projected, the
 * correct option was the only one carrying a prefix, so a student could pick
 * it without doing any maths, and the same tell ran through the vectors,
 * statistics and functions items too. Whatever else a distractor is for, it
 * cannot be eliminable on sight.
 *
 * Only strips when the distractors are bare. Where they carry their own
 * labels (`x = 5`, `x = 11`) the set is already consistent and is left
 * alone — stripping there would remove the `x =` that makes the answer
 * readable.
 */
function levelOptionShape(
  correct: string,
  wrongs: string[],
): { correct: string; wrongs: string[] } {
  const labelled = correct.match(ANSWER_LABEL);
  if (!labelled) return { correct, wrongs };
  if (wrongs.some(w => w.includes('='))) return { correct, wrongs };
  return { correct: labelled[2]!.trim(), wrongs };
}

// ─── Concrete banks (real solvable items — not meta prompts) ─────────────────

export const MATH_BANK: ConcreteItem[] = [
  // ── Exponential equations ──
  { id: 'exp-e1', family: 'exp_eq', diff: 'easy', eq: '2^x = 32', answer: 'x = 5', wrongs: ['x = 4', 'x = 6', 'x = 16'] },
  { id: 'exp-e2', family: 'exp_eq', diff: 'easy', eq: '3^x = 27', answer: 'x = 3', wrongs: ['x = 2', 'x = 9', 'x = 4'] },
  { id: 'exp-e3', family: 'exp_eq', diff: 'easy', eq: '5^x = 125', answer: 'x = 3', wrongs: ['x = 2', 'x = 5', 'x = 25'] },
  { id: 'exp-e4', family: 'exp_eq', diff: 'easy', eq: '2^x = 16', answer: 'x = 4', wrongs: ['x = 3', 'x = 8', 'x = 2'] },
  { id: 'exp-e5', family: 'exp_eq', diff: 'easy', eq: '10^x = 1000', answer: 'x = 3', wrongs: ['x = 2', 'x = 4', 'x = 100'] },
  { id: 'exp-e6', family: 'exp_eq', diff: 'easy', eq: '4^x = 64', answer: 'x = 3', wrongs: ['x = 2', 'x = 4', 'x = 16'] },
  { id: 'exp-m1', family: 'exp_eq', diff: 'medium', eq: '2^{x+1} = 32', answer: 'x = 4', wrongs: ['x = 5', 'x = 3', 'x = 16'] },
  { id: 'exp-m2', family: 'exp_eq', diff: 'medium', eq: '3^{2x} = 81', answer: 'x = 2', wrongs: ['x = 4', 'x = 3', 'x = 1'] },
  { id: 'exp-m3', family: 'exp_eq', diff: 'medium', eq: '4^x = 2^{x+3}', answer: 'x = 3', wrongs: ['x = 2', 'x = 1.5', 'x = 6'] },
  { id: 'exp-m4', family: 'exp_eq', diff: 'medium', eq: '9^x = 27', answer: 'x = 3/2', wrongs: ['x = 2', 'x = 3', 'x = 1/2'] },
  { id: 'exp-m5', family: 'exp_eq', diff: 'medium', eq: '8^x = 4^{x+1}', answer: 'x = 2', wrongs: ['x = 1', 'x = 4', 'x = 3'] },
  { id: 'exp-m6', family: 'exp_eq', diff: 'medium', eq: '5^{x-1} = 25', answer: 'x = 3', wrongs: ['x = 2', 'x = 1', 'x = 4'] },
  { id: 'exp-h1', family: 'exp_eq', diff: 'hard', eq: '2^x = 4^y', eq2: 'x + y = 6', answer: 'x = 4 ، y = 2', wrongs: ['x = 2 ، y = 4', 'x = 3 ، y = 3', 'x = 6 ، y = 0'], kind: 'system' },
  { id: 'exp-h2', family: 'exp_eq', diff: 'hard', eq: '3^x = 9^y', eq2: 'x − y = 1', answer: 'x = 2 ، y = 1', wrongs: ['x = 1 ، y = 0', 'x = 3 ، y = 2', 'x = 4 ، y = 3'], kind: 'system' },
  { id: 'exp-h3', family: 'exp_eq', diff: 'hard', eq: '4^{x} = 8^{x-1}', answer: 'x = 3', wrongs: ['x = 2', 'x = 1', 'x = 4'] },
  { id: 'exp-h4', family: 'exp_eq', diff: 'hard', eq: '2^{x+2} = 2^x + 12', answer: 'x = 2', wrongs: ['x = 1', 'x = 3', 'x = 4'] },
  {
    id: 'exp-h5', family: 'exp_eq', diff: 'easy', eq: '2^t = 32', answer: 't = 5', wrongs: ['t = 4', 't = 6', 't = 32'], kind: 'word', story: true,
    wordAr: 'تتضاعف مستعمرة بكتيريا كل ساعة: N = N₀ · 2^t. متى تصبح المستعمرة 32 ضعف الحجم الابتدائي؟ اكتب المعادلة وحلّها.',
    wordEn: 'Bacteria double each hour: N = N₀ · 2^t. After how many hours is the colony 32× initial size? Write and solve.',
  },
  // Beside solving: writing a number as a power of a base (the step every
  // solution starts from), using one exponential to find another, checking a
  // value by substitution, and a halving model. 14 of the 17 items above are
  // «أوجد حل المعادلة», so an offline quiz on this lesson was that one ask
  // nearly throughout (measured 2026-10-17). Answers are recomputed in
  // lessonKinds.test.ts.
  { id: 'exp-p1', family: 'exp_eq', diff: 'easy', eq: '32 = 2^5', answer: '2⁵', wrongs: ['2⁴', '2⁶', '5²'], promptAr: 'اكتب العدد 32 على صورة قوة أساسها 2.', promptEn: 'Write 32 as a power of 2.' },
  { id: 'exp-p2', family: 'exp_eq', diff: 'easy', eq: '81 = 3^4', answer: '3⁴', wrongs: ['3³', '3⁵', '4³'], promptAr: 'اكتب العدد 81 على صورة قوة أساسها 3.', promptEn: 'Write 81 as a power of 3.' },
  { id: 'exp-g1', family: 'exp_eq', diff: 'medium', eq: '2^x = 8', answer: '16', wrongs: ['9', '32', '4'], promptAr: 'إذا كان 2^x = 8، فما قيمة 2^{x+1}؟', promptEn: 'If 2^x = 8, what is 2^{x+1}?' },
  { id: 'exp-g2', family: 'exp_eq', diff: 'medium', eq: '3^x = 5', answer: '25', wrongs: ['10', '15', '125'], promptAr: 'إذا كان 3^x = 5، فما قيمة 3^{2x}؟', promptEn: 'If 3^x = 5, what is 3^{2x}?' },
  { id: 'exp-v1', family: 'exp_eq', diff: 'easy', eq: '2^{x+1} = 16', answer: 'نعم، لأن 2⁴ = 16', wrongs: ['لا، لأن 2³ = 8', 'لا، لأن 2⁴ = 32', 'نعم، لأن 2³ = 16'], promptAr: 'هل x = 3 حل للمعادلة 2^{x+1} = 16؟ علّل.', promptEn: 'Is x = 3 a solution of 2^{x+1} = 16? Explain.' },
  { id: 'exp-v2', family: 'exp_eq', diff: 'medium', eq: '9^x = 27', answer: 'لا، لأن 9² = 81', wrongs: ['نعم، لأن 9² = 27', 'نعم، لأن 9 × 3 = 27', 'لا، لأن 9² = 18'], promptAr: 'هل x = 2 حل للمعادلة 9^x = 27؟ علّل.', promptEn: 'Is x = 2 a solution of 9^x = 27? Explain.' },
  {
    id: 'exp-h6', family: 'exp_eq', diff: 'hard', eq: '80 · (1/2)^t = 5', answer: 't = 4', wrongs: ['t = 3', 't = 5', 't = 16'], kind: 'word', story: true,
    wordAr: 'تتناقص كمية مادة مشعة إلى النصف كل يوم، وكانت كميتها في البداية 80 غرامًا. بعد كم يومًا تصبح كميتها 5 غرامات؟ اكتب المعادلة وحلّها.',
    wordEn: 'A radioactive substance halves every day and starts at 80 g. After how many days are 5 g left? Write and solve.',
  },

  // ── Graphical systems (GeoGebra lab) ──
  { id: 'g-e1', family: 'system_graph', diff: 'easy', eq: 'y = x + 1', eq2: 'y = −x + 3', answer: '(1, 2)', wrongs: ['(2, 1)', '(0, 1)', '(3, 0)'], kind: 'graph', promptAr: 'أوجد نقطة تقاطع المستقيمين بيانياً أو جبرياً:\ny = x + 1\ny = −x + 3', promptEn: 'Find the intersection of:\ny = x + 1\ny = −x + 3' },
  { id: 'g-e2', family: 'system_graph', diff: 'easy', eq: 'y = 2x', eq2: 'y = −x + 6', answer: '(2, 4)', wrongs: ['(3, 6)', '(1, 2)', '(0, 6)'], kind: 'graph', promptAr: 'أوجد نقطة تقاطع:\ny = 2x\ny = −x + 6', promptEn: 'Find the intersection of:\ny = 2x\ny = −x + 6' },
  { id: 'g-m1', family: 'system_graph', diff: 'medium', eq: 'y = x²', eq2: 'y = x + 2', answer: '(−1, 1) و (2, 4)', wrongs: ['(0, 0) فقط', '(1, 1) و (2, 4)', 'لا تقاطع'], kind: 'graph', promptAr: 'كم نقطة تقاطع للمنحنى y = x² والمستقيم y = x + 2؟ أوجدها.', promptEn: 'How many intersections does y = x² have with y = x + 2? Find them.' },
  { id: 'g-m2', family: 'system_graph', diff: 'medium', eq: 'y = x² − 4', eq2: 'y = 0', answer: '(−2, 0) و (2, 0)', wrongs: ['(0, −4) فقط', '(4, 0)', 'لا تقاطع'], kind: 'graph', promptAr: 'أوجد نقاط تقاطع y = x² − 4 مع المحور السيني (y = 0).', promptEn: 'Find where y = x² − 4 meets the x-axis (y = 0).' },
  { id: 'g-m3', family: 'system_graph', diff: 'medium', eq: 'y = x² − 1', eq2: 'y = 2x + 2', answer: '(−1, 0) و (3, 8)', wrongs: ['(1, 0)', '(0, −1)', 'لا تقاطع'], kind: 'graph', promptAr: 'حل النظام بيانياً/جبرياً:\ny = x² − 1\ny = 2x + 2', promptEn: 'Solve graphically/algebraically:\ny = x² − 1\ny = 2x + 2' },
  { id: 'g-h1', family: 'system_graph', diff: 'hard', eq: 'y = x² − 2x', eq2: 'y = x', answer: '(0, 0) و (3, 3)', wrongs: ['(1, 1)', '(2, 2)', 'لا تقاطع'], kind: 'graph', promptAr: 'أوجد حلول النظام:\ny = x² − 2x\ny = x', promptEn: 'Solve:\ny = x² − 2x\ny = x' },
  { id: 'g-h2', family: 'system_graph', diff: 'hard', eq: 'y = x² + 1', eq2: 'y = −x² + 3', answer: '(−1, 2) و (1, 2)', wrongs: ['(0, 1)', '(2, 5)', 'لا تقاطع'], kind: 'graph', promptAr: 'أوجد نقاط تقاطع المنحنيَين:\ny = x² + 1\ny = −x² + 3', promptEn: 'Find intersections of:\ny = x² + 1\ny = −x² + 3' },
  {
    id: 'g-h3', family: 'system_graph', diff: 'hard', eq: 'y = 2x + 1', eq2: 'y = x² − 3', answer: 'نقطتا تقاطع', wrongs: ['لا تقاطع', 'نقطة واحدة', 'ثلاث نقاط'], kind: 'word',
    wordAr: 'باستخدام جيوجبرا (أو بالرسم): مثّل y = 2x + 1 و y = x² − 3. كم نقطة تقاطع تظهر؟ ثم تحقق جبرياً.',
    wordEn: 'Using GeoGebra (or by hand): graph y = 2x + 1 and y = x² − 3. How many intersections? Verify algebraically.',
  },

  // ── Linear + quadratic system ──
  { id: 'lq-e1', family: 'linear_quad', diff: 'easy', eq: 'y = x', eq2: 'y = x²', answer: '(0, 0) و (1, 1)', wrongs: ['(2, 2)', 'لا حل', '(−1, −1)'], kind: 'system', promptAr: 'حل النظام:\ny = x\ny = x²', promptEn: 'Solve:\ny = x\ny = x²' },
  { id: 'lq-e2', family: 'linear_quad', diff: 'easy', eq: 'y = 2', eq2: 'y = x² − 2', answer: '(−2, 2) و (2, 2)', wrongs: ['(0, −2)', '(1, 2)', 'لا حل'], kind: 'system', promptAr: 'حل النظام:\ny = 2\ny = x² − 2', promptEn: 'Solve:\ny = 2\ny = x² − 2' },
  { id: 'lq-m1', family: 'linear_quad', diff: 'medium', eq: 'y = x + 1', eq2: 'y = x² − 3x + 4', answer: '(1, 2) و (3, 4)', wrongs: ['(0, 1)', '(2, 3)', 'لا حل'], kind: 'system', promptAr: 'حل النظام:\ny = x + 1\ny = x² − 3x + 4', promptEn: 'Solve:\ny = x + 1\ny = x² − 3x + 4' },
  { id: 'lq-m2', family: 'linear_quad', diff: 'medium', eq: 'y = −x + 4', eq2: 'y = x² − x', answer: '(−2, 6) و (2, 2)', wrongs: ['(0, 4)', '(1, 3)', 'لا حل'], kind: 'system' },
  { id: 'lq-h1', family: 'linear_quad', diff: 'hard', eq: 'y = 3x − 1', eq2: 'y = x² + x − 1', answer: '(0, −1) و (2, 5)', wrongs: ['(1, 2)', '(−1, −4)', 'لا حل'], kind: 'system' },
  { id: 'lq-h2', family: 'linear_quad', diff: 'hard', eq: 'x + y = 5', eq2: 'y = x² − 1', answer: '(2, 3) و (−3, 8)', wrongs: ['(1, 4)', '(0, 5)', 'لا حل'], kind: 'system', promptAr: 'حل النظام:\nx + y = 5\ny = x² − 1', promptEn: 'Solve:\nx + y = 5\ny = x² − 1' },
  // How many solutions, the tangent case, and the real-life model — the lesson's
  // other two objectives («تعرُّف عدد الحلول الممكنة»، «نمذجة مسألة حياتية»), which
  // the solve items above never asked (2026-10-15). Answers checked in SymPy.
  { id: 'lq-n1', family: 'linear_quad', diff: 'easy', eq: 'y = 3x − 2', eq2: 'y = x²', answer: 'حلّان', wrongs: ['حل واحد', 'لا يوجد حل', 'عدد لا نهائي من الحلول'], promptAr: 'كم حلًّا للنظام الآتي؟\ny = 3x − 2\ny = x²', promptEn: 'How many solutions does this system have?\ny = 3x − 2\ny = x²' },
  { id: 'lq-n2', family: 'linear_quad', diff: 'medium', eq: 'y = 2x − 1', eq2: 'y = x²', answer: 'حل واحد', wrongs: ['حلّان', 'لا يوجد حل', 'عدد لا نهائي من الحلول'], promptAr: 'كم حلًّا للنظام الآتي؟\ny = 2x − 1\ny = x²', promptEn: 'How many solutions does this system have?\ny = 2x − 1\ny = x²' },
  { id: 'lq-n3', family: 'linear_quad', diff: 'medium', eq: 'y = x − 3', eq2: 'y = x²', answer: 'لا يوجد حل', wrongs: ['حل واحد', 'حلّان', 'عدد لا نهائي من الحلول'], promptAr: 'كم حلًّا للنظام الآتي؟\ny = x − 3\ny = x²', promptEn: 'How many solutions does this system have?\ny = x − 3\ny = x²' },
  { id: 'lq-k1', family: 'linear_quad', diff: 'hard', eq: 'y = 2x + k', eq2: 'y = x²', answer: '−1', wrongs: ['1', '0', '−2'], promptAr: 'ما قيمة k التي تجعل المستقيم y = 2x + k يمسّ المنحنى y = x² (حل واحد فقط)؟', promptEn: 'What value of k makes the line y = 2x + k touch the curve y = x² (exactly one solution)?' },
  { id: 'lq-k2', family: 'linear_quad', diff: 'hard', eq: 'y = 6x + k', eq2: 'y = x² + 1', answer: '−8', wrongs: ['8', '−9', '10'], promptAr: 'ما قيمة k التي تجعل المستقيم y = 6x + k يمسّ المنحنى y = x² + 1 (حل واحد فقط)؟', promptEn: 'What value of k makes the line y = 6x + k touch the curve y = x² + 1 (exactly one solution)?' },
  { id: 'lq-w1', family: 'linear_quad', diff: 'medium', eq: 'x + y = 7', eq2: 'xy = 12', answer: '3 و 4', wrongs: ['2 و 5', '1 و 6', '3 و 5'], kind: 'word', wordAr: 'عددان موجبان مجموعهما 7 وحاصل ضربهما 12. ما العددان؟', wordEn: 'Two positive numbers add up to 7 and multiply to 12. What are they?' },
  { id: 'lq-w2', family: 'linear_quad', diff: 'hard', eq: '2(l + w) = 20', eq2: 'lw = 24', answer: '4 م و 6 م', wrongs: ['3 م و 8 م', '2 م و 12 م', '5 م و 5 م'], kind: 'word', story: true, wordAr: 'قطعة أرض مستطيلة الشكل محيطها 20 م ومساحتها 24 م². ما بُعداها؟', wordEn: 'A rectangular plot has perimeter 20 m and area 24 m². What are its dimensions?' },

  // ── Two quadratics ──
  { id: 'qq-e1', family: 'quad_system', diff: 'easy', eq: 'y = x²', eq2: 'y = 4', answer: '(−2, 4) و (2, 4)', wrongs: ['(4, 16)', '(0, 0)', 'لا حل'], kind: 'system' },
  { id: 'qq-m1', family: 'quad_system', diff: 'medium', eq: 'y = x² − 4', eq2: 'y = −x² + 4', answer: '(−2, 0) و (2, 0)', wrongs: ['(0, −4)', '(1, −3)', 'لا حل'], kind: 'system' },
  { id: 'qq-m2', family: 'quad_system', diff: 'medium', eq: 'y = x² + 1', eq2: 'y = 2x² − 3', answer: '(−2, 5) و (2, 5)', wrongs: ['(0, 1)', '(1, 2)', 'لا حل'], kind: 'system' },
  { id: 'qq-h1', family: 'quad_system', diff: 'hard', eq: 'y = x² − 2x', eq2: 'y = −x² + 4', answer: '(−1, 3) و (2, 0)', wrongs: ['(0, 0)', '(1, −1)', 'لا حل'], kind: 'system' },
  // More systems to solve (the family held four), how many solutions, and the
  // subtraction step the lesson teaches for equal x² coefficients. Checked in SymPy.
  { id: 'qq-m3', family: 'quad_system', diff: 'medium', eq: 'y = x² + 2x', eq2: 'y = x² − 4x + 6', answer: '(1, 3)', wrongs: ['(3, 15)', '(1, 3) و (−1, −1)', 'لا حل'], kind: 'system' },
  { id: 'qq-m4', family: 'quad_system', diff: 'medium', eq: 'y = x² − 2x + 1', eq2: 'y = −x² + 2x + 1', answer: '(0, 1) و (2, 1)', wrongs: ['(0, 1)', '(1, 0)', 'لا حل'], kind: 'system' },
  { id: 'qq-h2', family: 'quad_system', diff: 'hard', eq: 'y = x² + x', eq2: 'y = −x² + 3x + 4', answer: '(−1, 0) و (2, 6)', wrongs: ['(1, 2) و (−2, 2)', '(−1, 0)', 'لا حل'], kind: 'system' },
  { id: 'qq-h3', family: 'quad_system', diff: 'hard', eq: 'y = 2x² − x', eq2: 'y = x² + x + 3', answer: '(−1, 3) و (3, 15)', wrongs: ['(1, 1) و (3, 15)', '(−1, 3)', 'لا حل'], kind: 'system' },
  { id: 'qq-n1', family: 'quad_system', diff: 'easy', eq: 'y = x² − 1', eq2: 'y = −x² + 1', answer: 'حلّان', wrongs: ['حل واحد', 'لا يوجد حل', 'أربعة حلول'], promptAr: 'كم حلًّا للنظام الآتي؟\ny = x² − 1\ny = −x² + 1', promptEn: 'How many solutions does this system have?\ny = x² − 1\ny = −x² + 1' },
  { id: 'qq-n2', family: 'quad_system', diff: 'medium', eq: 'y = x²', eq2: 'y = −x²', answer: 'حل واحد', wrongs: ['حلّان', 'لا يوجد حل', 'أربعة حلول'], promptAr: 'كم حلًّا للنظام الآتي؟\ny = x²\ny = −x²', promptEn: 'How many solutions does this system have?\ny = x²\ny = −x²' },
  { id: 'qq-n3', family: 'quad_system', diff: 'medium', eq: 'y = x² + 1', eq2: 'y = −x² − 1', answer: 'لا يوجد حل', wrongs: ['حل واحد', 'حلّان', 'أربعة حلول'], promptAr: 'كم حلًّا للنظام الآتي؟\ny = x² + 1\ny = −x² − 1', promptEn: 'How many solutions does this system have?\ny = x² + 1\ny = −x² − 1' },
  // Checking a point by substitution — 8 of this family's 12 items asked
  // «أوجد حل النظام» (measured 2026-10-17).
  { id: 'qq-v1', family: 'quad_system', diff: 'easy', eq: 'y = x²', eq2: 'y = x + 2', answer: 'نعم، لأنها تحقق المعادلتين', wrongs: ['لا، لأنها لا تحقق المعادلة الأولى', 'لا، لأنها لا تحقق المعادلة الثانية', 'لا، لأن للنظام حلًّا واحدًا فقط'], promptAr: 'هل النقطة (2, 4) حل للنظام الآتي؟ علّل.\ny = x²\ny = x + 2', promptEn: 'Is the point (2, 4) a solution of this system? Explain.\ny = x²\ny = x + 2' },
  { id: 'qq-v2', family: 'quad_system', diff: 'medium', eq: 'y = x² − 1', eq2: 'y = −x² + 7', answer: 'لا، لأنها لا تحقق المعادلة الثانية', wrongs: ['نعم، لأنها تحقق المعادلتين', 'لا، لأنها لا تحقق المعادلة الأولى', 'لا، لأنها لا تحقق أيًّا من المعادلتين'], promptAr: 'هل النقطة (1, 0) حل للنظام الآتي؟ علّل.\ny = x² − 1\ny = −x² + 7', promptEn: 'Is the point (1, 0) a solution of this system? Explain.\ny = x² − 1\ny = −x² + 7' },
  { id: 'qq-n4', family: 'quad_system', diff: 'hard', eq: 'y = x² + 2x + 3', eq2: 'y = −x² − 2x + 1', answer: 'حل واحد', wrongs: ['حلّان', 'لا يوجد حل', 'أربعة حلول'], promptAr: 'كم حلًّا للنظام الآتي؟\ny = x² + 2x + 3\ny = −x² − 2x + 1', promptEn: 'How many solutions does this system have?\ny = x² + 2x + 3\ny = −x² − 2x + 1' },
  { id: 'qq-v3', family: 'quad_system', diff: 'hard', eq: 'y = x² − x', eq2: 'y = 2x² − 4x', answer: 'نعم، لأنها تحقق المعادلتين', wrongs: ['لا، لأنها لا تحقق المعادلة الأولى', 'لا، لأنها لا تحقق المعادلة الثانية', 'لا، لأن للنظام حلًّا واحدًا فقط'], promptAr: 'هل النقطة (3, 6) حل للنظام الآتي؟ علّل.\ny = x² − x\ny = 2x² − 4x', promptEn: 'Is the point (3, 6) a solution of this system? Explain.\ny = x² − x\ny = 2x² − 4x' },
  { id: 'qq-s2', family: 'quad_system', diff: 'medium', eq: 'y = x² + 3x', eq2: 'y = x² − x + 8', answer: '2', wrongs: ['−2', '8', '4'], promptAr: 'في النظام الآتي اطرح المعادلتين للتخلص من x². ما قيمة x الناتجة؟\ny = x² + 3x\ny = x² − x + 8', promptEn: 'Subtract the two equations to eliminate x². What value of x do you get?\ny = x² + 3x\ny = x² − x + 8' },
  { id: 'qq-s1', family: 'quad_system', diff: 'easy', eq: 'y = x² + 4x', eq2: 'y = x² − 2x + 12', answer: '2', wrongs: ['−2', '12', '6'], promptAr: 'في النظام الآتي اطرح المعادلتين للتخلص من x². ما قيمة x الناتجة؟\ny = x² + 4x\ny = x² − 2x + 12', promptEn: 'Subtract the two equations to eliminate x². What value of x do you get?\ny = x² + 4x\ny = x² − 2x + 12' },

  // ── Simplify exponents ──
  { id: 'se-e1', family: 'simplify_exp', diff: 'easy', eq: '2^3 · 2^4', answer: '2^7', wrongs: ['2^{12}', '4^7', '2^1'], kind: 'simplify', promptAr: 'بسّط: 2³ · 2⁴', promptEn: 'Simplify: 2³ · 2⁴' },
  { id: 'se-e2', family: 'simplify_exp', diff: 'easy', eq: '5^7 / 5^3', answer: '5^4', wrongs: ['5^{10}', '5^2', '1'], kind: 'simplify', promptAr: 'بسّط: 5⁷ ÷ 5³', promptEn: 'Simplify: 5⁷ ÷ 5³' },
  { id: 'se-e3', family: 'simplify_exp', diff: 'easy', eq: '(3^2)^3', answer: '3^6', wrongs: ['3^5', '6^3', '3^9'], kind: 'simplify', promptAr: 'بسّط: (3²)³', promptEn: 'Simplify: (3²)³' },
  { id: 'se-m1', family: 'simplify_exp', diff: 'medium', eq: '8^{2/3}', answer: '4', wrongs: ['2', '16', '8'], kind: 'simplify', promptAr: 'بسّط: 8^(2/3)', promptEn: 'Simplify: 8^(2/3)' },
  { id: 'se-m2', family: 'simplify_exp', diff: 'medium', eq: '27^{2/3}', answer: '9', wrongs: ['3', '18', '81'], kind: 'simplify', promptAr: 'بسّط: 27^(2/3)', promptEn: 'Simplify: 27^(2/3)' },
  { id: 'se-m3', family: 'simplify_exp', diff: 'medium', eq: '(2^3 · 2^{-1}) / 2', answer: '2', wrongs: ['4', '1', '8'], kind: 'simplify', promptAr: 'بسّط: (2³ · 2⁻¹) ÷ 2', promptEn: 'Simplify: (2³ · 2⁻¹) ÷ 2' },
  { id: 'se-h1', family: 'simplify_exp', diff: 'hard', eq: '(16^{3/4}) / (8^{1/3})', answer: '4', wrongs: ['2', '8', '1'], kind: 'simplify', promptAr: 'بسّط: 16^(3/4) ÷ 8^(1/3)', promptEn: 'Simplify: 16^(3/4) ÷ 8^(1/3)' },
  { id: 'se-h2', family: 'simplify_exp', diff: 'hard', eq: 'a^5 · a^{-2} / a', answer: 'a^2', wrongs: ['a^3', 'a^4', 'a'], kind: 'simplify', promptAr: 'بسّط: a⁵ · a⁻² ÷ a', promptEn: 'Simplify: a⁵ · a⁻² ÷ a' },
  // Rational exponents as the lesson defines them — radical ↔ exponent form and
  // evaluation — and an exponent found from the laws; the family only simplified
  // (2026-10-15). Checked in SymPy.
  { id: 'se-r1', family: 'simplify_exp', diff: 'easy', eq: '7^{2/3}', answer: '∛(7²)', wrongs: ['√(7³)', '∛(7³)', '2∛7'], promptAr: 'اكتب 7^(2/3) بالصورة الجذرية.', promptEn: 'Write 7^(2/3) in radical form.' },
  { id: 'se-r2', family: 'simplify_exp', diff: 'medium', eq: '\\sqrt[5]{x^3}', answer: 'x^(3/5)', wrongs: ['x^(5/3)', 'x^(1/15)', 'x^15'], promptAr: 'اكتب ⁵√(x³) بالصورة الأسية.', promptEn: 'Write ⁵√(x³) in exponent form.' },
  { id: 'se-v1', family: 'simplify_exp', diff: 'easy', eq: '81^{3/4}', answer: '27', wrongs: ['9', '60.75', '243'], promptAr: 'احسب قيمة 81^(3/4).', promptEn: 'Evaluate 81^(3/4).' },
  { id: 'se-v2', family: 'simplify_exp', diff: 'medium', eq: '16^{-1/2}', answer: '1/4', wrongs: ['−4', '4', '−1/4'], promptAr: 'احسب قيمة 16^(−1/2).', promptEn: 'Evaluate 16^(−1/2).' },
  { id: 'se-v3', family: 'simplify_exp', diff: 'hard', eq: '125^{-2/3}', answer: '1/25', wrongs: ['25', '−1/25', '1/5'], promptAr: 'احسب قيمة 125^(−2/3).', promptEn: 'Evaluate 125^(−2/3).' },
  { id: 'se-a1', family: 'simplify_exp', diff: 'medium', eq: '2^a · 2^3 = 2^{10}', answer: '7', wrongs: ['13', '30', '10/3'], promptAr: 'إذا كان 2^a × 2³ = 2¹⁰، فما قيمة a؟', promptEn: 'If 2^a × 2³ = 2¹⁰, what is a?' },
  { id: 'se-a2', family: 'simplify_exp', diff: 'hard', eq: '(3^a)^2 = 3^8', answer: '4', wrongs: ['6', '16', '10'], promptAr: 'إذا كان (3^a)² = 3⁸، فما قيمة a؟', promptEn: 'If (3^a)² = 3⁸, what is a?' },

  // ── Circle ──
  { id: 'c-e1', family: 'circle', diff: 'easy', eq: 'r = 5', answer: 'محيط = 10π', wrongs: ['5π', '25π', '20π'], promptAr: 'دائرة نصف قطرها 5. أوجد محيطها بدلالة π.', promptEn: 'A circle has radius 5. Find its circumference in terms of π.' },
  { id: 'c-e2', family: 'circle', diff: 'easy', eq: 'r = 4', answer: 'مساحة = 16π', wrongs: ['8π', '4π', '32π'], promptAr: 'دائرة نصف قطرها 4. أوجد مساحتها بدلالة π.', promptEn: 'A circle has radius 4. Find its area in terms of π.' },
  { id: 'c-m1', family: 'circle', diff: 'medium', eq: '(x−2)² + (y+1)² = 9', answer: 'المركز (2, −1) ، r = 3', wrongs: ['المركز (−2, 1) ، r = 9', 'المركز (2, 1) ، r = 3', 'المركز (0, 0) ، r = 3'], promptAr: 'من معادلة الدائرة (x−2)² + (y+1)² = 9 أوجد المركز ونصف القطر.', promptEn: 'From (x−2)² + (y+1)² = 9 find centre and radius.' },
  { id: 'c-m2', family: 'circle', diff: 'medium', eq: 'r = 6, θ = 60°', answer: '2π', wrongs: ['π', '6π', '3π'], promptAr: 'دائرة r = 6 وقطاع زاويته المركزية 60°. أوجد طول القوس بدلالة π.', promptEn: 'Circle r = 6, central angle 60°. Find arc length in terms of π.' },
  { id: 'c-h1', family: 'circle', diff: 'hard', eq: 'x² + y² − 6x + 4y − 3 = 0', answer: 'المركز (3, −2) ، r = 4', wrongs: ['المركز (−3, 2) ، r = 4', 'المركز (3, 2) ، r = √3', 'المركز (6, −4) ، r = 3'], promptAr: 'حوّل x² + y² − 6x + 4y − 3 = 0 إلى الصورة القياسية ثم أوجد المركز و r.', promptEn: 'Rewrite x² + y² − 6x + 4y − 3 = 0 in standard form; find centre and r.' },

  // ── Trig ──
  { id: 't-e1', family: 'trig', diff: 'easy', eq: 'sin 30°', answer: '1/2', wrongs: ['√3/2', '√2/2', '0'], promptAr: 'أوجد قيمة sin 30°.', promptEn: 'Find sin 30°.' },
  { id: 't-e2', family: 'trig', diff: 'easy', eq: 'cos 60°', answer: '1/2', wrongs: ['√3/2', '0', '1'], promptAr: 'أوجد قيمة cos 60°.', promptEn: 'Find cos 60°.' },
  { id: 't-e3', family: 'trig', diff: 'easy', eq: 'tan 45°', answer: '1', wrongs: ['0', '√3', 'غير معرّف'], promptAr: 'أوجد قيمة tan 45°.', promptEn: 'Find tan 45°.' },
  { id: 't-m1', family: 'trig', diff: 'medium', eq: 'sin θ = 1/2', answer: 'θ = 30° أو 150°', wrongs: ['θ = 60° فقط', 'θ = 90°', 'θ = 0°'], promptAr: 'حل: sin θ = 1/2 حيث 0° ≤ θ < 360°.', promptEn: 'Solve sin θ = 1/2 for 0° ≤ θ < 360°.' },
  { id: 't-m2', family: 'trig', diff: 'medium', eq: 'cos²θ + sin²θ', answer: '1', wrongs: ['0', '2', 'cos 2θ'], promptAr: 'بسّط: cos²θ + sin²θ', promptEn: 'Simplify: cos²θ + sin²θ' },
  // «حل المعادلات المثلثية» on its own: cos θ = 0 (the axes), tan θ = 1, a
  // linear sin equation with √3, tan negative, sin negative, a quadratic in
  // cos that factors, sin² θ = 1/4 (four solutions), and a Ferris wheel. Every
  // stem names 0° ≤ θ < 360°; `lessonFocus.test.ts` solves each equation again
  // over every whole degree, so a key with a missing or an extra solution fails.
  { id: 'te-e1', family: 'trig', diff: 'easy', eq: 'cos θ = 0', answer: 'θ = 90° أو 270°', wrongs: ['θ = 0° أو 180°', 'θ = 90° فقط', 'θ = 180°'], promptAr: 'حل: cos θ = 0 حيث 0° ≤ θ < 360°.', promptEn: 'Solve cos θ = 0 for 0° ≤ θ < 360°.' },
  { id: 'te-e2', family: 'trig', diff: 'easy', eq: 'tan θ = 1', answer: 'θ = 45° أو 225°', wrongs: ['θ = 45° أو 135°', 'θ = 45° فقط', 'θ = 45° أو 315°'], promptAr: 'حل: tan θ = 1 حيث 0° ≤ θ < 360°.', promptEn: 'Solve tan θ = 1 for 0° ≤ θ < 360°.' },
  { id: 'te-m1', family: 'trig', diff: 'medium', eq: '2 sin θ − √3 = 0', answer: 'θ = 60° أو 120°', wrongs: ['θ = 30° أو 150°', 'θ = 60° أو 300°', 'θ = 60° فقط'], promptAr: 'حل: 2 sin θ − √3 = 0 حيث 0° ≤ θ < 360°.', promptEn: 'Solve 2 sin θ − √3 = 0 for 0° ≤ θ < 360°.' },
  { id: 'te-m2', family: 'trig', diff: 'medium', eq: 'tan θ = −1', answer: 'θ = 135° أو 315°', wrongs: ['θ = 45° أو 225°', 'θ = −45°', 'θ = 135° أو 225°'], promptAr: 'حل: tan θ = −1 حيث 0° ≤ θ < 360°.', promptEn: 'Solve tan θ = −1 for 0° ≤ θ < 360°.' },
  { id: 'te-m3', family: 'trig', diff: 'medium', eq: 'sin θ = −1/2', answer: 'θ = 210° أو 330°', wrongs: ['θ = 30° أو 150°', 'θ = −30°', 'θ = 150° أو 210°'], promptAr: 'حل: sin θ = −1/2 حيث 0° ≤ θ < 360°.', promptEn: 'Solve sin θ = −1/2 for 0° ≤ θ < 360°.' },
  { id: 'te-h1', family: 'trig', diff: 'hard', eq: '2cos²θ − cos θ − 1 = 0', answer: 'θ = 0° أو 120° أو 240°', wrongs: ['θ = 120° أو 240°', 'θ = 0° أو 60° أو 300°', 'θ = 0°'], promptAr: 'حل: 2cos² θ − cos θ − 1 = 0 حيث 0° ≤ θ < 360°.', promptEn: 'Solve 2cos² θ − cos θ − 1 = 0 for 0° ≤ θ < 360°.' },
  { id: 'te-h2', family: 'trig', diff: 'hard', eq: 'sin²θ = 1/4', answer: 'θ = 30° أو 150° أو 210° أو 330°', wrongs: ['θ = 30° أو 150°', 'θ = 30° أو 330°', 'θ = 15° أو 165°'], promptAr: 'حل: sin² θ = 1/4 حيث 0° ≤ θ < 360°.', promptEn: 'Solve sin² θ = 1/4 for 0° ≤ θ < 360°.' },
  {
    id: 'te-w1', family: 'trig', diff: 'hard', eq: 'wheel h = 10 − 8 cos θ, h = 14', answer: 'θ = 120° أو 240°', wrongs: ['θ = 60° أو 300°', 'θ = 120° فقط', 'θ = 30° أو 150°'], kind: 'word', story: true,
    wordAr: 'ارتفاع مقعد في دولاب هواء عن الأرض بالأمتار h = 10 − 8 cos θ، حيث θ الزاوية التي دارها الدولاب. خلال الدورة الأولى (0° ≤ θ < 360°)، عند أيّ زاوية يكون ارتفاع المقعد 14 مترًا؟',
    wordEn: 'A Ferris wheel seat is h = 10 − 8 cos θ metres above the ground, where θ is the angle the wheel has turned. During the first turn (0° ≤ θ < 360°), at which angles is the seat 14 m high?',
  },
  { id: 't-h1', family: 'trig', diff: 'medium', eq: '2 cos θ = 1', answer: 'θ = 60° أو 300°', wrongs: ['θ = 30° فقط', 'θ = 90°', 'θ = 45°'], promptAr: 'حل: 2 cos θ = 1 حيث 0° ≤ θ < 360°.', promptEn: 'Solve 2 cos θ = 1 for 0° ≤ θ < 360°.' },

  // ── Trig applications ──
  { id: 'ta-e1', family: 'trig_apps', diff: 'easy', eq: 'a=5, b=5, included=60°', answer: 'مساحة = (25√3)/4', wrongs: ['25', '12.5', '5√3'], promptAr: 'مثلث فيه ضلعان 5 و 5 والزاوية المحصورة 60°. أوجد المساحة باستخدام (1/2)ab sin C.', promptEn: 'Triangle sides 5, 5 with included angle 60°. Find area using (1/2)ab sin C.' },
  { id: 'ta-m1', family: 'trig_apps', diff: 'medium', eq: 'a=7, b=7, C=60°', answer: 'c = 7', wrongs: ['c = 14', 'c = 7√3', 'c = 3.5'], promptAr: 'في مثلث: a = 7، b = 7، C = 60°. أوجد c بقانون جيب التمام.', promptEn: 'In a triangle a = 7, b = 7, C = 60°. Find c using the cosine rule.' },
  { id: 'ta-h1', family: 'trig_apps', diff: 'hard', eq: 'a=8, A=30°, B=45°', answer: 'b = 8√2', wrongs: ['b = 8', 'b = 4', 'b = 8√3'], promptAr: 'مثلث: a = 8، A = 30°، B = 45°. أوجد b بقانون الجيوب.', promptEn: 'Triangle: a = 8, A = 30°, B = 45°. Find b using the sine rule.' },
  // «قانون الجيوب» on its own: a side from two angles, an angle from two sides
  // (never the two-triangle case: each has one answer, and its working says
  // why), and a surveyor's river crossing. Special angles only, so the key is exact.
  { id: 'ls-e1', family: 'trig_apps', diff: 'easy', eq: 'a=10, A=30°, B=90°', answer: 'b = 20', wrongs: ['b = 5', 'b = 10', 'b = 10√3'], promptAr: 'في المثلث ABC: a = 10، A = 30°، B = 90°. أوجد b بقانون الجيوب.', promptEn: 'In triangle ABC, a = 10, A = 30°, B = 90°. Find b using the sine rule.' },
  { id: 'ls-e2', family: 'trig_apps', diff: 'easy', eq: 'a=6, b=12, B=90°', answer: 'A = 30°', wrongs: ['A = 60°', 'A = 45°', 'A = 150°'], promptAr: 'في المثلث ABC: a = 6، b = 12، B = 90°. أوجد قياس الزاوية A بقانون الجيوب.', promptEn: 'In triangle ABC, a = 6, b = 12, B = 90°. Find angle A using the sine rule.' },
  { id: 'ls-m1', family: 'trig_apps', diff: 'medium', eq: 'a=12, A=45°, B=30°', answer: 'b = 6√2', wrongs: ['b = 12√2', 'b = 6', 'b = 6√3'], promptAr: 'في المثلث ABC: a = 12، A = 45°، B = 30°. أوجد b بقانون الجيوب.', promptEn: 'In triangle ABC, a = 12, A = 45°, B = 30°. Find b using the sine rule.' },
  { id: 'ls-m2', family: 'trig_apps', diff: 'medium', eq: 'a=5, A=30°, B=30°', answer: 'c = 5√3', wrongs: ['c = 5', 'c = 10', 'c = 5√2'], promptAr: 'في المثلث ABC: a = 5، A = 30°، B = 30°. أوجد c.', promptEn: 'In triangle ABC, a = 5, A = 30°, B = 30°. Find c.' },
  { id: 'ls-m3', family: 'trig_apps', diff: 'medium', eq: 'a=3√2, A=60°, b=2√3', answer: 'B = 45°', wrongs: ['B = 30°', 'B = 60°', 'B = 135°'], promptAr: 'في المثلث ABC: a = 3√2، A = 60°، b = 2√3. أوجد قياس الزاوية B بقانون الجيوب.', promptEn: 'In triangle ABC, a = 3√2, A = 60°, b = 2√3. Find angle B using the sine rule.' },
  { id: 'ls-h1', family: 'trig_apps', diff: 'hard', eq: 'a=6, A=120°, b=2√3', answer: 'B = 30°', wrongs: ['B = 150°', 'B = 60°', 'B = 45°'], promptAr: 'في المثلث ABC: a = 6، A = 120°، b = 2√3. أوجد قياس الزاوية B، وبيّن لماذا لها قيمة واحدة فقط.', promptEn: 'In triangle ABC, a = 6, A = 120°, b = 2√3. Find angle B, and show why it has only one value.' },
  {
    id: 'ls-w1', family: 'trig_apps', diff: 'hard', eq: 'AB=100, A=30°, B=120°', answer: 'AC = 100√3 م', wrongs: ['AC = 100 م', 'AC = 50√3 م', 'AC = 200 م'], kind: 'word', story: true,
    wordAr: 'يقف مسّاح عند النقطتين A و B على ضفة نهر، والمسافة بينهما 100 م، ويرصد شجرة C على الضفة الأخرى. قاس الزاويتين فكانت ∠CAB = 30° و ∠ABC = 120°. أوجد المسافة AC بين النقطة A والشجرة.',
    wordEn: 'A surveyor stands at points A and B on a riverbank, 100 m apart, and sights a tree C on the far bank. The angles are ∠CAB = 30° and ∠ABC = 120°. Find the distance AC from A to the tree.',
  },
  // «قانون جيب التمام» on its own: a side from two sides and the angle between
  // them (60°, 90° — where it is Pythagoras — and 120°, whose negative cosine
  // adds), an angle from three sides, the largest angle, and two ships.
  // Special angles only, so the key is exact; no triangle repeats another's.
  { id: 'lc-e1', family: 'trig_apps', diff: 'easy', eq: 'a=3, b=5, C=60°', answer: 'c = √19', wrongs: ['c = 7', 'c = √34', 'c = 19'], promptAr: 'في المثلث ABC: a = 3، b = 5، C = 60°. أوجد c بقانون جيب التمام.', promptEn: 'In triangle ABC, a = 3, b = 5, C = 60°. Find c using the cosine rule.' },
  { id: 'lc-e2', family: 'trig_apps', diff: 'easy', eq: 'a=6, b=8, C=90°', answer: 'c = 10', wrongs: ['c = 14', 'c = 2', 'c = 100'], promptAr: 'في المثلث ABC: a = 6، b = 8، C = 90°. أوجد c بقانون جيب التمام.', promptEn: 'In triangle ABC, a = 6, b = 8, C = 90°. Find c using the cosine rule.' },
  { id: 'lc-m1', family: 'trig_apps', diff: 'medium', eq: 'a=3, b=5, C=120°', answer: 'c = 7', wrongs: ['c = √19', 'c = 8', 'c = √34'], promptAr: 'في المثلث ABC: a = 3، b = 5، C = 120°. أوجد c بقانون جيب التمام.', promptEn: 'In triangle ABC, a = 3, b = 5, C = 120°. Find c using the cosine rule.' },
  { id: 'lc-m2', family: 'trig_apps', diff: 'medium', eq: 'a=3, b=8, c=7', answer: 'C = 60°', wrongs: ['C = 30°', 'C = 120°', 'C = 45°'], promptAr: 'في المثلث ABC: a = 3، b = 8، c = 7. أوجد قياس الزاوية C بقانون جيب التمام.', promptEn: 'In triangle ABC, a = 3, b = 8, c = 7. Find angle C using the cosine rule.' },
  { id: 'lc-m3', family: 'trig_apps', diff: 'medium', eq: 'a=5, b=12, c=13', answer: 'C = 90°', wrongs: ['C = 60°', 'C = 120°', 'C = 45°'], promptAr: 'في المثلث ABC: a = 5، b = 12، c = 13. أوجد قياس الزاوية C بقانون جيب التمام. ماذا تستنتج عن المثلث؟', promptEn: 'In triangle ABC, a = 5, b = 12, c = 13. Find angle C using the cosine rule. What do you conclude about the triangle?' },
  { id: 'lc-h1', family: 'trig_apps', diff: 'hard', eq: 'sides 7, 8, 13', answer: 'الزاوية الكبرى = 120°', wrongs: ['الزاوية الكبرى = 60°', 'الزاوية الكبرى = 90°', 'الزاوية الكبرى = 150°'], promptAr: 'مثلث أطوال أضلاعه 7 و 8 و 13. أوجد قياس أكبر زواياه.', promptEn: 'A triangle has sides 7, 8 and 13. Find its largest angle.' },
  {
    id: 'lc-w1', family: 'trig_apps', diff: 'hard', eq: 'ships 5, 8, 60°', answer: 'المسافة = 7 كم', wrongs: ['المسافة = 13 كم', 'المسافة = √89 كم', 'المسافة = 3 كم'], kind: 'word', story: true,
    wordAr: 'تنطلق سفينتان من الميناء في الوقت نفسه بمسارين مستقيمين بينهما زاوية 60°. بعد ساعة قطعت الأولى 5 كم والثانية 8 كم. كم تبعد السفينتان إحداهما عن الأخرى عندئذ؟',
    wordEn: 'Two ships leave port at the same time on straight courses 60° apart. After an hour the first has sailed 5 km and the second 8 km. How far apart are the ships then?',
  },
  // More of «قانون جيب التمام»: an equilateral triangle found by the rule, a
  // second right angle, a larger 120° triangle, a second 60° angle from three
  // sides, a 120° angle from an isosceles triangle, a parallelogram's long
  // diagonal, and measuring across a lake. No triangle is another item's
  // (`lessonFocus.test.ts` recomputes every key and checks the triangles).
  { id: 'lc-e3', family: 'trig_apps', diff: 'easy', eq: 'a=4, b=4, C=60°', answer: 'c = 4', wrongs: ['c = 8', 'c = 4√3', 'c = 16'], promptAr: 'في المثلث ABC: a = 4، b = 4، C = 60°. أوجد c بقانون جيب التمام. ما نوع المثلث؟', promptEn: 'In triangle ABC, a = 4, b = 4, C = 60°. Find c using the cosine rule. What kind of triangle is it?' },
  { id: 'lc-e4', family: 'trig_apps', diff: 'easy', eq: 'a=9, b=12, C=90°', answer: 'c = 15', wrongs: ['c = 21', 'c = 3', 'c = 225'], promptAr: 'في المثلث ABC: a = 9، b = 12، C = 90°. أوجد c بقانون جيب التمام.', promptEn: 'In triangle ABC, a = 9, b = 12, C = 90°. Find c using the cosine rule.' },
  { id: 'lc-m4', family: 'trig_apps', diff: 'medium', eq: 'a=5, b=16, C=120°', answer: 'c = 19', wrongs: ['c = 21', 'c = √201', 'c = √281'], promptAr: 'في المثلث ABC: a = 5، b = 16، C = 120°. أوجد c بقانون جيب التمام.', promptEn: 'In triangle ABC, a = 5, b = 16, C = 120°. Find c using the cosine rule.' },
  { id: 'lc-m5', family: 'trig_apps', diff: 'medium', eq: 'a=8, b=15, c=13', answer: 'C = 60°', wrongs: ['C = 30°', 'C = 90°', 'C = 120°'], promptAr: 'في المثلث ABC: a = 8، b = 15، c = 13. أوجد قياس الزاوية C بقانون جيب التمام.', promptEn: 'In triangle ABC, a = 8, b = 15, c = 13. Find angle C using the cosine rule.' },
  { id: 'lc-m6', family: 'trig_apps', diff: 'medium', eq: 'a=5, b=5, c=5√3', answer: 'C = 120°', wrongs: ['C = 60°', 'C = 150°', 'C = 30°'], promptAr: 'مثلث متطابق الضلعين ABC فيه a = b = 5 و c = 5√3. أوجد قياس الزاوية C بقانون جيب التمام.', promptEn: 'Isosceles triangle ABC has a = b = 5 and c = 5√3. Find angle C using the cosine rule.' },
  { id: 'lc-h2', family: 'trig_apps', diff: 'hard', eq: 'parallelogram 6, 10, 60°', answer: 'القطر الأطول = 14 سم', wrongs: ['القطر الأطول = 2√19 سم', 'القطر الأطول = 16 سم', 'القطر الأطول = √136 سم'], promptAr: 'متوازي أضلاع طولا ضلعين متجاورين فيه 6 سم و 10 سم، وقياس الزاوية بينهما 60°. أوجد طول قطره الأطول.', promptEn: 'A parallelogram has adjacent sides 6 cm and 10 cm with a 60° angle between them. Find its longer diagonal.' },
  {
    id: 'lc-w2', family: 'trig_apps', diff: 'hard', eq: 'lake 80, 150, 60°', answer: 'AB = 130 م', wrongs: ['AB = 230 م', 'AB = 70 م', 'AB = 170 م'], kind: 'word', story: true,
    wordAr: 'أراد مسّاح أن يقيس المسافة AB بين نقطتين على طرفي بحيرة. وقف عند نقطة C على اليابسة، فوجد أن CA = 80 م و CB = 150 م، وأن قياس الزاوية ACB يساوي 60°. أوجد المسافة AB عبر البحيرة.',
    wordEn: 'A surveyor wants the distance AB between two points on opposite shores of a lake. Standing at a point C on land, they find CA = 80 m, CB = 150 m and angle ACB = 60°. Find the distance AB across the lake.',
  },

  // ── Functions ──
  { id: 'f-e1', family: 'functions', diff: 'easy', eq: 'f(x)=2x+3, f(4)', answer: '11', wrongs: ['8', '14', '5'], promptAr: 'إذا كان f(x) = 2x + 3، أوجد f(4).', promptEn: 'If f(x) = 2x + 3, find f(4).' },
  { id: 'f-e2', family: 'functions', diff: 'easy', eq: 'f(x)=x²−1, f(3)', answer: '8', wrongs: ['9', '2', '−1'], promptAr: 'إذا كان f(x) = x² − 1، أوجد f(3).', promptEn: 'If f(x) = x² − 1, find f(3).' },
  { id: 'f-m1', family: 'functions', diff: 'medium', eq: 'f(x)=x², g(x)=x+1, (f∘g)(2)', answer: '9', wrongs: ['5', '4', '3'], promptAr: 'f(x)=x² و g(x)=x+1. أوجد (f∘g)(2).', promptEn: 'f(x)=x², g(x)=x+1. Find (f∘g)(2).' },
  { id: 'f-m2', family: 'functions', diff: 'medium', eq: 'f(x)=2x−6, f⁻¹', answer: 'f⁻¹(x) = (x+6)/2', wrongs: ['2x+6', 'x/2 − 6', '6 − 2x'], promptAr: 'أوجد الاقتران العكسي لـ f(x) = 2x − 6.', promptEn: 'Find the inverse of f(x) = 2x − 6.' },
  { id: 'f-h1', family: 'functions', diff: 'easy', eq: 'a_n = 3n − 1', answer: 'a_5 = 14', wrongs: ['15', '12', '8'], promptAr: 'متتالية حسابية a_n = 3n − 1. أوجد a_5.', promptEn: 'Arithmetic sequence a_n = 3n − 1. Find a_5.' },
  // «الاقتران العكسي» on its own: undoing an addition and a multiplication, then
  // two-step linear functions (one with a negative slope), a value of f⁻¹ read
  // without finding it first, a cube, a square with its domain restricted, and
  // a taxi fare turned round. Every key is checked by undoing f with it
  // (`lessonFocus.test.ts`).
  { id: 'if-e1', family: 'functions', diff: 'easy', eq: 'f(x)=x+5, f⁻¹', answer: 'f⁻¹(x) = x − 5', wrongs: ['f⁻¹(x) = x + 5', 'f⁻¹(x) = 5 − x', 'f⁻¹(x) = 1/(x + 5)'], promptAr: 'أوجد الاقتران العكسي للاقتران f(x) = x + 5.', promptEn: 'Find the inverse of f(x) = x + 5.' },
  { id: 'if-e2', family: 'functions', diff: 'easy', eq: 'f(x)=3x, f⁻¹', answer: 'f⁻¹(x) = x/3', wrongs: ['f⁻¹(x) = 3x', 'f⁻¹(x) = 1/(3x)', 'f⁻¹(x) = x − 3'], promptAr: 'أوجد الاقتران العكسي للاقتران f(x) = 3x.', promptEn: 'Find the inverse of f(x) = 3x.' },
  { id: 'if-m1', family: 'functions', diff: 'medium', eq: 'f(x)=(x−1)/4, f⁻¹', answer: 'f⁻¹(x) = 4x + 1', wrongs: ['f⁻¹(x) = 4x − 1', 'f⁻¹(x) = (x + 1)/4', 'f⁻¹(x) = 4/(x − 1)'], promptAr: 'أوجد الاقتران العكسي للاقتران f(x) = (x − 1)/4.', promptEn: 'Find the inverse of f(x) = (x − 1)/4.' },
  { id: 'if-m2', family: 'functions', diff: 'medium', eq: 'f(x)=5−2x, f⁻¹', answer: 'f⁻¹(x) = (5 − x)/2', wrongs: ['f⁻¹(x) = (x − 5)/2', 'f⁻¹(x) = 5 + 2x', 'f⁻¹(x) = (x + 5)/2'], promptAr: 'أوجد الاقتران العكسي للاقتران f(x) = 5 − 2x.', promptEn: 'Find the inverse of f(x) = 5 − 2x.' },
  { id: 'if-m3', family: 'functions', diff: 'medium', eq: 'f(x)=2x+1, f⁻¹(7)', answer: 'f⁻¹(7) = 3', wrongs: ['f⁻¹(7) = 15', 'f⁻¹(7) = 4', 'f⁻¹(7) = 1/15'], promptAr: 'إذا كان f(x) = 2x + 1، فأوجد f⁻¹(7).', promptEn: 'If f(x) = 2x + 1, find f⁻¹(7).' },
  { id: 'if-h1', family: 'functions', diff: 'hard', eq: 'f(x)=x³+2, f⁻¹', answer: 'f⁻¹(x) = ∛(x − 2)', wrongs: ['f⁻¹(x) = ∛x − 2', 'f⁻¹(x) = (x − 2)³', 'f⁻¹(x) = 1/(x³ + 2)'], promptAr: 'أوجد الاقتران العكسي للاقتران f(x) = x³ + 2.', promptEn: 'Find the inverse of f(x) = x³ + 2.' },
  { id: 'if-h2', family: 'functions', diff: 'hard', eq: 'f(x)=x²+1, x≥0, f⁻¹', answer: 'f⁻¹(x) = √(x − 1)، x ≥ 1', wrongs: ['f⁻¹(x) = √x − 1، x ≥ 0', 'f⁻¹(x) = √(x + 1)، x ≥ −1', 'f⁻¹(x) = (x − 1)²، x ≥ 1'], promptAr: 'أوجد الاقتران العكسي للاقتران f(x) = x² + 1 حيث x ≥ 0، واذكر مجاله.', promptEn: 'Find the inverse of f(x) = x² + 1 for x ≥ 0, and state its domain.' },
  {
    id: 'if-w1', family: 'functions', diff: 'hard', eq: 'taxi f(d)=0.5d+2, f⁻¹(7)', answer: 'المسافة = 10 كم', wrongs: ['المسافة = 5.5 كم', 'المسافة = 18 كم', 'المسافة = 14 كم'], kind: 'word', story: true,
    wordAr: 'أجرة سيارة بالدينار f(d) = 0.5d + 2، حيث d المسافة بالكيلومترات. أوجد الاقتران العكسي f⁻¹ وبيّن ماذا يعني، ثم استعمله لإيجاد المسافة التي أجرتها 7 دنانير.',
    wordEn: 'A taxi fare in dinars is f(d) = 0.5d + 2, where d is the distance in km. Find the inverse f⁻¹ and say what it means, then use it to find the distance whose fare is 7 dinars.',
  },
  // ── Sequences ──
  { id: 'q-e1', family: 'sequences', diff: 'easy', eq: 'a_n = 2n + 1, a_4', answer: 'a_4 = 9', wrongs: ['7', '8', '10'], promptAr: 'متتالية حدّها العام a_n = 2n + 1. أوجد a_4.', promptEn: 'A sequence has general term a_n = 2n + 1. Find a_4.' },
  { id: 'q-e2', family: 'sequences', diff: 'easy', eq: '5, 9, 13, ...', answer: 'd = 4', wrongs: ['3', '5', '9'], promptAr: 'متتالية حسابية: 5 ، 9 ، 13 ، … ما أساسها (الفرق المشترك)؟', promptEn: 'Arithmetic sequence: 5, 9, 13, … What is the common difference?' },
  { id: 'q-m1', family: 'sequences', diff: 'medium', eq: '3, 7, 11, ...  a_10', answer: 'a_10 = 39', wrongs: ['43', '40', '36'], promptAr: 'متتالية حسابية: 3 ، 7 ، 11 ، … أوجد الحد العاشر a_10.', promptEn: 'Arithmetic sequence: 3, 7, 11, … Find the 10th term a_10.' },
  { id: 'q-m2', family: 'sequences', diff: 'medium', eq: '2, 6, 18, ...', answer: 'r = 3 ، الحد التالي 54', wrongs: ['r = 3 ، الحد التالي 24', 'r = 4 ، الحد التالي 72', 'r = 6 ، الحد التالي 108'], promptAr: 'متتالية هندسية: 2 ، 6 ، 18 ، … أوجد الأساس r والحد التالي.', promptEn: 'Geometric sequence: 2, 6, 18, … Find the common ratio r and the next term.' },
  { id: 'q-m3', family: 'sequences', diff: 'medium', eq: '2, 5, 8, ...  S_5', answer: 'S_5 = 40', wrongs: ['35', '45', '38'], promptAr: 'متتالية حسابية: 2 ، 5 ، 8 ، … أوجد مجموع أول خمسة حدود S_5.', promptEn: 'Arithmetic sequence: 2, 5, 8, … Find the sum of the first five terms S_5.' },
  { id: 'q-h1', family: 'sequences', diff: 'hard', eq: 'a_1 = 4, d = 3, a_n = 31', answer: 'n = 10', wrongs: ['9', '11', '8'], promptAr: 'متتالية حسابية فيها a_1 = 4 وأساسها d = 3. أي حدٍّ قيمته 31؟ أوجد n.', promptEn: 'Arithmetic sequence with a_1 = 4 and d = 3. Which term equals 31? Find n.' },
  { id: 'q-h2', family: 'sequences', diff: 'hard', eq: 'a_1 = 3, r = 2, a_6', answer: 'a_6 = 96', wrongs: ['192', '48', '18'], promptAr: 'متتالية هندسية فيها a_1 = 3 وأساسها r = 2. أوجد a_6.', promptEn: 'Geometric sequence with a_1 = 3 and r = 2. Find a_6.' },

  // ── Derivatives ──
  { id: 'd-e1', family: 'derivative', diff: 'easy', eq: 'f(x)=x²', answer: "f'(x) = 2x", wrongs: ['x', '2', 'x²'], promptAr: 'أوجد مشتقة f(x) = x².', promptEn: "Find the derivative of f(x) = x²." },
  { id: 'd-e2', family: 'derivative', diff: 'easy', eq: 'f(x)=5x', answer: "f'(x) = 5", wrongs: ['5x', '0', 'x'], promptAr: 'أوجد مشتقة f(x) = 5x.', promptEn: 'Find the derivative of f(x) = 5x.' },
  { id: 'd-m1', family: 'derivative', diff: 'medium', eq: 'f(x)=x³ − 4x', answer: "f'(x) = 3x² − 4", wrongs: ['3x²', 'x² − 4', '3x − 4'], promptAr: 'أوجد f′(x) إذا كان f(x) = x³ − 4x.', promptEn: 'Find f′(x) for f(x) = x³ − 4x.' },
  { id: 'd-m2', family: 'derivative', diff: 'medium', eq: 'f(x)=x², slope at x=3', answer: 'الميل = 6', wrongs: ['3', '9', '2'], promptAr: 'ما ميل مماس منحنى y = x² عند x = 3؟', promptEn: 'What is the slope of the tangent to y = x² at x = 3?' },
  { id: 'd-h1', family: 'derivative', diff: 'hard', eq: 'f(x)=x³ − 3x', answer: 'x = ±1', wrongs: ['x = 0 فقط', 'x = 3', 'لا قيم حرجة'], promptAr: 'أوجد القيم الحرجة لـ f(x) = x³ − 3x.', promptEn: 'Find the critical points of f(x) = x³ − 3x.' },
  { id: 'd-e3', family: 'derivative', diff: 'easy', eq: 'f(x)=x³', answer: "f'(x) = 3x²", wrongs: ['3x', 'x²', '3x³'], promptAr: 'أوجد مشتقة f(x) = x³.', promptEn: 'Find the derivative of f(x) = x³.' },
  { id: 'd-e4', family: 'derivative', diff: 'easy', eq: 'f(x)=x + 7', answer: "f'(x) = 1", wrongs: ['7', 'x', '0'], promptAr: 'أوجد مشتقة f(x) = x + 7.', promptEn: 'Find the derivative of f(x) = x + 7.' },
  { id: 'd-e5', family: 'derivative', diff: 'easy', eq: 'f(x)=4x²', answer: "f'(x) = 8x", wrongs: ['4x', '8', '2x'], promptAr: 'أوجد مشتقة f(x) = 4x².', promptEn: 'Find the derivative of f(x) = 4x².' },
  { id: 'd-e6', family: 'derivative', diff: 'easy', eq: 'f(x)=x⁵', answer: "f'(x) = 5x⁴", wrongs: ['5x', 'x⁴', '5x⁵'], promptAr: 'أوجد مشتقة f(x) = x⁵.', promptEn: 'Find the derivative of f(x) = x⁵.' },
  { id: 'd-m3', family: 'derivative', diff: 'medium', eq: 'f(x)=x⁴ − 2x²', answer: "f'(x) = 4x³ − 4x", wrongs: ['4x³ − 2x', 'x³ − 4x', '4x³ − 2x²'], promptAr: 'أوجد f′(x) إذا كان f(x) = x⁴ − 2x².', promptEn: 'Find f′(x) for f(x) = x⁴ − 2x².' },
  { id: 'd-m4', family: 'derivative', diff: 'medium', eq: 'f(x)=3x² + 2x − 5', answer: "f'(x) = 6x + 2", wrongs: ['6x', '3x + 2', '6x − 5'], promptAr: 'أوجد f′(x) إذا كان f(x) = 3x² + 2x − 5.', promptEn: 'Find f′(x) for f(x) = 3x² + 2x − 5.' },
  { id: 'd-m5', family: 'derivative', diff: 'medium', eq: 'f(x)=x³, slope at x=2', answer: 'الميل = 12', wrongs: ['8', '6', '4'], promptAr: 'ما ميل مماس منحنى y = x³ عند x = 2؟', promptEn: 'What is the slope of the tangent to y = x³ at x = 2?' },
  { id: 'd-m6', family: 'derivative', diff: 'medium', eq: 'f(x)=x² − 4x, slope at x=5', answer: 'الميل = 6', wrongs: ['5', '10', '1'], promptAr: 'ما ميل مماس منحنى y = x² − 4x عند x = 5؟', promptEn: 'What is the slope of the tangent to y = x² − 4x at x = 5?' },
  { id: 'd-m7', family: 'derivative', diff: 'medium', eq: 'f(x)=x² − 6x, horizontal tangent', answer: 'x = 3', wrongs: ['x = 6', 'x = −3', 'x = 0'], promptAr: 'عند أي قيمة لـ x يكون مماس منحنى f(x) = x² − 6x أفقيًا؟', promptEn: 'At which value of x is the tangent to f(x) = x² − 6x horizontal?' },
  { id: 'd-m8', family: 'derivative', diff: 'medium', eq: 'f(x)=x² − 4x + 3, critical point', answer: 'x = 2', wrongs: ['x = −2', 'x = 4', 'x = 3'], promptAr: 'أوجد القيمة الحرجة لـ f(x) = x² − 4x + 3.', promptEn: 'Find the critical point of f(x) = x² − 4x + 3.' },
  { id: 'd-m9', family: 'derivative', diff: 'medium', eq: 'f(x)=x², secant x=1 to x=3', answer: 'الميل = 4', wrongs: ['8', '2', '6'], promptAr: 'ما ميل القاطع المار بالنقطتين على منحنى f(x) = x² عند x = 1 وx = 3؟', promptEn: 'What is the slope of the secant line through the points on the curve f(x) = x² at x = 1 and x = 3?' },
  { id: 'd-h2', family: 'derivative', diff: 'hard', eq: 'f(x)=x² − 4x + 3, minimum value', answer: '−1', wrongs: ['2', '3', '−4'], promptAr: 'ما القيمة الصغرى للاقتران f(x) = x² − 4x + 3؟', promptEn: 'What is the minimum value of f(x) = x² − 4x + 3?' },
  { id: 'd-h3', family: 'derivative', diff: 'hard', eq: 'f(x)=x³ − 12x', answer: 'x = ±2', wrongs: ['x = 0 فقط', 'x = ±4', 'لا قيم حرجة'], promptAr: 'أوجد القيم الحرجة لـ f(x) = x³ − 12x.', promptEn: 'Find the critical points of f(x) = x³ − 12x.' },
  { id: 'd-h4', family: 'derivative', diff: 'hard', eq: 'f(x)=−x² + 6x, maximum value', answer: '9', wrongs: ['3', '6', '18'], promptAr: 'ما القيمة العظمى للاقتران f(x) = −x² + 6x؟', promptEn: 'What is the maximum value of f(x) = −x² + 6x?' },
  { id: 'd-h5', family: 'derivative', diff: 'hard', eq: 'f(x)=x³ − 3x²', answer: 'x = 0 و x = 2', wrongs: ['x = 0 فقط', 'x = 2 فقط', 'x = 3'], promptAr: 'أوجد القيم الحرجة لـ f(x) = x³ − 3x².', promptEn: 'Find the critical points of f(x) = x³ − 3x².' },
  { id: 'd-h6', family: 'derivative', diff: 'hard', eq: 'f(x)=x³ − 3x on [0,2], absolute maximum', answer: '2', wrongs: ['0', '−2', '8'], promptAr: 'أوجد القيمة العظمى المطلقة للاقتران f(x) = x³ − 3x على الفترة [0, 2].', promptEn: 'Find the absolute maximum of f(x) = x³ − 3x on the interval [0, 2].' },
  { id: 'd-h7', family: 'derivative', diff: 'hard', eq: 'f(x)=x² − 4x, decreasing', answer: 'متناقص عندما x < 2', wrongs: ['متناقص عندما x > 2', 'متزايد عندما x < 2', 'متناقص عندما x < 4'], promptAr: 'متى يكون الاقتران f(x) = x² − 4x متناقصًا؟', promptEn: 'When is f(x) = x² − 4x decreasing?' },

  // ── Vectors ──
  { id: 'v-e1', family: 'vectors', diff: 'easy', eq: 'A(1,2), B(4,6)', answer: 'AB⃗ = ⟨3, 4⟩', wrongs: ['⟨5, 8⟩', '⟨−3, −4⟩', '⟨4, 3⟩'], promptAr: 'أوجد المتجه AB⃗ من A(1,2) إلى B(4,6).', promptEn: 'Find vector AB from A(1,2) to B(4,6).' },
  { id: 'v-e2', family: 'vectors', diff: 'easy', eq: '⟨3,4⟩', answer: '|v| = 5', wrongs: ['7', '12', '1'], promptAr: 'أوجد مقدار المتجه ⟨3, 4⟩.', promptEn: 'Find the magnitude of ⟨3, 4⟩.' },
  // «المتجهات في المستوى» on its own: a vector from two points, a magnitude, the
  // length of a vector between points, a unit vector, direction angles (60° and
  // 135°), the end of an equal vector, a missing component from a magnitude,
  // and a drone's flight. `lessonFocus.test.ts` recomputes every key.
  { id: 'vp-e1', family: 'vectors', diff: 'easy', eq: 'P(−2,3), Q(4,1), PQ', answer: 'PQ⃗ = ⟨6, −2⟩', wrongs: ['⟨−6, 2⟩', '⟨2, 4⟩', '⟨6, 2⟩'], promptAr: 'أوجد المتجه PQ⃗ من P(−2, 3) إلى Q(4, 1) بالصورة الإحداثية.', promptEn: 'Find the vector PQ from P(−2, 3) to Q(4, 1) in component form.' },
  { id: 'vp-e2', family: 'vectors', diff: 'easy', eq: '⟨−5,12⟩, magnitude', answer: '|v| = 13', wrongs: ['7', '17', '169'], promptAr: 'أوجد مقدار المتجه v = ⟨−5, 12⟩.', promptEn: 'Find the magnitude of v = ⟨−5, 12⟩.' },
  { id: 'vp-m1', family: 'vectors', diff: 'medium', eq: 'A(1,−1), B(7,7), |AB|', answer: '|AB⃗| = 10', wrongs: ['14', '100', '8'], promptAr: 'أوجد مقدار المتجه AB⃗ حيث A(1, −1) و B(7, 7).', promptEn: 'Find the magnitude of AB where A(1, −1) and B(7, 7).' },
  { id: 'vp-m2', family: 'vectors', diff: 'medium', eq: '⟨3,−4⟩, unit vector', answer: 'u = ⟨3/5, −4/5⟩', wrongs: ['⟨3, −4⟩', '⟨1/3, −1/4⟩', '⟨3/7, −4/7⟩'], promptAr: 'أوجد متجه الوحدة في اتجاه المتجه v = ⟨3, −4⟩.', promptEn: 'Find the unit vector in the direction of v = ⟨3, −4⟩.' },
  { id: 'vp-m3', family: 'vectors', diff: 'medium', eq: '⟨1,√3⟩, direction angle', answer: 'θ = 60°', wrongs: ['θ = 30°', 'θ = 45°', 'θ = 120°'], promptAr: 'أوجد قياس الزاوية التي يصنعها المتجه v = ⟨1, √3⟩ مع الاتجاه الموجب لمحور x.', promptEn: 'Find the angle v = ⟨1, √3⟩ makes with the positive x-axis.' },
  { id: 'vp-m4', family: 'vectors', diff: 'medium', eq: 'A(1,2), B(4,7), C(0,−1), AB=CD, D', answer: 'D(3, 4)', wrongs: ['D(−3, −6)', 'D(4, 6)', 'D(3, 6)'], promptAr: 'إذا كان AB⃗ = CD⃗ حيث A(1, 2) و B(4, 7) و C(0, −1)، فأوجد إحداثيي النقطة D.', promptEn: 'If AB = CD where A(1, 2), B(4, 7) and C(0, −1), find the point D.' },
  { id: 'vp-h1', family: 'vectors', diff: 'hard', eq: '⟨−2,2⟩, direction angle', answer: 'θ = 135°', wrongs: ['θ = 45°', 'θ = −45°', 'θ = 225°'], promptAr: 'أوجد قياس الزاوية التي يصنعها المتجه v = ⟨−2, 2⟩ مع الاتجاه الموجب لمحور x.', promptEn: 'Find the angle v = ⟨−2, 2⟩ makes with the positive x-axis.' },
  { id: 'vp-h2', family: 'vectors', diff: 'hard', eq: '|⟨a,6⟩|=10, a>0', answer: 'a = 8', wrongs: ['a = 4', 'a = 16', 'a = 64'], promptAr: 'إذا كان مقدار المتجه v = ⟨a, 6⟩ يساوي 10 حيث a > 0، فأوجد قيمة a.', promptEn: 'If the magnitude of v = ⟨a, 6⟩ is 10 with a > 0, find a.' },
  {
    id: 'vp-w1', family: 'vectors', diff: 'hard', eq: 'drone (2,1) to (8,9)', answer: 'المسافة = 10 كم', wrongs: ['المسافة = 14 كم', 'المسافة = 100 كم', 'المسافة = 2 كم'], kind: 'word', story: true,
    wordAr: 'على خريطة وحدتها الكيلومتر، طارت طائرة مسيّرة في خط مستقيم من النقطة (2, 1) إلى النقطة (8, 9). اكتب متجه إزاحتها بالصورة الإحداثية، ثم أوجد المسافة التي قطعتها.',
    wordEn: 'On a map measured in kilometres, a drone flies in a straight line from (2, 1) to (8, 9). Write its displacement vector in component form, then find the distance it flew.',
  },
  { id: 'v-m1', family: 'vectors', diff: 'medium', eq: 'u=⟨1,2⟩, v=⟨3,−1⟩', answer: 'u+v = ⟨4, 1⟩', wrongs: ['⟨2, 1⟩', '⟨4, 3⟩', '⟨3, 2⟩'], promptAr: 'إذا كان u = ⟨1, 2⟩ و v = ⟨3, −1⟩، أوجد u + v.', promptEn: 'If u = ⟨1, 2⟩ and v = ⟨3, −1⟩, find u + v.' },
  { id: 'v-m2', family: 'vectors', diff: 'medium', eq: 'u=⟨2,3⟩, v=⟨4,−1⟩', answer: 'u·v = 5', wrongs: ['8', '−3', '7'], promptAr: 'أوجد الضرب القياسي ⟨2, 3⟩ · ⟨4, −1⟩.', promptEn: 'Find the dot product ⟨2, 3⟩ · ⟨4, −1⟩.' },
  // «الضرب القياسي» on its own: a dot product, one with a negative term, a
  // vector with itself (|u|²), k for perpendicular vectors, the angle between
  // two vectors (45° and an obtuse 120°), a right angle in a triangle shown by
  // vectors, and the work a force does. Special angles only, so the key is
  // exact; `lessonFocus.test.ts` recomputes every key from the vectors.
  { id: 'dp-e1', family: 'vectors', diff: 'easy', eq: 'u=⟨3,1⟩, v=⟨2,5⟩, u·v', answer: 'u·v = 11', wrongs: ['⟨6, 5⟩', '17', '28'], promptAr: 'إذا كان u = ⟨3, 1⟩ و v = ⟨2, 5⟩، فأوجد الضرب القياسي u · v.', promptEn: 'If u = ⟨3, 1⟩ and v = ⟨2, 5⟩, find the dot product u · v.' },
  { id: 'dp-e2', family: 'vectors', diff: 'easy', eq: 'u=⟨4,−2⟩, v=⟨1,3⟩, u·v', answer: 'u·v = −2', wrongs: ['10', '−10', '2'], promptAr: 'إذا كان u = ⟨4, −2⟩ و v = ⟨1, 3⟩، فأوجد الضرب القياسي u · v.', promptEn: 'If u = ⟨4, −2⟩ and v = ⟨1, 3⟩, find the dot product u · v.' },
  { id: 'dp-m1', family: 'vectors', diff: 'medium', eq: 'u=⟨3,4⟩, u·u', answer: 'u·u = 25', wrongs: ['5', '7', '12'], promptAr: 'إذا كان u = ⟨3, 4⟩، فأوجد u · u، وقارنه بمربع مقدار u.', promptEn: 'If u = ⟨3, 4⟩, find u · u and compare it with the square of |u|.' },
  { id: 'dp-m2', family: 'vectors', diff: 'medium', eq: 'u=⟨k,2⟩, v=⟨3,−6⟩, u⊥v', answer: 'k = 4', wrongs: ['k = −4', 'k = 1', 'k = 12'], promptAr: 'أوجد قيمة k التي تجعل المتجهين u = ⟨k, 2⟩ و v = ⟨3, −6⟩ متعامدين.', promptEn: 'Find the value of k that makes u = ⟨k, 2⟩ and v = ⟨3, −6⟩ perpendicular.' },
  { id: 'dp-m3', family: 'vectors', diff: 'medium', eq: 'u=⟨1,1⟩, v=⟨2,0⟩, angle', answer: 'θ = 45°', wrongs: ['θ = 30°', 'θ = 60°', 'θ = 90°'], promptAr: 'أوجد قياس الزاوية θ بين المتجهين u = ⟨1, 1⟩ و v = ⟨2, 0⟩.', promptEn: 'Find the angle θ between u = ⟨1, 1⟩ and v = ⟨2, 0⟩.' },
  { id: 'dp-h1', family: 'vectors', diff: 'hard', eq: 'u=⟨2,0⟩, v=⟨−1,√3⟩, angle', answer: 'θ = 120°', wrongs: ['θ = 60°', 'θ = 150°', 'θ = 30°'], promptAr: 'أوجد قياس الزاوية θ بين المتجهين u = ⟨2, 0⟩ و v = ⟨−1, √3⟩.', promptEn: 'Find the angle θ between u = ⟨2, 0⟩ and v = ⟨−1, √3⟩.' },
  { id: 'dp-h2', family: 'vectors', diff: 'hard', eq: 'A(1,1), B(4,2), C(0,4), angle A', answer: 'نعم، AB⃗ · AC⃗ = 0', wrongs: ['لا، AB⃗ · AC⃗ = 6', 'لا، AB⃗ · AC⃗ = −6', 'نعم، AB⃗ · AC⃗ = 10'], promptAr: 'النقاط A(1, 1) و B(4, 2) و C(0, 4). هل الزاوية A في المثلث ABC قائمة؟ برّر باستعمال الضرب القياسي.', promptEn: 'Points A(1, 1), B(4, 2), C(0, 4). Is the angle at A in triangle ABC a right angle? Justify with the dot product.' },
  {
    id: 'dp-w1', family: 'vectors', diff: 'hard', eq: 'work F=⟨10,5⟩, d=⟨6,0⟩', answer: 'الشغل = 60 جول', wrongs: ['الشغل = 90 جول', 'الشغل = 30 جول', 'الشغل = 6√125 جول'], kind: 'word', story: true,
    wordAr: 'يُسحب صندوق على أرض مستوية بقوة F = ⟨10, 5⟩ نيوتن، فيتحرك إزاحة d = ⟨6, 0⟩ م. إذا علمت أن الشغل المبذول W = F · d، فأوجد الشغل بالجول.',
    wordEn: 'A box is pulled along level ground by a force F = ⟨10, 5⟩ N and moves through a displacement d = ⟨6, 0⟩ m. Given that the work done is W = F · d, find the work in joules.',
  },
  // «جمع المتجهات وطرحها» on its own: a sum and a difference, combinations with
  // a scalar, the length of a sum (not the sum of the lengths), an unknown
  // vector, the triangle rule from three points, and a boat crossing a river.
  // `lessonFocus.test.ts` recomputes every key from the stem's numbers.
  { id: 'va-e1', family: 'vectors', diff: 'easy', eq: 'u=⟨2,5⟩, v=⟨4,1⟩, u+v', answer: 'u+v = ⟨6, 6⟩', wrongs: ['⟨−2, 4⟩', '⟨8, 5⟩', '⟨6, 5⟩'], promptAr: 'إذا كان u = ⟨2, 5⟩ و v = ⟨4, 1⟩، فأوجد u + v.', promptEn: 'If u = ⟨2, 5⟩ and v = ⟨4, 1⟩, find u + v.' },
  { id: 'va-e2', family: 'vectors', diff: 'easy', eq: 'u=⟨7,3⟩, v=⟨2,5⟩, u−v', answer: 'u−v = ⟨5, −2⟩', wrongs: ['⟨9, 8⟩', '⟨−5, 2⟩', '⟨5, 2⟩'], promptAr: 'إذا كان u = ⟨7, 3⟩ و v = ⟨2, 5⟩، فأوجد u − v.', promptEn: 'If u = ⟨7, 3⟩ and v = ⟨2, 5⟩, find u − v.' },
  { id: 'va-m1', family: 'vectors', diff: 'medium', eq: 'u=⟨1,−2⟩, v=⟨3,4⟩, 2u+v', answer: '2u+v = ⟨5, 0⟩', wrongs: ['⟨4, 2⟩', '⟨7, 6⟩', '⟨8, 4⟩'], promptAr: 'إذا كان u = ⟨1, −2⟩ و v = ⟨3, 4⟩، فأوجد 2u + v.', promptEn: 'If u = ⟨1, −2⟩ and v = ⟨3, 4⟩, find 2u + v.' },
  { id: 'va-m2', family: 'vectors', diff: 'medium', eq: 'u=⟨2,1⟩, v=⟨1,−3⟩, 3u−2v', answer: '3u−2v = ⟨4, 9⟩', wrongs: ['⟨4, −3⟩', '⟨8, −3⟩', '⟨1, 4⟩'], promptAr: 'إذا كان u = ⟨2, 1⟩ و v = ⟨1, −3⟩، فأوجد 3u − 2v.', promptEn: 'If u = ⟨2, 1⟩ and v = ⟨1, −3⟩, find 3u − 2v.' },
  { id: 'va-m3', family: 'vectors', diff: 'medium', eq: 'u=⟨1,2⟩, v=⟨2,2⟩, |u+v|', answer: '|u+v| = 5', wrongs: ['7', '25', '√5 + 2√2'], promptAr: 'إذا كان u = ⟨1, 2⟩ و v = ⟨2, 2⟩، فأوجد مقدار المتجه u + v.', promptEn: 'If u = ⟨1, 2⟩ and v = ⟨2, 2⟩, find the magnitude of u + v.' },
  { id: 'va-h1', family: 'vectors', diff: 'hard', eq: 'u=⟨3,−1⟩, v=⟨−2,4⟩, u+w=v', answer: 'w = ⟨−5, 5⟩', wrongs: ['⟨1, 3⟩', '⟨5, −5⟩', '⟨−5, 3⟩'], promptAr: 'إذا كان u = ⟨3, −1⟩ و v = ⟨−2, 4⟩، فأوجد المتجه w الذي يحقق u + w = v.', promptEn: 'If u = ⟨3, −1⟩ and v = ⟨−2, 4⟩, find the vector w with u + w = v.' },
  { id: 'va-h2', family: 'vectors', diff: 'hard', eq: 'A(0,1), B(2,5), C(6,4), AB+BC', answer: 'AB⃗ + BC⃗ = ⟨6, 3⟩', wrongs: ['⟨−2, 5⟩', '⟨2, 4⟩', '⟨8, 9⟩'], promptAr: 'النقاط A(0,1) و B(2,5) و C(6,4). أوجد AB⃗ + BC⃗، ثم قارنه بالمتجه AC⃗.', promptEn: 'Points A(0,1), B(2,5), C(6,4). Find AB + BC, then compare it with AC.' },
  {
    id: 'va-w1', family: 'vectors', diff: 'hard', eq: 'boat ⟨0,4⟩, current ⟨3,0⟩', answer: 'السرعة المحصلة = 5 كم/ساعة', wrongs: ['السرعة المحصلة = 7 كم/ساعة', 'السرعة المحصلة = 1 كم/ساعة', 'السرعة المحصلة = 25 كم/ساعة'], kind: 'word', story: true,
    wordAr: 'يعبر قارب نهرًا، وسرعته بالنسبة إلى الماء ⟨0, 4⟩ كم/ساعة عموديًا على الضفة، ويجري التيار بسرعة ⟨3, 0⟩ كم/ساعة. أوجد متجه السرعة المحصلة للقارب، ثم أوجد مقدارها.',
    wordEn: 'A boat crosses a river at ⟨0, 4⟩ km/h relative to the water, straight across, while the current flows at ⟨3, 0⟩ km/h. Find the boat\'s resultant velocity vector, then its speed.',
  },
  // More of «جمع المتجهات وطرحها»: negative components, the opposite vector,
  // u − 3v, a scalar k found from a target vector, the length of a difference,
  // a parallelogram's fourth vertex, and two forces on one object.
  { id: 'va-e3', family: 'vectors', diff: 'easy', eq: 'u=⟨−3,2⟩, v=⟨5,−6⟩, u+v', answer: 'u+v = ⟨2, −4⟩', wrongs: ['⟨−8, 8⟩', '⟨8, −8⟩', '⟨2, 4⟩'], promptAr: 'إذا كان u = ⟨−3, 2⟩ و v = ⟨5, −6⟩، فأوجد u + v.', promptEn: 'If u = ⟨−3, 2⟩ and v = ⟨5, −6⟩, find u + v.' },
  { id: 'va-e4', family: 'vectors', diff: 'easy', eq: 'u=⟨4,−1⟩, −u', answer: '−u = ⟨−4, 1⟩', wrongs: ['⟨−4, −1⟩', '⟨4, 1⟩', '⟨1, −4⟩'], promptAr: 'إذا كان u = ⟨4, −1⟩، فأوجد المتجه المعاكس −u.', promptEn: 'If u = ⟨4, −1⟩, find the opposite vector −u.' },
  { id: 'va-m4', family: 'vectors', diff: 'medium', eq: 'u=⟨5,2⟩, v=⟨1,−1⟩, u−3v', answer: 'u−3v = ⟨2, 5⟩', wrongs: ['⟨8, −1⟩', '⟨12, 9⟩', '⟨2, −1⟩'], promptAr: 'إذا كان u = ⟨5, 2⟩ و v = ⟨1, −1⟩، فأوجد u − 3v.', promptEn: 'If u = ⟨5, 2⟩ and v = ⟨1, −1⟩, find u − 3v.' },
  { id: 'va-m5', family: 'vectors', diff: 'medium', eq: 'u=⟨1,4⟩, v=⟨3,−2⟩, u+kv=⟨7,0⟩', answer: 'k = 2', wrongs: ['k = 3', 'k = −2', 'k = 6'], promptAr: 'إذا كان u = ⟨1, 4⟩ و v = ⟨3, −2⟩، فأوجد العدد k الذي يجعل u + kv = ⟨7, 0⟩.', promptEn: 'If u = ⟨1, 4⟩ and v = ⟨3, −2⟩, find the number k that makes u + kv = ⟨7, 0⟩.' },
  { id: 'va-m6', family: 'vectors', diff: 'medium', eq: 'u=⟨7,2⟩, v=⟨2,−10⟩, |u−v|', answer: '|u−v| = 13', wrongs: ['17', '169', '7'], promptAr: 'إذا كان u = ⟨7, 2⟩ و v = ⟨2, −10⟩، فأوجد مقدار المتجه u − v.', promptEn: 'If u = ⟨7, 2⟩ and v = ⟨2, −10⟩, find the magnitude of u − v.' },
  { id: 'va-h3', family: 'vectors', diff: 'hard', eq: 'parallelogram A(1,1), B(5,2), D(2,4), C', answer: 'C(6, 5)', wrongs: ['C(7, 6)', 'C(5, 4)', 'C(4, −1)'], promptAr: 'ABCD متوازي أضلاع فيه A(1, 1) و B(5, 2) و D(2, 4). استعمل المتجهات لإيجاد إحداثيي الرأس C.', promptEn: 'ABCD is a parallelogram with A(1, 1), B(5, 2) and D(2, 4). Use vectors to find the vertex C.' },
  {
    id: 'va-w2', family: 'vectors', diff: 'hard', eq: 'forces ⟨9,4⟩, ⟨−3,4⟩', answer: 'مقدار المحصلة = 10 نيوتن', wrongs: ['مقدار المحصلة = 14 نيوتن', 'مقدار المحصلة = 100 نيوتن', 'مقدار المحصلة = √97 + 5 نيوتن'], kind: 'word', story: true,
    wordAr: 'يشدّ طفلان صندوقًا بحبلين في الوقت نفسه: الأول بقوة F₁ = ⟨9, 4⟩ نيوتن، والثاني بقوة F₂ = ⟨−3, 4⟩ نيوتن. أوجد متجه القوة المحصلة على الصندوق، ثم أوجد مقدارها.',
    wordEn: 'Two children pull a box with ropes at the same time: one with force F₁ = ⟨9, 4⟩ N, the other with F₂ = ⟨−3, 4⟩ N. Find the resultant force vector on the box, then its magnitude.',
  },
  { id: 'v-h1', family: 'vectors', diff: 'easy', eq: 'u=⟨1,0⟩, v=⟨0,1⟩', answer: 'متعامدان', wrongs: ['متوازيان', 'نفس الاتجاه', 'غير معرّف'], promptAr: 'هل ⟨1, 0⟩ و ⟨0, 1⟩ متعامدان؟ برّر بالضرب القياسي.', promptEn: 'Are ⟨1, 0⟩ and ⟨0, 1⟩ perpendicular? Justify with the dot product.' },

  // ── Stats / probability ──
  { id: 's-e1', family: 'stats', diff: 'easy', eq: '2,4,6,8', answer: 'المتوسط = 5', wrongs: ['4', '6', '8'], promptAr: 'أوجد المتوسط الحسابي للبيانات: 2، 4، 6، 8.', promptEn: 'Find the mean of 2, 4, 6, 8.' },
  { id: 's-e2', family: 'stats', diff: 'easy', eq: 'P=1/6', answer: '1/6', wrongs: ['1/2', '1', '0'], promptAr: 'عند رمي حجر نرد عادل، ما احتمال ظهور 5؟', promptEn: 'Fair die: probability of rolling a 5?' },
  { id: 's-m1', family: 'stats', diff: 'medium', eq: '1,3,3,5,8', answer: 'الوسيط = 3', wrongs: ['4', '5', '3.5'], promptAr: 'أوجد وسيط البيانات: 1، 3، 3، 5، 8.', promptEn: 'Find the median of 1, 3, 3, 5, 8.' },
  { id: 's-m2', family: 'stats', diff: 'medium', eq: 'P(A)=0.3, P(B)=0.5 independent', answer: 'P(A∩B) = 0.15', wrongs: ['0.8', '0.2', '0.15×2'], promptAr: 'A و B مستقلان، P(A)=0.3 و P(B)=0.5. أوجد P(A∩B).', promptEn: 'Independent events: P(A)=0.3, P(B)=0.5. Find P(A∩B).' },
  { id: 's-h1', family: 'stats', diff: 'hard', eq: 'P(A)=0.4, P(B)=0.5, P(A∩B)=0.1', answer: 'P(A∪B) = 0.8', wrongs: ['0.9', '0.4', '0.1'], promptAr: 'P(A)=0.4، P(B)=0.5، P(A∩B)=0.1. أوجد P(A∪B).', promptEn: 'P(A)=0.4, P(B)=0.5, P(A∩B)=0.1. Find P(A∪B).' },

  // ── Generic algebra fallback ──
  { id: 'a-e1', family: 'algebra', diff: 'easy', eq: '2x + 5 = 17', answer: 'x = 6', wrongs: ['x = 5', 'x = 11', 'x = 7'] },
  { id: 'a-e2', family: 'algebra', diff: 'easy', eq: '3x − 4 = 11', answer: 'x = 5', wrongs: ['x = 3', 'x = 7', 'x = 15'] },
  { id: 'a-e3', family: 'algebra', diff: 'easy', eq: 'x/2 = 9', answer: 'x = 18', wrongs: ['x = 4.5', 'x = 11', 'x = 9'] },
  { id: 'a-m1', family: 'algebra', diff: 'medium', eq: 'x² − 5x + 6 = 0', answer: 'x = 2 أو x = 3', wrongs: ['x = −2 أو −3', 'x = 1 أو 6', 'x = 0'] },
  { id: 'a-m2', family: 'algebra', diff: 'medium', eq: 'x² = 49', answer: 'x = ±7', wrongs: ['x = 7 فقط', 'x = 24.5', 'x = ±49'] },
  { id: 'a-m3', family: 'algebra', diff: 'medium', eq: '2x + y = 7', eq2: 'y = 3', answer: 'x = 2 ، y = 3', wrongs: ['x = 3 ، y = 2', 'x = 7', 'x = 5'], kind: 'system' },
  { id: 'a-h1', family: 'algebra', diff: 'hard', eq: 'x² − 4x + 1 = 0', answer: 'x = 2 ± √3', wrongs: ['x = ±2', 'x = 4', 'x = 1'], promptAr: 'حل بالقانون العام: x² − 4x + 1 = 0', promptEn: 'Solve with the quadratic formula: x² − 4x + 1 = 0' },
  { id: 'a-h2', family: 'algebra', diff: 'medium', eq: 'x² − 9 = 0', answer: 'x = ±3', wrongs: ['x = 9', 'x = 3 فقط', 'x = 0'] },
  {
    id: 'a-h3', family: 'algebra', diff: 'easy', eq: '2^n = 16', answer: 'n = 4', wrongs: ['n = 8', 'n = 2', 'n = 16'], kind: 'word', story: true,
    wordAr: 'عدد يتضاعف كل يوم بدءًا من 1. بعد كم يوم يصبح 16؟ اكتب معادلة أسية وحلّها.',
    wordEn: 'A quantity doubles each day from 1. After how many days is it 16? Write and solve an exponential equation.',
  },
];
const BANK = MATH_BANK;
for (const item of MATH_BANK) {
  const focus = ITEM_FOCUS[item.id];
  if (focus) item.focus = focus;
}
/** The maths items, which alone are keyed by their equation (`eqKey`). */
const MATH_ITEMS = new Set<ConcreteItem>(MATH_BANK);

reserveStems([...MATH_BANK, ...CHEM_BANK].flatMap(i => [itemStem(i, true), itemStem(i, false)]));

/**
 * The question as a teacher would write it.
 *
 * Every bank item that needs specific wording already carries a hand-written
 * `promptAr` / `promptEn` — «أوجد مشتقة f(x) = x².», «ما ميل مماس منحنى
 * y = x² عند x = 3؟». Only `short_answer` ever used them. Multiple choice,
 * true/false and fill-in-the-blank each built their own stem out of
 * `item.eq`, so the same derivative item that reads properly on a worksheet
 * was projected to the class as «ما ناتج / حل: f(x)=x³ − 4x؟» — which asks
 * neither for a result nor for a solution, and is not something a teacher
 * would write. The good Arabic existed and was being thrown away.
 *
 * One stem, every type. Items with no prompt fall back to wording chosen by
 * what the item actually is rather than one phrase covering everything.
 */
export function itemStem(item: ConcreteItem, isAr: boolean): string {
  if (item.kind === 'word' && (item.wordAr || item.wordEn)) {
    return isAr ? (item.wordAr ?? item.eq) : (item.wordEn ?? item.eq);
  }
  if (item.promptAr || item.promptEn) {
    return isAr ? (item.promptAr ?? item.eq) : (item.promptEn ?? item.eq);
  }
  if (item.kind === 'system' || item.eq2) {
    return isAr
      ? `أوجد حل النظام الآتي:\n${item.eq}\n${item.eq2}`
      : `Solve the following system:\n${item.eq}\n${item.eq2}`;
  }
  if (item.kind === 'simplify') {
    return isAr ? `بسّط المقدار: ${item.eq}` : `Simplify: ${item.eq}`;
  }
  // Everything left in the bank without a prompt is an equation to solve;
  // check rather than assume, so an expression item never gets asked for a
  // "solution" it does not have.
  return item.eq.includes('=')
    ? (isAr ? `أوجد حل المعادلة: ${item.eq}` : `Solve the equation: ${item.eq}`)
    : (isAr ? `أوجد ناتج: ${item.eq}` : `Evaluate: ${item.eq}`);
}

/**
 * A story asks the student to «اكتب المعادلة وحلّها». Put to them as a choice
 * among four answers, or as a proposed answer to judge, that instruction asks
 * for work the question then does not want — the bacteria problem printed it
 * above four options (2026-11-13). The question before it stands on its own.
 */
function withoutWriteAndSolve(stem: string): string {
  return stem
    .replace(/\s*اكتب\s+(?:ال)?معادلة(?:\s+أسية)?\s+وحلّها\.?\s*$/u, '')
    .replace(/\s*Write and solve(?: an? [a-z ]*equation)?\.?\s*$/i, '');
}

/** What a slot prints for an item. `visual` rides along so every take* path forwards the figure from this one place. */
type FormattedItem = { text: string; options?: string[]; answer: string; visual?: Figure };

function formatItem(item: ConcreteItem, lang: Lang, type: QType): FormattedItem {
  return { ...formatBody(item, lang, type), ...(item.visual ? { visual: item.visual } : {}) };
}

function formatBody(item: ConcreteItem, lang: Lang, type: QType): { text: string; options?: string[]; answer: string } {
  const isAr = lang === 'ar';
  const stem = itemStem(item, isAr);

  // A «which one» item whose choices are not in its text keeps its options in
  // every slot. Filed as short answer it printed «أيّ وحدة أنسب لقياس طول
  // الكتاب؟» keyed «مشبك الورق», with nothing to pick from and several right
  // answers (`picks.ts`; found building the ready-made sheets, 2026-11-20).
  if (type !== 'multiple_choice' && type !== 'true_false' && item.wrongs.length && isUnlistedPick(stem, item.answer)) {
    const level = levelOptionShape(item.answer, item.wrongs);
    return { text: stem, options: placeCorrect(level.correct, level.wrongs), answer: level.correct };
  }

  if (type === 'word_problem') {
    if (item.kind === 'word' && (item.wordAr || item.wordEn)) {
      return { text: isAr ? (item.wordAr as string) : (item.wordEn as string), answer: item.answer };
    }
    // No invented scenario. This used to wrap the equation in «يحتاج طالب
    // إلى حل … ضمن تمرين صفي» — a story about a student doing an exercise,
    // which is not a word problem, just the exercise with a sentence in
    // front of it. An item with no real context asks for the working
    // instead, which is what the marks are for anyway.
    return {
      text: isAr
        ? `${stem}\n\nاكتب الحل موضّحًا الخطوات.`
        : `${stem}\n\nWrite the solution, showing your steps.`,
      answer: item.answer,
    };
  }

  if (type === 'multiple_choice') {
    const level = levelOptionShape(item.answer, item.wrongs);
    return {
      text: withoutWriteAndSolve(stem),
      options: placeCorrect(level.correct, level.wrongs),
      // The key must be the option as displayed: the teacher panel shows it
      // as the expected answer and the reveal highlights it by value, so a
      // key that still carried the prefix would disagree with the slide.
      answer: level.correct,
    };
  }

  if (type === 'true_false') {
    const sayTrue = item.id.charCodeAt(item.id.length - 1) % 2 === 0;
    // Shaped as the choices are: a label only the right answer carries tells the student it is right.
    const level = levelOptionShape(item.answer, item.wrongs);
    const value = sayTrue ? level.correct : level.wrongs[0];
    // Question, then the claim, then the judgement — an error-analysis item.
    // A prompt is an imperative («أوجد مشتقة…»); there is no mechanical way
    // to turn one into a statement, and the old attempt produced «حل / ناتج
    // «f(x)=x³ − 4x» هو …» for every family alike.
    const asked = withoutWriteAndSolve(stem);
    return {
      text: isAr
        ? `${asked}\n\nالإجابة المقترحة: ${value}\n\nهل الإجابة المقترحة صحيحة؟`
        : `${asked}\n\nProposed answer: ${value}\n\nIs the proposed answer correct?`,
      options: isAr ? ['صح', 'خطأ'] : ['True', 'False'],
      answer: sayTrue ? (isAr ? 'صح' : 'True') : (isAr ? 'خطأ' : 'False'),
    };
  }

  if (type === 'fill_blank') {
    // A stem that already has its blank («8 + ___ = 10») is the fill-blank
    // itself; a second «الإجابة: ____» line under it asks for two answers.
    if (/_{3,}/.test(stem)) return { text: stem, answer: item.answer };
    return {
      text: isAr
        ? `${stem}\n\nالإجابة: __________`
        : `${stem}\n\nAnswer: __________`,
      answer: item.answer,
    };
  }

  // short_answer default
  return { text: stem, answer: item.answer };
}

/**
 * One bank item as a question of the given type, exactly as a worksheet or quiz
 * receives it. Exported for the tests that pin what a slot prints.
 */
export function formatConcreteItem(item: ConcreteItem, lang: Lang, type: QType): FormattedItem {
  return formatItem(item, lang, type);
}

/** The ask an item puts, whatever type it is formatted as — what kinds are counted on. */
function askOf(item: ConcreteItem, lang: Lang): string {
  return formatItem(item, lang, 'short_answer').text;
}

/**
 * Pick one unused item from a bank.
 *
 * This is the body `takeConcreteMath` used to hold inline, with the bank and
 * the generic-fallback family as parameters so the chemistry bank gets the
 * same dedupe, the same difficulty preference, and the same "repeat within the
 * family before leaving it" rule. Behaviour is unchanged for maths.
 */
function takeFromBank(
  bank: ConcreteItem[],
  family: Family,
  genericFamily: Family,
  type: QType,
  diff: DiffTier,
  lang: Lang,
  points: number,
  used: Set<string>,
  /**
   * Whether a used-up family may hand back an already-served item.
   *
   * True everywhere this shipped first (quizzes, decks): a repeat from the
   * *same* family beats drifting to an unrelated one. The worksheet
   * generator passes `false` instead — a worksheet reads top to bottom, so a
   * repeat here is not a fresh draw for a fresh screen, it is the same
   * question appearing twice on one printed page. `false` returns null once
   * the family (and the generic family) are spent, so the caller's own
   * topic-templated question takes the slot instead of a duplicate.
   */
  allowRepeat: boolean = true,
  /** The item lessons the lesson accepts (`lessonFocus`); its own items are taken first. */
  focus: readonly LessonFocus[] | null = null,
): PracticeWQ | null {
  const matches = (item: ConcreteItem, fam: Family) => item.family === fam && !itemSpent(item, used);
  const ownLesson = (item: ConcreteItem) => !focus || (item.focus !== undefined && focus.includes(item.focus));
  // The lesson's own story: the law-of-sines river crossing is not a real-life
  // problem for «قانون جيب التمام», which shares its family.
  const isStory = (item: ConcreteItem) => item.story === true && Boolean(item.wordAr || item.wordEn) && ownLesson(item);

  const pickFrom = (fam: Family): ConcreteItem | null => {
    let pool = bank.filter(i => matches(i, fam));
    // A word problem is a story while the lesson has one. Without one the slot
    // still gets a question, and `story` stays unset so the caller can say so.
    if (type === 'word_problem') {
      const stories = pool.filter(isStory);
      if (stories.length > 0) pool = stories;
    }
    if (pool.length === 0) return null;
    // Random within the difficulty-preferred slice, not `ranked[0]`: taking
    // the first unused item in bank order meant every fresh session served
    // the identical quiz for a topic — "regenerate" only looked alive until
    // the page reloaded. The used set still guarantees no repeats in a pass.
    const sameDiff = pool.filter(i => i.diff === diff);
    let tier = sameDiff.length > 0 ? sameDiff : pool;
    // The lesson's own items before the rest of its family, so a family that
    // holds several lessons does not hand this one the next lesson's question
    // while its own are unused: the tier asked for first, then any tier of the
    // lesson's own. A lesson with a single item of its own gets it only in its
    // tier: put first on every paper, it was the whole of the draw — «إعادة
    // التوليد» served the same homework, and a warm-up and the activity after
    // it posed the same triangle (when «قانون الجيوب» had one item). The rest
    // of the family still follows, so a thin lesson keeps its count.
    const ownInTier = tier.filter(ownLesson);
    const ownAny = pool.filter(ownLesson);
    const lessonSize = focus ? bank.filter(i => i.family === fam && ownLesson(i)).length : 0;
    if (sameDiff.length > 0 && ownInTier.length > 0) tier = ownInTier;
    else if (lessonSize > 1 && ownAny.length > 0) tier = ownAny;
    // Then away from kinds this pass has already served: each candidate's
    // chance falls with the cube of how often its kind came up (the kind
    // part of `spreadScore`). A family is often one ask with a few others
    // beside it — 14 of `exp_eq`'s 17 items were «أوجد حل المعادلة» — and a
    // uniform draw gave a quiz that ask nearly throughout. Always taking the
    // least-served kind was tried first and made papers predictable: a kind
    // with one item was drawn every time, so "regenerate" served the same
    // questions (quizRegenerateStems.test.ts). Measured on 500 ten-question
    // draws of `exp_eq`: one ask 5+ times in 86% of them uniformly, 1% cubed
    // (17% squared). The teacher's tier still comes first.
    const served = servedFrames(used);
    const weights = tier.map(i => 1 / (1 + Math.floor(spreadScore(stemFrame(askOf(i, lang)), served) / 1000)) ** 3);
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let k = 0; k < tier.length; k++) if ((roll -= weights[k]!) < 0) return tier[k]!;
    return tier[tier.length - 1] ?? null;
  };

  /**
   * A worksheet/quiz asking for more items than a lesson's family has used to
   * fall straight through to the unrelated generic family here — a teacher who
   * picked one exact lesson would get an item with no connection to it. A
   * repeat from the *same* family, reformatted under a different question
   * type, stays on-topic; only the generic family (or true exhaustion of the
   * whole bank) should ever leave the detected family.
   */
  const pickFromRepeating = (fam: Family): ConcreteItem | null => {
    const pool = bank.filter(i => i.family === fam);
    if (pool.length === 0) return null;
    const sameDiff = pool.filter(i => i.diff === diff);
    const ranked = sameDiff.length > 0 ? sameDiff : pool;
    return ranked[Math.floor(Math.random() * ranked.length)] ?? null;
  };

  // `!allowRepeat` stops at the family's own unused items — it must not
  // drift into the generic family or the whole-bank fallback either, both of
  // which trade a same-family repeat for an item with no connection to the
  // lesson. The caller (the worksheet path) has its own topic-templated
  // question for exactly this case; returning null here hands it that slot.
  let item = pickFrom(family);
  if (!item && allowRepeat) {
    item = pickFromRepeating(family) ?? pickFrom(genericFamily);
  }
  if (!item && allowRepeat) {
    // Exhausted — allow any unused item from this bank
    item = bank.find(i => !used.has(i.id)) ?? null;
  }
  if (!item) return null;

  spendItem(item, used);
  used.add(`ask:${askOf(item, lang)}`);
  const formatted = formatItem(item, lang, type);
  const working = stepsFor(item.id);
  return {
    ...formatted,
    ...(working ? { steps: [...working[lang]] } : {}),
    points,
    ...(type === 'word_problem' && isStory(item) ? { story: true } : {}),
  };
}

/**
 * Options for the take* paths that reach a lesson's own generator.
 *
 * `figures`: the caller draws `PracticeWQ.visual` next to the question, so a generator may return a
 * figure-bearing item (stem «في الشكل المجاور…», numbers in the drawing). Off unless asked: a caller that
 * rebuilds a question from `text`/`options`/`answer` would print that stem with no figure.
 */
export interface MathItemOptions { figures?: boolean }

/**
 * Take one unused concrete math item for this session.
 * Prefers matching family + difficulty; falls back within family then to algebra.
 */
export function takeConcreteMath(
  type: QType,
  topic: string,
  kb: KBLesson | null,
  diff: DiffTier,
  lang: Lang,
  points: number,
  /**
   * Which items this pass has already spent. Defaults to the module-level set,
   * which is what the app wants: one user, one generation at a time.
   *
   * The API server must pass its own. `usedIds` is module state, and on a
   * long-running Express process that means one bank shared by every teacher
   * on the box — it would drain until later requests got nothing, and two
   * concurrent generations would clear each other's set mid-paper. A set per
   * request has neither problem.
   */
  session?: Set<string>,
  /** See `takeFromBank` — false for the worksheet path, true everywhere else. */
  allowRepeat: boolean = true,
  /** See `MathItemOptions`. */
  opts: MathItemOptions = {},
): PracticeWQ | null {
  // The thin Grade 10 lessons are served by their own generator, ahead of the
  // family they share with a sibling lesson (`G10_LESSON_FIRST`). A generator
  // never runs dry, so `allowRepeat` has nothing to decide for them.
  //
  // Except for a word problem, while the lesson has a real-life story of its
  // own in the bank: a generator writes an exercise, and «مسألة حياتية» wants
  // the story (the law of sines' river crossing, `ls-w1`).
  const family = matchMathFamily(topic, kb);
  const focus = lessonFocus(topic, kb);
  const used = session ?? usedIds;
  const ownStoryLeft = type === 'word_problem' && family !== null && BANK.some(i =>
    i.family === family && i.story === true && (!focus || (i.focus !== undefined && focus.includes(i.focus))) && !itemSpent(i, used));
  if (!ownStoryLeft) {
    const own = takeG10LessonMath(type, topic, kb, diff, lang, points, session, opts);
    if (own) return own;
  }
  if (!family) return null;
  return takeFromBank(
    BANK,
    family,
    family,
    type,
    diff,
    lang,
    points,
    used,
    allowRepeat,
    focus,
  );
}

/**
 * An item from the lesson's own generator when the lesson (by title) is one of
 * the Grade 10 lessons in `G10_LESSON_FIRST`; null for every other lesson.
 * `takeConcreteMath` calls this first; the API's evaluation generator calls it
 * with the objective's lesson title, since the topic it passes the bank is the
 * objective's own wording.
 */
export function takeG10LessonMath(
  type: QType,
  topic: string,
  kb: KBLesson | null,
  diff: DiffTier,
  lang: Lang,
  points: number,
  session?: Set<string>,
  opts: MathItemOptions = {},
): PracticeWQ | null {
  const gen = g10LessonFirst(topic, kb);
  if (!gen) return null;
  return { ...formatItem(makeTopicItem(gen, 10, diff, session ?? usedIds, Math.random, opts.figures ? { figures: true } : {}), lang, type), points };
}

/**
 * A maths item for a Grade 1–6 lesson, sized to `grade`.
 *
 * The bank above is Grade 10; this is what any earlier grade gets instead of
 * falling through to its `algebra` family. Same output shape, same formatting
 * per question type, same session set for dedupe.
 */
export function takeElementaryMath(
  type: QType,
  topic: string,
  kb: KBLesson | null,
  grade: number,
  diff: DiffTier,
  lang: Lang,
  points: number,
  session?: Set<string>,
  opts: MathItemOptions = {},
): PracticeWQ | null {
  const title = lessonTitleBlob(topic, kb);
  // A lesson with a generator of its own gets it before the grade's generic
  // operation drill: «جمع العشرات» names addition, and the drill served it
  // «3 + ؟ = 4» with no ten in sight (Grade 1 sweep, 2026-11-13). Checked
  // then: the eight Grade 1 lessons in `earlyG1Ops.test.ts` are the only ones
  // in grades 1–6 that have both, so no other lesson changes.
  const gen = topicForLesson(topic, kb, grade);
  // A lesson none of the generators is about gets no items, not the grade's
  // default mix of arithmetic.
  if (!gen && grade <= 6 && elementaryOpsForTitle(title).length > 0) {
    const item = makeElementaryItem(title, grade, diff, session ?? usedIds);
    return { ...formatItem(item, lang, type), points };
  }
  if (!gen) return null;
  // A word-problem slot asks the generator for a story (`Ctx.word`); one that
  // writes them returns one, rather than a bare «60 + ___ = 80» with «اكتب الحل
  // موضّحًا الخطوات» under it. Generators without stories ignore the flag.
  const item = makeTopicItem(gen, grade, diff, session ?? usedIds, Math.random, { word: type === 'word_problem', ...(opts.figures ? { figures: true } : {}) });
  return { ...formatItem(item, lang, type), points };
}

/**
 * Take one unused concrete chemistry item for this session.
 *
 * Same contract as `takeConcreteMath`, including the session set the API
 * server must pass — see the note on that parameter.
 */
export function takeConcreteChem(
  type: QType,
  topic: string,
  kb: KBLesson | null,
  diff: DiffTier,
  lang: Lang,
  points: number,
  session?: Set<string>,
  /** See `takeFromBank` — false for the worksheet path, true everywhere else. */
  allowRepeat: boolean = true,
): PracticeWQ | null {
  return takeFromBank(
    CHEM_BANK,
    detectChemFamily(lessonTextBlob(topic, kb)),
    'general_chem',
    type,
    diff,
    lang,
    points,
    session ?? usedIds,
    allowRepeat,
  );
}

/**
 * An item with checked working, for a worksheet to study or to finish half-solved.
 *
 * Same bank, same family routing and same per-pass `session` set as the
 * practice questions, so what a paper studies is spent and cannot come back as
 * a question. Only items in `steps.ts` qualify; there is no fallback to the
 * generic family or to a repeat, because a worked example off the lesson's
 * topic is worse than none and the caller simply omits the section.
 */
export interface SolvedItem {
  id: string;
  /** The stem as the short-answer question would read. */
  problem: string;
  /** One line of working per step, in the requested language; the last states the result. */
  steps: string[];
  answer: string;
  diff: DiffTier;
}

/** The requested tier first, then the nearest — a worked example leans easier before harder. */
const TIER_ORDER: Record<DiffTier, DiffTier[]> = {
  easy: ['easy', 'medium', 'hard'],
  medium: ['medium', 'easy', 'hard'],
  hard: ['hard', 'medium', 'easy'],
};

function takeSolvedFromBank(
  bank: ConcreteItem[],
  family: Family,
  diff: DiffTier,
  lang: Lang,
  used: Set<string>,
  /**
   * The item lessons the lesson accepts (`lessonFocus`). Strict, unlike
   * practice: a worked example from the next lesson teaches a method the class
   * has not met, so a lesson without one of its own gets none.
   */
  focus: readonly LessonFocus[] | null = null,
): SolvedItem | null {
  const ownLesson = (i: ConcreteItem) => !focus || (i.focus !== undefined && focus.includes(i.focus));
  for (const tier of TIER_ORDER[diff]) {
    const pool = bank.filter(i => i.family === family && i.diff === tier && ownLesson(i) && !itemSpent(i, used) && stepsFor(i.id));
    if (pool.length === 0) continue;
    const item = pool[Math.floor(Math.random() * pool.length)]!;
    spendItem(item, used);
    return {
      id: item.id,
      problem: itemStem(item, lang === 'ar'),
      steps: [...stepsFor(item.id)![lang]],
      answer: item.answer,
      diff: item.diff,
    };
  }
  return null;
}

/** A solved Grade 10 maths item for this lesson, or null when the lesson has none left. */
export function takeSolvedMath(
  topic: string,
  kb: KBLesson | null,
  diff: DiffTier,
  lang: Lang,
  session?: Set<string>,
): SolvedItem | null {
  const family = matchMathFamily(topic, kb);
  if (!family) return null;
  return takeSolvedFromBank(MATH_BANK, family, diff, lang, session ?? usedIds, lessonFocus(topic, kb));
}

/** A solved chemistry item for this lesson, or null when the lesson has none left. */
export function takeSolvedChem(
  topic: string,
  kb: KBLesson | null,
  diff: DiffTier,
  lang: Lang,
  session?: Set<string>,
): SolvedItem | null {
  return takeSolvedFromBank(CHEM_BANK, detectChemFamily(lessonTextBlob(topic, kb)), diff, lang, session ?? usedIds);
}

/** Peek several concrete chemistry stems for activity slides (marks them used). */
export function takeConcreteChemBatch(
  count: number,
  topic: string,
  kb: KBLesson | null,
  lang: Lang,
  diff: DiffTier = 'medium',
): PracticeWQ[] {
  const out: PracticeWQ[] = [];
  for (let i = 0; i < count; i++) {
    const tier: DiffTier = i === 0 ? 'easy' : i === count - 1 ? 'hard' : diff;
    const q = takeConcreteChem('short_answer', topic, kb, tier, lang, 4);
    if (q) out.push(q);
  }
  return out;
}

/** Peek several concrete stems for activity slides (marks them used). */
export function takeConcreteMathBatch(
  count: number,
  topic: string,
  kb: KBLesson | null,
  lang: Lang,
  diff: DiffTier = 'medium',
): PracticeWQ[] {
  const out: PracticeWQ[] = [];
  for (let i = 0; i < count; i++) {
    const tier: DiffTier = i === 0 ? 'easy' : i === count - 1 ? 'hard' : diff;
    const q = takeConcreteMath('short_answer', topic, kb, tier, lang, 4);
    if (q) out.push(q);
  }
  return out;
}
