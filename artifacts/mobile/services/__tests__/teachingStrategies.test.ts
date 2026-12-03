/**
 * The teaching-strategies library (services/teachingStrategies.ts): the shipped
 * catalog is fit to ship, the checks that say so catch bad entries, the search
 * folds Arabic, and «خطّط درسًا بهذه الاستراتيجية» opens the lesson-plan screen
 * on the style the strategy names — by the same index the screen reads.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getT } from '../i18n.ts';

import {
  LESSON_STYLE_IDS,
  STRATEGIES,
  STRATEGY_CATEGORIES,
  lessonPlanRouteFor,
  ltrFormulas,
  strategiesFor,
  strategyById,
  validateStrategies,
  type TeachingStrategy,
} from '../teachingStrategies.ts';

test('the shipped library has no problems', () => {
  assert.deepEqual(validateStrategies(STRATEGIES), []);
});

test('every category holds at least four strategies, and every strategy a known category', () => {
  for (const c of STRATEGY_CATEGORIES) {
    const n = STRATEGIES.filter(s => s.category === c.id).length;
    assert.ok(n >= 4, `${c.id} has ${n}`);
  }
  const known = new Set(STRATEGY_CATEGORIES.map(c => c.id));
  for (const s of STRATEGIES) assert.ok(known.has(s.category), s.id);
});

test('every trend says when it was last reviewed', () => {
  for (const s of STRATEGIES.filter(x => x.category === 'trends')) {
    assert.match(s.reviewedOn ?? '', /^\d{4}-\d{2}-\d{2}$/, s.id);
  }
});

// ─── the checks themselves ──────────────────────────────────────────────────

const good: TeachingStrategy = STRATEGIES.find(s => s.category !== 'trends')!;

test('the validator catches a duplicate id', () => {
  const problems = validateStrategies([good, good]);
  assert.ok(problems.some(p => p.includes('duplicate id')), problems.join('\n'));
});

test('the validator catches a missing translation', () => {
  const bad = { ...good, id: 'x-bad', summary: { ar: good.summary.ar, en: ' ' } };
  const problems = validateStrategies([bad]);
  assert.ok(problems.some(p => p.includes('summary') && p.includes('en')), problems.join('\n'));
});

test('the validator catches too few steps', () => {
  const bad = { ...good, id: 'x-bad', steps: good.steps.slice(0, 2) };
  assert.ok(validateStrategies([bad]).some(p => p.includes('steps')));
});

test('the validator catches a trend with no review date', () => {
  const bad = { ...good, id: 'x-bad', category: 'trends' as const, reviewedOn: undefined };
  assert.ok(validateStrategies([bad]).some(p => p.includes('reviewedOn')));
});

test('the validator catches the product name spelled the old way', () => {
  const bad = { ...good, id: 'x-bad', summary: { ar: good.summary.ar, en: 'Use Iqraa for this.' } };
  assert.ok(validateStrategies([bad]).some(p => p.includes('Iqrra')));
});

test('the validator catches an emoji tick or warning', () => {
  const bad = { ...good, id: 'x-bad', pitfalls: [{ ar: '✓ جيد', en: 'fine' }] };
  assert.ok(validateStrategies([bad]).some(p => p.includes('emoji')));
});

test('the validator catches tanwīn written after the alif', () => {
  const wrong = 'درس' + String.fromCodePoint(0x627, 0x64b);
  const bad = { ...good, id: 'x-bad', summary: { ar: wrong, en: 'a lesson' } };
  assert.ok(validateStrategies([bad]).some(p => p.includes('tanwīn')));
});

test('the validator catches a bad slug and a bad minute range', () => {
  const bad = { ...good, id: 'Bad Id', minutes: [20, 10] as const };
  const problems = validateStrategies([bad]);
  assert.ok(problems.some(p => p.includes('slug')));
  assert.ok(problems.some(p => p.includes('minutes')));
});

// ─── the lesson-plan link ───────────────────────────────────────────────────

test('the style list is the lesson-plan screen’s own, in its order', () => {
  // The screen imports react-native, so it cannot be loaded here; read its source.
  const src = readFileSync(join(import.meta.dirname, '..', '..', 'app', 'ai-tools', 'lesson-plan.tsx'), 'utf8');
  const m = src.match(/const STYLE_IDS = \[([^\]]*)\] as const;/);
  assert.ok(m, 'lesson-plan.tsx no longer declares STYLE_IDS the way this test reads it');
  const ids = m![1]!.split(',').map(s => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
  assert.deepEqual(ids, [...LESSON_STYLE_IDS]);
  assert.match(src, /readIndexParam\(params\.styleIdx/, 'the screen must still read styleIdx from its params');
});

test('a strategy with a style opens the lesson plan on that style, and carries no topic', () => {
  for (const s of STRATEGIES) {
    const route = lessonPlanRouteFor(s);
    if (!s.lessonStyle) {
      assert.equal(route, null, s.id);
      continue;
    }
    assert.ok(route, s.id);
    assert.equal(route!.pathname, '/ai-tools/lesson-plan');
    assert.deepEqual(route!.params, { styleIdx: String(LESSON_STYLE_IDS.indexOf(s.lessonStyle)) });
  }
  // Each of the three styles is reachable from at least one strategy.
  for (const style of LESSON_STYLE_IDS) {
    assert.ok(STRATEGIES.some(s => s.lessonStyle === style), style);
  }
});

// ─── formulas inside Arabic prose ───────────────────────────────────────────

const LRO = String.fromCodePoint(0x202d);
const PDF = String.fromCodePoint(0x202c);

const nb = (s: string) => s.split(' ').join(String.fromCodePoint(0xa0));

test('a Latin formula in Arabic text is forced left-to-right as one run that does not wrap', () => {
  assert.equal(
    ltrFormulas('تحلّ x² + 5x + 6 = 0 أمام الصف', 'ar'),
    `تحلّ ${LRO}${nb('x² + 5x + 6 = 0')}${PDF} أمام الصف`,
  );
  assert.equal(
    ltrFormulas('ثم x² − x − 12 = 0 معهم', 'ar'),
    `ثم ${LRO}${nb('x² − x − 12 = 0')}${PDF} معهم`,
  );
});

test('powers written as superscripts and a coordinate pair stay whole', () => {
  assert.equal(ltrFormulas('تحلّ 3ˣ⁺¹ = 81 معهم', 'ar'), `تحلّ ${LRO}${nb('3ˣ⁺¹ = 81')}${PDF} معهم`);
  assert.equal(ltrFormulas('وأقرأ المركز (h, k) بإشارته', 'ar'), `وأقرأ المركز ${LRO}${nb('(h, k)')}${PDF} بإشارته`);
});

test('the validator catches an Arabic-Indic range written with a dash', () => {
  const bad = { ...good, id: 'x-bad', steps: [...good.steps.slice(0, 2), { ar: 'جهّز ٤–٦ محطات', en: 'Set up 4–6 stations' }] };
  assert.ok(validateStrategies([bad]).some(p => p.includes('digit–dash–digit')));
});

test('Arabic words and Arabic-Indic digits are left alone', () => {
  const s = 'في المثلث أ ب ج، أ ب = ٥ سم';
  assert.equal(ltrFormulas(s, 'ar'), s);
});

test('English text is never touched', () => {
  const s = 'solve x² + 5x + 6 = 0 at the board';
  assert.equal(ltrFormulas(s, 'en'), s);
});

test('every formula in the shipped Arabic examples is wrapped whole', () => {
  for (const s of STRATEGIES) {
    const out = ltrFormulas(s.example.ar, 'ar');
    // Whatever was wrapped, no "=" is left outside a run next to a Latin letter.
    const outside = out.replace(new RegExp(`${LRO}[^${PDF}]*${PDF}`, 'g'), '');
    assert.doesNotMatch(outside, /[A-Za-z][^؀-ۿ]*=/, s.id);
  }
});

// ─── search ─────────────────────────────────────────────────────────────────

test('no query and no category lists everything, in catalog order', () => {
  assert.deepEqual(strategiesFor(STRATEGIES, null, '', 'ar').map(s => s.id), STRATEGIES.map(s => s.id));
});

test('a category keeps only its own strategies', () => {
  const got = strategiesFor(STRATEGIES, 'assessment', '', 'ar');
  assert.ok(got.length > 0);
  assert.ok(got.every(s => s.category === 'assessment'));
});

test('the search folds Arabic: hamza, taa marbuta and alif maqsura do not matter', () => {
  const jigsaw = strategyById('jigsaw')!;
  assert.ok(jigsaw.title.ar.includes('الخبراء'));
  const hits = strategiesFor(STRATEGIES, null, 'الخبراء', 'ar').map(s => s.id);
  assert.ok(hits.includes('jigsaw'));
  const folded = strategiesFor(STRATEGIES, null, 'بطاقه الخروج', 'ar').map(s => s.id);
  assert.ok(folded.includes('exit-tickets'), folded.join(','));
});

test('every word of the query must match', () => {
  assert.deepEqual(strategiesFor(STRATEGIES, null, 'الخبراء zzzz', 'ar'), []);
});

test('the search reads the language in use', () => {
  assert.ok(strategiesFor(STRATEGIES, null, 'jigsaw', 'en').some(s => s.id === 'jigsaw'));
});

test('strategyById finds a strategy and returns null for an unknown id', () => {
  assert.equal(strategyById('think-pair-share')?.id, 'think-pair-share');
  assert.equal(strategyById('nope'), null);
});

// ─── the minutes label ──────────────────────────────────────────────────────

test('the Arabic minutes label counts properly and never puts a dash between numbers', () => {
  const t = getT('ar');
  assert.equal(t('strategiesMinutes', 5, 10), 'من 5 إلى 10 دقائق');
  assert.equal(t('strategiesMinutes', 15, 25), 'من 15 إلى 25 دقيقة');
  assert.equal(t('strategiesMinutes', 45, 45), '45 دقيقة');
  assert.equal(t('strategiesMinutes', 3, 5), 'من 3 إلى 5 دقائق');
  assert.equal(getT('en')('strategiesMinutes', 5, 10), '5–10 min');
});
