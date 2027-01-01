/**
 * Grade 8 Semester 2 grammar on the authored lessons (docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md):
 * the lessons, their book statements, the item rules and the audio list. The wrongness of a distractor and the force of a
 * marker are a teacher's call on the printed form; these tests only catch a malformed item and the traps the plan names.
 * BUILT lists the lessons written so far (each task appends its own, in hub order); SIZES pins all ten.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRAMMAR_UNITS, allGrammarSpoken, grammarUnit, grammarUnitsForGrade, offeredGrammar, unitSentences } from '../englishGrammar.ts';
import { G8S2_ITEM_LESSONS } from '../englishGrammarG8S2Items.ts';
import { G5_ITEM_LESSONS } from '../englishGrammarG5Items.ts';
import { G6_ITEM_LESSONS } from '../englishGrammarG6Items.ts';
import { G8_ITEM_LESSONS } from '../englishGrammarG8Items.ts';
import { G9_ITEM_LESSONS } from '../englishGrammarG9Items.ts';
import { G10_ITEM_LESSONS } from '../englishGrammarG10Items.ts';
import { GRAMMAR_ONLY_LESSONS, hubLesson } from '../englishHub.ts';

const dataFile = () => JSON.parse(readFileSync(new URL('../data/iqra_curriculum_g8_eng_sem2.json', import.meta.url), 'utf8'));
const L = (s: string) => `kbl-g8-eng-s2-nccd-${s}`;

/** Every lesson of the plan, in hub order. BUILT is the prefix written so far. */
const ALL = ['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4', 'u8_l1', 'u8_l3', 'u9_l1', 'u9_l4', 'u10_l1', 'u10_l3'];
const BUILT = ['u6_l1', 'u6_l4'];

/** topic: [size, kind] — the kind is pinned per sub-topic, so a meaning item cannot appear outside the topics meant for it. */
const SIZES: Record<string, Record<string, [number, 'form' | 'meaning']>> = {
  u6_l1: { 'short-er-est': [14, 'form'], 'more-most': [14, 'form'], irregular: [12, 'form'] },
  u6_l4: { 'too-much-many': [14, 'form'], 'enough-noun': [14, 'form'], 'too-enough-adjective': [12, 'form'] },
  u7_l1: { 'be-going-to': [14, 'form'], 'going-to-verb': [12, 'form'], 'questions-negatives': [14, 'form'] },
  u7_l4: { form: [14, 'form'], 'questions-negatives': [12, 'form'], 'future-marker': [14, 'meaning'] },
  u8_l1: { 'will-form': [14, 'form'], wont: [12, 'form'], 'will-questions': [14, 'form'] },
  u8_l3: { 'ly-forms': [14, 'form'], 'irregular-adverbs': [14, 'form'], 'adjective-or-adverb': [12, 'form'] },
  u9_l1: { 'must-forms': [12, 'form'], 'have-to-forms': [14, 'form'], 'mustnt-vs-dont-have-to': [14, 'meaning'] },
  u9_l4: { 'should-form': [14, 'form'], shouldnt: [12, 'form'], 'should-questions': [14, 'form'] },
  u10_l1: { 'have-has-participle': [14, 'form'], 'irregular-participles': [14, 'form'], 'ever-never-form': [12, 'form'] },
  u10_l3: { 'already-just-yet': [14, 'form'], 'result-now': [14, 'form'], 'perfect-vs-past-simple': [12, 'meaning'] },
};

const sentencesOf = (id: string) => unitSentences(grammarUnit(id)!);
const rows = (u: string, topic: string) => sentencesOf(L(u)).filter(x => x.patternId === topic);
const ids = () => G8S2_ITEM_LESSONS.map(l => l.lessonId);
const pair = (x: { choose: { right: string; wrong: string } | null }) => `${x.choose!.right}|${x.choose!.wrong}`;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
/** The words of a true sentence, lower-cased and without end punctuation. */
const wordsOf = (text: string) => text.split(/\s+/).map(w => w.replace(/[.,?!]+$/, '').toLowerCase());

describe('Grade 8 Semester 2 authored lessons', () => {
  it('are the hub lessons in order, unsigned and offered to nobody', () => {
    assert.deepEqual(BUILT, ALL.slice(0, BUILT.length), 'BUILT is a prefix of the ten lessons, in hub order');
    assert.deepEqual(ids(), BUILT.map(L));
    for (const id of ids()) {
      assert.ok(hubLesson(id), id);
      assert.equal(hubLesson(id)!.grade, 8, id);
      assert.equal(grammarUnit(id)!.reviewedBy, null, id);
      assert.equal(offeredGrammar(id), null, id);
    }
  });

  it('make only the should and shouldn\'t lesson grammar-only, and the rest lessons with words', () => {
    const grammarOnly = (id: string) => id === L('u9_l4');
    for (const id of ids()) {
      assert.equal(!!hubLesson(id)!.grammarOnly, grammarOnly(id), id);
      assert.equal(GRAMMAR_ONLY_LESSONS.includes(id), grammarOnly(id), id);
    }
  });

  it("carry the book's own statement for that lesson id", () => {
    for (const l of G8S2_ITEM_LESSONS) {
      const key = l.lessonId.replace(/^.*-nccd-/, '');
      const lesson = dataFile().units.flatMap((u: any) => u.lessons).find((x: any) => x.id === key);
      assert.equal(lesson?.objectives?.[0], l.statement, l.lessonId);
    }
  });

  it('are 40 items a lesson, and the meaning-decided ones are exactly the pinned ones', () => {
    assert.equal(G8S2_ITEM_LESSONS.length, BUILT.length);
    const all = ids().flatMap(id => sentencesOf(id));
    assert.equal(all.length, 40 * BUILT.length);
    assert.equal(grammarUnitsForGrade(8).length, G8_ITEM_LESSONS.length + BUILT.length);
    const pinnedMeaning = BUILT.flatMap(u => Object.values(SIZES[u]!)).filter(([, k]) => k === 'meaning').reduce((n, [size]) => n + size, 0);
    assert.equal(all.filter(x => x.kind === 'meaning').length, pinnedMeaning);
  });

  it('give 40 items a lesson in the pinned sub-topic sizes and kinds', () => {
    for (const u of BUILT) {
      const id = L(u);
      const s = sentencesOf(id);
      assert.equal(s.length, 40, id);
      for (const [topic, [size, kind]] of Object.entries(SIZES[u]!)) {
        const own = s.filter(x => x.patternId === topic);
        assert.equal(own.length, size, `${id} ${topic}`);
        assert.ok(own.every(x => x.kind === kind), `${id} ${topic} must be ${kind}`);
      }
      assert.deepEqual([...new Set(s.map(x => x.patternId))].sort(), Object.keys(SIZES[u]!).sort(), id);
    }
  });

  it('are buildable, picture-free, unique, digit-free and never a Yes or No', () => {
    const seenAll = new Set<string>();
    for (const id of ids()) {
      const s = sentencesOf(id);
      const seen = new Set<string>();
      for (const x of s) {
        assert.ok(x.tokens.length >= 2 && x.tokens.length <= 9, `${id} ${x.text}`);
        assert.equal(x.build!.prompt, null, x.text);
        assert.equal(x.picture, null);
        assert.equal(x.yesNo, null);
        assert.ok(!/\d/.test(x.text), x.text);
        assert.ok(x.kind === 'form' || x.kind === 'meaning', x.text);
        assert.ok(!seen.has(x.text), `duplicate ${x.text}`);
        assert.ok(!seenAll.has(norm(x.text)), `${x.text} is in another Semester 2 lesson too`);
        seen.add(x.text);
        seenAll.add(norm(x.text));
      }
      for (const x of s) assert.ok(!seen.has(x.claim!.falseText), `twin of «${x.text}» is a true sentence`);
    }
  });

  it('have a distractor that differs and a silent twin that differs from the sentence', () => {
    for (const id of ids()) for (const x of sentencesOf(id)) {
      assert.notEqual(x.choose!.right, x.choose!.wrong, x.text);
      assert.notEqual(x.claim!.falseText, x.text, x.text);
      assert.equal(x.claim!.voiced, false, x.text);
    }
  });

  it('copy no sentence of the Grade 5, 6, 8 (Semester 1), 9 or 10 authored lessons', () => {
    const other = new Set([...G5_ITEM_LESSONS, ...G6_ITEM_LESSONS, ...G8_ITEM_LESSONS, ...G9_ITEM_LESSONS, ...G10_ITEM_LESSONS].flatMap(l => l.items.map(i => norm(i.text))));
    for (const id of ids()) for (const x of sentencesOf(id)) assert.ok(!other.has(norm(x.text)), `${id}: «${x.text}» is already another grade's sentence`);
  });

  it('contain no capitalised name (only a sentence start, I, a family word or a place)', () => {
    const ok = new Set(['I', "I'm", "I'd", "I'll", "I've", 'Dad', 'Mum', 'TV', 'Jordan', 'Amman', 'Aqaba', 'Petra', 'Irbid', 'Sun', 'Moon', 'Earth', 'Mars', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays', 'English', 'French', 'Arabic']);
    for (const id of ids()) for (const x of sentencesOf(id)) {
      x.tokens.forEach((t, i) => {
        const word = t.replace(/[.,?!]+$/, '');
        const startsSentence = i === 0 || /[.?!]$/.test(x.tokens[i - 1]);
        if (/^[A-Z]/.test(word) && !startsSentence) assert.ok(ok.has(word), `${id}: «${x.text}» has «${word}»`);
      });
    }
  });

  // ── u6_l1: comparative and superlative adjectives ──────────────────────────────────────────────────
  it('u6_l1: short adjectives take -er/-est against more/most, from a list with no adjective that takes both', () => {
    const SHORT = new Set(['tall', 'short', 'cold', 'fast', 'big', 'long', 'old', 'young', 'small', 'cheap', 'warm', 'cool', 'hot', 'slow', 'high', 'low', 'new', 'thin', 'wide', 'safe', 'large', 'strong', 'weak', 'dark', 'deep', 'light', 'hard']);
    for (const x of rows('u6_l1', 'short-er-est')) {
      assert.ok(/^\w+(er|est)$/.test(x.choose!.right), `${x.text}: the answer is an -er or -est form`);
      assert.ok(/^(more|most) \w+$/.test(x.choose!.wrong), `${x.text}: the distractor is more or most + adjective`);
      const base = x.choose!.right.replace(/(est|er)$/, '');
      assert.ok(SHORT.has(base) || SHORT.has(base.slice(0, -1)) || SHORT.has(base + 'e'), `${x.text}: «${base}» is not in the short-adjective list`);
    }
  });

  it('u6_l1: long adjectives take more/most against a doubled -er/-est form, from a list', () => {
    const LONG = new Set(['expensive', 'beautiful', 'interesting', 'dangerous', 'comfortable', 'difficult', 'important', 'popular', 'delicious', 'exciting', 'boring', 'crowded', 'useful', 'famous', 'modern']);
    for (const x of rows('u6_l1', 'more-most')) {
      assert.ok(/^(more|most) \w+$/.test(x.choose!.right), x.text);
      const adj = x.choose!.right.split(' ')[1]!;
      assert.ok(LONG.has(adj), `${x.text}: «${adj}» is not in the long-adjective list`);
      assert.ok(x.choose!.wrong.startsWith(adj) && /(er|est)$/.test(x.choose!.wrong), `${x.text}: the distractor is the adjective + er/est`);
    }
  });

  it('u6_l1: irregular forms are set against doubled forms, never farther or further', () => {
    const WRONG = new Set(['gooder', 'goodest', 'badder', 'baddest', 'worser', 'more better', 'most best', 'more worse', 'most worst']);
    for (const x of rows('u6_l1', 'irregular')) {
      assert.ok(/^(better|best|worse|worst)$/.test(x.choose!.right), x.text);
      assert.ok(WRONG.has(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
    }
    for (const x of sentencesOf(L('u6_l1'))) assert.ok(!/\b(farther|further|farthest|furthest)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u6_l1: a comparative has «than» and a superlative has «the»', () => {
    for (const x of sentencesOf(L('u6_l1'))) {
      const r = x.choose!.right;
      const comparative = /^more\b/.test(r) || /er$/.test(r) || r === 'worse';
      assert.ok(comparative ? /\bthan\b/i.test(x.text) : /\bthe\b/i.test(x.text), x.text);
    }
  });

  // ── u6_l4: too and (not) enough ─────────────────────────────────────────────────────────────────────
  it('u6_l4: «too much» goes before an uncountable noun and «too many» before a plural, with nothing between', () => {
    const UNCOUNT = new Set(['water', 'traffic', 'homework', 'noise', 'rice', 'bread', 'milk', 'cheese', 'sugar', 'salt', 'rain', 'snow', 'music', 'pollution', 'smoke', 'dust', 'sand', 'information', 'furniture', 'luggage', 'advice', 'juice', 'butter', 'meat', 'oil', 'heat']);
    const PLURAL = new Set(['people', 'children', 'men', 'women', 'feet', 'teeth', 'mice']);
    for (const x of rows('u6_l4', 'too-much-many')) {
      assert.ok(pair(x) === 'too much|too many' || pair(x) === 'too many|too much', `${x.text}: ${pair(x)}`);
      const t = wordsOf(x.text);
      const i = t.findIndex((w, k) => w === 'too' && (t[k + 1] === 'much' || t[k + 1] === 'many'));
      assert.ok(i >= 0, x.text);
      const noun = t[i + 2] ?? '';
      if (t[i + 1] === 'much') assert.ok(UNCOUNT.has(noun), `${x.text}: «${noun}» is not in the uncountable list`);
      else assert.ok(/s$/.test(noun) || PLURAL.has(noun), `${x.text}: «${noun}» is not a plural`);
    }
  });

  it('u6_l4: «enough» goes before the noun, swapped in the twin, and never with a noun that says «time enough»', () => {
    for (const x of rows('u6_l4', 'enough-noun')) {
      assert.ok(/^enough \w+$/.test(x.choose!.right), x.text);
      assert.equal(x.choose!.wrong, x.choose!.right.split(' ').reverse().join(' '), x.text);
      assert.ok(!/\b(time|room|money|space|reason|courage)\b/i.test(x.text), x.text);
    }
  });

  it('u6_l4: the adjective rows are six «adjective enough» and six «too adjective», never «very» or «much too»', () => {
    const r = rows('u6_l4', 'too-enough-adjective');
    const enoughRows = r.filter(x => /^\w+ enough$/.test(x.choose!.right) && x.choose!.wrong === `enough ${x.choose!.right.split(' ')[0]}`);
    const tooRows = r.filter(x => /^too \w+$/.test(x.choose!.right) && x.choose!.wrong === `too much ${x.choose!.right.split(' ')[1]}`);
    assert.equal(enoughRows.length, 6);
    assert.equal(tooRows.length, 6);
    for (const x of sentencesOf(L('u6_l4'))) assert.ok(!/\b(very|much too)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  // ── the audio list and the registry ─────────────────────────────────────────────────────────────────
  it('send true sentences to the audio list and no twin', () => {
    const spoken = new Set(allGrammarSpoken());
    for (const id of ids()) for (const x of sentencesOf(id)) {
      assert.ok(spoken.has(x.text), x.text);
      assert.ok(!spoken.has(x.claim!.falseText) || sentencesOf(id).some(y => y.text === x.claim!.falseText), `voiced twin ${x.claim!.falseText}`);
    }
  });

  it('are in GRAMMAR_UNITS under Grade 8', () => {
    for (const id of ids()) assert.ok(GRAMMAR_UNITS.some(u => u.lessonId === id), id);
  });
});
