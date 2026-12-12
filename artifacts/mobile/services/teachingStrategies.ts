/**
 * The teaching-strategies library («دليل استراتيجيات التدريس»): what a teacher
 * can read to teach better — strategies, assessment habits, class management and
 * current trends — and the search over it. Pure, so `node --test` can pin it
 * (services/__tests__/teachingStrategies.test.ts); the screens are
 * app/teaching-strategies/index.tsx and [id].tsx.
 *
 * The articles live in the app, not on the server: they are a curated set, a list
 * in the app ships over the air and is type-checked, and reading it costs no AI
 * budget. The text sits inline as `{ ar, en }` (teachingStrategiesContent.ts)
 * rather than as i18n keys: these are long articles, and screen chrome still goes
 * through services/i18n.ts. Adding a strategy is one entry there, then a manual
 * `production` publish. Design:
 * docs/superpowers/specs/2026-12-03-teaching-strategies-library-design.md.
 *
 * A strategy that matches one of the lesson-plan generator's three styles names it
 * (`lessonStyle`), and its page offers «خطّط درسًا بهذه الاستراتيجية», which opens
 * the lesson-plan screen with that style picked. Nothing else about the generator
 * changes: a strategy is not a new style.
 */
import type { IconName } from '../constants/icons.ts';
import { foldForSearch } from './faqContent.ts';
import type { Lang } from './i18n.ts';
import { STRATEGIES as CONTENT } from './teachingStrategiesContent.ts';

export type Bilingual = { ar: string; en: string };

export type StrategyCategoryId = 'strategies' | 'assessment' | 'differentiation' | 'trends';

export type StrategyCategory = { id: StrategyCategoryId; title: Bilingual; icon: IconName };

/** Who works together while the strategy runs. */
export type GroupSize = 'individual' | 'pairs' | 'groups' | 'whole-class';

/**
 * The lesson-plan screen's styles, in ITS order: `styleIdx` there is a position in
 * this list (`STYLE_IDS` in app/ai-tools/lesson-plan.tsx, which the test reads).
 */
export const LESSON_STYLE_IDS = ['direct', 'inquiry', 'collaborative'] as const;
export type LessonStyle = (typeof LESSON_STYLE_IDS)[number];

export type TeachingStrategy = {
  /** Stable slug, never reused: it is the route and the analytics key. */
  id: string;
  category: StrategyCategoryId;
  title: Bilingual;
  /** One sentence for the card. */
  summary: Bilingual;
  whenToUse: Bilingual;
  /** In order; at least three. */
  steps: readonly Bilingual[];
  /** The strategy in a class: a Grade 10 maths or chemistry lesson, named by its book title, wherever one fits. */
  example: Bilingual;
  pitfalls: readonly Bilingual[];
  /** Classroom time it takes, `[from, to]` in minutes. */
  minutes: readonly [number, number];
  groupSize: GroupSize;
  /** The lesson-plan style this strategy is a form of, if any. */
  lessonStyle?: LessonStyle;
  /** `YYYY-MM-DD`. Required for a trend, which dates; shown as «آخر مراجعة». */
  reviewedOn?: string;
  /**
   * The published work the strategy rests on, as «اقترح طريقة تدريس» cites its methods: a
   * reference confirmed on an authoritative page (ERIC, the publisher, Open Library) on
   * `verifiedOn`. It backs the strategy itself; the article's numbers and practical details are
   * classroom practice, and the page says so. An article no source could be confirmed for is
   * not shipped.
   */
  source: StrategySource;
};

export type StrategySource = {
  /** Author, year, title, where published — in the source's own language, shown left to right. */
  cite: string;
  /** `YYYY-MM-DD`: the day the reference was checked on an authoritative page. */
  verifiedOn: string;
};

export const STRATEGY_CATEGORIES: readonly StrategyCategory[] = [
  { id: 'strategies', title: { ar: 'استراتيجيات التدريس', en: 'Teaching strategies' }, icon: 'people-outline' },
  { id: 'assessment', title: { ar: 'التقويم من أجل التعلّم', en: 'Assessment for learning' }, icon: 'checkmark-done-outline' },
  { id: 'differentiation', title: { ar: 'التمايز وإدارة الصف', en: 'Differentiation & class management' }, icon: 'git-network-outline' },
  { id: 'trends', title: { ar: 'اتجاهات وأدوات حديثة', en: 'Trends & digital tools' }, icon: 'trending-up-outline' },
];

export const GROUP_SIZE_LABEL: Record<GroupSize, Bilingual> = {
  individual: { ar: 'فردي', en: 'Individual' },
  pairs: { ar: 'أزواج', en: 'Pairs' },
  groups: { ar: 'مجموعات', en: 'Groups' },
  'whole-class': { ar: 'الصف كاملًا', en: 'Whole class' },
};

export const STRATEGIES: readonly TeachingStrategy[] = CONTENT;

export function strategyById(id: string | null | undefined): TeachingStrategy | null {
  return STRATEGIES.find(s => s.id === id) ?? null;
}

export function categoryOf(id: StrategyCategoryId): StrategyCategory {
  return STRATEGY_CATEGORIES.find(c => c.id === id)!;
}

/**
 * The strategies a reader sees, in catalog order. `category` null means all. A
 * non-empty query keeps a strategy only if EVERY word of it is in its title or
 * summary in the reader's language — folded the way the FAQ search folds, so
 * «بطاقه الخروج» finds «بطاقة الخروج».
 */
export function strategiesFor(
  catalog: readonly TeachingStrategy[],
  category: StrategyCategoryId | null,
  query: string,
  lang: Lang,
): TeachingStrategy[] {
  const words = foldForSearch(query).split(' ').filter(Boolean);
  return catalog.filter(s => {
    if (category && s.category !== category) return false;
    if (!words.length) return true;
    const hay = foldForSearch(`${s.title[lang]} ${s.summary[lang]}`);
    return words.every(w => hay.includes(w));
  });
}

/**
 * Where «خطّط درسًا بهذه الاستراتيجية» goes: the lesson-plan screen with the style
 * picked, and nothing else. No topic is carried — the teacher picks the lesson
 * there — so the bare-topic trap (subjectIdx defaulting to maths) does not apply.
 */
export function lessonPlanRouteFor(
  s: Pick<TeachingStrategy, 'lessonStyle'>,
): { pathname: '/ai-tools/lesson-plan'; params: { styleIdx: string } } | null {
  if (!s.lessonStyle) return null;
  return { pathname: '/ai-tools/lesson-plan', params: { styleIdx: String(LESSON_STYLE_IDS.indexOf(s.lessonStyle)) } };
}

/** Left-to-right override and its end, and the no-break space: code points, so no tool can strip them unseen. */
const LRO = String.fromCodePoint(0x202d);
const PDF = String.fromCodePoint(0x202c);
const NBSP = String.fromCodePoint(0xa0);

/**
 * A run of Latin maths inside Arabic prose: Latin letters and digits, powers
 * (² ³ ˣ ⁺ ⁻ …), operators and brackets, starting and ending on a letter, digit,
 * power or bracket. Spaces and commas inside are part of the run, so
 * «x² + 5x + 6 = 0» and «(h, k)» are one run each.
 */
const LATIN_FORMULA =
  /[A-Za-z0-9¹²³⁰-⁹ˣ⁺⁻√(][A-Za-z0-9¹²³⁰-⁹ˣ⁺⁻√+\-−=×÷/().,° ]*[A-Za-z0-9¹²³⁰-⁹ˣ⁺⁻)°]|[A-Za-z0-9¹²³ˣ]/g;

/**
 * Arabic text with every Latin formula in it forced left-to-right (`forceLtr`'s
 * override, services/mathCalc.ts), so the bidi algorithm cannot lay the pieces of
 * «تحلّ x² + 5x + 6 = 0» out around the Arabic words. Only Latin runs are wrapped:
 * an override would reverse Arabic letters, and Arabic-Indic digits are not in the
 * class. Spaces inside a run become no-break spaces, so an equation is never split
 * across two lines. English text is returned as it is. Display only.
 */
export function ltrFormulas(text: string, lang: Lang): string {
  if (lang !== 'ar') return text;
  return text.replace(LATIN_FORMULA, run => LRO + run.split(' ').join(NBSP) + PDF);
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The old quoted brand spelling, built from code points so this file never holds it as a literal. */
const OLD_QUOTED_BRAND = String.fromCodePoint(0xab, 0x627, 0x642, 0x631, 0x623, 0xbb);
/** Ticks, crosses, warnings and tips drawn as emoji render differently on every platform. */
const EMOJI_MARKS = /[✓✕✗⚠💡✅❌]/u;
/** «٤–٦»: Arabic-Indic digits round a dash reorder on web; write «من ٤ إلى ٦». */
const ARABIC_DIGIT_RANGE = /[٠-٩]\s*[–—-]\s*[٠-٩]/;
/** «اً» (alif then fathatan). i18nTerminology.test.ts holds the app's strings to «ًا»; the articles follow. */
const ALIF_TANWIN = String.fromCodePoint(0x627, 0x64b);

/**
 * Everything wrong with a library, one sentence each; `[]` means it is fit to ship.
 * The test runs it over the shipped library and over bad fixtures.
 */
export function validateStrategies(catalog: readonly TeachingStrategy[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const categories = new Set(STRATEGY_CATEGORIES.map(c => c.id));

  for (const s of catalog) {
    const who = `"${s.id}"`;
    if (!SLUG.test(s.id)) problems.push(`${who}: id must be a kebab-case slug`);
    if (ids.has(s.id)) problems.push(`${who}: duplicate id`);
    ids.add(s.id);
    if (!categories.has(s.category)) problems.push(`${who}: unknown category ${s.category}`);

    const [from, to] = s.minutes;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > 180) {
      problems.push(`${who}: minutes must be whole numbers with 1 ≤ from ≤ to ≤ 180`);
    }
    if (s.steps.length < 3) problems.push(`${who}: needs at least 3 steps`);
    if (s.pitfalls.length < 1) problems.push(`${who}: needs at least 1 pitfall`);
    if (s.lessonStyle && !LESSON_STYLE_IDS.includes(s.lessonStyle)) problems.push(`${who}: unknown lessonStyle`);
    if (s.category === 'trends' && !DAY.test(s.reviewedOn ?? '')) {
      problems.push(`${who}: a trend needs reviewedOn as YYYY-MM-DD`);
    }
    if (s.reviewedOn !== undefined && !DAY.test(s.reviewedOn)) problems.push(`${who}: reviewedOn must be YYYY-MM-DD`);
    if (!s.source?.cite?.trim()) problems.push(`${who}: needs a source (a confirmed reference)`);
    else if (!/\(\d{4}\)/.test(s.source.cite)) problems.push(`${who}: source cite needs its year in brackets, e.g. (2011)`);
    if (!DAY.test(s.source?.verifiedOn ?? '')) problems.push(`${who}: source.verifiedOn must be YYYY-MM-DD`);

    const fields: [string, Bilingual][] = [
      ['title', s.title],
      ['summary', s.summary],
      ['whenToUse', s.whenToUse],
      ['example', s.example],
      ...s.steps.map((b, i) => [`steps[${i}]`, b] as [string, Bilingual]),
      ...s.pitfalls.map((b, i) => [`pitfalls[${i}]`, b] as [string, Bilingual]),
    ];
    for (const [name, text] of fields) {
      for (const lang of ['ar', 'en'] as const) {
        const value = text?.[lang] ?? '';
        if (!value.trim()) problems.push(`${who}: ${name} is empty (${lang})`);
        if (EMOJI_MARKS.test(value)) problems.push(`${who}: ${name} draws a tick or warning as an emoji (${lang})`);
        if (lang === 'ar' && ARABIC_DIGIT_RANGE.test(value)) {
          problems.push(`${who}: ${name} writes a range as digit–dash–digit, which reorders on web; write «من ٤ إلى ٦» (ar)`);
        }
        if (lang === 'ar' && value.includes(ALIF_TANWIN)) {
          problems.push(`${who}: ${name} writes «اً»; tanwīn goes on the letter before the alif («ًا»), as i18n does`);
        }
      }
      if (/\bIqraa?\b/.test(text?.en ?? '')) problems.push(`${who}: ${name} spells the product «Iqraa» or «Iqra»; it is «Iqrra»`);
      if ((text?.ar ?? '').includes(OLD_QUOTED_BRAND)) {
        problems.push(`${who}: ${name} quotes the brand the old way (hamzat wasl); it is «إقرأ»`);
      }
    }
  }
  return problems;
}
