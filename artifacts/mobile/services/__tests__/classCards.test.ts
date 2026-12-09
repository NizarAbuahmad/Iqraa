// The class list as colour-blocked cards, bold direction slice B (2026-12-09).
// Spec: docs/superpowers/specs/2026-12-09-bold-direction-design.md, item 5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARD_TEXT,
  CLASS_CARDS,
  arabicIndic,
  classCardLooks,
  classNameLine,
  classNameSize,
  classesCountLine,
  displayDigits,
  filterBySubject,
  joinRequestsChip,
  subjectFilterIds,
} from '../classCards.ts';
import { contrast } from '../readableColor.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('the three fills are the spec\'s, in the spec\'s order, with its progress fills reserved', () => {
  assert.deepEqual(CLASS_CARDS.map(c => c.fill), ['#12302D', '#1D2A52', '#3A1F4A']);
  assert.deepEqual(CLASS_CARDS.map(c => c.progress), ['#5FD3C2', '#8FB0FF', '#D9A6F5']);
});

test('white, the subject line and each chip read on their fills at 4.5:1', () => {
  for (const c of CLASS_CARDS) {
    assert.ok(contrast(CARD_TEXT, c.fill) >= 4.5, `white on ${c.fill}: ${contrast(CARD_TEXT, c.fill).toFixed(2)}`);
    assert.ok(contrast(c.sub, c.fill) >= 4.5, `sub on ${c.fill}: ${contrast(c.sub, c.fill).toFixed(2)}`);
    assert.ok(contrast(c.chipText, c.chip) >= 4.5, `chip text on ${c.chip}: ${contrast(c.chipText, c.chip).toFixed(2)}`);
    // The chip sits on the card, so its glyph and text must not rely on the card being white-ish.
    assert.ok(contrast(c.chipText, c.fill) >= 4.5, `chip text straight on ${c.fill}`);
    // The reserved bar is a graphic: 3:1 against its track, and against the card.
    assert.ok(contrast(c.progress, c.track) >= 3, `bar on track ${c.fill}`);
    assert.ok(contrast(c.progress, c.fill) >= 3, `bar on card ${c.fill}`);
  }
});

const made = (id: string, createdAt: string) => ({ id, createdAt });

test('the first three classes wear the three fills in order, then the cycle starts again', () => {
  const four = [
    made('d', '2026-09-04T08:00:00Z'), made('b', '2026-09-02T08:00:00Z'),
    made('a', '2026-09-01T08:00:00Z'), made('c', '2026-09-03T08:00:00Z'),
  ];
  const looks = classCardLooks(four);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(id => looks.get(id)!.fill), ['#12302D', '#1D2A52', '#3A1F4A', '#12302D']);
});

test('a class keeps its colour when the screen filters, or when a newer class is added', () => {
  const three = [made('a', '2026-09-01T08:00:00Z'), made('b', '2026-09-02T08:00:00Z'), made('c', '2026-09-03T08:00:00Z')];
  const before = classCardLooks(three);
  const withNew = classCardLooks([...three, made('z', '2026-12-09T08:00:00Z')]);
  for (const c of three) assert.equal(withNew.get(c.id), before.get(c.id), c.id);
  // The screen hands over the whole roster, in any order: the same look comes back.
  const shuffled = classCardLooks([three[2]!, three[0]!, three[1]!]);
  for (const c of three) assert.equal(shuffled.get(c.id), before.get(c.id), c.id);
});

test('a class with no creation time, or a tie, still gets a stable look', () => {
  const looks = classCardLooks([{ id: 'b' }, { id: 'a', createdAt: null }, { id: 'c', createdAt: 'not a date' }]);
  assert.deepEqual(['a', 'b', 'c'].map(id => looks.get(id)!.fill), ['#12302D', '#1D2A52', '#3A1F4A']);
  assert.equal(classCardLooks([]).size, 0);
});

test('digits turn Arabic-Indic at display time only, and never in English', () => {
  assert.equal(arabicIndic('10 أ'), '١٠ أ');
  assert.equal(displayDigits('10 أ', 'ar'), '١٠ أ');
  assert.equal(displayDigits('10A', 'en'), '10A');
  assert.equal(arabicIndic('x² + 3.5'), 'x² + ٣.٥', 'only the digits; the latin x and the point are left alone');
});

test('the count line reads «٣ شُعَب · ٩٦ طالباً» from real counts', () => {
  const classes = [{ studentCount: 32 }, { studentCount: 30 }, { studentCount: 34 }];
  assert.equal(classesCountLine(classes, 'ar'), '٣ شُعَب · ٩٦ طالبًا');
  assert.equal(classesCountLine(classes, 'en'), '3 classes · 96 students');
  assert.equal(classesCountLine([{ studentCount: 1 }], 'ar'), 'شعبة واحدة · طالب واحد');
  assert.equal(classesCountLine([{ studentCount: 0 }, { studentCount: 0 }], 'ar'), 'شعبتان · لا طلبة');
  assert.equal(classesCountLine([{ studentCount: Number.NaN }, { studentCount: 4 }], 'en'), '2 classes · 4 students');
});

test('the class name is 52 for a section name and steps down for a long one', () => {
  assert.equal(classNameSize('١٠ أ'), 52);
  assert.equal(classNameLine(52), 60);
  let last = 99;
  for (const n of [1, 7, 8, 12, 13, 20, 21, 80]) {
    const size = classNameSize('ا'.repeat(n));
    assert.ok(size <= last, `${n} chars: ${size} grew past ${last}`);
    last = size;
  }
  assert.ok(classNameSize('ا'.repeat(80)) >= 26, 'never below 26');
});

const math = { id: 'a', subjectId: 'mathematics' };
const chem = { id: 'b', subjectId: 'chemistry' };
const both = { id: 'c', subjectIds: ['mathematics', 'chemistry'] };

test('a subject chip is offered only when it would change the list', () => {
  assert.deepEqual(subjectFilterIds([]), []);
  assert.deepEqual(subjectFilterIds([math]), [], 'one class: nothing to filter');
  assert.deepEqual(subjectFilterIds([math, { id: 'd', subjectId: 'mathematics' }]), [], 'every class has it: a chip would change nothing');
  assert.deepEqual(subjectFilterIds([both, { ...both, id: 'e' }]), [], 'a class teacher with the same subjects everywhere gets none');
  assert.deepEqual(subjectFilterIds([math, chem]), ['mathematics', 'chemistry'], 'first-seen order');
  const noSubject = { id: 'f', subjectId: '' };
  assert.deepEqual(subjectFilterIds([noSubject, math]), ['mathematics'], 'a class with no subject still lets the maths chip narrow');
});

test('filtering keeps the classes that teach the subject, and null or an unknown subject keeps all', () => {
  const all = [math, chem, both];
  assert.deepEqual(filterBySubject(all, 'mathematics').map(c => c.id), ['a', 'c']);
  assert.deepEqual(filterBySubject(all, 'chemistry').map(c => c.id), ['b', 'c']);
  assert.deepEqual(filterBySubject(all, null).map(c => c.id), ['a', 'b', 'c']);
  assert.deepEqual(filterBySubject(all, 'physics').map(c => c.id), [], 'the screen only offers subjects that exist, and treats a vanished one as all');
});

test('the join-request chip declines the count and is empty for none', () => {
  assert.equal(joinRequestsChip(0, 'ar'), '');
  assert.equal(joinRequestsChip(-1, 'ar'), '');
  assert.equal(joinRequestsChip(1, 'ar'), 'طلب انضمام واحد');
  assert.equal(joinRequestsChip(2, 'ar'), 'طلبا انضمام');
  assert.equal(joinRequestsChip(5, 'ar'), '٥ طلبات انضمام');
  assert.equal(joinRequestsChip(12, 'ar'), '١٢ طلب انضمام');
  assert.equal(joinRequestsChip(1, 'en'), '1 join request');
  assert.equal(joinRequestsChip(3, 'en'), '3 join requests');
});

test('the screen takes colours from useColors(), not the global palette, and the cards come from the table', () => {
  const src = read('components', 'classes', 'ClassesList.tsx');
  assert.doesNotMatch(src, /from '@\/constants\/colors'/, 'a screen that imports palette ignores the colour scheme');
  assert.match(src, /useColors\(\)/);
  assert.match(src, /backgroundColor: colors\.background/, 'the ground follows the scheme');
  assert.match(src, /classCardLooks\(classes\)/, 'the card colours come from the whole roster, not the filtered list');
  assert.match(src, /backgroundColor: look\.fill/);
  // The fills are the same in both schemes: the card reads no colour from the theme (it does not call useColors at all).
  const card = src.slice(src.indexOf('function ClassCard'), src.indexOf('const styles'));
  assert.ok(card.length > 500, 'found the card');
  assert.doesNotMatch(card, /useColors|colors\./);
});

test('a card has no shadow and does not clip, and its targets are at least 44', () => {
  const src = read('components', 'classes', 'ClassesList.tsx');
  assert.doesNotMatch(src, /overflow: 'hidden'/);
  assert.doesNotMatch(src, /shadowColor|boxShadow|elevation/);
  assert.match(src, /cardTrash: \{ width: 44, height: 44/);
  assert.match(src, /filterChip: \{\s*minHeight: 44/);
  assert.match(src, /addRow: \{\s*minHeight: 64/);
});

test('every action the old screen had is still there, and no progress is made up', () => {
  const src = read('components', 'classes', 'ClassesList.tsx');
  assert.match(src, /accessibilityLabel=\{t\('newClass'\)\}/, 'the add action keeps its label');
  assert.match(src, /accessibilityLabel=\{t\('deleteClass'\)\}/, 'deleting a class stays reachable from the list');
  assert.match(src, /pathname: '\/classes\/\[id\]'/);
  assert.match(src, /<EvaluationsShortcut \/>/);
  assert.match(src, /<LoadError /);
  assert.match(src, /<EmptyState /);
  assert.doesNotMatch(src, /look\.(track|progress)|تقدّم/, 'the roster holds no per-class progress: no bar, no number');
});
