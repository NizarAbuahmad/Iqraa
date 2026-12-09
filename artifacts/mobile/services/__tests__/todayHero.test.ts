// The bold hero on Create (2026-12-09). Spec: docs/superpowers/specs/2026-12-09-bold-direction-design.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO, heroNumeral, heroPill, heroTitleLine, heroTitleSize } from '../todayHero.ts';
import { contrast } from '../readableColor.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('the hero is the spec\'s teal and amber, and its text reads on them', () => {
  assert.equal(HERO.fill, '#0B4A45');
  assert.equal(HERO.radius, 36);
  assert.equal(HERO.nowFill, '#F5B301');
  assert.ok(contrast(HERO.text, HERO.fill) >= 4.5);
  assert.ok(contrast(HERO.muted, HERO.fill) >= 4.5, `muted line is ${contrast(HERO.muted, HERO.fill).toFixed(2)}:1`);
  assert.ok(contrast(HERO.nowText, HERO.nowFill) >= 4.5, 'ink on the amber pill');
  assert.ok(contrast(HERO.fill, '#FFFFFF') >= 4.5, 'the teal label on the white Start class pill');
});

test('the title is 46 with a 1.15 line, and a long lesson name steps down instead of overflowing', () => {
  assert.equal(heroTitleSize('القوانين الأسية'), 46);
  assert.equal(heroTitleLine(46), 53);
  assert.ok(heroTitleSize('حل المعادلات التربيعية بالتحليل إلى العوامل') < 46);
  assert.ok(heroTitleSize('x'.repeat(80)) >= 28, 'never below 28');
  let last = 99;
  for (const n of [4, 16, 17, 28, 29, 44, 45, 90]) {
    const size = heroTitleSize('ا'.repeat(n));
    assert.ok(size <= last, `${n} chars: ${size} grew past ${last}`);
    last = size;
  }
});

test('amber is for a period happening now, and only then', () => {
  assert.equal(heroPill({ happeningNow: true }, 'الحصة الآن · ١٠ أ · 10:30'), 'now');
  assert.equal(heroPill({ happeningNow: false }, 'الحصة القادمة · ١٠ أ · 10:30'), 'next');
  assert.equal(heroPill({ happeningNow: true }, ''), null, 'no period line, no pill');
  assert.equal(heroPill(null, 'x'), null);
});

test('the faded numeral is display-time Arabic-Indic in Arabic only', () => {
  assert.equal(heroNumeral(3, 'ar'), '٣');
  assert.equal(heroNumeral(3, 'en'), '3');
  assert.equal(heroNumeral(0, 'ar'), '');
  assert.equal(heroNumeral(undefined, 'ar'), '');
});

test('TodayHero is the one drawing on both layouts, keeps the tour target and the wired actions, and paints no gradient', () => {
  const hero = read('components', 'today', 'TodayHero.tsx');
  assert.match(hero, /<TourTarget id="today-lesson"/);
  assert.match(hero, /today\.startClass/);
  assert.match(hero, /today\.openLessonPicker/);
  assert.match(hero, /heroPill\(/);
  assert.doesNotMatch(hero, /LinearGradient|<Band\b/, 'the hero is one solid fill');
  assert.doesNotMatch(hero, /palette/, 'fixed colours come from HERO');
  for (const file of [['components', 'today', 'PhoneToday.tsx'], ['app', '(tabs)', 'index.tsx']]) {
    assert.match(read(...file), /<TodayHero\b/, file.join('/'));
  }
});
