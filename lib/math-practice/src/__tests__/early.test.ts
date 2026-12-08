/**
 * Grades 1–4 early number sense, shapes, money, time and measurement
 * (`../early.ts`). Each answer is recomputed from the numbers and words in the
 * Arabic stem with separately written code; option sets are checked for shape.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { TOPICS, makeTopicItem, topicFor } from '../topics.ts';
import { EARLY_TOPICS } from '../early.ts';
import { mathBankCovers, type ConcreteItem, type DiffTier } from '../index.ts';
import { stemFrame } from '../stemFrame.ts';

const TIERS: DiffTier[] = ['easy', 'medium', 'hard'];
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const IDS = EARLY_TOPICS.map(t => t.id);
function draws(id: string, n = 240, grade?: number): ConcreteItem[] {
  const t = TOPICS.find(x => x.id === id);
  assert.ok(t, `no generator ${id}`);
  return Array.from({ length: n }, (_, i) =>
    makeTopicItem(t, grade ?? t.grades[0] + (i % (t.grades[1] - t.grades[0] + 1)), TIERS[i % 3]!, new Set(), seeded(i * 6700417 + 3)));
}
const nums = (s: string) => (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
/** A count of two is written as a dual («قطعتان», «مجموعتين»); read it back as the digit, in place. */
const twoAsDigit = (s: string) => s.replace(/مجموعتان متساويتان|قطعتان نقديتان|مجموعتين|صفّين متساويين|قطعتان|قلمان/g, '2');
const has = (s: string, w: string) => s.includes(w);
const frac = (s: string) => { const [a, b] = s.split('/').map(Number); return b === undefined ? a! : a! / b; };
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
/** Arabic number words read back to a number, written apart from the generator's own table. */
const WORD: Record<string, number> = { 'صفر': 0, 'واحد': 1, 'أحد': 1, 'اثنان': 2, 'اثنا': 2, 'ثلاثة': 3, 'أربعة': 4, 'خمسة': 5, 'ستة': 6, 'سبعة': 7, 'ثمانية': 8, 'تسعة': 9, 'عشرة': 10, 'عشرون': 20, 'ثلاثون': 30, 'أربعون': 40, 'خمسون': 50, 'ستون': 60, 'سبعون': 70, 'ثمانون': 80, 'تسعون': 90, 'مئة': 100, 'مئتان': 200, 'ثلاثمئة': 300, 'أربعمئة': 400, 'خمسمئة': 500, 'ستمئة': 600, 'سبعمئة': 700, 'ثمانمئة': 800, 'تسعمئة': 900 };
const readWords = (s: string) => s.split(' و').reduce((sum, part) => {
  const teen = part.match(/^(\S+) عشر$/);
  if (teen) return sum + WORD[teen[1]!]! + 10;
  assert.ok(part in WORD, `unknown number word «${part}» in «${s}»`);
  return sum + WORD[part]!;
}, 0);
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];

describe('early generators: shape', () => {
  it('there are many', () => assert.ok(IDS.length >= 100, String(IDS.length)));
  for (const id of IDS) {
    it(`${id}: three distinct wrong options, clean text, both languages`, () => {
      for (const item of draws(id)) {
        const where = `${id} «${item.promptAr}» → ${item.answer} | ${item.wrongs.join(' | ')}`;
        assert.ok(item.answer && item.promptAr && item.promptEn, where);
        assert.equal(item.wrongs.length, 3, where);
        assert.equal(new Set([item.answer, ...item.wrongs]).size, 4, `not distinct: ${where}`);
        for (const s of [item.answer, ...item.wrongs, item.promptAr!, item.promptEn!]) {
          assert.ok(!/NaN|undefined|Infinity|\[object/.test(s), `bad text: ${where}`);
          assert.ok(!/(^|[^\w])-\d/.test(s), `hyphen-minus: ${s}`);
          assert.ok(!/\d\.\d{3,}/.test(s), `unrounded number: ${s}`);
        }
        for (const s of [item.answer, ...item.wrongs]) if (/^\d+$/.test(s)) assert.ok(Number(s) >= 0, where);
        if (/^\d+\/\d+$/.test(item.answer)) for (const w of item.wrongs) if (/^\d+\/\d+$/.test(w)) assert.ok(Math.abs(frac(w) - frac(item.answer)) > 1e-9, `wrong fraction ${w}: ${where}`);
      }
    });
  }
});

describe('counting and place value: answers recomputed', () => {
  it('counting ranges, zero, ordinals', () => {
    const R: Record<string, [number, number]> = { count_123: [1, 3], count_45: [4, 5], count_678: [6, 8], count_910: [9, 10] };
    for (const [id, [lo, hi]] of Object.entries(R)) {
      const kinds = new Set<string>();
      for (const item of draws(id)) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        // The bigger/smaller pair and «أكمل العد» may show a number taught earlier
        // (1 up to the lesson's top); the answer is still one of this lesson's numbers.
        let earlier = false;
        if (has(p, 'نجمة')) { kinds.add('stars'); assert.equal(a, p.split('★').length - 1, p); }
        else if (has(p, 'نقطة')) { kinds.add('dots'); assert.equal(a, p.split('●').length - 1, p); }
        else if (has(p, 'أيهما')) {
          kinds.add('which'); earlier = true;
          assert.equal(n.length, 2, p); assert.notEqual(n[0], n[1], p);
          assert.equal(a, has(p, 'أكبر') ? Math.max(n[0]!, n[1]!) : Math.min(n[0]!, n[1]!), p);
          assert.ok(n.some(v => v >= lo), `${p}: neither number is from this lesson`);
        } else if (has(p, 'أكمل العد')) { kinds.add('go on'); earlier = true; assert.equal(n[1], n[0]! + 1, p); assert.equal(a, n[1]! + 1, p); }
        else if (has(p, 'بالأرقام')) { kinds.add('word'); assert.equal(a, WORD[p.match(/«(.+)»/)![1]!], p); }
        else if (has(p, 'بعد')) { kinds.add('after'); assert.equal(a, n[0]! + 1); }
        else if (has(p, 'قبل')) { kinds.add('before'); assert.equal(a, n[0]! - 1); }
        else { kinds.add('between'); assert.equal(n[1], n[0]! + 2); assert.equal(a, n[0]! + 1); }
        if (earlier) assert.ok(n.every(v => v >= 1 && v <= hi) && a <= hi, `${p} leaves 1–${hi}`);
        else assert.ok(a >= lo && a <= hi && n.every(v => v >= lo && v <= hi), `${p} leaves ${lo}–${hi}`);
      }
      assert.equal(kinds.size, hi - lo >= 2 ? 8 : 7, `${id}: ${[...kinds]}`);
    }
    const zeroKinds = new Set<string>();
    for (const item of draws('count_zero')) {
      const p = item.promptAr!, n = nums(p);
      if (has(p, 'ما العدد الذي يدل')) { zeroKinds.add('meaning'); assert.equal(item.answer, '0'); }
      else if (has(p, 'أُخرجت الكرات كلها')) { zeroKinds.add('story'); assert.equal(Number(item.answer), n[0]! - n[0]!); }
      else if (has(p, 'قبل العدد 1')) { zeroKinds.add('before one'); assert.equal(item.answer, '0'); }
      else if (has(p, 'بالأرقام')) { zeroKinds.add('digits'); assert.equal(item.answer, '0'); }
      else if (has(p, 'تنازليًا')) {
        zeroKinds.add('count down');
        assert.deepEqual(n.slice(0, -1), Array.from({ length: n[0]! }, (_, i) => n[0]! - i), p);
        assert.equal(item.answer, '0');
      } else if (has(p, 'من الأعداد الآتية')) {
        zeroKinds.add('compare');
        const list = n;
        assert.ok(list.includes(0) && list.length === 4, p);
        assert.equal(Number(item.answer), has(p, 'أكبر') ? Math.max(...list) : Math.min(...list), p);
        assert.deepEqual([item.answer, ...item.wrongs].map(Number).sort(), [...list].sort(), 'the options are the four numbers');
      }
      else assert.fail(`unexpected zero item: ${p}`);
      assert.doesNotMatch(p, /[+−]/, `a sum or difference before the book teaches them: ${p}`);
    }
    assert.equal(zeroKinds.size, 6, [...zeroKinds].join(', '));
    for (const item of draws('ordinal')) {
      const p = item.promptAr!;
      const idx = ORD.findIndex(o => p.includes(`«${o}»`) || p.includes(`المكان ${o}`));
      if (has(p, 'كم طفلًا')) { assert.equal(Number(item.answer), idx); assert.match(p, /من الأمام/); }
      else if (has(p, 'أي رقم')) assert.equal(Number(item.answer), idx + 1);
      else assert.equal(item.answer, ORD[idx + 1]);
    }
  });

  it('tens and ones, hundreds, expanded form, thousands', () => {
    const TENS_WORD: Record<string, number> = { 'عشرون': 20, 'ثلاثون': 30, 'أربعون': 40, 'خمسون': 50, 'ستون': 60, 'سبعون': 70, 'ثمانون': 80, 'تسعون': 90 };
    for (const item of draws('tens_ones_c')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'أيّ تمثيل')) { const [t, o] = item.answer.match(/\d+/g)!.map(Number); assert.equal(t! * 10 + o!, n[0], p); continue; }
      if (has(p, 'أضافت عمود')) { assert.equal(a, (n[0]! + 1) * 10 + n[1]!, p); continue; }
      if (has(p, 'مُمثَّل')) assert.equal(a, n[0]! * 10 + n[1]!, p);
      else if (has(p, 'عمود عشرات')) assert.equal(a, Math.floor(n[0]! / 10), p);
      else if (has(p, 'مكعب آحاد')) assert.equal(a, n[0]! % 10, p);
      else assert.equal(a, Math.floor(n[0]! / 10) + n[0]! % 10, p);
    }
    for (const item of draws('tens_ones_a')) {
      const p = item.promptAr!;
      assert.doesNotMatch(p, /آحاد/, `«العشرات» is about tens: ${p}`);
      if (has(p, 'بالأرقام')) assert.equal(Number(item.answer), TENS_WORD[p.match(/«(.+)»/)![1]!], p);
    }
    for (const id of ['tens_ones_a', 'tens_ones_b']) for (const item of draws(id)) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'بالأرقام')) continue;
      if (has(p, 'كم عشرة')) assert.equal(a, Math.floor(n[0]! / 10));
      else if (has(p, 'رقم الآحاد')) assert.equal(a, n[0]! % 10);
      else if (has(p, 'عشرات و')) { assert.equal(a, n[0]! * 10 + n[1]!); assert.ok(n[0]! >= 3 && n[1]! >= 3, `«1 عشرات» / «2 آحاد»: ${p}`); }
      else if (has(p, 'رقم العشرات')) assert.equal(a, Math.floor(n[0]! / 10));
      else assert.equal(a, n[0]! * 10);
    }
    for (const id of ['hundreds_a', 'hundreds_b']) for (const item of draws(id)) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'مئات و')) assert.equal(a, n[0]! * 100 + n[1]! * 10 + n[2]!);
      else if (has(p, 'رقم العشرات')) assert.equal(a, Math.floor(n[0]! / 10) % 10);
      else assert.equal(a, Math.floor(n[0]! / 100));
    }
    for (const grade of [1, 2]) {
      const kinds = new Set<string>();
      for (const item of draws('expanded_form', 240, grade)) {
        const p = item.promptAr!, n = nums(p);
        if (has(p, 'كيف نقرأ')) { kinds.add('read'); assert.equal(readWords(item.answer), n[0], p); item.wrongs.forEach(w => assert.notEqual(readWords(w), n[0])); }
        else if (has(p, 'قيمة الرقم')) {
          kinds.add('value');
          const [d, x] = n, digits = String(x).split('').map(Number), at = digits.indexOf(d!);
          assert.equal(digits.filter(v => v === d).length, 1, `${p}: the digit must be unambiguous`);
          assert.equal(Number(item.answer), d! * 10 ** (digits.length - 1 - at), p);
        }
        else { kinds.add('expanded'); assert.equal(Number(item.answer), n.reduce((x, y) => x + y, 0), p); }
        assert.ok(n[n.length - 1]! < (grade === 1 ? 100 : 1000), p);
      }
      assert.equal(kinds.size, 3, `grade ${grade}: ${[...kinds]}`);
    }
    for (const item of draws('thousands')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'ما رقم الألوف')) assert.equal(a, Math.floor(n[0]! / 1000));
      else if (has(p, 'آلاف و')) assert.equal(a, n[0]! * 1000 + n[1]! * 100 + n[2]! * 10 + n[3]!);
      else { const [d, big] = n; const pos = String(big).indexOf(String(d)); void pos; assert.ok(String(big).includes(String(d))); const place = has(p, 'الألوف') ? 1000 : has(p, 'المئات') ? 100 : 10; assert.equal(a, d! * place); assert.equal(Math.floor(big! / place) % 10, d); }
    }
  });

  it('even and odd, number chart, counting up and down, skip counting', () => {
    for (const id of ['even_odd_g1', 'even_odd_g2']) {
      const kinds = new Set<string>();
      for (const item of draws(id)) {
        const p = item.promptAr!, wantEven = has(p, 'زوجي'), a = Number(item.answer);
        if (has(p, 'كم عددًا')) {
          kinds.add(`count ${wantEven}`);
          const [from, to] = nums(p);
          let c = 0;
          for (let v = from!; v <= to!; v++) if ((v % 2 === 0) === wantEven) c++;
          assert.equal(a, c, p);
          assert.ok(to! - from! >= 4 && to! <= (id === 'even_odd_g1' ? 20 : 999), p);
          continue;
        }
        assert.equal(a % 2 === 0, wantEven, p);
        if (has(p, 'أول عدد')) {
          kinds.add(`next ${wantEven}`);
          const n = nums(p)[0]!;
          assert.ok(a > n && a <= n + 2, p);
          for (let v = n + 1; v < a; v++) assert.notEqual(v % 2 === 0, wantEven, `${v} comes first: ${p}`);
          continue;
        }
        kinds.add(`list ${wantEven}`);
        const list = nums(p.slice(p.indexOf(':')));
        assert.equal(list.filter(v => (v % 2 === 0) === wantEven).length, 1, p);
        assert.ok(list.includes(a));
      }
      assert.equal(kinds.size, 6, `${id}: ${[...kinds]}`);
    }
    const chart = new Set<string>();
    const COUNT_W: Record<string, number> = { 'صفًا واحدًا': 1, 'صفين': 2, 'خطوة واحدة': 1, 'خطوتين': 2 };
    const counted = (s: string) => COUNT_W[s] ?? Number(s.match(/^(\d+) /)![1]);
    for (const item of draws('number_chart', 300)) {
      const p = item.promptAr!, a = Number(item.answer);
      if (has(p, 'ابدأ من')) {
        chart.add('moves');
        const m = p.match(/ابدأ من العدد (\d+) .*?و(انزل|اصعد) (.+?) في العمود نفسه، ثم عُدّ (.+?) (إلى الأمام|إلى الخلف)/)!;
        const start = Number(m[1]), rows = counted(m[3]!), steps = counted(m[4]!);
        const mid = start + (m[2] === 'انزل' ? 10 : -10) * rows, col = (mid - 1) % 10;
        assert.ok(mid >= 1 && mid <= 100, p);
        assert.equal(a, mid + (m[5] === 'إلى الأمام' ? steps : -steps), p);
        assert.equal(Math.floor((a - 1) / 10), Math.floor((mid - 1) / 10), `${p}: left the row`);
        void col;
        continue;
      }
      if (has(p, 'بأي عدد يبدأ')) {
        chart.add('row start');
        const x = nums(p).slice(-1)[0]!;
        let first = x; while (first % 10 !== 1) first--;
        assert.equal(a, first, p);
        continue;
      }
      chart.add('neighbour');
      assert.doesNotMatch(p, /يمين|يسار/, `left and right depend on how the book draws the chart: ${p}`);
      const x = Number(p.match(/العدد (\d+)/)![1]);
      if (has(p, 'تحت')) assert.equal(a, x + 10);
      else if (has(p, 'فوق')) assert.equal(a, x - 10);
      else if (has(p, 'يزيد')) assert.equal(a, x + 1);
      else assert.equal(a, x - 1);
    }
    assert.equal(chart.size, 3, [...chart].join(', '));
    const upDown = new Set<string>();
    for (const item of draws('count_up_down')) {
      const p = item.promptAr!, s = nums(p), up = has(p, 'تصاعديًا'), a = Number(item.answer);
      if (has(p, 'نسيته')) {
        upDown.add(`forgot ${up}`);
        assert.equal(s.length, 4, p);
        const steps = s.slice(1).map((v, i) => v - s[i]!), at = steps.findIndex(x => Math.abs(x) === 2);
        assert.equal(steps.filter(x => x === (up ? 1 : -1)).length, 2, p);
        assert.equal(steps[at], up ? 2 : -2, p);
        assert.equal(a, s[at]! + (up ? 1 : -1), p);
        assert.ok(Math.min(...s) >= 0 && Math.max(...s) <= 20, p);
        continue;
      }
      if (has(p, 'ابدأ من')) { upDown.add(`from ${up}`); assert.equal(a, s[0]! + (up ? s[1]! : -s[1]!), p); assert.ok(a >= 0 && a <= 20); continue; }
      upDown.add(`seq ${up}`);
      assert.equal(a, s[2]! + (up ? 1 : -1));
      assert.ok(s[1]! - s[0]! === (up ? 1 : -1) && s[2]! - s[1]! === (up ? 1 : -1));
    }
    assert.equal(upDown.size, 6, [...upDown].join(', '));
    for (const [id, grade, limit] of [['skip_g1', 1, 100], ['skip_g2', 2, 999], ['skip_g3', 3, 9999]] as const) {
      const kinds = new Set<string>();
      for (const item of draws(id)) {
        const p = item.promptAr!, a = Number(item.answer);
        if (has(p, 'مقدار القفزة')) { kinds.add('step'); const v = nums(p); assert.ok(v.every((x, i) => i === 0 || x - v[i - 1]! === a), p); assert.ok(a > 0); continue; }
        if (has(p, 'خط الأعداد')) { kinds.add('line'); const [st, size, jumps] = nums(p); assert.equal(a, st! + size! * jumps!, p); assert.ok(a <= limit, p); continue; }
        const shown = p.slice(p.indexOf(':') + 1).split('،').map(s => s.trim());
        const hole = shown.indexOf('___'), v = shown.map(Number);
        const step = v[1]! - v[0]!, down = has(p, 'التنازلي');
        kinds.add(down ? 'down' : 'up');
        assert.ok((down ? step < 0 : step > 0) && v[2]! - v[1]! === step, p);
        assert.equal(a, v[0]! + hole * step, p);
        assert.ok(a >= 0 && Math.max(...v.filter(Number.isFinite)) <= limit, p);
      }
      assert.equal(kinds.size, 4, `${id} (G${grade}): ${[...kinds]}`);
    }
    for (const id of ['before_after_g1', 'before_after_g2']) {
      const kinds = new Set<string>();
      for (const item of draws(id)) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      kinds.add(has(p, 'كم عددًا') ? 'count' : has(p, 'السابق') || has(p, 'التالي') ? 'next' : 'between');
      if (has(p, 'كم عددًا يقع بين')) {
        let c = 0; for (let v = n[0]! + 1; v < n[1]!; v++) c++;
        assert.equal(a, c, p); assert.ok(n[1]! <= (id === 'before_after_g1' ? 99 : 999) && c >= 2, p);
        continue;
      }
      if (has(p, 'السابق')) assert.equal(a, n[0]! - 1); else if (has(p, 'التالي')) assert.equal(a, n[0]! + 1); else { assert.equal(n[1], n[0]! + 2); assert.equal(a, n[0]! + 1); }
      }
      assert.equal(kinds.size, 3, `${id}: ${[...kinds]}`);
    }
    const near = new Set<string>();
    for (const item of draws('nearest_ten_g1')) {
      const p = item.promptAr!;
      if (has(p, 'بين أي عشرتين')) { near.add('between'); const n = nums(p)[0]!, [lo, hi] = nums(item.answer); assert.equal(lo, Math.floor(n / 10) * 10, p); assert.equal(hi, lo! + 10); continue; }
      if (has(p, 'أي الأعداد الآتية')) {
        near.add('closest');
        const [ten, ...list] = nums(p), dist = (v: number) => Math.abs(v - ten!);
        assert.equal(list.length, 4, p);
        list.filter(v => v !== Number(item.answer)).forEach(v => assert.ok(dist(v) > dist(Number(item.answer)), p));
        continue;
      }
      if (has(p, 'يقع بين')) {
        // a dot on a drawn line between two tens: the nearer one, with the line's own ends as the options
        near.add('line');
        const [n, lo, hi] = nums(p), a = Number(item.answer);
        assert.equal(hi, lo! + 10, p); assert.ok(n! > lo! && n! < hi!, p); assert.notEqual(n! % 10, 5, p);
        assert.equal(a, n! - lo! < hi! - n! ? lo : hi, p);
        assert.equal((item.visual as { start: number }).start, n, 'the dot sits at the number');
        continue;
      }
      near.add('tens');
      const n = nums(p)[0]!, a = Number(item.answer);
      assert.ok(a % 10 === 0 && Math.abs(n - a) < 5, `${n} → ${a}`);
    }
    assert.equal(near.size, 4);
  });
});

describe('early arithmetic: answers recomputed', () => {
  it('number line, doubles, make ten, properties, related facts, missing numbers, mental maths', () => {
    for (const add of [true, false]) {
      const kinds = new Set<string>(), sign = add ? 1 : -1;
      for (const item of draws(add ? 'line_add' : 'line_sub')) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        if (has(p, 'كم قفزة')) { kinds.add('jumps'); assert.equal(n[0]! + sign * a, n[1], p); }
        else if (has(p, 'من أي عدد بدأت')) { kinds.add('start'); assert.equal(a + sign * n[0]!, n[n.length - 1], p); }
        else { kinds.add(has(p, 'استعمل') ? 'sentence' : 'walk'); assert.equal(a, n[0]! + sign * n[1]!, p); }
        assert.ok(n.every(v => v >= 0 && v <= 20) && a >= 0 && a <= 20, p);
        assert.ok(!/ [12] قفزات/.test(p), `${p}: «قفزات» after 1 or 2`);
      }
      assert.equal(kinds.size, 4, `${add}: ${[...kinds]}`);
    }
    const dbl = new Set<string>();
    for (const item of draws('double_a')) {
      const p = item.promptAr!, n = nums(p)[0]!, a = Number(item.answer);
      if (has(p, 'ما العدد الذي ضعفه')) { dbl.add('half'); assert.equal(2 * a, n); }
      else if (has(p, 'العدد نفسه')) { dbl.add('story'); assert.equal(a, n + n); }
      else { dbl.add('double'); assert.equal(a, 2 * n); }
      assert.ok(Math.min(a, n) <= 10, `doubles up to 10: ${p}`);
    }
    assert.equal(dbl.size, 3);
    const dbl1 = new Set<string>();
    for (const item of draws('double_b')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'ضعف ___')) { dbl1.add('blank'); assert.equal(n[0]! + n[1]!, 2 * a + 1, p); assert.equal(n[1], n[0]! + 1); }
      else if (has(p, 'لإيجاد')) { dbl1.add('use'); const [x, y] = n.slice(-2); assert.equal(a, x! + y!, p); assert.equal(y, x! + 1); }
      else { dbl1.add('double+1'); assert.equal(a, 2 * n[0]! + 1); }
    }
    assert.equal(dbl1.size, 3);
    const dbl3 = new Set<string>();
    for (const item of draws('doubling_g3')) {
      const p = item.promptAr!, n = nums(p)[0]!, a = Number(item.answer);
      dbl3.add(has(p, 'استعمل المضاعفة') ? 'near' : has(p, 'أكمل') ? 'parts' : has(p, 'ضعفه') ? 'half' : 'double');
      if (has(p, 'استعمل المضاعفة')) { const [x, y] = nums(p); assert.equal(y, x! + 1, p); assert.equal(a, x! + y!, p); continue; }
      if (has(p, 'أكمل: ضعف')) {
        const [whole, big, ones, onesDbl] = nums(p);
        assert.equal(big! + ones!, whole, p); assert.ok(ones! >= 1 && ones! <= 9 && big! % 10 === 0, p); assert.equal(onesDbl, 2 * ones!, p);
        assert.equal(a + onesDbl!, 2 * whole!, p);
        continue;
      }
      if (has(p, 'ضعف ضعف')) assert.equal(a, 4 * n); else if (has(p, 'ما العدد الذي ضعفه')) assert.equal(a * 2, n); else assert.equal(a, 2 * n);
    }
    assert.equal(dbl3.size, 4, [...dbl3].join(', '));
    const ten = new Set<string>();
    for (const item of draws('make_ten', 300)) {
      const p = item.promptAr!;
      ten.add(stemFrame(p));
      if (has(p, 'أي جمع')) { const sum = (s: string) => s.split(' + ').map(Number).reduce((x, y) => x + y, 0); assert.equal(sum(item.answer), 10); item.wrongs.forEach(w => assert.notEqual(sum(w), 10, `${w} also makes 10`)); }
      else { const a = nums(p.replace('10', ''))[0]!; assert.equal(Number(item.answer), 10 - a); }
    }
    assert.ok(ten.size >= 4, [...ten].join(' | '));
    for (const id of ['add_props_g1', 'add_props_g2']) {
      const kinds = new Set<string>();
      for (const item of draws(id)) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        if (has(p, 'فما ناتج')) { kinds.add('order'); assert.equal(n[0]! + n[1]!, n[2]); assert.equal(a, n[3]! + n[4]!); assert.equal(a, n[2]); }
        else if (has(p, 'أسهل طريقة')) { kinds.add('three'); assert.equal(a, n[0]! + n[1]! + n[2]!); assert.equal((n[0]! + n[2]!) % 10, 0, p); }
        else if (has(p, '= ___ +')) { kinds.add('swap'); assert.equal(a, n[1]); }
        else if (has(p, '+ 0')) { kinds.add('zero'); assert.equal(a, n[0]); }
        else { kinds.add('group'); assert.equal(a, n[2]); }
      }
      assert.equal(kinds.size, 5, `${id}: ${[...kinds]}`);
    }
    for (const id of ['related_g1', 'related_g3']) {
      const kinds = new Set<string>(), mul = id === 'related_g3';
      for (const item of draws(id)) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        if (has(p, 'الزاوية')) {
          // the drawn fact triangle: two bottom corners given and the top asked, or the top and one bottom given
          kinds.add('corner');
          assert.ok(item.visual, p);
          if (has(p, 'ما العدد في الزاوية العليا')) assert.equal(a, mul ? n[0]! * n[1]! : n[0]! + n[1]!, p);
          else { assert.ok(has(p, 'الزاوية الأخرى'), p); assert.equal(a, mul ? n[0]! / n[1]! : n[0]! - n[1]!, p); }
        }
        else if (has(p, 'مثلث الحقائق')) { kinds.add('triangle'); assert.equal(mul ? n[0]! * n[1]! : n[0]! + n[1]!, n[2]); assert.equal(n[3], n[2]); assert.equal(a, mul ? n[3]! / n[4]! : n[3]! - n[4]!); }
        else if (has(p, 'العدد المفقود')) { kinds.add('missing'); assert.equal(mul ? a * n[0]! : n[0]! - a, n[1], p); }
        else if (has(p, 'فإن') && has(p, mul ? '× ' : '+ ') && p.indexOf(mul ? '×' : '+') < p.indexOf('فإن')) { kinds.add('if1'); assert.equal((mul ? n[0]! * n[1]! : n[0]! + n[1]!), n[2]); assert.equal(a, n[1]); }
        else { kinds.add('if2'); assert.equal(a, mul ? n[1]! * n[2]! : n[1]! + n[2]!); }
      }
      assert.equal(kinds.size, 5, `${id}: ${[...kinds]}`);
    }
    const missing = new Set<string>();
    for (const item of draws('missing_number')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer), q = p.replace('أكمل جملة الطرح: ', '');
      if (has(p, 'كم كرة كانت معها')) { missing.add('story'); assert.equal(a + n[0]!, n[1], p); assert.ok(n[0]! >= 3 && n[0]! <= 10, `«كرات» needs 3–10: ${p}`); continue; }
      missing.add(has(p, '+') ? 'add' : 'sub');
      assert.equal(has(p, 'جملة الطرح'), has(p, '−'), p);
      if (/^\d+ \+ ___/.test(q)) assert.equal(n[0]! + a, n[1]); else if (/^___ \+/.test(q)) assert.equal(a + n[0]!, n[1]); else if (/^\d+ − ___/.test(q)) assert.equal(n[0]! - a, n[1]); else assert.equal(a - n[0]!, n[1]);
    }
    assert.equal(missing.size, 3);
    for (const id of ['mental_add', 'mental_sub']) {
      const kinds = new Set<string>(), add = id === 'mental_add';
      for (const item of draws(id)) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        kinds.add(has(p, 'قرشًا') ? 'money' : has(p, 'ذهنيًا') ? 'ones' : has(p, 'فكّر') ? 'nine' : 'tens');
        assert.equal(a, add ? n[0]! + n[1]! : n[0]! - n[1]!, p);
        assert.ok(a > 0 && a <= 99);
        if (has(p, 'ذهنيًا')) { assert.ok(n[1]! <= 9 && n[0]! >= 10, p); assert.equal(Math.floor(a / 10), Math.floor(n[0]! / 10), `${p}: no regrouping`); }
        if (has(p, 'قرشًا')) assert.ok(n[0]! >= 11 && n[1]! >= 20 && n[1]! % 10 === 0 && a >= 11, `«قرشًا» needs 11 or more: ${p}`);
        // «عدد من منزلتين مع عدد من منزلة واحدة»: the 9 goes with a two-digit number, never «8 + 9» (2026-11-20)
        if (has(p, 'فكّر')) assert.ok(n[0]! >= 10 && n[1] === 9, p);
      }
      assert.equal(kinds.size, 4, `${id}: ${[...kinds]}`);
    }
    for (const id of ['mental_mult_add_g2', 'mental_mult_sub_g2', 'mental_mult_add_g3', 'mental_mult_sub_g3']) {
      const kinds = new Set<string>(), add = id.includes('add'), g2 = id.endsWith('g2');
      for (const item of draws(id)) {
        const p = item.promptAr!, [x, y] = nums(p), a = Number(item.answer);
        if (has(p, 'لنحصل على')) {
          kinds.add('missing');
          assert.equal(add ? x! + a : x! - a, y, p);
        } else {
          kinds.add(has(p, 'بمقدار') ? 'more-less' : has(p, 'ذهنيًا') ? 'mental' : 'multiples');
          assert.equal(a, add ? x! + y! : x! - y!, p);
          if (!has(p, '= ___')) {
            // only one digit of the big number changes: nothing to carry or borrow
            const changed = String(x).padStart(4, '0').split('').filter((c, i) => c !== String(a).padStart(4, '0')[i]).length;
            assert.equal(changed, 1, `${p} → ${a}`);
            assert.ok(x! >= (g2 ? 100 : 1000) && x! <= (g2 ? 999 : 9999), p);
          }
        }
        const m = has(p, 'لنحصل على') ? a : y!;
        assert.ok(a > 0 && /^[1-9]0*$/.test(String(m)), `a multiple of 10, 100 or 1000: ${p}`);
        if (g2) assert.ok(Math.max(x!, y!, a) <= 999, 'Grade 2 stays within hundreds');
      }
      assert.equal(kinds.size, 4, `${id}: ${[...kinds]}`);
    }
  });

  it('equal groups, division relation, multiplication and division facts', () => {
    for (const id of ['equal_groups_a', 'equal_groups_b']) for (const item of draws(id)) {
      const p = item.promptAr!, n = nums(twoAsDigit(p)), a = Number(item.answer);
      if (has(p, 'كم قلمًا')) { assert.equal(a, n[0]! * n[1]!); assert.equal(id, 'equal_groups_a', `«تكوين المجموعات المتساوية» divides, never multiplies: ${p}`); }
      else if (has(p, 'كم قطعة')) assert.equal(a * n[1]!, n[0]); else assert.equal(a * n[1]!, n[0]);
      // Number agreement: «2 أقلام» and «25 قطع» are not Arabic (found 2026-11-13).
      assert.doesNotMatch(p, /(^|[^\d])[12] (أقلام|قطع|مجموعات)/, p);
      assert.doesNotMatch(p, /(^|[^\d])(1[1-9]|[2-9]\d) قطع(?!ة)/, p);
    }
    for (const grade of [2, 3]) {
      const kinds = new Set<string>();
      for (const item of draws('division_relation', 240, grade)) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        // Grade 2's tables are 2, 3, 4, 5 and 10: the divisor (or known factor) is one of them
        if (grade === 2) assert.ok([2, 3, 4, 5, 10].includes(has(p, 'إذا ضُرب') ? n[0]! : has(p, 'فإن') ? n[0]! : n[1]!), p);
        if (has(p, 'إذا ضُرب')) { kinds.add('factor'); assert.equal(a * n[0]!, n[1], p); }
        else if (has(p, 'فإن')) { kinds.add('if'); assert.equal(n[0]! * n[1]!, n[2]); assert.equal(a, n[1]); }
        else { kinds.add('because'); assert.equal(a * n[1]!, n[0]); }
      }
      assert.equal(kinds.size, 3, `G${grade}: ${[...kinds]}`);
    }
    const mulKinds = new Set<string>();
    const PROPS = ['خاصية التبديل', 'خاصية التجميع', 'خاصية التوزيع', 'خاصية العنصر المحايد', 'خاصية الضرب في الصفر'];
    for (const item of draws('mul_properties', 400)) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'ما الخاصية المستعملة')) {
        // read the property off the shape of the equation, and check the equation holds
        mulKinds.add('name');
        const eq = p.slice(p.indexOf(':') + 1).replace('؟', '').trim();
        const [l, r] = eq.split(' = ');
        const ev = (s: string) => s.split(' + ').reduce((t, term) => t + term.replace(/[()]/g, '').split(' × ').reduce((x, f) => x * Number(f), 1), 0);
        const want = eq.includes('+') ? 'خاصية التوزيع' : eq.includes('(') ? 'خاصية التجميع' : / × 0 = /.test(eq) ? 'خاصية الضرب في الصفر' : / × 1 = /.test(eq) ? 'خاصية العنصر المحايد' : 'خاصية التبديل';
        assert.equal(item.answer, want, p);
        if (!eq.includes('+') && eq.includes('(')) assert.equal(ev(l!.replace(/[()]/g, '')), ev(r!.replace(/[()]/g, '')), p);
        else if (eq.includes('+')) { const [x, y, z] = nums(l!); assert.equal(x! * (y! + z!), ev(r!), p); }
        else assert.equal(ev(l!), ev(r!), p);
        if (want === 'خاصية التبديل') assert.notEqual(n[0], n[1], p);
        assert.ok(item.wrongs.every(w => PROPS.includes(w)), p);
        continue;
      }
      if (has(p, 'ذهنيًا')) {
        // the product of the printed factors
        mulKinds.add(has(p, 'التوزيع') ? 'mentalDist' : 'mentalAssoc');
        assert.equal(a, n.reduce((x, y) => x * y, 1), p);
        if (has(p, 'التوزيع')) assert.ok(n[1]! > 10 && n[1]! < 20, p);
        else assert.ok(n.some(x => x === 5) && n.some(x => x % 2 === 0 && x <= 4), `a pair that makes 10 or 20: ${p}`);
        continue;
      }
      if (has(p, '× 1')) { mulKinds.add('one'); assert.equal(a, n[0]); }
      else if (has(p, '× 0')) { mulKinds.add('zero'); assert.equal(a, 0); }
      else if (has(p, ') × ')) { mulKinds.add('assoc'); assert.ok(has(p, 'التجميع')); assert.equal(a, n[2]); assert.equal(n[0]! * n[1]! * n[2]!, n[3]! * n[4]! * a); }
      else if (has(p, ' × (')) { mulKinds.add('dist'); assert.ok(has(p, 'التوزيع')); assert.equal(n[0]! * (n[1]! + n[2]!), n[3]! * n[4]! + n[5]! * a); }
      else { mulKinds.add('comm'); assert.ok(has(p, 'التبديل')); assert.equal(n[0]! * n[1]!, a * n[2]!); assert.notEqual(n[0], n[1], p); }
    }
    assert.equal(mulKinds.size, 8, `mul_properties kinds drawn: ${[...mulKinds]}`);
    const divKinds = new Set<string>();
    for (const item of draws('div_properties')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'على نفسه')) { divKinds.add('self'); assert.equal(a, n[0]! / n[0]!); }
      else if (has(p, 'أكمل')) { divKinds.add('blank'); assert.equal(n[0]! / a, n[1], p); assert.equal(n[0], n[1]); }
      else if (has(p, '÷ 1')) { divKinds.add('one'); assert.equal(a, n[0]!); }
      else { divKinds.add('zero'); assert.ok(has(p, 'ما ناتج 0')); assert.equal(a, 0 / n[1]!); }
    }
    assert.equal(divKinds.size, 4);
    const remKinds = new Set<string>();
    for (const item of draws('remainder', 300)) {
      const p = item.promptAr!, a = Number(item.answer);
      if (has(p, 'كان الخارج')) { remKinds.add('inverse'); const [d, q, r] = nums(p); assert.ok(r! < d! && r! > 0, p); assert.equal(a, d! * q! + r!); continue; }
      const [n, d] = nums(p);
      remKinds.add(has(p, 'قطع حلوى') ? 'story' : has(p, 'ما الباقي') ? 'rem' : 'quot');
      assert.equal(a, has(p, 'ما الباقي') || has(p, 'بقيت') ? n! % d! : Math.floor(n! / d!), p);
      assert.notEqual(n! % d!, 0);
      if (has(p, 'أطفال')) assert.ok(d! >= 3 && d! <= 10, `«أطفال» needs 3–10: ${p}`);
    }
    assert.equal(remKinds.size, 4);
    for (const id of ['div_no_rem', 'div_rem_2', 'div_rem_1']) {
      const kinds = new Set<string>();
      for (const item of draws(id, 300)) {
        const p = item.promptAr!, a = Number(item.answer);
        let n: number, d: number;
        if (has(p, 'ما العدد الذي')) {
          kinds.add('inverse');
          const v = nums(p); d = v[0]!; n = a;
          assert.equal(Math.floor(a / d), v[1], p);
          assert.equal(a % d, v[2] ?? 0, p);
        } else {
          [n, d] = nums(p) as [number, number];
          if (has(p, 'ما الباقي') || has(p, 'بقيت')) { kinds.add(has(p, 'بقيت') ? 'story-left' : 'rem'); assert.equal(a, n % d, p); }
          else { kinds.add(has(p, 'أخذ كل طفل') ? 'story-share' : 'quot'); assert.equal(a, Math.floor(n / d), p); }
          if (has(p, 'أطفال')) assert.ok(d >= 3, `«أطفال» needs 3–10: ${p}`);
        }
        assert.equal(n % d === 0, id === 'div_no_rem');
        assert.ok(n >= 10 && n <= 99 && d >= 2 && d <= 9, `${p}: a two-digit number by a one-digit number`);
        assert.equal(Math.floor(n / d) >= 10, id !== 'div_rem_1', `${p}: quotient digits`);
      }
      assert.equal(kinds.size, id === 'div_no_rem' ? 3 : 5, `${id}: ${[...kinds]}`);
    }
    const tm = new Set<string>();
    for (const item of draws('tens_mul_g3')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'إذا كان')) { tm.add('pattern'); assert.equal(n[0]! * n[1]!, n[2]); assert.equal(a, n[3]! * n[4]!); assert.equal(n[4], n[1]! * 10); }
      else if (has(p, 'صندوق')) { tm.add('story'); assert.equal(a, n[0]! * n[1]!); assert.ok(n[1]! >= 3 && n[0]! % 10 === 0 && n[0]! >= 20, p); }
      else { tm.add('plain'); assert.equal(a, n[0]! * n[1]!); assert.ok(n[0]! % 10 === 0 || n[1]! % 10 === 0); }
    }
    assert.equal(tm.size, 3);
    const td = new Set<string>();
    for (const item of draws('tens_div_g3')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'إذا كان')) { td.add('pattern'); assert.equal(n[0]! / n[1]!, n[2]); assert.equal(n[3], n[0]! * 10); assert.equal(a * n[4]!, n[3]); }
      else { td.add(has(p, 'صناديق') ? 'story' : 'plain'); assert.equal(a * n[1]!, n[0]); assert.equal(n[0]! % 10, 0); }
    }
    assert.equal(td.size, 3);
    const dist = new Set<string>();
    for (const item of draws('mul_distribute')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'الجزئيين')) { dist.add('partial'); assert.equal(n[0]! * n[1]!, n[2]! + a); assert.equal(n[2]! % 10, 0); }
      else if (has(p, 'أكمل')) { dist.add('blank'); assert.equal(n[0]! * n[1]!, n[0]! * n[3]! + n[0]! * a); }
      else if (has(p, 'كرسيًا')) { dist.add('story'); assert.equal(a, n[0]! * n[1]!); assert.ok(n[0]! >= 3 && n[1]! >= 11, p); }
      else { dist.add('use'); assert.equal(a, n[0]! * n[1]!); }
    }
    assert.equal(dist.size, 4);
    for (const id of ['mul_no_regroup', 'mul_regroup']) {
      const kinds = new Set<string>();
      for (const item of draws(id, 300)) {
        const p = item.promptAr!, a = Number(item.answer), [n, k] = nums(p), r = n! * k!;
        if (has(p, 'رقم الآحاد')) { kinds.add('ones'); assert.equal(a, r % 10); }
        else if (has(p, 'رقم العشرات')) { kinds.add('tens'); assert.equal(a, Math.floor(r / 10) % 10); }
        else if (has(p, 'نُعيد تجميعها')) { kinds.add('carry'); const [, , o, kk, ok] = nums(p); assert.equal(o, n! % 10); assert.equal(kk, k); assert.equal(o! * kk!, ok); assert.equal(a, Math.floor(ok! / 10)); }
        else { kinds.add(has(p, 'صناديق') ? 'story' : 'plain'); assert.equal(a, r); if (has(p, 'صناديق')) assert.ok(k! >= 3, p); }
        const carryOnes = (n! % 10) * k! >= 10, carryTens = Math.floor(n! / 10) * k! >= 10;
        if (id === 'mul_no_regroup') assert.ok(!carryOnes && !carryTens, p); else assert.ok(carryOnes, p);
      }
      assert.equal(kinds.size, id === 'mul_regroup' ? 5 : 4, `${id}: ${[...kinds]}`);
    }
    const table = new Set<string>();
    for (const item of draws('two_way_table', 300)) {
      const p = item.promptAr!, a = Number(item.answer);
      assert.doesNotMatch(p, /(^|[^\d])[12] (أولاد|بنات)/, `«أولاد» / «بنات» needs 3–10: ${p}`);
      if (has(p, 'العدد المفقود')) {
        table.add('missing');
        const m = p.match(/الأولاد: الشاي (\d+|___)، العصير (\d+|___)، المجموع (\d+)\. البنات: الشاي (\d+|___)، العصير (\d+|___)، المجموع (\d+)\./)!;
        const cells = [m[1], m[2], m[4], m[5]], hole = cells.indexOf('___'), totals = [Number(m[3]), Number(m[6])];
        assert.equal(cells.filter(c => c === '___').length, 1, p);
        assert.equal(a + Number(cells[hole ^ 1]), totals[hole >> 1], p);
        continue;
      }
      if (has(p, 'الرياضة المفضلة')) {
        table.add('compare rows');
        const m = p.match(/كرة القدم يحبها (\d+) أولاد و (\d+) بنات، والسباحة يحبها (\d+) أولاد و (\d+) بنات\. بكم يزيد عدد محبي (كرة القدم|السباحة)/)!;
        const foot = Number(m[1]) + Number(m[2]), swim = Number(m[3]) + Number(m[4]);
        assert.equal(a, m[5] === 'كرة القدم' ? foot - swim : swim - foot, p); assert.ok(a > 0, p);
        continue;
      }
      table.add('totals');
      const [bt, bj, gt, gj] = nums(p.split('.')[0]!);
      assert.equal(a, has(p, 'كم ولدًا') ? bt! + bj! : has(p, 'كم بنتًا') ? gt! + gj! : has(p, 'يحبون العصير؟') ? bj! + gj! : bt! + bj! + gt! + gj!);
    }
    assert.equal(table.size, 3, [...table].join(', '));
  });
});

describe('shapes, fractions, patterns: answers recomputed', () => {
  it('solids, plane shapes, patterns', () => {
    const SOLID: Record<string, string> = {
      'البرتقالة': 'كرة', 'حبة الكرز': 'كرة', 'حجر النرد': 'مكعب', 'صندوق الهدايا المربع': 'مكعب',
      'علبة المعلبات': 'أسطوانة', 'الطبل': 'أسطوانة', 'علبة الحليب المعدنية': 'أسطوانة', 'قبعة الحفلات المدببة': 'مخروط', 'قمع المثلجات': 'مخروط',
      'قمع المرور': 'مخروط', 'علبة الأحذية': 'متوازي مستطيلات', 'الكتاب': 'متوازي مستطيلات', 'علبة المناديل': 'متوازي مستطيلات',
    };
    const solidKinds = new Set<string>();
    for (const item of draws('solid_names')) {
      if (has(item.promptAr!, 'أي هذه الأشياء')) {
        // the other way round: the answer is the one thing that looks like the named solid
        solidKinds.add('thing');
        assert.equal(SOLID[item.answer], item.eq, item.promptAr);
        for (const w of item.wrongs) assert.notEqual(SOLID[w], item.eq, `${item.promptAr}: ${w}`);
        assert.equal(new Set(item.wrongs.map(w => SOLID[w])).size, 3, item.promptAr);
      } else { solidKinds.add('solid'); assert.equal(item.answer, SOLID[item.eq], item.promptAr); }
      // the thing never names its own solid («مكعب الثلج» → مكعب)
      for (const [thing, solid] of Object.entries(SOLID)) assert.ok(!thing.includes(solid), thing);
    }
    assert.equal(solidKinds.size, 2);
    const SIDES: Record<string, number> = { 'المثلث': 3, 'المربع': 4, 'المستطيل': 4, 'الخماسي المنتظم': 5, 'السداسي المنتظم': 6, 'الدائرة': 0 };
    for (const item of draws('plane_sides_g1')) assert.doesNotMatch(`${item.promptAr} ${item.answer} ${item.wrongs.join(' ')}`, /الخماسي|السداسي/, 'not a Grade 1 shape');
    const LOOKS: Record<string, string> = {
      'باب الصف': 'المستطيل', 'السبورة': 'المستطيل', 'الدفتر': 'المستطيل', 'ساعة الحائط': 'الدائرة', 'عجلة الدراجة': 'الدائرة', 'الصحن': 'الدائرة',
      'قطعة البيتزا': 'المثلث', 'شماعة الملابس': 'المثلث', 'إشارة التحذير المرورية': 'المثلث', 'لوحة الشطرنج': 'المربع', 'وجه حجر النرد': 'المربع',
    };
    const g1Plane = { plane_shapes: new Set<string>(), plane_sides_g1: new Set<string>() } as Record<string, Set<string>>;
    for (const id of ['plane_shapes', 'plane_sides_g1', 'plane_sides_g2']) for (const item of draws(id)) {
      const p = item.promptAr!;
      g1Plane[id]?.add(item.promptAr!);
      if (has(p, 'يشبه')) {
        assert.equal(item.answer, LOOKS[item.eq], p);
        // the thing must not carry its shape's name: «قطعة الجبنة المثلثة» gave «المثلث» away (2026-11-20)
        assert.ok(!item.eq.includes(item.answer.slice(2, 5)), `${item.eq} names its shape: ${p}`);
        continue;
      }
      if (has(p, 'معًا')) {
        // the sides of two Grade 1 shapes together
        // «للمربع وللمستطيل»: find the two shapes by their names without the article
        const two = ['المثلث', 'المربع', 'المستطيل'].filter(s => p.includes(s.slice(2)));
        assert.equal(two.length, 2, p);
        assert.equal(Number(item.answer), SIDES[two[0]!]! + SIDES[two[1]!]!, p);
        continue;
      }
      if (has(p, 'أضلاع أكثر')) { assert.ok(['المربع', 'المستطيل'].includes(item.answer) && p.includes(item.answer) && p.includes('المثلث'), p); continue; }
      if (has(p, 'متساوية في الطول')) { assert.equal(item.answer, 'المربع', p); continue; }
      if (SIDES[item.eq] !== undefined) assert.equal(Number(item.answer), SIDES[item.eq]);
      else { const c = Number(item.eq); assert.equal(SIDES[item.answer], c); assert.notEqual(c, 4, 'a count of 4 is ambiguous'); item.wrongs.forEach(w => assert.notEqual(SIDES[w], c, `${w} also has ${c}`)); }
    }
    for (const item of draws('plane_sides_g1')) {
      if (has(item.promptAr!, 'ليس له')) assert.equal(item.answer, 'الدائرة');
    }
    for (const item of draws('solid_parts')) {
      const T: Record<string, [number, number, number]> = { 'المكعب': [6, 12, 8], 'متوازي المستطيلات': [6, 12, 8], 'المنشور الثلاثي': [5, 9, 6], 'الهرم الرباعي': [5, 8, 5], 'الهرم الثلاثي': [4, 6, 4] };
      const [f, e, v] = T[item.eq]!;
      assert.equal(f - e + v, 2, 'Euler');
      assert.equal(Number(item.answer), has(item.promptAr!, 'وجهًا') ? f : has(item.promptAr!, 'حرفًا') ? e : v);
    }
    const N: Record<string, string> = { '◯': 'دائرة', '△': 'مثلث', '□': 'مربع', '◇': 'معين' };
    const period = (seq: string[]) => { let len = 1; while (!seq.every((s, i) => s === seq[i % len])) len++; return len; };
    const geo = new Set<string>();
    for (const item of draws('geo_pattern', 300)) {
      const p = item.promptAr!, a = item.answer;
      if (has(p, 'الأعواد')) {
        const m = p.match(/الشكل 1 فيه (\d+) أعواد والشكل 2 فيه (\d+) والشكل 3 فيه (\d+)\./)!, [t1, t2, t3] = [m[1], m[2], m[3]].map(Number), d = t2! - t1!, last = nums(p).slice(-1)[0]!;
        assert.equal(t3! - t2!, d);
        assert.ok(t1! >= 3, `«أعواد» after ${t1}`);
        if (has(p, 'بكم عودًا يزيد')) { geo.add('sticks-step'); assert.equal(Number(a), d); }
        else if (has(p, 'ما رقم الشكل')) { geo.add('sticks-which'); assert.equal(t1! + (Number(a) - 1) * d, last, p); }
        else { geo.add('sticks-count'); assert.equal(Number(a), t1! + (last - 1) * d, p); }
        continue;
      }
      if (has(p, 'جدول المدخلات')) {
        geo.add('table gap');
        const cells = [...p.matchAll(/(\d+) ← (\d+|___)/g)].map(m => [Number(m[1]), m[2]!] as const);
        assert.deepEqual(cells.map(c => c[0]), [1, 2, 3, 4, 5], p);
        const known = cells.filter(c => c[1] !== '___').map(c => [c[0], Number(c[1])] as const), hole = cells.find(c => c[1] === '___')![0];
        const step = (known[known.length - 1]![1] - known[0]![1]) / (known[known.length - 1]![0] - known[0]![0]);
        known.forEach(([i, v]) => assert.equal(v, known[0]![1] + (i - known[0]![0]) * step, p));
        assert.equal(Number(a), known[0]![1] + (hole - known[0]![0]) * step, p);
        continue;
      }
      if (has(p, 'نمط من المربعات')) { geo.add('squares'); const m = nums(p).slice(-1)[0]!; assert.equal(Number(a), m * m, p); continue; }
      if (has(p, 'وحدة النمط')) { geo.add('unit'); const seq = p.slice(p.indexOf(':') + 1, p.indexOf('؟')).trim().split(' '); assert.equal(Number(a), period(seq), p); continue; }
      const seq = item.eq.split(' '), len = period(seq);
      if (has(p, 'الشكل رقم')) { geo.add('position'); const pos = nums(p)[0]!; assert.ok(pos > seq.length, p); assert.equal(a, N[seq[(pos - 1) % len]!], p); continue; }
      geo.add('next');
      assert.equal(a, N[seq[seq.length % len]!], p);
    }
    assert.equal(geo.size, 8, [...geo].join(', '));
  });

  it('half, quarter, parts, fractions of a set, unit fractions, fractions of a whole', () => {
    for (const id of ['half', 'quarter']) {
      const kinds = new Set<string>(), d = id === 'half' ? 2 : 4;
      for (const item of draws(id)) {
        const p = item.promptAr!, n = nums(p)[0]!, a = Number(item.answer);
        if (has(p, 'في الكل الواحد')) { kinds.add('whole'); assert.equal(a, d); }
        else if (has(p, 'ماذا يسمّى كل جزء')) { kinds.add('name'); assert.equal(item.answer, id === 'half' ? 'نصف' : 'ربع', p); assert.ok(has(p, id === 'half' ? 'جزأين' : '4 أجزاء'), p); }
        else if (has(p, 'وأُكل منها')) { kinds.add('left'); assert.equal(a, d - 1, p); }
        else if (has(p, 'كم ربعًا في النصف')) { kinds.add('in a half'); assert.equal(id, 'quarter', p); assert.equal(a, 2); }
        else if (has(p, 'ما العدد الذي')) assert.fail(`multiplication in a Grade 1 fractions lesson: ${p}`);
        else if (has(p, 'أعطى')) { kinds.add('share'); assert.equal(a * d, n); assert.ok(n >= 3 && n <= 10, `«كرات» needs 3–10: ${p}`); }
        else { kinds.add('part'); assert.equal(a * d, n); }
      }
      assert.equal(kinds.size, id === 'half' ? 5 : 6, `${id}: ${[...kinds]}`);
    }
    const NAMES: Record<number, string> = { 2: 'نصف', 3: 'ثلث', 4: 'ربع' };
    const parts = new Set<string>();
    /** «جزأين متطابقين» is 2, «3 أجزاء متطابقة» is 3. */
    const cut = (s: string) => (s.startsWith('جزأين متطابقين') ? 2 : Number(s.match(/^(\d+) أجزاء متطابقة/)![1]));
    for (const item of draws('equal_parts', 400)) {
      const p = item.promptAr!, n = nums(p);
      assert.doesNotMatch(`${p} ${item.answer} ${item.wrongs.join(' ')}`, /ثلث/, `the Grade 1 unit teaches no third: ${p}`);
      assert.ok(!/ 2 أجزاء/.test(p), p);
      if (has(p, 'أيّ الجزأين')) {
        parts.add('compare');
        const d1 = cut(p.split('الأولى إلى ')[1]!), d2 = cut(p.split('الثانية إلى ')[1]!);
        const [n1, n2] = p.match(/: ال(\S+) أم ال(\S+)؟/)!.slice(1);
        assert.deepEqual([n1, n2], [NAMES[d1], NAMES[d2]], p);
        // fewer parts, bigger parts
        const bigger = d1 < d2 ? n1 : n2, smaller = d1 < d2 ? n2 : n1;
        assert.equal(item.answer, `ال${has(p, 'أكبر') ? bigger : smaller}`, p);
        continue;
      }
      if (has(p, 'كم جزءًا فيها')) {
        parts.add('whole from part');
        const name = p.match(/كل جزء منها (\S+) /)![1]!;
        assert.equal(Number(item.answer), Number(Object.keys(NAMES).find(k => NAMES[Number(k)] === name)), p);
        continue;
      }
      const d = cut(p.split(' إلى ')[1]!);
      if (has(p, 'كم جزءًا بقي')) {
        parts.add('left');
        const e = has(p, 'جزء واحد') ? 1 : has(p, 'جزآن') ? 2 : Number(p.match(/منها (\d+) أجزاء/)![1]);
        assert.equal(Number(item.answer), d - e, p);
        assert.ok(e >= 1 && e < d, p);
      } else if (has(p, 'مكعبًا')) { parts.add('share'); assert.equal(Number(item.answer) * d, n[0]); }
      else { parts.add('name'); assert.equal(item.answer, NAMES[d]); }
    }
    assert.equal(parts.size, 5, [...parts].join(', '));
    const set1 = new Set<string>();
    const BALLS: Record<string, number> = { 'كرة واحدة': 1, 'كرتان': 2, 'كرة حمراء واحدة': 1, 'كرتان حمراوان': 2 };
    const ballCount = (s: string) => BALLS[s] ?? Number(s.match(/^(\d+) /)![1]);
    for (const item of draws('fraction_of_set_g1')) {
      const p = item.promptAr!, d = has(p, 'نصف') ? 2 : 4;
      assert.doesNotMatch(p, /ثلث/, p);
      assert.doesNotMatch(p, /(1[1-9]|[2-9]\d) كرات/, p);
      if (has(p, 'أخذ سامي')) { set1.add('left'); const n = nums(p)[0]!; assert.equal(Number(item.answer), n - n / d, p); continue; }
      if (has(p, 'ما الجزء')) {
        set1.add('name');
        const m = p.match(/في مجموعة (\d+) \S+، منها (.+?)\./)!, whole = Number(m[1]), part = ballCount(m[2]!);
        const NAME: Record<number, string> = { 2: 'النصف', 3: 'الثلث', 4: 'الربع' };
        assert.equal(whole % part, 0, p); assert.equal(item.answer, NAME[whole / part], p);
        continue;
      }
      set1.add('part');
      const n = nums(p)[0]!; assert.equal(Number(item.answer) * d, n);
    }
    assert.equal(set1.size, 3, [...set1].join(', '));
    const set3 = new Set<string>();
    for (const item of draws('fraction_of_set_g3', 300)) {
      const p = item.promptAr!, n = nums(p);
      if (has(p, 'في كيس')) {
        set3.add('bag');
        const m = p.match(/في كيس (.+?) و ?(كرة زرقاء واحدة|كرتان زرقاوان|\d+ كرات زرقاء)\./)!;
        const count = (x: string) => (/واحدة/.test(x) ? 1 : /^كرتان/.test(x) ? 2 : Number(x.match(/\d+/)![0]));
        const red = count(m[1]!), blue = count(m[2]!), top = has(p, 'الحمراء من') ? red : blue;
        assert.equal(item.answer, `${top}/${red + blue}`, p); assert.equal(gcd(top, red + blue), 1, p);
        item.wrongs.filter(w => /^\d+\/\d+$/.test(w)).forEach(w => assert.notEqual(frac(w), top / (red + blue), w));
        continue;
      }
      if (/^في مجموعة \d+ (كرات|كرةً)، \d+\/\d+ منها حمراء/.test(p)) {
        // n balls, a/d of them red: a·n/d, a whole number
        set3.add('of'); assert.equal(Number(item.answer), (n[0]! * n[1]!) / n[2]!, p); assert.ok(Number.isInteger(Number(item.answer)), p);
        assert.ok(n[0]! >= 4, p); continue;
      }
      const c = n[0]!, k = n[1] ?? (has(p, 'طالب واحد منهم') ? 1 : has(p, 'طالبان منهم') ? 2 : NaN), top = has(p, 'لا يلبسون') ? c - k : k;
      set3.add(has(p, 'لا يلبسون') ? 'without' : 'with');
      assert.ok(c >= 3 && c <= 10, `«طلاب» needs 3–10: ${p}`);
      assert.equal(item.answer, `${top}/${c}`, p); assert.equal(gcd(top, c), 1);
    }
    assert.equal(set3.size, 4, [...set3].join(', '));
    const unit = new Set<string>();
    for (const item of draws('unit_fraction')) {
      const p = item.promptAr!, n = nums(p);
      if (has(p, 'أكبر')) { unit.add('compare'); assert.equal(item.answer, `1/${Math.min(n[1]!, n[3]!)}`); }
      else if (has(p, 'إلى كم جزءًا')) { unit.add('parts'); assert.equal(Number(item.answer), n[1]); assert.equal(n[0], 1); }
      else { unit.add(has(p, 'كعكة') ? 'cake' : 'name'); assert.equal(item.answer, `1/${n[0]}`); assert.ok(n[0]! >= 3, `«أجزاء» needs 3 or more: ${p}`); }
    }
    assert.equal(unit.size, 4);
    const unitSet = new Set<string>();
    for (const item of draws('unit_fraction_set')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'المجموعة كلها')) { unitSet.add('whole'); assert.equal(n[0], 1); assert.equal(a, n[1]! * n[2]!); assert.ok(n[2]! >= 3 && n[2]! <= 10, p); }
      else if (has(p, 'تفاحة')) { unitSet.add('apples'); assert.equal(n[1], 1); assert.equal(a * n[2]!, n[0]); assert.ok(n[0]! >= 11, `«تفاحة» needs 11 or more: ${p}`); }
      else { unitSet.add('of'); assert.equal(a * n[1]!, n[2]); }
    }
    assert.equal(unitSet.size, 3);
    const whole = new Set<string>();
    for (const item of draws('fraction_of_whole')) {
      const p = item.promptAr!, n = nums(p);
      if (has(p, 'ما مقام')) { whole.add('denominator'); assert.equal(Number(item.answer), n[1]); continue; }
      if (has(p, 'كم جزءًا لُوّن')) { whole.add('numerator'); assert.equal(Number(item.answer), n[0]); continue; }
      // one and two coloured parts are words («جزء واحد», «جزآن»), never «لُوّن 1 منها»
      assert.doesNotMatch(p, /لُوّن [12] منها/, p);
      const [d, k] = [n[0]!, n[1] ?? (has(p, 'لُوّن جزء واحد') ? 1 : has(p, 'لُوّن جزآن') ? 2 : NaN)], top = has(p, 'غير الملوّن') ? d - k : k;
      whole.add(has(p, 'غير الملوّن') ? 'uncoloured' : 'coloured');
      assert.equal(item.answer, `${top}/${d}`); assert.equal(gcd(top, d), 1);
    }
    assert.equal(whole.size, 4);
    const line = new Set<string>();
    for (const item of draws('fraction_number_line')) {
      const p = item.promptAr!, n = nums(p);
      assert.deepEqual(n.slice(0, 2), [0, 1]);
      if (has(p, 'كم جزءًا نعدّ')) { line.add('count'); assert.equal(Number(item.answer), n[3]); assert.equal(n[4], n[2]); }
      else if (has(p, 'مباشرة بعد')) { line.add('next'); assert.equal(item.answer, `${n[3]! + 1}/${n[2]}`); assert.equal(n[4], n[2]); assert.equal(gcd(n[3]! + 1, n[2]!), 1); assert.ok(n[3]! + 1 < n[2]!); }
      else { line.add('mark'); const [d, k] = [n[2]!, n[3]!]; assert.equal(item.answer, `${k}/${d}`); assert.equal(gcd(k, d), 1); }
    }
    assert.equal(line.size, 3);
    const one = new Set<string>();
    for (const item of draws('fraction_equals_one')) {
      const p = item.promptAr!;
      if (has(p, 'أي الكسور')) {
        one.add('which');
        const list = p.slice(p.indexOf(':') + 1, p.indexOf('؟')).split('،').map(x => x.trim());
        assert.equal(list.filter(f => frac(f) === 1).length, 1, p);
        assert.ok(list.includes(item.answer) && frac(item.answer) === 1);
        item.wrongs.forEach(w => assert.notEqual(frac(w), 1, `${w} equals 1`));
      } else { one.add(has(p, 'شريط') ? 'strip' : 'blank'); assert.equal(Number(item.answer), nums(p).slice(-1)[0], p); }
    }
    assert.equal(one.size, 3);
    const nl2 = new Set<string>();
    for (const item of draws('number_line_g2')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'منتصف')) { nl2.add('half'); assert.equal(a, (n[0]! + n[1]!) / 2); }
      else if (has(p, 'أقسام متساوية')) { nl2.add('marks'); assert.equal(n[1], n[0]! + 100); assert.equal(a, n[0]! + ((n[1]! - n[0]!) / n[2]!) * n[3]!, p); }
      else if (has(p, 'مئتين')) { nl2.add('hundreds'); const [lo, hi] = nums(item.answer); assert.ok(lo! <= n[0]! && n[0]! < hi! && hi! - lo! === 100 && lo! % 100 === 0, p); }
      else { nl2.add('jumps'); assert.equal(a, n[0]! + n[1]! * n[2]!, p); assert.ok(n[1]! >= 3, `«قفزات» after ${n[1]}`); }
    }
    assert.equal(nl2.size, 4);
  });

  it('angles, lines, patterns and tables', () => {
    const PT: Record<string, number> = { 'القطعة المستقيمة': 2, 'الشعاع': 1, 'المستقيم': 0 };
    const plr = new Set<string>();
    const NAMED: Array<[RegExp, string]> = [[/له نقطتا نهاية/, 'قطعة مستقيمة'], [/نقطة بداية واحدة.*اتجاه واحد/, 'شعاع'], [/في الاتجاهين/, 'مستقيم'], [/ليس له طول/, 'نقطة']];
    const COUNTS: Array<[RegExp, number]> = [[/^قطعة مستقيمة واحدة$|^شعاع واحد$|^مستقيم واحد$/, 1], [/^قطعتان مستقيمتان$|^شعاعان$|^مستقيمان$/, 2], [/^(\d+) /, -1]];
    const howMany = (x: string) => { for (const [re, v] of COUNTS) { const m = x.match(re); if (m) return v > 0 ? v : Number(m[1]); } return assert.fail(x); };
    for (const item of draws('point_line_ray', 300)) {
      const p = item.promptAr!;
      if (has(p, 'ماذا يسمّى')) { plr.add('name'); const hit = NAMED.filter(([re]) => re.test(p)); assert.equal(hit.length, 1, p); assert.equal(item.answer, hit[0]![1], p); continue; }
      if (has(p, 'في الرسم كله')) {
        plr.add('drawing');
        const list = p.slice('في رسم '.length, p.indexOf('، ولا')).split(/ و ?(?=\d|قطع|شعاع|مستقيم)/);
        let ends = 0;
        for (const part of list) { const n = howMany(part.trim()); ends += /قطع/.test(part) ? 2 * n : /شعاع|أشعة/.test(part) ? n : 0; }
        assert.equal(Number(item.answer), ends, p);
        continue;
      }
      plr.add('endpoints');
      assert.equal(Number(item.answer), PT[item.eq]);
    }
    assert.equal(plr.size, 3, [...plr].join(', '));
    // Grade 3 compares an angle with a right angle; degrees come in Grade 4, so none is printed
    const kindOf = (a: number) => (a < 90 ? 'حادة' : a === 90 ? 'قائمة' : 'منفرجة');
    const BY_DESC: Array<[RegExp, string]> = [
      [/أصغر من الزاوية القائمة/, 'حادة'], [/ركن الورقة|ركن صفحة|أرض الغرفة|ركن السبورة/, 'قائمة'],
      [/أكبر من الزاوية القائمة|يميل إلى الخلف/, 'منفرجة'], [/بيتزا|مفتوح قليلًا/, 'حادة'],
    ];
    const COUNT: Array<[RegExp, number]> = [[/المثلث/, 3], [/المستطيل/, 4], [/المربع/, 4], [/الخماسي/, 5]];
    const angles = new Set<string>();
    for (const item of draws('angle_kind_g3', 300)) {
      const p = item.promptAr!;
      assert.doesNotMatch(p + item.answer + item.wrongs.join(' '), /°|درجة/, p);
      if (has(p, 'عقربي الساعة')) {
        angles.add('clock');
        const h = Number(p.match(/(\d+):00/)![1]), between = h * 30, small = Math.min(between, 360 - between);
        assert.notEqual(small, 180, p); assert.equal(item.answer, kindOf(small), p);
        continue;
      }
      if (has(p, 'كم زاوية')) {
        angles.add('count');
        const hit = COUNT.filter(([re]) => re.test(p)); assert.equal(hit.length, 1, p);
        assert.equal(Number(item.answer), hit[0]![1], p);
        continue;
      }
      angles.add(has(p, 'ما نوعها') ? 'compare' : 'thing');
      const hit = BY_DESC.filter(([re]) => re.test(p)); assert.equal(hit.length, 1, p);
      assert.equal(item.answer, hit[0]![1], p);
    }
    assert.equal(angles.size, 4, [...angles].join(', '));
    const REL: Array<[string, string]> = [['لا يلتقيان', 'متوازيان'], ['زاوية التقاطع بينهما قائمة', 'متعامدان'], ['ليست قائمة', 'متقاطعان']];
    const THINGS: Record<string, string> = { 'قضيبا سكة القطار': 'متوازيان', 'الحافتان الطويلتان للمسطرة': 'متوازيان', 'حافتان متجاورتان لصفحة الكتاب': 'متعامدان', 'خطّا إشارة الجمع (+)': 'متعامدان', 'شفرتا المقص وهو مفتوح قليلًا': 'متقاطعان' };
    for (const id of ['lines_g3', 'lines_g4']) {
      const kinds = new Set<string>();
      for (const item of draws(id)) {
        const p = item.promptAr!;
        if (has(p, 'هل هما')) { kinds.add('thing'); assert.equal(item.answer, THINGS[p.slice(0, p.indexOf(':'))], p); continue; }
        if (has(p, 'حول نقطة التقاطع')) {
          kinds.add('angles');
          // four angles at the crossing: right ones only when perpendicular, else two acute and two obtuse
          const perp = has(p, 'مستقيمان متعامدان'), ask = p.match(/كم زاوية (\S+)/)![1]!;
          const four = perp ? ['قائمة', 'قائمة', 'قائمة', 'قائمة'] : ['حادة', 'منفرجة', 'حادة', 'منفرجة'];
          assert.equal(Number(item.answer), four.filter(x => x === ask).length, p);
          continue;
        }
        kinds.add('describe');
        assert.equal(item.answer, REL.find(([k]) => p.includes(k))![1]);
      }
      assert.equal(kinds.size, 3, `${id}: ${[...kinds]}`);
    }
    for (const item of draws('angle_measure', 300)) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer.replace('°', ''));
      // the protractor kinds (since 2026-11-21) recompute their keys in grade4SecondPass.test.ts
      if (has(p, 'المنقلة')) continue;
      if (has(p, 'متجاورتان')) assert.equal(a, n[0]! + n[1]!); else if (has(p, 'على مستقيم')) assert.equal(a, 180 - n[0]!); else if (has(p, 'تتمم')) assert.equal(a, 90 - n[0]!); else assert.equal(a, n[0]! - n[1]!);
      assert.ok(a > 0);
    }
    const pat = new Set<string>();
    for (const item of draws('number_patterns_g4', 300)) {
      const p = item.promptAr!;
      if (has(p, 'العدد المفقود')) {
        pat.add('missing');
        const [s0, s1, s3] = nums(p), d = s1! - s0!;
        assert.equal(Number(item.answer), s1! + d, p); assert.equal(s3! - Number(item.answer), d, p);
        continue;
      }
      if (has(p, 'وقاعدته')) {
        pat.add('rule given');
        const [first, d] = nums(p), sign = has(p, '«أضف') ? 1 : -1;
        assert.ok(has(p, '«أضف') || has(p, '«اطرح'), p);
        assert.equal(Number(item.answer), first! + sign * 4 * d!, p); assert.ok(Number(item.answer) > 0, p);
        continue;
      }
      pat.add(has(p, 'قاعدة') ? 'rule' : 'next');
      const s = nums(p.slice(p.indexOf(':'))).slice(0, 4);
      const d = s[1]! - s[0]!, up = d > 0, rule = `${up ? '+' : '−'}${Math.abs(d)}`;
      const seqDiffs = [s[1]! - s[0]!, s[2]! - s[1]!, s[3]! - s[2]!];
      assert.ok(seqDiffs.every(x => x === d) || (!up && seqDiffs.every(x => x === seqDiffs[0])), p);
      if (has(p, 'قاعدة')) assert.equal(item.answer, rule); else assert.equal(Number(item.answer), s[3]! + (seqDiffs[0] ?? 0));
      assert.ok(s.every(v => v > 0) && Number(item.answer.replace(/[^\d]/g, '') || 1) > 0);
    }
    assert.equal(pat.size, 4);
    const io = new Set<string>();
    for (const item of draws('input_output', 300)) {
      const p = item.promptAr!, n = nums(p);
      if (has(p, 'ما المدخل')) {
        const [, op, c] = p.match(/«(ضرب في|جمع) (\d+)»/)!, y = n[n.length - 1]!, x = Number(item.answer);
        io.add(`back ${op}`);
        assert.equal(op === 'جمع' ? x + Number(c) : x * Number(c), y, p);
        continue;
      }
      io.add(has(p, 'ما المخرج') ? 'output' : 'rule');
      const pairs = [...p.matchAll(/المدخل (\d+) ← المخرج (\d+)/g)].map(m => [Number(m[1]), Number(m[2])] as const);
      const mulC = pairs.every(([x, y]) => y % x === 0 && y / x === pairs[0]![1] / pairs[0]![0]) && pairs[0]![1] / pairs[0]![0] !== 1;
      const addC = pairs.every(([x, y]) => y - x === pairs[0]![1] - pairs[0]![0]);
      if (has(p, 'ما المخرج')) { const q = Number(p.match(/المدخل يكون? (\d+)|المدخل (\d+)\؟/)?.[0] ? nums(p.slice(p.indexOf('عندما')))[0] : n[n.length - 1]); const f = addC && !(mulC && pairs[0]![0] === 2 && pairs[0]![1] === 4) ? (x: number) => x + (pairs[0]![1] - pairs[0]![0]) : (x: number) => x * (pairs[0]![1] / pairs[0]![0]); assert.equal(Number(item.answer), f(q), p); }
      else { const c = mulC ? pairs[0]![1] / pairs[0]![0] : pairs[0]![1] - pairs[0]![0]; assert.equal(item.answer, mulC ? `ضرب في ${c}` : `جمع ${c}`, p); }
    }
    assert.equal(io.size, 4, [...io].join(', '));
  });
});

describe('money, time and measurement: answers recomputed', () => {
  it('decimal money, coins, dinars, banknotes', () => {
    for (const item of draws('decimal_money', 300)) {
      const p = item.promptAr!, d = p.match(/\d+\.\d+|\d+(?= (?:دينار|دنانير))/g)!.map(Number), a = Number(item.answer);
      if (has(p, 'كم دينارًا دفع')) assert.ok(Math.abs(a - (d[0]! + d[1]!)) < 1e-9, p);
      else if (has(p, 'يستردّ')) { assert.ok(Math.abs(a - (d[0]! - d[1]!)) < 1e-9 && a > 0, p); assert.doesNotMatch(p, /(^|[^.\d])([3-9]|10) دينارًا/, p); }
      else assert.equal(a, Math.max(d[0]!, d[1]!), p);
    }
    for (const id of ['coins_a', 'coins_b', 'coins_c']) for (const item of draws(id)) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'أكبر قيمة')) { const v = (w: string) => (w === 'قرش واحد' ? 1 : Number(w.match(/\d+/)![0])); assert.equal(v(item.answer), Math.max(...n.length ? n : [1], has(p, 'قرش واحد') ? 1 : 0), p); continue; }
      if (has(p, 'أكمل:')) { assert.equal(a, n[0]! - n[1]! - n[2]!, p); assert.ok(a > 0, p); continue; }
      if (has(p, 'ينقصها')) { assert.equal(a, n[0]! - n[1]!, p); assert.ok(a > 0, p); continue; }
      if (has(p, 'دفع سامي')) { assert.equal(a * n[1]!, n[0], p); continue; }
      if (has(p, 'تساوي قطعة واحدة')) assert.equal(a * n[0]!, n[1], p);
      else if (has(p, 'كم قرشًا بقي')) { assert.equal(a, n[0]! - n[1]!, p); assert.ok(a > 0, p); }
      else if (has(p, 'كم قطعة')) assert.equal(a * n[0]!, n[1]); else if (has(p, 'و ') && n.length === 4) assert.equal(a, n[0]! * n[1]! + n[2]! * n[3]!); else assert.equal(a, n[0]! * n[1]!);
      // «2 قطع» is a dual («قطعتان») and «10 قرشًا» is «10 قروش» (Grade 1 audit, 2026-11-13).
      assert.doesNotMatch(p, /(^|[^\d])[12] قطع/, p);
      assert.doesNotMatch(p, /(^|[^\d])([3-9]|10) قرشًا/, p);
    }
    const din = new Set<string>();
    for (const item of draws('dinar', 300)) {
      const p = item.promptAr!, a = Number(item.answer);
      const words = (w: string) => (w === 'دينار واحد' ? 1 : w === 'ديناران' || w === 'دينارين' ? 2 : Number(w.match(/\d+/)![0]));
      assert.ok(has(p, 'الدينار الواحد = 100 قرش'), p);
      assert.doesNotMatch(p, /في ديناران/, p); // genitive after a preposition: «في دينارين»
      if (has(p, 'يعيد لها')) { din.add('change'); const price = Number(p.match(/بـ (\d+) قرشًا/)![1]); assert.ok(price >= 11, p); assert.equal(a + price, 100, p); continue; }
      if (has(p, 'ينقصه')) {
        din.add('short');
        const price = words(p.match(/ثمن لعبة (.+?)،/)![1]!), m = p.match(/ومع رامي (\d+) (قرشًا|قروش|قرش)\./)!, have = Number(m[1]);
        assert.equal(m[2], have % 100 >= 3 && have % 100 <= 10 ? 'قروش' : have % 100 <= 2 ? 'قرش' : 'قرشًا', p);
        assert.equal(a + have, price * 100, p); assert.ok(a > 0, p);
        continue;
      }
      din.add('convert');
      if (has(p, 'كم قرشًا')) assert.equal(a, words(p.match(/في (.+?)؟/)![1]!) * 100); else assert.equal(a * 100, Number(p.match(/في (\d+) قرش/)![1]));
    }
    assert.equal(din.size, 3, [...din].join(', '));
    for (const item of draws('banknotes', 300)) {
      const p = item.promptAr!, a = Number(item.answer);
      const money = (s: string) => (s.includes('دينار واحد') ? 1 : s.includes('ديناران') ? 2 : Number(s.match(/\d+/)![0]));
      assert.doesNotMatch(p, /(^|[^\d])[12] أوراق/, p); // two notes is «ورقتان», so counts start at 3
      if (has(p, 'كم ورقة')) { const f = money(p.match(/فئة (.+?) تلزم/)![1]!), t = money(p.match(/لدفع (.+?)؟/)![1]!); assert.equal(a * f, t); }
      else if (has(p, 'و ') && has(p, 'أوراق من فئة') && p.split('فئة').length === 3) { const m = p.match(/(\d+) أوراق من فئة (.+?) و (\d+) أوراق من فئة (.+?)\./)!; assert.equal(a, Number(m[1]) * money(m[2]!) + Number(m[3]) * money(m[4]!)); }
      else { const m = p.match(/في (\d+) أوراق نقدية من فئة (.+?)؟/)!; assert.equal(a, Number(m[1]) * money(m[2]!)); }
    }
  });

  it('days, months, clock times, calendar', () => {
    const days = new Set<string>();
    for (const item of draws('week_days', 300)) {
      const p = item.promptAr!, i = DAYS.findIndex(d => p.includes(` يوم ${d}`));
      days.add(has(p, 'ترتيب') ? 'place' : has(p, 'أمس') ? 'two steps' : has(p, 'كم يومًا') ? 'count' : 'next');
      if (has(p, 'ترتيب')) { assert.equal(item.answer, ORD[i], p); continue; }
      if (has(p, 'إذا كان أمس')) { assert.equal(item.answer, DAYS[(i + 2) % 7], p); continue; }
      if (has(p, 'إذا كان غدًا')) { assert.equal(item.answer, DAYS[(i + 5) % 7], p); continue; }
      if (has(p, 'كم يومًا')) assert.equal(item.answer, '7'); else { assert.equal(item.answer, DAYS[(i + (has(p, 'بعد') ? 1 : 6)) % 7]); assert.doesNotMatch(p, /يبدأ بالأحد/, p); }
    }
    const mins = (s: string) => { const [h, m] = s.split(':').map(Number); return (h! % 12) * 60 + m!; };
    assert.equal(days.size, 4, [...days].join(', '));
    const SAID = ['الواحدة', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة'];
    const full = new Set<string>();
    for (const item of draws('hour_full')) {
      const p = item.promptAr!;
      if (has(p, 'عقرب الدقائق عند العدد 12')) { full.add('hands'); const h = Number(p.match(/عقرب الساعات عند العدد (\d+)/)![1]); assert.equal(item.answer, `${h}:00`, p); continue; }
      assert.doesNotMatch(p, /كم ساعة|بعد .*ساع/, `elapsed time in a reading-the-clock lesson: ${p}`);
      if (has(p, 'ساعة رقمية الوقت')) { full.add('say'); const h = Number(p.match(/(\d+):00/)![1]); assert.equal(item.answer, `${SAID[h - 1]} تمامًا`, p); continue; }
      full.add('show');
      const said = p.match(/الساعة الآن (.+) تمامًا/)![1]!; assert.equal(item.answer, `${SAID.indexOf(said) + 1}:00`, p);
    }
    assert.equal(full.size, 3, [...full].join(', '));
    const halfKinds = new Set<string>();
    for (const item of draws('hour_half')) {
      const p = item.promptAr!;
      if (has(p, 'ساعة رقمية')) {
        halfKinds.add('say');
        const [h, m] = p.match(/(\d+):(\d+)/)!.slice(1).map(Number);
        assert.equal(m, 30, p); assert.equal(item.answer, `${SAID[h! - 1]} والنصف`, p);
        item.wrongs.forEach(w => assert.notEqual(w, item.answer));
        continue;
      }
      if (has(p, 'عقرب الساعات بين')) { halfKinds.add('hands'); const [h, nx, mark] = nums(p); assert.equal(nx, h! % 12 + 1); assert.equal(mark, 6); assert.equal(item.answer, `${h}:${String(mark! * 5).padStart(2, '0')}`); continue; }
      if (has(p, 'والنصف. كيف تعرض')) { halfKinds.add('show'); const said = p.match(/الساعة الآن (.+) والنصف/)![1]!; assert.equal(item.answer, `${SAID.indexOf(said) + 1}:30`, p); continue; }
      // where the hour hand is at half past (no elapsed time, which is Grade 3's: 2026-11-20)
      const m = p.match(/^الساعة الآن (\d+):30\. بين أي عددين يقع عقرب الساعات؟$/);
      assert.ok(m, `unrecognised stem: ${p}`);
      halfKinds.add('hour hand');
      assert.equal(item.answer, `${m[1]} و ${Number(m[1]) % 12 + 1}`, p);
    }
    assert.equal(halfKinds.size, 4, [...halfKinds].join(', '));
    for (const [id, step] of [['time_5', 5], ['time_15', 15]] as const) {
      const kinds = new Set<string>();
      for (const item of draws(id, 400)) {
      const p = item.promptAr!;
      // reading the clock only: no rounding of «6:01», and no elapsed time, which is Grade 3's «الفترات الزمنية» (2026-11-15)
      assert.doesNotMatch(p, /لأقرب|استغرق|بعد \d+ دقي|بعد (ربع|نصف) ساعة/, p);
      let m = p.match(/^تشير الساعة إلى (\d+):(\d+)\. بين أي عددين يقع عقرب الساعات؟$/);
      if (m) {
        // past the hour, the hour hand has left h and not reached the next number
        kinds.add('hour hand');
        const h = Number(m[1]), mm = Number(m[2]);
        assert.ok(mm > 0 && mm % step === 0, p);
        assert.equal(item.answer, `${h} و ${h % 12 + 1}`, p);
        continue;
      }
      m = p.match(/^تشير الساعة إلى (\d+):(\d+)\. إلى أي عدد يشير عقرب الدقائق؟$/);
      if (m) {
        kinds.add('minute hand');
        assert.ok(Number(m[2]) % step === 0, p);
        assert.equal(Number(item.answer), Number(m[2]) / 5, p);
        assert.ok(item.wrongs.every(w => Number(w) > 0), `a clock face has no 0: ${p}`);
        continue;
      }
      if (has(p, 'عقرب الساعات')) { kinds.add('hands'); const [h, nx, mark] = nums(p); assert.equal(nx, h! % 12 + 1); assert.equal(item.answer, `${h}:${String(mark! * 5).padStart(2, '0')}`); assert.equal((mark! * 5) % step, 0); assert.ok(mark! > 0 && mark! < 12); continue; }
      assert.ok(has(p, 'عقرب الدقائق'), `unrecognised stem: ${p}`);
      kinds.add('minutes'); const mark = nums(p)[0]!; assert.equal(Number(item.answer), mark * 5); assert.equal((mark * 5) % step, 0);
      }
      assert.equal(kinds.size, 4, `${id}: ${[...kinds]}`);
    }
    const monthKinds = new Set<string>();
    for (const item of draws('months')) {
      const p = item.promptAr!, i = MONTHS.findIndex(m => p.includes(`شهر ${m}`));
      if (has(p, 'الشهر الحالي')) {
        monthKinds.add('later');
        const now = MONTHS.indexOf(p.match(/الحالي (.+)، فما/)![1]!), n = has(p, 'شهرين') ? 2 : nums(p)[0]!;
        assert.ok(now >= 0 && n >= 2, p);
        assert.equal(item.answer, MONTHS[(now + n) % 12], p);
      } else if (has(p, 'بين شهري')) {
        monthKinds.add('between');
        const [a, b] = p.match(/شهري (.+) و (.+)؟/)!.slice(1).map(m => MONTHS.indexOf(m!));
        assert.equal(b, (a! + 2) % 12, p);
        assert.equal(item.answer, MONTHS[(a! + 1) % 12], p);
      } else if (has(p, 'كم شهرًا')) { monthKinds.add('count'); assert.equal(item.answer, '12'); }
      else if (has(p, 'ترتيبه')) { monthKinds.add('by number'); assert.equal(item.answer, MONTHS[Number(p.match(/ترتيبه (\d+)/)![1]) - 1]); }
      else { monthKinds.add('next'); assert.equal(item.answer, MONTHS[(i + (has(p, 'بعد') ? 1 : 11)) % 12]); }
    }
    assert.equal(monthKinds.size, 5, [...monthKinds].join(', '));
    const ampm = new Set<string>();
    for (const item of draws('am_pm')) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'أيّ هذه المواعيد')) {
        // the school day's events, sorted by hand: the answer from the half the stem names, every other option from the other half
        ampm.add('event');
        const MORNING = ['الاستيقاظ', 'الإفطار', 'الحصة الأولى', 'الاستراحة'], AFTERNOON = ['الغداء', 'حلّ الواجبات', 'العشاء', 'النوم'];
        const ev = (s: string) => s.replace(/ الساعة \d+:00$/, '');
        const [want, other] = has(p, 'يكون بعد الظهر') ? [AFTERNOON, MORNING] : [MORNING, AFTERNOON];
        assert.ok(want.includes(ev(item.answer)), p);
        for (const w of item.wrongs) assert.ok(other.includes(ev(w)), `${w}: ${p}`);
        continue;
      }
      if (has(p, 'كم ساعة نام')) { ampm.add('overnight'); assert.equal(a, 12 - n[0]! + n[2]!, p); }
      else if (has(p, 'حتى الساعة 12:00 ظهرًا')) { ampm.add('until noon'); assert.equal(a, 12 - n[0]!, p); }
      else if (has(p, 'كم ساعة استغرق')) { ampm.add('duration'); assert.equal(a, 12 - n[0]! + n[2]!, p); }
      else if (has(p, 'في أي ساعة بعد الظهر')) { ampm.add('ends'); assert.equal(a, n[0]! + n[2]! - 12, p); assert.ok(a >= 1 && a <= 11 && n[2]! >= 3, p); }
      else assert.fail(`unrecognised stem: ${p}`);
      // «توقيت 24 ساعةً» is Grade 5's vocabulary (S2 u9_l3), not Grade 3's
      assert.doesNotMatch(p, /24 ساعة|1[3-9]:00|2[0-3]:00/, p);
    }
    assert.equal(ampm.size, 5, [...ampm].join(', '));
    for (const item of draws('calendar')) {
      // One and two are written as words («بعد يوم واحد», «في أسبوعين»), never «1 يومًا».
      const p = item.promptAr!, a = item.answer;
      const n = nums(p).length ? nums(p) : [/يومين|أسبوعين/.test(p) ? 2 : /واحد/.test(p) ? 1 : NaN];
      if (has(p, 'كم يومًا')) assert.equal(Number(a), n[0]! * 7); else if (has(p, 'كم أسبوعًا')) assert.equal(Number(a) * 7, n[0]); else { const i = DAYS.findIndex(d => p.includes(`اليوم ${d}`)); assert.equal(a, DAYS[(i + n[0]!) % 7]); }
      // «بعد 5 يومًا» is «بعد 5 أيام», and «2 أسابيع» is «أسبوعين» (Grade 3 audit, 2026-11-13).
      assert.doesNotMatch(p, /(^|[^\d])([1-9]|10) يومًا/, p);
      assert.doesNotMatch(p, /(^|[^\d])[12] أسابيع/, p);
    }
  });

  it('comparing measures and Grade 2 units', () => {
    for (const id of ['compare_len', 'compare_mass', 'compare_cap']) {
      const kinds = new Set<string>();
      for (const item of draws(id)) {
        const p = item.promptAr!, n = nums(p), v = Number(item.answer);
        if (/قصير|صغير/.test(p)) {
          // a big non-standard unit is two small ones
          kinds.add('small unit');
          assert.ok(has(p, 'قلمين قصيرين') || has(p, 'مكعبين صغيرين') || has(p, 'كوبين صغيرين'), p);
          assert.equal(n.length, 1, p); assert.equal(v, 2 * n[0]!, p); assert.ok(n[0]! >= 3 && n[0]! <= 10, p);
          continue;
        }
        if (has(p, 'أيّها')) { kinds.add('reasoning'); assert.equal(n.length, 0, p); assert.equal(item.answer, p.match(/، و(\S+) /)![1], p); continue; }
        assert.equal(new Set(n).size, n.length, p);
        if (has(p, 'ثلاثة أشياء')) { const up = has(p, 'تصاعديًا'); kinds.add(`order ${up}`); assert.equal(n.length, 3); assert.equal(v, up ? Math.min(...n) : Math.max(...n)); continue; }
        const [a, b] = n;
        kinds.add(has(p, 'بكم') ? 'difference' : 'larger');
        assert.equal(v, has(p, 'بكم') ? Math.abs(a! - b!) : Math.max(a!, b!));
      }
      // comparing and ordering only: the non-standard-unit story is the units lesson's (units_*_g1)
      assert.equal(kinds.size, 5, `${id}: ${[...kinds]}`);
      assert.ok(!kinds.has('small unit'), id);
    }
    const cmKinds = new Set<string>();
    for (const item of draws('cm_lengths', 300)) {
      const p = item.promptAr!, n = nums(p), a = Number(item.answer);
      if (has(p, 'على المسطرة')) { cmKinds.add('ruler'); assert.equal(a, n[1]! - n[0]!, p); assert.ok(a > 0, p); }
      else if (has(p, 'أقرب إلى طول')) {
        // a sensible length for a small thing, by hand: each option at least 2.5 times off the right one
        cmKinds.add('estimate');
        const SENSIBLE: Record<string, number> = { 'قلم رصاص جديد': 18, 'ممحاة': 5, 'إصبع اليد': 7, 'دفتر المدرسة': 25, 'ملعقة الطعام': 15, 'مشبك الورق': 3 };
        const thing = p.match(/أقرب إلى طول (.+?):/)![1]!;
        assert.equal(item.answer, `${SENSIBLE[thing]} سم`, p);
        for (const w of item.wrongs) { const v = Number(w.split(' ')[0]); assert.ok(v >= 2.5 * SENSIBLE[thing]! || v <= SENSIBLE[thing]! / 2.5, `${w} is too close: ${p}`); }
      }
      else if (has(p, 'معًا')) { cmKinds.add('sum'); assert.equal(a, n[0]! + n[1]!); assert.ok(n[0]! >= 10 && n[0]! <= 20 && n[1]! >= 3 && n[1]! <= 7, `a pencil and an eraser of believable lengths: ${p}`); } else if (has(p, 'بكم')) { cmKinds.add('difference'); assert.equal(a, n[0]! - n[1]!); } else { cmKinds.add('double'); assert.equal(a, n[0]! * 2); }
    }
    assert.equal(cmKinds.size, 5, [...cmKinds].join(', '));
    for (const [id, f] of [['units_m_g2', 100], ['units_kg_g2', 1000], ['units_l_g2', 1000]] as const) {
      const kinds = new Set<string>(), big = ['متر', 'كيلوغرام', 'لتر'][id === 'units_m_g2' ? 0 : id === 'units_kg_g2' ? 1 : 2];
      for (const item of draws(id)) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        if (has(p, 'الوحدة المناسبة')) {
          // small things in the small unit, big things in the big one
          kinds.add('fit');
          const SMALL = ['قلم الرصاص', 'الممحاة', 'إصبع اليد', 'تفاحة', 'ملعقة', 'ملعقة دواء', 'قطّارة العين', 'فنجان قهوة صغير'];
          const BIG = ['ملعب المدرسة', 'ممر المدرسة', 'سور الحديقة', 'كيس أرز كبير', 'بطيخة كبيرة', 'حقيبة سفر', 'خزان ماء', 'حوض استحمام', 'دلو كبير'];
          const thing = p.match(/لقياس (?:طول|كتلة|كمية الماء في) (.+?):/)![1]!, small = ({ 'متر': 'سنتيمتر', 'كيلوغرام': 'غرام', 'لتر': 'مليلتر' } as Record<string, string>)[big!]!;
          assert.ok(SMALL.includes(thing) !== BIG.includes(thing), p);
          assert.equal(item.answer, `ال${BIG.includes(thing) ? big : small}`, p);
          assert.ok(item.wrongs.includes(`ال${BIG.includes(thing) ? small : big}`), p);
          continue;
        }
        if (f === 1000 && !has(p, `1 ${big} =`)) {
          // grams and millilitres (since 2026-11-17): a total of two small things, or how much more one is
          const [x, y] = nums(p);
          if (has(p, 'تزيد')) { kinds.add('more'); assert.equal(a, Math.abs(x! - y!), p); assert.ok(a > 0, p); }
          else { kinds.add('total'); assert.equal(a, x! + y!, p); }
          assert.ok(a <= 999 && x! <= 999 && y! <= 999, p);
          continue;
        }
        assert.equal(n[0], 1); assert.equal(n[1], f);
        // «كم مترًا في 900 سنتيمتر؟» asks for the big unit; «كم سنتيمترًا في 5 أمتار؟» for the small one.
        const asksBig = has(p, `كم ${({ 'متر': 'مترًا', 'كيلوغرام': 'كيلوغرامًا', 'لتر': 'لترًا' } as Record<string, string>)[big!]}`);
        if (has(p, 'نضيف')) { kinds.add('complete'); assert.equal(a + n[2]!, f); assert.ok(has(p, `على ${big} واحد`), p); assert.ok(n[2]! > 0 && n[2]! < f); }
        else if (n.length === 4) { kinds.add('mixed'); assert.equal(a, n[2]! * f + n[3]!); assert.ok(n[3]! < f); }
        else if (!asksBig) { kinds.add('to small'); assert.equal(a, n[2]! * f); }
        else { kinds.add('to big'); assert.equal(a * f, n[2]); }
      }
      // the metre converts both ways and mixes; grams and millilitres (Grade 2 stays within 999) do not
      assert.deepEqual([...kinds].sort(), f === 100 ? ['complete', 'fit', 'mixed', 'to big', 'to small'] : ['complete', 'fit', 'more', 'total'], `${id}: ${[...kinds]}`);
    }
  });
});

describe('Grade 1: adding and subtracting tens, and two-digit numbers', () => {
  // «جمع العشرات» drew «9 + 1» and «جمع عددين من منزلتين» drew «5 + 4»: the
  // grade's generic sums within 20, not what either lesson teaches.
  it('tens: every operand is a multiple of ten, answers recomputed', () => {
    for (const add of [true, false]) {
      const kinds = new Set<string>();
      for (const item of draws(add ? 'tens_add_g1' : 'tens_sub_g1')) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        if (has(p, 'عشرات')) {
          kinds.add('tens'); assert.equal(a, add ? n[0]! + n[1]! : n[0]! - n[1]!, p);
          assert.ok(n[0]! >= 3 && n[1]! >= 3, `«1/2 عشرات»: ${p}`);
          continue;
        }
        // «إذا كان 3 + 4 = 7، فما ناتج 30 + 40؟» — the one-digit fact first, then its tens
        // (this branch's kind, merged 2026-11-14).
        if (has(p, 'إذا كان')) {
          kinds.add('hint'); const [x, y, , X, Y] = n;
          assert.equal(X, x! * 10, p); assert.equal(Y, y! * 10, p); assert.equal(a, add ? X! + Y! : X! - Y!, p);
          continue;
        }
        for (const x of n) assert.equal(x % 10, 0, p);
        if (has(p, '___ =')) { kinds.add('missing'); assert.equal(add ? n[0]! + a : n[0]! - a, n[1], p); }
        else { kinds.add(has(p, 'قلم') ? 'story' : 'sum'); assert.equal(a, add ? n[0]! + n[1]! : n[0]! - n[1]!, p); }
        assert.ok(a > 0 && a <= 90, p);
      }
      assert.equal(kinds.size, 5, [...kinds].join(', '));
    }
  });

  it('two-digit: both numbers have two digits and nothing is regrouped, answers recomputed', () => {
    for (const add of [true, false]) {
      const kinds = new Set<string>();
      for (const item of draws(add ? 'two_digit_add_g1' : 'two_digit_sub_g1')) {
        const p = item.promptAr!, n = nums(p), a = Number(item.answer);
        // The two numbers the pupil works with, and the result.
        let x: number, y: number, r: number;
        if (has(p, '= ___') || has(p, 'كم عشرة') || has(p, 'قرش') || has(p, 'رقم الآحاد')) { [x, y] = [n[0]!, n[1]!]; r = add ? x + y : x - y; }
        else { kinds.add('missing'); x = n[0]!; r = n[1]!; y = add ? r - x : x - r; assert.equal(a, y, p); } // «x + ___ = r»
        assert.ok(x >= 10 && x <= 99 && y >= 10 && y <= 99, p);
        if (add) assert.ok((x % 10) + (y % 10) <= 9 && r <= 99, `regrouping: ${p}`);
        else assert.ok(x % 10 >= y % 10 && r > 0, `regrouping: ${p}`);
        if (has(p, 'كم عشرة')) { kinds.add('tens'); assert.equal(a, Math.floor(r / 10), p); }
        else if (has(p, 'رقم الآحاد')) { kinds.add('ones'); assert.equal(a, r % 10, p); }
        else if (has(p, 'قرش')) { kinds.add('word'); assert.equal(a, r, p); }
        else if (has(p, '= ___')) { kinds.add('sum'); assert.equal(a, r, p); }
      }
      assert.equal(kinds.size, 5, [...kinds].join(', '));
    }
  });
});

describe('early routing', () => {
  const cases: Array<[string, number, string | null]> = [
    ['الأعداد: 1 ,2 ,3', 1, 'count_123'], ['العددان: 9 ,10', 1, 'count_910'], ['العدد صفر', 1, 'count_zero'], ['العد الترتيبي', 1, 'ordinal'],
    ['الآحاد والعشرات', 1, 'tens_ones_b'], ['المئات', 2, 'hundreds_a'], ['قراءة الأعداد وكتابتها', 2, 'expanded_form'], ['الألوف', 3, 'thousands'],
    ['الأعداد الزوجية والأعداد الفردية', 1, 'even_odd_g1'], ['الأعداد الزوجية والأعداد الفردية', 2, 'even_odd_g2'], ['لوحة الأعداد', 1, 'number_chart'],
    ['العد القفزي', 1, 'skip_g1'], ['العد القفزي', 3, 'skip_g3'], ['العد بالواحدات والعشرات والمئات', 2, 'skip_g2'],
    ['الجمع باستعمال خط الأعداد', 1, 'line_add'], ['الضعف مضافا إليه 1', 1, 'double_b'], ['المضاعفة', 3, 'doubling_g3'], ['مكونات العدد 10', 1, 'make_ten'],
    ['الحقائق المترابطة', 1, 'related_g1'], ['الحقائق المترابطة', 3, 'related_g3'], ['العدد المفقود', 1, 'missing_number'], ['الجمع الذهني', 1, 'mental_add'],
    ['المجسمات', 1, 'solid_names'], ['الأحرف والأوجه والرؤوس', 2, 'solid_parts'], ['الأنماط الهندسية', 1, 'geo_pattern'], ['الأنماط الهندسية', 4, 'geo_pattern'],
    ['النصف', 1, 'half'], ['الكسر كجزء من مجموعة', 1, 'fraction_of_set_g1'], ['الكسر كجزء من مجموعة', 3, 'fraction_of_set_g3'], ['كسر الوحدة', 2, 'unit_fraction'],
    ['الكسور المساوية للواحد', 3, 'fraction_equals_one'], ['الكسور المتكافئة', 3, 'equiv_frac'], ['تقريب الأعداد', 2, 'round_whole'], ['تقدير ناتج الجمع', 2, 'est_add'],
    ['تقدير ناتج الضرب', 3, 'est_prod'], ['تقدير ناتج القسمة', 3, 'est_quot'], ['جمع مضاعفات العشرة والمئة ذهنيا', 2, 'mental_mult_add_g2'], ['طرح مضاعفات 10 و100 و1000', 3, 'mental_mult_sub_g3'],
    ['خواص الضرب', 3, 'mul_properties'], ['الباقي', 3, 'remainder'], ['القسمة مع باق (الناتج من رقمين)', 3, 'div_rem_2'], ['الضرب مع إعادة التجميع', 3, 'mul_regroup'],
    ['الضرب من دون إعادة التجميع', 3, 'mul_no_regroup'], ['الجدول ذو الاتجاهين', 3, 'two_way_table'], ['الزوايا', 3, 'angle_kind_g3'], ['مستقيمات خاصة', 3, 'lines_g3'],
    ['قياس الزوايا ورسمها', 4, 'angle_measure'], ['الأنماط', 4, 'number_patterns_g4'], ['جداول المدخلات والمخرجات', 4, 'input_output'], ['الأعداد العشرية والنقود', 4, 'decimal_money'],
    ['الدينار', 2, 'dinar'], ['فئات النقود الورقية', 2, 'banknotes'], ['أيام الأسبوع', 1, 'week_days'], ['الوقت لأقرب ربع ساعة', 2, 'time_15'], ['أشهر السنة', 2, 'months'], ['التقويم', 3, 'calendar'],
    ['مقارنة الأطوال وترتيبها', 1, 'compare_len'], ['السنتيمتر', 2, 'cm_lengths'], ['اللتر والمليلتر', 2, 'units_l_g2'],
    // Grade 1 S2: these drew the grade's generic single-digit sums (2026-11-13)
    ['جمع العشرات', 1, 'tens_add_g1'], ['طرح العشرات', 1, 'tens_sub_g1'],
    ['جمع عددين من منزلتين', 1, 'two_digit_add_g1'], ['طرح عددين من منزلتين', 1, 'two_digit_sub_g1'],
    // «الأرقام الهندية» asks only questions read in Hindi digits, never written (marking folds ٧ and 7): grade3Lessons.test.ts
    ['الأرقام الهندية', 3, 'hindi_numerals'],
    // Grade 1 lessons that used to be refused or to share a bank (review, 2026-11-13); main listed the first
    // three as refused, before this branch gave them generators (merged 2026-11-14)
    ['التصنيف وفق خاصية واحدة', 1, 'classify_one_g1'], ['التصنيف وفق أكثر من خاصية', 1, 'classify_two_g1'], ['الموقع والاتجاه', 1, 'position_g1'],
    ['ترتيب الأعمال اليومية', 1, 'daily_order_g1'], ['خطة حل المسألة: التخمين والتحقق', 1, 'guess_check_g1'], ['مهارة حل المسألة: اختيار العملية', 1, 'choose_op_g1'],
    ['جداول البيانات', 1, 'data_table_g1'], ['تمثيل البيانات بالصور', 1, 'picto_make_g1'], ['تفسير بيانات ممثلة بالصور', 1, 'picto_read_g1'],
    ['وحدات الطول غير القياسية', 1, 'units_len_g1'], ['وحدات الكتلة غير القياسية', 1, 'units_mass_g1'], ['وحدات السعة غير القياسية', 1, 'units_cap_g1'],
  ];
  for (const [title, grade, id] of cases) {
    it(`${title} (G${grade}) → ${id ?? 'refused'}`, () => {
      assert.equal(topicFor(title, grade)?.id ?? null, id);
      if (id) assert.ok(mathBankCovers(title, null, grade));
    });
  }
});
