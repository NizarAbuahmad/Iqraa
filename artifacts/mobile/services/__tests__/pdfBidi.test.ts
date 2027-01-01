import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitIsolates } from '../pdfBidi.ts';
import { isolateForeignRuns, parseMathLine } from '../mathRender.ts';

test('each isolated run of an Arabic line becomes its own left-to-right part', () => {
  const line = isolateForeignRuns('يتفاعل الغرافيت (C) وفق المعادلة: 2C(s) + O₂(g) → 2CO(g).');
  const parts = splitIsolates(line);
  assert.equal(parts.map(p => p.text).join(''), line, 'nothing lost');
  assert.ok(parts.some(p => p.ltr && p.text.includes('2C(s) + O₂(g) → 2CO(g)')));
  assert.ok(parts.filter(p => !p.ltr).every(p => !p.text.includes('C(s)')));
});

test('text with no isolate is one right-to-left part', () => {
  assert.deepEqual(splitIsolates('الصخور النارية'), [{ text: 'الصخور النارية', ltr: false }]);
});

test('metres per second is a unit, never a stacked fraction', () => {
  for (const line of ['g = 10 m/s² تقريبا', 'السرعة (m/s)']) {
    assert.ok(parseMathLine(line).every(n => n.kind !== 'frac'), line);
  }
  assert.ok(parseMathLine('x/2').some(n => n.kind === 'frac'));
});

test('a named quantity stays in one run, and a blank is left alone', () => {
  assert.ok(isolateForeignRuns('علمت أن g_Moon = 1.6 m/s²').includes('\u2066g_Moon = 1.6 m/s²\u2069'));
  assert.equal(isolateForeignRuns('الإجابة: ______'), 'الإجابة: ______');
});
