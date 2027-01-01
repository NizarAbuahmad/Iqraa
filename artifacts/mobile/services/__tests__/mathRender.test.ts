/**
 * What these guard: the projector's math parser must never mangle a line it
 * does not fully understand. Every unrecognized construct must round-trip as
 * plain text — the failure mode is "looks like today", never "looks wrong".
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  hasRenderableMath,
  isolateForeignRuns,
  groupRtlSegments,
  groupLtrSegments,
  bindOperators,
  isArabicLed,
  isLatinProseLine,
  normalizeExponents,
  mathLineToHtml,
  mathLineToUnicode,
  parseMathLine,
  prettifySymPy,
  type MathNode,
} from '../mathRender.ts';

/** Reassemble text nodes to check nothing was dropped. */
function flat(nodes: MathNode[]): string {
  return nodes.map(n => {
    if (n.kind === 'text') return n.text;
    // A parenthesized exponent is stored without its parens; restore them so
    // the round-trip check compares like with like.
    if (n.kind === 'sup') {
      const exp = /^[+-]?[0-9٠-٩a-zA-Zسصعن]+$/u.test(n.exp) ? n.exp : `(${n.exp})`;
      return `${n.base}^${exp}`;
    }
    if (n.kind === 'frac') return `${flat(n.num)}/${flat(n.den)}`;
    return `√(${flat(n.body)})`;
  }).join('');
}

describe('parseMathLine — superscripts', () => {
  it('parses x^2 into a sup node', () => {
    const nodes = parseMathLine('3x^4 - 2x + 7');
    const sup = nodes.find(n => n.kind === 'sup');
    assert.deepEqual(sup, { kind: 'sup', base: 'x', exp: '4' });
  });

  it('keeps the coefficient out of the base', () => {
    const nodes = parseMathLine('12x^3');
    assert.deepEqual(nodes, [
      { kind: 'text', text: '12' },
      { kind: 'sup', base: 'x', exp: '3' },
    ]);
  });

  it('handles negative and parenthesized exponents', () => {
    assert.deepEqual(parseMathLine('x^-2'), [{ kind: 'sup', base: 'x', exp: '-2' }]);
    assert.deepEqual(parseMathLine('x^(n+1)'), [{ kind: 'sup', base: 'x', exp: 'n+1' }]);
  });

  it('supports Arabic variable letters', () => {
    const nodes = parseMathLine('٣س^٢');
    assert.deepEqual(nodes, [
      { kind: 'text', text: '٣' },
      { kind: 'sup', base: 'س', exp: '٢' },
    ]);
  });

  it('parses a parenthesized base', () => {
    assert.deepEqual(parseMathLine('(x+1)^2'), [{ kind: 'sup', base: '(x+1)', exp: '2' }]);
  });
});

describe('parseMathLine — fractions', () => {
  it('parses simple token fractions', () => {
    assert.deepEqual(parseMathLine('3/4'), [{
      kind: 'frac',
      num: [{ kind: 'text', text: '3' }],
      den: [{ kind: 'text', text: '4' }],
    }]);
  });

  it('parses parenthesized fractions recursively', () => {
    const nodes = parseMathLine('(x^2+1)/(x-1)');
    assert.equal(nodes.length, 1);
    const frac = nodes[0]!;
    assert.equal(frac.kind, 'frac');
    if (frac.kind === 'frac') {
      assert.ok(frac.num.some(n => n.kind === 'sup'), 'numerator keeps its superscript');
      assert.deepEqual(frac.den, [{ kind: 'text', text: 'x-1' }]);
    }
  });

  // Live bug (2026-10-16, the hydrogen-energy quiz question): «E = −13.6/n²» drew «−13.» then a
  // stacked 6 over n then a stray ². The numerator was read as a run of digits and letters, which
  // stops at the decimal point, so only «6» was taken; the denominator stopped at the Unicode ².
  it('takes a whole decimal as the numerator, and a Unicode power as part of the denominator', () => {
    assert.deepEqual(parseMathLine('E = −13.6/n²'), [
      { kind: 'text', text: 'E = −' },
      { kind: 'frac', num: [{ kind: 'text', text: '13.6' }], den: [{ kind: 'text', text: 'n²' }] },
    ]);
  });

  it('takes decimals on either side of the bar, with a point or a comma', () => {
    assert.deepEqual(parseMathLine('13.6/2'), [{ kind: 'frac', num: [{ kind: 'text', text: '13.6' }], den: [{ kind: 'text', text: '2' }] }]);
    assert.deepEqual(parseMathLine('1/2.5'), [{ kind: 'frac', num: [{ kind: 'text', text: '1' }], den: [{ kind: 'text', text: '2.5' }] }]);
    assert.deepEqual(parseMathLine('4,18/2'), [{ kind: 'frac', num: [{ kind: 'text', text: '4,18' }], den: [{ kind: 'text', text: '2' }] }]);
    assert.deepEqual(parseMathLine('٣.٦/٢'), [{ kind: 'frac', num: [{ kind: 'text', text: '٣.٦' }], den: [{ kind: 'text', text: '٢' }] }]);
  });

  it('does not glue a sentence-ending point to the number after it', () => {
    // «5.» is the end of a sentence, not the start of a decimal: only «6» is the numerator.
    assert.deepEqual(parseMathLine('x = 5. 6/n'), [
      { kind: 'text', text: 'x = 5. ' },
      { kind: 'frac', num: [{ kind: 'text', text: '6' }], den: [{ kind: 'text', text: 'n' }] },
    ]);
    // a point with a letter on one side is not a decimal either
    assert.deepEqual(parseMathLine('a.6/n'), [
      { kind: 'text', text: 'a.' },
      { kind: 'frac', num: [{ kind: 'text', text: '6' }], den: [{ kind: 'text', text: 'n' }] },
    ]);
  });

  it('keeps a power on the denominator only when what it sits on is a simple token', () => {
    assert.deepEqual(parseMathLine('3/4²'), [{ kind: 'frac', num: [{ kind: 'text', text: '3' }], den: [{ kind: 'text', text: '4²' }] }]);
    // a lone power with no base is not a denominator
    assert.deepEqual(parseMathLine('3/²'), [{ kind: 'text', text: '3/²' }]);
  });

  it('leaves date-like or wordy slashes alone', () => {
    // "ص/م" style abbreviations: single letters DO match, but a slash next to
    // a space or multi-word text must not become a fraction.
    const line = 'القسمة / الضرب';
    assert.deepEqual(parseMathLine(line), [{ kind: 'text', text: line }]);
  });
});

describe('parseMathLine — roots', () => {
  it('parses √(...) with nested content', () => {
    const nodes = parseMathLine('√(x^2 + 1)');
    assert.equal(nodes[0]!.kind, 'root');
    if (nodes[0]!.kind === 'root') {
      assert.ok(nodes[0]!.body.some(n => n.kind === 'sup'));
    }
  });

  it('parses sqrt(...) and bare √25', () => {
    assert.equal(parseMathLine('sqrt(16)')[0]!.kind, 'root');
    assert.deepEqual(parseMathLine('√25'), [
      { kind: 'root', body: [{ kind: 'text', text: '25' }] },
    ]);
  });
});

describe('parseMathLine — safety', () => {
  it('returns pure prose untouched as a single text node', () => {
    const line = 'اقرأ النص التالي ثم أجب عن الأسئلة';
    assert.deepEqual(parseMathLine(line), [{ kind: 'text', text: line }]);
  });

  it('never loses characters, whatever the input', () => {
    const lines = [
      '3x^4 - 2x + 7 → 12x^3 - 2',
      'حل المعادلة: س^2 + ٣س = ١٠',
      '(a+b)^2 = a^2 + 2ab + b^2',
      '√(3/4) + x^(n+1)',
      'نصف الصف (15/30 طالبًا)',
      'مثال: 1/2 + 1/3 = 5/6',
    ];
    for (const line of lines) {
      assert.equal(flat(parseMathLine(line)), line, `lost characters in: ${line}`);
    }
  });

  it('handles unbalanced parens without hanging or dropping text', () => {
    const line = 'أوجد (س عندما';
    assert.deepEqual(parseMathLine(line), [{ kind: 'text', text: line }]);
  });
});

describe('hasRenderableMath', () => {
  it('is true for equations, false for prose', () => {
    assert.equal(hasRenderableMath('12x^3 - 2'), true);
    assert.equal(hasRenderableMath('√(x+1)'), true);
    assert.equal(hasRenderableMath('اليوم سنتعلم درسًا جديدًا'), false);
  });
});

describe('prettifySymPy', () => {
  it('turns the verifier syntax into renderable notation', () => {
    // The exact string SymPy sends back for d/dx(x^3).
    assert.equal(prettifySymPy('3*x**2'), '3x^2');
    assert.equal(prettifySymPy('12*x**3 - 2'), '12x^3 - 2');
  });

  it('keeps real numeric multiplication visible', () => {
    assert.equal(prettifySymPy('2*3'), '2×3');
  });

  it('drops the star before a parenthesized factor', () => {
    assert.equal(prettifySymPy('2*(x + 1)'), '2(x + 1)');
  });
});

describe('mathLineToHtml', () => {
  it('renders a superscript with a <sup> tag', () => {
    assert.equal(mathLineToHtml('x^2'), 'x<sup>2</sup>');
  });

  it('renders a fraction as nested spans, recursively', () => {
    const html = mathLineToHtml('(x^2+1)/(x-1)');
    assert.match(html, /class="mfrac"/);
    assert.match(html, /<sup>2<\/sup>/, 'numerator keeps its own superscript');
  });

  it('escapes HTML-significant characters in plain text', () => {
    assert.equal(mathLineToHtml('a < b & c > d'), 'a &lt; b &amp; c &gt; d');
  });

  it('leaves prose as escaped plain text, no markup', () => {
    assert.equal(mathLineToHtml('اشرح الفكرة'), 'اشرح الفكرة');
  });
});

describe('mathLineToUnicode', () => {
  it('turns a numeric exponent into a real Unicode superscript', () => {
    assert.equal(mathLineToUnicode('12x^3 - 2'), '12x³ - 2');
  });

  it('falls back to ^exp notation for exponents with no superscript coverage', () => {
    // 'k' has no Unicode superscript in this map — must not silently drop it.
    assert.equal(mathLineToUnicode('x^k'), 'x^k');
  });

  it('prints fractions and roots in parenthesized plain-text form', () => {
    assert.equal(mathLineToUnicode('3/4'), '(3)/(4)');
    assert.equal(mathLineToUnicode('√25'), '√(25)');
  });

  it('round-trips prose untouched', () => {
    const line = 'اليوم سنتعلم درسًا جديدًا';
    assert.equal(mathLineToUnicode(line), line);
  });
});

describe('isolateForeignRuns', () => {
  it('a sentence\'s closing full stop stays outside the isolate', () => {
    assert.equal(
      isolateForeignRuns('العدد 3 يُضرب في كل حد داخل القوس: 3(x − 1) = 3x − 3.'),
      'العدد 3 يُضرب في كل حد داخل القوس: ⁦3(x − 1) = 3x − 3⁩.',
    );
    assert.equal(isolateForeignRuns('x = 2.5'), '⁦x = 2.5⁩', 'a decimal point inside the run is kept');
    assert.equal(isolateForeignRuns('أ.'), 'أ.', 'a lone dot is still left alone');
  });
  it('wraps each Latin/math run embedded in Arabic prose in bidi isolates', () => {
    const out = isolateForeignRuns('إذا كان f(x) = 2x + 3 و g(x) = x²');
    assert.equal(out, 'إذا كان ⁦f(x) = 2x + 3⁩ و ⁦g(x) = x²⁩');
  });

  it('keeps the bank\'s «؟» blank inside its equation, forced left-to-right', () => {
    const LTR = (run: string) => `⁦\u202D${run}\u202C⁩`;
    assert.equal(isolateForeignRuns('أوجد العدد المجهول: 88 × ؟ = 1056'), `أوجد العدد المجهول: ${LTR('88 × ؟ = 1056')}`);
    assert.equal(isolateForeignRuns('أوجد العدد المجهول: ؟ × 9 = 63'), `أوجد العدد المجهول: ${LTR('؟ × 9 = 63')}`);
    assert.equal(isolateForeignRuns('أكمل: 9 + 9 + 9 = 9 × ؟'), `أكمل: ${LTR('9 + 9 + 9 = 9 × ؟')}`);
  });
  it('keeps a rule or an empty box inside its equation', () => {
    const LTR = (run: string) => `\u2066${run}\u2069`;
    assert.equal(isolateForeignRuns('أُجَزِّئُ 8 إِلى 7 وَ ____، ثُمَّ: 17 − ____ = 10، 10 − ____ = ____'), `أُجَزِّئُ 8 إِلى 7 وَ ____، ثُمَّ: ${LTR('17 − ____ = 10')}، ${LTR('10 − ____ = ____')}`);
    assert.equal(isolateForeignRuns('ثُمَّ أَطْرَحُ: 13 − 8 = ____ (كتاب التمارين)'), `ثُمَّ أَطْرَحُ: ${LTR('13 − 8 = ____')} (كتاب التمارين)`);
    assert.equal(isolateForeignRuns('أكتب جملة الضرب: ____ × ____ = ____'), `أكتب جملة الضرب: ${LTR('____ × ____ = ____')}`);
    assert.equal(isolateForeignRuns('أضع الرمز المناسب: 26 ☐ 35'), `أضع الرمز المناسب: ${LTR('26 ☐ 35')}`);
  });
  it('leaves a rule that is not in an equation in the Arabic flow', () => {
    for (const line of ['الاسم: ______ الصف: ____', 'التاريخ: ____ / ____ / ____', 'الأعداد: 40، ____، 42', 'مُحيطُ الشَّكْلِ يُساوي ____ وَحْدَةً.']) {
      assert.equal(isolateForeignRuns(line), line);
    }
  });
  it('leaves a sentence-ending «؟» in the Arabic flow', () => {
    assert.equal(isolateForeignRuns('ما ناتج 3 + 4؟'), 'ما ناتج ⁦3 + 4⁩؟');
    assert.equal(isolateForeignRuns('كم مربعًا في الشبكة؟'), 'كم مربعًا في الشبكة؟');
  });

  it('leaves pure Arabic prose untouched — no isolates inserted', () => {
    const line = 'اشرح الفكرة بأسلوب بسيط';
    assert.equal(isolateForeignRuns(line), line);
  });

  it('never drops or reorders characters — stripping the isolates recovers the original', () => {
    const original = 'قيمة x عند f(x) = 2x + 3 هي 11، فإن (f∘g)(x) يساوي: (1 نقطة)';
    const wrapped = isolateForeignRuns(original);
    const stripped = wrapped.replace(/[⁦⁩]/g, '');
    assert.equal(stripped, original);
  });

  it('keeps a spaced number list or ratio in reading order', () => {
    const iso = (run: string) => `\u2066${run}\u2069`;
    for (const list of ['2, 8, 1', '2, 8', '−2, 0, 1.5', '2, 4, 8, …', '3 : 2', '1 : 2 : 3', 'N₂ : H₂']) {
      assert.equal(isolateForeignRuns(`القيمة ${list} في الجدول`), `القيمة ${iso(list)} في الجدول`, list);
    }
    assert.equal(isolateForeignRuns('توزيعه 2, 8, 3.'), `توزيعه ${iso('2, 8, 3')}.`, 'the full stop stays outside');
    // Arabic-comma lists read right to left, and a label's colon is not a ratio.
    for (const prose of ['الأعداد 1، 2، 3', 'المواد المرقمة (3،2،1)', 'السؤال 1: 5 علامات']) {
      assert.equal(isolateForeignRuns(prose), prose);
    }
  });

  it('keeps an Arabic-variable equation in one run', () => {
    assert.equal(isolateForeignRuns('حلّ النظام: ص = 2س ، س + ص = 9'), 'حلّ النظام: ⁦ص = 2س⁩ ، ⁦س + ص = 9⁩');
  });

  it('does not isolate an operator dangling off Arabic-side maths', () => {
    // «= 5» isolated whole read «5 =» to an Arabic eye; in the flow it reads right.
    assert.equal(isolateForeignRuns('أ ج = د و = 5 سم'), 'أ ج = د و = 5 سم');
  });

  it('keeps a negative sign glued to its number', () => {
    assert.equal(isolateForeignRuns('العدد -2 و −3'), 'العدد ⁦-2⁩ و ⁦−3⁩');
  });

  it('never pulls variable letters out of Arabic words', () => {
    const line = 'عند سيارة نصف';
    assert.equal(isolateForeignRuns(line), line);
  });

  it('isolates a digits-only equation whole', () => {
    assert.equal(isolateForeignRuns('1944 = 6 × 324'), '⁦1944 = 6 × 324⁩');
  });

  it('handles an empty line', () => {
    assert.equal(isolateForeignRuns(''), '');
  });

  // The two lines from the slide that shipped scrambled to a projector:
  // «f(x) = 2x⁴ - x² + 3» rendered as «x⁴f(x) = 2 - x² + 3», and the «t²»
  // of «5t²» was carried off to the next line on its own.
  it('keeps a polynomial with unicode superscripts whole', () => {
    const out = isolateForeignRuns(
      'إيجاد مشتقة الاقترانات الآتية: f(x) = 2x⁴ - x² + 3، و g(x) = 5x³',
    );
    assert.equal(
      out,
      'إيجاد مشتقة الاقترانات الآتية: ⁦f(x) = 2x⁴ - x² + 3⁩، و ⁦g(x) = 5x³⁩',
    );
  });

  it('keeps a displacement formula whole, trailing squared term included', () => {
    const out = isolateForeignRuns('السرعة اللحظية باستخدام s(t) = 80t - 5t²');
    assert.equal(out, 'السرعة اللحظية باستخدام ⁦s(t) = 80t - 5t²⁩');
  });

  // Found 2026-10-09 on a worksheet sent to a class: the take and review
  // screens showed «بسّط: cos²θ + sin²θ» as «بسّط: θ + sin²θcos²». θ and °
  // were not in the run's character class, so every θ cut the equation and
  // the stray pieces were reordered against the Arabic around them.
  it('keeps an equation with Greek letters and degrees in ONE isolate', () => {
    assert.equal(isolateForeignRuns('بسّط: cos²θ + sin²θ'), 'بسّط: ⁦cos²θ + sin²θ⁩');
    assert.equal(
      isolateForeignRuns('حل: 2 cos θ = 1 حيث 0° ≤ θ < 360°.'),
      'حل: ⁦2 cos θ = 1⁩ حيث ⁦0° ≤ θ < 360°⁩.',
    );
    assert.equal(isolateForeignRuns('مساحة الدائرة πr²'), 'مساحة الدائرة ⁦πr²⁩');
    assert.equal(isolateForeignRuns('إذا كان α + β = 90°'), 'إذا كان ⁦α + β = 90°⁩');
  });

  // The sentence's own full stop belongs to the Arabic flow, where it lands at
  // the sentence's end. Inside a left-to-right isolate it sat between the
  // equation and the Arabic before it.
  it('leaves a sentence-final full stop outside the isolate', () => {
    assert.equal(isolateForeignRuns('أوجد قيمة sin 30°.'), 'أوجد قيمة ⁦sin 30°⁩.');
    assert.equal(isolateForeignRuns('أوجد قيمة x = 3.5.'), 'أوجد قيمة ⁦x = 3.5⁩.');
  });

  it('does not wrap a lone degree measure, which bidi already lays out', () => {
    assert.equal(isolateForeignRuns('زاوية قياسها 30°'), 'زاوية قياسها 30°');
  });

  it('isolates subscripts and comparisons as one run, not three', () => {
    assert.equal(isolateForeignRuns('حيث x₁ ≤ 5'), 'حيث ⁦x₁ ≤ 5⁩');
  });

  // The chemistry export bug. «N₂ + H₂ → NH₃» used to become TWO isolates with
  // the arrow stranded between them in the RTL flow, so the three pieces laid
  // out right to left and the page printed «NH₃ → N₂ + H₂» — the reverse
  // reaction. Verified in a browser: the stored string was right, the display
  // was mirrored. One isolate keeps the whole equation in reading order.
  it('keeps a reaction equation in ONE isolate, arrow inside it', () => {
    assert.equal(
      isolateForeignRuns('وازن المعادلة الآتية: N₂ + H₂ → NH₃'),
      'وازن المعادلة الآتية: ⁦N₂ + H₂ → NH₃⁩',
    );
  });

  it('never leaves an arrow stranded between two isolates', () => {
    const out = isolateForeignRuns('CH₄ + 2O₂ → CO₂ + 2H₂O');
    assert.ok(!/⁩\s*[→←↔⇒⇌]\s*⁦/.test(out), `arrow stranded: ${out}`);
    assert.equal(out, '⁦CH₄ + 2O₂ → CO₂ + 2H₂O⁩');
  });

  it('handles every arrow style a reaction can use, including two-way', () => {
    for (const arrow of ['→', '⇌', '↔', '⇒', '⟶']) {
      const out = isolateForeignRuns(`تفاعل: N₂ + 3H₂ ${arrow} 2NH₃`);
      assert.equal(out, `تفاعل: ⁦N₂ + 3H₂ ${arrow} 2NH₃⁩`, `arrow ${arrow}`);
    }
  });

  it('keeps a multi-step chain whole', () => {
    assert.equal(isolateForeignRuns('S → SO₂ → SO₃'), '⁦S → SO₂ → SO₃⁩');
  });

  it('stripping the isolates still recovers the original for a reaction', () => {
    const original = 'ما نوع التفاعل الآتي: CaO + CO₂ → CaCO₃؟';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });

  // The arrow is interior-only on purpose. At the edge of a Latin word and
  // Arabic prose it was already laid out correctly, so absorbing it would
  // change output that had nothing wrong with it.
  // The chemistry worksheet bug, found by printing one. An isolate is laid out
  // on its own, so a bracket inside it cannot pair with its partner outside:
  // «(الكتلة المولية 44 g/mol)» printed its closing bracket inside the Latin
  // run, and «CO₂. (C = 12، O = 16)» — the Arabic comma ends a run — printed
  // as «O = 16) ،CO₂. (C = 12». An unpaired bracket stays in the Arabic flow.
  it('leaves a closing bracket opened in the Arabic outside the isolate', () => {
    assert.equal(
      isolateForeignRuns('(الكتلة المولية 44 g/mol)'),
      '(الكتلة المولية ⁦44 g/mol⁩)',
    );
  });

  it('keeps a bracket split by an Arabic comma in the Arabic flow', () => {
    assert.equal(
      isolateForeignRuns('أوجد الكتلة المولية لـ CO₂. (C = 12، O = 16)'),
      'أوجد الكتلة المولية لـ ⁦CO₂.⁩ (⁦C = 12⁩، ⁦O = 16⁩)',
    );
  });

  it('still keeps a balanced bracket inside its run', () => {
    assert.equal(isolateForeignRuns('صيغة Ca(OH)₂ هنا'), 'صيغة ⁦Ca(OH)₂⁩ هنا');
  });

  it('stripping the isolates recovers a line with unpaired brackets', () => {
    const original = 'لـ Ca(OH)₂. (Ca = 40، O = 16، H = 1)؟ (الكتلة 74 g/mol)';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });

  it('does not pull an edge arrow into the isolate', () => {
    assert.equal(isolateForeignRuns('Wi-Fi → الإعدادات'), '⁦Wi-Fi⁩ → الإعدادات');
  });

  it('leaves an arrow in pure Arabic prose alone', () => {
    const line = 'الخطوة الأولى → الخطوة الثانية';
    assert.equal(isolateForeignRuns(line), line);
  });

  it('leaves a bare-number arrow alone — no Latin, no operator', () => {
    assert.equal(isolateForeignRuns('من 2 → 3'), 'من 2 → 3');
  });

  // A run only earns an isolate when it could actually be reordered. These
  // three were caught by the export suite: isolating them split «أ.» into
  // «أ⁦.⁩» and cut the page out of a «ص 45» citation.
  it('leaves a bare number alone — bidi already places it correctly', () => {
    assert.equal(isolateForeignRuns('انظر صفحة 45'), 'انظر صفحة 45');
  });

  it('leaves standalone punctuation alone', () => {
    assert.equal(isolateForeignRuns('أ. الوقت'), 'أ. الوقت');
  });

  it('still isolates a number once an operator joins it', () => {
    assert.equal(isolateForeignRuns('احسب 2 + 3'), 'احسب ⁦2 + 3⁩');
  });
});

// A coordinate pair has digits, brackets and a comma but no operator, so it was
// never isolated: the comma was not in the run class and «(1, 3)» split into
// «(1» and «3)», which the bidi algorithm laid out right to left as «(3 ,1)».
// Seen on the take and review screens for «حل نظام مكوَّن من معادلة خطية
// ومعادلة تربيعية», whose options are ordered pairs (found 2026-11-26).
describe('isolateForeignRuns — coordinate pairs read left to right', () => {
  it('isolates a pair on its own and inside Arabic prose', () => {
    assert.equal(isolateForeignRuns('(1, 3)'), '⁦(1, 3)⁩');
    assert.equal(isolateForeignRuns('النقطة (1, 3) تقع على المنحنى'), 'النقطة ⁦(1, 3)⁩ تقع على المنحنى');
  });

  it('keeps a negative coordinate inside the pair, either minus sign', () => {
    assert.equal(isolateForeignRuns('(-2, 0)'), '⁦(-2, 0)⁩');
    assert.equal(isolateForeignRuns('(−2, 0)'), '⁦(−2, 0)⁩');
    assert.equal(isolateForeignRuns('(2.5, −1)'), '⁦(2.5, −1)⁩');
  });

  it('keeps a list of pairs in ONE isolate, the comma between them included', () => {
    assert.equal(isolateForeignRuns('(1, 3), (2, 5)'), '⁦(1, 3), (2, 5)⁩');
    assert.equal(isolateForeignRuns('الحلان هما (1, 3), (-2, 0)'), 'الحلان هما ⁦(1, 3), (-2, 0)⁩');
  });

  it('gives two pairs joined by an Arabic word one isolate each', () => {
    assert.equal(isolateForeignRuns('(1, 3) و (2, 5)'), '⁦(1, 3)⁩ و ⁦(2, 5)⁩');
  });

  it('isolates a pair of letters and a triple too', () => {
    assert.equal(isolateForeignRuns('النقطة (x, y)'), 'النقطة ⁦(x, y)⁩');
    assert.equal(isolateForeignRuns('(1, 2, 3)'), '⁦(1, 2, 3)⁩');
  });

  it('leaves a sentence\'s closing full stop outside the pair', () => {
    assert.equal(isolateForeignRuns('الحل هو (1, 3).'), 'الحل هو ⁦(1, 3)⁩.');
  });

  it('keeps a bracket opened in the Arabic out of the pair\'s isolate', () => {
    assert.equal(isolateForeignRuns('(النقطة (1, 3))'), '(النقطة ⁦(1, 3)⁩)');
  });

  // Until 2026-12-27 these were left in the Arabic flow. A latin comma now means
  // notation, as it already did for an option or key that is only the list.
  it('reads a latin-comma number list left to right, even after prose', () => {
    assert.equal(isolateForeignRuns('انظر الصفحات 3, 4'), 'انظر الصفحات \u20663, 4\u2069');
    assert.equal(isolateForeignRuns('الأعداد 1, 2, 3'), 'الأعداد \u20661, 2, 3\u2069');
  });

  // «،» between numbers in prose is read right to left: forcing these left to
  // right would reverse a verse citation and a list of numbered materials.
  it('leaves an Arabic-comma list of numbers in the Arabic flow', () => {
    assert.equal(isolateForeignRuns('(1، 3)'), '(1، 3)');
    assert.equal(isolateForeignRuns('(79 ،78 )سورة الأنبياء:'), '(79 ،78 )سورة الأنبياء:');
    assert.equal(isolateForeignRuns('أضع المواد المرقمة (3،2،1) في وعاء'), 'أضع المواد المرقمة (3،2،1) في وعاء');
  });

  it('still leaves a bracket of prose with an Arabic comma in it to the flow', () => {
    // The chemistry stem from isolateRun's note: spaced «C = 12» is not a tuple atom.
    assert.equal(isolateForeignRuns('الكتلة (C = 12، O = 16)'), 'الكتلة (⁦C = 12⁩، ⁦O = 16⁩)');
    assert.equal(isolateForeignRuns('(الصف، الشعبة)'), '(الصف، الشعبة)');
  });

  it('never drops or reorders characters', () => {
    const original = 'نقطتا التقاطع (1, 3), (-2, 0) و (x, y).';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });
});

// Intervals had the same fault and one more: «[» and «]» are not in the run
// class at all, so «[1, 3]» was never isolated and printed «[3 ,1]», and a
// half-open «[5, ∞)» has a «)» with no partner, which the bracket-pairing
// split would have cut out of the interval. The forms below are the ones the
// books write (domains and ranges, inequality solution sets, «[0°, 360°]»).
describe('isolateForeignRuns — intervals read left to right', () => {
  it('isolates a closed interval, on its own and in Arabic prose', () => {
    assert.equal(isolateForeignRuns('[1, 3]'), '⁦[1, 3]⁩');
    assert.equal(isolateForeignRuns('في الفترة [1, 3] تزداد السرعة'), 'في الفترة ⁦[1, 3]⁩ تزداد السرعة');
    assert.equal(isolateForeignRuns('حل المعادلة على [0°, 360°]'), 'حل المعادلة على ⁦[0°, 360°]⁩');
  });

  it('keeps a half-open interval whole, its unpaired bracket included', () => {
    assert.equal(isolateForeignRuns('المجال [5, ∞)'), 'المجال ⁦[5, ∞)⁩');
    assert.equal(isolateForeignRuns('المدى (-∞, -2]'), 'المدى ⁦(-∞, -2]⁩');
    assert.equal(isolateForeignRuns('(−∞, 4]'), '⁦(−∞, 4]⁩');
    assert.equal(isolateForeignRuns('( - ∞, 3]'), '⁦( - ∞, 3]⁩');
    assert.equal(isolateForeignRuns('[-4, ∞)'), '⁦[-4, ∞)⁩');
  });

  it('isolates an open interval written with parentheses and infinity', () => {
    assert.equal(isolateForeignRuns('المجال (-∞, ∞)'), 'المجال ⁦(-∞, ∞)⁩');
    assert.equal(isolateForeignRuns('(-∞,∞)'), '⁦(-∞,∞)⁩');
  });

  it('accepts the reversed-bracket notation too', () => {
    assert.equal(isolateForeignRuns(']1, 3['), '⁦]1, 3[⁩');
  });

  it('keeps a union of intervals in ONE isolate', () => {
    assert.equal(isolateForeignRuns('مجموعة الحل (-∞, 0) ∪ [5, ∞)'), 'مجموعة الحل ⁦(-∞, 0) ∪ [5, ∞)⁩');
    assert.equal(isolateForeignRuns('(-∞, 4)∪(-∞, 4]=(-∞, 4]'), '⁦(-∞, 4)∪(-∞, 4]=(-∞, 4]⁩');
  });

  it('keeps «x ∈ [1, 3]» and «A ∪ B» whole', () => {
    assert.equal(isolateForeignRuns('إذا كان x ∈ [1, 3] فإن'), 'إذا كان ⁦x ∈ [1, 3]⁩ فإن');
    assert.equal(isolateForeignRuns('أوجد A ∪ B'), 'أوجد ⁦A ∪ B⁩');
  });

  it('does not pull a set symbol at a run\'s edge into the isolate', () => {
    const line = 'الرمز ∪ يعني الاتحاد';
    assert.equal(isolateForeignRuns(line), line);
  });

  it('leaves a sentence\'s closing full stop outside the interval', () => {
    assert.equal(isolateForeignRuns('المجال هو [0, ∞).'), 'المجال هو ⁦[0, ∞)⁩.');
  });

  it('keeps a bracket opened in the Arabic out of the interval\'s isolate', () => {
    assert.equal(isolateForeignRuns('(المجال [0, ∞))'), '(المجال ⁦[0, ∞)⁩)');
  });

  it('leaves square brackets that are not an interval alone', () => {
    assert.equal(isolateForeignRuns('[ملاحظة] اقرأ النص'), '[ملاحظة] اقرأ النص');
    assert.equal(isolateForeignRuns('[الرابط](https://x.y/a)'), '[الرابط](⁦https⁩:⁦//x.y/a⁩)');
  });

  // The bank's own form (lib/math-practice intervals): an Arabic comma, spaced.
  it('isolates the bank\'s Arabic-comma intervals, keeping their comma', () => {
    assert.equal(
      isolateForeignRuns('اكتب الفترة (−∞ ، 5] على صورة متباينة.'),
      'اكتب الفترة ⁦(−∞ ، 5]⁩ على صورة متباينة.',
    );
    assert.equal(isolateForeignRuns('[−3 ، ∞)'), '⁦[−3 ، ∞)⁩');
    assert.equal(isolateForeignRuns('[1، 3]'), '⁦[1، 3]⁩');
    assert.equal(isolateForeignRuns('(−2 ، 4]'), '⁦(−2 ، 4]⁩');
    assert.equal(isolateForeignRuns('اكتب الفترة (−∞ ، 5) على صورة متباينة.'), 'اكتب الفترة ⁦(−∞ ، 5)⁩ على صورة متباينة.');
  });

  it('never drops or reorders characters', () => {
    const original = 'المجال [0, ∞) والمدى (-∞, 2] و x ∈ ]1, 3[ و (-∞, 0) ∪ [5, ∞).';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });
});

// A vector «⟨3, 4⟩» was never isolated: «⟨» and «⟩» are not in the run class,
// and its comma cut it in two anyway. The combining arrow of «AB⃗» was not in it
// either, so «AB⃗ = ⟨3, 4⟩» split after «AB», and a dot product «⟨a, b⟩ · ⟨c, d⟩»
// fell into five pieces. Angle brackets are never prose, so a vector may use
// either comma (saved papers carry «⟨3 ، 4⟩»), and its components may be
// expressions: the worked solutions write «⟨4 − 1, 6 − 2⟩» (found 2026-11-27).
describe('isolateForeignRuns — vectors read left to right', () => {
  it('isolates a vector, either comma', () => {
    assert.equal(isolateForeignRuns('⟨3, 4⟩'), '⁦⟨3, 4⟩⁩');
    assert.equal(isolateForeignRuns('المتجه ⟨3 ، 4⟩ موازٍ للمحور'), 'المتجه ⁦⟨3 ، 4⟩⁩ موازٍ للمحور');
    assert.equal(isolateForeignRuns('المتجه ⟨k, −2⟩'), 'المتجه ⁦⟨k, −2⟩⁩');
    assert.equal(isolateForeignRuns('⟨2√3, −1⟩'), '⁦⟨2√3, −1⟩⁩');
  });

  it('keeps a vector with expression components whole', () => {
    assert.equal(isolateForeignRuns('AB⃗ = ⟨4 − 1, 6 − 2⟩'), '⁦AB⃗ = ⟨4 − 1, 6 − 2⟩⁩');
    assert.equal(isolateForeignRuns('نجمع: u + v = ⟨1 + 3, 2 + (−1)⟩'), 'نجمع: ⁦u + v = ⟨1 + 3, 2 + (−1)⟩⁩');
  });

  it('reads the books\' «〈 〉» brackets as a vector too', () => {
    assert.equal(isolateForeignRuns('إذا كان u = 〈-1, 5〉'), 'إذا كان ⁦u = 〈-1, 5〉⁩');
    assert.equal(isolateForeignRuns('a + b = 〈x1 +x2 , y1 +y2〉'), '⁦a + b = 〈x1 +x2 , y1 +y2〉⁩');
  });

  it('keeps the arrow of «AB⃗» with its letters', () => {
    assert.equal(isolateForeignRuns('إذن AB⃗ = ⟨3, 4⟩'), 'إذن ⁦AB⃗ = ⟨3, 4⟩⁩');
  });

  it('keeps a dot product in ONE isolate', () => {
    assert.equal(
      isolateForeignRuns('الضرب القياسي: ⟨a, b⟩ · ⟨c, d⟩ = ac + bd'),
      'الضرب القياسي: ⁦⟨a, b⟩ · ⟨c, d⟩ = ac + bd⁩',
    );
  });

  it('leaves a middle dot between Arabic words alone', () => {
    const line = 'كتاب الطالب · الفصل الأول · صفحة 18';
    assert.equal(isolateForeignRuns(line), line);
  });

  // «·» separating words in a list is not a product: joining the Latin words
  // would show an Arabic reader «PowerPoint · Word · PDF».
  it('does not join Latin words a « · » separates in a list', () => {
    assert.equal(
      isolateForeignRuns('اسحب الملفات هنا (PDF · Word · PowerPoint · صور · نص)'),
      'اسحب الملفات هنا (⁦PDF⁩ · ⁦Word⁩ · ⁦PowerPoint⁩ · صور · نص)',
    );
  });

  it('keeps a multiplication dot inside its equation', () => {
    assert.equal(isolateForeignRuns('بالعلاقة q = m·c·ΔT'), 'بالعلاقة ⁦q = m·c·ΔT⁩');
    assert.equal(isolateForeignRuns('المعادلة: 4 · 2^x = 2^x + 12'), 'المعادلة: ⁦4 · 2^x = 2^x + 12⁩');
    assert.equal(isolateForeignRuns('c = 4.18 J/g·°C'), '⁦c = 4.18 J/g·°C⁩');
  });

  it('leaves the sentence\'s full stop outside the vector', () => {
    assert.equal(isolateForeignRuns('إذن المتجه هو ⟨3, 4⟩.'), 'إذن المتجه هو ⁦⟨3, 4⟩⁩.');
  });

  it('never drops or reorders characters', () => {
    const original = 'إذن AB⃗ = ⟨3 ، 4⟩، والضرب القياسي ⟨a, b⟩ · ⟨c, d⟩ = ac + bd.';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });
});

// «|» was not in the run class, so a magnitude «|v| = 5» or an absolute value
// «|x − 3| ≤ 5» split at every bar. But «|» is also a separator — a chat's
// markdown table «| x | 5 |», «الصف العاشر | الرياضيات», set-builder «{x | x ≤ 3}» —
// so only a PAIR of bars around maths joins a run (found 2026-11-27).
describe('isolateForeignRuns — magnitude and absolute-value bars', () => {
  it('keeps a magnitude in its equation', () => {
    assert.equal(isolateForeignRuns('مقدار المتجه |v| = 5'), 'مقدار المتجه ⁦|v| = 5⁩');
    assert.equal(isolateForeignRuns('| v | = √(x2 − x1)² + (y2 − y1)²'), '⁦| v | = √(x2 − x1)² + (y2 − y1)²⁩');
    assert.equal(isolateForeignRuns('أوجد |AB⃗|'), 'أوجد ⁦|AB⃗|⁩');
    assert.equal(isolateForeignRuns('إذن |⟨3, 4⟩| = 5'), 'إذن ⁦|⟨3, 4⟩| = 5⁩');
  });

  it('keeps absolute values whole', () => {
    assert.equal(isolateForeignRuns('أوجد |−4| + |3|'), 'أوجد ⁦|−4| + |3|⁩');
    assert.equal(isolateForeignRuns('حل المتباينة |x − 3| ≤ 5'), 'حل المتباينة ⁦|x − 3| ≤ 5⁩');
  });

  it('keeps two magnitudes side by side in ONE isolate', () => {
    assert.equal(
      isolateForeignRuns('العلاقة بالزاوية: cos θ = (a·b)/(|a||b|)'),
      'العلاقة بالزاوية: ⁦cos θ = (a·b)/(|a||b|)⁩',
    );
  });

  it('keeps a line that is only bars and a product whole', () => {
    assert.equal(isolateForeignRuns('|a| · |b|'), '⁦|a| · |b|⁩');
  });

  it('does not pair a bar across a bracket it does not close', () => {
    // «P(B|A)» has one bar; pairing it with the first bar of «|x|» would wrap «A) + ».
    const out = isolateForeignRuns('P(B|A) + |x|');
    assert.ok(out.includes('|x|⁩'), out);
  });

  it('leaves a bar that separates words alone', () => {
    const line = 'الصف العاشر | الرياضيات';
    assert.equal(isolateForeignRuns(line), line);
  });

  it('leaves a markdown table row alone', () => {
    assert.equal(isolateForeignRuns('| x | 5 |'), '| ⁦x⁩ | 5 |');
    const header = '| :-: | :-: |';
    assert.equal(isolateForeignRuns(header), header);
  });

  it('does not pair bars around English words', () => {
    // An English book's text layer reads the pronoun «I» as «|».
    assert.equal(
      isolateForeignRuns('Well... | had it when | went to our PE lesson.'),
      '⁦Well⁩... | ⁦had it when⁩ | ⁦went to our PE lesson⁩.',
    );
  });

  it('does not treat bars around Arabic as maths', () => {
    const line = 'الكلمات |اختبار| و |امتحان|';
    assert.equal(isolateForeignRuns(line), line);
  });

  it('never drops or reorders characters', () => {
    const original = 'مقدار |v| = 5، و |x − 3| ≤ 5، و P(B|A) + |x|.';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });
});

// A single «|» is a separator, so it never joins a run on its own — but in
// set-builder notation and conditional probability it is maths, and both split
// there: «{x | x ≤ 3}» came out «{x⁩ | ⁦x ≤ 3}» and «P(A | B)» in three pieces,
// which an Arabic line reordered. Braces and «P(A|B)» are never prose, so these
// two shapes, and the commas inside a set, become stand-ins (found 2026-11-27).
describe('isolateForeignRuns — set-builder notation and conditional probability', () => {
  it('keeps a set in set-builder form whole', () => {
    assert.equal(isolateForeignRuns('المجال {y | y ≥ 0}'), 'المجال ⁦{y | y ≥ 0}⁩');
    assert.equal(isolateForeignRuns('مجموعة الحل {x|x ≥ 20, x∈W}'), 'مجموعة الحل ⁦{x|x ≥ 20, x∈W}⁩');
    assert.equal(isolateForeignRuns('{x | x = 6k, k ∈ W, 0 < x < 5}'), '⁦{x | x = 6k, k ∈ W, 0 < x < 5}⁩');
  });

  it('keeps a set with an Arabic comma inside whole, comma kept', () => {
    assert.equal(isolateForeignRuns('اكتب {x | x ∈ Z، x < 4}'), 'اكتب ⁦{x | x ∈ Z، x < 4}⁩');
  });

  it('keeps conditional probability whole, spaced or not', () => {
    assert.equal(isolateForeignRuns('فما P(A|B)؟'), 'فما ⁦P(A|B)⁩؟');
    assert.equal(isolateForeignRuns('الحوادث P(A | B) = 0.5'), 'الحوادث ⁦P(A | B) = 0.5⁩');
    assert.equal(isolateForeignRuns('P(B|A) = P(A ∩ B) / P(A)'), '⁦P(B|A) = P(A ∩ B) / P(A)⁩');
    assert.equal(isolateForeignRuns('احسب P(A′|B)'), 'احسب ⁦P(A′|B)⁩');
  });

  it('keeps a conditional probability beside a magnitude whole', () => {
    assert.equal(isolateForeignRuns('P(B|A) + |x|'), '⁦P(B|A) + |x|⁩');
  });

  it('leaves braces around Arabic, and a lone separator bar, alone', () => {
    for (const line of ['{الاسم | الصف}', 'الصف العاشر | الرياضيات']) assert.equal(isolateForeignRuns(line), line);
  });

  it('never drops or reorders characters', () => {
    const original = 'المجال {x | x ∈ Z، x < 4} و P(A | B) = 0.5.';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });
});

// A set in roster form «{1, 2, 3}» split at every comma (the Latin comma is not
// in the run class), and an Arabic line reordered its elements. The bank writes
// «{−2 ، 0 ، 3}» with the Arabic comma, and «…» was outside the class too. Braces
// are never prose, so a «{…}» of comma-separated maths atoms, either comma, has
// its commas and ellipses turned into stand-ins (found 2026-11-27).
describe('isolateForeignRuns — sets in roster form', () => {
  it('keeps a roster set whole, either comma', () => {
    assert.equal(isolateForeignRuns('المجموعة {1, 2, 3}'), 'المجموعة ⁦{1, 2, 3}⁩');
    assert.equal(isolateForeignRuns('المجموعة {0,2}'), 'المجموعة ⁦{0,2}⁩');
    assert.equal(isolateForeignRuns('مجموعة الحل {−2 ، 0 ، 3}'), 'مجموعة الحل ⁦{−2 ، 0 ، 3}⁩');
  });

  it('keeps an ellipsis inside the set', () => {
    assert.equal(isolateForeignRuns('الأعداد الصحيحة {…, -2, -1, 0, 1, 2, …}'), 'الأعداد الصحيحة ⁦{…, -2, -1, 0, 1, 2, …}⁩');
    assert.equal(isolateForeignRuns('C = {11,13,15,…}'), '⁦C = {11,13,15,…}⁩');
    assert.equal(isolateForeignRuns('{4, 8, … , 24, 28, 32}'), '⁦{4, 8, … , 24, 28, 32}⁩');
    assert.equal(isolateForeignRuns('{ ..., -5, -4, -3}'), '⁦{ ..., -5, -4, -3}⁩');
  });

  it('gives two sets joined by an Arabic word one isolate each', () => {
    assert.equal(isolateForeignRuns('A = {0, 1} و B = {1, 2}'), '⁦A = {0, 1}⁩ و ⁦B = {1, 2}⁩');
  });

  it('keeps a set of points whole', () => {
    assert.equal(isolateForeignRuns('العلاقة {(6, 5), (4, 3)}'), 'العلاقة ⁦{(6, 5), (4, 3)}⁩');
  });

  // How the bank wrote a function as a relation until 2026-11-27; saved papers carry it.
  it('keeps a set of points separated by the Arabic comma whole', () => {
    assert.equal(
      isolateForeignRuns('ما الاقتران العكسي للاقتران {(1, 2) ، (5, 7) ، (11, 9)}؟'),
      'ما الاقتران العكسي للاقتران ⁦{(1, 2) ، (5, 7) ، (11, 9)}⁩؟',
    );
  });

  it('leaves braces around Arabic words alone', () => {
    const line = 'الألوان {الأحمر، الأزرق}';
    assert.equal(isolateForeignRuns(line), line);
  });

  it('never drops or reorders characters', () => {
    const original = 'المجموعة {−2 ، 0 ، 3} و {…, -1, 0, 1, …}.';
    assert.equal(isolateForeignRuns(original).replace(/[⁦⁩]/g, ''), original);
  });
});

// The bank stores maths canonically (`5^{10}`, `3^6 = 729`) and its promptAr
// carries the display form (`5⁷ ÷ 5³`). A printed worksheet mixed the two:
// stems in real superscripts, options and the whole answer key in raw caret
// notation, with LaTeX braces leaking into a distractor.
describe('normalizeExponents', () => {
  it('turns a braced exponent into real superscripts — no braces printed', () => {
    assert.equal(normalizeExponents('2^{12}'), '2¹²');
    assert.equal(normalizeExponents('5^{10}'), '5¹⁰');
  });

  it('turns a bare exponent into superscripts', () => {
    assert.equal(normalizeExponents('5^4 = 625'), '5⁴ = 625');
    assert.equal(normalizeExponents('a^2'), 'a²');
    assert.equal(normalizeExponents('3^6 = 729'), '3⁶ = 729');
  });

  it('handles negative, signed and symbolic exponents', () => {
    assert.equal(normalizeExponents('a^{-2}'), 'a⁻²');
    assert.equal(normalizeExponents('10^-3'), '10⁻³');
    assert.equal(normalizeExponents('2^n'), '2ⁿ');
    assert.equal(normalizeExponents('a^{n+1}'), 'aⁿ⁺¹');
  });

  it('keeps a fractional exponent as ^(p/q) — no Unicode superscript has a slash', () => {
    // Same convention the stems already use («27^(2/3)»), so stem and option
    // agree on the one shape that cannot be a superscript.
    assert.equal(normalizeExponents('8^{2/3}'), '8^(2/3)');
    assert.equal(normalizeExponents('16^{-3/4}'), '16^(-3/4)');
    assert.equal(normalizeExponents('27^(2/3)'), '27^(2/3)');
  });

  it('does not touch fractions — «1/2» must not become «(1)/(2)»', () => {
    // This is why it is not mathLineToUnicode, which does rewrite fractions.
    assert.equal(normalizeExponents('1/2'), '1/2');
    assert.equal(normalizeExponents('√3/2'), '√3/2');
    assert.equal(normalizeExponents('cos 60° = 1/2'), 'cos 60° = 1/2');
  });

  it('is idempotent, and a no-op on text with no caret', () => {
    for (const s of ['2^{12}', '8^{2/3}', 'a^{-2}', '2³ · 2⁴', 'اشرح الفكرة', '']) {
      const once = normalizeExponents(s);
      assert.equal(normalizeExponents(once), once, s);
    }
    assert.equal(normalizeExponents('2³ · 2⁴'), '2³ · 2⁴');
    assert.equal(normalizeExponents('اشرح الفكرة'), 'اشرح الفكرة');
  });

  it('is null-safe, like the escape helper that calls it', () => {
    assert.equal(normalizeExponents(undefined as never), '');
    assert.equal(normalizeExponents(null as never), '');
  });

  it('agrees with the display-form stems the bank already ships', () => {
    // promptAr for se-e1 is «2³ · 2⁴»; its canonical eq is «2^3 · 2^4».
    assert.equal(normalizeExponents('2^3 · 2^4'), '2³ · 2⁴');
    assert.equal(normalizeExponents('(2^3 · 2^{-1}) / 2'), '(2³ · 2⁻¹) / 2');
  });
});

// The curriculum data writes every minus as U+2212, not the ASCII hyphen. With
// only `-` in the run class, «y = 2x−5» was cut at the sign and bidi reordered
// the pieces, so a worked example reached the projector as «7x+12=0−x²».
describe('isolateForeignRuns — the U+2212 minus sign', () => {
  const strip = (s: string) => s.replace(/[⁦⁩]/g, '');

  it('keeps a worked example whole, one isolate per side of the Arabic «و»', () => {
    const line = 'y = 2x−5 و y = x²−5x+7: 2x−5 = x²−5x+7 → x²−7x+12=0';
    const out = isolateForeignRuns(line);
    assert.equal(
      out,
      '⁦y = 2x−5⁩ و ⁦y = x²−5x+7⁩: ⁦2x−5 = x²−5x+7 → x²−7x+12=0⁩',
    );
    assert.equal(strip(out), line);
  });

  it('keeps a negative energy expression whole', () => {
    const out = isolateForeignRuns('طاقة المستوى: E = −13.6 / n² إلكترون فولت');
    assert.equal(out, 'طاقة المستوى: ⁦E = −13.6 / n²⁩ إلكترون فولت');
  });

  it('treats a number and a U+2212 minus as notation, like the ASCII hyphen', () => {
    assert.equal(isolateForeignRuns('الناتج 7−3 هنا'), 'الناتج ⁦7−3⁩ هنا');
  });
});

// The bank writes powers as `3^{2x}` and `2^{x+3}`. The parser only knew
// `^2` and `^(2x)`, so a braced exponent fell through to plain text and
// printed with its braces on the worksheet screen. (Found by running the app
// 2026-10-05: «4^x = 2^{x+3}» rendered as «2^{x+3}4^x».)
describe('parseMathLine — braced exponents', () => {
  it('reads ^{x+3} as one exponent, braces dropped', () => {
    const n = parseMathLine('2^{x+3}');
    assert.deepEqual(n, [{ kind: 'sup', base: '2', exp: 'x+3' }]);
  });

  it('reads ^{2x} and keeps the text after it', () => {
    assert.deepEqual(parseMathLine('3^{2x} = 81'), [
      { kind: 'sup', base: '3', exp: '2x' },
      { kind: 'text', text: ' = 81' },
    ]);
  });

  it('handles a braced and a bare exponent on one line', () => {
    assert.deepEqual(parseMathLine('4^x = 2^{x+3}'), [
      { kind: 'sup', base: '4', exp: 'x' },
      { kind: 'text', text: ' = ' },
      { kind: 'sup', base: '2', exp: 'x+3' },
    ]);
  });

  it('reads a braced exponent after a parenthesised group', () => {
    assert.deepEqual(parseMathLine('(2^2)^{x}'), [
      { kind: 'sup', base: '(2^2)', exp: 'x' },
    ]);
  });

  it('leaves an unclosed brace as plain text', () => {
    const n = parseMathLine('2^{x+3');
    assert.ok(!n.some(x => x.kind === 'sup'));
    assert.equal(n.map(x => (x.kind === 'text' ? x.text : '')).join(''), '2^{x+3');
  });

  it('renders HTML and unicode without braces', () => {
    assert.equal(mathLineToHtml('2^{x+3}'), '2<sup>x+3</sup>');
    assert.equal(mathLineToUnicode('3^{2}'), '3²');
  });
});

describe('isolateForeignRuns — braces stay inside the run', () => {
  it('wraps «3^{2x} = 81» in one isolate, not three', () => {
    const out = isolateForeignRuns('أوجد حل المعادلة: 3^{2x} = 81');
    assert.equal(out, 'أوجد حل المعادلة: ⁦3^{2x} = 81⁩');
  });
});

// MathText lays an Arabic-led line out with flex-direction row-reverse so the
// prose reads right to left. That reversed EVERY node, including the pieces of
// one equation: «أوجد حل المعادلة: 3^x = 27» drew as «= 27 | 3ˣ | prose», the
// equation back to front. The fix keeps each equation as one left-to-right
// group and reverses only between Arabic phrases and equations.
describe('groupRtlSegments — one equation is one left-to-right group', () => {
  const prose = (text: string) => ({ kind: 'prose', text });
  const kinds = (segs: ReturnType<typeof groupRtlSegments>) => segs.map(g => g.kind);

  it('keeps «3^x = 27» together after the Arabic lead', () => {
    const segs = groupRtlSegments(parseMathLine('أوجد حل المعادلة: 3^x = 27'));
    assert.deepEqual(kinds(segs), ['prose', 'math']);
    assert.deepEqual(segs[0], prose('أوجد حل المعادلة:'));
    const m = segs[1];
    assert.ok(m.kind === 'math');
    assert.deepEqual(m.nodes.map(n => n.kind), ['sup', 'text']);
    assert.equal(flat(m.nodes).trim(), '3^x = 27');
  });

  it('puts the colon with the Arabic, not at the front of the equation', () => {
    const segs = groupRtlSegments(parseMathLine('أوجد حل المعادلة: 3^x = 27'));
    assert.ok(segs[0].kind === 'prose' && segs[0].text.endsWith(':'));
  });

  it('splits an equation sitting between two Arabic phrases', () => {
    const segs = groupRtlSegments(parseMathLine('إذا كان x^2 = 4 فإن س موجبة'));
    assert.deepEqual(kinds(segs), ['prose', 'math', 'prose']);
    assert.equal(segs[0].kind === 'prose' && segs[0].text, 'إذا كان');
    assert.equal(segs[2].kind === 'prose' && segs[2].text, 'فإن س موجبة');
  });

  it('keeps «27 = 3^3» whole in the half-solved step line', () => {
    const segs = groupRtlSegments(parseMathLine('1) نكتب 27 بالأساس 3: 27 = 3^3'));
    const maths = segs.filter(g => g.kind === 'math');
    const last = maths[maths.length - 1];
    assert.ok(last.kind === 'math');
    assert.ok(flat(last.nodes).replace(/\s/g, '').endsWith('27=3^3'));
  });

  it('returns a single math group for a line with no Arabic', () => {
    const segs = groupRtlSegments(parseMathLine('3^x = 27'));
    assert.deepEqual(kinds(segs), ['math']);
  });

  it('drops nothing: segments reassemble to the original text', () => {
    const line = 'بسّط: x^2 + 1 ثم عوّض x = 2';
    const segs = groupRtlSegments(parseMathLine(line));
    const back = segs.map(g => (g.kind === 'prose' ? g.text : flat(g.nodes))).join('');
    assert.equal(back.replace(/\s/g, ''), line.replace(/\s/g, ''));
  });
});

// A numbered step line — «1) نكتب 27 بالأساس 3: 27 = 3^3» — opens with its
// marker, not Arabic, so the old /^\s*Arabic/ test called it a left-to-right
// line and the browser's bidi scrambled it («= 27 :3 ...»; seen in the app).
describe('isArabicLed — a list marker does not make a line Latin', () => {
  it('true for plain Arabic and for Arabic after a marker', () => {
    for (const s of ['أوجد حل المعادلة: 3^x = 27', '1) نكتب 27', '2. نعوّض', '(3) اجمع', '١) نكتب', '  - اكتب']) {
      assert.equal(isArabicLed(s), true, s);
    }
  });
  it('false for an equation or Latin-led line', () => {
    for (const s of ['3^x = 27', 'x = 3 ثم', '12 + 4 = 16', '(x+1)/2', 'f(x) = 2x', '']) {
      assert.equal(isArabicLed(s), false, s);
    }
  });
});

// On a phone-width projector «Solve the equation: 2^x = 32» broke between the
// raised exponent and « = 32» (2ˣ on one line, = 32 on the next), and
// «Write 32 with base 2: 32 = 2^5» left «2^5» alone on its own line. MathText's
// left-to-right row wrapped at every node boundary. The fix glues an equation's
// neighbouring numbers and operators to it, so the row can only break between
// prose and an equation, never inside one.
describe('groupLtrSegments — a wrap never lands inside an equation', () => {
  const shape = (line: string) =>
    groupLtrSegments(parseMathLine(line)).map(g =>
      g.kind === 'prose' ? `P:${g.text}` : `M:${flat(g.nodes).replace(/\s+/g, ' ').trim()}`);

  it('keeps « = 32» with the exponent that precedes it', () => {
    assert.deepEqual(shape('Solve the equation: 2^x = 32'), [
      'P:Solve the equation:',
      'M:2^x = 32',
    ]);
  });

  it('pulls the numbers before the exponent into the equation', () => {
    assert.deepEqual(shape('Write 32 with base 2: 32 = 2^5'), [
      'P:Write 32 with base',
      'M:2: 32 = 2^5',
    ]);
  });

  it('stops at the first prose word after the equation', () => {
    assert.deepEqual(shape('2^x = 32 is the solution'), ['M:2^x = 32', 'P:is the solution']);
  });

  it('keeps two exponents on one line as a single equation', () => {
    assert.deepEqual(shape('Substitute: 4^x = 2^{x+3}'), ['P:Substitute:', 'M:4^x = 2^(x+3)']);
  });

  it('returns one math group for a pure equation', () => {
    const segs = groupLtrSegments(parseMathLine('3^x = 27'));
    assert.deepEqual(segs.map(g => g.kind), ['math']);
  });

  it('returns plain prose untouched', () => {
    assert.deepEqual(shape('Read the passage carefully'), ['P:Read the passage carefully']);
  });

  it('does not treat the article «a» as a variable', () => {
    assert.deepEqual(shape('Write a 2^x'), ['P:Write a', 'M:2^x']);
  });

  it('drops nothing: segments reassemble to the original text', () => {
    const line = 'Then 3^2 + 4^2 = 25 so the triangle is right-angled';
    const back = groupLtrSegments(parseMathLine(line))
      .map(g => (g.kind === 'prose' ? g.text : flat(g.nodes))).join('');
    assert.equal(back.replace(/\s/g, ''), line.replace(/\s/g, '').replace(/\^/g, '^'));
  });
});

// «…so the exponents are equal: x = 3» wrapped as «x» / «= 3» on a phone-width
// slide. A plain-text line has no nodes to group, so the spaces around an
// operator become non-breaking: the browser may still break the sentence, but
// not the equation.
describe('bindOperators — a plain line never breaks around an operator', () => {
  const NB = '\u00A0';
  it('binds the spaces around = to their operands', () => {
    assert.equal(bindOperators('are equal: x = 3'), `are equal: x${NB}=${NB}3`);
  });
  it('binds each operator in a chain', () => {
    assert.equal(bindOperators('2x + 3 = 11'), `2x${NB}+${NB}3${NB}=${NB}11`);
  });
  it('covers the comparison and times signs', () => {
    assert.equal(bindOperators('a ≤ b × c'), `a${NB}≤${NB}b${NB}×${NB}c`);
  });
  it('leaves a spaced hyphen or dash alone: that is punctuation', () => {
    assert.equal(bindOperators('Step one - read the text'), 'Step one - read the text');
  });
  it('leaves ordinary spaces between words alone', () => {
    assert.equal(bindOperators('the bases are equal'), 'the bases are equal');
  });
  it('is idempotent and a no-op on empty text', () => {
    const once = bindOperators('x = 3');
    assert.equal(bindOperators(once), once);
    assert.equal(bindOperators(''), '');
  });
});

/**
 * A chat bubble laid a URL or an English credit out right-to-left, so the
 * lab sheet's link read «//phet.colorado.edu/…:https» and the credit's words
 * came out in reverse order. A line with no Arabic in it that is not maths is
 * shown left-to-right; maths keeps its own layout.
 */
describe('isLatinProseLine', () => {
  it('takes a URL and an English credit', () => {
    assert.equal(isLatinProseLine('https://phet.colorado.edu/sims/html/vector-addition/latest/vector-addition_ar.html'), true);
    assert.equal(isLatinProseLine('PhET Interactive Simulations, University of Colorado Boulder — phet.colorado.edu (CC BY-NC 4.0)'), true);
  });
  it('leaves Arabic, mixed and maths lines alone', () => {
    assert.equal(isLatinProseLine('هذه ورقة المختبر الافتراضي'), false);
    assert.equal(isLatinProseLine('افتح الرابط https://phet.colorado.edu'), false);
    assert.equal(isLatinProseLine('x^2 + 3 = 7'), false);
    assert.equal(isLatinProseLine('٢٠ ÷ ٤ = ٥'), false);
    assert.equal(isLatinProseLine('   '), false);
  });
});
