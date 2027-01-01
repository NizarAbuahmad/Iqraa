import test from 'node:test';
import assert from 'node:assert/strict';
import translations, { arCountSeconds, countSeconds, getT } from '../i18n.ts';

/*
  `TranslationKey` is `keyof typeof translations.en`, so the English block alone
  defines what a key is. Arabic is then free to be missing one and the compiler
  will not say a word — and `getT` falls back to `val ?? key`, which renders the
  key's own name into the UI. A teacher would see the literal text
  "notFoundTitle" on the screen, in the product's primary language, and nothing
  would have failed anywhere. These tests are that missing compiler check.
*/

const keysOf = (o: object) => Object.keys(o).sort();

test('Arabic and English define exactly the same keys', () => {
  assert.deepEqual(keysOf(translations.ar), keysOf(translations.en));
});

test('no translation is empty or whitespace in either language', () => {
  for (const lang of ['ar', 'en'] as const) {
    for (const [key, val] of Object.entries(translations[lang])) {
      if (typeof val === 'function') continue;
      assert.equal(typeof val, 'string', `${lang}.${key} is not a string`);
      assert.ok((val as string).trim().length > 0, `${lang}.${key} is empty`);
    }
  }
});

test('a key that takes arguments takes them in both languages', () => {
  for (const key of Object.keys(translations.en)) {
    const en = (translations.en as any)[key];
    const ar = (translations.ar as any)[key];
    assert.equal(
      typeof en === 'function',
      typeof ar === 'function',
      `${key} is a function in one language and a string in the other`,
    );
  }
});

test('getT resolves every key from its own language, never the fallback', () => {
  for (const lang of ['ar', 'en'] as const) {
    const t = getT(lang);
    for (const key of Object.keys(translations.en) as any[]) {
      const val = (lang === 'ar' ? translations.ar : translations.en) as any;
      // Argument-taking entries are exercised by their own call sites; this is
      // about the plain strings, where `val ?? key` is the failure mode.
      if (typeof val[key] === 'function') continue;
      // Asserting against the defined value rather than "differs from the key
      // name": `en.pts` is legitimately the string 'pts', and a name-based
      // heuristic would call that a missing translation forever.
      assert.equal(t(key), val[key], `${lang}.${key} did not resolve to its own entry`);
    }
  }
});

// ─── Strings added for the 23 Aug review fixes ───────────────────────────────

test('the failure and not-found copy exists in Arabic, and is Arabic', () => {
  const arabic = /[؀-ۿ]/;
  for (const key of ['startClassFailed', 'notFoundTitle', 'notFoundBody', 'notFoundHome', 'iqraInputLabel'] as const) {
    const val = translations.ar[key];
    assert.ok(arabic.test(val), `ar.${key} contains no Arabic characters`);
  }
});

// ─── the elapsed-seconds counter ─────────────────────────────────────────────

test('Arabic seconds follow the same four-case rule as the other counters', () => {
  // A counter that ticks once a second is the most-read string on screen while
  // a teacher waits, so "1 ثانية" and "3 ثانية" would be the most-read broken
  // Arabic in the product.
  assert.equal(arCountSeconds(1), 'ثانية واحدة');
  assert.equal(arCountSeconds(2), 'ثانيتان');
  assert.equal(arCountSeconds(3), '3 ثوانٍ');
  assert.equal(arCountSeconds(10), '10 ثوانٍ');
  assert.equal(arCountSeconds(11), '11 ثانية');
  assert.equal(arCountSeconds(59), '59 ثانية');
});

test('zero reads as a plain count, not as an absence', () => {
  // Unlike students or materials, zero seconds is a real reading on a counter
  // that just started — "لا ثواني" would be nonsense there.
  assert.equal(arCountSeconds(0), '0 ثانية');
  assert.equal(countSeconds(0, 'en'), '0s');
});

test('countSeconds picks the language', () => {
  assert.equal(countSeconds(2, 'ar'), 'ثانيتان');
  assert.equal(countSeconds(2, 'en'), '2s');
});

const NAME_KEYS = ['hwParentNoAccount', 'hwParentNoAccountSome'] as const;

test('hw* strings that interpolate a child name isolate it so an Arabic name inside an English sentence keeps its place', () => {
  // First-strong isolate … pop: without it the bidi algorithm scatters «آدم»
  // through the English sentence.
  for (const lang of ['ar', 'en'] as const) {
    for (const key of NAME_KEYS) {
      const out = (translations[lang][key] as (n: string) => string)('آدم');
      assert.ok(out.includes('\u2068آدم\u2069'), `${lang} ${key}: ${out}`);
    }
  }
});

test('English hw* strings that interpolate a name start with LRM so a <Text dir="auto"> resolves the paragraph LTR', () => {
  // The first strong character decides the paragraph direction under dir="auto".
  // Isolates hide the name from the sentence's own runs but not from that rule:
  // an Arabic name first made Chromium lay the whole English sentence out RTL
  // (name at the end of line 1, the full stop at the start of line 2).
  for (const key of NAME_KEYS) {
    const out = (translations.en[key] as (n: string) => string)('آدم');
    assert.ok(out.startsWith('\u200E'), `en ${key} must start with LRM: ${JSON.stringify(out)}`);
  }
});

test('hwParentNoAccountSome says some of the homework, not all', () => {
  assert.match(translations.ar.hwParentNoAccountSome('سارة'), /لبعض واجبات/);
  assert.match(translations.en.hwParentNoAccountSome('Sara'), /for some of/);
});

test('the exam-code notice on the claim screens is defined in both languages', () => {
  for (const lang of ['ar', 'en'] as const) {
    assert.ok(translations[lang].claimExamCodeNotice.length > 0, lang);
    assert.ok(translations[lang].claimExamCodeOpen.length > 0, lang);
  }
});

test('hwErrDueRange is defined in both languages and names the window', () => {
  assert.equal(translations.ar.hwErrDueRange, 'التاريخ يجب أن يكون اليوم أو بعده، وخلال سنة قادمة.');
  assert.equal(translations.en.hwErrDueRange, 'The date must be today or later, and within the next year.');
});

test('examDatePast is defined in both languages', () => {
  assert.ok(translations.ar.examDatePast.length > 0);
  assert.ok(translations.en.examDatePast.length > 0);
});

test('music room Arabic number agreement', () => {
  const ar = translations.ar as any;
  // The lesson line says how many activities the stars come from: 3 stars per activity.
  assert.equal(ar.musicLessonStars(0, 12), '4 أنشطة · 0 من 12 نجمة');
  assert.equal(ar.musicLessonStars(2, 9), '3 أنشطة · 2 من 9 نجوم');
  assert.equal(ar.musicLessonStars(0, 3), 'نشاط واحد · 0 من 3 نجوم');
  assert.equal(ar.musicLessonStars(1, 6), 'نشاطان · 1 من 6 نجوم');
  assert.equal(ar.artLessonStars(0, 15), '5 أنشطة · 0 من 15 نجمة');
  const en = translations.en as any;
  assert.equal(en.musicLessonStars(0, 12), '4 activities · 0 of 12 stars');
  assert.equal(en.musicLessonStars(0, 3), '1 activity · 0 of 3 stars');
  assert.equal(en.artLessonStars(3, 15), '5 activities · 3 of 15 stars');
  assert.equal(ar.musicBeatsN(2), 'نبضتان');
  assert.equal(ar.musicBeatsN(3), '3 نبضات');
  assert.equal(ar.musicBeatsN(12), '12 نبضة');
});

test('the make toys have words in both languages, and the tally reads right', () => {
  const ar = translations.ar as any;
  const en = translations.en as any;
  const plain = ['artMakeShelf', 'artMakeMirrorTitle', 'artMakeMirrorHint', 'artMakePatternTitle', 'artMakePatternHint', 'artMakeMirrorPrompt',
    'artMakePatternPrompt', 'artMakeCheck', 'artMakeNew', 'artMakeFix', 'artMakeEmpty', 'artMakeNeedsFix', 'artMakeGiven', 'artShapeCircle', 'artShapeSquare',
    'artShapeTriangle', 'artShapeRectangle', 'whatsNewArtMakeTitle', 'whatsNewArtMakeBody'];
  for (const k of plain) {
    assert.equal(typeof ar[k], 'string', `ar ${k}`);
    assert.equal(typeof en[k], 'string', `en ${k}`);
    assert.ok(ar[k].length > 0 && en[k].length > 0);
  }
  assert.equal(en.artMakeTally(4, 0), 'Solved 4');
  assert.equal(en.artMakeTally(4, 3), 'Solved 4 · 3 on the first try');
  assert.equal(ar.artMakeTally(4, 0), 'ما حللته: 4');
  assert.equal(ar.artMakeTally(4, 3), 'ما حللته: 4 · 3 من أول محاولة');
  assert.equal(en.artMakeCell(2, 3, 'red'), 'Row 2, column 3: red');
  assert.equal(ar.artMakeCell(2, 3, 'أحمر'), 'الصف 2، العمود 3: أحمر');
  assert.equal(en.artMakeBlankN(1, 'empty'), 'Place 1: empty');
  assert.equal(ar.artMakeBlankN(1, 'فارغ'), 'المكان 1: فارغ');
  assert.equal(en.artMakeToken('circle', 'red'), 'circle, red');
  assert.equal(ar.artMakeToken('دائرة', 'أحمر'), 'دائرة، أحمر');
});
