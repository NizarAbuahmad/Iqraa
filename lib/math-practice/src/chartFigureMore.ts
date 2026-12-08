/**
 * Figure-bearing questions for three more data lessons (spec 2026-12-06, slice 4b): reading a tally chart (Grade 2,
 * «تفسير البيانات الممثلة بجدول الإشارات»), a line graph (Grade 5, «التمثيل بالخطوط») and a double bar graph (Grade 5,
 * «التمثيل بالأعمدة المزدوجة»). The same rules as `chartFigure.ts`: each draft is built from ONE parameter set, the figure
 * draws it, and the answer is worked out from the figure's own numbers.
 *
 * What the picture carries is not in the stem. A tally chart prints strokes and no number, a line graph and a double bar
 * graph print their gridline numbers and never a datum, so no stem below holds a digit at all: «كم سيارة حمراء مرّت…؟»,
 * never «الحمراء ٧ فكم…». (Unlike a dot plot or a stem-and-leaf plot, none of these three has a place to look that is a number:
 * the places are names.)
 *
 * Category names are the only free text in a figure, and the gate keeps them to 8 letters (series names to 10). The
 * templates' own lists have longer ones, and a figure holds one set of names, so the lists here are the templates' names
 * that fit plus short ones of the same kind (named per list below). A key that is a name asks for it «as written in the
 * figure»; a «من X إلى Y» key (the largest rise of a line graph) is a pair of such names.
 *
 * The distractors are the figure's own neighbours: the adjacent row, column or point, the wrong operation, the key forgotten
 * (groups counted, not the strokes they stand for), a gridline too many or too few, the pair in the wrong direction. The
 * answer is never `verified` and carries no `check`: nothing has checked it (CLAUDE.md, *Things that have bitten before*).
 *
 * Slice 4b task 4 adds three more lessons: a pie chart (Grade 6, «القطاعات الدائرية»: the missing sector, and a sector's count from
 * its angle and the printed total), a box plot (Grade 8, «الربيعيات»: the range, the interquartile range, the median, read against the
 * axis) and a histogram (Grade 9, «المدرجات التكرارية»: the total, the tallest class, the count from or below a class; the class-width
 * question stays words, because the drawing's alt text states the span of the classes and a reader of the text alone would be handed the width). The
 * same rules, and the pie's own: it prints the share of every sector but at most one (the textbook's pie IS its labels), so a key is
 * never allowed to equal a printed share, and a count asked from a printed total is a whole number for every sector.
 *
 * Imports are leaves only (`chartFigure.ts`, `topicKit`, `@workspace/figure` types): `stats.ts`, `g5.ts`, `geometry.ts`, `g8.ts` and
 * `lessonFits.ts` import this file.
 */
import type { ChartFigure } from '@workspace/figure';
import { AS_DRAWN, byNearness, distinct, ints, label, nameWrongs, shuffle, sum } from './chartFigure.ts';
import { gcd, int, pick, wrongsFrom, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const MORE_FAMILIES = [
  'tally_count', 'tally_diff', 'tally_most',
  'line_value', 'line_extreme', 'line_rise', 'line_diff',
  'dbar_total', 'dbar_gap', 'dbar_widest', 'dbar_lead',
  'pie_missing', 'pie_count',
  'box_range', 'box_iqr', 'box_median',
  'hist_total', 'hist_tallest', 'hist_from',
] as const;
export type MoreFamily = (typeof MORE_FAMILIES)[number];

export interface ChartMoreOptions {
  /** Not used to choose a mode (each family has its grade's lesson); accepted so every chart draft takes the same options. */
  grade?: number;
}

/**
 * The families the multi-kind `readData` factory (`stats.ts`) may turn one of its kinds into: Grade 2, kind 11 (the
 * comparison of two tally rows) becomes a drawing of the tally and asks about it. A pure lookup, so the hook can ask it AFTER
 * the kind is chosen and draw nothing when the answer is «none» or figures are off. The other tally kinds (the bundles in a
 * count, the count from bundles and singles) stay words: the stem gives the bundles.
 */
export function readDataMoreFamilies(grade: number, kind: number): readonly MoreFamily[] {
  return grade === 2 && kind === 11 ? ['tally_diff', 'tally_count', 'tally_most'] : [];
}

/** Survey sizes whose name agrees as «N طالبًا» (last two digits 11–99): the Grade 6 pie template's (`sector_fraction`, `geometry.ts`) and the printed total of `pie_count`. */
export const SURVEY_TOTALS = [36, 60, 72, 120, 180, 240, 360];

/** «How many more» has no «0» option: nobody asks it of two rows that are level. */
const positive = (xs: number[]) => xs.filter(x => x > 0);

/** The `line_rise` key is a pair written «من X إلى Y», not a name the figure holds: the stem says that shape, not that it is «as written in the figure». */
const PAIR_FORM = ' (answer in the form «من … إلى …», with the names written as in the figure)';

const eqOf = (family: MoreFamily, ...parts: Array<number | string | number[]>) => `chart ${family} ${parts.map(p => (Array.isArray(p) ? p.join(',') : String(p))).join(' ')}`;

// ─── tally charts (Grade 2) ──────────────────────────────────────────────────

interface TallySubject {
  /** Names are letters only, at most 8 characters (the tally's limit). */
  names: Array<[string, string]>;
  intro: { ar: string; en: string };
  countAr: (n: string) => string; countEn: (en: string, ar: string) => string;
  diffAr: (a: string, b: string) => string; diffEn: (a: string, b: string) => string;
  mostAr: string; leastAr: string; mostEn: string; leastEn: string;
}
const TALLY_SUBJECTS: TallySubject[] = [
  {
    // the lesson's own story (cars by colour); the template's red and blue are the first two names
    names: [['حمراء', 'red'], ['زرقاء', 'blue'], ['بيضاء', 'white'], ['سوداء', 'black'], ['خضراء', 'green'], ['صفراء', 'yellow']],
    intro: { ar: 'يبين جدول الإشارات المجاور ألوان السيارات التي مرّت أمام المدرسة.', en: 'The tally chart shows the colours of the cars that passed the school.' },
    countAr: n => `كم سيارة ${n} مرّت أمام المدرسة؟`,
    countEn: (en, ar) => `How many ${en} («${ar}») cars passed the school?`,
    diffAr: (a, b) => `بكم يزيد عدد السيارات ال${a} على عدد السيارات ال${b}؟`,
    diffEn: (a, b) => `How many more ${a} cars than ${b} cars passed the school?`,
    mostAr: 'ما لون السيارات الأكثر عددًا؟', leastAr: 'ما لون السيارات الأقل عددًا؟',
    mostEn: 'Which colour of car is the most numerous?', leastEn: 'Which colour of car is the least numerous?',
  },
  {
    names: [['تفاح', 'apples'], ['موز', 'bananas'], ['برتقال', 'oranges'], ['عنب', 'grapes'], ['كرز', 'cherries'], ['فراولة', 'strawberries']],
    intro: { ar: 'يبين جدول الإشارات المجاور عدد الطلاب الذين اختاروا كل نوع من الفاكهة.', en: 'The tally chart shows how many pupils chose each kind of fruit.' },
    countAr: n => `كم طالبًا اختار ال${n}؟`,
    countEn: (en, ar) => `How many pupils chose ${en} («${ar}»)?`,
    diffAr: (a, b) => `بكم يزيد عدد الطلاب الذين اختاروا ال${a} على عدد الذين اختاروا ال${b}؟`,
    diffEn: (a, b) => `How many more pupils chose ${a} than ${b}?`,
    mostAr: 'أي نوع من الفاكهة اختاره أكبر عدد من الطلاب؟', leastAr: 'أي نوع من الفاكهة اختاره أقل عدد من الطلاب؟',
    mostEn: 'Which kind of fruit did the most pupils choose?', leastEn: 'Which kind of fruit did the fewest pupils choose?',
  },
];

/** Rows of distinct counts (so the most, the least and every difference are one answer), 1..`top` each, 80 in all at most. */
function tallyRows(rng: Rng, diff: D) {
  const k = diff === 'easy' ? 3 : diff === 'medium' ? 4 : 5;
  const top = diff === 'easy' ? 12 : diff === 'medium' ? 18 : 24;
  const subject = pick(rng, TALLY_SUBJECTS);
  const chosen = shuffle(rng, subject.names).slice(0, k);
  for (let tries = 0; tries < 1000; tries++) {
    // a hard tally has a long row: five rows below five strokes each would not need the groups it is about
    const ns = distinct(rng, k, 1, top);
    if (sum(ns) <= 80 && (diff !== 'hard' || Math.max(...ns) >= 10)) return { subject, chosen, ns };
  }
  throw new Error('tallyRows: no rows found');
}

function tallyDraft(rng: Rng, diff: D, family: MoreFamily): Draft {
  const { subject: s, chosen, ns } = tallyRows(rng, diff);
  const visual: ChartFigure = { kind: 'chart', mode: 'tally', items: chosen.map((c, i) => ({ name: c[0], n: ns[i]! })) };
  const outside = s.names.filter(c => !chosen.includes(c)).map(c => c[0]);
  switch (family) {
    case 'tally_count': {
      const i = int(rng, 0, chosen.length - 1);
      const key = ns[i]!;
      const groups = Math.floor(key / 5);
      return {
        eq: eqOf(family, ns, i),
        answer: String(key),
        // slips: the groups counted as one each (a group is five), the groups alone, a stroke too many or too few, the next row
        wrongs: ints(key, [groups + (key % 5), 5 * groups, key + 1, key - 1, ...byNearness(ns, i).map(j => ns[j]!)]),
        ar: `${s.intro.ar} ${s.countAr(chosen[i]![0])}`,
        en: `${s.intro.en} ${s.countEn(chosen[i]![1], chosen[i]![0])}`,
        visual,
      };
    }
    case 'tally_most': {
      const most = rng() < 0.5;
      const at = ns.indexOf(most ? Math.max(...ns) : Math.min(...ns));
      const key = chosen[at]![0];
      return {
        eq: eqOf(family, ns, most ? 'most' : 'least'),
        answer: key,
        wrongs: nameWrongs(key, byNearness(ns, at).map(j => chosen[j]![0]), outside),
        ar: `${s.intro.ar} ${most ? s.mostAr : s.leastAr}`,
        en: `${s.intro.en} ${most ? s.mostEn : s.leastEn}${AS_DRAWN}`,
        visual,
      };
    }
    default: { // tally_diff
      const o = shuffle(rng, ns.map((_, x) => x));
      const [i, j] = (ns[o[0]!]! > ns[o[1]!]! ? [o[0]!, o[1]!] : [o[1]!, o[0]!]) as [number, number];
      const key = ns[i]! - ns[j]!;
      return {
        eq: eqOf(family, ns, i, j),
        answer: String(key),
        // slips: the rows added, the longer row alone, the groups' difference with the strokes forgotten, a stroke off
        wrongs: ints(key, positive([ns[i]! + ns[j]!, ns[i]!, Math.floor(ns[i]! / 5) - Math.floor(ns[j]! / 5), key + 1, key - 1])),
        ar: `${s.intro.ar} ${s.diffAr(chosen[i]![0], chosen[j]![0])}`,
        en: `${s.intro.en} ${s.diffEn(label(chosen[i]!), label(chosen[j]!))}`,
        visual,
      };
    }
  }
}

// ─── line graphs (Grade 5) ───────────────────────────────────────────────────

/** In calendar order, so a window of consecutive entries is a stretch of time. Every name is at most 8 characters. */
const DAYS_FIT: Array<[string, string]> = [['السبت', 'Saturday'], ['الأحد', 'Sunday'], ['الاثنين', 'Monday'], ['الثلاثاء', 'Tuesday'], ['الأربعاء', 'Wednesday'], ['الخميس', 'Thursday']];
/** The template's September–February list has «تشرين الأول» (11 letters) and the other long ones, which the gate refuses: these six are the months whose names fit. */
const MONTHS_FIT: Array<[string, string]> = [['شباط', 'February'], ['آذار', 'March'], ['نيسان', 'April'], ['أيار', 'May'], ['حزيران', 'June'], ['تموز', 'July']];
/** The template's «الأسبوع الأول» is 13 letters: the ordinal alone is the label of a point, and the stem says «الأسبوع الأول». */
const WEEKS_FIT: Array<[string, string]> = [['الأول', 'the first week'], ['الثاني', 'the second week'], ['الثالث', 'the third week'], ['الرابع', 'the fourth week'], ['الخامس', 'the fifth week'], ['السادس', 'the sixth week']];

type LineFamily = 'line_value' | 'line_extreme' | 'line_rise' | 'line_diff';
interface LineStory {
  /** The points in order along the axis, and the prefix that turns a drawn name into the name in a stem («الأسبوع » + «الأول»). */
  names: Array<[string, string]>;
  say: (n: string) => string;
  families: LineFamily[];
  /** The gridline step, the lowest and highest value in steps, by tier. */
  steps: (diff: D) => number[]; lo: number; hi: (diff: D) => number;
  /** Strictly rising (a plant only grows): no «highest» to ask. */
  grows?: boolean;
  intro: { ar: string; en: string };
  valueAr: (n: string) => string; valueEn: (n: [string, string]) => string;
  extremeAr: (high: boolean) => string; extremeEn: (high: boolean) => string;
  diffAr: (a: string, b: string) => string; diffEn: (a: [string, string], b: [string, string]) => string;
  riseAr: string; riseEn: string;
}
const LINE_STORIES: LineStory[] = [
  {
    names: DAYS_FIT, say: n => `يوم ${n}`,
    families: ['line_value', 'line_extreme', 'line_rise', 'line_diff'],
    steps: () => [5], lo: 2, hi: d => (d === 'easy' ? 6 : 7),
    intro: { ar: 'يبيّن التمثيل بالخطوط المجاور درجات الحرارة العظمى في مدينة إربد خلال عدة أيام.', en: 'The line graph shows the highest temperature in Irbid over several days.' },
    valueAr: n => `ما درجة الحرارة العظمى ${n}؟`, valueEn: n => `What was the highest temperature on ${label(n)}?`,
    extremeAr: high => `في أيّ يوم كانت ${high ? 'أعلى' : 'أدنى'} درجة حرارة؟`, extremeEn: high => `On which day was it ${high ? 'hottest' : 'coldest'}?`,
    diffAr: (a, b) => `بكم درجة تزيد درجة الحرارة العظمى ${a} على درجتها ${b}؟`, diffEn: (a, b) => `By how many degrees was the temperature on ${label(a)} higher than on ${label(b)}?`,
    riseAr: 'بين أيّ يومين متتاليين كان أكبر ارتفاع في درجة الحرارة؟', riseEn: 'Between which two days in a row did the temperature rise the most?',
  },
  {
    names: MONTHS_FIT, say: n => `شهر ${n}`,
    families: ['line_value', 'line_extreme', 'line_rise', 'line_diff'],
    steps: d => (d === 'easy' ? [10] : [10, 20]), lo: 1, hi: () => 9,
    intro: { ar: 'يبيّن التمثيل بالخطوط المجاور عدد زوار مكتبة المدرسة في عدة أشهر.', en: "The line graph shows how many people visited the school library over several months." },
    valueAr: n => `كم زائرًا زار المكتبة في ${n}؟`, valueEn: n => `How many people visited the library in ${label(n)}?`,
    extremeAr: high => `في أيّ شهر كان عدد الزوار ${high ? 'الأكبر' : 'الأصغر'}؟`, extremeEn: high => `In which month was the number of visitors the ${high ? 'highest' : 'lowest'}?`,
    diffAr: (a, b) => `بكم يزيد عدد الزوار في ${a} على عددهم في ${b}؟`, diffEn: (a, b) => `How many more visitors were there in ${label(a)} than in ${label(b)}?`,
    riseAr: 'بين أيّ شهرين متتاليين كانت أكبر زيادة في عدد الزوار؟', riseEn: 'Between which two months in a row did the number of visitors rise the most?',
  },
  {
    names: WEEKS_FIT, say: n => `الأسبوع ${n}`,
    families: ['line_value', 'line_rise', 'line_diff'],
    steps: d => (d === 'easy' ? [1] : d === 'medium' ? [1, 2] : [2]), lo: 1, hi: () => 8, grows: true,
    intro: { ar: 'يبيّن التمثيل بالخطوط المجاور طول نبتة قاسته سلمى في نهاية كل أسبوع بالسنتيمتر.', en: 'The line graph shows the height of a plant, in centimetres, that Salma measured at the end of each week.' },
    valueAr: n => `كم سنتيمترًا كان طول النبتة في ${n}؟`, valueEn: n => `How many centimetres tall was the plant in ${label(n)}?`,
    extremeAr: () => '', extremeEn: () => '',
    diffAr: (a, b) => `بكم سنتيمترًا يزيد طول النبتة في ${a} على طولها في ${b}؟`, diffEn: (a, b) => `By how many centimetres was the plant taller in ${label(a)} than in ${label(b)}?`,
    riseAr: 'بين أيّ أسبوعين متتاليين كان أكبر نمو في طول النبتة؟', riseEn: 'Between which two weeks in a row did the plant grow the most?',
  },
];

/** `n` values in steps, `lo..hi`, that suit the family: not all equal and, for the question, one answer. */
function lineUnits(rng: Rng, n: number, lo: number, hi: number, grows: boolean, family: LineFamily): number[] {
  for (let tries = 0; tries < 5000; tries++) {
    let v: number[];
    if (grows) {
      // strictly rising: each week is at least one step taller than the last
      v = [];
      for (let k = 0, h = int(rng, lo, lo + 2); k < n; k++) { v.push(h); h += int(rng, 1, 3); }
      if (v[n - 1]! > hi) continue;
    } else {
      v = Array.from({ length: n }, () => int(rng, lo, hi));
    }
    const rises = v.slice(1).map((x, i) => x - v[i]!);
    const best = Math.max(...rises);
    const one = (x: number) => v.filter(y => y === x).length === 1;
    if (v.every(x => x === v[0])) continue;
    // a difference of at least two steps, so that `key − step` is still a difference
    if (family === 'line_diff' && Math.max(...v) - Math.min(...v) < 2) continue;
    if (family === 'line_extreme' && !(one(Math.max(...v)) && one(Math.min(...v)))) continue;
    if (family === 'line_rise' && !(best > 0 && rises.filter(r => r === best).length === 1)) continue;
    return v;
  }
  throw new Error('lineUnits: no values found');
}

function lineDraft(rng: Rng, diff: D, family: LineFamily): Draft {
  const story = pick(rng, LINE_STORIES.filter(s => s.families.includes(family)));
  const n = diff === 'easy' ? 4 : diff === 'medium' ? 5 : 6;
  const step = pick(rng, story.steps(diff));
  // the tallest point is at most nine steps and at most 100 (the gate's scale), whichever is lower
  const units = lineUnits(rng, n, story.lo, Math.min(story.hi(diff), Math.floor(100 / step)), !!story.grows, family);
  const v = units.map(u => u * step);
  const from = int(rng, 0, story.names.length - n);
  const pts = story.names.slice(from, from + n);
  const names = pts.map(p => p[0]);
  const outside = story.names.filter(p => !pts.includes(p)).map(p => p[0]);
  const visual: ChartFigure = { kind: 'chart', mode: 'line', step, items: pts.map((p, i) => ({ name: p[0], value: v[i]! })) };
  switch (family) {
    case 'line_value': {
      // not a point whose value is the step: the alt text states the step, so that key would be given away to a reader of the text alone
      const readable = v.flatMap((x, j) => (x === step ? [] : [j]));
      const i = readable[int(rng, 0, readable.length - 1)]!;
      const key = v[i]!;
      return {
        eq: eqOf(family, step, v, i),
        answer: String(key),
        // slips: the neighbouring points, a gridline too high or too low
        wrongs: ints(key, [...[i - 1, i + 1].filter(j => j >= 0 && j < n).map(j => v[j]!), key + step, key - step, ...byNearness(v, i).map(j => v[j]!)]),
        ar: `${story.intro.ar} ${story.valueAr(story.say(names[i]!))}`,
        en: `${story.intro.en} ${story.valueEn(pts[i]!)}`,
        visual,
      };
    }
    case 'line_extreme': {
      const high = rng() < 0.5;
      const at = v.indexOf(high ? Math.max(...v) : Math.min(...v));
      const key = names[at]!;
      return {
        eq: eqOf(family, step, v, high ? 'high' : 'low'),
        answer: key,
        wrongs: nameWrongs(key, byNearness(v, at).map(j => names[j]!), outside),
        ar: `${story.intro.ar} ${story.extremeAr(high)}`,
        en: `${story.intro.en} ${story.extremeEn(high)}${AS_DRAWN}`,
        visual,
      };
    }
    case 'line_rise': {
      const rises = v.slice(1).map((x, i) => x - v[i]!);
      const at = rises.indexOf(Math.max(...rises));
      const pair = (i: number, j: number) => `من ${names[i]} إلى ${names[j]}`;
      const key = pair(at, at + 1);
      // the other consecutive pairs (the nearest rise first), the key's pair read backwards, then pairs one point apart
      const consecutive = rises.map((_, i) => i).filter(i => i !== at).sort((a, b) => Math.abs(rises[a]! - rises[at]!) - Math.abs(rises[b]! - rises[at]!) || a - b).map(i => pair(i, i + 1));
      const skipping = Array.from({ length: n - 2 }, (_, i) => pair(i, i + 2));
      return {
        eq: eqOf(family, step, v),
        answer: key,
        wrongs: nameWrongs(key, [...consecutive, pair(at + 1, at), ...skipping], []),
        ar: `${story.intro.ar} ${story.riseAr}`,
        en: `${story.intro.en} ${story.riseEn}${PAIR_FORM}`,
        visual,
      };
    }
    default: { // line_diff
      // a pair at least two steps apart (`lineUnits` guarantees one), so `key − step` is a real difference too
      const apart = v.flatMap((x, i) => v.flatMap((y, j) => (x - y >= 2 * step ? [[i, j] as const] : [])));
      const [i, j] = pick(rng, apart);
      const key = v[i]! - v[j]!;
      return {
        eq: eqOf(family, step, v, i, j),
        answer: String(key),
        // slips: a gridline too many or too few, a neighbour of either point read instead, the higher point alone, the two added
        wrongs: ints(key, positive([key + step, key - step, ...[i - 1, i + 1].filter(m => m >= 0 && m < n && v[m]! > v[j]!).map(m => v[m]! - v[j]!), ...[j - 1, j + 1].filter(m => m >= 0 && m < n && v[i]! > v[m]!).map(m => v[i]! - v[m]!), v[i]!, v[i]! + v[j]!])),
        ar: `${story.intro.ar} ${story.diffAr(story.say(names[i]!), story.say(names[j]!))}`,
        en: `${story.intro.en} ${story.diffEn(pts[i]!, pts[j]!)}`,
        visual,
      };
    }
  }
}

// ─── double bar graphs (Grade 5) ─────────────────────────────────────────────

/**
 * The template's «كرة القدم» and «كرة السلة» are 9 characters and its «الرياضيات», «اللغة العربية», «التربية الفنية»,
 * «اللغة الإنجليزية», «الكرة الطائرة» and «تنس الطاولة» longer still, and the gate allows 8: these are the template's
 * «السباحة», «الجري», «العلوم» and short names of the same kind.
 */
const SPORTS_FIT: Array<[string, string]> = [['السباحة', 'swimming'], ['الجري', 'running'], ['التنس', 'tennis'], ['الجمباز', 'gymnastics'], ['الجودو', 'judo'], ['الرماية', 'archery']];
const SUBJECTS_FIT: Array<[string, string]> = [['العلوم', 'science'], ['الحاسوب', 'computing'], ['التاريخ', 'history'], ['الفنون', 'art'], ['الموسيقى', 'music']];
/** The template's own four ways to school (all fit). */
const WAYS: Array<[string, string]> = [['الحافلة', 'the bus'], ['المشي', 'walking'], ['السيارة', 'a car'], ['الدراجة', 'a bicycle']];

type DbarFamily = 'dbar_total' | 'dbar_gap' | 'dbar_widest' | 'dbar_lead';
interface DbarStory {
  cats: () => Array<[string, string]>;
  /** The categories are a stretch of time: a draw keeps them in the order `cats` lists them (calendar order) instead of shuffling. */
  ordered?: boolean;
  /** The legend (at most 10 letters each): the template's «العام الماضي» is 12, so the year is «الماضي» and «الحالي». */
  series: [[string, string], [string, string]];
  intro: { ar: string; en: string };
  total: (c: string) => string; totalEn: (c: [string, string]) => string;
  gap: (cat: string, lead: string, trail: string) => string; gapEn: (cat: [string, string], lead: string, trail: string) => string;
  widest: string; widestEn: string;
  lead: (lead: string, trail: string) => string; leadEn: (lead: string, trail: string) => string;
}
const sectionEn = (s: [string, string]): string => `${s[1]} («${s[0]}»)`;
const SECTIONS: [[string, string], [string, string]] = [['الشعبة أ', 'section A'], ['الشعبة ب', 'section B']];
const YEARS: [[string, string], [string, string]] = [['الماضي', 'last year'], ['الحالي', 'this year']];

const preferStory = (noun: string, nounEn: string, cats: () => Array<[string, string]>): DbarStory => ({
  cats, series: SECTIONS,
  intro: { ar: `يبيّن التمثيل بالأعمدة المزدوجة عدد طلاب شعبتين في الصف الخامس الذين يفضّلون كل ${noun}.`, en: `The double bar graph shows how many pupils of two fifth-grade sections prefer each ${nounEn}.` },
  total: c => `كم طالبًا في الشعبتين معًا يفضّلون ${c}؟`, totalEn: c => `How many pupils in the two sections together prefer ${label(c)}?`,
  gap: (c, L, T) => `بكم يزيد عدد طلاب ${L} الذين يفضّلون ${c} على عدد طلاب ${T}؟`,
  gapEn: (c, L, T) => `How many more pupils of ${L} than of ${T} prefer ${label(c)}?`,
  widest: `أيّ ${noun} كان الفرق بين عدد طلاب الشعبتين الذين يفضّلونها هو الأكبر؟`, widestEn: `For which ${nounEn} was the difference between the two sections the largest?`,
  lead: (L, T) => `أيّ ${noun} يفضّلها طلاب ${L} أكثر من طلاب ${T}؟`, leadEn: (L, T) => `Which ${nounEn} do pupils of ${L} prefer to pupils of ${T}?`,
});
const DBAR_STORIES: DbarStory[] = [
  preferStory('رياضة', 'sport', () => SPORTS_FIT),
  preferStory('مادة', 'subject', () => SUBJECTS_FIT),
  {
    cats: () => WAYS, series: YEARS,
    intro: { ar: 'يبيّن التمثيل بالأعمدة المزدوجة عدد الطلاب الذين يأتون إلى المدرسة بكل وسيلة في عامين.', en: 'The double bar graph shows how many pupils come to school each way in two years.' },
    total: c => `كم طالبًا جاؤوا إلى المدرسة عن طريق ${c} في العامين معًا؟`, totalEn: c => `How many pupils came to school this way, ${label(c)}, in the two years together?`,
    gap: (c, L, T) => `بكم يزيد عدد الطلاب الذين جاؤوا إلى المدرسة عن طريق ${c} في العام ${L} على عددهم في العام ${T}؟`,
    gapEn: (c, L, T) => `How many more pupils came to school this way, ${label(c)}, ${L} than ${T}?`,
    widest: 'عن أيّ وسيلة كان الفرق بين عدد الطلاب في العامين هو الأكبر؟', widestEn: 'For which way to school was the difference between the two years the largest?',
    lead: (L, T) => `أيّ وسيلة كان عدد من جاؤوا بها في العام ${L} أكبر منه في العام ${T}؟`, leadEn: (L, T) => `Which way to school had more pupils ${L} than ${T}?`,
  },
  {
    cats: () => MONTHS_FIT.slice(0, 5), series: SECTIONS, ordered: true,
    intro: { ar: 'يبيّن التمثيل بالأعمدة المزدوجة عدد الكتب التي استعارتها شعبتا الصف الخامس من مكتبة المدرسة في كل شهر.', en: 'The double bar graph shows how many books two fifth-grade sections borrowed from the school library each month.' },
    total: c => `كم كتابًا استعارتها الشعبتان معًا في شهر ${c}؟`, totalEn: c => `How many books did the two sections borrow together in ${label(c)}?`,
    gap: (c, L, T) => `بكم يزيد عدد الكتب التي استعارتها ${L} في شهر ${c} على عدد الكتب التي استعارتها ${T}؟`,
    gapEn: (c, L, T) => `How many more books did ${L} borrow than ${T} in ${label(c)}?`,
    widest: 'في أيّ شهر كان الفرق بين عدد الكتب التي استعارتها الشعبتان هو الأكبر؟', widestEn: 'In which month was the difference between the books the two sections borrowed the largest?',
    lead: (L, T) => `في أيّ شهر استعارت ${L} كتبًا أكثر من ${T}؟`, leadEn: (L, T) => `In which month did ${L} borrow more books than ${T}?`,
  },
];

/**
 * `k` categories of two columns whose gaps are all different and not zero, and exactly one of which leans the other way
 * from the rest: so the widest gap is one category and so is the one where the first series is (or is not) ahead.
 * Values are in steps, `1..top`, and the tallest column is at most `top` steps.
 */
function dbarPairs(rng: Rng, k: number, top: number): { pairs: Array<[number, number]>; odd: number; firstLeads: boolean } {
  const gaps = distinct(rng, k, 1, top - 1);
  const odd = int(rng, 0, k - 1);
  const firstLeads = rng() < 0.5; // in the odd category the first series is ahead iff firstLeads
  const pairs = gaps.map((g, i): [number, number] => {
    const base = int(rng, 1, top - g);
    return (i === odd ? firstLeads : !firstLeads) ? [base + g, base] : [base, base + g];
  });
  return { pairs, odd, firstLeads };
}

function dbarDraft(rng: Rng, diff: D, family: DbarFamily): Draft {
  const story = pick(rng, DBAR_STORIES);
  const k = diff === 'easy' ? 3 : 4;
  const top = diff === 'easy' ? 5 : diff === 'medium' ? 7 : 8;
  const step = pick(rng, diff === 'easy' ? [1, 2] : diff === 'medium' ? [2, 5] : [5, 10]);
  const { pairs, odd, firstLeads } = dbarPairs(rng, k, top);
  const all = story.cats();
  // a stretch of months stays in calendar order (the picked ones, sorted back); anything else is shuffled as before
  const cats = story.ordered
    ? shuffle(rng, all.map((_, x) => x)).slice(0, k).sort((x, y) => x - y).map(x => all[x]!)
    : shuffle(rng, all).slice(0, k);
  const names = cats.map(c => c[0]);
  const outside = all.filter(c => !cats.includes(c)).map(c => c[0]);
  const [s0, s1] = story.series;
  const visual: ChartFigure = {
    kind: 'chart', mode: 'double-bar', step, series: [s0[0], s1[0]],
    items: cats.map((c, i) => ({ name: c[0], a: pairs[i]![0] * step, b: pairs[i]![1] * step })),
  };
  const a = pairs.map(p => p[0] * step);
  const b = pairs.map(p => p[1] * step);
  const gaps = a.map((x, i) => Math.abs(x - b[i]!));
  const totals = a.map((x, i) => x + b[i]!);
  const eq = (...extra: Array<number | string | number[]>) => eqOf(family, step, a, b, ...extra);
  switch (family) {
    case 'dbar_total': {
      const i = int(rng, 0, k - 1);
      const key = a[i]! + b[i]!;
      return {
        eq: eq(i),
        answer: String(key),
        // slips: a gridline off, another category's total, the taller column alone, the two columns subtracted
        wrongs: ints(key, [key + step, key - step, ...byNearness(totals, i).map(j => totals[j]!), Math.max(a[i]!, b[i]!), gaps[i]!]),
        ar: `${story.intro.ar} ${story.total(cats[i]![0])}`,
        en: `${story.intro.en} ${story.totalEn(cats[i]!)}`,
        visual,
      };
    }
    case 'dbar_gap': {
      // a gap of at least two steps (the gaps are all different, so some category has one), so `key − step` is a real gap too
      const i = pick(rng, gaps.map((g, x) => (g >= 2 * step ? x : -1)).filter(x => x >= 0));
      const key = gaps[i]!;
      const lead = a[i]! > b[i]! ? 0 : 1;
      const [L, T] = lead === 0 ? [s0, s1] : [s1, s0];
      return {
        eq: eq(i),
        answer: String(key),
        // slips: a gridline off, another category's gap, the columns added, the taller column alone
        wrongs: ints(key, positive([key + step, key - step, ...byNearness(gaps, i).map(j => gaps[j]!), a[i]! + b[i]!, Math.max(a[i]!, b[i]!)])),
        ar: `${story.intro.ar} ${story.gap(cats[i]![0], L[0], T[0])}`,
        en: `${story.intro.en} ${story.gapEn(cats[i]!, sectionEn(L), sectionEn(T))}`,
        visual,
      };
    }
    case 'dbar_widest': {
      const at = gaps.indexOf(Math.max(...gaps));
      const key = names[at]!;
      return {
        eq: eq('widest'),
        answer: key,
        wrongs: nameWrongs(key, byNearness(gaps, at).map(j => names[j]!), outside),
        ar: `${story.intro.ar} ${story.widest}`,
        en: `${story.intro.en} ${story.widestEn}${AS_DRAWN}`,
        visual,
      };
    }
    default: { // dbar_lead: the one category where the series that leads in `odd` is ahead
      const key = names[odd]!;
      const [L, T] = firstLeads ? [s0, s1] : [s1, s0];
      return {
        eq: eq('lead', odd),
        answer: key,
        wrongs: nameWrongs(key, byNearness(gaps, odd).map(j => names[j]!), outside),
        ar: `${story.intro.ar} ${story.lead(L[0], T[0])}`,
        en: `${story.intro.en} ${story.leadEn(sectionEn(L), sectionEn(T))}${AS_DRAWN}`,
        visual,
      };
    }
  }
}

// ─── pie charts (Grade 6) ────────────────────────────────────────────────────

type PieFamily = 'pie_missing' | 'pie_count';
interface PieStory {
  /** Names are letters and spaces only, at most 10 characters (the pie's limit). */
  names: Array<[string, string]>;
  topicAr: string; topicEn: string;
}
const PIE_STORIES: PieStory[] = [
  { topicAr: 'الرياضة المفضلة لدى طلاب المدرسة', topicEn: 'the favourite sport of the pupils of a school',
    names: [['كرة القدم', 'football'], ['كرة السلة', 'basketball'], ['السباحة', 'swimming'], ['الجري', 'running'], ['التنس', 'tennis'], ['الجمباز', 'gymnastics']] },
  { topicAr: 'المادة المفضلة لدى طلاب الصف', topicEn: 'the favourite subject of the pupils of a class',
    names: [['العلوم', 'science'], ['الحاسوب', 'computing'], ['التاريخ', 'history'], ['الفنون', 'art'], ['الموسيقى', 'music'], ['الجغرافيا', 'geography']] },
  { topicAr: 'الهواية المفضلة لدى طلاب المدرسة', topicEn: 'the favourite hobby of the pupils of a school',
    names: [['القراءة', 'reading'], ['الرسم', 'drawing'], ['الرياضة', 'sport'], ['الطبخ', 'cooking'], ['التصوير', 'photography'], ['الموسيقى', 'music']] },
];

/**
 * `k` angles, multiples of `g`, each at least `minShare` and 360 in all. Stars and bars: `k - 1` distinct cut points in
 * `1..R + k - 1` split the spare units (`R`) among the sectors.
 */
function pieShares(rng: Rng, k: number, g: number, minShare: number): number[] {
  const base = Math.ceil(minShare / g);
  const spare = 360 / g - k * base;
  if (spare < 0) throw new Error('pieShares: no room');
  const cuts = [0, ...distinct(rng, k - 1, 1, spare + k - 1).sort((a, b) => a - b), spare + k];
  return cuts.slice(1).map((c, i) => (base + (c - cuts[i]! - 1)) * g);
}
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
/** An angle option: «N°», never a printed share (a wrong option equal to one on the page would mark the key as the only one that is not). */
const degs = (key: number, cands: number[], printed: number[]) =>
  wrongsFrom(`${key}°`, cands.filter(c => Number.isInteger(c) && c > 0 && c < 360 && !printed.includes(c)).map(c => `${c}°`), k => `${key + 5 * Math.abs(k)}°`);

/** A count option: a whole number, never one of the printed angles (every sector of a `pie_count` is labelled, so a printed angle among the options is no distractor), padded from the key's neighbours that are not printed either. */
const countOpts = (key: number, cands: number[], printed: number[]) => {
  const ok = (c: number) => Number.isInteger(c) && c >= 0 && !printed.includes(c);
  return wrongsFrom(String(key), cands.filter(ok).map(String), k => (ok(key + k) ? String(key + k) : ''));
};

function pieDraft(rng: Rng, diff: D, family: PieFamily): Draft {
  const story = pick(rng, PIE_STORIES);
  const k = diff === 'easy' ? 3 : diff === 'medium' ? 4 : 5;
  const intro = { ar: `يبيّن التمثيل بالقطاعات الدائرية المجاور نتائج استطلاع عن ${story.topicAr}.`, en: `The pie chart shows the results of a survey about ${story.topicEn}.` };
  const chosen = shuffle(rng, story.names).slice(0, k);
  const names = chosen.map(c => c[0]);
  if (family === 'pie_missing') {
    for (let tries = 0; tries < 1000; tries++) {
      const shares = pieShares(rng, k, 10, 30);
      // all different, so that no printed share is the key
      if (new Set(shares).size !== k) continue;
      const u = int(rng, 0, k - 1);
      const key = shares[u]!;
      const printed = shares.filter((_, i) => i !== u);
      const S = sum(printed);
      const visual: ChartFigure = { kind: 'chart', mode: 'pie', unit: 'degree', items: chosen.map((c, i) => ({ name: c[0], value: shares[i]! })), unknown: u };
      return {
        eq: eqOf(family, shares, u),
        answer: `${key}°`,
        // slips: the printed angles added (the 360 forgotten), a step off either way, the semicircle's 180 for the whole, the whole less one angle (not all)
        wrongs: degs(key, [S, key - 10, key + 10, 180 - S, 360 - printed[0]!, key + 20, key - 20], printed),
        ar: `${intro.ar} كُتبت زاوية كل قطاع على الشكل ما عدا قطاع ${names[u]} الذي وُضع عليه الرمز «؟». ما قياس زاويته؟`,
        en: `${intro.en} The angle of every sector is written on the chart except the sector for ${label(chosen[u]!)}, which is marked «?». What is its angle?`,
        visual,
      };
    }
    throw new Error('pieDraft: no angles found');
  }
  // pie_count: a survey of N pupils; every sector's count N × angle / 360 is a whole number, whichever sector is asked
  for (let tries = 0; tries < 1000; tries++) {
    const total = pick(rng, SURVEY_TOTALS.filter(t => t !== 360));
    const g = lcm(5, 360 / gcd(360, total));
    const shares = pieShares(rng, k, g, 30);
    const u = int(rng, 0, k - 1);
    const key = (shares[u]! * total) / 360;
    // a count that is also a printed angle would be read off the page
    if (shares.includes(key)) continue;
    const each = shares.map(v => (v * total) / 360);
    const visual: ChartFigure = { kind: 'chart', mode: 'pie', unit: 'degree', items: chosen.map((c, i) => ({ name: c[0], value: shares[i]! })), total };
    return {
      eq: eqOf(family, shares, total, u),
      answer: String(key),
      // slips: another sector read instead (the nearest count first), the rest of the survey, the angle itself, a pupil off
      // (the angle itself is the slip of reading the wrong figure, but it is printed: it is left out, as is every other printed angle)
      wrongs: countOpts(key, (() => { const near = byNearness(each, u).map(j => each[j]!); return [near[0]!, key + 1, near[1]!, key - 1, ...near.slice(2), total - key]; })(), shares),
      ar: `${intro.ar} المجموع المكتوب أسفل الشكل هو عدد الطلاب الذين شاركوا في الاستطلاع. كم طالبًا اختاروا ${names[u]}؟`,
      en: `${intro.en} The total written under the chart is the number of pupils who took part. How many pupils chose ${label(chosen[u]!)}?`,
      visual,
    };
  }
  throw new Error('pieDraft: no survey found');
}

// ─── box plots (Grade 8) ─────────────────────────────────────────────────────

type BoxFamily = 'box_range' | 'box_iqr' | 'box_median';
const BOX_STORIES: Array<{ ar: string; en: string }> = [
  { ar: 'علامات طلاب صف في اختبار', en: 'the marks of a class in a test' },
  { ar: 'أطوال نباتات بالسنتيمتر', en: 'the heights of plants in centimetres' },
  { ar: 'الزمن الذي استغرقه طلاب في حل واجب بالدقائق', en: 'the minutes pupils took to do a piece of homework' },
];

/**
 * Five strictly increasing marks that are multiples of the axis `tick`, on an axis whose ends are ticks and that has at most
 * 12 intervals (and ends at 100 or below): a mark is read against the gridlines, so each has one. An easy plot has a coarse
 * tick and short gaps, a hard one a fine tick.
 */
function boxMarks(rng: Rng, diff: D) {
  const tick = diff === 'easy' ? 10 : diff === 'medium' ? 5 : pick(rng, [2, 5]);
  const maxGap = diff === 'medium' ? 4 : 3;
  for (let tries = 0; tries < 2000; tries++) {
    const gaps = Array.from({ length: 4 }, () => int(rng, 1, maxGap));
    const lead = int(rng, 0, 1), tail = int(rng, 0, 1);
    const intervals = sum(gaps) + lead + tail;
    if (intervals > 12) continue;
    const from = tick * int(rng, 0, diff === 'easy' ? 2 : 6);
    const to = from + intervals * tick;
    if (to > 100) continue;
    const marks = [from + lead * tick];
    for (const g of gaps) marks.push(marks[marks.length - 1]! + g * tick);
    return { tick, from, to, marks };
  }
  throw new Error('boxMarks: no marks found');
}

function boxDraft(rng: Rng, diff: D, family: BoxFamily): Draft {
  const { tick, from, to, marks } = boxMarks(rng, diff);
  const [lo, q1, med, q3, hi] = marks as [number, number, number, number, number];
  const story = pick(rng, BOX_STORIES);
  const visual: ChartFigure = { kind: 'chart', mode: 'box', from, to, tick, min: lo, q1, median: med, q3, max: hi };
  const intro = { ar: `يبيّن الصندوق ذو العارضتين المجاور ${story.ar}.`, en: `The box plot shows ${story.en}.` };
  if (family === 'box_median') {
    return {
      eq: eqOf(family, marks, from, to, tick),
      answer: String(med),
      // slips: a quartile, the middle of the two ends, the next tick either side
      wrongs: ints(med, [q1, q3, (lo + hi) / 2, med - tick, med + tick]),
      ar: `${intro.ar} ما الوسيط؟`,
      en: `${intro.en} What is the median?`,
      visual,
    };
  }
  const iqr = family === 'box_iqr';
  const key = iqr ? q3 - q1 : hi - lo;
  return {
    eq: eqOf(family, marks, from, to, tick),
    answer: String(key),
    // slips (the template's): the other spread, the half-box, a mark read as the spread
    wrongs: ints(key, iqr ? [hi - lo, q3 - med, q3, med - q1, hi - q3 + (q1 - lo), key + tick, key - tick] : [q3 - q1, hi, hi - med, key + tick, key - tick, hi - q3, q1 - lo]),
    ar: `${intro.ar} ما ${iqr ? 'المدى الربيعي' : 'المدى'}؟`,
    en: `${intro.en} What is the ${iqr ? 'interquartile range' : 'range'}?`,
    visual,
  };
}

// ─── histograms (Grade 9) ────────────────────────────────────────────────────

type HistFamily = 'hist_total' | 'hist_tallest' | 'hist_from';
/** What a histogram counts: the template's own three (`histogram_g9`, `lessonFits.ts`). */
const HIST_CTX: Array<{ what: string; noun: string; whatEn: string }> = [
  { what: 'أطوال نباتات بالسنتيمتر', noun: 'النباتات', whatEn: 'plant heights in cm' },
  { what: 'أزمنة جري طلاب بالثانية', noun: 'الطلاب', whatEn: "pupils' running times in seconds" },
  { what: 'كتل طرود بالكيلوغرام', noun: 'الطرود', whatEn: 'parcel masses in kg' },
];

function histDraft(rng: Rng, diff: D, family: HistFamily): Draft {
  const ctx = pick(rng, HIST_CTX);
  const w = pick(rng, [5, 10]), s0 = w * int(rng, 0, 3);
  const n = diff === 'easy' ? 4 : diff === 'medium' ? 5 : 6;
  // the scale a bar is read against: one per gridline when easy, then every 2 and every 5
  const step = diff === 'easy' ? 1 : diff === 'medium' ? 2 : 5;
  const starts = Array.from({ length: n }, (_, i) => s0 + i * w);
  // the numbers the drawing's alt text states (the span of the classes and the vertical scale): a numeric key equal to one is free to a reader of the text alone
  const stated = [s0, s0 + n * w - 1, step];
  // «from a mark upward» / «below a mark»: the mark is a class's lower bound (an axis label), so it must not also be a bar's count
  const askable = (c: number[]) =>
    starts.flatMap((m, i) => (i === 0 || c.includes(m) ? [] : ([true, false] as const).flatMap(up => {
      const key = up ? sum(c.slice(i)) : sum(c.slice(0, i));
      return stated.includes(key) ? [] : [{ i, up, key }];
    })));
  let counts: number[] = [];
  let ask: { i: number; up: boolean; key: number } | undefined;
  for (let tries = 0; tries < 5000; tries++) {
    // 2..9 steps tall: the scale has at most ten gridlines
    const c = Array.from({ length: n }, () => int(rng, 2, 9) * step);
    const top = Math.max(...c);
    if (c.filter(x => x === top).length !== 1) continue;
    if (family === 'hist_total' && stated.includes(sum(c))) continue;
    if (family === 'hist_from') {
      const options = askable(c);
      if (options.length === 0) continue;
      ask = options[int(rng, 0, options.length - 1)];
    }
    counts = c;
    break;
  }
  if (counts.length === 0) throw new Error('histDraft: no counts found');
  const classLabel = (a: number) => `${a}–${a + w - 1}`;
  const visual: ChartFigure = { kind: 'chart', mode: 'histogram', step, from: s0, width: w, counts };
  const total = sum(counts), top = Math.max(...counts);
  const head = { ar: `يبيّن المدرج التكراري المجاور ${ctx.what}.`, en: `The histogram shows ${ctx.whatEn}.` };
  switch (family) {
    case 'hist_total':
      return {
        eq: eqOf(family, step, w, s0, counts),
        answer: String(total),
        // slips: a bar left out, the tallest bar alone, a class width added, a bar for every class as tall as the tallest
        wrongs: ints(total, [total - counts[0]!, top, total + w, n * top, total + step, total - step]),
        ar: `${head.ar} ما عدد ${ctx.noun} الكلي؟`,
        en: `${head.en} How many are there in all?`,
        visual,
      };
    case 'hist_tallest': {
      const at = counts.indexOf(top);
      const key = classLabel(starts[at]!);
      return {
        eq: eqOf(family, step, w, s0, counts),
        answer: key,
        // the other classes, the nearest bar first
        wrongs: byNearness(counts, at).slice(0, 3).map(j => classLabel(starts[j]!)),
        ar: `${head.ar} ما الفئة التي يمثلها أطول عمود؟`,
        en: `${head.en} Which class has the tallest bar?${AS_DRAWN}`,
        visual,
      };
    }
    default: { // hist_from: how many in the classes from a mark upward, or below one
      const { i, up, key } = ask!;
      return {
        eq: eqOf(family, step, w, s0, counts, i, up ? 'up' : 'below'),
        answer: String(key),
        // slips: the other side, the class itself counted twice or left out, every class
        wrongs: ints(key, [total - key, key + counts[i]!, key - counts[i - 1]!, total, key + step, key - step]),
        ar: up ? `${head.ar} ما عدد ${ctx.noun} في الفئات من ${starts[i]} فأكثر؟` : `${head.ar} ما عدد ${ctx.noun} في الفئات الأقل من ${starts[i]}؟`,
        en: `${head.en} How many are in the classes ${up ? `from ${starts[i]} up` : `below ${starts[i]}`}?`,
        visual,
      };
    }
  }
}

/**
 * A figure question for `family`, from one parameter set. `diff` varies the sizes inside the gate's limits: an easy tally
 * has three rows of small counts and a hard one five rows and a long row; a line graph has four, five or six points; a double
 * bar graph three categories on a fine scale or four on a coarse one.
 */
export function chartMoreDraft(rng: Rng, diff: D, family: MoreFamily, _opts: ChartMoreOptions = {}): Draft {
  switch (family) {
    case 'tally_count': case 'tally_diff': case 'tally_most': return tallyDraft(rng, diff, family);
    case 'line_value': case 'line_extreme': case 'line_rise': case 'line_diff': return lineDraft(rng, diff, family);
    case 'dbar_total': case 'dbar_gap': case 'dbar_widest': case 'dbar_lead': return dbarDraft(rng, diff, family);
    case 'pie_missing': case 'pie_count': return pieDraft(rng, diff, family);
    case 'box_range': case 'box_iqr': case 'box_median': return boxDraft(rng, diff, family);
    case 'hist_total': case 'hist_tallest': case 'hist_from': return histDraft(rng, diff, family);
  }
}
