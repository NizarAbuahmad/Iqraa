/**
 * A printed answer such as «sin x > 0: 90° < x < 180°» is several runs to the
 * bidi algorithm; on a right-to-left page it came out interval first.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escLine } from '../htmlEscape.ts';

const isWholeLtr = (html: string) => html.startsWith('<bdi dir="ltr">') && html.endsWith('</bdi>');

describe('escLine — a labelled maths line', () => {
  it('is laid out left to right as a whole', () => {
    assert.ok(isWholeLtr(escLine('sin x > 0: 90° < x < 180°')));
    assert.ok(isWholeLtr(escLine('cos x < 0: 90° < x < 180°')));
  });

  it('keeps an equation with an empty box in order', () => {
    assert.ok(isWholeLtr(escLine('8x^2y^3 / □ = (2y/x)^2')));
    assert.ok(!isWholeLtr(escLine('أضع العدد المناسب في □')));
  });

  it('keeps a vector operator line in order', () => {
    for (const line of ['a • b', 'a • e = 1', 'r ⊥ s', 'a ∥ b']) assert.ok(isWholeLtr(escLine(line)), line);
    assert.ok(!isWholeLtr(escLine('المتجهان a ⊥ b متعامدان')));
  });

  it('leaves an Arabic sentence with a colon alone', () => {
    assert.ok(!isWholeLtr(escLine('ناتج القسمة: x + 2')));
  });
});
