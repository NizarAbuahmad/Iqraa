import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText } from '../alt.ts';
import { resolveFigure } from '../gate.ts';
import { BAR_FRUIT, BAR_SPARSE, DOT_QUIZ, DOT_SPARSE, PICTO_PETS, PICTO_TWO, STEM_AGES, STEM_EMPTY_ROW, randomBar, randomDot, randomPicto, randomStem } from './chartGen.ts';
import { COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TENS, COUNTERS_TWO } from './countersGen.ts';
import { LINE_COUNT_JUMPS, LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT, randomLine } from './lineGen.ts';

const g = resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x^2 - 4', label: 'f' }, { expr: 'sin(x)' }], x: [-3, 3] })!;
const v = resolveFigure({ kind: 'vectors', vectors: [{ from: [0, 0], to: [3, 2], label: 'u' }, { from: [1, 1], to: [-1, 2.5] }] })!;

describe('figureAltText', () => {
  it('describes a graph and shows the variable as س in Arabic only', () => {
    const ar = figureAltText(g, 'ar');
    assert.ok(ar.includes('س^2 - 4') && ar.includes('sin(س)'), ar);
    assert.ok(!/\bx\b/.test(ar), ar);
    const en = figureAltText(g, 'en');
    assert.ok(en.includes('x^2 - 4') && en.includes('f:'), en);
  });
  it('describes vectors by their end points', () => {
    const ar = figureAltText(v, 'ar');
    assert.ok(ar.includes('(0, 0)') && ar.includes('(3, 2)') && ar.includes('u'), ar);
    assert.ok(figureAltText(v, 'en').includes('(1, 1)'));
  });
});

describe('figureAltText for a blank angles figure', () => {
  const blank = resolveFigure({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] }, { allowBlank: true })!;
  it('names the vertex and the ray and says nothing about a measure', () => {
    const ar = figureAltText(blank, 'ar');
    const en = figureAltText(blank, 'en');
    assert.ok(ar.includes('O') && ar.includes('A'), ar);
    assert.ok(en.includes('O') && en.includes('ray A'), en);
    for (const t of [ar, en]) assert.ok(!/\d|°|measure|قياس/.test(t), t);
  });
});

describe('figureAltText for a shape', () => {
  const rect = resolveFigure({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'unknown', letter: 'x' } })!;
  const tri = resolveFigure({ kind: 'shape', shape: 'triangle', unit: 'm', base: { value: 10, show: 'given' }, height: { value: 6, show: 'none' } })!;
  const rt = resolveFigure({ kind: 'shape', shape: 'right-triangle', unit: 'cm', a: { value: 6, show: 'given' }, b: { value: 8, show: 'given' }, c: { value: 10, show: 'unknown', letter: '?' } })!;
  const circle = resolveFigure({ kind: 'shape', shape: 'circle', unit: 'cm', measure: 'diameter', len: { value: 14, show: 'given' }, center: 'O' })!;
  it('names the shape, each given with its unit, and says an unknown is unknown and marked by its letter', () => {
    const en = figureAltText(rect, 'en');
    assert.ok(/rectangle/i.test(en) && en.includes('8 cm'), en);
    assert.ok(/unknown/.test(en) && /marked x/.test(en), en);
    assert.ok(!/\b5\b/.test(en), `the unknown's value must not be in the alt: ${en}`);
    const ar = figureAltText(rect, 'ar');
    assert.ok(ar.includes('مستطيل') && ar.includes('8 سم') && ar.includes('مجهول') && ar.includes('س'), ar);
    assert.ok(!/\bx\b/.test(ar) && !/cm/.test(ar) && !/\b5\b/.test(ar), ar);
  });
  it('a rectangle names its sides by where they are drawn, never «length»/«width», which would be wrong for a tall one', () => {
    const tall = resolveFigure({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 3, show: 'given' }, h: { value: 9, show: 'given' } })!;
    const ar = figureAltText(tall, 'ar');
    assert.ok(!ar.includes('الطول') && !ar.includes('العرض'), ar);
    assert.ok(ar.includes('الأفقي 3 سم') && ar.includes('الرأسي 9 سم'), ar);
  });
  it('says nothing about a length that shows nothing', () => {
    for (const lang of ['ar', 'en'] as const) assert.ok(!/\b6\b/.test(figureAltText(tri, lang)), figureAltText(tri, lang));
    assert.ok(figureAltText(tri, 'en').includes('10 m') && figureAltText(tri, 'ar').includes('10 م'));
  });
  it('a right triangle names its right angle, and a ? is read as a question mark', () => {
    assert.ok(/right/i.test(figureAltText(rt, 'en')) && /marked \?/.test(figureAltText(rt, 'en')));
    const ar = figureAltText(rt, 'ar');
    assert.ok(ar.includes('قائم') && ar.includes('؟') && !/\b10\b/.test(ar), ar);
  });
  it('a circle says radius or diameter and names its centre', () => {
    assert.ok(/circle/i.test(figureAltText(circle, 'en')) && /diameter/.test(figureAltText(circle, 'en')) && figureAltText(circle, 'en').includes('14 cm') && figureAltText(circle, 'en').includes('O'));
    const ar = figureAltText(circle, 'ar');
    assert.ok(ar.includes('دائرة') && ar.includes('القطر') && ar.includes('14 سم'), ar);
  });
});

describe('figureAltText for a number line', () => {
  const [add, sub, point, count] = [LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT, LINE_COUNT_JUMPS].map(f => resolveFigure(f)!);
  const runs = (t: string) => t.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? [];
  it('names the range and the given points, the jumps and their direction, and says an unknown exists without its value', () => {
    const en = figureAltText(add, 'en');
    assert.ok(en.startsWith('Number line from 0 to 20'), en);
    assert.ok(/given point at 6/.test(en) && /jumps towards larger numbers/.test(en) && /larger/.test(en) && /an unknown point/.test(en), en);
    assert.deepEqual(runs(en), ['0', '20', '6'], en);
    const ar = figureAltText(add, 'ar');
    assert.ok(ar.startsWith('خط أعداد من ٠ إلى ٢٠'), ar);
    assert.ok(ar.includes('نقطة معلومة عند ٦') && ar.includes('قفزات نحو الأعداد الأكبر') && ar.includes('الأكبر') && ar.includes('نقطة مجهولة'), ar);
    assert.deepEqual(runs(ar), ['0', '20', '6'], ar);
  });
  it('a subtraction line says its jumps go towards smaller numbers', () => {
    assert.ok(/jumps towards smaller numbers/.test(figureAltText(sub, 'en')), figureAltText(sub, 'en'));
    assert.ok(figureAltText(sub, 'ar').includes('قفزات نحو الأعداد الأصغر'), figureAltText(sub, 'ar'));
  });
  it('a lone unknown point is named without its value', () => {
    for (const lang of ['ar', 'en'] as const) {
      const t = figureAltText(point, lang);
      assert.deepEqual(runs(t), ['200', '300'], t);
      assert.ok(/unknown|مجهولة/.test(t), t);
      assert.ok(!/given|معلومة|jump|قفز/.test(t), t);
    }
  });
  it('several given points are listed, and a line with no unknown says nothing of one', () => {
    assert.ok(figureAltText(count, 'en').includes('given points at 4 and 9'), figureAltText(count, 'en'));
    assert.ok(figureAltText(count, 'ar').includes('عند ٤ و٩'), figureAltText(count, 'ar'));
    for (const lang of ['ar', 'en'] as const) assert.ok(!/unknown|مجهولة/.test(figureAltText(count, lang)), figureAltText(count, lang));
  });
  it('never states how many jumps there are: no count word in either language, for any fixture or 200 random lines', () => {
    const AR = /واحد|اثن|ثلاث|أربع|اربع|خمس|ست|سبع|ثمان|تسع|عشر|قفزتان|قفزتين|قفزة/;
    const EN = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|single|a jump|a few|couple|pair)\b/i;
    const figs = [add, sub, point, count, ...Array.from({ length: 200 }, (_, i) => randomLine(i + 1))];
    // A single jump and ten jumps read exactly alike.
    const mk = (n: number) => resolveFigure({ kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points: [{ at: 3, show: 'unknown', letter: '?' }], jumps: Array.from({ length: n }, (_, i) => ({ from: i + 1, to: i + 2 })) })!;
    for (const lang of ['ar', 'en'] as const) assert.equal(figureAltText(mk(1), lang), figureAltText(mk(10), lang));
    for (const f of figs) {
      assert.ok(f);
      for (const lang of ['ar', 'en'] as const) {
        const t = figureAltText(f, lang);
        assert.ok(!(lang === 'ar' ? AR : EN).test(t), `${lang}: ${t}`);
        if (f.kind === 'number-line' && f.jumps) assert.ok(/قفزات|jumps/.test(t), t);
      }
    }
  });
});

describe('figureAltText for counters', () => {
  const [tens, frame, taken, two] = [COUNTERS_TENS, COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TWO].map(f => resolveFigure(f)!);
  it('names what is drawn and never how many: no digit in any language', () => {
    for (const f of [tens, frame, taken, two]) {
      for (const lang of ['ar', 'en'] as const) assert.ok(!/[0-9٠-٩]/.test(figureAltText(f, lang)), figureAltText(f, lang));
    }
  });
  it('says rods for tens and cubes for ones, a counting frame, and groups of circles or squares', () => {
    assert.equal(figureAltText(tens, 'en'), 'Number shown with rods for tens and cubes for ones');
    assert.equal(figureAltText(tens, 'ar'), 'عدد ممثل بأعمدة العشرات ومكعبات الآحاد');
    assert.equal(figureAltText(frame, 'en'), 'Counting frame of cells, filled or empty');
    assert.equal(figureAltText(frame, 'ar'), 'إطار عدّ من خانات ممتلئة أو فارغة');
    assert.equal(figureAltText(taken, 'en'), 'Groups of circles, some of which may be crossed out');
    assert.equal(figureAltText(taken, 'ar'), 'مجموعات من الدوائر، وقد يُشطب بعضها');
    assert.equal(figureAltText(two, 'en'), 'Groups of squares, some of which may be crossed out');
  });
});

describe('figureAltText for a chart', () => {
  const [fruit, sparse, pets, two] = [BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO].map(f => resolveFigure(f)!);
  const digits = (t: string) => (t.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? []).map(Number);
  // A count word in either language, however spelled: forbidden in a chart's alt.
  const AR_NORMAL = (s: string) => s.replace(/[ً-ٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const AR_COUNT = ['صفر', 'واحد', 'واحده', 'اثنان', 'اثنين', 'اثنتان', 'ثلاثه', 'ثلاث', 'اربعه', 'اربع', 'خمسه', 'خمس', 'سته', 'ست', 'سبعه', 'سبع', 'ثمانيه', 'ثماني', 'ثمان', 'تسعه', 'تسع', 'عشره', 'عشر', 'مئه', 'مائه'];
  const EN_COUNT = new Set(['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'twenty', 'hundred', 'single', 'pair', 'both', 'double', 'twice', 'once']);
  const countWord = (alt: string, lang: 'ar' | 'en'): string | null => {
    const tokens = (lang === 'ar' ? AR_NORMAL(alt) : alt.toLowerCase()).split(/[^\p{L}]+/u).filter(Boolean);
    for (const t of tokens) if (lang === 'en' ? EN_COUNT.has(t) : AR_COUNT.some(w => new RegExp(`^[وبلف]?(?:ال)?${w}$`).test(t))) return t;
    return null;
  };

  it('the scanner itself catches count words in both languages (so a clean result means something)', () => {
    assert.ok(countWord('four bars', 'en') && countWord('اربعة اعمدة', 'ar') && countWord('ثلاث نجمات', 'ar') && countWord('ten', 'en') && countWord('وعشرة', 'ar'));
    assert.equal(countWord('Bar chart of the categories', 'en'), null);
    assert.equal(countWord('تمثيل بالأعمدة للفئات', 'ar'), null);
  });
  it('a bar chart says what it is, lists the categories, and states the scale — and the scale is the only number', () => {
    assert.equal(figureAltText(fruit, 'en'), 'Bar chart of the categories: تفاح, موز, برتقال, عنب. The scale goes up in steps of 2');
    assert.equal(figureAltText(fruit, 'ar'), 'تمثيل بالأعمدة للفئات: تفاح، موز، برتقال، عنب. تدريج الأعمدة ٢');
    assert.deepEqual(digits(figureAltText(sparse, 'en')), [10]);
    assert.deepEqual(digits(figureAltText(sparse, 'ar')), [10]);
    assert.ok(figureAltText(sparse, 'ar').includes('١٠'));
  });
  it('a picture graph says what it is, lists the categories, and states the key — and the key is the only number', () => {
    assert.equal(figureAltText(pets, 'en'), 'Picture graph of the categories: قطط, كلاب, طيور. Each star stands for 2');
    assert.equal(figureAltText(pets, 'ar'), 'تمثيل بالصور للفئات: قطط، كلاب، طيور. كل نجمة تمثل ٢');
    // The verb agrees with the noun: «مربع» is masculine («يمثل»), «نجمة» and «دائرة» feminine («تمثل»).
    for (const [symbol, phrase] of [['star', 'كل نجمة تمثل ٢'], ['circle', 'كل دائرة تمثل ٢'], ['square', 'كل مربع يمثل ٢']] as const) {
      assert.ok(figureAltText(resolveFigure({ ...PICTO_PETS, symbol })!, 'ar').endsWith(phrase), symbol);
    }
    assert.equal(figureAltText(two, 'en'), 'Picture graph of the categories: ولد, بنت. Each circle stands for 1');
  });
  it('the giveaway rule: no item value, count or total in any language — only the scale or key — across 300 random figures', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const f of [randomBar(seed), randomPicto(seed)]) {
        for (const lang of ['ar', 'en'] as const) {
          const alt = figureAltText(f, lang);
          assert.deepEqual(digits(alt), [f.mode === 'bar' ? f.step : f.each], `${lang}: «${alt}» for ${JSON.stringify(f)}`);
          assert.equal(countWord(alt, lang), null, `${lang}: «${alt}»`);
          assert.ok(f.items.every(i => alt.includes(i.name)));
        }
      }
    }
  });
  it('a dot plot says what it is and states the axis range — and the range is the only number', () => {
    const quiz = resolveFigure(DOT_QUIZ)!;
    assert.equal(figureAltText(quiz, 'en'), 'Dot plot on a number line from 4 to 10');
    assert.equal(figureAltText(quiz, 'ar'), 'مخطط نقاط على خط أعداد من ٤ إلى ١٠');
    assert.deepEqual(digits(figureAltText(resolveFigure(DOT_SPARSE)!, 'en')), [1, 5]);
    assert.deepEqual(digits(figureAltText(resolveFigure(DOT_SPARSE)!, 'ar')), [1, 5]);
  });
  it('a stem-and-leaf plot says what it is and states the number of stems — and that is the only number: no leaf, no count of leaves, no value', () => {
    const ages = resolveFigure(STEM_AGES)!;
    assert.equal(figureAltText(ages, 'en'), 'Stem-and-leaf plot; the number of stems is 4');
    assert.equal(figureAltText(ages, 'ar'), 'مخطط الساق والورقة؛ عدد السيقان ٤');
    assert.deepEqual(digits(figureAltText(resolveFigure(STEM_EMPTY_ROW)!, 'en')), [4]);
  });
  it('the giveaway rule for dot and stem-and-leaf: across 300 random figures the alt carries only the axis range or the number of stems, never a count or a leaf, and no count word', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const lang of ['ar', 'en'] as const) {
        const d = randomDot(seed);
        const da = figureAltText(d, lang);
        assert.deepEqual(digits(da), [d.from, d.to], `${lang}: «${da}» for ${JSON.stringify(d)}`);
        assert.equal(countWord(da, lang), null, `${lang}: «${da}»`);
        const st = randomStem(seed);
        const sa = figureAltText(st, lang);
        assert.deepEqual(digits(sa), [st.rows.length], `${lang}: «${sa}» for ${JSON.stringify(st)}`);
        assert.equal(countWord(sa, lang), null, `${lang}: «${sa}»`);
      }
    }
  });
  it('the alt of a dot plot or a stem plot does not change with the data: only the axis or the number of stems moves it', () => {
    const a = resolveFigure({ ...DOT_QUIZ, counts: [8, 8, 8, 8, 8, 0, 0] })!;
    for (const lang of ['ar', 'en'] as const) assert.equal(figureAltText(a, lang), figureAltText(resolveFigure(DOT_QUIZ)!, lang));
    const b = resolveFigure({ kind: 'chart', mode: 'stem-leaf', rows: [{ stem: 7, leaves: [1] }, { stem: 8, leaves: [2, 2, 2] }, { stem: 9, leaves: [3] }, { stem: 10, leaves: [9, 9, 9, 9] }] })!;
    for (const lang of ['ar', 'en'] as const) assert.equal(figureAltText(b, lang), figureAltText(resolveFigure(STEM_AGES)!, lang));
  });
  it('the alt does not change with the data: two charts with the same categories and scale read the same, whatever the values', () => {
    const a = resolveFigure({ ...BAR_FRUIT, items: BAR_FRUIT.items.map(i => ({ ...i, value: 2 })) })!;
    for (const lang of ['ar', 'en'] as const) assert.equal(figureAltText(a, lang), figureAltText(fruit, lang));
    const b = resolveFigure({ ...PICTO_PETS, items: PICTO_PETS.items.map(i => ({ ...i, n: 1 })) })!;
    for (const lang of ['ar', 'en'] as const) assert.equal(figureAltText(b, lang), figureAltText(pets, lang));
  });
});
