/**
 * Grades 1–4 number sense, early arithmetic, shapes, measurement and
 * patterns: the lessons the operation drills in `elementary.ts` do not reach.
 * Same contract as the other topic modules: the lesson title picks the
 * generator, every answer is computed from the numbers in the stem.
 *
 * Nothing here needs a picture. A lesson about a figure or a chart is asked
 * through its numbers or its name («كم ضلعًا للمثلث؟») — except when the caller
 * can show a drawing (`Ctx.figures`): the Grade 1–2 number-line and counting
 * lessons then sometimes ask about one (`numberLineFigure.ts`,
 * `countersFigure.ts`; each hook sits first in its template so a draw without
 * figures is untouched). Every fact a
 * question relies on that is not obvious from the grade (how many qirsh in a
 * dinar) is stated in the question.
 */
import { gcd, int, numWrongs, pick, tamyiz, wrongsFrom, type Draft, type Rng, type Topic } from './topicKit.ts';
import { fmtDec } from './elementary.ts';
import { LINE_FIGURE_P, lineFigureDraft } from './numberLineFigure.ts';
import { COUNTERS_FIGURE_P, countersFigureDraft } from './countersFigure.ts';
import { HUNDRED_FIGURE_P, hundredChartDraft } from './hundredChartFigure.ts';
import { FACT_TRIANGLE_FIGURE_P, factTriangleDraft } from './factTriangleFigure.ts';
import { CHART_FIGURE_P, chartFigureDraft } from './chartFigure.ts';

type D = 'easy' | 'medium' | 'hard';
type Gen = (c: { rng: Rng; diff: D; grade: number; word?: boolean; figures?: boolean }) => Draft;
const T = (id: string, match: RegExp, grades: [number, number], make: Gen): Topic => ({ id, match, grades, make });
const span = (diff: D, a: number, b: number, c: number) => (diff === 'easy' ? a : diff === 'medium' ? b : c);
const ints = (ans: number, cands: number[]) => numWrongs(ans, cands.filter(Number.isInteger));
const shuffle = <X,>(rng: Rng, xs: X[]) => {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = int(rng, 0, i); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
};
/** Name options: three other names from the same list, in a stable order. */
const others = (rng: Rng, ans: string, all: readonly string[]) => shuffle(rng, all.filter(x => x !== ans)).slice(0, 3);
/** «دينار واحد / ديناران / 5 دنانير / 12 دينارًا / 100 دينار» */
const counted = (n: number, one: string, two: string, few: string, many: string, hundreds: string) =>
  (n === 1 ? one : n === 2 ? two : `${n} ${tamyiz(n, few, many, hundreds)}`);
const dinars = (n: number) => counted(n, 'دينار واحد', 'ديناران', 'دنانير', 'دينارًا', 'دينار');
/** «يوم واحد / يومين / 9 أيام / 18 يومًا» — after «بعد» / «في», so the dual is genitive. */
const days = (n: number) => counted(n, 'يوم واحد', 'يومين', 'أيام', 'يومًا', 'يوم');
/** «أسبوعين / 5 أسابيع» */
const weeks = (n: number) => counted(n, 'أسبوع واحد', 'أسبوعين', 'أسابيع', 'أسبوعًا', 'أسبوع');
/** «قطعتان / 5 قطع / 12 قطعةً» — the subject of its clause, so the dual is nominative. */
const pieces = (n: number) => counted(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعةً', 'قطعة');
/** «قلمان / 5 أقلام» — nominative. */
const pens = (n: number) => counted(n, 'قلم واحد', 'قلمان', 'أقلام', 'قلمًا', 'قلم');
/** After «في / من / بـ» a dual is genitive: «في دينارين», never «في ديناران». */
const dinarsAfterPreposition = (n: number) => counted(n, 'دينار واحد', 'دينارين', 'دنانير', 'دينارًا', 'دينار');
/** «كرة واحدة / كرتان / 5 كرات / 12 كرةً» */
const balls = (n: number) => (n === 1 ? 'كرة واحدة' : n === 2 ? 'كرتان' : `${n} ${tamyiz(n, 'كرات', 'كرةً', 'كرة')}`);
/** «45 قرشًا / 7 قروش / 300 قرش» — for 3 or more. */
const qirsh = (n: number) => `${n} ${tamyiz(n, 'قروش', 'قرشًا', 'قرش')}`;
/** Two colours of ball, 1–10 of each: «كرة حمراء واحدة / كرتان حمراوان / 4 كرات حمراء». */
const redBalls = (n: number) => (n === 1 ? 'كرة حمراء واحدة' : n === 2 ? 'كرتان حمراوان' : `${n} كرات حمراء`);
const blueBalls = (n: number) => (n === 1 ? 'كرة زرقاء واحدة' : n === 2 ? 'كرتان زرقاوان' : `${n} كرات زرقاء`);

const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];

/** Number names 0–10 as a Grade 1 book writes them under the digit. */
const NUM_WORDS = ['صفر', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'];
const NUM_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const TEENS_W = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS_W = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDS_W = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];
/** «ثلاثمئة وسبعة وأربعون» — how 1–999 is read aloud (counting form). */
const arWords = (n: number) => {
  const h = Math.floor(n / 100), r = n % 100, parts: string[] = [];
  if (h) parts.push(HUNDS_W[h]!);
  if (r) parts.push(r <= 10 ? NUM_WORDS[r]! : r < 20 ? TEENS_W[r - 10]! : r % 10 ? `${NUM_WORDS[r % 10]} و${TENS_W[Math.floor(r / 10)]}` : TENS_W[r / 10]!);
  return parts.join(' و');
};
/** A row of stars to count: «★ ★ ★». */
const stars = (n: number) => Array.from({ length: n }, () => '★').join(' ');

// ─── counting and place value ───────────────────────────────────────────────

/** A row of dots, the second thing a counting lesson counts: «● ● ●». */
const dots = (n: number) => Array.from({ length: n }, () => '●').join(' ');
/**
 * Kinds: 0 after, 1 before, 2 between, 3 count stars, 4 digits from the word, 5 count dots,
 * 6 the bigger or smaller of two, 7 go on counting. 5–7 were added in the second pass
 * (2026-11-15): «العددان 4، 5» and «العددان 9، 10» held six different questions between
 * them. Every number stays at or below the lesson's own top, and «أكمل العد» starts at 1.
 */
const countingRange = (id: string, match: RegExp, lo: number, hi: number) => T(id, match, [1, 1], ({ rng }) => {
  const kinds = [0, 1, 3, 4, 5, 6, 7, ...(hi - lo >= 2 ? [2] : [])];
  const k = pick(rng, kinds);
  if (k === 5) { const x = int(rng, lo, hi); return { eq: dots(x), answer: String(x), wrongs: ints(x, [x + 1, x - 1, x + 2, x - 2]), ar: `كم نقطة في الصف الآتي: ${dots(x)}؟`, en: `How many dots are in this row: ${dots(x)}?` }; }
  if (k === 6) {
    // two numbers the child knows by now, at least one from this lesson
    const a = int(rng, lo, hi), b = pick(rng, Array.from({ length: hi }, (_, i) => i + 1).filter(v => v !== a));
    const big = rng() < 0.5, ans = big ? Math.max(a, b) : Math.min(a, b);
    const [x, y] = rng() < 0.5 ? [a, b] : [b, a];
    return { eq: `${x}, ${y}`, answer: String(ans), wrongs: ints(ans, [ans === x ? y : x, ans + 1, ans - 1, hi]), ar: `أيهما ${big ? 'أكبر' : 'أصغر'}: ${x} أم ${y}؟`, en: `Which is ${big ? 'greater' : 'smaller'}: ${x} or ${y}?` };
  }
  if (k === 7) {
    const x = int(rng, Math.max(3, lo), hi);
    return { eq: `${x - 2}, ${x - 1}`, answer: String(x), wrongs: ints(x, [x - 1, x - 2, x + 1, x - 3]), ar: `أكمل العد: ${x - 2}، ${x - 1}، ___`, en: `Continue counting: ${x - 2}, ${x - 1}, ___` };
  }
  if (k === 0) { const x = int(rng, lo, hi - 1); return { eq: `${x}`, answer: String(x + 1), wrongs: ints(x + 1, [x, x + 2, x - 1, x + 3]), ar: `ما العدد الذي يأتي بعد ${x}؟`, en: `Which number comes after ${x}?` }; }
  if (k === 1) { const x = int(rng, lo + 1, hi); return { eq: `${x}`, answer: String(x - 1), wrongs: ints(x - 1, [x, x - 2, x + 1, x - 3]), ar: `ما العدد الذي يأتي قبل ${x}؟`, en: `Which number comes before ${x}?` }; }
  if (k === 3) { const x = int(rng, lo, hi); return { eq: stars(x), answer: String(x), wrongs: ints(x, [x + 1, x - 1, x + 2, x - 2]), ar: `كم نجمة في الصف الآتي: ${stars(x)}؟`, en: `How many stars are in this row: ${stars(x)}?` }; }
  if (k === 4) { const x = int(rng, lo, hi); return { eq: NUM_WORDS[x]!, answer: String(x), wrongs: ints(x, [x + 1, x - 1, x + 2, x - 2]), ar: `اكتب العدد «${NUM_WORDS[x]}» بالأرقام.`, en: `Write the number «${NUM_WORDS[x]}» (${NUM_EN[x]}) in digits.` }; }
  const x = int(rng, lo, hi - 2);
  return { eq: `${x}, ${x + 2}`, answer: String(x + 1), wrongs: ints(x + 1, [x, x + 2, x + 3, x - 1]), ar: `ما العدد الذي يقع بين ${x} و ${x + 2}؟`, en: `Which number lies between ${x} and ${x + 2}?` };
});

const zero = T('count_zero', /^العدد صفر$/, [1, 1], ({ rng }) => {
  // The book's objective is reading and writing zero; + and − come in units 3–4, so
  // nothing here is a sum or a difference (Grade 1 review, 2026-11-13).
  // 0 the number before 1, 1 a box emptied, 2 zero in digits, 3 the smallest or largest
  // of four numbers, 4 counting down to zero, 5 what zero means.
  // The lesson follows «العددان 4، 5» and comes before 6–10, so nothing past 5 —
  // options included (second pass, 2026-11-15).
  const k = pick(rng, [0, 1, 2, 3, 4, 5]);
  const n = int(rng, 3, 5);
  if (k === 0) return { eq: '1', answer: '0', wrongs: ints(0, [2, 1, 3, 5]), ar: 'ما العدد الذي يأتي قبل العدد 1؟', en: 'Which number comes just before 1?' };
  if (k === 1) return { eq: `${n}`, answer: '0', wrongs: ints(0, [n, 1, n - 1, 2]), ar: `في صندوق ${n} كرات، أُخرجت الكرات كلها. كم كرة بقيت في الصندوق؟`, en: `A box has ${n} balls and all of them are taken out. How many balls are left in the box?` };
  if (k === 2) return { eq: 'صفر', answer: '0', wrongs: ['1', '2', '5'], ar: 'اكتب العدد «صفر» بالأرقام.', en: 'Write the number “zero” in digits.' };
  if (k === 3) {
    const list = shuffle(rng, [0, ...shuffle(rng, [1, 2, 3, 4, 5]).slice(0, 3)]), big = rng() < 0.5;
    const ans = big ? Math.max(...list) : 0;
    return { eq: list.join(', '), answer: String(ans), wrongs: list.filter(v => v !== ans).map(String), ar: `ما ${big ? 'أكبر' : 'أصغر'} عدد من الأعداد الآتية: ${list.join('، ')}؟`, en: `Which is the ${big ? 'largest' : 'smallest'} of these numbers: ${list.join(', ')}?` };
  }
  if (k === 4) {
    const down = Array.from({ length: n }, (_, i) => n - i).join('، ');
    return { eq: down, answer: '0', wrongs: ints(0, [1, 2, n, n - 1]), ar: `عدّت سلمى تنازليًا: ${down}. ما العدد الذي يأتي بعد 1؟`, en: `Salma counts down: ${down.replace(/،/g, ',')}. Which number comes after 1?` };
  }
  return { eq: '', answer: '0', wrongs: ['1', '2', '5'], ar: 'ما العدد الذي يدل على عدم وجود أي شيء؟', en: 'Which number tells that there is nothing at all?' };
});

const ordinal = T('ordinal', /^العد الترتيبي$/, [1, 1], ({ rng }) => {
  const k = int(rng, 1, 9), kind = pick(rng, [0, 1, 2]);
  if (kind === 0) return { eq: `${k + 1}`, answer: String(k), wrongs: ints(k, [k + 1, k - 1, k + 2, 10 - k]), ar: `يقف خالد في الصف في المكان ${ORD[k]} من الأمام. كم طفلًا يقف أمامه؟`, en: `Khaled stands in place number ${k + 1} in a line. How many children stand in front of him?` };
  if (kind === 1) return { eq: ORD[k - 1]!, answer: String(k), wrongs: ints(k, [k + 1, k - 1, k + 2, 10 - k]), ar: `أي رقم يدل على الترتيب «${ORD[k - 1]}»؟`, en: `Which number stands for the ordinal «${ORD[k - 1]}»?` };
  return { eq: ORD[k - 1]!, answer: ORD[k]!, wrongs: others(rng, ORD[k]!, ORD), ar: `ما الترتيب الذي يأتي بعد «${ORD[k - 1]}»؟`, en: `Which ordinal comes after «${ORD[k - 1]}»?` };
});

/**
 * Three Grade 1 lessons, three banks (they used to share one, so «العشرات» asked about ones):
 * `tens` — whole tens and reading them; `mixed` — tens and ones; `model` — a number shown with
 * tens rods and ones cubes. Counts of 3–9 where a noun follows, so never «1 عشرات».
 */
const tensOnes = (id: string, match: RegExp, mode: 'tens' | 'mixed' | 'model') => T(id, match, [1, 1], ({ rng, diff, figures }) => {
  // the two lessons that read a number as tens and ones can show it as rods and cubes; the whole-tens one cannot
  if (figures && mode !== 'tens' && rng() < COUNTERS_FIGURE_P) return countersFigureDraft(rng, diff, 'tens_ones_value');
  if (mode === 'tens') {
    const t = int(rng, 2, 9), kt = pick(rng, [0, 1, 2, 3]);
    if (kt === 0) return { eq: `${t * 10}`, answer: String(t), wrongs: ints(t, [t * 10, t + 1, t - 1, 10]), ar: `كم عشرة في العدد ${t * 10}؟`, en: `How many tens are in ${t * 10}?` };
    if (kt === 1) { const u = Math.max(3, t); return { eq: `${u}`, answer: String(u * 10), wrongs: ints(u * 10, [u, u * 100, u * 10 + 1, (u + 1) * 10]), ar: `ما العدد الذي يتكون من ${u} عشرات؟`, en: `Which number is made of ${u} tens?` }; }
    if (kt === 2) return { eq: TENS_W[t]!, answer: String(t * 10), wrongs: ints(t * 10, [t, t * 10 + 10, t * 10 - 10, t + 10]), ar: `اكتب العدد «${TENS_W[t]}» بالأرقام.`, en: `Write the number “${t * 10}” in digits.` };
    const o = int(rng, 1, 9), n = t * 10 + o;
    return { eq: `${n}`, answer: String(t), wrongs: ints(t, [o, n, t + 1, t - 1]), ar: `كم عشرة في العدد ${n}؟`, en: `How many tens are in ${n}?` };
  }
  if (mode === 'model') {
    const t = int(rng, 3, 9), o = int(rng, 3, 9), n = t * 10 + o, km = pick(rng, [0, 1, 2, 3, 4]);
    if (km === 4 && t !== o) {
      // which model shows the number: the tens and ones swapped is the classic slip (so t ≠ o)
      const right = `${t} أعمدة و ${o} مكعبات`, swapped = `${o} أعمدة و ${t} مكعبات`;
      return { eq: `${n}`, answer: right, wrongs: [...new Set([swapped, `${t} أعمدة و ${o + 1 > 9 ? o - 1 : o + 1} مكعبات`, `${t + 1 > 9 ? t - 1 : t + 1} أعمدة و ${o} مكعبات`])].filter(w => w !== right).slice(0, 3), ar: `أيّ تمثيل يُظهر العدد ${n} بأعمدة العشرات ومكعبات الآحاد؟`, en: `Which model shows ${n} with tens rods and ones cubes?` };
    }
    if (km === 0) return { eq: `${t}, ${o}`, answer: String(n), wrongs: ints(n, [o * 10 + t, t + o, n + 10, n - 1]), ar: `عدد مُمثَّل بـ ${t} أعمدة عشرات و ${o} مكعبات آحاد. ما العدد؟`, en: `A number is shown with ${t} tens rods and ${o} ones cubes. What is the number?` };
    if (km === 1) return { eq: `${n}`, answer: String(t), wrongs: ints(t, [o, n, t + 1, t - 1]), ar: `نمثّل العدد ${n} بأعمدة العشرات ومكعبات الآحاد. كم عمود عشرات نحتاج؟`, en: `We show ${n} with tens rods and ones cubes. How many tens rods do we need?` };
    if (km === 2) return { eq: `${n}`, answer: String(o), wrongs: ints(o, [t, n, o + 1, o - 1]), ar: `نمثّل العدد ${n} بأعمدة العشرات ومكعبات الآحاد. كم مكعب آحاد نحتاج؟`, en: `We show ${n} with tens rods and ones cubes. How many ones cubes do we need?` };
    // a story: some rods and cubes are put on the table, then one more rod
    return { eq: `${t}, ${o}`, answer: String(n + 10), wrongs: ints(n + 10, [n, n + 1, t + o + 1, n + 20]), word: true, ar: `وضعت سلمى على الطاولة ${t} أعمدة عشرات و ${o} مكعبات آحاد، ثم أضافت عمود عشرات آخر. ما العدد الذي أصبحت تمثّله؟`, en: `Salma puts ${t} tens rods and ${o} ones cubes on the table, then adds one more tens rod. What number do they show now?` };
  }
  const k = pick(rng, [0, 1, 2, 3]);
  // «3 عشرات و 7 آحاد»: counts of 3–9, so never «1 عشرات» or «2 آحاد»
  const t = k >= 2 ? int(rng, 3, 9) : int(rng, 1, 9), o = k === 2 ? int(rng, 3, 9) : int(rng, 1, 9), n = t * 10 + o;
  if (k === 0) return { eq: `${n}`, answer: String(t), wrongs: ints(t, [o, n, t + 1, t - 1]), ar: `كم عشرة في العدد ${n}؟`, en: `How many tens are in ${n}?` };
  if (k === 1) return { eq: `${n}`, answer: String(o), wrongs: ints(o, [t, n, o + 1, o - 1]), ar: `ما رقم الآحاد في العدد ${n}؟`, en: `How many ones are in ${n}?` };
  if (k === 2) return { eq: `${t}, ${o}`, answer: String(n), wrongs: ints(n, [o * 10 + t, t + o, n + 10, n - 1]), ar: `${t} عشرات و ${o} آحاد: ما العدد؟`, en: `${t} tens and ${o} ones: what is the number?` };
  // the tens digit (whole tens are the «العشرات» lesson's own)
  return { eq: `${n}`, answer: String(t), wrongs: ints(t, [o, n, t + 1, t - 1]), ar: `ما رقم العشرات في العدد ${n}؟`, en: `What is the tens digit of ${n}?` };
});

const hundreds = (id: string, match: RegExp) => T(id, match, [2, 2], ({ rng }) => {
  const k = pick(rng, [0, 1, 2, 3]);
  // «6 مئات و 3 عشرات و 7 آحاد»: counts of 3–9 there, so never «1 مئات» or «2 عشرات» (2026-11-17)
  const lo = k === 1 ? 3 : 1;
  const h = int(rng, lo, 9), t = int(rng, lo, 9), o = int(rng, lo, 9), n = h * 100 + t * 10 + o;
  if (k === 0) return { eq: `${n}`, answer: String(h), wrongs: ints(h, [t, o, h + 1, h - 1]), ar: `كم مئة في العدد ${n}؟`, en: `How many hundreds are in ${n}?` };
  if (k === 1) return { eq: `${h}, ${t}, ${o}`, answer: String(n), wrongs: ints(n, [o * 100 + t * 10 + h, h + t + o, n + 100, n - 10]), ar: `${h} مئات و ${t} عشرات و ${o} آحاد: ما العدد؟`, en: `${h} hundreds, ${t} tens and ${o} ones: what is the number?` };
  if (k === 2) return { eq: `${n}`, answer: String(t), wrongs: ints(t, [h, o, t * 10, t + 1]), ar: `ما رقم العشرات في العدد ${n}؟`, en: `What is the tens digit of ${n}?` };
  return { eq: `${h * 100}`, answer: String(h), wrongs: ints(h, [h * 10, h + 1, h - 1, h * 100]), ar: `كم مئة في ${h * 100}؟`, en: `How many hundreds are in ${h * 100}?` };
});

const readWrite = T('expanded_form', /^قراءه الاعداد وكتابتها$/, [1, 2], ({ rng, grade }) => {
  const k = pick(rng, [0, 1, 2]);
  const h = grade === 1 ? 0 : int(rng, 1, 9), t = int(rng, 1, 9), o = int(rng, 1, 9), n = h * 100 + t * 10 + o, top = grade === 1 ? 99 : 999;
  if (k === 1) {
    // read it: the number in words, as the book prints it under the digits
    const swap = grade === 1 ? o * 10 + t : o * 100 + t * 10 + h;
    const ans = arWords(n);
    return { eq: `${n}`, answer: ans, wrongs: wrongsFrom(ans, [swap, n + 10 <= top ? n + 10 : n - 10, n + 1 <= top ? n + 1 : n - 1].filter(v => v !== n).map(arWords), j => arWords(Math.min(top, Math.max(11, n + 2 * j)))), ar: `كيف نقرأ العدد ${n}؟`, en: `How do we read the number ${n} (in Arabic words)?` };
  }
  if (k === 2) {
    // the value of one digit: pick a place whose digit appears only once in the number
    const places = ([[h, 100], [t, 10], [o, 1]] as Array<[number, number]>).filter(([d, p]) => d > 0 && (p < 100 || grade === 2) && [h, t, o].filter(x => x === d).length === 1);
    if (!places.length) return readWrite.make({ rng, diff: 'easy', grade });
    const [d, p] = pick(rng, places), v = d * p;
    return { eq: `${n}`, answer: String(v), wrongs: ints(v, [d, d * 10, d * 100, n].filter(x => x !== v)), ar: `ما قيمة الرقم ${d} في العدد ${n}؟`, en: `What is the value of the digit ${d} in ${n}?` };
  }
  if (grade === 1) return { eq: `${t * 10} + ${o}`, answer: String(n), wrongs: ints(n, [t + o, o * 10 + t, n + 10, n - 1]), ar: `ما العدد ${t * 10} + ${o}؟`, en: `What number is ${t * 10} + ${o}?` };
  return { eq: `${h * 100} + ${t * 10} + ${o}`, answer: String(n), wrongs: ints(n, [h + t + o, o * 100 + t * 10 + h, n + 10, n - 1]), ar: `ما العدد ${h * 100} + ${t * 10} + ${o}؟`, en: `What number is ${h * 100} + ${t * 10} + ${o}?` };
});

const thousands = T('thousands', /^الالوف$/, [3, 3], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]), lo = k === 1 ? 3 : 1; // «3 آلاف و 5 مئات…»: never «1 آلاف» or «2 مئات»
  const a = int(rng, lo, 9), b = int(rng, lo, 9), c = int(rng, lo, 9), d = int(rng, lo, 9), n = a * 1000 + b * 100 + c * 10 + d;
  if (k === 0) return { eq: `${n}`, answer: String(a), wrongs: ints(a, [b, c, d, a + 1]), ar: `ما رقم الألوف في العدد ${n}؟`, en: `What is the thousands digit of ${n}?` };
  if (k === 1) return { eq: `${a}, ${b}, ${c}, ${d}`, answer: String(n), wrongs: ints(n, [a + b + c + d, d * 1000 + c * 100 + b * 10 + a, n + 1000, n - 100]), ar: `${a} آلاف و ${b} مئات و ${c} عشرات و ${d} آحاد: ما العدد؟`, en: `${a} thousands, ${b} hundreds, ${c} tens and ${d} ones: what is the number?` };
  const place = pick(rng, [[a, 1000, 'الألوف'], [b, 100, 'المئات'], [c, 10, 'العشرات']] as Array<[number, number, string]>);
  return { eq: `${n}`, answer: String(place[0] * place[1]), wrongs: ints(place[0] * place[1], [place[0], place[0] * place[1] * 10, place[0] * place[1] / 10, place[0] + place[1]]), ar: `ما قيمة الرقم ${place[0]} (في منزلة ${place[2]}) في العدد ${n}؟`, en: `What is the value of the digit ${place[0]} (in the ${place[1] === 1000 ? 'thousands' : place[1] === 100 ? 'hundreds' : 'tens'} place) in ${n}?` };
});

const evenOdd = (id: string, match: RegExp, grade: number) => T(id, match, [grade, grade], ({ rng, diff }) => {
  const hi = grade === 1 ? 20 : span(diff, 99, 500, 999);
  const even = rng() < 0.5, k = pick(rng, [0, 1, 2]);
  const word = even ? 'زوجيًا' : 'فرديًا';
  if (k === 2) {
    // how many even (odd) numbers in a short run a..b, both ends included
    const len = int(rng, 5, 9), a = int(rng, 1, hi - len), b = a + len;
    const evens = Math.floor(b / 2) - Math.floor((a - 1) / 2), ans = even ? evens : len + 1 - evens;
    return { eq: `${a}, ${b}`, answer: String(ans), wrongs: ints(ans, [len + 1, len + 1 - ans, ans + 1, ans - 1, len]), ar: `كم عددًا ${word} في الأعداد من ${a} إلى ${b}؟`, en: `How many ${even ? 'even' : 'odd'} numbers are there from ${a} to ${b}?` };
  }
  if (k === 1) {
    // the next even (odd) number after n, whatever n's own parity
    const n = int(rng, 1, hi - 2), ans = (n + 1) % 2 === (even ? 0 : 1) ? n + 1 : n + 2;
    return { eq: `${n}`, answer: String(ans), wrongs: ints(ans, [ans === n + 1 ? n + 2 : n + 1, ans + 2, n, ans + 1]), ar: `ما أول عدد ${even ? 'زوجي' : 'فردي'} يأتي بعد العدد ${n}؟`, en: `What is the first ${even ? 'even' : 'odd'} number after ${n}?` };
  }
  const pickOf = (e: boolean) => { let v = int(rng, 1, hi); if ((v % 2 === 0) !== e) v += v < hi ? 1 : -1; return v; };
  const xs = new Set<number>([pickOf(even)]);
  while (xs.size < 4) xs.add(pickOf(!even));
  const list = shuffle(rng, [...xs]);
  const ans = list.find(v => (v % 2 === 0) === even)!;
  return { eq: list.join(', '), answer: String(ans), wrongs: list.filter(v => v !== ans).map(String), ar: `أي الأعداد الآتية ${even ? 'زوجي' : 'فردي'}: ${list.join('، ')}؟`, en: `Which of these numbers is ${even ? 'even' : 'odd'}: ${list.join(', ')}?` };
});

const CHART_ROWS = (r: number) => (r === 1 ? 'صفًا واحدًا' : r === 2 ? 'صفين' : `${r} صفوف`);
const CHART_STEPS = (c: number) => (c === 1 ? 'خطوة واحدة' : c === 2 ? 'خطوتين' : `${c} خطوات`);
const numberChart = T('number_chart', /^لوحه الاعداد$/, [1, 1], ({ rng, diff, figures }) => {
  // the empty cell of a drawn chart, the next number of a coloured pattern, one or ten more or less than a coloured number
  if (figures && rng() < HUNDRED_FIGURE_P) return hundredChartDraft(rng, diff, pick(rng, ['blank_one', 'blank_pattern', 'blank_step'] as const));
  const k = pick(rng, [0, 1, 2, 3, 4, 4, 4, 4, 5, 5, 5, 5]);
  if (k === 4) {
    // two moves: whole rows up or down (tens), then steps along the row (ones)
    for (;;) {
      const n = int(rng, 1, 100), rows = int(rng, 1, 3), steps = int(rng, 1, 3), down = rng() < 0.5, right = rng() < 0.5;
      const col = (n - 1) % 10 + 1, r = n + (down ? 10 : -10) * rows + (right ? 1 : -1) * steps;
      if (r < 1 || r > 100 || (right ? col + steps > 10 : col - steps < 1)) continue;
      const tens = (down ? 10 : -10) * rows, ones = (right ? 1 : -1) * steps;
      return { eq: `${n}, ${r}`, answer: String(r), wrongs: ints(r, [n + tens - ones, n - tens + ones, n + (down ? 1 : -1) * rows + (right ? 10 : -10) * steps, r + 10, r - 10, r + 1]), ar: `ابدأ من العدد ${n} في لوحة الأعداد من 1 إلى 100، و${down ? 'انزل' : 'اصعد'} ${CHART_ROWS(rows)} في العمود نفسه، ثم عُدّ ${CHART_STEPS(steps)} ${right ? 'إلى الأمام' : 'إلى الخلف'} في الصف نفسه. عند أي عدد تصل؟ (في كل صف 10 أعداد)`, en: `Start at ${n} on the 1–100 number chart (10 numbers in each row), go ${down ? 'down' : 'up'} ${rows} row${rows === 1 ? '' : 's'} in the same column, then count ${steps} step${steps === 1 ? '' : 's'} ${right ? 'forward' : 'back'} in the same row. Which number do you reach?` };
    }
  }
  if (k === 5) {
    // the structure of the chart: which number starts the row a number sits in
    let n = int(rng, 12, 100); if (n % 10 === 1) n += 1;
    const ans = Math.floor((n - 1) / 10) * 10 + 1;
    return { eq: `${n}`, answer: String(ans), wrongs: ints(ans, [Math.floor(n / 10) * 10, ans + 10, ans - 10, ans + 9, n - 1]), ar: `الصف الأول في لوحة الأعداد يبدأ بالعدد 1 وينتهي بالعدد 10، والصف الثاني يبدأ بالعدد 11. بأي عدد يبدأ الصف الذي فيه العدد ${n}؟`, en: `On a number chart the first row starts at 1 and ends at 10, and the second row starts at 11. Which number starts the row that ${n} is in?` };
  }
  if (k === 0) { const n = int(rng, 1, 90); return { eq: `${n}`, answer: String(n + 10), wrongs: ints(n + 10, [n + 1, n - 10, n + 9, n + 11]), ar: `في لوحة الأعداد (كل صف فيه 10 أعداد) ما العدد الذي يقع تحت العدد ${n} مباشرة؟`, en: `On a number chart with 10 numbers in each row, which number is directly below ${n}?` }; }
  if (k === 1) { const n = int(rng, 11, 100); return { eq: `${n}`, answer: String(n - 10), wrongs: ints(n - 10, [n - 1, n + 10, n - 9, n - 11]), ar: `في لوحة الأعداد (كل صف فيه 10 أعداد) ما العدد الذي يقع فوق العدد ${n} مباشرة؟`, en: `On a number chart with 10 numbers in each row, which number is directly above ${n}?` }; }
  if (k === 2) { let n = int(rng, 1, 99); if (n % 10 === 0) n -= 1; return { eq: `${n}`, answer: String(n + 1), wrongs: ints(n + 1, [n - 1, n + 10, n + 2, n - 10]), ar: `في لوحة الأعداد، ما العدد الذي يزيد على العدد ${n} بـ 1؟`, en: `On the number chart, which number is 1 more than ${n}?` }; }
  let n = int(rng, 2, 100); if (n % 10 === 1) n += 1;
  return { eq: `${n}`, answer: String(n - 1), wrongs: ints(n - 1, [n + 1, n - 10, n - 2, n + 10]), ar: `في لوحة الأعداد، ما العدد الذي يقل عن العدد ${n} بـ 1؟`, en: `On the number chart, which number is 1 less than ${n}?` };
});

const countUpDown = T('count_up_down', /^العد تصاعديا وتنازليا$/, [1, 1], ({ rng }) => {
  const up = rng() < 0.5, a = up ? int(rng, 1, 15) : int(rng, 8, 20), k = pick(rng, [0, 1, 2]);
  if (k === 2) {
    // five numbers of a count with one left out of the middle: which one?
    const seq = [0, 1, 2, 3, 4].map(i => (up ? a + i : a - i)), gap = int(rng, 1, 3), miss = seq[gap]!, said = seq.filter((_, i) => i !== gap);
    return { eq: said.join(', '), answer: String(miss), wrongs: ints(miss, [up ? seq[4]! + 1 : seq[4]! - 1, up ? a - 1 : a + 1, miss + 1, miss - 1]), ar: `عدّت سلمى ${up ? 'تصاعديًا' : 'تنازليًا'} فقالت: ${said.join('، ')}. ما العدد الذي نسيته؟`, en: `Salma counted ${up ? 'up' : 'down'} and said: ${said.join(', ')}. Which number did she forget?` };
  }
  if (k === 1) {
    // count on (back) j numbers from a: where does the count stop?
    const j = int(rng, 3, 5), r = up ? a + j : a - j;
    return { eq: `${a}, ${j}`, answer: String(r), wrongs: ints(r, [up ? r - 1 : r + 1, up ? r + 1 : r - 1, up ? a - j : a + j, a]), ar: `ابدأ من العدد ${a} وعُدّ ${up ? 'تصاعديًا' : 'تنازليًا'} ${j} أعداد. عند أي عدد تتوقف؟`, en: `Start at ${a} and count ${up ? 'up' : 'down'} ${j} numbers. Which number do you stop at?` };
  }
  const seq = [0, 1, 2].map(i => (up ? a + i : a - i)), next = up ? a + 3 : a - 3;
  return { eq: seq.join(', '), answer: String(next), wrongs: ints(next, [next + 1, next - 1, up ? a : a + 1, next + 2]), ar: `أكمل العدّ ${up ? 'تصاعديًا' : 'تنازليًا'}: ${seq.join('، ')}، ___`, en: `Complete the count going ${up ? 'up' : 'down'}: ${seq.join(', ')}, ___` };
});

const skipCount = (id: string, match: RegExp, grades: [number, number], steps: (g: number) => number[], top: (g: number) => number) => T(id, match, grades, ({ rng, diff, grade, figures }) => {
  // Grades 1–2 hop along a drawn line (the jump size is in the stem, how far they got is the question)
  if (figures && grade <= 2 && rng() < LINE_FIGURE_P) return lineFigureDraft(rng, diff, 'skip_land', { steps: steps(grade), limit: top(grade) });
  // Grade 3 counts «بالعشرات والمئات والألوف» from any number within the thousands
  // («3427، 3437، 3447»); it used to skip by 3, 7 or 25 from a multiple (2026-11-20).
  const s = pick(rng, steps(grade));
  const start = grade === 3 ? int(rng, 100, 9999 - 5 * s) : s * int(rng, 0, Math.max(5, Math.floor(top(grade) / s / 3)));
  const seq = [0, 1, 2, 3, 4].map(i => start + i * s);
  const k = pick(rng, [0, 1, 2, 3]);
  if (k === 2) return { eq: seq.slice(0, 4).join(', '), answer: String(s), wrongs: ints(s, [s * 2, s + 1, s * 10, s - 1, s + 2, s / 10].filter(v => Number.isInteger(v) && v <= 9999)), ar: `ما مقدار القفزة في العدّ: ${seq.slice(0, 4).join('، ')}؟`, en: `What is the size of each jump in the count ${seq.slice(0, 4).join(', ')}?` };
  if (k === 3) {
    // jumps along a number line, inside the numbers the grade works with
    const limit = grade === 1 ? 100 : grade === 2 ? 999 : 9999, j = int(rng, 3, 5);
    const a = start + j * s <= limit ? start : 0, r = a + j * s;
    return { eq: `${a}, ${s}, ${j}`, answer: String(r), wrongs: ints(r, [r + s, r - s, a + j, a + s, r - 2 * s].filter(v => v >= 0 && v <= limit)), ar: `ابدأ من ${a} على خط الأعداد واقفز ${j} قفزات، طول كل قفزة ${s}. عند أي عدد تصل؟`, en: `Start at ${a} on a number line and take ${j} jumps of ${s}. Which number do you reach?` };
  }
  const down = k === 1, order = down ? seq.slice().reverse() : seq;
  const hole = int(rng, 3, 4);
  const shown = order.map((v, i) => (i === hole ? '___' : String(v)));
  const ans = order[hole]!;
  if (down) return { eq: order.join(', '), answer: String(ans), wrongs: ints(ans, [ans - s, ans + s, ans - 1, ans + 2 * s]), ar: `أكمل العدّ التنازلي بالقفز: ${shown.join('، ')}`, en: `Complete the skip count going down: ${shown.join(', ')}` };
  return { eq: seq.join(', '), answer: String(ans), wrongs: ints(ans, [ans + s, ans - s, ans + 1, ans + 2 * s]), ar: `أكمل العدّ بالقفز: ${shown.join('، ')}`, en: `Complete the skip count: ${shown.join(', ')}` };
});

const beforeAfter = (id: string, match: RegExp, grade: number) => T(id, match, [grade, grade], ({ rng }) => {
  const hi = grade === 1 ? 99 : 999, n = int(rng, 11, hi - 1), k = pick(rng, [0, 1, 2, 3, 3]);
  if (k === 3) {
    // how many whole numbers lie strictly between two numbers a few apart
    const g = int(rng, 3, 9), a = int(rng, 11, hi - g), b = a + g;
    return { eq: `${a}, ${b}`, answer: String(g - 1), wrongs: ints(g - 1, [g, g + 1, g - 2, b - a + 1]), ar: `كم عددًا يقع بين العددين ${a} و ${b}؟`, en: `How many whole numbers lie between ${a} and ${b}?` };
  }
  if (k === 0) return { eq: `${n}`, answer: String(n - 1), wrongs: ints(n - 1, [n + 1, n - 2, n + 10, n - 10]), ar: `ما العدد السابق للعدد ${n}؟`, en: `What is the number before ${n}?` };
  if (k === 1) return { eq: `${n}`, answer: String(n + 1), wrongs: ints(n + 1, [n - 1, n + 2, n + 10, n - 10]), ar: `ما العدد التالي للعدد ${n}؟`, en: `What is the number after ${n}?` };
  return { eq: `${n - 1}, ${n + 1}`, answer: String(n), wrongs: ints(n, [n - 1, n + 1, n + 2, n - 2]), ar: `ما العدد الذي يقع بين ${n - 1} و ${n + 1}؟`, en: `Which number lies between ${n - 1} and ${n + 1}?` };
});

const nearestTen = T('nearest_ten_g1', /^التقدير$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]);
  if (k === 1) {
    // which two tens does n sit between?
    let n = int(rng, 11, 49); if (n % 10 === 0) n += 1;
    const t = Math.floor(n / 10) * 10, pair = (x: number) => `${x} و ${x + 10}`;
    const ans = pair(t);
    return { eq: `${n}`, answer: ans, wrongs: wrongsFrom(ans, [t >= 20 ? pair(t - 10) : `${t} و ${t + 20}`, pair(t + 10), `${t + 10} و ${t + 30}`], j => pair(t + 10 * (Math.abs(j) + 1))), ar: `بين أي عشرتين يقع العدد ${n}؟`, en: `Between which two tens does ${n} lie?` };
  }
  if (k === 2) {
    // which of four numbers is closest to a ten: four different distances, so one clear answer
    const ten = 10 * int(rng, 2, 4), dist = shuffle(rng, [1, 2, 3, 4, 6, 7, 8, 9]).slice(0, 4);
    const list = dist.map(d => (rng() < 0.5 ? ten - d : ten + d)), ans = list[dist.indexOf(Math.min(...dist))]!;
    return { eq: `${ten}`, answer: String(ans), wrongs: list.filter(v => v !== ans).map(String), ar: `أي الأعداد الآتية أقرب إلى العدد ${ten}: ${list.join('، ')}؟`, en: `Which of these numbers is closest to ${ten}: ${list.join(', ')}?` };
  }
  for (;;) {
    const n = int(rng, 11, 49);
    if (n % 10 === 5) continue;
    const near = Math.round(n / 10) * 10;
    return { eq: `${n}`, answer: String(near), wrongs: ints(near, [near + 10, near - 10, near + 20, near - 20, near + 30, near - 30].filter(v => v >= 10 && v <= 50)), ar: `أي عدد من مضاعفات العشرة الآتية أقرب إلى العدد ${n}؟ (10، 20، 30، 40، 50)`, en: `Which of these tens is closest to ${n}? (10, 20, 30, 40, 50)` };
  }
});

const numberLineAdd = (id: string, match: RegExp, add: boolean) => T(id, match, [1, 1], ({ rng, diff, figures }) => {
  if (figures && rng() < LINE_FIGURE_P) {
    // find where they land (twice as often), find where they started, or count them; the count goes the lesson's way
    const family = pick(rng, add
      ? (['jump_land_add', 'jump_land_add', 'jump_start_add', 'jump_count'] as const)
      : (['jump_land_sub', 'jump_land_sub', 'jump_start_sub', 'jump_count'] as const));
    return lineFigureDraft(rng, diff, family, { dir: add ? 'right' : 'left' });
  }
  // at least 3 jumps, so «${b} قفزات» is always the plural
  const a = add ? int(rng, 1, 12) : int(rng, 6, 19), b = add ? int(rng, 3, Math.min(8, 20 - a)) : int(rng, 3, Math.min(8, a - 1));
  const r = add ? a + b : a - b, side = add ? 'اليمين' : 'اليسار', sideEn = add ? 'right' : 'left';
  const k = pick(rng, [0, 1, 2, 3]);
  if (k === 1) return { eq: `${a}, ${b}`, answer: String(r), wrongs: ints(r, [add ? a - b : a + b, r + 1, r - 1, a]), ar: `استعمل خط الأعداد لإيجاد ${a} ${add ? '+' : '−'} ${b} = ___`, en: `Use the number line to find ${a} ${add ? '+' : '−'} ${b} = ___` };
  if (k === 2) return { eq: `${a}, ${r}`, answer: String(b), wrongs: ints(b, [b + 1, b - 1, r, a + r]), ar: `على خط الأعداد، كم قفزة إلى ${side} تلزم للانتقال من ${a} إلى ${r} (قفزة واحدة لكل وحدة)؟`, en: `On the number line, how many one-unit jumps to the ${sideEn} take you from ${a} to ${r}?` };
  if (k === 3) return { eq: `${b}, ${r}`, answer: String(a), wrongs: ints(a, [add ? r + b : r - b, a + 1, a - 1, r]), ar: `قفزت سلمى على خط الأعداد ${b} قفزات إلى ${side} (قفزة واحدة لكل وحدة) فوصلت إلى العدد ${r}. من أي عدد بدأت؟`, en: `Salma took ${b} one-unit jumps to the ${sideEn} on the number line and reached ${r}. Which number did she start from?` };
  return { eq: `${a}, ${b}`, answer: String(r), wrongs: ints(r, [add ? a - b : a + b, r + 1, r - 1, a]), ar: `ابدأ من العدد ${a} على خط الأعداد، ثم اقفز ${b} قفزات إلى ${add ? 'اليمين' : 'اليسار'} (قفزة واحدة لكل وحدة). عند أي عدد تصل؟`, en: `Start at ${a} on the number line and take ${b} jumps to the ${add ? 'right' : 'left'} (one unit per jump). Which number do you reach?` };
});

const doubles = (id: string, match: RegExp, plusOne: boolean) => T(id, match, [1, 1], ({ rng }) => {
  const n = int(rng, 1, 9), r = plusOne ? 2 * n + 1 : 2 * n, k = pick(rng, [0, 1, 2]);
  if (!plusOne && k === 1) return { eq: `${2 * n}`, answer: String(n), wrongs: ints(n, [2 * n, n + 1, n - 1, n + 2]), ar: `ما العدد الذي ضعفه ${2 * n}؟`, en: `Which number has ${2 * n} as its double?` };
  if (!plusOne && k === 2) { const m = int(rng, 3, 10); return { eq: `${m}`, answer: String(2 * m), wrongs: ints(2 * m, [m, 2 * m + 1, 2 * m - 1, m + 2]), ar: `مع سلمى ${m} كرات، ومع أختها العدد نفسه من الكرات. كم كرة معهما معًا؟`, en: `Salma has ${m} balls and her sister has the same number. How many balls do they have together?` }; }
  if (plusOne && k === 1) return { eq: `${n} + ${n + 1}`, answer: String(r), wrongs: ints(r, [2 * n, 2 * n + 2, r + 2, n + 1]), ar: `استعمل الضعف مضافًا إليه 1 لإيجاد ${n} + ${n + 1}`, en: `Use double plus 1 to find ${n} + ${n + 1}` };
  if (plusOne && k === 2) return { eq: `${n} + ${n + 1}`, answer: String(n), wrongs: ints(n, [n + 1, 2 * n, n - 1, r]), ar: `أكمل: ${n} + ${n + 1} = ضعف ___ + 1`, en: `Complete: ${n} + ${n + 1} = double ___ + 1` };
  return { eq: `${n}`, answer: String(r), wrongs: ints(r, [n, n + 1, r + 1, r - 1, n * n]), ar: plusOne ? `ما ضعف العدد ${n} مضافًا إليه 1؟` : `ما ضعف العدد ${n}؟`, en: plusOne ? `What is double ${n}, plus 1?` : `What is double ${n}?` };
});
const doubling = T('doubling_g3', /^المضاعفه$/, [3, 3], ({ rng, diff }) => {
  const n = int(rng, 11, span(diff, 49, 99, 499)), k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 3) {
    // near doubles: n + (n + 1) is double n and one more
    const s = 2 * n + 1;
    return { eq: `${n} + ${n + 1}`, answer: String(s), wrongs: ints(s, [2 * n, 2 * n + 2, s + 10, s - 10]), ar: `استعمل المضاعفة لإيجاد ناتج ${n} + ${n + 1} ذهنيًا.`, en: `Use doubling to work out ${n} + ${n + 1} in your head.` };
  }
  if (k === 4) {
    // double in parts: split off the ones, double each part, the blank is the bigger part's double
    const m = n % 10 ? n : n + 1, o = m % 10, t = m - o;
    return { eq: `2 × ${m}`, answer: String(2 * t), wrongs: ints(2 * t, [t, 2 * m, 2 * t + 10, 2 * t - 10]), ar: `أكمل: ضعف ${m} = ضعف ${t} + ضعف ${o} = ___ + ${2 * o}`, en: `Complete: double ${m} = double ${t} + double ${o} = ___ + ${2 * o}` };
  }
  if (k === 2) return { eq: `${n}`, answer: String(4 * n), wrongs: ints(4 * n, [2 * n, 3 * n, 4 * n + 10, 8 * n]), ar: `ما ضعف ضعف العدد ${n}؟`, en: `What is double double ${n}?` };
  if (k === 1) return { eq: `${2 * n}`, answer: String(n), wrongs: ints(n, [2 * n, n + 1, n - 1, 4 * n]), ar: `ما العدد الذي ضعفه ${2 * n}؟`, en: `Which number has ${2 * n} as its double?` };
  return { eq: `${n}`, answer: String(2 * n), wrongs: ints(2 * n, [n + 2, 2 * n + 10, n * n, 2 * n - 1]), ar: `ما ضعف العدد ${n}؟`, en: `What is double ${n}?` };
});

const makeTen = T('make_ten', /^مكونات العدد 10$/, [1, 1], ({ rng, diff, figures }) => {
  if (figures && rng() < COUNTERS_FIGURE_P) return countersFigureDraft(rng, diff, 'ten_frame_rest');
  const a = int(rng, 1, 9), k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 3) { const m = int(rng, 3, 9); return { eq: `${m}`, answer: String(10 - m), wrongs: ints(10 - m, [m, 10, 10 - m + 1, 10 - m - 1]), ar: `مع ليلى ${m} كرات حمراء. كم كرة زرقاء تلزمها ليصبح معها 10 كرات؟`, en: `Layla has ${m} red balls. How many blue balls does she need to have 10 balls?` }; }
  if (k === 4) return { eq: `${a}`, answer: String(10 - a), wrongs: ints(10 - a, [a, 10 + a, 10 - a + 1, 10 - a - 1]), ar: `ما العدد الذي إذا جمعته مع ${a} كان الناتج 10؟`, en: `Which number added to ${a} makes 10?` };
  if (k === 0) return { eq: `${a}`, answer: String(10 - a), wrongs: ints(10 - a, [a, 10 + a, 10 - a + 1, 10 - a - 1]), ar: `${a} + ___ = 10`, en: `${a} + ___ = 10` };
  if (k === 1) return { eq: `${a}`, answer: String(10 - a), wrongs: ints(10 - a, [a, a + 1, 10, 9 - a]), ar: `10 = ${a} + ___`, en: `10 = ${a} + ___` };
  const good = `${a} + ${10 - a}`;
  const bad = shuffle(rng, [`${a} + ${9 - a > 0 ? 9 - a : 8}`, `${a} + ${11 - a}`, `${a + 1} + ${10 - a}`, `${a} + ${a}`]).filter(p => { const [x, y] = p.split(' + ').map(Number); return x! + y! !== 10; });
  const shown = shuffle(rng, [good, ...[...new Set(bad)].slice(0, 3)]);
  // the sums are in the stem too: a short-answer or true/false form has no options to point at
  return { eq: good, answer: good, wrongs: [...new Set(bad)].slice(0, 3), ar: `أي جمع مما يأتي ناتجه 10: ${shown.join('، ')}؟`, en: `Which of these sums makes 10: ${shown.join(', ')}?` };
});

const addProps = (id: string, match: RegExp, grade: number) => T(id, match, [grade, grade], ({ rng }) => {
  // Grade 1 adds within 20 (book unit 3), so the three-number grouping stays there
  const hi = grade === 1 ? 9 : 99, a = int(rng, 2, hi), b = int(rng, 2, hi), c = int(rng, 2, grade === 1 ? Math.max(2, Math.min(hi, 20 - a - b)) : hi), k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 3) return { eq: `${a} + ${b}`, answer: String(a + b), wrongs: ints(a + b, [a + b + 1, a + b - 1, a, b]), ar: `إذا كان ${a} + ${b} = ${a + b}، فما ناتج ${b} + ${a}؟`, en: `If ${a} + ${b} = ${a + b}, what is ${b} + ${a}?` };
  if (k === 4) {
    // three numbers: two of them make a ten (Grade 1) or a hundred (Grade 2), so add those first
    const whole = grade === 1 ? 10 : 100, x = int(rng, grade === 1 ? 1 : 11, whole - (grade === 1 ? 1 : 11)), y = whole - x, m = int(rng, grade === 1 ? 1 : 11, hi), s = whole + m;
    return { eq: `${x} + ${m} + ${y}`, answer: String(s), wrongs: ints(s, [s + 1, s - 1, s + 10, x + m]), ar: `اجمع بأسهل طريقة: ${x} + ${m} + ${y}`, en: `Add the easiest way: ${x} + ${m} + ${y}` };
  }
  if (k === 0) return { eq: `${a} + ${b}`, answer: String(a), wrongs: ints(a, [b, a + b, a + 1, a - 1]), ar: `أكمل: ${b} + ${a} = ___ + ${b}`, en: `Complete: ${b} + ${a} = ___ + ${b}` };
  if (k === 1) return { eq: `${a} + 0`, answer: String(a), wrongs: ints(a, [0, a + 1, a - 1, 2 * a]), ar: `ما ناتج ${a} + 0؟`, en: `What is ${a} + 0?` };
  return { eq: `${a}, ${b}, ${c}`, answer: String(c), wrongs: ints(c, [b, a, a + b, c + 1]), ar: `أكمل: (${a} + ${b}) + ${c} = ${a} + (${b} + ___)`, en: `Complete: (${a} + ${b}) + ${c} = ${a} + (${b} + ___)` };
});

const relatedFacts = (id: string, grade: number) => T(id, /^الحقائق المترابطه$/, [grade, grade], ({ rng, diff, figures }) => {
  // a fact triangle with one empty corner: addition in Grade 1, multiplication in Grade 3
  if (figures && rng() < FACT_TRIANGLE_FIGURE_P) return factTriangleDraft(rng, diff, grade === 1 ? 'add' : 'mul');
  if (grade === 1) {
    const a = int(rng, 2, 9), b = int(rng, 2, 9), s = a + b, k = pick(rng, [0, 1, 2, 3]);
    if (k === 2) return { eq: `${a}, ${b}, ${s}`, answer: String(a), wrongs: ints(a, [b, s, a + 1, a - 1]), ar: `مثلث الحقائق فيه الأعداد ${a} و ${b} و ${s}. ما ناتج ${s} − ${b}؟`, en: `A fact triangle holds ${a}, ${b} and ${s}. What is ${s} − ${b}?` };
    if (k === 3) return { eq: `${s}, ${a}`, answer: String(b), wrongs: ints(b, [a, s, b + 1, b - 1]), ar: `ما العدد المفقود في حقيقة الطرح: ${s} − ___ = ${a}؟`, en: `What is the missing number in the subtraction fact ${s} − ___ = ${a}?` };
    return k === 0 ? { eq: `${a}, ${b}, ${s}`, answer: String(b), wrongs: ints(b, [a, s, b + 1, b - 1]), ar: `إذا كان ${a} + ${b} = ${s} فإن ${s} − ${a} = ___`, en: `If ${a} + ${b} = ${s} then ${s} − ${a} = ___` } : { eq: `${s}, ${a}, ${b}`, answer: String(s), wrongs: ints(s, [a, b, s + 1, s - 1]), ar: `إذا كان ${s} − ${a} = ${b} فإن ${b} + ${a} = ___`, en: `If ${s} − ${a} = ${b} then ${b} + ${a} = ___` }; }
  const a = int(rng, 2, 9), b = int(rng, 2, 9), p = a * b, k = pick(rng, [0, 1, 2, 3]);
  if (k === 2) return { eq: `${a}, ${b}, ${p}`, answer: String(a), wrongs: ints(a, [b, p, a + 1, a - 1]), ar: `مثلث الحقائق فيه الأعداد ${a} و ${b} و ${p}. ما ناتج ${p} ÷ ${b}؟`, en: `A fact triangle holds ${a}, ${b} and ${p}. What is ${p} ÷ ${b}?` };
  if (k === 3) return { eq: `${b}, ${p}`, answer: String(a), wrongs: ints(a, [b, p, a + 1, p - b]), ar: `ما العدد المفقود في حقيقة الضرب: ___ × ${b} = ${p}؟`, en: `What is the missing number in the multiplication fact ___ × ${b} = ${p}?` };
  return k === 0 ? { eq: `${a}, ${b}, ${p}`, answer: String(b), wrongs: ints(b, [a, p, b + 1, b - 1]), ar: `إذا كان ${a} × ${b} = ${p} فإن ${p} ÷ ${a} = ___`, en: `If ${a} × ${b} = ${p} then ${p} ÷ ${a} = ___` } : { eq: `${p}, ${a}, ${b}`, answer: String(p), wrongs: ints(p, [a + b, a, b, p + a]), ar: `إذا كان ${p} ÷ ${a} = ${b} فإن ${b} × ${a} = ___`, en: `If ${p} ÷ ${a} = ${b} then ${b} × ${a} = ___` };
});

const missingNumber = T('missing_number', /^العدد المفقود$/, [1, 1], ({ rng, diff }) => {
  // within 20, as the book's addition and subtraction units are
  const a = int(rng, 1, span(diff, 9, 12, 15)), b = int(rng, 1, Math.min(span(diff, 9, 12, 15), 20 - a)), s = a + b, k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 4) {
    // a story: some balls, then b more, and we know how many there are now
    const c = int(rng, 3, Math.min(9, 20 - a)), t = a + c;
    return { eq: `${c}, ${t}`, answer: String(a), wrongs: ints(a, [t + c, c, t, a + 1]), ar: `كان مع سلمى بعض الكرات، فأعطتها أمها ${c} كرات أخرى فأصبح عدد كراتها ${t}. كم كرة كانت معها؟`, en: `Salma had some balls. Her mother gave her ${c} more and now she has ${t}. How many balls did she have at first?` };
  }
  if (k === 0) return { eq: `${a}, ${s}`, answer: String(b), wrongs: ints(b, [a, s, b + 1, b - 1]), ar: `${a} + ___ = ${s}`, en: `${a} + ___ = ${s}` };
  if (k === 1) return { eq: `${b}, ${s}`, answer: String(a), wrongs: ints(a, [b, s, a + 1, a - 1]), ar: `___ + ${b} = ${s}`, en: `___ + ${b} = ${s}` };
  if (k === 2) return { eq: `${s}, ${b}`, answer: String(a), wrongs: ints(a, [b, s, a + 1, a - 1]), ar: `أكمل جملة الطرح: ${s} − ___ = ${b}`, en: `${s} − ___ = ${b}` };
  return { eq: `${a}, ${b}`, answer: String(s), wrongs: ints(s, [a, b, s + 1, s - 1]), ar: `أكمل جملة الطرح: ___ − ${b} = ${a}`, en: `___ − ${b} = ${a}` };
});

const mentalG1 = (id: string, match: RegExp, add: boolean) => T(id, match, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 3) {
    // a two-digit number and a one-digit number, with no regrouping to do in the head
    const t = int(rng, 1, 9), o = add ? int(rng, 0, 7) : int(rng, 2, 9), x = add ? int(rng, 1, 9 - o) : int(rng, 1, o), n = t * 10 + o, r = add ? n + x : n - x;
    return { eq: `${n}, ${x}`, answer: String(r), wrongs: ints(r, [add ? r + 10 : r - 10, add ? n - x : n + x, r + 1, r - 1]), ar: `ما ناتج ${n} ${add ? '+' : '−'} ${x} ذهنيًا؟`, en: `Work out ${n} ${add ? '+' : '−'} ${x} in your head.` };
  }
  if (k === 4) {
    // tens in a money story; both amounts stay at 11 qirsh or more so «قرشًا» is right
    const tens = int(rng, 2, 4) * 10, n = add ? int(rng, 11, 99 - tens) : int(rng, tens + 11, 99), r = add ? n + tens : n - tens;
    return { eq: `${n}, ${tens}`, answer: String(r), wrongs: ints(r, [add ? n - tens : n + tens, add ? r + 10 : r - 10, add ? n + tens / 10 : n - tens / 10, r + 1]), ar: add ? `مع رامي ${n} قرشًا، وأعطاه والده ${tens} قرشًا. كم قرشًا أصبح معه؟` : `مع رامي ${n} قرشًا، أنفق منها ${tens} قرشًا. كم قرشًا بقي معه؟`, en: add ? `Rami has ${n} qirsh and his father gives him ${tens} qirsh. How many qirsh does he have now?` : `Rami has ${n} qirsh and spends ${tens} qirsh. How many qirsh are left?` };
  }
  const n = add ? int(rng, 1, 79) : int(rng, 21, 99);
  const d = k === 2 ? 20 : 10;
  const r = add ? n + (k === 2 ? 20 : 10) : n - (k === 2 ? 20 : 10);
  if (k === 0 || k === 2) return { eq: `${n}, ${d}`, answer: String(r), wrongs: ints(r, [add ? r + 10 : r - 10, add ? n + 1 : n - 1, r + 1, r - 1]), ar: `${n} ${add ? '+' : '−'} ${d} = ___`, en: `${n} ${add ? '+' : '−'} ${d} = ___` };
  // a two-digit number and 9 (the objective's «عدد من منزلتين مع عدد من منزلة واحدة»): it once drew «8 + 9»
  const m = add ? int(rng, 10, 70) : int(rng, 21, 99), r9 = add ? m + 9 : m - 9;
  return { eq: `${m}, 9`, answer: String(r9), wrongs: ints(r9, [add ? m + 10 : m - 10, add ? m + 8 : m - 8, r9 + 2, r9 - 2]), ar: `${m} ${add ? '+' : '−'} 9 = ___ (فكّر: ${add ? 'أضف 10 ثم انقص 1' : 'انقص 10 ثم أضف 1'})`, en: `${m} ${add ? '+' : '−'} 9 = ___ (think: ${add ? 'add 10 then take away 1' : 'take away 10 then add 1'})` };
});

// Grade 1 lessons that used to fall through to generic one-digit drills: a
// «جمع العشرات» quiz asked «3 + ؟ = 4» and nothing about tens (swept
// 2026-11-13). Each is about its own lesson's skill, within its own numbers.

/** «برتقالة واحدة / برتقالتان / 5 برتقالات / 12 برتقالةً» */
const oranges = (n: number) => (n === 1 ? 'برتقالة واحدة' : n === 2 ? 'برتقالتان' : `${n} ${tamyiz(n, 'برتقالات', 'برتقالةً', 'برتقالة')}`);

/** Wrong options a Grade 1 child could meet: none past 99. */
const g1 = (ans: number, cands: number[]) => ints(ans, cands.filter(v => v <= 99));

/**
 * Whole tens: «30 + 40», never past 90. Also counted as tens, «3 عشرات + 4 عشرات»
 * (from main's version of this generator, merged 2026-11-14), counts of 3 or more:
 * «1 عشرات / 2 عشرات» is not Arabic.
 */
const tensG1 = (id: string, match: RegExp, add: boolean) => T(id, match, [1, 1], ({ rng, word }) => {
  const a = add ? int(rng, 1, 8) : int(rng, 2, 9), b = add ? int(rng, 1, 9 - a) : int(rng, 1, a - 1);
  const A = a * 10, B = b * 10, r = add ? A + B : A - B, op = add ? '+' : '−', k = word ? 2 : pick(rng, [0, 1, 2, 3, 4]);
  if (k === 4) {
    let c = 0, d = 0;
    do { c = int(rng, 3, 9); d = int(rng, 3, 9); } while (add ? c + d > 9 : c <= d);
    const e = add ? c + d : c - d;
    return { eq: `${c}t ${op} ${d}t`, answer: String(e), wrongs: g1(e, [add ? c - d : c + d, e + 1, e - 1, e * 10]), ar: `${c} عشرات ${op} ${d} عشرات = ___ عشرات`, en: `${c} tens ${op} ${d} tens = ___ tens` };
  }
  const near = [add ? A - B : A + B, r + 10, r - 10, add ? a + b : a - b, r - 20];
  if (k === 1) return { eq: `${A} ${op} ${B}`, answer: String(r), wrongs: g1(r, near), ar: `إذا كان ${a} ${op} ${b} = ${add ? a + b : a - b}، فما ناتج ${A} ${op} ${B}؟`, en: `If ${a} ${op} ${b} = ${add ? a + b : a - b}, what is ${A} ${op} ${B}?` };
  if (k === 2) return { eq: `${A} ${op} ${B}`, answer: String(r), wrongs: g1(r, near), word: true, ar: add ? `في علبة ${pens(A)}، فأضاف إليها المعلم ${pens(B)}. كم قلمًا أصبح في العلبة؟` : `في علبة ${pens(A)}، فأخذ الطلبة منها ${pens(B)}. كم قلمًا بقي في العلبة؟`, en: add ? `A box has ${A} pencils and the teacher puts in ${B} more. How many pencils are in the box now?` : `A box has ${A} pencils and the students take ${B} of them. How many pencils are left?` };
  if (k === 3) return { eq: `${A}, ${r}`, answer: String(B), wrongs: g1(B, [b, r, B + 10, B - 10]), ar: `${A} ${op} ___ = ${r}`, en: `${A} ${op} ___ = ${r}` };
  return { eq: `${A} ${op} ${B}`, answer: String(r), wrongs: g1(r, near), ar: `${A} ${op} ${B} = ___`, en: `${A} ${op} ${B} = ___` };
});

/** Two two-digit numbers, no regrouping: the ones and the tens each stay within 9. */
const twoDigitG1 = (id: string, match: RegExp, add: boolean) => T(id, match, [1, 1], ({ rng, word }) => {
  let t1: number, o1: number, t2: number, o2: number;
  if (add) { t1 = int(rng, 1, 8); t2 = int(rng, 1, 9 - t1); o1 = int(rng, 0, 8); o2 = int(rng, o1 === 0 ? 1 : 0, 9 - o1); }
  else { t1 = int(rng, 2, 9); t2 = int(rng, 1, t1 - 1); o1 = int(rng, 1, 9); o2 = int(rng, 0, o1); }
  const x = t1 * 10 + o1, y = t2 * 10 + o2, r = add ? x + y : x - y, op = add ? '+' : '−', k = word ? 2 : pick(rng, [0, 1, 2, 3, 4]);
  // From main's version of this generator (merged 2026-11-14): the tens of the result, column by column.
  if (k === 4) { const t = Math.floor(r / 10); return { eq: `tens ${x} ${op} ${y}`, answer: String(t), wrongs: g1(t, [r % 10, t1, t + 1, t - 1, t + 2]), ar: `${add ? 'اجمع' : 'اطرح'} الآحاد ثم العشرات: ${x} ${op} ${y}. كم عشرة في الناتج؟`, en: `${add ? 'Add' : 'Subtract'} the ones, then the tens: ${x} ${op} ${y}. How many tens are in the answer?` }; }
  const near = [add ? x - y : x + y, r + 10, r - 10, r + 1, r - 1, r - 2];
  if (k === 1) { const o = add ? o1 + o2 : o1 - o2; return { eq: `${x} ${op} ${y}`, answer: String(o), wrongs: g1(o, [o1, o2, add ? t1 + t2 : t1 - t2, o + 1, o + 2]), ar: `ما رقم الآحاد في ناتج ${x} ${op} ${y}؟`, en: `What is the ones digit of ${x} ${op} ${y}?` }; }
  if (k === 2) return { eq: `${x} ${op} ${y}`, answer: String(r), wrongs: g1(r, near), word: true, ar: add ? `مع سلمى ${qirsh(x)}، وأعطتها جدّتها ${qirsh(y)}. كم قرشًا أصبح معها؟` : `مع رامي ${qirsh(x)}، دفع منها ${qirsh(y)} ثمنَ دفتر. كم قرشًا بقي معه؟`, en: add ? `Salma has ${x} qirsh and her grandmother gives her ${y} qirsh. How many qirsh does she have now?` : `Rami has ${x} qirsh and buys a notebook for ${y} qirsh. How many qirsh are left?` };
  if (k === 3) return { eq: `${x}, ${r}`, answer: String(y), wrongs: g1(y, [x, r, y + 10, y - 10, y + 1]), ar: `${x} ${op} ___ = ${r}`, en: `${x} ${op} ___ = ${r}` };
  return { eq: `${x} ${op} ${y}`, answer: String(r), wrongs: g1(r, near), ar: `${x} ${op} ${y} = ___`, en: `${x} ${op} ${y} = ___` };
});

/** Subtraction read off a double: 2n − n = n. */
const subDoubles = T('sub_doubles_g1', /^الطرح باستعمال الضعف$/, [1, 1], ({ rng, word }) => {
  const n = int(rng, word ? 3 : 2, 9), d = 2 * n, k = word ? 3 : pick(rng, [0, 1, 2, 3]);
  const wr = ints(n, [d, n + 1, n - 1, d + n]);
  if (k === 1) return { eq: `${d} − ${n}`, answer: String(n), wrongs: wr, ar: `${d} − ${n} = ___ (فكّر: ${n} + ${n} = ${d})`, en: `${d} − ${n} = ___ (think: ${n} + ${n} = ${d})` };
  if (k === 2) return { eq: `${d}, ${n}`, answer: String(n), wrongs: wr, ar: `${d} − ___ = ${n}`, en: `${d} − ___ = ${n}` };
  // 3 or more given away, so the object reads «3 كرات», never the nominative «كرتان»
  if (k === 3 && n >= 3) return { eq: `${d} − ${n}`, answer: String(n), wrongs: wr, word: true, ar: `مع ليلى ${balls(d)}، أعطت أختها ${balls(n)}. كم كرة بقيت معها؟`, en: `Layla has ${d} balls and gives her sister ${n}. How many balls does she have left?` };
  return { eq: `${d} − ${n}`, answer: String(n), wrongs: wr, ar: `إذا كان ${n} + ${n} = ${d}، فما ناتج ${d} − ${n}؟`, en: `If ${n} + ${n} = ${d}, what is ${d} − ${n}?` };
});

/** A teen minus a one-digit number that crosses ten: 13 − 5 = 13 − 3 − 2. */
const subMakeTen = T('sub_make_ten_g1', /^الطرح بايجاد عشره$/, [1, 1], ({ rng, diff, word, figures }) => {
  if (figures && rng() < COUNTERS_FIGURE_P) return countersFigureDraft(rng, diff, 'crossed_left');
  const o = int(rng, 1, 8), x = 10 + o, y = int(rng, Math.max(o + 1, word ? 3 : 0), 9), r = x - y, rest = y - o, k = word ? 3 : pick(rng, [0, 1, 2, 3]);
  if (k === 1) return { eq: `${x} − ${y}`, answer: String(rest), wrongs: g1(rest, [o, y, r, rest + 1]), ar: `لإيجاد ${x} − ${y}: نطرح ${o} أولًا لنصل إلى 10، ثم نطرح ___`, en: `To find ${x} − ${y}: take away ${o} first to reach 10, then take away ___` };
  if (k === 2) return { eq: `${x} − ${y}`, answer: String(rest), wrongs: g1(rest, [o, y, r, rest + 1]), ar: `أكمل: ${x} − ${y} = 10 − ___`, en: `Complete: ${x} − ${y} = 10 − ___` };
  // 3 or more eaten, so the count is a digit a child reads, not the word «برتقالتان»
  if (k === 3 && y >= 3) return { eq: `${x} − ${y}`, answer: String(r), wrongs: g1(r, [r + 1, r - 1, r + 10, rest]), word: true, ar: `في سلة ${oranges(x)}، أُكلت منها ${oranges(y)}. كم برتقالةً بقيت في السلة؟`, en: `A basket has ${x} oranges and the family eats ${y}. How many oranges are left?` };
  return { eq: `${x} − ${y}`, answer: String(r), wrongs: g1(r, [r + 1, r - 1, r + 10, rest]), ar: `ما ناتج ${x} − ${y}؟`, en: `What is ${x} − ${y}?` };
});

/** Adding past ten by first making ten: 8 + 5 = 8 + 2 + 3. */
const addMakeTen = T('add_make_ten_g1', /^الجمع بالاكمال الي العشره$/, [1, 1], ({ rng, diff, word, figures }) => {
  if (figures && rng() < COUNTERS_FIGURE_P) return countersFigureDraft(rng, diff, 'two_groups_total');
  const a = int(rng, 6, 9), b = int(rng, Math.max(11 - a, word ? 3 : 0), 9), s = a + b, need = 10 - a, rest = b - need, k = word ? 4 : pick(rng, [0, 1, 2, 3, 4]);
  // 3 or more added, so the count reads «3 برتقالات», never the word «برتقالتان»
  if (k === 4 && b >= 3) return { eq: `${a} + ${b}`, answer: String(s), wrongs: g1(s, [s + 1, s - 1, s + 10, rest]), word: true, ar: `في سلة ${oranges(a)}، ووُضعت فيها ${oranges(b)} أخرى. كم برتقالةً أصبحت في السلة؟`, en: `A basket has ${a} oranges and ${b} more are put in. How many oranges are in the basket now?` };
  if (k === 1) return { eq: `${a} + ${b}`, answer: String(rest), wrongs: g1(rest, [need, b, s, rest + 1]), ar: `لإيجاد ${a} + ${b}: نأخذ ${need} من ${b} لنكمل ${a} إلى 10، فيبقى ___`, en: `To find ${a} + ${b}: take ${need} from ${b} to make ${a} up to 10, which leaves ___` };
  if (k === 2) return { eq: `${a} + ${b}`, answer: String(rest), wrongs: g1(rest, [need, b, s, rest + 1]), ar: `أكمل: ${a} + ${b} = 10 + ___`, en: `Complete: ${a} + ${b} = 10 + ___` };
  if (k === 3) return { eq: `${a}`, answer: String(need), wrongs: g1(need, [a, 10, need + 1, need - 1]), ar: `${a} + ___ = 10`, en: `${a} + ___ = 10` };
  return { eq: `${a} + ${b}`, answer: String(s), wrongs: g1(s, [s + 1, s - 1, s + 10, rest]), ar: `ما ناتج ${a} + ${b}؟`, en: `What is ${a} + ${b}?` };
});

/** Three one-digit addends, the total within 20. */
const addThree = T('add_three_g1', /^جمع ثلاثه اعداد$/, [1, 1], ({ rng, word }) => {
  const lo = word ? 3 : 1, a = int(rng, lo, 7), b = int(rng, lo, 7), c = int(rng, lo, Math.min(7, 18 - a - b)), s = a + b + c, k = word ? 2 : pick(rng, [0, 1, 2, 3]);
  const near = [s + 1, s - 1, a + b, b + c, s + 10];
  if (k === 1) { const x = int(rng, 1, 9), y = 10 - x, m = int(rng, 1, 9), t = 10 + m; return { eq: `${x} + ${m} + ${y}`, answer: String(t), wrongs: g1(t, [t + 1, t - 1, x + m, m + y]), ar: `ابدأ بالعددين اللذين مجموعهما 10: ${x} + ${m} + ${y} = ___`, en: `Start with the two numbers that make 10: ${x} + ${m} + ${y} = ___` }; }
  // 3 or more each, so every count is a digit a child reads («3 كرات»), never a word («كرتان»)
  if (k === 2 && Math.min(a, b, c) >= 3) return { eq: `${a} + ${b} + ${c}`, answer: String(s), wrongs: g1(s, near), word: true, ar: `مع سامي ${balls(a)}، ومع علي ${balls(b)}، ومع هيا ${balls(c)}. كم كرة معهم جميعًا؟`, en: `Sami has ${a} balls, Ali has ${b} and Haya has ${c}. How many balls do they have altogether?` };
  if (k === 3) return { eq: `${a} + ${b}, ${s}`, answer: String(c), wrongs: g1(c, [s, a, b, c + 1]), ar: `${a} + ${b} + ___ = ${s}`, en: `${a} + ${b} + ___ = ${s}` };
  return { eq: `${a} + ${b} + ${c}`, answer: String(s), wrongs: g1(s, near), ar: `${a} + ${b} + ${c} = ___`, en: `${a} + ${b} + ${c} = ___` };
});

// ─── shapes ─────────────────────────────────────────────────────────────────

/**
 * Everyday things and the solid each looks like; two or more per solid (second pass, 2026-11-15).
 * No thing may carry its solid's name («كرة القدم», «مكعب الثلج», «مخروط المرور» gave the answer away).
 */
const SOLIDS: Array<[string, string]> = [
  ['البرتقالة', 'كرة'], ['حبة الكرز', 'كرة'],
  ['حجر النرد', 'مكعب'], ['صندوق الهدايا المربع', 'مكعب'],
  ['علبة المعلبات', 'أسطوانة'], ['الطبل', 'أسطوانة'], ['علبة الحليب المعدنية', 'أسطوانة'],
  ['قبعة الحفلات المدببة', 'مخروط'], ['قمع المثلجات', 'مخروط'], ['قمع المرور', 'مخروط'],
  ['علبة الأحذية', 'متوازي مستطيلات'], ['الكتاب', 'متوازي مستطيلات'], ['علبة المناديل', 'متوازي مستطيلات'],
];
const solidNames = [...new Set(SOLIDS.map(s => s[1]))];
const solids = T('solid_names', /^المجسمات$/, [1, 2], ({ rng }) => {
  if (rng() < 0.35) {
    // the other way round: which of these things looks like the named solid
    const name = pick(rng, solidNames);
    const obj = pick(rng, SOLIDS.filter(s => s[1] === name))[0];
    const wrongs = shuffle(rng, solidNames.filter(n => n !== name)).slice(0, 3).map(n => pick(rng, SOLIDS.filter(s => s[1] === n))[0]);
    return { eq: name, answer: obj, wrongs, ar: `أي هذه الأشياء يشبه ${name === 'كرة' ? 'الكرة' : name === 'متوازي مستطيلات' ? 'متوازي المستطيلات' : `ال${name}`}؟`, en: `Which of these things looks like this solid: ${name} (Arabic)?` };
  }
  const [obj, name] = pick(rng, SOLIDS);
  return { eq: obj, answer: name, wrongs: others(rng, name, solidNames), ar: `أي مجسم يشبه ${obj}؟`, en: `Which solid does this look like: ${obj} (Arabic)?` };
});

const PLANE: Array<[string, number]> = [['المثلث', 3], ['المربع', 4], ['المستطيل', 4], ['الخماسي المنتظم', 5], ['السداسي المنتظم', 6]];
/** Grade 1 names only these (book unit 8); the pentagon and hexagon are later. */
const PLANE_G1: Array<[string, number]> = [['المثلث', 3], ['المربع', 4], ['المستطيل', 4]];
const G1_SHAPE_NAMES = ['المثلث', 'المربع', 'المستطيل', 'الدائرة'];
/**
 * Things in a classroom and a home, and the flat shape each looks like. No thing may carry its shape's name:
 * «قطعة الجبنة المثلثة» and «بلاطة الأرض المربعة» gave the answer away (Grade 1 review, 2026-11-20), as
 * «كرة القدم» did for the solids.
 */
const LOOKS_LIKE: Array<[string, string, string]> = [
  ['باب الصف', 'المستطيل', 'the classroom door'], ['السبورة', 'المستطيل', 'the board'], ['الدفتر', 'المستطيل', 'an exercise book'],
  ['ساعة الحائط', 'الدائرة', 'the wall clock'], ['عجلة الدراجة', 'الدائرة', 'a bicycle wheel'], ['الصحن', 'الدائرة', 'a plate'],
  ['قطعة البيتزا', 'المثلث', 'a slice of pizza'], ['شماعة الملابس', 'المثلث', 'a coat hanger'], ['إشارة التحذير المرورية', 'المثلث', 'a warning road sign'],
  ['لوحة الشطرنج', 'المربع', 'a chessboard'], ['وجه حجر النرد', 'المربع', 'a face of a dice'],
];
const planeShapes = (id: string, match: RegExp, grades: [number, number]) => T(id, match, grades, ({ rng, grade }) => {
  if (grade === 1 && id === 'plane_shapes') {
    // «الأشكال المستوية» names the shapes; counting sides and vertices is the next lesson
    const kn = pick(rng, [0, 1, 2, 2]);
    if (kn === 0) return { eq: '3', answer: 'المثلث', wrongs: ['المربع', 'المستطيل', 'الدائرة'], ar: 'أي شكل له 3 أضلاع و 3 رؤوس؟', en: 'Which shape has 3 sides and 3 vertices?' };
    if (kn === 1) return { eq: '0', answer: 'الدائرة', wrongs: ['المثلث', 'المربع', 'المستطيل'], ar: 'أي شكل ليس له أضلاع ولا رؤوس؟', en: 'Which shape has no sides and no vertices?' };
    const [thing, shape, thingEn] = pick(rng, LOOKS_LIKE);
    return { eq: thing, answer: shape, wrongs: G1_SHAPE_NAMES.filter(x => x !== shape), ar: `أي شكل يشبه ${thing}؟`, en: `Which shape does ${thingEn} look like?` };
  }
  if (grade === 1) {
    const k1 = pick(rng, [0, 1, 2, 3, 4, 5, 6]);
    // added 2026-11-20: the lesson held 8 questions and could not fill a ten-question quiz
    if (k1 === 4) {
      // the sides of two shapes together
      const [[a, ca], [b, cb]] = shuffle(rng, PLANE_G1).slice(0, 2) as [[string, number], [string, number]], t = ca + cb;
      return { eq: `${ca} + ${cb}`, answer: String(t), wrongs: ints(t, [t + 1, t - 1, ca, cb, 2 * ca]), ar: `كم ضلعًا ${li(a)} و${li(b)} معًا؟`, en: `How many sides do the ${a} and the ${b} have together?` };
    }
    if (k1 === 5) {
      // which of two shapes has more sides: the triangle against a four-sided one
      const four = pick(rng, ['المربع', 'المستطيل']), first = rng() < 0.5;
      return { eq: `3 < 4`, answer: four, wrongs: ['المثلث', 'الدائرة', 'كلاهما'], ar: `أيّ الشكلين له أضلاع أكثر: ${first ? `المثلث أم ${four}` : `${four} أم المثلث`}؟`, en: `Which has more sides: the triangle or the ${four}?` };
    }
    if (k1 === 6) return { eq: '4 =', answer: 'المربع', wrongs: ['المثلث', 'المستطيل', 'الدائرة'], ar: 'أي شكل له 4 أضلاع متساوية في الطول؟', en: 'Which shape has 4 sides of equal length?' };
    if (k1 === 2) return { eq: '3', answer: 'المثلث', wrongs: ['المربع', 'المستطيل', 'الدائرة'], ar: 'أي شكل له 3 أضلاع و 3 رؤوس؟', en: 'Which shape has 3 sides and 3 vertices?' };
    if (k1 === 3) return { eq: '0', answer: 'الدائرة', wrongs: ['المثلث', 'المربع', 'المستطيل'], ar: 'أي شكل ليس له أضلاع ولا رؤوس؟', en: 'Which shape has no sides and no vertices?' };
    const [nm1, c1] = pick(rng, PLANE_G1);
    return k1 === 0
      ? { eq: nm1, answer: String(c1), wrongs: ints(c1, [c1 + 1, c1 - 1, c1 + 2, 2 * c1]), ar: `كم ضلعًا ${li(nm1)}؟`, en: `How many sides does the ${nm1} have?` }
      : { eq: nm1, answer: String(c1), wrongs: ints(c1, [c1 + 1, c1 - 1, c1 + 2, 2 * c1]), ar: `كم رأسًا ${li(nm1)}؟`, en: `How many vertices does the ${nm1} have?` };
  }
  const k = pick(rng, [0, 1, 2]);
  const [name, n] = pick(rng, PLANE);
  if (k === 0) return { eq: name, answer: String(n), wrongs: ints(n, [n + 1, n - 1, n + 2, 2 * n]), ar: `كم ضلعًا ${li(name)}؟`, en: `How many sides does the ${name} have?` };
  if (k === 1) return { eq: name, answer: String(n), wrongs: ints(n, [n + 1, n - 1, n + 2, 2 * n]), ar: `كم رأسًا ${li(name)}؟`, en: `How many vertices does the ${name} have?` };
  const uniq = PLANE.filter(([, c]) => c !== 4);
  const [nm, c] = pick(rng, uniq);
  return { eq: `${c}`, answer: nm, wrongs: others(rng, nm, [...uniq.map(u => u[0]), 'المربع']), ar: `أي شكل له ${c} أضلاع و ${c} رؤوس؟`, en: `Which shape has ${c} sides and ${c} vertices?` };
});

const SOLID_FEV: Array<[string, number, number, number]> = [['المكعب', 6, 12, 8], ['متوازي المستطيلات', 6, 12, 8], ['المنشور الثلاثي', 5, 9, 6], ['الهرم الرباعي', 5, 8, 5], ['الهرم الثلاثي', 4, 6, 4]];
const solidParts = T('solid_parts', /^الاحرف والاوجه والرؤوس$/, [2, 2], ({ rng }) => {
  const [name, f, e, v] = pick(rng, SOLID_FEV), k = pick(rng, [0, 1, 2]);
  const [val, ar, en] = k === 0 ? [f, 'وجهًا', 'faces'] : k === 1 ? [e, 'حرفًا', 'edges'] : [v, 'رأسًا', 'vertices'];
  return { eq: name, answer: String(val), wrongs: ints(val, [val + 1, val - 1, val + 2, val * 2, f + e + v]), ar: `كم ${ar} ${li(name)}؟`, en: `How many ${en} does the ${name} have?` };
});

const SHAPES3 = ['◯', '△', '□', '◇'];
const SHAPES_AR: Record<string, string> = { '◯': 'دائرة', '△': 'مثلث', '□': 'مربع', '◇': 'معين' };
const geoPattern = T('geo_pattern', /^الانماط الهندسيه$/, [1, 4], ({ rng, grade, diff }) => {
  const k = pick(rng, [0, 1, 2]);
  if (grade <= 2) {
    const len = pick(rng, [2, 3]), unit = shuffle(rng, SHAPES3).slice(0, len);
    const NAMES = ' (دائرة = circle, مثلث = triangle, مربع = square, معين = diamond)';
    if (k === 1) {
      // the unit of the pattern: how many shapes before it repeats
      const shown = Array.from({ length: len * 3 }, (_, i) => unit[i % len]!);
      return { eq: shown.join(' '), answer: String(len), wrongs: ints(len, [len * 3, len + 1, len - 1, len * 2]), ar: `كم شكلًا في وحدة النمط: ${shown.join(' ')}؟`, en: `How many shapes are in the repeating unit of the pattern ${shown.join(' ')}?` };
    }
    const shown = Array.from({ length: len * 2 + 1 }, (_, i) => unit[i % len]!);
    if (k === 2) {
      // a position beyond the part shown, found from the unit
      const pos = int(rng, len * 2 + 3, 12), at = unit[(pos - 1) % len]!;
      return { eq: shown.join(' '), answer: SHAPES_AR[at]!, wrongs: SHAPES3.filter(s => s !== at).map(s => SHAPES_AR[s]!), ar: `يستمر النمط: ${shown.join(' ')} … ما الشكل رقم ${pos} فيه؟`, en: `The pattern ${shown.join(' ')} … keeps going. Which shape is number ${pos}?${NAMES}` };
    }
    const next = unit[(len * 2 + 1) % len]!;
    return { eq: shown.join(' '), answer: SHAPES_AR[next]!, wrongs: SHAPES3.filter(s => s !== next).map(s => SHAPES_AR[s]!), ar: `ما الشكل التالي في النمط: ${shown.join(' ')} ___ ؟`, en: `What shape comes next in the pattern ${shown.join(' ')} ___ ? (name it: دائرة = circle, مثلث = triangle, مربع = square, معين = diamond)` };
  }
  const first = int(rng, 3, 6), d = int(rng, 2, span(diff, 3, 4, 6)), n = int(rng, 5, 7), kind = pick(rng, [0, 1, 2]);
  if (kind === 1) {
    // the table of a growing pattern with one output missing
    const outs = [1, 2, 3, 4, 5].map(i => first + (i - 1) * d), gap = int(rng, 1, 3), ans = outs[gap]!;
    const cells = outs.map((v, i) => `${i + 1} ← ${i === gap ? '___' : v}`);
    return { eq: outs.join(', '), answer: String(ans), wrongs: ints(ans, [ans + d, ans - d, ans + 1, outs[gap - 1]! + 1]), ar: `جدول المدخلات والمخرجات لنمط هندسي، المدخل رقم الشكل والمخرج عدد المربعات فيه: ${cells.join('، ')}. ما العدد المفقود في الجدول؟`, en: `Input–output table of a geometric pattern (input: figure number, output: number of squares in it): ${outs.map((v, i) => `${i + 1} → ${i === gap ? '___' : v}`).join(', ')}. What is the missing number in the table?` };
  }
  if (kind === 2) {
    // a square of squares: figure m is m rows of m, so it does not grow by the same amount each time
    const m = int(rng, 4, span(diff, 6, 8, 10)), sq = m * m;
    return { eq: `${m}`, answer: String(sq), wrongs: ints(sq, [4 * m, (m - 1) * (m - 1), 2 * m, sq + m, sq - 1]), ar: `في نمط من المربعات، الشكل 1 مربع واحد، والشكل 2 مربع كبير من 4 مربعات (2 × 2)، والشكل 3 مربع كبير من 9 مربعات (3 × 3). كم مربعًا صغيرًا في الشكل ${m}؟`, en: `In a pattern of squares, figure 1 is one square, figure 2 is a big square of 4 squares (2 × 2) and figure 3 a big square of 9 squares (3 × 3). How many small squares are in figure ${m}?` };
  }
  const t = [1, 2, 3].map(i => first + (i - 1) * d), ans = first + (n - 1) * d;
  const head = `في نمط من الأعواد، الشكل 1 فيه ${t[0]} أعواد والشكل 2 فيه ${t[1]} والشكل 3 فيه ${t[2]}.`;
  const headEn = `In a matchstick pattern, figure 1 has ${t[0]} sticks, figure 2 has ${t[1]} and figure 3 has ${t[2]}.`;
  if (k === 1) return { eq: t.join(', '), answer: String(d), wrongs: ints(d, [first, d + 1, d - 1, t[1]!]), ar: `${head} بكم عودًا يزيد كل شكل على الشكل الذي قبله؟`, en: `${headEn} By how many sticks does each figure grow?` };
  if (k === 2) { const m = int(rng, 5, 9), v = first + (m - 1) * d; return { eq: t.join(', '), answer: String(m), wrongs: ints(m, [m + 1, m - 1, Math.round(v / d), v - first]), ar: `${head} ما رقم الشكل الذي عدد أعواده ${v}؟`, en: `${headEn} Which figure has ${v} sticks?` }; }
  return { eq: t.join(', '), answer: String(ans), wrongs: ints(ans, [ans + d, ans - d, first * n, ans + 1]), ar: `${head} كم عودًا في الشكل ${n}؟`, en: `${headEn} How many sticks are in figure ${n}?` };
});

// ─── fractions ──────────────────────────────────────────────────────────────

const halfQuarter = (id: string, match: RegExp, name: 'نصف' | 'ربع') => T(id, match, [1, 1], ({ rng }) => {
  // no «ما العدد الذي نصفه …؟» (k 3): that is multiplication, which Grade 1 does not do
  // 4–6 added 2026-11-20: «الربع» held 8 questions and could not fill a ten-question quiz
  const d = name === 'نصف' ? 2 : 4, q = int(rng, 1, name === 'نصف' ? 10 : 5), n = d * q, k = pick(rng, name === 'نصف' ? [0, 0, 1, 2, 4, 5] : [0, 0, 1, 2, 4, 5, 6]);
  const nameEn = name === 'نصف' ? 'half' : 'a quarter';
  const parts = name === 'نصف' ? 'جزأين متطابقين' : '4 أجزاء متطابقة';
  if (k === 4) return { eq: `1/${d}`, answer: name, wrongs: [name === 'نصف' ? 'ربع' : 'نصف', 'الكل', 'ضعف'], ar: `قُسّمت كعكة إلى ${parts}. ماذا يسمّى كل جزء منها؟`, en: `A cake is cut into ${d} equal parts. What is each part called?` };
  if (k === 5) return { eq: `${d} − 1`, answer: String(d - 1), wrongs: ints(d - 1, [d, 1, d + 1, d - 2 || 3]), ar: `قُسّمت كعكة إلى ${parts}، وأُكل منها ${name} واحد. كم ${name === 'نصف' ? 'نصفًا' : 'ربعًا'} بقي؟`, en: `A cake is cut into ${d} equal parts and one ${name === 'نصف' ? 'half' : 'quarter'} is eaten. How many are left?` };
  if (k === 6) return { eq: '2/4 = 1/2', answer: '2', wrongs: ['4', '1', '3'], ar: 'كم ربعًا في النصف؟', en: 'How many quarters make a half?' };
  if (k === 2) {
    // a share of a few balls: 4–10 of them, so «كرات» is the right plural
    const qq = name === 'نصف' ? int(rng, 2, 5) : int(rng, 1, 2), m = d * qq;
    return { eq: `${m}`, answer: String(qq), wrongs: ints(qq, [m, m - qq, qq + 1, qq - 1]), ar: `مع سامي ${m} كرات، أعطى ${name}ها لأخيه. كم كرة أعطى أخاه؟`, en: `Sami has ${m} balls and gives ${nameEn} of them to his brother. How many balls does he give?` };
  }
  if (k === 3) return { eq: `${q}`, answer: String(n), wrongs: ints(n, [q, n + d, n - d, q + d]), ar: `ما العدد الذي ${name}ه ${q}؟`, en: `Which number has ${q} as its ${name === 'نصف' ? 'half' : 'quarter'}?` };
  if (k === 0) return { eq: `${n}`, answer: String(q), wrongs: ints(q, [n, q + 1, q - 1, n - q, 2 * q]), ar: `ما ${name} العدد ${n}؟`, en: `What is ${nameEn} of ${n}?` };
  return { eq: name, answer: String(d), wrongs: ints(d, [d + 1, d - 1, 2 * d, 3]), ar: `كم ${name === 'نصف' ? 'نصفًا' : 'ربعًا'} في الكل الواحد؟`, en: `How many ${name === 'نصف' ? 'halves' : 'quarters'} make one whole?` };
});
const PARTS: Array<[number, string]> = [[2, 'نصف'], [3, 'ثلث'], [4, 'ربع']];
/** Grade 1's unit 9 teaches the half and the quarter — no third. */
const PARTS_G1: Array<[number, string]> = [[2, 'نصف'], [4, 'ربع']];
/** «جزأين متطابقين» / «3 أجزاء متطابقة» */
const sameParts = (d: number) => (d === 2 ? 'جزأين متطابقين' : `${d} أجزاء متطابقة`);
/** [one, the one, two of them, English] — things a Grade 1 child cuts into equal parts. */
const WHOLES: Array<[string, string, string, string]> = [
  ['قطعة بيتزا', 'البيتزا', 'قطعتا بيتزا', 'pizza'], ['كعكة', 'الكعكة', 'كعكتان', 'cake'], ['تفاحة', 'التفاحة', 'تفاحتان', 'apple'],
];
const PART_EN: Record<string, string> = { 'نصف': 'half', 'ثلث': 'third', 'ربع': 'quarter' };
const equalParts = T('equal_parts', /^الاجزاء المتطابقه$/, [1, 1], ({ rng }) => {
  // 0 name a part, 1 parts left after some are eaten, 2 cubes in each part, 3 which of two parts is bigger, 4 how many parts from a part's name.
  const [d, name] = pick(rng, PARTS_G1), [one, the, two, en] = pick(rng, WHOLES), k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 1) {
    const e = int(rng, 1, d - 1), eaten = e === 1 ? 'جزء واحد' : e === 2 ? 'جزآن' : `${e} أجزاء`;
    return { eq: `${d}, ${e}`, answer: String(d - e), wrongs: ints(d - e, [d, d + e, e === d - e ? d + 1 : e, 2 * d]), ar: `قُسّمت ${one} إلى ${sameParts(d)}، وأُكل منها ${eaten}. كم جزءًا بقي؟`, en: `A ${en} is cut into ${d} equal parts and ${e} of them ${e === 1 ? 'is' : 'are'} eaten. How many parts are left?` };
  }
  if (k === 2) {
    const q = int(rng, 2, 3), n = d * q;
    return { eq: `${n}, ${d}`, answer: String(q), wrongs: ints(q, [n, n - d, q + 1, q - 1, d]), ar: `قطار مكعبات عددها ${n} قُسّم إلى ${sameParts(d)}. كم مكعبًا في كل جزء؟`, en: `A train of ${n} cubes is split into ${d} equal parts. How many cubes are in each part?` };
  }
  if (k === 3) {
    // the fewer the parts, the bigger each one
    const pair = shuffle(rng, PARTS_G1), [d1, n1] = pair[0]!, [d2, n2] = pair[1]!, big = rng() < 0.5;
    const ans = `ال${(big ? d1 < d2 : d1 > d2) ? n1 : n2}`;
    return { eq: `${d1}, ${d2}`, answer: ans, wrongs: [ans === `ال${n1}` ? `ال${n2}` : `ال${n1}`, 'متساويان', 'الكل'], ar: `${two} متساويتان، قُسّمت الأولى إلى ${sameParts(d1)} والثانية إلى ${sameParts(d2)}. أيّ الجزأين ${big ? 'أكبر' : 'أصغر'}: ال${n1} أم ال${n2}؟`, en: `Two equal ${en}s: the first is cut into ${d1} equal parts and the second into ${d2}. Which part is ${big ? 'bigger' : 'smaller'}: a ${PART_EN[n1]} or a ${PART_EN[n2]}? (نصف = half, ثلث = third, ربع = quarter)` };
  }
  if (k === 4) return { eq: name, answer: String(d), wrongs: ints(d, [d + 1, d - 1, 2 * d, d + 2]), ar: `قُسّمت ${one} إلى أجزاء متطابقة، كل جزء منها ${name} ${the}. كم جزءًا فيها؟`, en: `A ${en} is cut into equal parts, and each part is a ${PART_EN[name]} of the ${en}. How many parts are there?` };
  return { eq: `${d}`, answer: name, wrongs: [...PARTS_G1.map(p => p[1]).filter(x => x !== name), 'كل', 'ضعف'], ar: `قُسّمت ${one} إلى ${sameParts(d)}. ماذا يسمّى كل جزء منها؟`, en: `A ${en} is cut into ${d} equal parts. What is each part called? (نصف = half, ثلث = third, ربع = quarter)` };
});
const fractionOfSetG1 = T('fraction_of_set_g1', /^الكسر كجزء من مجموعه$/, [1, 1], ({ rng }) => {
  // at least 3 balls in the group, so it is «4 كرات» or «12 كرةً», never «2 كرات»
  const [d, name] = pick(rng, PARTS_G1), q = int(rng, d === 2 ? 2 : 1, d === 2 ? 8 : 3), n = d * q, k = pick(rng, [0, 1, 2]);
  const named = `ال${name}`;
  if (k === 1) {
    // the part is taken away: how many are left (finding the whole from a part is multiplication)
    return { eq: `${n}, ${name}`, answer: String(n - q), wrongs: ints(n - q, [q, n, n - q + 1, n - q - 1, n + q]), ar: `في صندوق ${balls(n)}، أخذ سامي ${name}ها. كم كرة بقيت في الصندوق؟`, en: `A box has ${n} balls and Sami takes ${name === 'نصف' ? 'half' : 'a quarter'} of them. How many balls are left in the box?` };
  }
  if (k === 2) {
    // name the part: q of n is a half, a third or a quarter
    return { eq: `${q}, ${n}`, answer: named, wrongs: [named === 'النصف' ? 'الربع' : 'النصف', 'الكل', 'الضعف'], ar: `في مجموعة ${balls(n)}، منها ${redBalls(q)}. ما الجزء الذي تمثله الكرات الحمراء من المجموعة: النصف أم الربع؟`, en: `A group has ${n} balls and ${q} of them are red. What part of the group are the red balls: a half or a quarter? (النصف = half, الربع = quarter)` };
  }
  return { eq: `${n}`, answer: String(q), wrongs: ints(q, [n, q + 1, q - 1, n - q]), ar: `في مجموعة ${balls(n)}، كم كرة في ${name} المجموعة؟`, en: `A group has ${n} balls. How many balls are in ${name === 'نصف' ? 'half' : name === 'ثلث' ? 'a third' : 'a quarter'} of the group?` };
});
const fractionOfSetG3 = T('fraction_of_set_g3', /^الكسر كجزء من مجموعه$/, [3, 3], ({ rng, diff }) => {
  const d = pick(rng, [2, 3, 4, 5, 6, 8, 10]), q = int(rng, 1, span(diff, 4, 6, 9)), n = d * q, a = int(rng, 1, d - 1), kind = pick(rng, [0, 1, 2]);
  if (kind === 2) {
    // two colours in a bag: the whole is not given, it is both colours together
    let r = 0, b = 0, red = true;
    do { r = int(rng, 1, 7); b = int(rng, 1, 7); red = rng() < 0.5; } while (r + b < 3 || r + b > 10 || gcd(red ? r : b, r + b) !== 1);
    const top = red ? r : b, all = r + b, ans = `${top}/${all}`;
    return { eq: `${r}, ${b}`, answer: ans, wrongs: wrongsFrom(ans, [`${top}/${all - top}`, `${all - top}/${all}`, `${all}/${top}`, `${top}/${all + 1}`], j => `${top}/${all + 1 + Math.abs(j)}`), ar: `في كيس ${redBalls(r)} و${b > 2 ? ' ' : ''}${blueBalls(b)}. ما الكسر الذي يمثل الكرات ${red ? 'الحمراء' : 'الزرقاء'} من كرات الكيس كلها؟`, en: `A bag holds ${r} red ball${r === 1 ? '' : 's'} and ${b} blue ball${b === 1 ? '' : 's'}. What fraction of all the balls in the bag are ${red ? 'red' : 'blue'}?` };
  }
  if (kind === 1) {
    // a part of a group of balls (until 2026-11-14 the bare «ما 2/3 من العدد 3»); at least 4 balls, so the count is a numeral
    const q2 = Math.max(q, 2), n2 = d * q2;
    return { eq: `${a}/${d}, ${n2}`, answer: String(a * q2), wrongs: ints(a * q2, [q2, n2 - a * q2, a + q2, n2 - q2]), ar: `في مجموعة ${balls(n2)}، ${a}/${d} منها حمراء. كم كرة حمراء في المجموعة؟`, en: `A group has ${n2} balls and ${a}/${d} of them are red. How many red balls are there?` };
  }
  // a class of 3–10 students («طلاب»), some of them in hats; ask for those with or without one
  const c = pick(rng, [3, 4, 5, 6, 8, 10]); let k = int(rng, 1, c - 1); while (gcd(k, c) !== 1) k = int(rng, 1, c - 1);
  const without = rng() < 0.5, top = without ? c - k : k;
  // The count leads its clause, agreeing as Arabic counts do: «يلبس 2 منهم قبعة» read
  // as a numeral wedged between a verb and «منهم».
  const wearing = k === 1 ? 'طالب واحد منهم يلبس قبعة' : k === 2 ? 'طالبان منهم يلبسان قبعة' : `${k} منهم يلبسون قبعات`;
  const head = `في صف ${c} طلاب، ${wearing}.`;
  const ans = `${top}/${c}`;
  return { eq: `${k}, ${c}`, answer: ans, wrongs: wrongsFrom(ans, [`${c - top}/${c}`, `${top}/${c - top}`, `${c}/${top}`, `${top + 1}/${c}`], j => `${top + Math.abs(j) + 1}/${c + 1}`), ar: `${head} ما الكسر الذي يمثل الطلاب الذين ${without ? 'لا يلبسون' : 'يلبسون'} قبعة؟`, en: `A class has ${c} students and ${k} of them wear a hat. What fraction of the students ${without ? 'do not wear' : 'wear'} a hat?` };
});
const unitFraction = T('unit_fraction', /^كسر الوحده$/, [2, 2], ({ rng }) => {
  const d = int(rng, 3, 10), k = pick(rng, [0, 1, 2, 3]);
  if (k === 0) return { eq: `${d}`, answer: `1/${d}`, wrongs: wrongsFrom(`1/${d}`, [`${d}/1`, `1/${d + 1}`, `${d - 1}/${d}`, `2/${d}`], j => `1/${d + 1 + Math.abs(j)}`), ar: `ما كسر الوحدة الذي يمثل جزءًا واحدًا من ${d} أجزاء متساوية؟`, en: `Which unit fraction stands for one of ${d} equal parts?` };
  if (k === 2) return { eq: `1/${d}`, answer: String(d), wrongs: ints(d, [1, d + 1, d - 1, 2 * d]), ar: `إلى كم جزءًا متساويًا قُسّم الكل إذا كان كل جزء منه 1/${d}؟`, en: `Into how many equal parts is a whole cut if each part is 1/${d}?` };
  if (k === 3) return { eq: `${d}`, answer: `1/${d}`, wrongs: wrongsFrom(`1/${d}`, [`${d}/1`, `${d - 1}/${d}`, `1/${d - 1}`, `1/${d + 1}`], j => `1/${d + 1 + Math.abs(j)}`), ar: `قُسّمت كعكة إلى ${d} قطع متساوية، وأخذ سامي قطعة واحدة منها. ما الكسر الذي يمثل ما أخذه سامي؟`, en: `A cake is cut into ${d} equal pieces and Sami takes one piece. What fraction of the cake does Sami take?` };
  let e = int(rng, 2, 10); while (e === d) e = int(rng, 2, 10);
  const big = Math.min(d, e), small = Math.max(d, e);
  return { eq: `1/${d}, 1/${e}`, answer: `1/${big}`, wrongs: wrongsFrom(`1/${big}`, [`1/${small}`, `1/${small + 1}`, `1/${big + small}`], j => `1/${small + 1 + Math.abs(j)}`), ar: `أي الكسرين أكبر: 1/${d} أم 1/${e}؟ (اكتب الكسر الأكبر)`, en: `Which fraction is larger, 1/${d} or 1/${e}? (write the larger one)` };
});
const unitFractionOfSet = T('unit_fraction_set', /^كسر الوحده كجزء من مجموعه$/, [2, 2], ({ rng }) => {
  // the divisor is one of Grade 2's tables (2, 3, 4, 5, 10): «1/6 of 42» needed the 6 table
  const d = pick(rng, [2, 3, 4, 5, 10]), k = pick(rng, [0, 1, 2]);
  if (k === 1) {
    // at least 11 apples, so «تفاحة» is the right form after the number
    const q = int(rng, Math.max(2, Math.ceil(11 / d)), 9), n = d * q;
    return { eq: `1/${d}, ${n}`, answer: String(q), wrongs: ints(q, [n, n - q, q + 1, q - 1, d]), ar: `في سلة ${n} تفاحة، 1/${d} منها حمراء. كم تفاحة حمراء في السلة؟`, en: `A basket holds ${n} apples and 1/${d} of them are red. How many red apples are there?` };
  }
  if (k === 2) {
    // the part is known: 3–9 balls, find the whole group
    const q = int(rng, 3, 9), n = d * q;
    return { eq: `1/${d}, ${q}`, answer: String(n), wrongs: ints(n, [q, q + d, n + q, n - q]), ar: `إذا كان 1/${d} مجموعة من الكرات يساوي ${q} كرات، فكم كرة في المجموعة كلها؟`, en: `If 1/${d} of a group of balls is ${q} balls, how many balls are in the whole group?` };
  }
  const q = int(rng, 2, 9), n = d * q;
  return { eq: `1/${d}, ${n}`, answer: String(q), wrongs: ints(q, [n, q + 1, q - 1, n - q, d]), ar: `ما 1/${d} من العدد ${n}؟`, en: `What is 1/${d} of ${n}?` };
});
const wholeFraction = T('fraction_of_whole', /^الكسر كجزء من كل$/, [3, 3], ({ rng }) => {
  const d = pick(rng, [3, 4, 5, 6, 8, 10]); let k = int(rng, 1, d - 1); while (gcd(k, d) !== 1) k = int(rng, 1, d - 1);
  const kind = pick(rng, [0, 1, 2, 3]);
  // «ولُوّن 1 منها» read as a numeral where the book says «جزء واحد»
  const col = k === 1 ? 'جزء واحد' : k === 2 ? 'جزآن' : String(k);
  if (kind === 1) { const u = d - k, ans = `${u}/${d}`; return { eq: `${k}, ${d}`, answer: ans, wrongs: wrongsFrom(ans, [`${k}/${d}`, `${u}/${k}`, `${d}/${u}`, `${u}/${d + 1}`], j => `${u + Math.abs(j) + 1}/${d + 1}`), ar: `قُسّم شكل إلى ${d} أجزاء متساوية ولُوّن ${col} منها. ما الكسر الذي يمثل الجزء غير الملوّن؟`, en: `A shape is split into ${d} equal parts and ${k} are coloured. What fraction is not coloured?` }; }
  if (kind === 2) return { eq: `${k}/${d}`, answer: String(d), wrongs: ints(d, [k, d - k, d + k, d + 1]), ar: `ما مقام الكسر ${k}/${d}؟`, en: `What is the denominator of ${k}/${d}?` };
  if (kind === 3) return { eq: `${k}/${d}`, answer: String(k), wrongs: ints(k, [d, d - k, k + 1, d + k]), ar: `يمثل الكسر ${k}/${d} الجزء الملوّن من شكل. كم جزءًا لُوّن؟`, en: `The fraction ${k}/${d} shows the coloured part of a shape. How many parts are coloured?` };
  return { eq: `${k}, ${d}`, answer: `${k}/${d}`, wrongs: wrongsFrom(`${k}/${d}`, [`${d - k}/${d}`, `${k}/${d - k}`, `${d}/${k}`, `${k}/${d + 1}`], j => `${k + Math.abs(j) + 1}/${d + 1}`), ar: `قُسّم شكل إلى ${d} أجزاء متساوية ولُوّن ${col} منها. ما الكسر الذي يمثل الجزء الملوّن؟`, en: `A shape is split into ${d} equal parts and ${k} are coloured. What fraction is coloured?` };
});
const fractionOne = T('fraction_equals_one', /^الكسور المساويه للواحد$/, [3, 3], ({ rng }) => {
  const n = int(rng, 3, 10), k = pick(rng, [0, 1, 2]);
  if (k === 1) return { eq: `___/${n}`, answer: String(n), wrongs: ints(n, [1, n - 1, n + 1, 2 * n]), ar: `أكمل ليكون الكسر مساويًا للواحد: ___/${n}`, en: `Fill in the blank so the fraction equals one: ___/${n}` };
  if (k === 2) return { eq: `${n}`, answer: String(n), wrongs: ints(n, [1, n - 1, n + 1, 0]), ar: `قُسّم شريط إلى ${n} أجزاء متساوية. كم جزءًا نلوّن ليكون الجزء الملوّن هو الشريط كله؟`, en: `A strip is cut into ${n} equal parts. How many parts must be coloured to colour the whole strip?` };
  // the fractions are in the stem, so the question reads the same with or without options
  const pool = shuffle(rng, [[n, n], [n - 1, n], [n, n + 1], [n + 1, n]] as Array<[number, number]>), list = pool.map(([a, b]) => `${a}/${b}`);
  return { eq: list.join(', '), answer: `${n}/${n}`, wrongs: list.filter(f => f !== `${n}/${n}`), ar: `أي الكسور الآتية يساوي 1: ${list.join('، ')}؟`, en: `Which of these fractions equals 1: ${list.join(', ')}?` };
});
const fractionLine = T('fraction_number_line', /^الكسور علي خط الاعداد$/, [3, 3], ({ rng }) => {
  const d = pick(rng, [4, 5, 6, 8, 10]); let k = int(rng, 1, d - 1); while (gcd(k, d) !== 1) k = int(rng, 1, d - 1);
  const kind = pick(rng, [0, 1, 2]);
  if (kind === 1) return { eq: `${k}/${d}`, answer: String(k), wrongs: ints(k, [d, d - k, k + 1, k - 1]), ar: `قُسّمت المسافة بين 0 و 1 على خط الأعداد إلى ${d} أجزاء متساوية. كم جزءًا نعدّ بدءًا من الصفر لنصل إلى الكسر ${k}/${d}؟`, en: `The distance from 0 to 1 on a number line is split into ${d} equal parts. How many parts do we count from zero to reach ${k}/${d}?` };
  if (kind === 2) {
    // the next mark: an odd prime denominator keeps both neighbours in lowest terms
    const p = pick(rng, [3, 5, 7]), m = int(rng, 1, p - 2), ans = `${m + 1}/${p}`;
    return { eq: `${m}/${p}`, answer: ans, wrongs: wrongsFrom(ans, [`${m}/${p}`, `${m + 1}/${p + 1}`, `${m + 2}/${p}`, `${m}/${m + 1}`], j => `${m + 1}/${p + 1 + Math.abs(j)}`), ar: `قُسّمت المسافة بين 0 و 1 على خط الأعداد إلى ${p} أجزاء متساوية. ما الكسر الذي يقع مباشرة بعد الكسر ${m}/${p}؟`, en: `The distance from 0 to 1 on a number line is split into ${p} equal parts. Which fraction comes right after ${m}/${p}?` };
  }
  return { eq: `${k}, ${d}`, answer: `${k}/${d}`, wrongs: wrongsFrom(`${k}/${d}`, [`${d - k}/${d}`, `${k}/${d - k}`, `${k + 1}/${d}`, `${d}/${k}`], j => `${k + Math.abs(j) + 1}/${d + 1}`), ar: `قُسّمت المسافة بين 0 و 1 على خط الأعداد إلى ${d} أجزاء متساوية. ما الكسر الذي يدل على النقطة الواقعة بعد ${k} من هذه الأجزاء بدءًا من الصفر؟`, en: `The distance from 0 to 1 on a number line is split into ${d} equal parts. Which fraction marks the point ${k} parts from zero?` };
});

// ─── Grade 2: numbers and mental arithmetic ─────────────────────────────────

const numberLineG2 = T('number_line_g2', /^تمثيل الاعداد علي خط الاعداد$/, [2, 2], ({ rng, diff, figures }) => {
  // the midpoint, a tick of a line marked in tens, and the skip-count jumps; «between which hundreds» has no drawing
  if (figures && rng() < LINE_FIGURE_P) return lineFigureDraft(rng, diff, pick(rng, ['point_mid', 'point_tens', 'skip_land'] as const), { steps: [5, 10], min: 100 });
  const k = pick(rng, [0, 1, 2, 3]);
  // every number has three digits: the objective is «تمثيل عدد من 3 منازل» (an easy paper asked «بين 10 و 70»)
  if (k === 0) { const a = 10 * int(rng, 10, span(diff, 40, 70, 90)), gap = 20 * int(rng, 1, 4); return { eq: `${a}, ${a + gap}`, answer: String(a + gap / 2), wrongs: ints(a + gap / 2, [a + gap, a, a + gap / 2 + 10, a + gap / 2 - 10]), ar: `ما العدد الذي يقع في منتصف المسافة بين ${a} و ${a + gap} على خط الأعداد؟`, en: `Which number is exactly halfway between ${a} and ${a + gap} on a number line?` }; }
  if (k === 2) {
    // a number line from one hundred to the next, marked in tens
    const a = 100 * int(rng, 1, 8), j = int(rng, 3, 9), v = a + 10 * j;
    return { eq: `${a}, ${j}`, answer: String(v), wrongs: ints(v, [a + j, a + 10 * (j + 1), a + 10 * (j - 1), a + 100 - 10 * j]), ar: `خط أعداد يبدأ من ${a} وينتهي عند ${a + 100}، وقُسّم إلى 10 أقسام متساوية. ما العدد الذي يقع بعد ${j} أقسام من ${a}؟`, en: `A number line from ${a} to ${a + 100} is split into 10 equal parts. Which number is ${j} parts after ${a}?` };
  }
  if (k === 3) {
    const h = int(rng, 1, 8), n = 100 * h + int(rng, 1, 99), pair = (x: number) => `${x} و ${x + 100}`, ans = pair(100 * h);
    return { eq: `${n}`, answer: ans, wrongs: wrongsFrom(ans, [pair(100 * h + 100), h > 1 ? pair(100 * h - 100) : `0 و 100`, `${100 * h} و ${n % 100 === 50 ? 100 * h + 10 : 100 * h + 50}`], j => pair(100 * (h + Math.abs(j) + 1))), ar: `بين أي مئتين متتاليتين يقع العدد ${n} على خط الأعداد؟`, en: `Between which two consecutive hundreds does ${n} lie on a number line?` };
  }
  const s = pick(rng, [5, 10]), a = 100 * int(rng, 1, 8) + s * int(rng, 0, 9), j = int(rng, 3, 6);
  return { eq: `${a}, ${s}, ${j}`, answer: String(a + s * j), wrongs: ints(a + s * j, [a + j, a + s, a + s * (j + 1), a + s * (j - 1)]), ar: `ابدأ من ${a} على خط الأعداد واقفز ${j} قفزات، طول كل قفزة ${s}. عند أي عدد تصل؟`, en: `Start at ${a} on a number line and take ${j} jumps of ${s}. Which number do you reach?` };
});

const mentalMultiples = (id: string, match: RegExp, add: boolean, grade: number) => T(id, match, [grade, grade], ({ rng }) => {
  const place = pick(rng, grade === 2 ? [10, 100] : [10, 100, 1000]), k = pick(rng, [0, 1, 2, 3]), op = add ? '+' : '−';
  if (k > 0) {
    // a 3-digit (Grade 2) or 4-digit (Grade 3) number, and a multiple of `place` that changes only that digit — so it is done in the head
    const lo = grade === 2 ? 100 : 1000, hi = grade === 2 ? 999 : 9999;
    let N = 0, dg = 0;
    do { N = int(rng, lo, hi); dg = Math.floor(N / place) % 10; } while (add ? dg > 8 : dg < 1 || N === place);
    // never take N down to nothing (200 − 200): when N is only that digit, stop one short of it
    const b = int(rng, 1, add ? 9 - dg : N === dg * place ? dg - 1 : dg), m = b * place, R = add ? N + m : N - m;
    const wrongR = ints(R, [add ? N - m : N + m, add ? R + place : R - place, add ? N + b : N - b, add ? R - place : R + place].filter(v => v > 0 && v <= hi));
    if (k === 1) return { eq: `${N}, ${m}`, answer: String(R), wrongs: wrongR, ar: `ما ناتج ${N} ${op} ${m} ذهنيًا؟`, en: `Work out ${N} ${op} ${m} in your head.` };
    if (k === 2) return { eq: `${N}, ${m}`, answer: String(R), wrongs: wrongR, ar: `ما العدد الذي ${add ? 'يزيد على' : 'يقل عن'} ${N} بمقدار ${m}؟`, en: `Which number is ${m} ${add ? 'more' : 'less'} than ${N}?` };
    return { eq: `${N}, ${R}`, answer: String(m), wrongs: ints(m, [b, m * 10, m / 10, m + place, R].filter(v => v <= hi)), ar: `أي عدد ${add ? 'نضيفه إلى' : 'نطرحه من'} ${N} لنحصل على ${R}؟`, en: `Which number do we ${add ? 'add to' : 'take away from'} ${N} to get ${R}?` };
  }
  let a = 0, b = 0;
  // Grade 2 works within three places, so 900 + 600 is out of reach there
  // …and Grade 3 within four, so 9000 + 3000 is out of reach there (2026-11-20)
  do { a = int(rng, 1, 9); b = int(rng, 1, 9); } while (add ? ((grade === 2 && place === 100) || (grade === 3 && place === 1000)) && a + b > 9 : a <= b);
  const x = a * place, y = b * place, r = add ? x + y : x - y;
  return { eq: `${x}, ${y}`, answer: String(r), wrongs: ints(r, [r * 10, r / 10, add ? x - y : x + y, r + place].filter(v => v <= (grade === 2 ? 999 : 9999))), ar: `${x} ${op} ${y} = ___`, en: `${x} ${op} ${y} = ___` };
});

/**
 * Equal groups. «تكوين المجموعات المتساوية» (S2 u7_l1) opens the division unit — «القسمة بوصفها تشكيل مجموعات
 * متساوية» — so it shares and groups, and lays balls out in equal rows; it never asks for the total, which is
 * multiplication («المجموعات المتساوية», S2 u6_l1).
 */
const equalGroups = (id: string, match: RegExp, division = false) => T(id, match, [2, 2], ({ rng }) => {
  const g = int(rng, 2, 5), n = int(rng, 2, 6), t = g * n, k = pick(rng, division ? [1, 2, 3] : [0, 1, 2]);
  if (k === 3) return { eq: `${t} ÷ ${g} rows`, answer: String(n), wrongs: ints(n, [t, g, n + 1, t - g]), ar: `رتّبت ليلى ${balls(t)} في ${g === 2 ? 'صفّين متساويين' : `${g} صفوف متساوية`}. كم كرة في كل صف؟`, en: `Laila puts ${t} balls in ${g} equal rows. How many balls are in each row?` };
  if (k === 0) return { eq: `${g}, ${n}`, answer: String(t), wrongs: ints(t, [g + n, t + g, t - n, g * g]), ar: `${g === 2 ? 'مجموعتان متساويتان' : `${g} مجموعات متساوية`}، في كل منها ${pens(n)}. كم قلمًا في المجموع؟`, en: `There are ${g} equal groups with ${n} pencils in each. How many pencils are there in all?` };
  if (k === 1) return { eq: `${t}, ${g}`, answer: String(n), wrongs: ints(n, [t, g, n + 1, t - g]), ar: `وُزّعت ${pieces(t)} بالتساوي على ${g === 2 ? 'مجموعتين' : `${g} مجموعات`}. كم قطعة في كل مجموعة؟`, en: `${t} pieces are shared equally among ${g} groups. How many pieces are in each group?` };
  return { eq: `${t}, ${n}`, answer: String(g), wrongs: ints(g, [t, n, g + 1, t - n]), ar: `${pieces(t)}، وُضع في كل مجموعة ${pieces(n)}. كم مجموعة تكوّنت؟`, en: `${t} pieces are put into groups of ${n}. How many groups are made?` };
});

const divisionRelation = T('division_relation', /^العلاقه بين القسمه والضرب$|^علاقه القسمه بالضرب$/, [2, 3], ({ rng, grade }) => {
  // Grade 2 has the 2, 3, 4, 5 and 10 tables only (S2 units 6–7): «63 ÷ 7» was Grade 3's
  const a = grade === 2 ? pick(rng, [2, 3, 4, 5, 10]) : int(rng, 2, 9), b = int(rng, 2, 9), p = a * b, k = pick(rng, [0, 1, 2]);
  if (k === 0) return { eq: `${a}, ${b}, ${p}`, answer: String(b), wrongs: ints(b, [a, p, b + 1, b - 1]), ar: `إذا كان ${a} × ${b} = ${p} فإن ${p} ÷ ${a} = ___`, en: `If ${a} × ${b} = ${p} then ${p} ÷ ${a} = ___` };
  if (k === 2) return { eq: `${a}, ${p}`, answer: String(b), wrongs: ints(b, [a, p, p - a, b + 1]), ar: `ما العدد الذي إذا ضُرب في ${a} كان الناتج ${p}؟`, en: `Which number multiplied by ${a} gives ${p}?` };
  return { eq: `${p}, ${a}, ${b}`, answer: String(b), wrongs: ints(b, [a, p, b + 1, b - 1]), ar: `أكمل: ${p} ÷ ${a} = ___ لأن ___ × ${a} = ${p}`, en: `Complete: ${p} ÷ ${a} = ___ because ___ × ${a} = ${p}` };
});

// ─── Grade 3 multiplication and division ────────────────────────────────────

const MUL_PROPS = ['خاصية التبديل', 'خاصية التجميع', 'خاصية التوزيع', 'خاصية العنصر المحايد', 'خاصية الضرب في الصفر'];
/**
 * Completing a property, a product by 1 or 0 — and since 2026-10-16 naming
 * the property an equation shows, and using the properties to multiply in the
 * head (a pair that makes 10 or 20 first; a two-digit factor split into tens
 * and ones).
 */
const mulProps = T('mul_properties', /^خواص الضرب$/, [3, 3], ({ rng }) => {
  const a = int(rng, 2, 9), b = int(rng, 2, 9), c = int(rng, 2, 9), k = pick(rng, [0, 1, 2, 3, 4, 5, 6]);
  if (k === 5) { // name the property
    const which = int(rng, 0, 4), x = which === 0 && a === b ? (a % 9) + 2 : a;
    const eq = which === 0 ? `${x} × ${b} = ${b} × ${x}` : which === 1 ? `(${a} × ${b}) × ${c} = ${a} × (${b} × ${c})` : which === 2 ? `${a} × (${b} + ${c}) = ${a} × ${b} + ${a} × ${c}` : which === 3 ? `${a} × 1 = ${a}` : `${a} × 0 = 0`;
    const ans = MUL_PROPS[which]!;
    return { eq, answer: ans, wrongs: others(rng, ans, MUL_PROPS), ar: `ما الخاصية المستعملة في المساواة: ${eq}؟`, en: `Which property does the equation ${eq} show?` };
  }
  if (k === 6) { // multiply in the head with the properties
    if (rng() < 0.5) { // 2 × 7 × 5: group the pair that makes 10 or 20
      const [p, q] = pick(rng, [[2, 5], [5, 2], [4, 5], [5, 4]] as const), r = int(rng, 3, 9), t = p * q * r;
      return { eq: `${p} × ${r} × ${q}`, answer: String(t), wrongs: ints(t, [p * r + q, p + r * q, r * q, t + 10]), ar: `استعمل خواص الضرب لإيجاد ناتج ${p} × ${r} × ${q} ذهنيًا.`, en: `Use the properties of multiplication to work out ${p} × ${r} × ${q} in your head.` };
    }
    const u = int(rng, 1, 9), n = 10 + u, t = a * n;
    return { eq: `${a} × ${n}`, answer: String(t), wrongs: ints(t, [a * 10 + u, a * u, a * 10, t + a]), ar: `استعمل خاصية التوزيع لإيجاد ناتج ${a} × ${n} ذهنيًا.`, en: `Use the distributive property to work out ${a} × ${n} in your head.` };
  }
  if (k === 0) { // two different factors, or «3 × 3 = ___ × 3» says nothing about order
    const b2 = b === a ? (b % 9) + 2 : b;
    return { eq: `${a} × ${b2}`, answer: String(a), wrongs: ints(a, [b2, a * b2, a + 1, a - 1]), ar: `أكمل باستعمال خاصية التبديل: ${b2} × ${a} = ___ × ${b2}`, en: `Complete using the commutative property: ${b2} × ${a} = ___ × ${b2}` };
  }
  if (k === 1) return { eq: `${a} × 1`, answer: String(a), wrongs: ints(a, [1, 0, a + 1, 2 * a]), ar: `ما ناتج ${a} × 1؟`, en: `What is ${a} × 1?` };
  if (k === 2) return { eq: `${a} × 0`, answer: '0', wrongs: ints(0, [a, 1, 2 * a, a - 1]), ar: `ما ناتج ${a} × 0؟`, en: `What is ${a} × 0?` };
  if (k === 3) return { eq: `${a}, ${b}, ${c}`, answer: String(c), wrongs: ints(c, [b, a, c + 1, b + c]), ar: `أكمل باستعمال خاصية التوزيع: ${a} × (${b} + ${c}) = ${a} × ${b} + ${a} × ___`, en: `Complete using the distributive property: ${a} × (${b} + ${c}) = ${a} × ${b} + ${a} × ___` };
  return { eq: `${a}, ${b}, ${c}`, answer: String(c), wrongs: ints(c, [b, a, c + 1, a * b]), ar: `أكمل باستعمال خاصية التجميع: (${a} × ${b}) × ${c} = ${a} × (${b} × ___)`, en: `Complete using the associative property: (${a} × ${b}) × ${c} = ${a} × (${b} × ___)` };
});

const divProps = T('div_properties', /^خواص القسمه$/, [3, 3], ({ rng }) => {
  const n = int(rng, 2, 9), k = pick(rng, [0, 1, 2, 3]);
  if (k === 0) return { eq: `${n * 3} ÷ 1`, answer: String(n * 3), wrongs: ints(n * 3, [1, 0, n, n * 3 + 1]), ar: `ما ناتج ${n * 3} ÷ 1؟`, en: `What is ${n * 3} ÷ 1?` };
  if (k === 1) return { eq: `${n} ÷ ${n}`, answer: '1', wrongs: ints(1, [0, n, 2, n - 1]), ar: `ما ناتج قسمة العدد ${n} على نفسه؟`, en: `What do you get when you divide ${n} by itself?` };
  if (k === 3) { const m = n * 3; return { eq: `${m} ÷ ___ = ${m}`, answer: '1', wrongs: ints(1, [0, m, 2, 10]), ar: `أكمل: ${m} ÷ ___ = ${m}`, en: `Complete: ${m} ÷ ___ = ${m}` }; }
  return { eq: `0 ÷ ${n}`, answer: '0', wrongs: ints(0, [1, n, 2 * n, n - 1]), ar: `ما ناتج 0 ÷ ${n}؟`, en: `What is 0 ÷ ${n}?` };
});

/** Sharing stories: «قطع حلوى عددها 23» keeps the noun clear of the number's agreement. */
const shareAr = (n: number, d: number) => `وُزّعت قطع حلوى عددها ${n} بالتساوي على ${d} أطفال.`;
const shareEn = (n: number, d: number) => `${n} sweets are shared equally among ${d} children.`;

const remainder = T('remainder', /^الباقي$/, [3, 3], ({ rng, diff }) => {
  const k = pick(rng, [0, 1, 2, 3]), d = int(rng, k === 2 ? 3 : 2, span(diff, 5, 7, 9)), q = int(rng, 2, 9), r = int(rng, 1, d - 1), n = d * q + r;
  if (k === 2) return { eq: `${n}, ${d}`, answer: String(r), wrongs: ints(r, [q, d - r, r + 1, d]), ar: `${shareAr(n, d)} كم قطعة بقيت؟`, en: `${shareEn(n, d)} How many are left over?` };
  if (k === 3) return { eq: `${d}, ${q}, ${r}`, answer: String(n), wrongs: ints(n, [d * q, d * q - r, q * r + d, n + d]), ar: `ما العدد الذي إذا قُسم على ${d} كان الخارج ${q} والباقي ${r}؟`, en: `Which number divided by ${d} gives ${q} with remainder ${r}?` };
  return k === 0
    ? { eq: `${n}, ${d}`, answer: String(r), wrongs: ints(r, [q, d - r, r + 1, d, n % (d + 1)]), ar: `ما الباقي عند قسمة ${n} على ${d}؟`, en: `What is the remainder when ${n} is divided by ${d}?` }
    : { eq: `${n}, ${d}`, answer: String(q), wrongs: ints(q, [r, q + 1, q - 1, n - r]), ar: `ما خارج قسمة ${n} على ${d} (من دون الباقي)؟`, en: `What is the whole-number quotient of ${n} ÷ ${d} (ignoring the remainder)?` };
});
/**
 * A two-digit number divided by a one-digit number, as the lesson titles say:
 * the quotient has two digits (`twoDigit`) or one, with or without a remainder.
 */
const divisionQ = (id: string, match: RegExp, twoDigit: boolean, withRemainder: boolean) => T(id, match, [3, 3], ({ rng }) => {
  const k = pick(rng, withRemainder ? [0, 1, 2, 3, 4] : [0, 2, 4]);
  let d = 0, q = 0, r = 0, n = 0;
  do {
    d = int(rng, k === 2 || k === 3 ? 3 : 2, 9);
    q = twoDigit ? int(rng, 10, withRemainder ? Math.floor(100 / d) - 1 : Math.floor(99 / d)) : int(rng, 2, 9);
    r = withRemainder ? int(rng, 1, d - 1) : 0;
    n = d * q + r;
  } while (n < 10);
  if (k === 2) return { eq: `${n} ÷ ${d}`, answer: String(q), wrongs: ints(q, [q + 1, q - 1, r || q + 10, n - d, d]), ar: `${shareAr(n, d)} كم قطعة أخذ كل طفل؟`, en: `${shareEn(n, d)} How many does each child get?` };
  if (k === 3) return { eq: `${n} ÷ ${d}`, answer: String(r), wrongs: ints(r, [q, d - r, r + 1, d]), ar: `${shareAr(n, d)} كم قطعة بقيت؟`, en: `${shareEn(n, d)} How many are left over?` };
  if (k === 4) return withRemainder
    ? { eq: `${d}, ${q}, ${r}`, answer: String(n), wrongs: ints(n, [d * q, d * q - r, n + d, q + d + r]), ar: `ما العدد الذي إذا قُسم على ${d} كان الخارج ${q} والباقي ${r}؟`, en: `Which number divided by ${d} gives ${q} with remainder ${r}?` }
    : { eq: `${d}, ${q}`, answer: String(n), wrongs: ints(n, [d + q, n + d, n - d, n + 10]), ar: `ما العدد الذي إذا قُسم على ${d} كان الناتج ${q}؟`, en: `Which number divided by ${d} gives ${q}?` };
  if (!withRemainder) return { eq: `${n} ÷ ${d}`, answer: String(q), wrongs: ints(q, [q + 1, q - 1, q + 10, n - d, q * 10]), ar: `ما ناتج ${n} ÷ ${d}؟`, en: `What is ${n} ÷ ${d}?` };
  return k === 0
    ? { eq: `${n} ÷ ${d}`, answer: String(q), wrongs: ints(q, [q + 1, q - 1, r, q + 10, n - d]), ar: `ما خارج قسمة ${n} على ${d}؟ (من دون الباقي)`, en: `What is the quotient of ${n} ÷ ${d}? (ignore the remainder)` }
    : { eq: `${n} ÷ ${d}`, answer: String(r), wrongs: ints(r, [q, d - r, r + 1, d]), ar: `ما الباقي عند قسمة ${n} على ${d}؟`, en: `What is the remainder of ${n} ÷ ${d}?` };
});

const tensMulG3 = T('tens_mul_g3', /^الضرب في مضاعفات العدد 10$/, [3, 3], ({ rng }) => {
  const a = int(rng, 2, 9), b = int(rng, 2, 9), p = a * b * 10, k = pick(rng, [0, 1, 2, 3]);
  if (k === 2) return { eq: `${a} × ${b * 10}`, answer: String(p), wrongs: ints(p, [a * b, p * 10, a * b + 10, p + 10]), ar: `إذا كان ${a} × ${b} = ${a * b}، فما ناتج ${a} × ${b * 10}؟`, en: `If ${a} × ${b} = ${a * b}, what is ${a} × ${b * 10}?` };
  if (k === 3) { const c = int(rng, 3, 9), v = c * b * 10; return { eq: `${c} × ${b * 10}`, answer: String(v), wrongs: ints(v, [c * b, v * 10, c + b * 10, v + b * 10]), ar: `في كل صندوق ${b * 10} قلمًا. كم قلمًا في ${c} صناديق؟`, en: `Each box holds ${b * 10} pencils. How many pencils are in ${c} boxes?` }; }
  return k === 0 ? { eq: `${a} × ${b * 10}`, answer: String(p), wrongs: ints(p, [a * b, a * b * 100, a + b * 10, p + 10]), ar: `ما ناتج ${a} × ${b * 10}؟`, en: `What is ${a} × ${b * 10}?` } : { eq: `${b * 10} × ${a}`, answer: String(p), wrongs: ints(p, [a * b, a * b * 100, a + b * 10, p - 10]), ar: `ما ناتج ${b * 10} × ${a}؟`, en: `What is ${b * 10} × ${a}?` };
});
const tensDivG3 = T('tens_div_g3', /^قسمه مضاعفات العدد 10$/, [3, 3], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]), d = int(rng, k === 2 ? 3 : 2, 9), q = int(rng, 2, 9), n = d * q * 10;
  const wrongs = ints(q * 10, [q, q * 100, n - d, q * 10 + 10]);
  if (k === 1) return { eq: `${n} ÷ ${d}`, answer: String(q * 10), wrongs, ar: `إذا كان ${d * q} ÷ ${d} = ${q}، فما ناتج ${n} ÷ ${d}؟`, en: `If ${d * q} ÷ ${d} = ${q}, what is ${n} ÷ ${d}?` };
  if (k === 2) return { eq: `${n} ÷ ${d}`, answer: String(q * 10), wrongs, ar: `وُزّعت أقلام عددها ${n} بالتساوي على ${d} صناديق. كم قلمًا في كل صندوق؟`, en: `${n} pencils are shared equally among ${d} boxes. How many pencils are in each box?` };
  return { eq: `${n} ÷ ${d}`, answer: String(q * 10), wrongs, ar: `ما ناتج ${n} ÷ ${d}؟`, en: `What is ${n} ÷ ${d}?` };
});
const distributive = T('mul_distribute', /^الضرب باستعمال خاصيه التوزيع$/, [3, 3], ({ rng }) => {
  const a = int(rng, 2, 9), t = int(rng, 1, 5) * 10, o = int(rng, 2, 9), n = t + o, k = pick(rng, [0, 1, 2, 3]);
  if (k === 0) return { eq: `${a} × ${n}`, answer: String(o), wrongs: ints(o, [t, n, o + 1, a]), ar: `أكمل: ${a} × ${n} = ${a} × ${t} + ${a} × ___`, en: `Complete: ${a} × ${n} = ${a} × ${t} + ${a} × ___` };
  if (k === 2) return { eq: `${a} × ${n}`, answer: String(a * o), wrongs: ints(a * o, [o, a + o, a * n, a * o + 10]), ar: `أكمل الناتجين الجزئيين: ${a} × ${n} = ${a * t} + ___`, en: `Complete the partial products: ${a} × ${n} = ${a * t} + ___` };
  if (k === 3) { const c = int(rng, 3, 9); return { eq: `${c} × ${n}`, answer: String(c * n), wrongs: ints(c * n, [c * t, c * t + o, c + n, c * n + c]), ar: `في قاعة ${c} صفوف، في كل صف ${n} كرسيًا. كم كرسيًا في القاعة؟ (استعمل خاصية التوزيع)`, en: `A hall has ${c} rows with ${n} chairs in each row. How many chairs are in the hall? (use the distributive property)` }; }
  return { eq: `${a} × ${n}`, answer: String(a * n), wrongs: ints(a * n, [a * t, a * t + o, a + n, a * n + a]), ar: `استعمل خاصية التوزيع لإيجاد ${a} × ${n} = ${a} × ${t} + ${a} × ${o}`, en: `Use the distributive property to find ${a} × ${n} = ${a} × ${t} + ${a} × ${o}` };
});
const mulNoRegroup = (id: string, match: RegExp, regroup: boolean) => T(id, match, [3, 3], ({ rng }) => {
  const kind = pick(rng, regroup ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]);
  for (let i = 0; i < 400; i++) {
    const k = int(rng, kind === 1 ? 3 : 2, 6), t = int(rng, 1, 9), o = int(rng, 1, 9);
    const carry = o * k >= 10;
    if (carry !== regroup) continue;
    const n = t * 10 + o, r = n * k;
    if (!regroup && t * k >= 10) continue;
    if (kind === 1) return { eq: `${n} × ${k}`, answer: String(r), wrongs: ints(r, [r + 10, r - 10, t * k * 10 + o, n + k]), ar: `في صندوق ${n} قلمًا. كم قلمًا في ${k} صناديق مثله؟`, en: `A box holds ${n} pencils. How many pencils are in ${k} such boxes?` };
    if (kind === 2) { const u = r % 10; return { eq: `${n} × ${k}`, answer: String(u), wrongs: ints(u, [o * k, Math.floor(r / 10) % 10, o, (u + 1) % 10, (u + 9) % 10]), ar: `ما رقم الآحاد في ناتج ${n} × ${k}؟`, en: `What is the ones digit of ${n} × ${k}?` }; }
    if (kind === 3) { const tn = Math.floor(r / 10) % 10; return { eq: `${n} × ${k}`, answer: String(tn), wrongs: ints(tn, [t * k, r % 10, t, (tn + 1) % 10, (tn + 9) % 10]), ar: `ما رقم العشرات في ناتج ${n} × ${k}؟`, en: `What is the tens digit of ${n} × ${k}?` }; }
    if (kind === 4) { const c = Math.floor((o * k) / 10); return { eq: `${o} × ${k}`, answer: String(c), wrongs: ints(c, [(o * k) % 10, o * k, c + 1, t]), ar: `عند ضرب ${n} × ${k}، نضرب الآحاد أولًا: ${o} × ${k} = ${o * k}. كم عشرة نُعيد تجميعها إلى منزلة العشرات؟`, en: `To multiply ${n} × ${k}, multiply the ones first: ${o} × ${k} = ${o * k}. How many tens are regrouped into the tens place?` }; }
    return { eq: `${n} × ${k}`, answer: String(r), wrongs: ints(r, [r + 10, r - 10, t * k * 10 + o, r + k, n + k]), ar: `ما ناتج ${n} × ${k}؟`, en: `What is ${n} × ${k}?` };
  }
  return { eq: '12 × 3', answer: '36', wrongs: ['26', '46', '15'], ar: 'ما ناتج 12 × 3؟', en: 'What is 12 × 3?' };
});

// ─── column addition and subtraction with regrouping ─────────────────────────
//
// Each of these lessons is about one column regrouping — the catalog objective
// names it («مع إعادة تجميع الآحاد», «… العشرات», «… المئات», «أحدهما يحوي
// أصفارًا») — so every pair is drawn until that column regroups. The generic
// «جمع/طرح» drill they used to get regrouped about half the time by chance, and
// put a zero to work in under one sum in ten (Grade 2 audit, 2026-11-14).

/** Digits, ones first. */
const colDigits = (n: number) => [...String(n)].reverse().map(Number);
/** Column by column (ones = 0), whether a + b carries out of it. */
function carryCols(a: number, b: number): boolean[] {
  const x = colDigits(a), y = colDigits(b), out: boolean[] = [];
  let c = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) { c = (x[i] ?? 0) + (y[i] ?? 0) + c >= 10 ? 1 : 0; out.push(c === 1); }
  return out;
}
/** Column by column, whether a − b borrows into it from the next column. */
function borrowCols(a: number, b: number): boolean[] {
  const x = colDigits(a), y = colDigits(b), out: boolean[] = [];
  let br = 0;
  for (let i = 0; i < x.length; i++) { br = x[i]! - br - (y[i] ?? 0) < 0 ? 1 : 0; out.push(br === 1); }
  return out;
}
const byCols = (a: number, b: number, f: (x: number, y: number) => number) =>
  Number(colDigits(a).map((d, i) => f(d, colDigits(b)[i] ?? 0)).reverse().join(''));
/** Each column's sum written down and the carry dropped: 47 + 38 → 75. */
const dropCarry = (a: number, b: number) => byCols(a, b, (x, y) => (x + y) % 10);
/** The smaller digit taken from the larger in every column: 52 − 38 → 26. */
const smallFromLarge = (a: number, b: number) => byCols(a, b, (x, y) => Math.abs(x - y));
/** Borrowed ten ones, but the column lent from is never reduced: 52 − 38 → 24. */
const noDecrement = (a: number, b: number) => byCols(a, b, (x, y) => (x < y ? x + 10 - y : x - y));
const digitAt = (n: number, p: number) => Math.floor(n / 10 ** p) % 10;
const PLACE_COL = ['الآحاد', 'العشرات', 'المئات', 'الألوف'];
const PLACE_COL_EN = ['ones', 'tens', 'hundreds', 'thousands'];
const books = (n: number) => counted(n, 'كتاب واحد', 'كتابان', 'كتب', 'كتابًا', 'كتاب');
const visitors = (n: number) => counted(n, 'زائر واحد', 'زائران', 'زوار', 'زائرًا', 'زائر');
const litres = (n: number) => counted(n, 'لتر واحد', 'لتران', 'لترات', 'لترًا', 'لتر');

/**
 * `draw` gives a candidate pair (the first number is never the shorter); `ok`
 * is the lesson's rule. Three kinds: the sum or difference, a story with the
 * two numbers in order, and the digit in the column a regrouping changes —
 * where the slip (the carry dropped, the lending column not reduced) shows.
 */
const columnOp = (id: string, match: RegExp, grade: number, add: boolean,
  draw: (rng: Rng, diff: D) => [number, number], ok: (a: number, b: number, diff: D) => boolean) =>
  T(id, match, [grade, grade], ({ rng, diff }) => {
    const op = add ? '+' : '−';
    for (let i = 0; i < 5000; i++) {
      const [a, b] = draw(rng, diff);
      if (b < 10 || (!add && a <= b) || !ok(a, b, diff)) continue;
      const r = add ? a + b : a - b, slip = add ? dropCarry(a, b) : smallFromLarge(a, b);
      if (slip === r) continue;
      const k = pick(rng, [0, 1, 2]);
      if (k === 2) {
        // a column that receives a carry, or lends to the column below, and still has a digit in the answer
        const reg = add ? carryCols(a, b) : borrowCols(a, b);
        const cols = reg.map((x, j) => (x ? j + 1 : -1)).filter(p => p > 0 && p < String(r).length && p < PLACE_COL.length);
        if (cols.length > 0) {
          const p = pick(rng, cols), d = digitAt(r, p), s = digitAt(add ? dropCarry(a, b) : noDecrement(a, b), p);
          return {
            eq: `${a} ${op} ${b} @${p}`, answer: String(d), wrongs: ints(d, [s, (d + 1) % 10, (d + 9) % 10, (d + 2) % 10]),
            ar: `ما رقم ${PLACE_COL[p]} في ناتج ${a} ${op} ${b}؟`, en: `What is the ${PLACE_COL_EN[p]} digit of ${a} ${op} ${b}?`,
          };
        }
      }
      const wrongs = ints(r, [slip, add ? r - 10 : noDecrement(a, b), r + 10, r - 100, r + 1]);
      if (k === 1) {
        const story = pick(rng, [0, 1]);
        if (add) return story === 0
          ? { eq: `word:${a} + ${b}`, answer: String(r), wrongs, ar: `في مكتبة المدرسة ${books(a)}، وأُهدي إليها ${books(b)}. كم كتابًا أصبح في المكتبة؟`, en: `The school library has ${a} books and is given ${b} more. How many books does it have now?` }
          : { eq: `word:${a} + ${b}`, answer: String(r), wrongs, ar: `زار المتحفَ يوم الجمعة ${visitors(a)}، وزاره يوم السبت ${visitors(b)}. كم زائرًا زار المتحف في اليومين؟`, en: `${a} people visited the museum on Friday and ${b} on Saturday. How many visited on the two days?` };
        return story === 0
          ? { eq: `word:${a} − ${b}`, answer: String(r), wrongs, ar: `في مستودع مكتبة ${books(a)}، بِيع منها ${books(b)}. كم كتابًا بقي في المستودع؟`, en: `A bookshop's store has ${a} books and ${b} are sold. How many books are left?` }
          : { eq: `word:${a} − ${b}`, answer: String(r), wrongs, ar: `في خزان ${litres(a)} من الماء، استُعمل منها ${litres(b)}. كم لترًا بقي في الخزان؟`, en: `A tank holds ${a} litres of water and ${b} litres are used. How many litres are left?` };
      }
      return { eq: `${a} ${op} ${b}`, answer: String(r), wrongs, ar: `أوجد ناتج: ${a} ${op} ${b}`, en: `Find: ${a} ${op} ${b}` };
    }
    return add
      ? { eq: '47 + 38', answer: '85', wrongs: ['75', '95', '86'], ar: 'أوجد ناتج: 47 + 38', en: 'Find: 47 + 38' }
      : { eq: '52 − 38', answer: '14', wrongs: ['26', '24', '15'], ar: 'أوجد ناتج: 52 − 38', en: 'Find: 52 − 38' };
  });

/** A number of exactly `n` digits. */
const ofLen = (rng: Rng, n: number) => int(rng, 10 ** (n - 1), 10 ** n - 1);
const pair = (rng: Rng, la: number, lb: number): [number, number] => [ofLen(rng, la), ofLen(rng, lb)];
const count = (xs: boolean[]) => xs.filter(Boolean).length;

const columnTopics: Topic[] = [
  // Grade 2 «جمع عددين مع إعادة تجميع الآحاد»: only the ones carry
  columnOp('add_regroup_ones', /^الجمع مع اعاده التجميع \(1\)$/, 2, true,
    (rng, diff) => pair(rng, span(diff, 2, 3, 3), span(diff, 2, 2, 3)),
    (a, b) => { const c = carryCols(a, b); return a + b <= 999 && c[0]! && !c[1]; }),
  // «… مع إعادة تجميع العشرات»: the tens carry; the ones as well only on hard
  columnOp('add_regroup_tens', /^الجمع مع اعاده التجميع \(2\)$/, 2, true,
    (rng, diff) => pair(rng, span(diff, 2, 3, 3), span(diff, 2, 2, 3)),
    (a, b, diff) => { const c = carryCols(a, b); return a + b <= 999 && c[1]! && (diff === 'hard' || !c[0]); }),
  // «الطرح مع إعادة تجميع العشرات»: a ten becomes ten ones; the tens themselves do not borrow
  columnOp('sub_regroup_tens', /^الطرح مع اعاده التجميع \(1\)$/, 2, false,
    (rng, diff) => pair(rng, span(diff, 2, 3, 3), span(diff, 2, 2, 3)),
    (a, b) => { const r = borrowCols(a, b); return r[0]! && !r[1]; }),
  // «الطرح مع إعادة تجميع المئات»: a hundred becomes ten tens; the ones as well only on hard
  columnOp('sub_regroup_hundreds', /^الطرح مع اعاده التجميع \(2\)$/, 2, false,
    (rng, diff) => pair(rng, 3, span(diff, 2, 3, 3)),
    (a, b, diff) => { const r = borrowCols(a, b); return r[1]! && (diff === 'hard' || !r[0]); }),
  // «طرح عددين كل منهما من ثلاث منازل أحدهما يحوي أصفارًا»: 400 − 156, 503 − 278
  columnOp('sub_zeros_g2', /^الطرح مع وجود اصفار$/, 2, false,
    (rng, diff) => [int(rng, 2, 9) * 100 + (diff === 'easy' ? 0 : int(rng, 0, 9)), ofLen(rng, 3)],
    (a, b) => borrowCols(a, b)[0]!),
  // Grade 3 «جمع عددين من ثلاث منازل مع إعادة تجميع المئات»: the hundreds carry into a thousand
  columnOp('add_regroup_g3_hundreds', /^الجمع مع اعاده التجميع 1$/, 3, true,
    rng => pair(rng, 3, 3),
    (a, b, diff) => { const c = carryCols(a, b); return c[2]! && count(c) <= span(diff, 1, 2, 3); }),
  // «جمع عددين كل منهما مكون من أربع منازل مع إعادة التجميع»
  columnOp('add_regroup_g3_four', /^الجمع مع اعاده التجميع 2$/, 3, true,
    rng => pair(rng, 4, 4),
    (a, b, diff) => { const n = count(carryCols(a, b)); return a + b <= 9999 && n >= span(diff, 1, 1, 2) && n <= span(diff, 1, 2, 3); }),
  // «طرح عددين كل منهما مكون من 4 منازل مع إعادة التجميع»
  columnOp('sub_regroup_g3', /^الطرح مع اعاده التجميع$/, 3, false,
    rng => pair(rng, 4, 4),
    (a, b, diff) => { const n = count(borrowCols(a, b)); return n >= span(diff, 1, 1, 2) && n <= span(diff, 1, 2, 3); }),
  // «طرح عددين كل منهما مكون من 4 منازل أحدهما يحوي أصفارًا»: 5003 − 1256, 7040 − 2685
  columnOp('sub_zeros_g3', /^الطرح مع وجود اصفار$/, 3, false,
    (rng, diff) => {
      const [h, t] = pick(rng, diff === 'easy' ? [[0, 0]] : [[0, 0], [0, -1], [-1, 0]]);
      const o = diff === 'easy' && rng() < 0.5 ? 0 : int(rng, 0, 9);
      return [int(rng, 2, 9) * 1000 + (h === 0 ? 0 : int(rng, 1, 9)) * 100 + (t === 0 ? 0 : int(rng, 1, 9)) * 10 + o, ofLen(rng, 4)];
    },
    (a, b) => { const x = colDigits(a), r = borrowCols(a, b); return [1, 2].some(i => x[i] === 0 && r[i - 1]); }),
];

const twoWay = T('two_way_table', /^الجدول ذو الاتجاهين$/, [3, 3], ({ rng }) => {
  // 3–9 in each cell, so «أولاد» / «بنات» is always the right plural
  const bt = int(rng, 3, 9), bj = int(rng, 3, 9), gt = int(rng, 3, 9), gj = int(rng, 3, 9), kind = pick(rng, [0, 1, 2]);
  if (kind === 1) {
    // a cell is missing and the row total is given: total − the other cell
    const cell = int(rng, 0, 3), v = [bt, bj, gt, gj], ans = v[cell]!, other = v[cell ^ 1]!, show = (i: number) => (i === cell ? '___' : String(v[i]));
    return { eq: `${bt}, ${bj}, ${gt}, ${gj}`, answer: String(ans), wrongs: ints(ans, [ans + other, ans + 2 * other, other, ans + 1, ans - 1]), ar: `جدول ذو اتجاهين عن المشروب المفضل: الأولاد: الشاي ${show(0)}، العصير ${show(1)}، المجموع ${bt + bj}. البنات: الشاي ${show(2)}، العصير ${show(3)}، المجموع ${gt + gj}. ما العدد المفقود في الجدول؟`, en: `A two-way table of favourite drinks: boys: tea ${show(0)}, juice ${show(1)}, total ${bt + bj}. Girls: tea ${show(2)}, juice ${show(3)}, total ${gt + gj}. What is the missing number in the table?` };
  }
  if (kind === 2) {
    // add along each row, then compare the rows
    const fb = bt, fg = gt, sb = bj, sg = gj, f = fb + fg, w = sb + sg;
    if (f === w) return twoWay.make({ rng, diff: 'easy', grade: 3 });
    const footballMore = f > w, diff = Math.abs(f - w);
    return { eq: `${fb}, ${fg}, ${sb}, ${sg}`, answer: String(diff), wrongs: ints(diff, [f + w, Math.abs(fb - sb), Math.abs(fg - sg), diff + 1, diff - 1]), ar: `جدول ذو اتجاهين عن الرياضة المفضلة: كرة القدم يحبها ${fb} أولاد و ${fg} بنات، والسباحة يحبها ${sb} أولاد و ${sg} بنات. بكم يزيد عدد محبي ${footballMore ? 'كرة القدم' : 'السباحة'} على عدد محبي ${footballMore ? 'السباحة' : 'كرة القدم'}؟`, en: `A two-way table of favourite sports: football is liked by ${fb} boys and ${fg} girls, swimming by ${sb} boys and ${sg} girls. How many more like ${footballMore ? 'football than swimming' : 'swimming than football'}?` };
  }
  const head = `في صف: ${bt} أولاد يحبون الشاي و ${bj} أولاد يحبون العصير، و ${gt} بنات يحببن الشاي و ${gj} بنات يحببن العصير`;
  const headEn = `In a class: ${bt} boys like tea and ${bj} boys like juice; ${gt} girls like tea and ${gj} girls like juice`;
  const k = pick(rng, [0, 1, 2, 3]);
  const [v, ar, en] = k === 0 ? [bt + bj, 'كم ولدًا في الصف؟', 'How many boys are in the class?'] : k === 1 ? [gt + gj, 'كم بنتًا في الصف؟', 'How many girls are in the class?'] : k === 2 ? [bj + gj, 'كم طالبًا يحبون العصير؟', 'How many students like juice?'] : [bt + bj + gt + gj, 'كم طالبًا في الصف؟', 'How many students are in the class?'];
  return { eq: `${bt}, ${bj}, ${gt}, ${gj}`, answer: String(v), wrongs: ints(v, [v + 1, v - 1, bt + gt, bj + gt, v + 2]), ar: `${head}. ${ar}`, en: `${headEn}. ${en}` };
});

// ─── lines, angles ──────────────────────────────────────────────────────────

const LINE_PARTS: Array<[string, number]> = [['القطعة المستقيمة', 2], ['الشعاع', 1], ['المستقيم', 0]];
const LINE_DESC: Array<[string, string, string]> = [
  ['جزء من المستقيم له نقطتا نهاية', 'قطعة مستقيمة', 'a part of a line with two endpoints'],
  ['جزء من المستقيم له نقطة بداية واحدة، ويمتد بلا نهاية في اتجاه واحد', 'شعاع', 'a part of a line with one starting point that goes on forever in one direction'],
  ['خط مستقيم يمتد بلا نهاية في الاتجاهين، وليس له نقطة نهاية', 'مستقيم', 'a straight line that goes on forever both ways and has no endpoint'],
  ['شكل يحدّد موقعًا، وليس له طول', 'نقطة', 'a mark that shows a place and has no length'],
];
/** «قطعة مستقيمة واحدة / قطعتان مستقيمتان / 3 قطع مستقيمة» and the same for rays and lines. */
const segs = (n: number) => (n === 1 ? 'قطعة مستقيمة واحدة' : n === 2 ? 'قطعتان مستقيمتان' : `${n} قطع مستقيمة`);
const rays = (n: number) => (n === 1 ? 'شعاع واحد' : n === 2 ? 'شعاعان' : `${n} أشعة`);
const lines = (n: number) => (n === 1 ? 'مستقيم واحد' : n === 2 ? 'مستقيمان' : `${n} مستقيمات`);
const pointLineRay = T('point_line_ray', /^النقطه والمستقيم والشعاع$/, [3, 3], ({ rng }) => {
  const kind = pick(rng, [0, 1, 2]);
  if (kind === 1) {
    // from the description to the name
    const [desc, ans, en] = pick(rng, LINE_DESC);
    return { eq: desc, answer: ans, wrongs: LINE_DESC.map(l => l[1]).filter(x => x !== ans), ar: `${desc}. ماذا يسمّى هذا الشكل؟`, en: `${en} (Arabic). What is it called? (نقطة = point, مستقيم = line, شعاع = ray, قطعة مستقيمة = line segment)` };
  }
  if (kind === 2) {
    // endpoints of a whole drawing: 2 for each segment, 1 for each ray, none for a line
    const sg = int(rng, 1, 4), ry = int(rng, 1, 4), ln = int(rng, 0, 2), ans = 2 * sg + ry;
    const parts = [segs(sg), rays(ry), ...(ln ? [lines(ln)] : [])];
    return { eq: `${sg}, ${ry}, ${ln}`, answer: String(ans), wrongs: ints(ans, [sg + ry + ln, sg + ry, 2 * sg + ry + 2 * ln, ans + 1, ans - 1]), ar: `في رسم ${parts.map((x, i) => (i === 0 ? x : /^\d/.test(x) ? ` و ${x}` : ` و${x}`)).join('')}، ولا يلتقي أي منها بغيره. كم نقطة نهاية في الرسم كله؟`, en: `A drawing has ${sg} line segment${sg === 1 ? '' : 's'}, ${ry} ray${ry === 1 ? '' : 's'}${ln ? ` and ${ln} line${ln === 1 ? '' : 's'}` : ''}, none touching another. How many endpoints are in the whole drawing?` };
  }
  const [name, n] = pick(rng, LINE_PARTS);
  return { eq: name, answer: String(n), wrongs: ints(n, [n + 1, n + 2, 3, n === 0 ? 4 : n - 1]), ar: `كم نقطة نهاية ${li(name)}؟`, en: `How many endpoints does ${name === 'الشعاع' ? 'a ray' : name === 'المستقيم' ? 'a line' : 'a line segment'} have?` };
});

const ANGLE_NAMES = ['حادة', 'قائمة', 'منفرجة'];
/**
 * Grade 3 names an angle by comparing it with a right angle — the corner of a page — and
 * measures nothing: degrees and the protractor are Grade 4's «قياس الزوايا ورسمها» («بالدرجات»).
 * This generator printed «زاوية قياسها 112°» in seven of ten questions (held back from the
 * ready-made sheets, 2026-11-20); it now asks by comparison, by things around us, by the
 * hands of a clock, and by counting the angles of a shape.
 */
const ANGLE_COMPARE: Array<[string, number, string]> = [
  ['زاوية أصغر من الزاوية القائمة', 0, 'an angle smaller than a right angle'],
  ['زاوية تنطبق تمامًا على ركن الورقة', 1, 'an angle that fits the corner of a sheet of paper exactly'],
  ['زاوية أكبر من الزاوية القائمة، وأصغر من نصف دورة', 2, 'an angle bigger than a right angle but less than half a turn'],
];
const ANGLE_THINGS: Array<[string, number, string]> = [
  // each carries its own preposition: «ما نوع الزاوية عند… / بين…؟»
  ['عند ركن صفحة الكتاب', 1, 'the corner of a book page'],
  ['بين أرض الغرفة وجدارها', 1, 'the angle between the floor and a wall'],
  ['عند ركن السبورة', 1, 'the corner of the board'],
  ['عند رأس قطعة بيتزا مثلثة صغيرة', 0, 'the tip of a thin slice of pizza'],
  ['بين شفرتي مقص مفتوح قليلًا', 0, 'a pair of scissors opened a little'],
  ['بين مسند كرسي يميل إلى الخلف ومقعده', 2, 'the back of a reclining chair and its seat'],
];
const SHAPE_ANGLES: Array<[string, number, string]> = [
  ['كم زاوية في المثلث؟', 3, 'How many angles does a triangle have?'],
  ['كم زاوية قائمة في المستطيل؟', 4, 'How many right angles does a rectangle have?'],
  ['كم زاوية قائمة في المربع؟', 4, 'How many right angles does a square have?'],
  ['كم زاوية في الشكل الخماسي؟', 5, 'How many angles does a pentagon have?'],
];
const angleG3 = T('angle_kind_g3', /^الزوايا$/, [3, 3], ({ rng }) => {
  const ask = pick(rng, [0, 1, 2, 2, 3]);
  if (ask === 3) {
    const [q, n, en] = pick(rng, SHAPE_ANGLES);
    return { eq: q, answer: String(n), wrongs: ints(n, [n + 1, n - 1, n + 2, 2 * n]), ar: q, en };
  }
  if (ask === 0 || ask === 1) {
    const [desc, t, en] = pick(rng, ask === 0 ? ANGLE_COMPARE : ANGLE_THINGS);
    return { eq: desc, answer: ANGLE_NAMES[t]!, wrongs: [...ANGLE_NAMES.filter((_, i) => i !== t), 'مستقيمة'], ar: ask === 0 ? `${desc}. ما نوعها؟` : `ما نوع الزاوية ${desc}؟`, en: `${en}: what kind of angle is it? (Arabic)` };
  }
  // the hands of a clock on the hour, by how far apart they are — no degrees are printed:
  // an hour is a twelfth of a turn, so 3 hours apart is a right angle (never 6:00, a straight one)
  const h = pick(rng, [1, 2, 3, 4, 5, 7, 8, 9, 10, 11]), apart = Math.min(h, 12 - h), t = apart < 3 ? 0 : apart === 3 ? 1 : 2;
  return { eq: `${h}:00`, answer: ANGLE_NAMES[t]!, wrongs: [...ANGLE_NAMES.filter((_, i) => i !== t), 'مستقيمة'], ar: `تشير الساعة إلى ${h}:00. ما نوع الزاوية الصغرى بين عقربي الساعة؟`, en: `A clock shows ${h}:00. What kind of angle is the smaller angle between its hands? (حادة = acute, قائمة = right, منفرجة = obtuse, مستقيمة = straight)` };
});

const LINE_REL: Array<[string, string]> = [['مستقيمان لا يلتقيان مهما امتدّا', 'متوازيان'], ['مستقيمان يلتقيان في نقطة واحدة وزاوية التقاطع بينهما قائمة', 'متعامدان'], ['مستقيمان يلتقيان في نقطة واحدة وزاوية التقاطع بينهما ليست قائمة', 'متقاطعان']];
const LINE_THINGS: Array<[string, string, string]> = [
  ['قضيبا سكة القطار', 'متوازيان', 'the two rails of a railway track'],
  ['الحافتان الطويلتان للمسطرة', 'متوازيان', 'the two long edges of a ruler'],
  ['حافتان متجاورتان لصفحة الكتاب', 'متعامدان', 'two edges of a book page that meet at a corner'],
  ['خطّا إشارة الجمع (+)', 'متعامدان', 'the two strokes of a plus sign (+)'],
  ['شفرتا المقص وهو مفتوح قليلًا', 'متقاطعان', 'the two blades of a pair of scissors opened a little'],
];
const lineRelations = (id: string, match: RegExp, grade: number) => T(id, match, [grade, grade], ({ rng }) => {
  const kind = pick(rng, [0, 1, 2]), NAMES = ['متوازيان', 'متعامدان', 'متقاطعان'];
  if (kind === 1) {
    // a pair of lines in the things around us
    const [thing, ans, en] = pick(rng, LINE_THINGS);
    return { eq: thing, answer: ans, wrongs: [...NAMES.filter(x => x !== ans), 'منحنيان'], ar: `${thing}: هل هما متوازيان أم متعامدان أم متقاطعان؟`, en: `${en} (Arabic): are they parallel, perpendicular or intersecting? (متوازيان = parallel, متعامدان = perpendicular, متقاطعان = intersecting)` };
  }
  if (kind === 2) {
    // two crossing lines make four angles: all right if perpendicular, else two acute and two obtuse
    const perp = rng() < 0.5, ask = pick(rng, ANGLE_NAMES), ans = perp ? (ask === 'قائمة' ? 4 : 0) : ask === 'قائمة' ? 0 : 2;
    return { eq: `${perp}, ${ask}`, answer: String(ans), wrongs: ints(ans, [4, 2, 0, 1, 3].filter(x => x !== ans)), ar: `${perp ? 'مستقيمان متعامدان يتقاطعان في نقطة.' : 'مستقيمان يتقاطعان في نقطة، وليسا متعامدين.'} كم زاوية ${ask} تتكوّن حول نقطة التقاطع؟`, en: `${perp ? 'Two perpendicular lines cross at a point.' : 'Two lines cross at a point and are not perpendicular.'} How many ${ask === 'حادة' ? 'acute' : ask === 'قائمة' ? 'right' : 'obtuse'} angles are formed around the crossing point?` };
  }
  const [desc, name] = pick(rng, LINE_REL);
  return { eq: desc, answer: name, wrongs: [...LINE_REL.map(l => l[1]).filter(x => x !== name), 'منحنيان'], ar: `${desc}: ماذا يسمّيان؟`, en: `${desc} (Arabic): what are they called? (متوازيان = parallel, متعامدان = perpendicular, متقاطعان = intersecting)` };
});

const angleArithmetic = T('angle_measure', /^قياس الزوايا ورسمها$/, [4, 4], ({ rng }) => {
  const a = 5 * int(rng, 2, 16), b = 5 * int(rng, 1, 15), k = pick(rng, [0, 1, 2, 3, 4, 5, 6, 7]);
  // «أستعمل المنقلة لرسم الزاوية وقياسها بالدرجات»: half the items read and draw with a protractor
  // (a reading from 0, from another mark, the two scales, where to mark an angle) — it only added and
  // subtracted angles before (2026-11-21).
  if (k >= 4) {
    const x = 5 * int(rng, 2, 34), deg = (v: number) => `${v}°`;
    if (k === 4) return { eq: `read ${x}`, answer: deg(x), wrongs: wrongsFrom(deg(x), [deg(180 - x), deg(x + 10), deg(x - 10)], j => deg(x + 5 * Math.abs(j))), ar: `وُضعت المنقلة على زاوية بحيث ينطبق أحد ضلعيها على العدد 0، ويمرّ الضلع الآخر بالعدد ${x} على التدريج نفسه. ما قياس الزاوية؟`, en: `A protractor is placed on an angle with one arm on 0 and the other arm through ${x} on the same scale. What is the measure of the angle?` };
    if (k === 5) {
      let lo = 5 * int(rng, 1, 15), hi = lo + 5 * int(rng, 2, 15);
      if (hi > 175) { hi = 175; lo = Math.min(lo, 100); }
      const d = hi - lo;
      return { eq: `marks ${lo}, ${hi}`, answer: deg(d), wrongs: wrongsFrom(deg(d), [deg(hi + lo), deg(hi), deg(lo)], j => deg(d + 5 * Math.abs(j))), ar: `ينطبق ضلعا زاوية على المنقلة عند العددين ${lo} و ${hi} على التدريج نفسه. ما قياس الزاوية؟`, en: `The arms of an angle lie on a protractor at ${lo} and ${hi} on the same scale. What is the angle?` };
    }
    if (k === 6) {
      const ac = 5 * int(rng, 2, 17), both = rng() < 0.5 ? [ac, 180 - ac] : [180 - ac, ac];
      return { eq: `scales ${ac}`, answer: deg(ac), wrongs: wrongsFrom(deg(ac), [deg(180 - ac), deg(90 - ac > 0 ? 90 - ac : 10), deg(ac + 10)], j => deg(ac + 5 * Math.abs(j))), ar: `قرأ طالب قياس زاوية حادة على المنقلة فكانت القراءتان على التدريجين ${both[0]}° و ${both[1]}°. ما قياس الزاوية؟`, en: `A pupil read an acute angle on both scales of a protractor and got ${both[0]}° and ${both[1]}°. What is its measure?` };
    }
    return { eq: `draw ${x}`, answer: deg(x), wrongs: wrongsFrom(deg(x), [deg(180 - x), deg(x + 10), deg(x - 10)], j => deg(x + 5 * Math.abs(j))), ar: `لرسم زاوية قياسها ${x}° بالمنقلة بعد وضع مركزها على رأس الزاوية وقاعدتها على أحد الضلعين، عند أي عدد على التدريج الذي يبدأ من الصفر نعلّم النقطة؟`, en: `To draw a ${x}° angle with a protractor, centred on the vertex with its base on one arm, which number on the scale that starts at 0 do you mark?` };
  }
  if (k === 0) { const s = a + b; return { eq: `${a}, ${b}`, answer: `${s}°`, wrongs: wrongsFrom(`${s}°`, [`${Math.abs(a - b)}°`, `${s + 10}°`, `${180 - s > 0 ? 180 - s : 5}°`], j => `${s + 5 * Math.abs(j)}°`), ar: `رُسمت زاويتان متجاورتان قياسهما ${a}° و ${b}°. ما قياس الزاوية الكلية؟`, en: `Two adjacent angles measure ${a}° and ${b}°. What is the total angle?` }; }
  if (k === 1) {
    // measure, then name the type (student book p.93: «أجد قياس الزوايا… وأحدد نوعها»; the types by
    // measure are lesson 1's, p.88). It asked for the angle next to one on a straight line until
    // 2026-12-17 — Grade 5's «مجموع الزوايا على مستقيم وحول نقطة», not this lesson.
    const TYPES = ['حادة', 'قائمة', 'منفرجة', 'مستقيمة'], t = pick(rng, [0, 0, 1, 2, 2, 3]);
    const x = t === 0 ? 5 * int(rng, 2, 17) : t === 1 ? 90 : t === 2 ? 5 * int(rng, 19, 35) : 180;
    return { eq: `type ${x}`, answer: TYPES[t]!, wrongs: TYPES.filter((_, i) => i !== t), ar: `قاس طالب زاوية بالمنقلة فوجد أن قياسها ${x}°. ما نوع هذه الزاوية؟`, en: `A pupil measured an angle with a protractor and found ${x}°. What kind of angle is it? (حادة = acute, قائمة = right, منفرجة = obtuse, مستقيمة = straight)` };
  }
  if (k === 2) {
    // an obtuse angle read on the wrong scale (student book p.93 Q6, «يقول معتز إن قياس ∠ABC… 130°.
    // هل قوله صواب؟»). It asked for the angle that makes up a right angle until 2026-12-18, which
    // is not this lesson's objective either.
    const x = 5 * int(rng, 2, 17), right = 180 - x;
    return { eq: `misread ${x}`, answer: `${right}°`, wrongs: wrongsFrom(`${right}°`, [`${x}°`, `${right + 10}°`, `${right - 10}°`], j => `${right + 5 * Math.abs(j)}°`), ar: `قاس معتز زاوية منفرجة بالمنقلة فقال إن قياسها ${x}°، لكنه قرأ العدد على التدريج الآخر. ما القياس الصحيح للزاوية؟`, en: `Mutaz measured an obtuse angle with a protractor and said it was ${x}°, but he read the number on the other scale. What is the correct measure?` };
  }
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === lo) return angleArithmetic.make({ rng, diff: 'easy', grade: 4 });
  return { eq: `${hi}, ${lo}`, answer: `${hi - lo}°`, wrongs: wrongsFrom(`${hi - lo}°`, [`${hi + lo}°`, `${hi}°`, `${lo}°`], j => `${hi - lo + 5 * Math.abs(j)}°`), ar: `ما الفرق بين زاويتين قياسهما ${hi}° و ${lo}°؟`, en: `What is the difference between angles of ${hi}° and ${lo}°?` };
});

// ─── patterns, tables, money, time, measurement ─────────────────────────────

const numberPatterns = T('number_patterns_g4', /^الانماط$/, [4, 4], ({ rng, diff }) => {
  const d = int(rng, 2, span(diff, 6, 9, 12)), a = int(rng, 1, 30), up = rng() < 0.7 || a < 5 * d;
  const seq = [0, 1, 2, 3].map(i => (up ? a + i * d : a + 4 * d - i * d));
  const next = up ? seq[3]! + d : seq[3]! - d;
  const k = pick(rng, [0, 1, 2, 3]);
  const rule = `${up ? '+' : '−'}${d}`;
  if (k === 2) return { eq: seq.join(', '), answer: String(seq[2]), wrongs: ints(seq[2]!, [seq[2]! + d, seq[2]! - d, seq[1]! + 1, seq[3]! + d]), ar: `ما العدد المفقود في النمط: ${seq[0]}، ${seq[1]}، ___، ${seq[3]}؟`, en: `What is the missing number in the pattern ${seq[0]}, ${seq[1]}, ___, ${seq[3]}?` };
  if (k === 3) {
    // the rule is given: build the pattern from its first number to the fifth
    const fifth = up ? seq[0]! + 4 * d : seq[0]! - 4 * d;
    return { eq: `${seq[0]}, ${rule}`, answer: String(fifth), wrongs: ints(fifth, [up ? fifth + d : fifth - d, up ? fifth - d : fifth + d, up ? seq[0]! + 5 * d : seq[0]! - 5 * d, seq[0]! + d]), ar: `نمط يبدأ بالعدد ${seq[0]}، وقاعدته «${up ? 'أضف' : 'اطرح'} ${d}». ما العدد الخامس في النمط؟`, en: `A pattern starts at ${seq[0]} and its rule is «${up ? 'add' : 'subtract'} ${d}». What is the fifth number in the pattern?` };
  }
  if (k === 0) return { eq: seq.join(', '), answer: String(next), wrongs: ints(next, [next + d, next - d, seq[3]! + 1, up ? next - 1 : next + 1]), ar: `ما العدد التالي في النمط: ${seq.join('، ')}، ___؟`, en: `What number comes next in the pattern ${seq.join(', ')}, ___?` };
  return { eq: seq.join(', '), answer: rule, wrongs: wrongsFrom(rule, [`${up ? '−' : '+'}${d}`, `${up ? '+' : '−'}${d + 1}`, `${up ? '+' : '−'}${d - 1 > 0 ? d - 1 : d + 2}`, `×${d}`], j => `${up ? '+' : '−'}${d + 1 + Math.abs(j)}`), ar: `ما قاعدة النمط: ${seq.join('، ')}؟`, en: `What is the rule of the pattern ${seq.join(', ')}?` };
});

const inputOutput = T('input_output', /^جداول المدخلات والمخرجات$/, [4, 4], ({ rng, diff }) => {
  const mul = rng() < 0.5, c = int(rng, 2, span(diff, 5, 8, 9));
  const f = (x: number) => (mul ? x * c : x + c);
  const xs = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4);
  const [x1, x2, x3, q] = xs as [number, number, number, number];
  const rule = mul ? `ضرب في ${c}` : `جمع ${c}`;
  if (rng() < 0.3) {
    // work backwards: the rule and an output are known, find the input
    const y = f(q);
    return { eq: `${rule}, ${y}`, answer: String(q), wrongs: ints(q, mul ? [y * c, y - c, y, q + 1] : [y + c, y, q + 1, q - 1]), ar: `جدول مدخلات ومخرجات قاعدته «${rule}». ما المدخل إذا كان المخرج ${y}؟`, en: `An input–output table has the rule «${mul ? `multiply by ${c}` : `add ${c}`}». What is the input when the output is ${y}?` };
  }
  if (rng() < 0.7) return { eq: `${x1}, ${x2}, ${x3}, ${q}`, answer: String(f(q)), wrongs: ints(f(q), [mul ? q + c : q * c, f(q) + 1, f(q) - 1, f(q) + c]), ar: `جدول مدخلات ومخرجات: المدخل ${x1} ← المخرج ${f(x1)}، والمدخل ${x2} ← المخرج ${f(x2)}، والمدخل ${x3} ← المخرج ${f(x3)}. ما المخرج عندما يكون المدخل ${q}؟`, en: `Input–output table: input ${x1} gives output ${f(x1)}, input ${x2} gives ${f(x2)}, input ${x3} gives ${f(x3)}. What is the output when the input is ${q}?` };
  const alt = mul ? `جمع ${c}` : `ضرب في ${c}`;
  return { eq: `${x1}, ${x2}`, answer: rule, wrongs: [alt, mul ? `ضرب في ${c + 1}` : `جمع ${c + 1}`, `طرح ${c}`], ar: `جدول مدخلات ومخرجات: المدخل ${x1} ← المخرج ${f(x1)}، والمدخل ${x2} ← المخرج ${f(x2)}. ما القاعدة؟`, en: `Input–output table: input ${x1} gives output ${f(x1)} and input ${x2} gives ${f(x2)}. What is the rule? (جمع = add, ضرب في = multiply by)` };
});

const decimalMoney = T('decimal_money', /^الاعداد العشريه والنقود$/, [4, 4], ({ rng, diff }) => {
  const a = int(rng, 105, span(diff, 450, 900, 1900)), b = int(rng, 105, span(diff, 450, 900, 1900)), k = pick(rng, [0, 1, 2]);
  // Prices are never a whole number of dinars (that would print «2 دينارًا»); the amount
  // paid is, and takes the counted noun: «5 دنانير», «15 دينارًا».
  if (a % 100 === 0 || b % 100 === 0) return decimalMoney.make({ rng, diff, grade: 4 });
  const dec = (v: number) => fmtDec(v, 2);
  const money = (v: number) => (v % 100 === 0 ? dinars(v / 100) : `${dec(v)} دينارًا`);
  if (k === 0) return { eq: `${dec(a)}, ${dec(b)}`, answer: dec(a + b), wrongs: wrongsFrom(dec(a + b), [dec(a + b + 10), dec(a + b - 10), dec(Math.abs(a - b)), dec(a + b + 100)], j => dec(a + b + Math.abs(j))), ar: `اشترى سامر قلمًا بـ ${dec(a)} دينارًا ودفترًا بـ ${dec(b)} دينارًا. كم دينارًا دفع؟`, en: `Sami bought a pen for ${dec(a)} dinars and a notebook for ${dec(b)} dinars. How many dinars did he pay?` };
  if (k === 1) { const pay = Math.ceil((a + 1) / 500) * 500, change = pay - a; return { eq: `${dec(pay)}, ${dec(a)}`, answer: dec(change), wrongs: wrongsFrom(dec(change), [dec(change + 10), dec(change > 10 ? change - 10 : change + 20), dec(pay + a), dec(change + 50)], j => dec(change + Math.abs(j))), ar: `دفع خالد ${money(pay)} ثمن سلعة ثمنها ${dec(a)} دينارًا. كم دينارًا يستردّ؟`, en: `Khaled pays ${dec(pay)} dinars for an item costing ${dec(a)} dinars. How many dinars does he get back?` }; }
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === lo) return decimalMoney.make({ rng, diff, grade: 4 });
  return { eq: `${dec(a)}, ${dec(b)}`, answer: dec(hi), wrongs: wrongsFrom(dec(hi), [dec(lo), dec(hi + 10), dec(hi - 10), dec(hi + lo)], j => dec(hi + Math.abs(j))), ar: `أي المبلغين أكبر: ${dec(a)} دينارًا أم ${dec(b)} دينارًا؟ (اكتب المبلغ الأكبر)`, en: `Which amount is larger: ${dec(a)} dinars or ${dec(b)} dinars? (write the larger amount)` };
});

/** The three Grade 1 coin lessons used to share one bank; each now asks its own thing. */
const coins = (id: string, match: RegExp) => T(id, match, [1, 1], ({ rng }) => {
  // counts of 3 or more, so «3 قطع», never «2 قطع» (it is «قطعتان»)
  const v = pick(rng, [5, 10]), n = int(rng, 3, 6), w = v === 5 ? 10 : 5, m = int(rng, 3, 4);
  const k = id === 'coins_a' ? pick(rng, [0, 1, 5]) : id === 'coins_b' ? pick(rng, [2, 4, 6]) : pick(rng, [3, 7, 8]);
  if (k === 5) {
    // telling the coins apart: which is worth more
    const [x, y] = shuffle(rng, pick(rng, [[1, 5], [5, 10], [10, 25], [25, 50], [5, 25], [10, 50]] as Array<[number, number]>)), big = Math.max(x!, y!);
    const name = (c: number) => (c === 1 ? 'قرش واحد' : qirsh(c));
    return { eq: `${x}, ${y}`, answer: name(big), wrongs: [name(Math.min(x!, y!)), 'متساويتان', name(x! + y!)], ar: `أيّ القطعتين أكبر قيمة: قطعة ${name(x!)} أم قطعة ${name(y!)}؟`, en: `Which coin is worth more: ${x} qirsh or ${y} qirsh?` };
  }
  if (k === 6) {
    // the same amount made another way: complete it
    const [a, b, gap] = pick(rng, [[10, 10, 5], [10, 5, 10], [25, 10, 15], [10, 10, 30], [25, 5, 20]] as Array<[number, number, number]>), total = a + b + gap;
    return { eq: `${total}, ${a}, ${b}`, answer: String(gap), wrongs: ints(gap, [total, a + b, gap + 5, gap - 5]), ar: `أكمل: ${qirsh(total)} = ${qirsh(a)} + ${qirsh(b)} + ___`, en: `Complete: ${total} qirsh = ${a} qirsh + ${b} qirsh + ___ qirsh` };
  }
  if (k === 7) {
    // not enough yet: how much more
    const have = v * n, price = have + 5 * int(rng, 1, 4);
    return { eq: `${price}, ${have}`, answer: String(price - have), wrongs: ints(price - have, [price, have, price + have, price - have + 5]), word: true, ar: `ثمن قصة ${qirsh(price)}، ومع ليلى ${qirsh(have)} فقط. كم قرشًا ينقصها لتشتري القصة؟`, en: `A story book costs ${price} qirsh and Layla has only ${have} qirsh. How many more qirsh does she need?` };
  }
  if (k === 8) {
    // paying with one kind of coin
    const c = pick(rng, [5, 10]), cnt = int(rng, 3, 6), price = c * cnt;
    return { eq: `${price}, ${c}`, answer: String(cnt), wrongs: ints(cnt, [price, c, cnt + 1, cnt - 1]), word: true, ar: `دفع سامي ثمن عصير ${qirsh(price)} بقطع من فئة ${qirsh(c)} فقط. كم قطعة دفع؟`, en: `Sami pays ${price} qirsh for a juice using only ${c}-qirsh coins. How many coins does he pay?` };
  }
  if (k === 4) {
    // one bigger coin in smaller coins of one kind
    const [big, small] = pick(rng, [[10, 5], [25, 5], [50, 10], [50, 25], [50, 5]] as Array<[number, number]>), c = big / small;
    return { eq: `${big}, ${small}`, answer: String(c), wrongs: ints(c, [c + 1, c - 1, big, c * 2]), ar: `كم قطعة من فئة ${qirsh(small)} تساوي قطعة واحدة من فئة ${qirsh(big)}؟`, en: `How many ${small}-qirsh coins make one ${big}-qirsh coin?` };
  }
  if (k === 3) {
    // buying: what is left after paying
    const total = v * n, p = 5 * int(rng, 1, total / 5 - 1), left = total - p;
    return { eq: `${total}, ${p}`, answer: String(left), wrongs: ints(left, [total + p, total, p, left + 5]), word: true, ar: `مع سامي ${qirsh(total)}، اشترى بها لعبة ثمنها ${qirsh(p)}. كم قرشًا بقي معه؟`, en: `Sami has ${total} qirsh and buys a toy for ${p} qirsh. How many qirsh does he have left?` };
  }
  if (k === 0) return { eq: `${v}, ${n}`, answer: String(v * n), wrongs: ints(v * n, [v + n, v * n + v, n, v * n - 1]), ar: `مع ليلى ${n} قطع نقدية، قيمة كل منها ${v} قروش. كم قرشًا معها؟`, en: `Layla has ${n} coins worth ${v} qirsh each. How many qirsh does she have?` };
  if (k === 1) return { eq: `${v}, ${n}, ${w}, ${m}`, answer: String(v * n + w * m), wrongs: ints(v * n + w * m, [v + n + w + m, v * n, w * m, v * n + w * m + v]), ar: `مع ليلى ${n} قطع من فئة ${v} قروش و ${m} قطع من فئة ${w} قروش. كم قرشًا معها؟`, en: `Layla has ${n} coins of ${v} qirsh and ${m} coins of ${w} qirsh. How many qirsh does she have?` };
  const total = v * n;
  return { eq: `${total}, ${v}`, answer: String(n), wrongs: ints(n, [total, v, n + 1, n - 1]), ar: `كم قطعة من فئة ${v} قروش تلزم لتكوين ${qirsh(total)}؟`, en: `How many coins of ${v} qirsh make ${total} qirsh?` };
});

const dinar = T('dinar', /^الدينار$/, [2, 2], ({ rng }) => {
  const d = int(rng, 2, 9), k = pick(rng, [0, 1, 2, 2, 3, 3]);
  if (k === 2) {
    // change from one dinar: 100 − the price
    const p = 5 * int(rng, 3, 19);
    return { eq: `100, ${p}`, answer: String(100 - p), wrongs: ints(100 - p, [p, 100 + p, 100 - p + 10, 100 - p - 10]), ar: `اشترت ليلى دفترًا بـ ${qirsh(p)}، ودفعت للبائع دينارًا واحدًا. كم قرشًا يعيد لها البائع؟ (الدينار الواحد = 100 قرش)`, en: `Layla buys a notebook for ${p} qirsh and pays one dinar. How many qirsh change does she get? (1 dinar = 100 qirsh)` };
  }
  if (k === 3) {
    // a price in dinars, money in qirsh: how much more is needed
    const price = int(rng, 2, 5), m = 10 * int(rng, 1, 9), have = price * 100 - m;
    return { eq: `${price}, ${have}`, answer: String(m), wrongs: ints(m, [100 - m, m + 100, m + 10, m - 10]), ar: `ثمن لعبة ${dinars(price)}، ومع رامي ${qirsh(have)}. كم قرشًا ينقصه ليشتري اللعبة؟ (الدينار الواحد = 100 قرش)`, en: `A toy costs ${price} dinars and Rami has ${have} qirsh. How many more qirsh does he need to buy it? (1 dinar = 100 qirsh)` };
  }
  if (k === 0) return { eq: `${d}`, answer: String(d * 100), wrongs: ints(d * 100, [d * 10, d, d * 100 + 100, d * 100 - 100].filter(v => v > 0 && v <= 999)), ar: `إذا كان الدينار الواحد = 100 قرش فكم قرشًا في ${dinarsAfterPreposition(d)}؟`, en: `If 1 dinar = 100 qirsh, how many qirsh are in ${d} dinars?` };
  return { eq: `${d * 100}`, answer: String(d), wrongs: ints(d, [d * 10, d + 1, d - 1, d * 100]), ar: `إذا كان الدينار الواحد = 100 قرش فكم دينارًا في ${d * 100} قرش؟`, en: `If 1 dinar = 100 qirsh, how many dinars are in ${d * 100} qirsh?` };
});
const banknotes = T('banknotes', /^فئات النقود الورقيه$/, [2, 2], ({ rng }) => {
  // 3 or more notes, so «${n} أوراق» is right as written (two would be «ورقتان»).
  const f = pick(rng, [5, 10, 20]), n = int(rng, 3, 6), g = pick(rng, [1, 5, 10].filter(x => x !== f)), m = int(rng, 3, 4), k = pick(rng, [0, 1, 2]);
  if (k === 0) return { eq: `${f}, ${n}`, answer: String(f * n), wrongs: ints(f * n, [f + n, f * n + f, f * n - n, n]), ar: `كم دينارًا في ${n} أوراق نقدية من فئة ${dinars(f)}؟`, en: `How many dinars are in ${n} banknotes of ${f} dinars?` };
  if (k === 1) return { eq: `${f}, ${n}, ${g}, ${m}`, answer: String(f * n + g * m), wrongs: ints(f * n + g * m, [f + n + g + m, f * n, g * m, f * n + g * m + g]), ar: `مع سلمى ${n} أوراق من فئة ${dinars(f)} و ${m} أوراق من فئة ${dinars(g)}. كم دينارًا معها؟`, en: `Salma has ${n} notes of ${f} dinars and ${m} notes of ${g} dinar${g === 1 ? '' : 's'}. How many dinars does she have?` };
  const total = f * n;
  return { eq: `${total}, ${f}`, answer: String(n), wrongs: ints(n, [total, f, n + 1, n - 1]), ar: `كم ورقة من فئة ${dinars(f)} تلزم لدفع ${dinars(total)}؟`, en: `How many ${f}-dinar notes are needed to pay ${total} dinars?` };
});

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const weekDays = T('week_days', /^ايام الاسبوع$/, [1, 1], ({ rng }) => {
  const i = int(rng, 0, 6), k = pick(rng, [0, 1, 2, 3, 3, 4, 4]);
  if (k === 3) {
    // a day's place in the week
    const ans = ORD[i]!;
    return { eq: DAYS[i]!, answer: ans, wrongs: [ORD[(i + 1) % 7]!, ORD[(i + 6) % 7]!, ORD[(i + 2) % 7]!], ar: `إذا بدأ الأسبوع بيوم الأحد، فما ترتيب يوم ${DAYS[i]} بين أيام الأسبوع؟`, en: `If the week starts on Sunday, what is the place of ${DAYS[i]} in the week? (answer with an Arabic ordinal: الأول = first, الثاني = second, …)` };
  }
  if (k === 4) {
    // two steps from yesterday to tomorrow (or back)
    const fwd = rng() < 0.5, ans = DAYS[(i + (fwd ? 2 : 5)) % 7]!;
    return { eq: DAYS[i]!, answer: ans, wrongs: [DAYS[(i + (fwd ? 1 : 6)) % 7]!, DAYS[i]!, DAYS[(i + (fwd ? 3 : 4)) % 7]!], ar: fwd ? `إذا كان أمس يوم ${DAYS[i]}، فما اليوم غدًا؟` : `إذا كان غدًا يوم ${DAYS[i]}، فما اليوم أمس؟`, en: fwd ? `If yesterday was ${DAYS[i]}, what day is tomorrow? (Arabic day names)` : `If tomorrow is ${DAYS[i]}, what day was yesterday? (Arabic day names)` };
  }
  if (k === 0) return { eq: DAYS[i]!, answer: DAYS[(i + 1) % 7]!, wrongs: others(rng, DAYS[(i + 1) % 7]!, DAYS), ar: `ما اليوم الذي يأتي بعد يوم ${DAYS[i]}؟`, en: `Which day comes after ${DAYS[i]}?` };
  if (k === 1) return { eq: DAYS[i]!, answer: DAYS[(i + 6) % 7]!, wrongs: others(rng, DAYS[(i + 6) % 7]!, DAYS), ar: `ما اليوم الذي يأتي قبل يوم ${DAYS[i]}؟`, en: `Which day comes before ${DAYS[i]}?` };
  return { eq: '', answer: '7', wrongs: ['5', '6', '10'], ar: 'كم يومًا في الأسبوع؟', en: 'How many days are in a week?' };
});

/** How the hour is read aloud: «السابعة والنصف». */
const HOUR_W = ['الواحدة', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة'];
const hourTime = (id: string, match: RegExp, half: boolean) => T(id, match, [1, 1], ({ rng }) => {
  const h = int(rng, 1, 11);
  const pad = (m: number) => String(m).padStart(2, '0');
  if (!half) {
    const k = pick(rng, [0, 1, 2]);
    if (k === 1) {
      // the hands on a clock face, described: minute hand on 12, hour hand on a number
      const ans = `${h}:00`;
      return { eq: ans, answer: ans, wrongs: wrongsFrom(ans, [`12:${pad(5 * h)}`, `${h}:12`, `${h % 12 + 1}:00`, `${(h + 10) % 12 + 1}:00`], q => `${(h + Math.abs(q)) % 12 + 1}:00`), ar: `عقرب الدقائق عند العدد 12، وعقرب الساعات عند العدد ${h}. ما الوقت؟`, en: `The minute hand points to 12 and the hour hand points to ${h}. What time is it?` };
    }
    if (k === 2) {
      // a digital clock read aloud — the book reads whole hours on both clocks, not elapsed time
      const g = int(rng, 1, 12), ans = `${HOUR_W[g - 1]} تمامًا`;
      return { eq: `${g}:00`, answer: ans, wrongs: [`${HOUR_W[g % 12]} تمامًا`, `${HOUR_W[g - 1]} والنصف`, `${HOUR_W[(g + 10) % 12]} تمامًا`], ar: `تعرض ساعة رقمية الوقت ${g}:00. كيف نقرأ هذا الوقت؟`, en: `A digital clock shows ${g}:00. How do we say this time in Arabic?` };
    }
    return { eq: `${h}:00`, answer: `${h}:00`, wrongs: wrongsFrom(`${h}:00`, [`${h % 12 + 1}:00`, `${(h + 10) % 12 + 1}:00`, `${h}:30`], k => `${(h + Math.abs(k)) % 12 + 1}:00`), ar: `الساعة الآن ${HOUR_W[h - 1]} تمامًا. كيف تعرض الساعة الرقمية هذا الوقت؟`, en: `It is ${h} o’clock. How does a digital clock show this time?` };
  }
  const k = pick(rng, [0, 1, 2, 3, 3]);
  if (k === 3) {
    // a digital clock read aloud
    const g = int(rng, 1, 12), ans = `${HOUR_W[g - 1]} والنصف`;
    return { eq: `${g}:30`, answer: ans, wrongs: [`${HOUR_W[g % 12]} والنصف`, `${HOUR_W[g - 1]} تمامًا`, `${HOUR_W[(g + 10) % 12]} والنصف`], ar: `تعرض ساعة رقمية الوقت ${g}:30. كيف نقرأ هذا الوقت؟`, en: `A digital clock shows ${g}:30. How do we say this time in Arabic?` };
  }
  if (k === 1) {
    // the hands of a clock face, described: hour hand halfway between h and the next hour, minute hand on 6
    const g = int(rng, 1, 12), next = g % 12 + 1;
    return { eq: `${g}:30`, answer: `${g}:30`, wrongs: wrongsFrom(`${g}:30`, [`${next}:30`, `${g}:06`, `6:${String((g * 5) % 60).padStart(2, '0')}`, `${g}:00`], j => `${(g + Math.abs(j)) % 12 + 1}:30`), ar: `عقرب الساعات بين ${g} و ${next}، وعقرب الدقائق عند العدد 6. ما الوقت؟`, en: `The hour hand is between ${g} and ${next} and the minute hand points to 6. What time is it?` };
  }
  // reading the time, not elapsed time: the half hour said aloud, shown on a digital clock
  if (k === 2) return { eq: `${h}:30`, answer: `${h}:30`, wrongs: wrongsFrom(`${h}:30`, [`${h}:00`, `${h % 12 + 1}:30`, `${(h + 10) % 12 + 1}:30`, `6:${String(h * 5).padStart(2, '0')}`], j => `${(h + Math.abs(j)) % 12 + 1}:30`), ar: `الساعة الآن ${HOUR_W[h - 1]} والنصف. كيف تعرض الساعة الرقمية هذا الوقت؟`, en: `It is half past ${h}. How does a digital clock show this time?` };
  // where the hour hand is at half past — until 2026-11-20 this asked «ما الوقت بعد نصف ساعة؟», elapsed time, which is Grade 3's
  const pair = (x: number) => `${x} و ${x % 12 + 1}`;
  return { eq: `${h}:30 hour hand`, answer: pair(h), wrongs: wrongsFrom(pair(h), [pair((h + 10) % 12 + 1), pair(h % 12 + 1), `${h} و 6`], j => pair((h + 2 + Math.abs(j)) % 12 + 1)), ar: `الساعة الآن ${h}:30. بين أي عددين يقع عقرب الساعات؟`, en: `It is ${h}:30. Between which two numbers is the hour hand?` };
});

/** «ربع ساعة / نصف ساعة / ثلاثة أرباع الساعة», or «10 دقائق / 25 دقيقة» off the quarter hours. */
const minutesAr = (m: number) => (m === 15 ? 'ربع ساعة' : m === 30 ? 'نصف ساعة' : m === 45 ? 'ثلاثة أرباع الساعة' : m === 60 ? 'ساعة واحدة' : `${m} ${tamyiz(m, 'دقائق', 'دقيقةً', 'دقيقة')}`);
/**
 * Grade 2 «الوقت لأقرب 5 دقائق» / «… لأقرب ربع ساعة»: reading a clock whose minute hand sits on a number
 * (every 5 minutes, or every quarter hour) — the time from the hands, the minutes from the minute hand, where the
 * minute hand points for a time, and which two numbers the hour hand is between. Until 2026-11-15 they also
 * rounded «6:01» to «6:00» and asked how long a lesson lasted, which is Grade 3's «الفترات الزمنية».
 */
const nearestMinutes = (id: string, match: RegExp, step: 5 | 15) => T(id, match, [2, 2], ({ rng }) => {
  const kind = pick(rng, [0, 1, 2, 3]);
  // the minute hand on a number of the clock face: each number is 5 minutes on from the last
  const h = int(rng, 1, 12), m = step * int(rng, 1, 60 / step - 1), mark = m / 5, next = h % 12 + 1;
  const fmt = (x: number, y: number) => `${x}:${String(y).padStart(2, '0')}`;
  if (kind === 1) return { eq: fmt(h, m), answer: fmt(h, m), wrongs: wrongsFrom(fmt(h, m), [fmt(next, m), fmt(h, mark), fmt(h, (m + step) % 60 || step)], j => fmt(h, (m + step * (Math.abs(j) + 1)) % 60)), ar: `عقرب الساعات بين ${h} و ${next}، وعقرب الدقائق عند العدد ${mark}. ما الوقت؟`, en: `The hour hand is between ${h} and ${next} and the minute hand points to ${mark}. What time is it?` };
  if (kind === 2) return { eq: `${mark}`, answer: String(m), wrongs: ints(m, [mark, m + 5, m - 5, mark * 10]), ar: `يشير عقرب الدقائق إلى العدد ${mark}. كم دقيقة مضت بعد رأس الساعة؟`, en: `The minute hand points to ${mark}. How many minutes past the hour is it?` };
  if (kind === 3) {
    // the hour hand has left h and not reached the next number
    const pair = (x: number) => `${x} و ${x % 12 + 1}`, prev = (h + 10) % 12 + 1;
    return { eq: `${fmt(h, m)} hour hand`, answer: pair(h), wrongs: wrongsFrom(pair(h), [pair(prev), pair(next), `${h} و ${mark}`], j => pair((h + 2 + Math.abs(j)) % 12 + 1)), ar: `تشير الساعة إلى ${fmt(h, m)}. بين أي عددين يقع عقرب الساعات؟`, en: `A clock shows ${fmt(h, m)}. Between which two numbers is the hour hand?` };
  }
  // where the minute hand points for a time
  return { eq: `${fmt(h, m)} minute hand`, answer: String(mark), wrongs: ints(mark, [m, h, mark + 1, mark === 1 ? 11 : mark - 1, 12 - mark]), ar: `تشير الساعة إلى ${fmt(h, m)}. إلى أي عدد يشير عقرب الدقائق؟`, en: `A clock shows ${fmt(h, m)}. Which number does the minute hand point to?` };
});

const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const monthsOfYear = T('months', /^اشهر السنه$/, [2, 2], ({ rng }) => {
  // 0/1 the month after or before (one kind), 2 the month by its number, 3 how many months, 4 some months on, 5 the month between two.
  const i = int(rng, 0, 11), k = pick(rng, [0, 1, 2, 3, 4, 5]);
  if (k === 4) {
    const n = int(rng, 2, 6), ans = MONTHS[(i + n) % 12]!;
    return { eq: `${MONTHS[i]} + ${n}`, answer: ans, wrongs: [MONTHS[(i + n + 1) % 12]!, MONTHS[(i + n + 11) % 12]!, MONTHS[i]!], ar: `إذا كان الشهر الحالي ${MONTHS[i]}، فما الشهر بعد ${n === 2 ? 'شهرين' : `${n} أشهر`}؟`, en: `If this month is ${MONTHS[i]}, which month will it be in ${n} months? (Arabic month names)` };
  }
  if (k === 5) {
    const ans = MONTHS[(i + 1) % 12]!;
    return { eq: `${MONTHS[i]} – ${MONTHS[(i + 2) % 12]}`, answer: ans, wrongs: [MONTHS[i]!, MONTHS[(i + 2) % 12]!, MONTHS[(i + 3) % 12]!], ar: `ما الشهر الذي يقع بين شهري ${MONTHS[i]} و ${MONTHS[(i + 2) % 12]}؟`, en: `Which month comes between ${MONTHS[i]} and ${MONTHS[(i + 2) % 12]}? (Arabic month names)` };
  }
  if (k === 0) return { eq: MONTHS[i]!, answer: MONTHS[(i + 1) % 12]!, wrongs: others(rng, MONTHS[(i + 1) % 12]!, MONTHS), ar: `ما الشهر الذي يأتي بعد شهر ${MONTHS[i]}؟`, en: `Which month comes after ${MONTHS[i]}? (Arabic month names)` };
  if (k === 1) return { eq: MONTHS[i]!, answer: MONTHS[(i + 11) % 12]!, wrongs: others(rng, MONTHS[(i + 11) % 12]!, MONTHS), ar: `ما الشهر الذي يأتي قبل شهر ${MONTHS[i]}؟`, en: `Which month comes before ${MONTHS[i]}? (Arabic month names)` };
  if (k === 2) return { eq: `${i + 1}`, answer: MONTHS[i]!, wrongs: others(rng, MONTHS[i]!, MONTHS), ar: `ما الشهر الذي ترتيبه ${i + 1} في السنة (يبدأ العام بكانون الثاني)؟`, en: `Which month is number ${i + 1} of the year (the year starts with كانون الثاني)?` };
  return { eq: '', answer: '12', wrongs: ['10', '11', '13'], ar: 'كم شهرًا في السنة؟', en: 'How many months are in a year?' };
});

/** A school day's events and their usual hour: the clock reads 8:00 for the first lesson and for dinner. */
const DAY_AM: Array<[string, number]> = [['الاستيقاظ', 6], ['الإفطار', 7], ['الحصة الأولى', 8], ['الاستراحة', 10]];
const DAY_PM: Array<[string, number]> = [['الغداء', 2], ['حلّ الواجبات', 5], ['العشاء', 8], ['النوم', 9]];
const amPm = T('am_pm', /^قبل الظهر بعد الظهر$/, [3, 3], ({ rng }) => {
  const a = int(rng, 5, 11), b = int(rng, 1, 9), k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 4) {
    // the objective itself: which event of the day falls before or after noon — one from one list, three from the other
    const pm = rng() < 0.5, [hit, rest] = pm ? [DAY_PM, DAY_AM] : [DAY_AM, DAY_PM];
    const say = ([e, h]: [string, number]) => `${e} الساعة ${h}:00`;
    const ans = say(pick(rng, hit)), wrongs = shuffle(rng, rest).slice(0, 3).map(say);
    return { eq: `${pm ? 'pm' : 'am'}: ${ans}`, answer: ans, wrongs, ar: `أيّ هذه المواعيد في يوم سامي الدراسي يكون ${pm ? 'بعد الظهر' : 'قبل الظهر'}: ${shuffle(rng, [ans, ...wrongs]).join('، ')}؟`, en: `Which of these events in Sami's school day is ${pm ? 'in the afternoon (p.m.)' : 'in the morning (a.m.)'}: ${[ans, ...wrongs].join(', ')}? (Arabic event names)` };
  }
  // No 24-hour clock: «توقيت 24 ساعةً» is new vocabulary in Grade 5's «الزمن» (S2 u9_l3), so Grade 3 stays in the two halves of the day.
  if (k === 2) {
    // across midnight: to bed after noon, up before it
    const p = int(rng, 8, 11), w = int(rng, 5, 7), hrs = 12 - p + w;
    return { eq: `${p} pm → ${w} am`, answer: String(hrs), wrongs: ints(hrs, [p - w, p + w, 12 - p, hrs + 1, hrs - 1]), ar: `نام سامي الساعة ${p}:00 بعد الظهر، واستيقظ الساعة ${w}:00 قبل الظهر من اليوم التالي. كم ساعة نام؟`, en: `Sami went to sleep at ${p}:00 p.m. and woke up at ${w}:00 a.m. the next day. How many hours did he sleep?` };
  }
  if (k === 3) {
    // a morning start that runs past noon
    const s = int(rng, 7, 11), len = int(rng, Math.max(3, 13 - s), 10), end = s + len - 12;
    return { eq: `${s}, ${len}`, answer: String(end), wrongs: ints(end, [s + len, end + 1, end - 1, len]), ar: `بدأت رحلة الساعة ${s}:00 قبل الظهر واستمرت ${len} ساعات. في أي ساعة بعد الظهر انتهت؟ (اكتب العدد قبل «:00»)`, en: `A trip starts at ${s}:00 a.m. and lasts ${len} hours. At what hour p.m. does it end? (write the number before ':00')` };
  }
  if (k === 0) return { eq: `${a}, ${b}`, answer: String(12 - a + b), wrongs: ints(12 - a + b, [b - a > 0 ? b - a : 2, 12 - a, a + b, 12 - a + b + 1]), ar: `بدأ نشاط الساعة ${a}:00 قبل الظهر وانتهى الساعة ${b}:00 بعد الظهر. كم ساعة استغرق؟`, en: `An activity starts at ${a}:00 a.m. and ends at ${b}:00 p.m. How many hours does it last?` };
  // how long until noon, where قبل الظهر ends
  const h = int(rng, 6, 11);
  return { eq: `12 − ${h}`, answer: String(12 - h), wrongs: ints(12 - h, [h, 12 + h, 13 - h, 11 - h, 24 - h]), ar: `الساعة الآن ${h}:00 قبل الظهر. كم ساعة بقيت حتى الساعة 12:00 ظهرًا؟`, en: `It is ${h}:00 a.m. How many hours are left until 12:00 noon?` };
});

const calendar = T('calendar', /^التقويم$/, [3, 3], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]);
  if (k === 0) { const w = int(rng, 2, 8); return { eq: `${w}`, answer: String(w * 7), wrongs: ints(w * 7, [w * 5, w * 6, w * 7 + 1, w + 7]), ar: `كم يومًا في ${weeks(w)}؟`, en: `How many days are in ${w} weeks?` }; }
  if (k === 1) { const d = 7 * int(rng, 2, 8); return { eq: `${d}`, answer: String(d / 7), wrongs: ints(d / 7, [d / 7 + 1, d / 7 - 1, d, d / 7 + 2]), ar: `كم أسبوعًا في ${days(d)}؟`, en: `How many weeks are in ${d} days?` }; }
  const i = int(rng, 0, 6), j = int(rng, 1, 20), ans = DAYS[(i + j) % 7]!;
  return { eq: `${DAYS[i]}, ${j}`, answer: ans, wrongs: others(rng, ans, DAYS), ar: `اليوم ${DAYS[i]}. ما اليوم بعد ${days(j)}؟`, en: `Today is ${DAYS[i]}. Which day will it be after ${j} days? (Arabic day names)` };
});

/**
 * A thing measured in a big non-standard unit, and the big unit is two small
 * ones: how many small units is it? (3–7 big units, so the plural noun fits.)
 */
const UNIT_STORY: Record<string, (n: number) => [string, string]> = {
  length: n => [`طول طاولة ${n} أقلام طويلة، وطول القلم الطويل يساوي طول قلمين قصيرين. كم قلمًا قصيرًا طول الطاولة؟`, `A table is ${n} long pencils long, and a long pencil is as long as two short pencils. How many short pencils long is the table?`],
  mass: n => [`كتلة حقيبة ${n} مكعبات كبيرة، وكتلة المكعب الكبير تساوي كتلة مكعبين صغيرين. كم مكعبًا صغيرًا كتلة الحقيبة؟`, `A bag has the mass of ${n} big cubes, and a big cube has the mass of two small cubes. How many small cubes is the mass of the bag?`],
  capacity: n => [`سعة دلو ${n} أكواب كبيرة، وسعة الكوب الكبير تساوي سعة كوبين صغيرين. كم كوبًا صغيرًا سعة الدلو؟`, `A bucket holds ${n} big cups, and a big cup holds as much as two small cups. How many small cups does the bucket hold?`],
};
/** Three things in order, smallest first, for «A is longer than B…» items. */
const TRIPLES: Record<string, Array<[string, string, string, string]>> = {
  length: [['الممحاة', 'القلم', 'المسطرة', 'The pencil is longer than the eraser and the ruler is longer than the pencil. Which is the longest?'], ['الإصبع', 'الشبر', 'الذراع', 'A hand span is longer than a finger and an arm is longer than a span. Which is the longest?']],
  mass: [['الريشة', 'التفاحة', 'البطيخة', 'An apple is heavier than a feather and a watermelon is heavier than the apple. Which is the heaviest?'], ['القلم', 'الكتاب', 'الحقيبة', 'A book is heavier than a pencil and a bag is heavier than the book. Which is the heaviest?']],
  capacity: [['الملعقة', 'الكوب', 'الدلو', 'A cup holds more than a spoon and a bucket holds more than the cup. Which holds the most?'], ['الفنجان', 'الإبريق', 'الحوض', 'A jug holds more than a small cup and a tub holds more than the jug. Which holds the most?']],
};
const MOST: Record<string, [string, string]> = { length: ['أطول', 'الأطول'], mass: ['أثقل', 'الأثقل'], capacity: ['أكبر سعة', 'الأكبر سعة'] };
/** `what` carries its verb: «قيس طولا» (two lengths are a dual, masculine), «قيست كتلتا», «قيست سعتا». */
const compareMeasure = (id: string, match: RegExp, what: string, bigWord: string, en: string, big: string, what3: string) => T(id, match, [1, 1], ({ rng }) => {
  const a = int(rng, 2, 14); let b = int(rng, 2, 14); while (b === a) b = int(rng, 2, 14);
  // comparing and ordering only; measuring with a non-standard unit is the next lesson (`unitsNonStd`)
  const k = pick(rng, [0, 1, 2]);
  if (rng() < 0.3) {
    // two comparisons, then the extreme of three: no numbers, the book's own way of comparing
    const [x, y, z, er] = pick(rng, TRIPLES[en]!), most = MOST[en]!;
    return { eq: `${x} ${y} ${z}`, answer: z, wrongs: [x, y, 'متساوية'], ar: `${y} ${most[0]} من ${x}، و${z} ${most[0]} من ${y}. أيّها ${most[1]}؟`, en: `${er}` };
  }
  if (k === 2) {
    // order three things: ascending puts the smallest first, descending the largest
    let c = int(rng, 2, 14); while (c === a || c === b) c = int(rng, 2, 14);
    const up = rng() < 0.5, xs = [a, b, c], r = up ? Math.min(...xs) : Math.max(...xs);
    return { eq: `${a}, ${b}, ${c}`, answer: String(r), wrongs: ints(r, [...xs.filter(x => x !== r), up ? r + 1 : r - 1, a + b + c]), ar: `قيست ${what3} ثلاثة أشياء بالوحدة نفسها: ${a}، ${b}، ${c}. إذا رُتّبت ${up ? 'تصاعديًا' : 'تنازليًا'}، فما القياس الأول؟`, en: `The ${en} of three things is measured with the same unit: ${a}, ${b}, ${c}. Ordered ${up ? 'from smallest to largest' : 'from largest to smallest'}, which measure comes first?` };
  }
  if (k === 0) { const r = Math.max(a, b); return { eq: `${a}, ${b}`, answer: String(r), wrongs: ints(r, [Math.min(a, b), a + b, r + 1, Math.abs(a - b)]), ar: `${what} شيئين بالوحدة نفسها: الأول: ${a}، الثاني: ${b}. ما قياس ${bigWord}؟`, en: `The ${en} of two things is measured with the same unit: first: ${a}, second: ${b}. What is the measure of the ${big}?` }; }
  const d = Math.abs(a - b);
  return { eq: `${a}, ${b}`, answer: String(d), wrongs: ints(d, [a + b, Math.max(a, b), d + 1, Math.min(a, b)]), ar: `${what} شيئين بالوحدة نفسها: الأول: ${a}، الثاني: ${b}. بكم يزيد الأكبر قياسًا على الأصغر؟`, en: `The ${en} of two things is measured with the same unit: first: ${a}, second: ${b}. By how much does the larger measure exceed the smaller?` };
});

/** «لـ» before a word: «للمثلث», «للشعاع» — the article's alif drops after it. */
/** «للمكعب», «لمتوازي المستطيلات»: the preposition joins its word with no tatweel. */
const li = (w: string) => (w.startsWith('ال') ? `لل${w.slice(2)}` : `ل${w}`);

/** Things to measure, for choosing the unit: [quantity, things for the small unit, things for the big unit, other units as slips]. */
const UNIT_FIT: Record<string, [string, Array<[string, string]>, Array<[string, string]>, string[]]> = {
  'متر': ['طول', [['قلم الرصاص', 'a pencil'], ['الممحاة', 'an eraser'], ['إصبع اليد', 'a finger']], [['ملعب المدرسة', 'the school playground'], ['ممر المدرسة', 'the school corridor'], ['سور الحديقة', 'the garden wall']], ['الكيلوغرام', 'اللتر']],
  'كيلوغرام': ['كتلة', [['تفاحة', 'an apple'], ['قلم الرصاص', 'a pencil'], ['ملعقة', 'a spoon']], [['كيس أرز كبير', 'a big bag of rice'], ['بطيخة كبيرة', 'a big watermelon'], ['حقيبة سفر', 'a suitcase']], ['المتر', 'اللتر']],
  'لتر': ['كمية الماء في', [['ملعقة دواء', 'a medicine spoon'], ['قطّارة العين', 'an eye dropper'], ['فنجان قهوة صغير', 'a small coffee cup']], [['خزان ماء', 'a water tank'], ['حوض استحمام', 'a bathtub'], ['دلو كبير', 'a big bucket']], ['المتر', 'الكيلوغرام']],
};
/** A unit's plural and accusative singular: «5 أمتار», «كم مترًا», «20 سنتيمترًا», «300 غرام». */
const UNIT_NOUN: Record<string, [string, string]> = {
  'متر': ['أمتار', 'مترًا'], 'سنتيمتر': ['سنتيمترات', 'سنتيمترًا'], 'كيلوغرام': ['كيلوغرامات', 'كيلوغرامًا'],
  'غرام': ['غرامات', 'غرامًا'], 'لتر': ['لترات', 'لترًا'], 'مليلتر': ['مليلترات', 'مليلترًا'],
};
/** A measure of 3 or more: one and two take their own words, so counts start at 3. */
const measure = (n: number, unit: string) => `${n} ${tamyiz(n, UNIT_NOUN[unit]![0], UNIT_NOUN[unit]![1], unit)}`;
const howMany = (unit: string) => `كم ${UNIT_NOUN[unit]![1]}`;
/**
 * Two small things in grams or millilitres, for a total or a difference that stays under 1000:
 * [indefinite, definite, «كتلتها/كتلته» or «لـ», English].
 */
const SMALL_THINGS: Record<string, Array<[string, string, string, string]>> = {
  'غرام': [['تفاحة', 'التفاحة', 'كتلتها', 'an apple'], ['برتقالة', 'البرتقالة', 'كتلتها', 'an orange'], ['رغيف خبز', 'رغيف الخبز', 'كتلته', 'a loaf'], ['قطعة جبن', 'قطعة الجبن', 'كتلتها', 'a piece of cheese']],
  'مليلتر': [['كوب', 'الكوب', 'يتسع', 'a cup'], ['قارورة صغيرة', 'القارورة الصغيرة', 'تتسع', 'a small bottle'], ['فنجان', 'الفنجان', 'يتسع', 'a small cup'], ['علبة عصير', 'علبة العصير', 'تتسع', 'a juice box']],
};
const unitsG2 = (id: string, match: RegExp, big: string, small: string, f: number, bigEn: string, smallEn: string) => T(id, match, [2, 2], ({ rng }) => {
  // Grams and millilitres (f = 1000): the objectives tell the units apart and pick the fitting one,
  // and Grade 2 numbers stay within 999 — so no «7 كيلوغرامات = 7000 غرام» (second pass, 2026-11-17).
  // Instead: what is left to make one, and a total of two small things (kinds 5 and 6).
  const k = f === 1000 ? pick(rng, [3, 4, 4, 5, 6]) : pick(rng, [0, 1, 2, 3, 4, 4]);
  const n = int(rng, 3, 9), fact = `1 ${big} = ${f} ${small}.`, factEn = `1 ${bigEn} = ${f} ${smallEn}.`;
  if (k === 5 || k === 6) {
    const mass = small === 'غرام', [x, y] = shuffle(rng, SMALL_THINGS[small]!).slice(0, 2) as [[string, string, string, string], [string, string, string, string]];
    const a = int(rng, 2, 9) * 50;
    let b = int(rng, 2, Math.min(9, (950 - a) / 50)) * 50;
    if (k === 6 && a === b) b = b > 100 ? b - 50 : b + 50; // a difference of nothing is no question
    if (k === 5) {
      const v = a + b, wrongs = ints(v, [Math.abs(a - b), v + 50, v - 50, v + 100]);
      return mass
        ? { eq: `${a} + ${b}`, answer: String(v), wrongs, ar: `وضعت ليلى في كيس ${x[0]} ${x[2]} ${measure(a, small)}، و${y[0]} ${y[2]} ${measure(b, small)}. كم غرامًا في الكيس معًا؟`, en: `Layla puts ${x[3]} of ${a} g and ${y[3]} of ${b} g in a bag. How many grams are in the bag altogether?` }
        : { eq: `${a} + ${b}`, answer: String(v), wrongs, ar: `سكب سامي في إبريق فارغ ${measure(a, small)} من العصير، و${measure(b, small)} من الماء. كم مليلترًا في الإبريق؟`, en: `Sami pours ${a} mL of juice and ${b} mL of water into an empty jug. How many millilitres are in the jug?` };
    }
    const [H, L] = a > b ? [x, y] : [y, x], hi = Math.max(a, b), lo = Math.min(a, b);
    const wrongs = ints(hi - lo, [hi + lo, hi, lo, hi - lo + 50]);
    return mass
      ? { eq: `${hi} − ${lo}`, answer: String(hi - lo), wrongs, ar: `كتلة ${H[1]} ${measure(hi, small)}، وكتلة ${L[1]} ${measure(lo, small)}. كم غرامًا تزيد كتلة ${H[1]} على كتلة ${L[1]}؟`, en: `${H[3]} has a mass of ${hi} g and ${L[3]} ${lo} g. By how many grams is the first heavier?` }
      : { eq: `${hi} − ${lo}`, answer: String(hi - lo), wrongs, ar: `${H[2]} ${H[1]} لـ ${measure(hi, small)}، و${L[2]} ${L[1]} لـ ${measure(lo, small)}. كم مليلترًا تزيد سعة ${H[1]} على سعة ${L[1]}؟`, en: `${H[3]} holds ${hi} mL and ${L[3]} holds ${lo} mL. By how many millilitres does the first hold more?` };
  }
  if (k === 4) {
    // the unit that fits: a small thing in the small unit, a big thing in the big one
    const [what, smallThings, bigThings, slips] = UNIT_FIT[big]!, isBig = rng() < 0.5, [thing, thingEn] = pick(rng, isBig ? bigThings : smallThings);
    const ans = `ال${isBig ? big : small}`, other = `ال${isBig ? small : big}`;
    return { eq: thing, answer: ans, wrongs: [other, ...slips], ar: `ما الوحدة المناسبة لقياس ${what} ${thing}: ال${big} أم ال${small}؟`, en: `Which unit fits for measuring ${what === 'طول' ? 'the length of' : what === 'كتلة' ? 'the mass of' : 'the water in'} ${thingEn}: the ${bigEn} or the ${smallEn.replace(/s$/, '')}?` };
  }
  // a part of the big unit: 10–90 cm, or 100–900 g / mL
  const m = int(rng, 1, 9) * (f / 10);
  if (k === 2) { const w = int(rng, 3, 5), v = w * f + m; return { eq: `${w}, ${m}`, answer: String(v), wrongs: ints(v, [w * f, w + m, w * f + m * 10, (w + 1) * f + m, v - f].filter(x => x > 0 && x <= 999)), ar: `${fact} ${howMany(small)} في ${measure(w, big)} و ${measure(m, small)}؟`, en: `${factEn} How many ${smallEn} are in ${w} ${bigEn} and ${m} ${smallEn}?` }; }
  if (k === 3) return { eq: `${m}`, answer: String(f - m), wrongs: ints(f - m, [m, f === 1000 ? f - m + 2 * f / 10 : f + m, f - m + f / 10, f - m - f / 10].filter(v => v > 0 && v < f)), ar: `${fact} ${howMany(small)} نضيف إلى ${measure(m, small)} لنحصل على ${big} واحد؟`, en: `${factEn} How many ${smallEn} do we add to ${m} ${smallEn} to make 1 ${bigEn}?` };
  if (k === 0) return { eq: `${n}`, answer: String(n * f), wrongs: ints(n * f, [n * f * 10, n * f / 10, n + f, n * f + f, n * f - f].filter(v => v > 0 && v <= 999)), ar: `${fact} ${howMany(small)} في ${measure(n, big)}؟`, en: `1 ${bigEn} = ${f} ${smallEn}. How many ${smallEn} are in ${n} ${bigEn}?` };
  return { eq: `${n * f}`, answer: String(n), wrongs: ints(n, [n * 10, n + 1, n - 1, n * f]), ar: `${fact} ${howMany(big)} في ${measure(n * f, small)}؟`, en: `1 ${bigEn} = ${f} ${smallEn}. How many ${bigEn} are in ${n * f} ${smallEn}?` };
});
/** Small things and a sensible length for each, with lengths no ruler would give them. */
const CM_GUESS: Array<[string, number, number[]]> = [
  ['قلم رصاص جديد', 18, [2, 90, 300]], ['ممحاة', 5, [50, 100, 1]], ['إصبع اليد', 7, [70, 1, 200]],
  ['دفتر المدرسة', 25, [2, 250, 900]], ['ملعقة الطعام', 15, [1, 150, 500]], ['مشبك الورق', 3, [30, 100, 300]],
];
/**
 * Grade 2 «السنتيمتر»: «تقدير أطوال الأشياء الصغيرة، وقياسها باستعمال المسطرة». Since 2026-11-15 it measures
 * with a ruler — a thing laid from one mark to another, or from the 0 — and estimates a length, besides the
 * sums and differences of lengths it already asked.
 */
const centimetre = T('cm_lengths', /^السنتيمتر$/, [2, 2], ({ rng }) => {
  const a = int(rng, 5, 30), b = int(rng, 3, 25), k = pick(rng, [0, 1, 2, 3, 4]);
  if (k === 3) {
    // on a ruler: from the 0 the reading is the length; from another mark, take the start away
    const s = pick(rng, [0, int(rng, 1, 6)]), e = s + int(rng, 3, 12);
    const what = s === 0 ? `يبدأ عند العدد 0 وينتهي عند العدد ${e}` : `يبدأ عند العدد ${s} وينتهي عند العدد ${e}`;
    return { eq: `${e} − ${s}`, answer: String(e - s), wrongs: ints(e - s, [e, e + s, e - s + 1, e - s - 1]), ar: `وُضع قلم على المسطرة، ${what}. كم سنتيمترًا طول القلم؟`, en: `A pencil lies on a ruler from ${s} to ${e}. How many centimetres long is it?` };
  }
  if (k === 4) {
    const [thing, cm, far] = pick(rng, CM_GUESS), opt = (v: number) => `${v} سم`;
    return { eq: `~${cm} cm`, answer: opt(cm), wrongs: far.map(opt), ar: `أيّ الأطوال الآتية أقرب إلى طول ${thing}: ${shuffle(rng, [cm, ...far]).map(opt).join('، ')}؟`, en: `Which length is closest to the length of a ${thing} (Arabic object name)?` };
  }
  // a pencil 10–20 cm and an eraser 3–7 cm: «ممحاة طولها 18 سم» contradicted the estimate kind below
  if (k === 0) { const p = int(rng, 10, 20), e = int(rng, 3, 7); return { eq: `${p}, ${e}`, answer: String(p + e), wrongs: ints(p + e, [p - e, p + e + 1, p + e - 1, p * 2]), ar: `قلم طوله ${p} سم وممحاة طولها ${e} سم. ما طولهما معًا بالسنتيمتر؟`, en: `A pencil is ${p} cm long and an eraser is ${e} cm long. How long are they together, in cm?` }; }
  if (k === 1) { const hi = Math.max(a, b), lo = Math.min(a, b); if (hi === lo) return centimetre.make({ rng, diff: 'easy', grade: 2 }); return { eq: `${hi}, ${lo}`, answer: String(hi - lo), wrongs: ints(hi - lo, [hi + lo, hi, lo, hi - lo + 1]), ar: `طول حبل ${hi} سم وطول آخر ${lo} سم. بكم يزيد الأول على الثاني بالسنتيمتر؟`, en: `One rope is ${hi} cm long and another is ${lo} cm long. By how many cm is the first longer?` }; }
  return { eq: `${a}`, answer: String(a * 2), wrongs: ints(a * 2, [a, a + 2, a * 3, a * 2 + 1]), ar: `طول قلم ${a} سم. ما طول قلمين مثله إذا وُضعا طرفًا إلى طرف؟`, en: `A pencil is ${a} cm long. How long are two such pencils placed end to end?` };
});


// ─── Grade 1 lessons that had no bank, or shared one (review, 2026-11-13) ─────
// Each asks what its lesson's own objective («أتعلّم اليوم») names, in words a
// six-year-old's teacher reads aloud — no picture needed. Three kinds or more each
// (`mathLessonKinds.test.ts`).

/** Four distinct options: the answer and three others from a list. */
const fourOf = (rng: Rng, ans: string, pool: readonly string[]) => others(rng, ans, pool);

// «الموقع والاتجاه»: positions relative to each other; right and left.
const OPPOSITES: Array<[string, string]> = [['فوق', 'تحت'], ['أمام', 'خلف'], ['داخل', 'خارج'], ['قريب', 'بعيد'], ['يمين', 'يسار']];
const POS_WORDS = ['فوق', 'تحت', 'أمام', 'خلف', 'داخل', 'خارج', 'قريب', 'بعيد', 'يمين', 'يسار'];
const KIDS = ['هيا', 'سلمى', 'ليلى', 'ريم', 'سارة'];
const THINGS: Array<[string, string]> = [['الكرة', 'the ball'], ['القطة', 'the cat'], ['الحقيبة', 'the bag'], ['الدمية', 'the doll']];
const PLACES: Array<[string, string]> = [['الطاولة', 'the table'], ['الكرسي', 'the chair'], ['الصندوق', 'the box'], ['السرير', 'the bed']];
const position = T('position_g1', /^الموقع والاتجاه$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2, 3]);
  if (k === 0) {
    const [a, b] = pick(rng, OPPOSITES), flip = rng() < 0.5, w = flip ? b : a, ans = flip ? a : b;
    return { eq: w, answer: ans, wrongs: fourOf(rng, ans, POS_WORDS.filter(x => x !== w)), ar: `ما عكس كلمة «${w}»؟`, en: `What is the opposite of «${w}»? (Arabic position words)` };
  }
  if (k === 1) {
    // a queue named from the front: who is just behind someone
    const kids = shuffle(rng, KIDS).slice(0, 4), i = int(rng, 0, 2), ans = kids[i + 1]!;
    return { eq: kids.join(', '), answer: ans, wrongs: kids.filter(x => x !== ans), ar: `تقف أربع طالبات في طابور من الأمام إلى الخلف: ${kids.join('، ')}. من تقف خلف ${kids[i]} مباشرة؟`, en: `Four girls stand in a queue from front to back: ${kids.join(', ')}. Who stands just behind ${kids[i]}?` };
  }
  if (k === 2) {
    // one thing placed relative to another, and the relation read back the other way
    const [thing, thingEn] = pick(rng, THINGS), [place, placeEn] = pick(rng, PLACES), [rel, inv] = pick(rng, [['فوق', 'تحت'], ['تحت', 'فوق'], ['أمام', 'خلف'], ['خلف', 'أمام']] as Array<[string, string]>);
    return { eq: `${thing} ${rel} ${place}`, answer: inv, wrongs: fourOf(rng, inv, ['فوق', 'تحت', 'أمام', 'خلف', 'داخل'].filter(x => x !== inv)), ar: `إذا كانت ${thing} ${rel} ${place}، فإن ${place} ___ ${thing}.`, en: `If ${thingEn} is ${rel === 'فوق' ? 'on' : rel === 'تحت' ? 'under' : rel === 'أمام' ? 'in front of' : 'behind'} ${placeEn}, then ${placeEn} is ___ ${thingEn}. (Arabic position word)` };
  }
  // right and left on one's own body
  const right = rng() < 0.5, ans = right ? 'اليسرى' : 'اليمنى';
  return { eq: right ? 'اليمنى' : 'اليسرى', answer: ans, wrongs: [right ? 'اليمنى' : 'اليسرى', 'الأمامية', 'العليا'], ar: `رفعت يدي ${right ? 'اليمنى' : 'اليسرى'}، ثم رفعت يدي الأخرى. ما اسم اليد الأخرى؟`, en: `I raise my ${right ? 'right' : 'left'} hand, then my other hand. Which hand is the other one? (اليمنى = right, اليسرى = left)` };
});

// «التصنيف وفق خاصية واحدة»: sorting by one property — kind, or colour.
const GROUPS: Array<[string, string[]]> = [
  ['الفواكه', ['تفاحة', 'موزة', 'برتقالة', 'عنب', 'فراولة']],
  ['الحيوانات', ['قطة', 'أرنب', 'حصان', 'بقرة', 'خروف']],
  ['الأدوات المدرسية', ['قلم', 'ممحاة', 'مسطرة', 'دفتر', 'مبراة']],
  ['الملابس', ['قميص', 'حذاء', 'قبعة', 'معطف', 'جورب']],
];
const RED = ['كرة حمراء', 'تفاحة حمراء', 'فراولة حمراء', 'وردة حمراء', 'سيارة حمراء'];
const YELLOW = ['موزة صفراء', 'ليمونة صفراء', 'زهرة صفراء', 'قبعة صفراء', 'حافلة صفراء'];
const classifyOne = T('classify_one_g1', /^التصنيف وفق خاصيه واحده$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2, 3]);
  const [gi, go] = shuffle(rng, [0, 1, 2, 3]).slice(0, 2) as [number, number];
  const [gName, gItems] = GROUPS[gi]!, [, oItems] = GROUPS[go]!;
  if (k === 0) {
    // the odd one out
    const odd = pick(rng, oItems), shown = shuffle(rng, [...shuffle(rng, gItems).slice(0, 3), odd]);
    return { eq: shown.join(', '), answer: odd, wrongs: shown.filter(x => x !== odd), ar: `أيّ هذه لا ينتمي إلى المجموعة: ${shown.join('، ')}؟`, en: `Which one does not belong: ${shown.join(', ')}? (Arabic words)` };
  }
  if (k === 1) {
    // sorted by colour: how many of one colour
    const r = int(rng, 2, 4), y = int(rng, 1, 3), list = shuffle(rng, [...shuffle(rng, RED).slice(0, r), ...shuffle(rng, YELLOW).slice(0, y)]), askRed = rng() < 0.5, c = askRed ? r : y;
    return { eq: list.join(', '), answer: String(c), wrongs: ints(c, [r + y, askRed ? y : r, c + 1, c - 1]), ar: `صنّفت هيا هذه الأشياء حسب اللون: ${list.join('، ')}. كم شيئًا ${askRed ? 'أحمر' : 'أصفر'} عندها؟`, en: `Haya sorts these by colour: ${list.join(', ')}. How many ${askRed ? 'red' : 'yellow'} things does she have?` };
  }
  if (k === 2) {
    // which group a thing goes in
    const item = pick(rng, gItems), names = GROUPS.map(g => g[0]);
    return { eq: item, answer: gName, wrongs: names.filter(x => x !== gName), ar: `في أيّ مجموعة نضع «${item}»؟`, en: `Which group does «${item}» go in? (Arabic group names)` };
  }
  // the rule behind a sorted group
  const shown = shuffle(rng, gItems).slice(0, 4), names = GROUPS.map(g => g[0]);
  return { eq: shown.join(', '), answer: gName, wrongs: names.filter(x => x !== gName), ar: `وُضعت هذه الأشياء معًا في مجموعة واحدة: ${shown.join('، ')}. على أيّ أساس صُنّفت؟`, en: `These were put together in one group: ${shown.join(', ')}. What is the group? (Arabic group names)` };
});

// «التصنيف وفق أكثر من خاصية»: two properties at once — shape and colour, colour and size.
const SHAPE_COL: Array<[string, string, string]> = [['مربع', 'أحمر', 'أزرق'], ['مثلث', 'أحمر', 'أزرق'], ['دائرة', 'حمراء', 'زرقاء']];
const classifyTwo = T('classify_two_g1', /^التصنيف وفق اكثر من خاصيه$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]);
  if (k === 0) {
    // count the things that have both properties
    const items = Array.from({ length: int(rng, 6, 8) }, () => { const [s, red, blue] = pick(rng, SHAPE_COL); return rng() < 0.5 ? `${s} ${red}` : `${s} ${blue}`; });
    const [s, red, blue] = pick(rng, SHAPE_COL), isRed = rng() < 0.5, want = `${s} ${isRed ? red : blue}`;
    if (!items.includes(want)) items[int(rng, 0, items.length - 1)] = want;
    const c = items.filter(x => x === want).length, sameShape = items.filter(x => x.startsWith(`${s} `)).length;
    const plural = s === 'دائرة' ? `دائرةً ${isRed ? 'حمراء' : 'زرقاء'}` : `${s}ًا ${isRed ? 'أحمر' : 'أزرق'}`;
    return { eq: items.join(', '), answer: String(c), wrongs: ints(c, [sameShape, items.length, c + 1, c - 1]), ar: `عند سامي هذه الأشكال: ${items.join('، ')}. كم ${plural} عنده؟`, en: `Sami has these shapes: ${items.join(', ')}. How many ${isRed ? 'red' : 'blue'} ${s === 'مربع' ? 'squares' : s === 'مثلث' ? 'triangles' : 'circles'} does he have?` };
  }
  if (k === 1) {
    // the one thing with both properties
    const [thing, colA, colB] = pick(rng, [['كرة', 'حمراء', 'زرقاء'], ['سيارة', 'حمراء', 'صفراء'], ['قبعة', 'خضراء', 'زرقاء']] as Array<[string, string, string]>);
    const all = [`${thing} ${colA} كبيرة`, `${thing} ${colA} صغيرة`, `${thing} ${colB} كبيرة`, `${thing} ${colB} صغيرة`];
    const ans = pick(rng, all), [, col, size] = ans.split(' ');
    return { eq: ans, answer: ans, wrongs: all.filter(x => x !== ans), ar: `أيّ هذه ${col} و${size} معًا: ${shuffle(rng, all).join('، ')}؟`, en: `Which of these is both ${col === 'حمراء' ? 'red' : col === 'زرقاء' ? 'blue' : col === 'صفراء' ? 'yellow' : 'green'} and ${size === 'كبيرة' ? 'big' : 'small'}? (Arabic)` };
  }
  // which box a new shape goes in, when the boxes are sorted by shape and colour
  const [s, red, blue] = pick(rng, SHAPE_COL), isRed = rng() < 0.5, item = `${s} ${isRed ? red : blue}`;
  const box = (sh: string, r: boolean) => { const row = SHAPE_COL.find(x => x[0] === sh)!; return `صندوق «${sh} ${r ? row[1] : row[2]}»`; };
  const other = pick(rng, SHAPE_COL.filter(x => x[0] !== s))[0];
  const ans = box(s, isRed);
  return { eq: item, answer: ans, wrongs: [box(s, !isRed), box(other, isRed), box(other, !isRed)], ar: `رتّبت المعلمة الأشكال في صناديق حسب الشكل واللون. في أيّ صندوق نضع «${item}»؟`, en: `The teacher sorts shapes into boxes by shape and colour. Which box does «${item}» go in? (Arabic)` };
});

// «خطة حل المسألة: التخمين والتحقق»: guess, check, adjust.
const guessCheck = T('guess_check_g1', /^خطه حل المساله التخمين والتحقق$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]);
  if (k === 0) {
    // two numbers from their sum and difference
    // the sum stays within 20, like every Grade 1 sum before unit 6
    const b = int(rng, 2, 8), d = int(rng, 1, Math.min(6, 20 - 2 * b)), a = b + d, s = a + b;
    const big = rng() < 0.5, ans = big ? a : b;
    return { eq: `${s}, ${d}`, answer: String(ans), wrongs: ints(ans, [big ? b : a, s, d, ans + 1]), word: true, ar: `عددان مجموعهما ${s}، والعدد الأكبر يزيد على الأصغر بـ ${d}. خمّن ثم تحقّق: ما العدد ${big ? 'الأكبر' : 'الأصغر'}؟`, en: `Two numbers add up to ${s}, and the bigger is ${d} more than the smaller. Guess and check: what is the ${big ? 'bigger' : 'smaller'} number?` };
  }
  if (k === 1) {
    // a number thought of, from what it became
    const x = int(rng, 1, 7) * (rng() < 0.5 ? 1 : 10), y0 = int(rng, 2, 5) * 10 + int(rng, 0, 9), y = Math.max(y0, x + 3), n = y - x;
    return { eq: `${x}, ${y}`, answer: String(n), wrongs: ints(n, [y + x, y, x, n + 1, n - 1].filter(v => v <= 99)), ar: `فكّرت هيا في عدد، ثم أضافت إليه ${x} فأصبح ${y}. ما العدد الذي فكّرت فيه؟ (خمّن ثم تحقّق)`, en: `Haya thinks of a number, adds ${x} and gets ${y}. What number did she think of? (guess and check)` };
  }
  // coins: how many of each, from the count and the total
  const cnt = int(rng, 3, 5), tens = int(rng, 1, cnt - 1), total = 10 * tens + 5 * (cnt - tens);
  return { eq: `${cnt}, ${total}`, answer: String(tens), wrongs: ints(tens, [cnt - tens, cnt, tens + 1, total / 10]), word: true, ar: `مع سامي ${cnt} قطع نقدية، بعضها من فئة 10 قروش وبعضها من فئة 5 قروش، ومجموعها ${qirsh(total)}. كم قطعة من فئة 10 قروش معه؟`, en: `Sami has ${cnt} coins, some 10-qirsh and some 5-qirsh, worth ${total} qirsh in all. How many 10-qirsh coins does he have?` };
});

// «مهارة حل المسألة: اختيار العملية»: is it adding or taking away?
const OP_STORIES: Array<(a: number, b: number, add: boolean) => [string, string]> = [
  (a, b, add) => [`في الحافلة ${a} طالبًا، ثم ${add ? 'صعد إليها' : 'نزل منها'} ${b} طلاب.`, `${a} pupils are on the bus, then ${b} ${add ? 'get on' : 'get off'}.`],
  (a, b, add) => [`في المكتبة ${a} كتابًا، ثم ${add ? 'أُضيف إليها' : 'استُعير منها'} ${b} كتب.`, `The library has ${a} books, then ${b} ${add ? 'are added' : 'are borrowed'}.`],
  (a, b, add) => [`في الحديقة ${a} عصفورًا، ثم ${add ? 'حطّ فيها' : 'طار منها'} ${b} عصافير.`, `${a} birds are in the garden, then ${b} ${add ? 'land' : 'fly away'}.`],
];
const chooseOp = T('choose_op_g1', /^مهاره حل المساله اختيار العمليه$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]), add = rng() < 0.5;
  const a = int(rng, 2, 8) * 10 + int(rng, 1, 5), b = int(rng, 3, 9), [st, stEn] = pick(rng, OP_STORIES)(a, b, add), r = add ? a + b : a - b;
  if (k === 0) {
    const ans = add ? 'الجمع' : 'الطرح';
    return { eq: `${a} ${add ? '+' : '−'} ${b}`, answer: ans, wrongs: [add ? 'الطرح' : 'الجمع', 'العدّ إلى الخلف', 'لا نحتاج إلى عملية'], ar: `${st} أيّ عملية نستعمل لنعرف العدد الآن: الجمع أم الطرح؟`, en: `${stEn} Which operation tells us how many there are now: adding or taking away?` };
  }
  if (k === 1) {
    // the number sentence that fits
    const ans = `${a} ${add ? '+' : '−'} ${b}`;
    return { eq: ans, answer: ans, wrongs: [`${a} ${add ? '−' : '+'} ${b}`, `${b} + ${b}`, `${a} ${add ? '+' : '−'} ${b + 1}`], ar: `${st} أيّ جملة عددية تناسب المسألة؟`, en: `${stEn} Which number sentence fits the problem?` };
  }
  return { eq: `${a} ${add ? '+' : '−'} ${b}`, answer: String(r), wrongs: ints(r, [add ? a - b : a + b, a, r + 10, r + 1]), word: true, ar: `${st} اختر العملية المناسبة ثم احسب: كم العدد الآن؟`, en: `${stEn} Choose the right operation and work it out: how many are there now?` };
});

// «ترتيب الأعمال اليومية»: ordering a day's activities by when they happen.
const DAY_ACTS: Array<[string, string]> = [
  ['أستيقظ من النوم', 'في الصباح'], ['أتناول الفطور', 'في الصباح'], ['أذهب إلى المدرسة', 'في الصباح'],
  ['أعود من المدرسة', 'في الظهر'], ['أتناول الغداء', 'في الظهر'], ['أكتب واجباتي', 'في المساء'],
  ['أتناول العشاء', 'في المساء'], ['أنام', 'في الليل'],
];
const TIMES = ['في الصباح', 'في الظهر', 'في المساء', 'في الليل'];
const dailyOrder = T('daily_order_g1', /^ترتيب الاعمال اليوميه$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2]);
  if (k === 0) {
    // which comes first (or last) of four
    const idx = shuffle(rng, DAY_ACTS.map((_, i) => i)).slice(0, 4), first = rng() < 0.5, at = first ? Math.min(...idx) : Math.max(...idx);
    const shown = idx.map(i => DAY_ACTS[i]![0]), ans = DAY_ACTS[at]![0];
    return { eq: shown.join(', '), answer: ans, wrongs: shown.filter(x => x !== ans), ar: `أيّ هذه الأعمال أقوم به ${first ? 'أولًا' : 'آخرًا'} في يوم المدرسة: ${shown.join('، ')}؟`, en: `Which of these do I do ${first ? 'first' : 'last'} on a school day: ${shown.join(', ')}? (Arabic)` };
  }
  if (k === 1) {
    // what comes next
    // The four to choose from are in the question, as in k === 0: with none, «أنظّف
    // أسناني» after breakfast is as right as the keyed «أذهب إلى المدرسة» (hand review
    // of the ready-made sheets, 2026-11-20).
    const i = int(rng, 0, DAY_ACTS.length - 2), ans = DAY_ACTS[i + 1]![0];
    const wrongs = fourOf(rng, ans, DAY_ACTS.map(x => x[0]).filter(x => x !== DAY_ACTS[i]![0])), shown = shuffle(rng, [ans, ...wrongs]);
    return { eq: DAY_ACTS[i]![0], answer: ans, wrongs, ar: `في يوم المدرسة: ما العمل الذي يأتي بعد «${DAY_ACTS[i]![0]}» مباشرة: ${shown.join('، ')}؟`, en: `On a school day, what comes right after «${DAY_ACTS[i]![0]}»: ${shown.join(', ')}? (Arabic)` };
  }
  // the time of day an activity belongs to
  const [act, time] = pick(rng, DAY_ACTS.filter(a => a[0] !== 'أكتب واجباتي'));
  return { eq: act, answer: time, wrongs: TIMES.filter(x => x !== time), ar: `في أيّ وقت من اليوم يكون عادةً: «${act}»؟`, en: `When do I usually do «${act}»? (Arabic times of day)` };
});

// Data: «جداول البيانات», «تمثيل البيانات بالصور», «تفسير بيانات ممثلة بالصور» — a table read, a
// picture graph made, a picture graph read. They shared one bank (`read_data_g12`).
const PETS: Array<[string, string]> = [['القطط', 'cats'], ['الكلاب', 'dogs'], ['العصافير', 'birds'], ['الأرانب', 'rabbits']];
/** Three categories with distinct counts 2–7 (so «the most» and «the fewest» have one answer). */
const threeCounts = (rng: Rng) => shuffle(rng, [2, 3, 4, 5, 6, 7]).slice(0, 3);
/** One context per kind of question, so each kind reads as its own task (`sameKind`). */
const TABLE_CTX = [
  { lead: 'سأل المعلم طلبة الصف عن فاكهتهم المفضلة، وسجّل الإجابات في جدول:', en: 'The teacher asked about favourite fruits and recorded them in a table:', cats: ['التفاح', 'الموز', 'البرتقال', 'العنب'] },
  { lead: 'صوّت طلبة الصف على مكان الرحلة، وهذا جدول الأصوات:', en: 'The class voted on where to go on a trip; the votes are:', cats: ['الحديقة', 'المتحف', 'المزرعة', 'الشاطئ'] },
  { lead: 'سجّلت سلمى في جدول عدد القصص التي قرأها كل صديق من أصدقائها:', en: 'Salma recorded in a table how many stories each friend read:', cats: ['هيا', 'ريم', 'علي', 'سامي'] },
  { lead: 'يبيّن جدول المزرعة عدد الحيوانات فيها:', en: 'The farm table shows the number of animals:', cats: ['الأبقار', 'الخراف', 'الدجاج', 'الأحصنة'] },
] as const;
const dataTable = T('data_table_g1', /^جداول البيانات$/, [1, 1], ({ rng }) => {
  const k = pick(rng, [0, 1, 2, 3]), ctx = TABLE_CTX[k]!, cats = shuffle(rng, [...ctx.cats]).slice(0, 3), vs = threeCounts(rng);
  const data = cats.map((c, i) => `${c}: ${vs[i]}`).join('، '), ar = `${ctx.lead} ${data}.`, en = `${ctx.en} ${cats.map((c, i) => `${c} ${vs[i]}`).join(', ')}.`;
  if (k === 0) { const i = int(rng, 0, 2); return { eq: data, answer: String(vs[i]), wrongs: ints(vs[i]!, [...vs.filter((_, j) => j !== i), vs[i]! + 1]), ar: `${ar} كم طالبًا اختار ${cats[i]}؟`, en: `${en} How many chose ${cats[i]}? (Arabic)` }; }
  if (k === 1) { const most = rng() < 0.5, at = vs.indexOf(most ? Math.max(...vs) : Math.min(...vs)); return { eq: data, answer: cats[at]!, wrongs: [...cats.filter((_, j) => j !== at), ctx.cats.find(c => !cats.includes(c))!], ar: `${ar} أيّ مكان حصل على ${most ? 'أكثر' : 'أقل'} الأصوات؟`, en: `${en} Which place got the ${most ? 'most' : 'fewest'} votes? (Arabic)` }; }
  if (k === 2) { const t = vs.reduce((a, b) => a + b, 0); return { eq: data, answer: String(t), wrongs: ints(t, [Math.max(...vs), t + 1, t - 1, t + 10]), ar: `${ar} كم قصةً قرؤوا جميعًا؟`, en: `${en} How many stories did they read altogether?` }; }
  const [i, j] = [vs.indexOf(Math.max(...vs)), vs.indexOf(Math.min(...vs))], d = vs[i]! - vs[j]!;
  return { eq: data, answer: String(d), wrongs: ints(d, [vs[i]! + vs[j]!, vs[i]!, d + 1, d - 1]), ar: `${ar} بكم يزيد عدد ${cats[i]} على عدد ${cats[j]}؟`, en: `${en} How many more ${cats[i]} than ${cats[j]}? (Arabic)` };
});
const pictoMake = T('picto_make_g1', /^تمثيل البيانات بالصور$/, [1, 1], ({ rng, diff, figures }) => {
  if (figures && rng() < CHART_FIGURE_P) return chartFigureDraft(rng, diff, pick(rng, ['picto_count', 'picto_most'] as const), { grade: 1 });
  const [p1, p2] = shuffle(rng, PETS).slice(0, 2) as [[string, string], [string, string]], [a, b] = threeCounts(rng) as [number, number], k = pick(rng, [0, 1, 2]);
  if (k === 0) {
    // drawing a row: one ★ for each animal, some already drawn
    const drawn = int(rng, 1, a - 1);
    return { eq: `${a}, ${drawn}`, answer: String(a - drawn), wrongs: ints(a - drawn, [a, drawn, a + drawn, a - drawn + 1]), ar: `نمثّل ${p1[0]} بالصور: ★ لكل حيوان. عدد ${p1[0]} ${a}، ورسم سامي في صفها: ${stars(drawn)}. كم ★ بقي عليه أن يرسم؟`, en: `We show ${p1[1]} with pictures, one ★ each. There are ${a}, and Sami has drawn ${drawn}. How many more ★ must he draw?` };
  }
  if (k === 1) {
    // the whole graph: how many pictures in all
    return { eq: `${a}, ${b}`, answer: String(a + b), wrongs: ints(a + b, [a, b, a + b + 1, Math.abs(a - b)]), ar: `نريد أن نمثّل بالصور: ${p1[0]} ${a}، و${p2[0]} ${b}، صورة لكل حيوان. كم صورة نرسم كلّها؟`, en: `We want a picture graph of ${a} ${p1[1]} and ${b} ${p2[1]}, one picture each. How many pictures do we draw in all?` };
  }
  // which row is longer once drawn
  const ans = a > b ? `صف ${p1[0]}` : `صف ${p2[0]}`;
  return { eq: `${a}, ${b}`, answer: ans, wrongs: [a > b ? `صف ${p2[0]}` : `صف ${p1[0]}`, 'متساويان', 'لا نعرف قبل الرسم'], ar: `نمثّل بالصور: ${p1[0]} ${a}، و${p2[0]} ${b}، صورة لكل حيوان. أيّ الصفين يكون أطول؟`, en: `A picture graph shows ${a} ${p1[1]} and ${b} ${p2[1]}, one picture each. Which row is longer?` };
});
const PICTO_CTX = [
  { lead: 'في التمثيل بالصور لحيوانات الحديقة (كل ★ حيوان واحد):', en: 'In the picture graph of the zoo animals (each ★ is one animal):', cats: ['القطط', 'الكلاب', 'العصافير', 'الأرانب'] },
  { lead: 'مثّلت هيا بالصور ألوان السيارات التي مرّت أمام المدرسة (كل ★ سيارة واحدة):', en: 'Haya drew a picture graph of the colours of cars passing the school (each ★ is one car):', cats: ['الحمراء', 'البيضاء', 'الزرقاء', 'السوداء'] },
  { lead: 'يبيّن التمثيل بالصور عدد الكرات في مخزن الملعب (كل ★ كرة واحدة):', en: 'The picture graph shows the balls in the sports store (each ★ is one ball):', cats: ['كرات القدم', 'كرات السلة', 'كرات الطائرة', 'كرات التنس'] },
  { lead: 'مثّل الطلبة بالصور عدد الأيام الممطرة في كل شهر (كل ★ يوم واحد):', en: 'The pupils drew the rainy days of each month (each ★ is one day):', cats: ['تشرين الأول', 'تشرين الثاني', 'كانون الأول', 'كانون الثاني'] },
] as const;
const pictoRead = T('picto_read_g1', /^تفسير بيانات ممثله بالصور$/, [1, 1], ({ rng, diff, figures }) => {
  if (figures && rng() < CHART_FIGURE_P) return chartFigureDraft(rng, diff, pick(rng, ['picto_count', 'picto_most'] as const), { grade: 1 });
  const k = pick(rng, [0, 1, 2, 3]), ctx = PICTO_CTX[k]!, cats = shuffle(rng, [...ctx.cats]).slice(0, 3), vs = threeCounts(rng);
  const data = cats.map((c, i) => `${c}: ${stars(vs[i]!)}`).join('، '), ar = `${ctx.lead} ${data}.`, en = `${ctx.en} ${cats.map((c, i) => `${c}: ${stars(vs[i]!)}`).join(', ')}.`;
  if (k === 0) { const i = int(rng, 0, 2); return { eq: data, answer: String(vs[i]), wrongs: ints(vs[i]!, [...vs.filter((_, j) => j !== i), vs[i]! + 1]), ar: `${ar} كم عدد ${cats[i]}؟`, en: `${en} How many ${cats[i]} are there? (Arabic)` }; }
  if (k === 1) { const most = rng() < 0.5, at = vs.indexOf(most ? Math.max(...vs) : Math.min(...vs)); return { eq: data, answer: cats[at]!, wrongs: [...cats.filter((_, j) => j !== at), ctx.cats.find(c => !cats.includes(c))!], ar: `${ar} أيّ لون ${most ? 'أكثر' : 'أقل'} عددًا؟`, en: `${en} Which colour has the ${most ? 'most' : 'fewest'} cars? (Arabic)` }; }
  if (k === 2) { const t = vs.reduce((a, b) => a + b, 0); return { eq: data, answer: String(t), wrongs: ints(t, [Math.max(...vs), t + 1, t - 1, t + 10]), ar: `${ar} كم كرةً في المخزن كلّه؟`, en: `${en} How many balls are in the store altogether?` }; }
  const [i, j] = [vs.indexOf(Math.max(...vs)), vs.indexOf(Math.min(...vs))], d = vs[i]! - vs[j]!;
  return { eq: data, answer: String(d), wrongs: ints(d, [vs[i]! + vs[j]!, vs[i]!, d + 1, d - 1]), ar: `${ar} بكم يومًا تزيد أيام المطر في ${cats[i]} على أيامه في ${cats[j]}؟`, en: `${en} How many more rainy days in ${cats[i]} than in ${cats[j]}? (Arabic)` };
});

// «وحدات الطول / الكتلة / السعة غير القياسية»: measuring with a non-standard unit — apart from comparing.
const UNITS_NS: Record<string, { pairs: Array<[string, string]>; q: string; what: string; obj: string[]; fit: Array<[string, string, string[]]> }> = {
  length: { pairs: [['مشبك الورق', 'القلم'], ['عود الثقاب', 'الشبر'], ['القلم', 'الخطوة']], q: 'أطول', what: 'طول', obj: ['الطاولة', 'السبورة', 'الباب'],
    fit: [['طول ملعب المدرسة', 'الخطوة', ['مشبك الورق', 'عود الثقاب', 'الممحاة']], ['طول الكتاب', 'مشبك الورق', ['الخطوة', 'الحبل', 'الباب']]] },
  mass: { pairs: [['البلية', 'المكعب'], ['المكعب', 'التفاحة']], q: 'أثقل', what: 'كتلة', obj: ['الحقيبة', 'الكتاب', 'البطيخة'],
    fit: [['كتلة قلم', 'المشبك', ['البطيخة', 'الحقيبة', 'الكرسي']], ['كتلة حقيبة', 'المكعب', ['الريشة', 'حبة الأرز', 'الورقة']]] },
  capacity: { pairs: [['الملعقة', 'الكوب'], ['الكوب', 'الإبريق']], q: 'تتسع لكمية أكبر', what: 'سعة', obj: ['الدلو', 'القِدر', 'الحوض'],
    fit: [['سعة الحوض', 'الدلو', ['الملعقة', 'الكأس الصغيرة', 'القطّارة']], ['سعة الكوب', 'الملعقة', ['الدلو', 'البرميل', 'الحوض']]] },
};
const unitsNonStd = (id: string, match: RegExp, key: 'length' | 'mass' | 'capacity') => T(id, match, [1, 1], ({ rng }) => {
  const u = UNITS_NS[key]!, k = pick(rng, [0, 1, 2]);
  if (k === 0) {
    // the same thing measured twice: fewer units means the bigger unit
    const [small, big] = pick(rng, u.pairs), nb = int(rng, 2, 6), ns = nb * int(rng, 2, 3), obj = pick(rng, u.obj);
    const swap = rng() < 0.5, [first, nf, second, n2] = swap ? [big, nb, small, ns] : [small, ns, big, nb];
    return { eq: `${nf}, ${n2}`, answer: big, wrongs: [small, 'متساويتان', 'لا نعرف'], ar: `${key === 'length' ? 'قيس' : 'قيست'} ${u.what} ${obj} مرتين: بوحدة «${first}» فكان القياس ${nf}، وبوحدة «${second}» فكان القياس ${n2}. أيّ الوحدتين ${u.q}؟`, en: `${obj} is measured twice: with «${first}» the measure is ${nf}, with «${second}» it is ${n2}. Which unit is bigger? (Arabic)` };
  }
  if (k === 1) {
    // the suitable unit
    const [what, ans, wrong] = pick(rng, u.fit);
    return { eq: what, answer: ans, wrongs: wrong, ar: `أيّ وحدة أنسب لقياس ${what}؟`, en: `Which unit is best for measuring ${what}? (Arabic)` };
  }
  const n = int(rng, 3, 7), [ar, en] = UNIT_STORY[key]!(n);
  return { eq: `${n}, 2`, answer: String(2 * n), wrongs: ints(2 * n, [n, n + 2, 2 * n + 1, 2 * n - 1, n * n]), ar, en };
});

export const EARLY_TOPICS: readonly Topic[] = [
  countingRange('count_123', /^الاعداد 1 2 3$/, 1, 3), countingRange('count_45', /^العددان 4 5$/, 4, 5), countingRange('count_678', /^الاعداد 6 7 8$/, 6, 8), countingRange('count_910', /^العددان 9 10$/, 9, 10),
  zero, ordinal, tensOnes('tens_ones_a', /^العشرات$/, 'tens'), tensOnes('tens_ones_b', /^الاحاد والعشرات$/, 'mixed'), tensOnes('tens_ones_c', /^تمثيل الاعداد ضمن منزلتين$/, 'model'),
  hundreds('hundreds_a', /^المئات$/), hundreds('hundreds_b', /^الاعداد ضمن ثلاث منازل$/), readWrite, thousands,
  evenOdd('even_odd_g1', /^الاعداد الزوجيه والاعداد الفرديه$/, 1), evenOdd('even_odd_g2', /^الاعداد الزوجيه والاعداد الفرديه$/, 2),
  numberChart, countUpDown,
  skipCount('skip_g1', /^العد القفزي$/, [1, 1], () => [2, 5, 10], () => 60), skipCount('skip_g3', /^العد القفزي$/, [3, 3], () => [10, 100, 1000], () => 9999),
  skipCount('skip_g2', /^العد بالواحدات والعشرات والمئات$/, [2, 2], () => [1, 10, 100], () => 600),
  beforeAfter('before_after_g1', /^العدد السابق والعدد التالي$/, 1), beforeAfter('before_after_g2', /^العدد السابق والعدد التالي$/, 2),
  nearestTen, numberLineAdd('line_add', /^الجمع باستعمال خط الاعداد$/, true), numberLineAdd('line_sub', /^الطرح باستعمال خط الاعداد$/, false),
  doubles('double_a', /^الضعف$/, false), doubles('double_b', /^الضعف مضافا اليه 1$/, true), doubling,
  makeTen, addProps('add_props_g1', /^خصائص عمليه الجمع$/, 1), addProps('add_props_g2', /^خصائص الجمع$/, 2),
  relatedFacts('related_g1', 1), relatedFacts('related_g3', 3), missingNumber,
  mentalG1('mental_add', /^الجمع الذهني$/, true), mentalG1('mental_sub', /^الطرح الذهني$/, false),
  tensG1('tens_add_g1', /^جمع العشرات$/, true), tensG1('tens_sub_g1', /^طرح العشرات$/, false),
  twoDigitG1('two_digit_add_g1', /^جمع عددين من منزلتين$/, true), twoDigitG1('two_digit_sub_g1', /^طرح عددين من منزلتين$/, false),
  subDoubles, subMakeTen, addMakeTen, addThree,
  solids, planeShapes('plane_shapes', /^الاشكال المستويه$/, [1, 2]), planeShapes('plane_sides_g1', /^اضلاع الاشكال المستويه ورؤوسها$/, [1, 1]), planeShapes('plane_sides_g2', /^الاضلاع والرؤوس$/, [2, 2]),
  solidParts, geoPattern,
  halfQuarter('half', /^النصف$/, 'نصف'), halfQuarter('quarter', /^الربع$/, 'ربع'), equalParts, fractionOfSetG1, fractionOfSetG3,
  unitFraction, unitFractionOfSet, wholeFraction, fractionOne, fractionLine,
  numberLineG2,
  mentalMultiples('mental_mult_add_g2', /^جمع مضاعفات العشره والمئه ذهنيا$/, true, 2), mentalMultiples('mental_mult_sub_g2', /^طرح مضاعفات العشره والمئه ذهنيا$/, false, 2),
  mentalMultiples('mental_mult_add_g3', /^جمع مضاعفات 10 و100 و1000$/, true, 3), mentalMultiples('mental_mult_sub_g3', /^طرح مضاعفات 10 و100 و1000$/, false, 3),
  equalGroups('equal_groups_a', /^المجموعات المتساويه$/), equalGroups('equal_groups_b', /^تكوين المجموعات المتساويه$/, true), divisionRelation,
  mulProps, divProps, remainder,
  divisionQ('div_no_rem', /^القسمه من دون باق \(الناتج من رقمين\)$/, true, false), divisionQ('div_rem_2', /^القسمه مع باق \(الناتج من رقمين\)$/, true, true), divisionQ('div_rem_1', /^القسمه مع باق \(الناتج من رقم واحد\)$/, false, true),
  tensMulG3, tensDivG3, distributive, mulNoRegroup('mul_no_regroup', /^الضرب من دون اعاده التجميع$/, false), mulNoRegroup('mul_regroup', /^الضرب مع اعاده التجميع$/, true),
  ...columnTopics,
  twoWay, pointLineRay, angleG3, lineRelations('lines_g3', /^مستقيمات خاصه$/, 3), lineRelations('lines_g4', /^المستقيمات المتوازيه والمتقاطعه$/, 4), angleArithmetic,
  numberPatterns, inputOutput, decimalMoney,
  coins('coins_a', /^القطع النقديه$/), coins('coins_b', /^القطع النقديه المتساويه$/), coins('coins_c', /^استعمال القطع النقديه$/), dinar, banknotes,
  weekDays, hourTime('hour_full', /^الوقت بالساعات الكامله$/, false), hourTime('hour_half', /^الوقت بنصف الساعه$/, true),
  nearestMinutes('time_5', /^الوقت لاقرب 5 دقائق$/, 5), nearestMinutes('time_15', /^الوقت لاقرب ربع ساعه$/, 15), monthsOfYear, amPm, calendar,
  compareMeasure('compare_len', /^مقارنه الاطوال وترتيبها$/, 'قيس طولا', 'الأطول', 'length', 'longest', 'أطوال'),
  compareMeasure('compare_mass', /^مقارنه الكتل وترتيبها$/, 'قيست كتلتا', 'الأثقل', 'mass', 'heaviest', 'كتل'),
  compareMeasure('compare_cap', /^مقارنه السعات وترتيبها$/, 'قيست سعتا', 'الأكبر سعة', 'capacity', 'largest', 'سعات'),
  unitsNonStd('units_len_g1', /^وحدات الطول غير القياسيه$/, 'length'), unitsNonStd('units_mass_g1', /^وحدات الكتله غير القياسيه$/, 'mass'), unitsNonStd('units_cap_g1', /^وحدات السعه غير القياسيه$/, 'capacity'),
  position, classifyOne, classifyTwo, guessCheck, chooseOp, dailyOrder, dataTable, pictoMake, pictoRead,
  centimetre, unitsG2('units_m_g2', /^المتر$/, 'متر', 'سنتيمتر', 100, 'metre', 'centimetres'),
  unitsG2('units_kg_g2', /^الغرام والكيلوغرام$/, 'كيلوغرام', 'غرام', 1000, 'kilogram', 'grams'), unitsG2('units_l_g2', /^اللتر والمليلتر$/, 'لتر', 'مليلتر', 1000, 'litre', 'millilitres'),
];
