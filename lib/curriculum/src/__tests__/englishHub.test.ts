import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ENGLISH_HUB_GRADES,
  ENGLISH_HUB_LESSONS,
  GRAMMAR_ONLY_LESSONS,
  MIN_HUB_WORDS,
  allHubWords,
  audioSlug,
  hubLesson,
  hubLessonsForGrade,
  hubWordFromBook,
  isDrillableWord,
} from '../englishHub.ts';
import { LESSONS } from '../catalog.ts';
import { ENGLISH_VOCABULARY } from '../vocabulary.ts';
import g1s1 from '../data/iqra_curriculum_g1_english_sem1.json' with { type: 'json' };
import g1s2 from '../data/iqra_curriculum_g1_english_sem2.json' with { type: 'json' };
import g2s1 from '../data/iqra_curriculum_g2_english_sem1.json' with { type: 'json' };
import g2s2 from '../data/iqra_curriculum_g2_english_sem2.json' with { type: 'json' };
import g3s1 from '../data/iqra_curriculum_g3_english_sem1.json' with { type: 'json' };
import g3s2 from '../data/iqra_curriculum_g3_english_sem2.json' with { type: 'json' };
import g4s1 from '../data/iqra_curriculum_g4_english_sem1.json' with { type: 'json' };
import g4s2 from '../data/iqra_curriculum_g4_english_sem2.json' with { type: 'json' };
import g5s1 from '../data/iqra_curriculum_g5_english_sem1.json' with { type: 'json' };
import g5s2 from '../data/iqra_curriculum_g5_english_sem2.json' with { type: 'json' };
import glossesRaw from '../data/english_vocabulary_ar.json' with { type: 'json' };

const GLOSSES = glossesRaw as Record<string, string>;

test('every grade 1–5 has hub lessons', () => {
  for (const g of [1, 2, 3, 4, 5]) assert.ok(hubLessonsForGrade(g).length > 0, `grade ${g}`);
});

test('grade 5 offers every unit of both books (5 + 5), each with its words', () => {
  const lessons = hubLessonsForGrade(5);
  assert.equal(lessons.length, 10);
  assert.deepEqual([...new Set(lessons.map(l => l.semester))], [1, 2]);
  assert.deepEqual(lessons.map(l => l.unitNumber), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const l of lessons) assert.ok(l.unitTitleAr, `${l.id}: no Arabic unit title`);
});

// The hub drops a word with no Arabic without a word of complaint, which is how all
// of Grade 5 went missing: its book had 246 words and every `ar` was empty.
test('no drillable word in a Grade 1–5 book is left without Arabic', () => {
  const books = [
    g1s1, g1s2, g2s1, g2s2, g3s1, g3s2, g4s1, g4s2, g5s1, g5s2,
  ] as { units: { lessons: { id: string; vocabulary?: { en: string; ar: string }[] }[] }[] }[];
  const bare: string[] = [];
  for (const b of books) for (const u of b.units) for (const l of u.lessons)
    for (const v of l.vocabulary ?? []) if (isDrillableWord(v.en) && !v.ar?.trim()) bare.push(`${l.id}: ${v.en}`);
  assert.deepEqual(bare, []);
});

test('a word repeated across Grade 5 lessons has one meaning everywhere', () => {
  const meaning = new Map<string, string>();
  for (const l of hubLessonsForGrade(5)) for (const w of l.words) {
    const prev = meaning.get(w.en.toLowerCase());
    assert.ok(!prev || prev === w.ar, `${w.en}: «${prev}» and «${w.ar}»`);
    meaning.set(w.en.toLowerCase(), w.ar);
  }
});

test('grades 9 and 10 have hub lessons, built from the vocabulary list', () => {
  for (const g of [9, 10]) assert.ok(hubLessonsForGrade(g).length > 0, `grade ${g}`);
  const vocabLessons = new Set(ENGLISH_VOCABULARY.map(w => w.lessonId));
  for (const l of [...hubLessonsForGrade(9), ...hubLessonsForGrade(10)]) {
    // A grammar-only lesson may have no vocabulary at all (the first conditional has none).
    if (!l.grammarOnly) assert.ok(vocabLessons.has(l.id), l.id);
    assert.ok(l.unitNumber > 0 && l.unitTitle && l.unitTitleAr, `${l.id}: unit not resolved`);
  }
});

test('grade tabs are in grade order — the selected grade is a URL param carried by value, not position', () => {
  assert.deepEqual([...ENGLISH_HUB_GRADES], [1, 2, 3, 4, 5, 6, 8, 9, 10]);
});

// Grade 6 (*Jordan Team Together*, third-party text) comes from the ACTIVITY book's Wordlist, which is per unit: the
// headword and our own Arabic only, on each unit's lesson 1. No transcription, no sentence, none of the book's definitions.
test('grade 6 offers its eight units as one word list each, on lesson 1, with no sentence and no transcription', () => {
  const lessons = hubLessonsForGrade(6);
  assert.deepEqual(lessons.map(l => l.id).sort(), [1, 2, 3, 4].map(u => `kbl-g6-eng-s1-nccd-u${u}_l1`).concat([5, 6, 7, 8].map(u => `kbl-g6-eng-s2-nccd-u${u}_l1`)).sort());
  assert.deepEqual(lessons.map(l => l.semester).sort(), [1, 1, 1, 1, 2, 2, 2, 2]);
  for (const l of lessons) assert.ok(l.words.length >= 20 && l.unitTitle && l.unitTitleAr, `${l.id}: ${l.words.length} words`);
  const g6 = ENGLISH_VOCABULARY.filter(w => w.lessonId.startsWith('kbl-g6-eng-'));
  assert.ok(g6.length > 300, `${g6.length} Grade 6 words`);
  for (const w of g6) {
    assert.equal(w.ipa, '', `${w.word}: a transcription the book does not print`);
    assert.equal(w.sentence, undefined, `${w.word}: a sentence — Grade 6 carries none`);
    assert.doesNotMatch(w.word, /\(|\)|–/, `${w.word}: looks like a definition leaked into the headword`);
  }
  // pdf-parse drops the «ffi» ligature of one headword; it is named in the extractor, not guessed.
  assert.ok(g6.some(w => w.word === 'office building'));
  assert.ok(!g6.some(w => /\b(fi|fl|ff|ffi)\s[a-z]/.test(w.word)));
  // Recordings are keyed by the letters of a word: one spelling, one entry.
  assert.ok(g6.some(w => w.word === 'first aid kit') && !g6.some(w => w.word === 'first-aid kit'));
});

// Grade 8 comes from the same Word List pass as Grade 9 (`extract-english-vocabulary.ts`). Semester 2 joined on
// 2026-10-28, once `extract-text` accepted an English book whose few Arabic words are presentation-form glyphs.
test('grade 8 offers both semesters, units 1–10', () => {
  const lessons = hubLessonsForGrade(8);
  // A lesson is offered when it reaches MIN_HUB_WORDS words; the book's short Speaking / Writing lessons do not.
  const distinct = new Map<string, Set<string>>();
  for (const w of ENGLISH_VOCABULARY) {
    const en = w.lessonId.startsWith('kbl-g8-eng-') ? hubWordFromBook(w.word) : null;
    if (en && GLOSSES[w.word.trim()]) distinct.set(w.lessonId, (distinct.get(w.lessonId) ?? new Set()).add(en.toLowerCase()));
  }
  const expected = [...distinct].filter(([, s]) => s.size >= MIN_HUB_WORDS).map(([id]) => id).sort();
  assert.ok(expected.length >= 25, `only ${expected.length} lessons reach ${MIN_HUB_WORDS} words`);
  const grammarOnly = GRAMMAR_ONLY_LESSONS.filter(id => id.startsWith('kbl-g8-eng-'));
  assert.deepEqual(lessons.map(l => l.id).sort(), [...expected, ...grammarOnly].sort());
  assert.deepEqual([...new Set(lessons.map(l => l.semester))].sort(), [1, 2]);
  assert.deepEqual([...new Set(lessons.map(l => l.unitNumber))].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const l of lessons) {
    assert.ok(l.id.startsWith(`kbl-g8-eng-s${l.semester}-nccd-u`) && l.unitTitle && l.unitTitleAr, l.id);
    assert.equal(l.unitNumber, Number(l.id.match(/-u(\d+)_l/)![1]), `${l.id}: unit number`);
  }
});

// The book sets a lesson's `WL<unit>.<lesson>` marker at the end of the last heading line when the heading wraps
// onto three lines ("GRAMMAR \tWL1.1"). The reader once took only a marker that started a line: lesson 1 of every
// unit lost its words and the next unit's words were filed under the previous marker, so the Writing lessons
// held 26 words each. Lesson 1 is a vocabulary lesson everywhere; a Writing lesson has a handful at most.
test('grade 8: lesson 1 of every unit has its words, and a Writing lesson does not hold a unit\'s worth', () => {
  const count = (id: string) => ENGLISH_VOCABULARY.filter(w => w.lessonId === id).length;
  for (let u = 1; u <= 10; u++) {
    const s = u <= 5 ? 1 : 2;
    assert.ok(count(`kbl-g8-eng-s${s}-nccd-u${u}_l1`) >= 10, `unit ${u} lesson 1`);
    assert.ok(count(`kbl-g8-eng-s${s}-nccd-u${u}_l7`) <= 10, `unit ${u} lesson 7 (Writing)`);
  }
});

// Semester 2 prints some transcriptions with a space before the closing slash ("… ˌsʌmbɒdi /"). The reader took that
// for a slash that opens a transcription wrapped onto the next line, so "stay with sb" was never closed and swallowed
// "take a trip" with it: both were lost from lesson 7.1 (ten entries in the book).
test('grade 8 semester 2: an entry whose transcription closes after a space is kept', () => {
  const words = ENGLISH_VOCABULARY.filter(w => w.lessonId === 'kbl-g8-eng-s2-nccd-u7_l1').map(w => w.word);
  assert.ok(words.includes('stay with sb'), words.join(' | '));
  assert.ok(words.includes('take a trip'), words.join(' | '));
  assert.equal(words.length, 10);
});

// The Grammar Reference's pronoun table sits behind the last lesson's list, and was read as vocabulary under its marker
// ("she we", Grade 8 semester 2 lesson 10.7). No headword is made only of pronouns.
test('no Grade 8 or 9 lesson holds a headword made only of pronouns', () => {
  const pronoun = /^(i|you|he|she|it|we|they|yes|no)$/;
  const bad = ENGLISH_VOCABULARY
    .filter(w => /^kbl-g[89]-eng-/.test(w.lessonId) && !/[/]/.test(w.word) && w.word.trim().toLowerCase().split(/\s+/).every(t => pronoun.test(t)))
    .map(w => `${w.lessonId}: ${w.word}`);
  assert.deepEqual(bad, []);
});

// The hub drops a word with no Arabic without a word of complaint (see Grade 5 above), so say it here.
test('every drillable Grade 8 word has a gloss', () => {
  const bare = ENGLISH_VOCABULARY
    .filter(w => w.lessonId.startsWith('kbl-g8-eng-') && hubWordFromBook(w.word) && !GLOSSES[w.word.trim()]?.trim())
    .map(w => `${w.lessonId}: ${w.word}`);
  assert.deepEqual(bare, []);
});

// One printed word has one gloss, so `suit` and `light` carry both senses: the noun / "not heavy" of Grade 9–10
// and the verb / "pale" of Grade 8 ("it suits you", "light blue", a light room).
test('a word Grade 8 uses in a second sense carries both', () => {
  assert.match(GLOSSES.suit!, /بدلة/);
  assert.match(GLOSSES.suit!, /يليق/);
  assert.match(GLOSSES.light!, /خفيف/);
  assert.match(GLOSSES.light!, /فاتح/);
  // Semester 2: `hand` was only the verb ("hand it to me") and `degree` only the qualification, and its lessons teach
  // the body part (9.3) and the temperature unit (10.5).
  assert.match(GLOSSES.hand!, /يد/);
  assert.match(GLOSSES.hand!, /يناول/);
  assert.match(GLOSSES.degree!, /درجة/);
  assert.match(GLOSSES.degree!, /شهادة/);
  // Grade 6 ("empty the bin", "water the plants", a smart outfit, the light of the sun, keep warm).
  assert.match(GLOSSES.empty!, /يُفرغ/);
  assert.match(GLOSSES.water!, /يسقي/);
  assert.match(GLOSSES.smart!, /أنيق/);
  assert.match(GLOSSES.light!, /ضوء/);
  assert.match(GLOSSES.keep!, /يبقى/);
});

test('every drillable 9–10 word has a gloss, and every gloss names a real word', () => {
  const words = new Set(ENGLISH_VOCABULARY.map(w => w.word.trim()).filter(w => hubWordFromBook(w)));
  for (const w of words) assert.ok(GLOSSES[w]?.trim(), `${w} has no Arabic`);
  for (const [en, ar] of Object.entries(GLOSSES)) {
    assert.ok(words.has(en), `gloss for ${en}, which is in no lesson`);
    assert.doesNotMatch(ar, /[A-Za-z]/, `${en}: gloss is not Arabic`);
  }
});

test('every hub lesson resolves in the browser catalog', () => {
  const ids = new Set(LESSONS.map(l => l.id));
  for (const l of ENGLISH_HUB_LESSONS) assert.ok(ids.has(l.id), l.id);
});

test('every word is glossed, drillable and unique within its lesson', () => {
  for (const l of ENGLISH_HUB_LESSONS) {
    // A grammar-only lesson is in the hub for its grammar and has too few words for the word activities.
    assert.ok(l.grammarOnly ? l.words.length < MIN_HUB_WORDS : l.words.length >= MIN_HUB_WORDS, l.id);
    const seen = new Set<string>();
    for (const w of l.words) {
      assert.ok(w.ar.trim(), `${l.id}: ${w.en} has no Arabic`);
      assert.ok(isDrillableWord(w.en), w.en);
      assert.ok(!seen.has(w.en.toLowerCase()), `${l.id}: ${w.en} twice`);
      seen.add(w.en.toLowerCase());
    }
  }
});

test("the book's annotations never reach a student", () => {
  assert.equal(hubWordFromBook('eager (phr)'), 'eager');
  assert.equal(hubWordFromBook('twin (n, adj)'), 'twin');
  assert.equal(hubWordFromBook('get on (well) with somebody'), 'get on with somebody');
  assert.equal(hubWordFromBook('or learnt'), null);
  assert.equal(hubWordFromBook('full-time/part-time'), null);
  for (const l of ENGLISH_HUB_LESSONS) for (const w of l.words) assert.doesNotMatch(w.en, /[()]/, `${l.id}: ${w.en}`);
});

test('no two words in a lesson share a meaning — Match would have two identical cards', () => {
  for (const l of ENGLISH_HUB_LESSONS) {
    const seen = new Map<string, string>();
    for (const w of l.words) {
      const prev = seen.get(w.ar);
      assert.ok(!prev, `${l.id}: ${prev} and ${w.en} are both «${w.ar}»`);
      seen.set(w.ar, w.en);
    }
  }
});

test('topic labels are not drillable words', () => {
  assert.equal(isDrillableWord('Numbers 11-20'), false);
  assert.equal(isDrillableWord('fair/brown/red/black hair'), false);
  assert.equal(isDrillableWord('ordinal numbers: first-thirty-first'), false);
  assert.equal(isDrillableWord('pencil case'), true);
});

test('audio slugs are readable and never collide', () => {
  assert.equal(audioSlug('pencil case'), 'pencil-case');
  assert.equal(audioSlug('T-shirt'), 't-shirt');
  const bySlug = new Map<string, string>();
  for (const w of allHubWords()) {
    const s = audioSlug(w);
    assert.match(s, /^[a-z]+(-[a-z]+)*$/, w);
    const prev = bySlug.get(s);
    // Case-only twins ("Jordan"/"jordan") may share a file; different words may not.
    assert.ok(!prev || prev.toLowerCase() === w.toLowerCase(), `${prev} and ${w} share ${s}`);
    bySlug.set(s, w);
  }
});

test('allHubWords is distinct', () => {
  const words = allHubWords();
  assert.equal(new Set(words).size, words.length);
  assert.ok(words.length > 400);
});

test('"robot" is رجل آلي, as a Grade 1 English teacher asked (2026-10-15)', () => {
  const glosses = ENGLISH_HUB_LESSONS.flatMap(l => l.words).filter(w => w.en === 'robot').map(w => w.ar);
  assert.ok(glosses.length > 0);
  for (const ar of glosses) assert.equal(ar, 'رجل آلي');
});

const GRAMMAR_ONLY = [
  'kbl-g9-eng-s1-nccd-u2_l3', 'kbl-g9-eng-s1-nccd-u4_l7', 'kbl-g9-eng-s2-nccd-u7_l1', 'kbl-g9-eng-s2-nccd-u7_l2', 'kbl-g9-eng-s2-nccd-u8_l5', 'kbl-g9-eng-s2-nccd-u9_l3',
  'kbl-g9-eng-s2-nccd-u10_l4',
  'kbl-eng-s1-nccd-u1_l5', 'kbl-eng-s1-nccd-u2_l4', 'kbl-eng-s1-nccd-u3_l4', 'kbl-eng-s1-nccd-u4_l4', 'kbl-eng-s1-nccd-u5_l3',
  'kbl-eng-s2-nccd-u6_l1', 'kbl-eng-s2-nccd-u6_l4', 'kbl-eng-s2-nccd-u7_l1', 'kbl-eng-s2-nccd-u7_l5', 'kbl-eng-s2-nccd-u8_l1',
  'kbl-eng-s2-nccd-u8_l6', 'kbl-eng-s2-nccd-u9_l1', 'kbl-eng-s2-nccd-u9_l4', 'kbl-eng-s2-nccd-u10_l1', 'kbl-eng-s2-nccd-u10_l3',
  'kbl-g8-eng-s1-nccd-u5_l4', 'kbl-g8-eng-s2-nccd-u9_l4',
];

// Grade 9 S2 u10_l4 joined on 2026-11-15: it had passed the word floor only on irregular-verbs rows read from the page
// after the Word List (extract-english-vocabulary.ts now stops at the Word List's end).
test('twenty-four lessons are grammar-only (two in Grade 8, seven in Grade 9; in Grade 10 Articles, the four Semester 1 grammar lessons with no Word List of their own, and the ten Semester 2 lessons): listed, under the word floor, and no other lesson is', () => {
  assert.deepEqual([...GRAMMAR_ONLY_LESSONS], GRAMMAR_ONLY);
  const flagged = ENGLISH_HUB_LESSONS.filter(l => l.grammarOnly).map(l => l.id).sort();
  assert.deepEqual(flagged, [...GRAMMAR_ONLY].sort());
  for (const id of GRAMMAR_ONLY) assert.ok(hubLesson(id)!.words.length < MIN_HUB_WORDS, id);
});

test('every grammar-only lesson has a grammar unit', async () => {
  const { grammarUnit } = await import('../englishGrammar.ts');
  for (const id of GRAMMAR_ONLY) assert.ok(grammarUnit(id), id);
});

test('the hub has 42 Grade 9 and 35 Grade 10 lessons now and every other grade is unchanged', () => {
  // Grade 10 was 31 before the Word List markers were read through their LESSON headings (extract-english-vocabulary.ts):
  // the lessons that print a Word List (2A, 3A and 5A of units 2-4, 5A and 6A of unit 5 …) now carry their own words.
  assert.deepEqual([1, 2, 3, 4, 5, 9, 10].map(g => hubLessonsForGrade(g).length), [10, 9, 8, 9, 10, 42, 35]);
});
