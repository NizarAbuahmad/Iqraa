import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummaryCards, MAX_CONCEPTS } from '../lessonSummaryCards.ts';

const full = {
  hook: { question: 'سؤال افتتاحي' },
  concepts: [
    { title: 'المول وحدة عدّ', points: ['• المول = 6.022×10²³ جسيمًا', 'مثال: 12 g'], misconception: 'المول ليس كتلة' },
    { title: 'الكتلة المولية', points: [' ', '1. كتلة مول واحد بالغرام'], misconception: 'المول ليس كتلة' },
    { title: 'مفهوم بلا نقاط', points: [' '] },
  ],
  workedExample: { problem: 'كم مولًا في 24 g من الكربون؟', steps: ['n = m / M', '- 3x = 6'], answer: '2 mol' },
  practice: { problem: 'كم مولًا في 36 g؟', hint: 'اقسم على 12', answer: '3 mol' },
  mistake: { claim: 'ادّعاء خاطئ', answer: 'تصحيح' },
};

test('know, example and mistakes, in that order — no hook, practice or mistake card', () => {
  const cards = buildSummaryCards(full);
  assert.deepEqual(cards.map(c => c.kind), ['know', 'example', 'mistakes']);
});

test('know takes each concept\'s title and its first usable point, markers stripped', () => {
  const [know] = buildSummaryCards(full);
  assert.deepEqual(know, {
    kind: 'know',
    items: [
      { title: 'المول وحدة عدّ', point: 'المول = 6.022×10²³ جسيمًا' },
      { title: 'الكتلة المولية', point: 'كتلة مول واحد بالغرام' },
    ],
  });
});

test('a concept with no usable point is left out, and at most MAX_CONCEPTS are kept', () => {
  const many = { concepts: Array.from({ length: 7 }, (_, i) => ({ title: `مفهوم ${i}`, points: [`نقطة ${i}`] })) };
  const [know] = buildSummaryCards(many);
  assert.equal(know!.kind, 'know');
  assert.equal((know as { items: unknown[] }).items.length, MAX_CONCEPTS);
});

test('the example keeps maths that merely starts with a dash', () => {
  const example = buildSummaryCards(full).find(c => c.kind === 'example')!;
  assert.deepEqual(example, {
    kind: 'example',
    problem: 'كم مولًا في 24 g من الكربون؟',
    steps: ['n = m / M', '- 3x = 6'],
    answer: '2 mol',
  });
});

test('an example whose answer is only a placeholder is dropped', () => {
  for (const answer of ['—', ' - ', '…', '؟']) {
    const cards = buildSummaryCards({ ...full, workedExample: { ...full.workedExample, answer } });
    assert.equal(cards.some(c => c.kind === 'example'), false, answer);
  }
});

test('misconceptions are de-duplicated and blanks dropped', () => {
  const mistakes = buildSummaryCards(full).find(c => c.kind === 'mistakes')!;
  assert.deepEqual(mistakes, { kind: 'mistakes', items: ['المول ليس كتلة'] });
});

test('nothing usable gives no cards, and a hostile value does not throw', () => {
  assert.deepEqual(buildSummaryCards(null), []);
  assert.deepEqual(buildSummaryCards(undefined), []);
  assert.deepEqual(buildSummaryCards({}), []);
  assert.deepEqual(buildSummaryCards({ concepts: 'x' as never, workedExample: 7 as never }), []);
});

const vec = { kind: 'vectors', vectors: [{ from: [0, 0], to: [3, 2], label: 'u' }] };

test('the example carries the explanation\'s drawing, and no `visual` key when there is none', () => {
  const withDrawing = buildSummaryCards({ ...full, workedExample: { ...full.workedExample, visual: vec } } as never);
  const drawn = withDrawing.find(c => c.kind === 'example') as { visual?: unknown };
  assert.deepEqual(drawn.visual, vec);
  const plain = buildSummaryCards(full).find(c => c.kind === 'example')!;
  assert.equal('visual' in plain, false);
});

test('a drawing the gate refuses is dropped alone — the example keeps its words', () => {
  const bad = { kind: 'vectors', vectors: [{ from: [0, 0], to: [3, 2], label: 'x=3' }] };
  const example = buildSummaryCards({ ...full, workedExample: { ...full.workedExample, visual: bad } } as never).find(c => c.kind === 'example')!;
  assert.equal('visual' in example, false);
  assert.equal((example as { answer: string }).answer, '2 mol');
});
