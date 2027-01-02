/**
 * Grade 8 Semester 2 grammar on the authored lessons (docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md):
 * the lessons, their book statements, the item rules and the audio list. The wrongness of a distractor and the force of a
 * marker are a teacher's call on the printed form; these tests only catch a malformed item and the traps the plan names.
 * BUILT lists the lessons written (all ten, in hub order); SIZES pins the sub-topic sizes and kinds of all ten.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRAMMAR_UNITS, allGrammarSpoken, grammarUnit, grammarUnitsForGrade, offeredGrammar, unitSentences } from '../englishGrammar.ts';
import { G8S2_ITEM_LESSONS } from '../englishGrammarG8S2Items.ts';
import { NOT_COVERED_G8 } from '../englishGrammarG8.ts';
import { renderGrammarReviewHtml } from '../englishGrammarReview.ts';
import { G5_ITEM_LESSONS } from '../englishGrammarG5Items.ts';
import { G6_ITEM_LESSONS } from '../englishGrammarG6Items.ts';
import { G8_ITEM_LESSONS } from '../englishGrammarG8Items.ts';
import { G9_ITEM_LESSONS } from '../englishGrammarG9Items.ts';
import { G10_ITEM_LESSONS } from '../englishGrammarG10Items.ts';
import { GRAMMAR_ONLY_LESSONS, hubLesson } from '../englishHub.ts';

const dataFile = () => JSON.parse(readFileSync(new URL('../data/iqra_curriculum_g8_eng_sem2.json', import.meta.url), 'utf8'));
const L = (s: string) => `kbl-g8-eng-s2-nccd-${s}`;

/** Every lesson of the plan, in hub order; all ten are built, so BUILT is ALL written out. */
const ALL = ['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4', 'u8_l1', 'u8_l3', 'u9_l1', 'u9_l4', 'u10_l1', 'u10_l3'];
const BUILT = ['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4', 'u8_l1', 'u8_l3', 'u9_l1', 'u9_l4', 'u10_l1', 'u10_l3'];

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

/** Irregular past forms the guards treat as «spoiled» after to / will / should (never read, put, cut, hit: the same as the base). */
const IRREG_PAST = new Set(['went', 'saw', 'ate', 'took', 'met', 'came', 'ran', 'swam', 'bought', 'brought', 'did', 'had', 'made', 'sat', 'got', 'gave', 'wrote', 'drove', 'rode', 'sang', 'began', 'flew', 'spoke', 'left', 'won', 'lost', 'knew', 'broke', 'chose', 'wore', 'grew', 'threw', 'drew', 'fell']);
/** The base verb of each irregular past, so a guard can check the twin spoils the SAME verb. */
const IRREG_BASE: Record<string, string> = { went: 'go', saw: 'see', ate: 'eat', took: 'take', met: 'meet', came: 'come', ran: 'run', swam: 'swim', bought: 'buy', brought: 'bring', did: 'do', had: 'have', made: 'make', sat: 'sit', got: 'get', gave: 'give', wrote: 'write', drove: 'drive', rode: 'ride', sang: 'sing', began: 'begin', flew: 'fly', spoke: 'speak', left: 'leave', won: 'win', lost: 'lose', knew: 'know', broke: 'break', chose: 'choose', wore: 'wear', grew: 'grow', threw: 'throw', drew: 'draw', fell: 'fall' };
/** A verb form that cannot follow «to», «will» or «should»: -s, -ing, -ed, an irregular past, or «to» + verb. */
const spoiled = (w: string) => /^(to \w+|\w+s|\w+ing|\w+ed)$/.test(w) || IRREG_PAST.has(w);

/** Which subject a be form belongs to: «am» (I only), «is / isn't» (one person or thing), «are / aren't» (we, they, you, a plural, «X and Y»). */
const beNumber = (be: string): 'I' | 'sg' | 'pl' => (/^am\b/i.test(be) ? 'I' : /^(is|isn't)\b/i.test(be) ? 'sg' : 'pl');
/** Plural nouns that do not end in «s»; the helper also takes any subject ending in «s» as plural. */
const IRREG_PLURAL = new Set(['children', 'people', 'men', 'women', 'mice', 'feet', 'teeth', 'police']);
const subjectNumber = (subject: string): 'I' | 'sg' | 'pl' => {
  const s = subject.trim().toLowerCase();
  if (s === 'i') return 'I';
  const last = s.split(/\s+/).pop()!;
  return /^(we|they|you)$|\band\b/.test(s) || /s$/.test(last) || IRREG_PLURAL.has(last) ? 'pl' : 'sg';
};
/** The regular spoiled forms of a base verb (-s, -es, -ies, -ing, -ed, doubled consonant, «to» + verb); the exact ones, never a prefix. */
const inflections = (v: string): Set<string> => {
  const last = v[v.length - 1]!;
  return new Set([v + 's', v + 'es', v.replace(/y$/, 'ies'), v + 'ing', v.replace(/e$/, '') + 'ing', v + last + 'ing', v + 'ed', v + 'd', v.replace(/y$/, 'ied'), v + last + 'ed', `to ${v}`]);
};
/** A be form agrees with its subject (the tests' subjects never end in «s» unless they are plural; irregular plurals are listed). */
const agrees = (subject: string, be: string) => beNumber(be) === subjectNumber(subject);

describe('Grade 8 Semester 2 authored lessons', () => {
  it('are the hub lessons in order, unsigned and offered to nobody', () => {
    assert.deepEqual(BUILT, ALL, 'all ten lessons are built, in hub order');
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
      const adj = [base, base.slice(0, -1), base + 'e'].find(a => SHORT.has(a));
      assert.ok(adj, `${x.text}: «${base}» is not in the short-adjective list`);
      // the distractor is the same adjective in the same degree: -est against most, -er against more
      assert.equal(x.choose!.wrong, `${/est$/.test(x.choose!.right) ? 'most' : 'more'} ${adj}`, x.text);
    }
  });

  it('u6_l1: long adjectives take more/most against a doubled -er/-est form, from a list', () => {
    const LONG = new Set(['expensive', 'beautiful', 'interesting', 'dangerous', 'comfortable', 'difficult', 'important', 'popular', 'delicious', 'exciting', 'boring', 'crowded']);
    for (const x of rows('u6_l1', 'more-most')) {
      assert.ok(/^(more|most) \w+$/.test(x.choose!.right), x.text);
      const adj = x.choose!.right.split(' ')[1]!;
      assert.ok(LONG.has(adj), `${x.text}: «${adj}» is not in the long-adjective list`);
      // the same adjective in the same degree: most + adjective against adjective + est, more + adjective against adjective + er
      // (an adjective in -e takes the suffix without doubling its e: expensive + est = expensivest)
      const suffix = x.choose!.right.startsWith('most') ? 'est' : 'er';
      const forms = [adj + suffix, ...(adj.endsWith('e') ? [adj + suffix.slice(1)] : [])];
      assert.ok(forms.includes(x.choose!.wrong), `${x.text}: the distractor is the adjective + ${suffix}`);
    }
  });

  it('u6_l1: irregular forms are set against doubled forms of the same degree and base, never farther or further', () => {
    // badder and baddest are not used: slang treats them as real words
    const WRONG: Record<string, string[]> = {
      better: ['gooder', 'more better'],
      best: ['goodest', 'most best'],
      worse: ['worser', 'more worse'],
      worst: ['most worst'],
    };
    for (const x of rows('u6_l1', 'irregular')) {
      assert.ok(WRONG[x.choose!.right]?.includes(x.choose!.wrong), `${x.text}: «${x.choose!.right}» against «${x.choose!.wrong}»`);
    }
    for (const x of sentencesOf(L('u6_l1'))) assert.ok(!/\b(farther|further|farthest|furthest)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u6_l1: a comparative has «than» and a superlative has «the» directly before the answer', () => {
    for (const x of sentencesOf(L('u6_l1'))) {
      const r = x.choose!.right;
      const comparative = /^more\b/.test(r) || /er$/.test(r) || r === 'worse';
      if (comparative) assert.ok(/\bthan\b/i.test(x.text), x.text);
      else assert.ok(new RegExp(`\\bthe ${r}\\b`, 'i').test(x.text), x.text);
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

  it('u6_l4: «enough» goes before the noun, the twin is «enough of» and the bare noun, and never with a noun that says «time enough»', () => {
    for (const x of rows('u6_l4', 'enough-noun')) {
      assert.ok(/^enough \w+$/.test(x.choose!.right), x.text);
      const noun = x.choose!.right.split(' ')[1]!;
      assert.equal(x.choose!.wrong, `enough of ${noun}`, x.text);
      assert.ok(!/\b(time|room|money|space|reason|courage)\b/i.test(x.text), x.text);
      assert.ok(!/\bhad enough\b/i.test(x.text), `${x.text}: «had enough of» is English`);
    }
  });

  it('u6_l4: the adjective rows are six «adjective enough» and six «too adjective», each adjective directly after be (too: a contracted be), never «very» or «much too»', () => {
    const r = rows('u6_l4', 'too-enough-adjective');
    const BE = new Set(['is', 'are', 'was', 'were', 'am']);
    const enoughRows = r.filter(x => /^\w+ enough$/.test(x.choose!.right) && x.choose!.wrong === `enough ${x.choose!.right.split(' ')[0]}`);
    const tooRows = r.filter(x => /^too \w+$/.test(x.choose!.right) && x.choose!.wrong === `too much ${x.choose!.right.split(' ')[1]}`);
    assert.equal(enoughRows.length, 6);
    assert.equal(tooRows.length, 6);
    // an adjective, never an adverb: «is tall enough», «is too hot», not «run fast enough»
    for (const x of enoughRows) {
      const t = wordsOf(x.text);
      assert.ok(BE.has(t[t.indexOf(x.choose!.right.split(' ')[0]!) - 1] ?? ''), `${x.text}: the adjective follows a form of be`);
    }
    for (const x of tooRows) {
      const t = wordsOf(x.text);
      // the be is contracted with its subject (It's, I'm, They're, The tea's), so `too` cannot move in front of it and mean «also»
      assert.ok(CONTRACTED_BE.test(t[t.indexOf('too') - 1] ?? ''), `${x.text}: «too adjective» follows a contracted be`);
    }
    for (const x of sentencesOf(L('u6_l4'))) assert.ok(!/\b(very|much too)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  /** The subject of a question («Are you going to…» → «you») or a negative («My brother isn't going to…» → «My brother»), up to `stop`. */
  const subjectOf = (text: string, stop: string) => {
    const q = new RegExp(`^(?:Am|Is|Are) (.+?) ${stop}`).exec(text);
    if (q) return q[1]!;
    return new RegExp(`^(.+?) (?:isn't|aren't|am not) ${stop}`).exec(text)?.[1] ?? null;
  };
  /** A question or negative row: the answer is the be form that agrees with the subject; the twin is a be form that does not, or a do form. */
  const checkBeOrDo = (u: string, topic: string, stop: string) => {
    for (const x of rows(u, topic)) {
      const subject = subjectOf(x.text, stop);
      assert.ok(subject, `${x.text}: no subject found`);
      const { right, wrong } = x.choose!;
      const question = /^(Am|Is|Are)\b/.test(x.text);
      assert.ok(question ? /^(Am|Is|Are)$/.test(right) : /^(isn't|aren't|am not)$/.test(right), `${x.text}: the answer is a be form`);
      assert.ok(agrees(subject!, right), `${x.text}: «${right}» must agree with «${subject}»`);
      if (/^(Do|Does|don't|doesn't)$/.test(wrong)) assert.equal(/^[A-Z]/.test(wrong), question, `${x.text}: «${wrong}» is a do form in the answer's place`);
      else assert.ok(question ? /^(Am|Is|Are)$/.test(wrong) && !agrees(subject!, wrong) : /^(isn't|aren't)$/.test(wrong) && !agrees(subject!, wrong), `${x.text}: «${wrong}» is neither a do form nor a be that disagrees`);
    }
  };

  // ── u7_l1: going to ─────────────────────────────────────────────────────────────────────────────────
  it('u7_l1: every sentence has «going to» and none has will, would or gonna', () => {
    for (const x of sentencesOf(L('u7_l1'))) {
      assert.ok(/\bgoing to\b/.test(x.text), x.text);
      assert.ok(!/\b(will|won't|would|gonna)\b|'ll/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u7_l1: a be-going-to answer is a be form with «going to» that agrees with the subject, set against the wrong be', () => {
    const BE = /^(am|is|are|isn't|aren't) going to$/;
    for (const x of rows('u7_l1', 'be-going-to')) {
      assert.ok(BE.test(x.choose!.right) && BE.test(x.choose!.wrong), `${x.text}: ${pair(x)}`);
      const subject = /^(.+?) (am|is|are|isn't|aren't) going to\b/.exec(x.text)?.[1];
      assert.ok(subject, x.text);
      assert.ok(agrees(subject!, x.choose!.right), `${x.text}: «${x.choose!.right}» must agree with «${subject}»`);
      assert.ok(!agrees(subject!, x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» must not agree with «${subject}»`);
    }
  });

  it('u7_l1: what follows «going to» is never a place or a determiner, in any sub-topic (going to is the future, not motion)', () => {
    for (const x of sentencesOf(L('u7_l1'))) {
      const m = /\bgoing to (\w+)/.exec(x.text);
      assert.ok(m, x.text);
      assert.ok(!/^(school|bed|work|town|class|the|a|an|my|his|her|our|their|your|it|him|them|me|us|home|amman|aqaba|petra|irbid)$/i.test(m![1]!), `${x.text}: «${m![1]}» after going to`);
    }
  });

  it('u7_l1: the going-to-verb answer is the verb right after «going to», spoiled in the twin, and never a place or a noun', () => {
    for (const x of rows('u7_l1', 'going-to-verb')) {
      const m = /\bgoing to (\w+)/.exec(x.text);
      assert.equal(m?.[1], x.choose!.right, x.text);
      assert.ok(!/^(school|bed|work|town|class|the|a|an|my|his|her|our|their|your|it|him|them|me|us|home)$/.test(x.choose!.right), x.text);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not a spoiled verb`);
      // the spoiled form is the same verb, exactly: «buys», «to buy» or its irregular past («bought»)
      const v = x.choose!.right;
      const w = x.choose!.wrong;
      assert.ok(IRREG_PAST.has(w) ? IRREG_BASE[w] === v : inflections(v).has(w), `${x.text}: «${w}» is not a spoiled form of «${v}»`);
    }
  });

  it('u7_l1: a question or a negative keeps «going to», and its answer is the be form that agrees with the subject', () => {
    for (const x of rows('u7_l1', 'questions-negatives')) {
      assert.ok(/^(Am|Is|Are)\b|\b(isn't|aren't|am not)\b/.test(x.text), `${x.text}: a question or a negative with be`);
      assert.ok(/\bgoing to\b/.test(x.claim!.falseText), `${x.text}: the twin keeps «going to»`);
    }
    checkBeOrDo('u7_l1', 'questions-negatives', 'going to\\b');
  });

  // ── u7_l4: Present Continuous for future plans ──────────────────────────────────────────────────────
  const FUTURE = /\b(tomorrow|tonight|next (week|month|year|summer|Friday|weekend|Saturday|Sunday)|this (weekend|evening|afternoon)|on (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/i;

  it('u7_l4: every sentence has a future time and an -ing verb, and never «going to»', () => {
    for (const x of sentencesOf(L('u7_l4'))) {
      assert.ok(FUTURE.test(x.text), `${x.text}: a future time`);
      assert.ok(/\b\w+ing\b/.test(x.text), `${x.text}: an -ing verb`);
      assert.ok(!/\bgoing to\b|\bwill\b|\bwon't\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u7_l4: the form twin is a wrong be or be + a bare verb of the same verb, never a bare present simple or a missing be', () => {
    for (const x of rows('u7_l4', 'form')) {
      assert.ok(/^(am|is|are) \w+ing$/.test(x.choose!.right), `${x.text}: ${pair(x)}`);
      assert.ok(/^(\w+ing|(am|is|are) \w+)$/.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» could be a grammatical present simple`);
      const [rb, rv] = x.choose!.right.split(' ') as [string, string];
      const [wb, wv] = x.choose!.wrong.split(' ') as [string, string | undefined];
      assert.ok(wv, `${x.text}: «${x.choose!.wrong}» must keep a be (a missing be can read as dialect or a caption)`);
      const subject = /^(.+?) (am|is|are) \w+ing\b/.exec(x.text)?.[1];
      assert.ok(subject && agrees(subject, rb), `${x.text}: «${rb}» must agree with «${subject}»`);
      if (wv === rv) assert.ok(!agrees(subject!, wb!), `${x.text}: «${wb}» must not agree with «${subject}»`);
      else {
        // be + the bare verb: the same be, and a verb that is the -ing word without its ending (bake / baking, swim / swimming)
        assert.equal(wb, rb, x.text);
        assert.ok(!/ing$/.test(wv!), `${x.text}: «${wv}» is the bare verb`);
        // exactly the base: the stem, the stem + e (bak → bake), or the stem without a doubled consonant (swimm → swim); never collected or invited
        const stem = rv.slice(0, -3);
        const bases = [stem, stem + 'e', /(.)\1$/.test(stem) ? stem.slice(0, -1) : stem];
        assert.ok(bases.includes(wv!), `${x.text}: «${wv}» is not the bare verb of «${rv}» (${bases.join(' / ')})`);
      }
    }
  });

  it('u7_l4: a question or a negative is set against a be that disagrees or a do form with an -ing verb', () => {
    for (const x of rows('u7_l4', 'questions-negatives')) {
      assert.ok(/^(Am|Is|Are)\b|\b(isn't|aren't|am not)\b/.test(x.text), `${x.text}: a question or a negative with be`);
    }
    checkBeOrDo('u7_l4', 'questions-negatives', '\\w+ing\\b');
  });

  it('u7_l4: a future-marker sentence has tomorrow or next …, answers am/is/are + -ing against that verb\'s past simple or present perfect, never «on Saturday»', () => {
    const marker = /\b(tomorrow|next (week|month|year|summer|Friday|weekend))\b/i;
    const past = /^(\w+ed|went|saw|ate|took|met|came|ran|swam|bought|did|had|made|sat|got|gave|wrote|drove|rode|sang|began|flew|spoke|left|won|lost|knew|broke|chose|wore|grew|threw|drew|fell|(have|has) \w+)$/;
    // the verbs used: [past simple, participle]
    const FORMS: Record<string, [string, string]> = {
      visiting: ['visited', 'visited'], buying: ['bought', 'bought'], seeing: ['saw', 'seen'], painting: ['painted', 'painted'],
      joining: ['joined', 'joined'], writing: ['wrote', 'written'], making: ['made', 'made'], cleaning: ['cleaned', 'cleaned'], leaving: ['left', 'left'],
      arriving: ['arrived', 'arrived'], camping: ['camped', 'camped'], singing: ['sang', 'sung'], fixing: ['fixed', 'fixed'], calling: ['called', 'called'],
    };
    for (const x of rows('u7_l4', 'future-marker')) {
      assert.ok(marker.test(x.text), x.text);
      assert.ok(!/\bon (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/i.test(x.text), `${x.text}: «on <weekday>» is not a marker`);
      assert.ok(/^(am|is|are) \w+ing$/.test(x.choose!.right), `${x.text}: ${pair(x)}`);
      assert.ok(past.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not a past simple or present perfect`);
      // the distractor is the same verb's past simple, or have/has + its participle, with have/has agreeing with the subject
      const [rb, rv] = x.choose!.right.split(' ') as [string, string];
      const f = FORMS[rv];
      assert.ok(f, `${x.text}: «${rv}» is not in the verb table`);
      const subject = /^(.+?) (am|is|are) \w+ing\b/.exec(x.text)?.[1];
      assert.ok(subject && agrees(subject, rb), `${x.text}: «${rb}» must agree with «${subject}»`);
      const have = subjectNumber(subject!) === 'sg' ? 'has' : 'have';
      assert.ok([f![0], `${have} ${f![1]}`].includes(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not «${f![0]}» or «${have} ${f![1]}»`);
    }
  });

  // ── u8_l1: will / won't ─────────────────────────────────────────────────────────────────────────────
  it('u8_l1: every sentence and twin keeps will or won\'t, and none has would, going to or a contraction', () => {
    for (const x of sentencesOf(L('u8_l1'))) {
      assert.ok(/\b(will|won't)\b/i.test(x.text), x.text);
      assert.ok(/\b(will|won't)\b/i.test(x.claim!.falseText), `the twin of «${x.text}» must keep will or won't`);
      assert.ok(!/\b(would|gonna)\b|going to|'ll/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u8_l1: will-form and wont answer will/won\'t + verb and spoil the verb, keeping the modal', () => {
    for (const x of [...rows('u8_l1', 'will-form'), ...rows('u8_l1', 'wont')]) {
      const [rm, rv] = x.choose!.right.split(' ');
      const [wm, wv] = x.choose!.wrong.split(' ');
      assert.ok(/^(will|won't)$/.test(rm!) && rv, `${x.text}: ${pair(x)}`);
      assert.equal(wm, rm, `${x.text}: the twin keeps «${rm}»`);
      assert.ok(spoiled(x.choose!.wrong.slice(rm!.length + 1)), `${x.text}: «${x.choose!.wrong}» does not spoil the verb`);
    }
    for (const x of rows('u8_l1', 'will-form')) assert.equal(x.choose!.right.split(' ')[0], 'will', x.text);
    for (const x of rows('u8_l1', 'wont')) assert.equal(x.choose!.right.split(' ')[0], "won't", x.text);
  });

  it('u8_l1: a will-question answers the verb, never the modal, and spoils it', () => {
    for (const x of rows('u8_l1', 'will-questions')) {
      assert.ok(!/^(will|Will|won't)$/.test(x.choose!.right), `${x.text}: the answer is the verb, not the modal`);
      assert.ok(/\?$/.test(x.text), x.text);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
    }
  });

  /**
   * Irregular past forms that are also a base verb or a noun of their own («will saw the wood», «will left», «will drove», «will fell a tree»,
   * «will found a company», «will lay bricks»): never used as a twin. A hand list of the pasts in this file's IRREG_PAST and the common ones
   * beside it, not every English word; a new irregular twin is checked by eye on the printed form.
   */
  const PAST_THAT_IS_ALSO_A_WORD = new Set(['saw', 'left', 'drove', 'fell', 'found', 'wound', 'bound', 'lay', 'rose', 'bore', 'shed', 'rang', 'sat', 'spoke']);

  it('u8_l1: the twin spoils the SAME verb, exactly, and never with a past that is another real verb', () => {
    for (const x of [...rows('u8_l1', 'will-form'), ...rows('u8_l1', 'wont')]) {
      const rv = x.choose!.right.split(' ')[1]!;
      const wv = x.choose!.wrong.slice(x.choose!.right.split(' ')[0]!.length + 1);
      assert.ok(IRREG_PAST.has(wv) ? IRREG_BASE[wv] === rv : inflections(rv).has(wv), `${x.text}: «${wv}» is not a spoiled form of «${rv}»`);
      assert.ok(!PAST_THAT_IS_ALSO_A_WORD.has(wv), `${x.text}: «${wv}» is also a verb`);
    }
    for (const x of rows('u8_l1', 'will-questions')) {
      const v = x.choose!.right;
      const w = x.choose!.wrong;
      assert.ok(IRREG_PAST.has(w) ? IRREG_BASE[w] === v : inflections(v).has(w), `${x.text}: «${w}» is not a spoiled form of «${v}»`);
      assert.ok(!PAST_THAT_IS_ALSO_A_WORD.has(w), `${x.text}: «${w}» is also a verb`);
      // no -ing twin in a question: «Will you coming?» is not standard English, though it is heard
      assert.ok(![v + 'ing', v.replace(/e$/, '') + 'ing', v + v.slice(-1) + 'ing'].includes(w), `${x.text}: «${w}» is an -ing twin`);
    }
  });

  it('u8_l1: a will-question is will + subject + verb (yes/no) or wh + will + subject + verb, and the twin only spoils that verb', () => {
    const SUBJ = '(?:(?:the|your|my|our) \\w+|\\w+)';
    for (const x of rows('u8_l1', 'will-questions')) {
      const v = x.choose!.right;
      const shapes = [
        new RegExp(`^Will ${SUBJ} ${v}\\b`), // Will it rain…?  Will your sister join…?
        new RegExp(`^(What|Where|When|How|Why) will ${SUBJ} ${v}\\b`), // What will you do…?  When will the bell ring?
        new RegExp(`^Who will ${v}\\b`), // Who will bring…?
        new RegExp(`^Which \\w+ will ${v}\\b`), // Which class will use…?
      ];
      assert.ok(shapes.some(r => r.test(x.text)), `${x.text}: «${v}» is not the verb right after will + subject`);
      assert.equal(x.claim!.falseText, x.text.replace(v, x.choose!.wrong), x.text);
    }
  });

  it('u8_l1: the question twins are varied: -s, a past (-ed or irregular) and to + verb all occur, never only -s', () => {
    const w = rows('u8_l1', 'will-questions').map(x => x.choose!.wrong);
    assert.ok(w.filter(y => /^\w+s$/.test(y) && !IRREG_PAST.has(y)).length <= 6, 'at most six -s twins');
    assert.ok(w.filter(y => /^to \w+$/.test(y)).length >= 2, 'to + verb twins');
    assert.ok(w.filter(y => /^\w+ed$/.test(y)).length >= 2, '-ed twins');
    assert.ok(w.filter(y => IRREG_PAST.has(y)).length >= 2, 'irregular past twins');
  });

  it('u8_l1: «Dad» appears in at most two statement rows', () => {
    const n = [...rows('u8_l1', 'will-form'), ...rows('u8_l1', 'wont')].filter(x => /\bDad\b/.test(x.text)).length;
    assert.ok(n <= 2, `Dad is in ${n} statement rows`);
  });

  it('u8_l1: the lesson note names only spoilings the rows have (will rains, will to arrive, won\'t being), and there is a row with an if clause', () => {
    const all = sentencesOf(L('u8_l1'));
    const has = (p: string) => all.some(x => pair(x) === p);
    assert.ok(has('will rain|will rains'));
    assert.ok(has('will arrive|will to arrive'));
    assert.ok(has("won't be|won't being"));
    assert.ok(all.some(x => /^If /.test(x.text)), 'a first-conditional style row');
  });

  // ── u8_l3: adverbs of manner ────────────────────────────────────────────────────────────────────────
  const adjectiveOf = (adverb: string) => [adverb.slice(0, -2), adverb.slice(0, -3) + 'y', adverb.slice(0, -1) + 'e', adverb.slice(0, -1)];

  it('u8_l3: no sentence or twin has hardly, lately, nearly, friendly or a linking verb', () => {
    for (const x of sentencesOf(L('u8_l3'))) {
      assert.ok(!/\b(hardly|lately|nearly|friendly|daily|likely|lovely|lively|lonely|ugly|silly|only)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      assert.ok(!/\b(look|looks|looked|feel|feels|felt|seem|seems|seemed|smell|smells|taste|tastes|sound|sounds|get|gets|become|becomes|stay|stays|keep|keeps)\b/i.test(x.text), `${x.text}: a linking verb`);
    }
  });

  it('u8_l3: an ly-forms answer is an -ly adverb set against its adjective', () => {
    for (const x of rows('u8_l3', 'ly-forms')) {
      assert.ok(/^\w+ly$/.test(x.choose!.right), x.text);
      assert.ok(adjectiveOf(x.choose!.right).includes(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not the adjective of «${x.choose!.right}»`);
    }
  });

  /** The pinned adverb + verb of each ly-forms row that puts the adverb BEFORE its verb. */
  const PRE_VERB: Record<string, string> = {
    politely: 'thanked', carefully: 'crossed', bravely: 'climbed', cleverly: 'fixed', generously: 'shared', cheerfully: 'sang',
    happily: 'chased', noisily: 'moved', hungrily: 'ate', sleepily: 'rubbed', eagerly: 'opened', neatly: 'folded',
  };
  /** The only two ly-forms rows with the adverb AFTER the verb and its object, because their adjective is not standard English there. */
  const POST_VERB = new Set(['patiently', 'gracefully']);

  it('u8_l3: an ly-forms adjective is never a standard-English adverb, and the adverb stands right before its pinned verb or is one of the two declared post-verb rows', () => {
    // «drive slow», «speak quiet», «write neat»: a flat adverb said in casual speech is not a standard-English twin to exclude
    const FLAT = new Set(['slow', 'quick', 'loud', 'quiet', 'soft', 'tight', 'close', 'clear', 'cheap', 'safe', 'easy', 'right', 'wrong', 'deep', 'fair', 'fine', 'direct', 'wide', 'high', 'low', 'late', 'straight', 'sharp', 'bright', 'free', 'thin', 'hard', 'fast', 'early', 'bad', 'real', 'good', 'gentle', 'calm', 'kind', 'sure']);
    /** Flat adverbs in casual speech, so only ever placed before the verb: word 2 or 3 of the sentence. */
    const BEFORE_VERB = new Set(['careful', 'neat', 'polite']);
    const seen = new Set<string>();
    for (const x of rows('u8_l3', 'ly-forms')) {
      const adv = x.choose!.right;
      const adj = x.choose!.wrong;
      const t = wordsOf(x.text);
      const i = t.indexOf(adv);
      assert.ok(i >= 1, x.text);
      seen.add(adv);
      assert.ok(!FLAT.has(adj), `${x.text}: «${adj}» is said as an adverb in casual speech`);
      if (BEFORE_VERB.has(adj)) assert.ok(i === 1 || i === 2, `${x.text}: «${adj}» is risky after the verb, so the adverb is word 2 or 3`);
      if (adv in PRE_VERB) assert.equal(t[i + 1], PRE_VERB[adv], `${x.text}: «${adv}» must be right before «${PRE_VERB[adv]}»`);
      else {
        assert.ok(POST_VERB.has(adv), `${x.text}: «${adv}» is after the verb and is not one of the declared post-verb adverbs`);
        assert.equal(i, t.length - 1, `${x.text}: a post-verb adverb ends the sentence`);
      }
    }
    assert.deepEqual([...seen].sort(), [...Object.keys(PRE_VERB), ...POST_VERB].sort(), 'exactly the 12 pre-verb and 2 post-verb adverbs');
  });

  it('u8_l3: Build has one order: after a pre-verb adverb the sentence is verb + object and nothing movable (no preposition), so no other order has the same first and last word', () => {
    const PREP = new Set(['in', 'at', 'on', 'by', 'with', 'for', 'to', 'from', 'into', 'near', 'down', 'across', 'before', 'after', 'under', 'over', 'during', 'through', 'around', 'behind', 'between', 'inside', 'outside', 'up', 'off', 'of', 'about', 'together', 'today', 'tonight', 'tomorrow', 'now', 'soon']);
    for (const x of rows('u8_l3', 'ly-forms')) {
      const t = wordsOf(x.text);
      const i = t.indexOf(x.choose!.right);
      if (x.choose!.right in PRE_VERB) for (const w of t.slice(i + 2)) assert.ok(!PREP.has(w), `${x.text}: «${w}» after the verb can move, so the adverb has a second valid order`);
    }
    for (const x of rows('u8_l3', 'adjective-or-adverb')) {
      const t = wordsOf(x.text);
      // nothing after the adjective's own complement can be moved to the front: the last words are the adjective's noun, its complement or the end
      assert.ok(!/^(today|tonight|tomorrow|now|soon|yesterday)$/.test(t[t.length - 1]!), `${x.text}: a final time word can move to the front`);
    }
  });

  it('u8_l1, u8_l3, u9_l1, u9_l4, u10_l1 and u10_l3: no listed premodifier, place or day name, unlike-determiner pair, trailing adverb after two noun phrases or bare mass noun gives a second Build order (same first and last word)', () => {
    // «The tall firefighter bravely climbed the ladder», «My tidy cousin has a bedroom», «My English cousin reads very well» and «The fast river flows
    // after rain» are also valid English with the same first and last word, and Build compares the exact string. A modifier is therefore only allowed
    // in a row with one determiner-led noun phrase, «fast» ends its sentence, and a word that is both a language and an adjective is never used.
    const DET = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'our', 'their', 'its']);
    const MODS = new Set(['tall', 'short', 'old', 'new', 'young', 'big', 'small', 'little', 'heavy', 'hot', 'cold', 'wet', 'narrow', 'wide', 'fresh', 'baby', 'bus', 'swimming', 'red', 'blue', 'green', 'strong', 'dark']);
    const LANGUAGES = new Set(['english', 'french', 'arabic']);
    const PRONOUN_SUBJECT = new Set(['i', 'you', 'he', 'she', 'we', 'they', 'it']);
    const DET_MORE = new Set(['which', 'this', 'that', 'these', 'those', 'some', 'every', 'each']);
    const TRAIL = new Set(['again', 'first', 'soon', 'today', 'tomorrow', 'tonight', 'now', 'later', 'together', 'too', 'yet', 'already', 'there', 'here', 'outside', 'home']);
    const PROPER = new Set(['aqaba', 'amman', 'petra', 'irbid', 'jordan', 'saturday', 'sunday', 'monday', 'friday', 'thursday']);
    const PREPS = new Set(['in', 'to', 'at', 'on', 'from', 'near', 'of', 'for']);
    const BARE_MASS = new Set(['bread', 'cake', 'rice', 'milk', 'fruit', 'juice', 'homework', 'sugar', 'salt', 'soup', 'traffic', 'sand', 'food', 'meat', 'tea', 'coffee', 'music', 'paper']);
    for (const id of ['u8_l1', 'u8_l3', 'u9_l1', 'u9_l4', 'u10_l1', 'u10_l3']) for (const x of sentencesOf(L(id))) {
      const t = wordsOf(x.text);
      const dets = t.filter(w => DET.has(w)).length;
      assert.ok(!t.some(w => LANGUAGES.has(w)), `${x.text}: a language word can also be an adjective («My English cousin»)`);
      const mod = t.find(w => MODS.has(w));
      if (mod) assert.ok(dets <= 1, `${x.text}: «${mod}» can move to another noun phrase (${dets} determiner-led phrases)`);
      // A listed modifier with no determiner at all («How should children learn new words?» → «How should new children learn words?») needs a pronoun
      // subject, so that the row holds only one noun phrase the modifier could join.
      if (mod && dets === 0) assert.ok(t.some(w => PRONOUN_SUBJECT.has(w)), `${x.text}: «${mod}» in a row with no determiner and no pronoun subject can move to another bare noun phrase`);
      // an attributive answer adjective (after a/an) is a premodifier too
      if (x.patternId === 'adjective-or-adverb' && /\b(a|an) \w+$/.test(t.slice(0, t.indexOf(x.choose!.right) + 1).join(' '))) assert.ok(dets <= 1, `${x.text}: «${x.choose!.right}» can move to another noun phrase`);
      // «fast» is a premodifier too («the fast river»), so it ends its sentence («well» stands in very / so / how / as frames, checked above)
      if (x.patternId === 'irregular-adverbs' && x.choose!.right === 'fast') assert.equal(t[t.length - 1], 'fast', `${x.text}: «fast» must end the sentence`);
      // A place or day name beside an adjective or without a preposition can become a modifier («My Aqaba cousins will visit soon», «a night in quiet
      // Aqaba»): it follows a preposition and the row has no attributive adjective or listed modifier. A name that is the LAST word («visited Petra.»)
      // is exempt: its tile carries the full stop, so every order ends with it and it cannot modify a later word.
      t.forEach((w, n) => {
        if (n === 0 || n === t.length - 1 || !PROPER.has(w)) return;
        assert.ok(PREPS.has(t[n - 1]!), `${x.text}: «${w}» after «${t[n - 1]}» without a preposition can become a modifier`);
        assert.ok(!mod && !/\b(a|an) \w+ (night|day|morning)\b|\b(a|an) \w+$/.test(t.slice(0, n).join(' ')), `${x.text}: «${w}» in a row with an adjective («a night in quiet Aqaba»)`);
      });
      // Two noun phrases with different determiners around the verb swap («Will the sister join your club?»): only a row that starts with its determiner is exempt (the swap changes the first word).
      const distinct = new Set(t.filter(w => DET.has(w)));
      if (!DET.has(t[0]!)) assert.ok(distinct.size <= 1, `${x.text}: two different determiners (${[...distinct].join(', ')}) can swap`);
      // Two determiner-led noun phrases with a trailing adverb keep the same first and last word when their nouns swap («My brother won't forget his keys again», «Which class will use the hall first?»)
      const detCount = t.filter(w => DET.has(w) || DET_MORE.has(w)).length;
      if (detCount >= 2) assert.ok(!TRAIL.has(t[t.length - 1]!), `${x.text}: two noun phrases and a trailing «${t[t.length - 1]}» let the nouns swap with the same first and last word`);
      // A bare mass noun after the verb can turn into a noun modifier of the subject («The bread shop won't sell today»)
      t.forEach((w, n) => {
        if (n > 0 && BARE_MASS.has(w)) assert.ok(DET.has(t[n - 1]!) || PREPS.has(t[n - 1]!) || MODS.has(t[n - 1]!), `${x.text}: bare «${w}» can become a noun modifier`);
      });
    }
  });

  /**
   * Build compares the exact word order, and the first and last tile are fixed (the capital and the full stop), so a row has a second
   * valid order only when two movable pieces sit in the middle. The generic Build guard above does not run on Units 6 and 7 (its list of
   * modifiers and bare nouns is a poor fit for comparatives, too/enough and going to), so these are the shapes those units had, each with
   * the old row it caught at the final review. A reviewer who finds another shape adds it here and a row that breaks it.
   */
  const ATTRIBUTIVE = new Set(['tall', 'short', 'old', 'new', 'young', 'big', 'small', 'little', 'heavy', 'hot', 'cold', 'wet', 'narrow', 'wide', 'fresh', 'red', 'blue', 'green', 'strong', 'dark', 'warm', 'fast', 'long', 'cheap']);
  const SUBJECT_PRONOUN = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they', 'this', 'that']);
  const BE_WORD = new Set(['is', 'are', 'am', 'was', 'were']);
  const PLACE_OR_TIME = new Set(['in', 'at', 'on', 'inside', 'outside', 'near', 'behind', 'under', 'beside', 'across', 'today', 'yesterday', 'tomorrow', 'tonight', 'now', 'here', 'there', 'after', 'before', 'during']);
  const DETERMINER = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'our', 'their', 'its', 'this', 'that', 'these', 'those']);
  /** A be contracted with its subject: one tile, so `too` cannot sit between them (It's, I'm, They're, The tea's). */
  const CONTRACTED_BE = /^\w+'(s|m|re)$/;
  /** A subject pronoun that opens a relative clause after a noun: «the best swimmer I know». */
  const RELATIVE_SUBJECT = new Set(['i', 'you', 'we', 'they', 'he', 'she']);
  /** The only words a `more <adjective>` row may hold besides «more», the adjective and «than»: pronouns and be. With any noun the adjective moves to it and `more` is left alone («Her interesting story is more than his»). */
  const MORE_CLOSED = new Set(['it', 'this', 'that', 'these', 'those', 'is', 'was', 'are', 'than', 'his', 'hers', 'mine', 'yours', 'ours', 'theirs', 'him', 'them', 'us', 'me']);
  /** Nouns a `more <adjective>` row may hold anyway: none. A reviewer who accepts one adds it here, with the reason. */
  const MORE_NOUN_EXCEPTIONS = new Set<string>();
  /** A verb that is also an adjective or a noun modifier: after «going to» and before a determiner it turns «going to» into motion («going to tidy his shop» builds as «going to his tidy shop»). «paint» is not listed: «She is going to paint her room blue» ends in a complement that «her paint room» cannot take. */
  const VERB_ADJ = new Set(['clean', 'tidy', 'open', 'dry', 'warm', 'empty', 'calm', 'cool', 'free', 'ready', 'slow', 'clear', 'close', 'fresh', 'knit', 'cut', 'love', 'sing', 'water', 'dust', 'climb', 'hike', 'jump', 'swim', 'run', 'walk', 'dive', 'drive', 'jog', 'ride', 'iron', 'wash']);
  /** A word after which a superlative has no noun to modify: «the oldest in our family», «the shortest of all». */
  const PREPOSITION = new Set(['in', 'of', 'on', 'at', 'for', 'to', 'than', 'from', 'with', 'by']);
  /** The reason a Units 6-7 row can be built in a second way with the same first and last tile, or null. */
  const secondBuildOrder = (u: string, topic: string, text: string, right: string): string | null => {
    const t = wordsOf(text);
    const answer = right.toLowerCase().split(' ');
    // two attributive adjectives and «one»: «The blue bag … the red one» / «The red bag … the blue one»
    const one = t.findIndex(w => w === 'one' || w === 'ones');
    if (one >= 0 && t.slice(0, one).filter(w => ATTRIBUTIVE.has(w) || answer.includes(w)).length >= 2) return 'two adjectives and «one» can swap';
    // better / worse with a time or place phrase: «The weather today is worse than yesterday»
    if (u === 'u6_l1' && /^(better|worse)$/.test(right)) { const w = t.find(x => PLACE_OR_TIME.has(x)); if (w) return `«${w}» phrase beside better/worse can move`; }
    // `too` after a subject noun phrase or pronoun and before a verb or be means «also» and can move there: «We too have many books in this bag», «The box too is heavy to lift»,
    // «There too were many tests». The only safe places are a question («Are there too…»), a contracted be («There's too much noise», «It's too heavy»), which is one tile with
    // its subject, and an imperative («Don't eat too much salt»), which has no subject.
    if ((u === 'u6_l4' || u === 'u8_l3') && t.includes('too')) {
      const k = t.indexOf('too');
      const before = t[k - 1] ?? '';
      const imperative = /^(please )?don't /i.test(text);
      if (!(before === 'there' || CONTRACTED_BE.test(before) || imperative)) return `«${before} too» can move in front of its subject and mean «also»`;
      // a too much / too many row ends at its noun: a time or place phrase after it lets `too` hop behind the noun («many cars too in the city», «There too were many tests this week»)
      if (topic === 'too-much-many' && t.length - k !== 3) return 'a phrase after the noun lets too hop behind it';
      // a «too» + adjective row continues only with «to» + verb: «They're small too now», «That's difficult too for us»
      if (topic === 'too-enough-adjective' && t[k + 2] !== undefined && t[k + 2] !== 'to') return `«${t[k + 2]}» after the adjective lets too hop behind the adjective`;
    }
    // «He is going to carry the boxes after school» also builds as «…carry boxes after the school»: the determiner hops to the bare noun after the preposition
    {
      const k = t.findIndex((w, i) => DETERMINER.has(w) && /s$/.test(t[i + 1] ?? '') && /^(after|before|at|in|on|during|near)$/.test(t[i + 2] ?? '') && t[i + 3] !== undefined && !DETERMINER.has(t[i + 3]!));
      if (k >= 0) return `the determiner «${t[k]}» can hop to «${t[k + 3]}» after «${t[k + 2]}»`;
    }
    // «We have a lazy cat at home» also builds as «We have a cat lazy at home»: a postposed adjective with its own phrase
    if (u === 'u8_l3' && topic === 'adjective-or-adverb' && t.some((w, i) => (w === 'a' || w === 'an') && PREPOSITION.has(t[i + 3] ?? ''))) return 'a phrase after «a adjective noun» lets the adjective follow the noun';
    // a `more <adjective>` row holds no noun: the adjective moves to it and «more» stays alone («Her interesting story is more than his»)
    if (u === 'u6_l1' && /^more \w+$/.test(right)) {
      const noun = t.find(w => !right.split(' ').includes(w) && !MORE_CLOSED.has(w) && !MORE_NOUN_EXCEPTIONS.has(w));
      if (noun) return `«${noun}» is a noun the adjective can move to`;
    }
    // a superlative: the degree word must have no second noun to move to
    if (u === 'u6_l1' && (/^most \w+$/.test(right) || /^(\w+est|worst)$/.test(right))) {
      const a = right.split(' ');
      const at = t.findIndex((_, i) => a.every((q, j) => t[i + j] === q));
      const after = t.slice(at + a.length);
      // a relative clause after the noun: «the best swimmer I know» also builds as «the swimmer I best know»
      if (after.slice(1).some(w => RELATIVE_SUBJECT.has(w))) return 'a relative clause lets the superlative move next to its verb';
      // a noun after the superlative and another determiner later: «the best book in the library» also builds as «the book in the best library»
      if (after.length > 0 && !PREPOSITION.has(after[0]!) && after.some(w => DETERMINER.has(w))) return 'a second noun phrase lets the superlative move into it';
      // an adjective or colour in the subject stands as a noun and the real noun moves after the superlative: «The blue is the shortest pen of all» for «The blue pen is the shortest of all»
      const subjectBe = t.findIndex(w => BE_WORD.has(w));
      if (t.slice(0, subjectBe).some(w => ATTRIBUTIVE.has(w))) return 'a colour or adjective in the subject can stand as a noun, and the noun moves after the superlative';
      // This/That + be + the superlative + a noun: the noun moves next to the demonstrative («That road is the longest in town» for «That is the longest road in town»)
      if (/^(this|that)$/.test(t[0]!) && BE_WORD.has(t[1]!) && after.length > 0 && !PREPOSITION.has(after[0]!)) return 'the noun after the superlative can move next to «This/That»';
    }
    if (topic === 'too-enough-adjective') {
      const be = t.findIndex(w => BE_WORD.has(w) || CONTRACTED_BE.test(w));
      // a noun phrase after «enough»: «This is big enough for my books» also builds as «This is enough for my big books»
      if (/ enough$/.test(right) && t.slice(t.indexOf('enough') + 1).some(w => DETERMINER.has(w))) return 'a noun phrase after enough lets the adjective move into it';
      // a noun subject + be + adjective + enough: the adjective moves in front of the noun («The strong boy is enough to lift it»)
      if (/ enough$/.test(right) && !(be === 1 && SUBJECT_PRONOUN.has(t[0]!))) return 'a noun subject lets the adjective move before it (enough)';
      // a premodifier in a «too» row swaps with the predicate adjective («My small coat is too old now»)
      if (/^too /.test(right) && t.slice(0, be).some(w => ATTRIBUTIVE.has(w))) return 'a premodifier can swap with the adjective after too';
    }
    // «I am not going to tell» has the second order «I am going to not tell»: only isn't and aren't
    if (u === 'u7_l1' && t.includes('not')) return '«not» can move after going to';
    // «My uncle is going to tidy his shop» also builds as «My uncle is going to his tidy shop»: the verb is an adjective and moves past the determiner
    if (u === 'u7_l1') {
      const g = t.indexOf('going');
      if (g >= 0 && t[g + 1] === 'to' && VERB_ADJ.has(t[g + 2] ?? '') && DETERMINER.has(t[g + 3] ?? '')) return `«going to ${t[g + 2]} ${t[g + 3]}» can be read as motion: the verb moves past the determiner`;
    }
    if (u === 'u7_l4') {
      // an -ing verb with a place phrase: «are swimming at the club» / «are at the swimming club», «are playing outside» / «are outside playing»
      const w = t.find(x => /^(in|at|inside|outside|near|behind|under|beside|across|with)$/.test(x));
      if (w) return `a «${w}» phrase can move around the -ing verb`;
      // «I am baking a cake for Dad» also builds as «I am baking Dad a cake for» (dative shift), and «Mum is leaving for Irbid» as «Mum is leaving Irbid for»: no «for» phrase in the lesson
      if (t.includes('for')) return 'a «for» phrase can swap with the object (dative shift) or with a place';
      // «you» is subject and object alike, so it swaps with another noun phrase before the marker («Are the children reading to you tomorrow?»)
      if ((t.includes('you') || t.includes('it')) && t.some(x => DETERMINER.has(x))) return '«you» can swap with another noun phrase';
    }
    return null;
  };
  /** The rows the final review found with a second Build order: each must be caught, or the guard above is vacuous. */
  const OLD_BUILD_ROWS: [string, string, string, string][] = [
    ['u6_l1', 'short-er-est', 'The blue bag is cheaper than the red one.', 'cheaper'],
    ['u6_l1', 'short-er-est', 'The red car is the fastest one.', 'fastest'],
    ['u6_l1', 'irregular', 'My new bike is better than my old one.', 'better'],
    ['u6_l1', 'irregular', 'The weather is worse today than yesterday.', 'worse'],
    ['u6_l1', 'irregular', 'Traffic is worse in Amman than in Aqaba.', 'worse'],
    ['u6_l4', 'too-enough-adjective', 'My brother is tall enough to reach the shelf.', 'tall enough'],
    ['u6_l4', 'too-enough-adjective', 'The water is warm enough for the children.', 'warm enough'],
    ['u6_l4', 'too-enough-adjective', 'This bag is big enough for my books.', 'big enough'],
    ['u6_l4', 'too-enough-adjective', 'The boy is strong enough to lift it.', 'strong enough'],
    ['u6_l4', 'too-enough-adjective', 'My bike is fast enough to win.', 'fast enough'],
    ['u6_l4', 'too-enough-adjective', 'My old coat is too small now.', 'too small'],
    // the final-round rows (2027-01-02): a relative clause or a second determiner after a superlative, a noun phrase after «enough», and `too` that can mean «also»
    ['u6_l1', 'more-most', 'Petra is the most beautiful place I have visited.', 'most beautiful'],
    ['u6_l1', 'irregular', 'She is the best swimmer I know.', 'best'],
    ['u6_l1', 'irregular', 'This is the worst film I have seen.', 'worst'],
    ['u6_l1', 'short-er-est', 'He is the strongest boy in our team.', 'strongest'],
    ['u6_l1', 'more-most', 'That is the most dangerous street in the city.', 'most dangerous'],
    ['u6_l1', 'more-most', 'It was the most exciting match of the year.', 'most exciting'],
    ['u6_l1', 'irregular', 'This is the best book in the library.', 'best'],
    ['u6_l1', 'irregular', 'He is the best cook in the family.', 'best'],
    ['u6_l1', 'irregular', 'It was the worst meal of the week.', 'worst'],
    ['u6_l1', 'irregular', 'This is the worst song on the album.', 'worst'],
    ['u6_l4', 'too-enough-adjective', 'This is big enough for my books.', 'big enough'],
    ['u6_l4', 'too-enough-adjective', 'She is tall enough to reach the shelf.', 'tall enough'],
    ['u6_l4', 'too-enough-adjective', 'The box is too heavy to lift.', 'too heavy'],
    ['u6_l4', 'too-enough-adjective', 'The tea is too hot to drink.', 'too hot'],
    ['u6_l4', 'too-enough-adjective', 'My coat is too small now.', 'too small'],
    ['u6_l4', 'too-enough-adjective', 'I am too tired to play football.', 'too tired'],
    ['u6_l4', 'too-enough-adjective', 'The test was too difficult for the class.', 'too difficult'],
    ['u6_l4', 'too-enough-adjective', 'The soup is too salty to eat.', 'too salty'],
    ['u6_l4', 'too-much-many', 'We have too many books in this bag.', 'too many'],
    ['u6_l4', 'too-much-many', 'Mum put too much salt in the soup.', 'too much'],
    ['u6_l4', 'too-much-many', 'The teacher gave us too many tests.', 'too many'],
    ['u6_l4', 'too-much-many', 'The city has too much pollution.', 'too much'],
    ['u6_l4', 'too-much-many', 'We have too much homework today.', 'too much'],
    ['u6_l4', 'too-much-many', 'My sister has too many shoes.', 'too many'],
    ['u6_l4', 'too-much-many', 'You have too much luggage.', 'too much'],
    ['u6_l4', 'too-much-many', 'We had too much rain last winter.', 'too much'],
    ['u6_l4', 'too-much-many', 'The children ate too many sweets.', 'too many'],
    // fix round 1 (2027-01-02): a demonstrative + be + superlative + noun, `too` that hops behind a time or place phrase, a noun for the adjective of a `more` row, `too` + adjective + a non-«to» phrase
    ['u6_l1', 'short-er-est', 'That is the longest road in town.', 'longest'],
    ['u6_l1', 'short-er-est', 'This is the deepest pool in town.', 'deepest'],
    ['u6_l1', 'more-most', 'That is the most dangerous street in Irbid.', 'most dangerous'],
    ['u6_l1', 'more-most', 'This is the most crowded beach in Aqaba.', 'most crowded'],
    ['u6_l1', 'irregular', 'This is the best book in class.', 'best'],
    ['u6_l1', 'irregular', 'This is the worst film here.', 'worst'],
    ['u6_l1', 'irregular', 'This is the worst song of all.', 'worst'],
    ['u6_l1', 'short-er-est', 'The blue pen is the shortest of all.', 'shortest'],
    ['u6_l1', 'more-most', 'Her story is more interesting than his.', 'more interesting'],
    ['u6_l1', 'more-most', 'Her dress is more beautiful than mine.', 'more beautiful'],
    ['u6_l1', 'more-most', 'My bed is more comfortable than the floor.', 'more comfortable'],
    ['u6_l1', 'more-most', 'Sleep is more important than TV.', 'more important'],
    ['u6_l1', 'more-most', 'Fresh bread is more delicious than old bread.', 'more delicious'],
    ['u6_l1', 'more-most', 'The lesson was more boring than the video.', 'more boring'],
    ['u6_l1', 'more-most', 'A taxi is more expensive than a bus.', 'more expensive'],
    ['u6_l4', 'too-enough-adjective', "They're too small now.", 'too small'],
    ['u6_l4', 'too-enough-adjective', "That's too difficult for us.", 'too difficult'],
    ['u6_l4', 'too-much-many', 'There is too much traffic on this road.', 'too much'],
    ['u6_l4', 'too-much-many', 'Are there too many books in this bag?', 'too many'],
    ['u6_l4', 'too-much-many', 'There is too much noise in this room.', 'too much'],
    ['u6_l4', 'too-much-many', 'There are too many people on the bus.', 'too many'],
    ['u6_l4', 'too-much-many', 'Is there too much salt in the soup?', 'too much'],
    ['u6_l4', 'too-much-many', 'There were too many tests this week.', 'too many'],
    ['u6_l4', 'too-much-many', 'There is too much pollution in the city.', 'too much'],
    ['u6_l4', 'too-much-many', 'There are too many cars in the city.', 'too many'],
    ['u6_l4', 'too-much-many', 'There is too much homework today.', 'too much'],
    ['u6_l4', 'too-much-many', 'There are too many shoes in my room.', 'too many'],
    ['u6_l4', 'too-much-many', 'There is too much luggage in the car.', 'too much'],
    ['u6_l4', 'too-much-many', 'There are too many mistakes on this page.', 'too many'],
    ['u6_l4', 'too-much-many', 'There was too much rain last winter.', 'too much'],
    ['u6_l4', 'too-much-many', 'There are too many sweets in the bowl.', 'too many'],
    ['u6_l4', 'too-much-many', 'I drank too much water after the game.', 'too much'],
    ['u6_l4', 'too-much-many', 'He eats too much bread at breakfast.', 'too much'],
    ['u6_l4', 'too-much-many', 'My brother drinks too much milk at night.', 'too much'],
    ['u7_l1', 'questions-negatives', 'I am not going to tell anyone.', 'am not'],
    // fix round 2 (2027-01-02): the verb after going to is also an adjective, so «going to» becomes motion
    ['u7_l1', 'going-to-verb', 'My uncle is going to tidy his shop.', 'tidy'],
    ['u7_l1', 'going-to-verb', 'We are going to clean the classroom.', 'clean'],
    ['u7_l1', 'going-to-verb', 'My aunt is going to knit a scarf.', 'knit'],
    ['u7_l1', 'going-to-verb', 'We are going to sing a song for Mum.', 'sing'],
    ['u7_l1', 'be-going-to', 'You are going to love this song.', 'are going to'],
    ['u7_l1', 'questions-negatives', 'Are they going to cut the grass?', 'Are'],
    ['u7_l4', 'form', 'The twins are swimming at the club tonight.', 'are swimming'],
    ['u7_l4', 'form', 'We are growing beans at school next month.', 'are growing'],
    ['u7_l4', 'questions-negatives', 'Are you reading to the children tomorrow?', 'Are'],
    ['u7_l4', 'questions-negatives', "She isn't singing in the show tomorrow.", "isn't"],
    ['u7_l4', 'future-marker', 'The girls are playing outside next weekend.', 'are playing'],
    // fix round 3 (2027-01-02): a verb that is also a noun modifier («a hill climb»), and a «for» phrase (dative shift, a place)
    ['u7_l1', 'going-to-verb', 'They are going to climb that hill on Friday.', 'climb'],
    ['u7_l4', 'form', 'I am baking a cake for Dad tonight.', 'am baking'],
    ['u7_l4', 'future-marker', 'Mum is leaving for Irbid next week.', 'is leaving'],
    // fix round 4 (2027-01-02): `too` that means «also», a determiner that hops to a bare noun, a postposed adjective, a «with» phrase beside the -ing verb
    ['u8_l3', 'irregular-adverbs', 'My brother talks too fast.', 'fast'],
    ['u7_l1', 'going-to-verb', 'He is going to carry the boxes after school.', 'carry'],
    ['u8_l3', 'adjective-or-adverb', 'We have a lazy cat at home.', 'lazy'],
    ['u7_l4', 'future-marker', 'I am eating with my grandparents tomorrow.', 'am eating'],
  ];

  it('u6_l1, u6_l4, u7_l1, u7_l4, u8_l1 and u8_l3: Build has one order: no two adjectives with «one», no noun subject or noun phrase around «adjective enough», no relative clause or second noun phrase after a superlative, no `too` that can mean «also» (only in a question, with a contraction or in a negative imperative; a spelled-out «There is too…» is rejected; u8_l3 too), no time or place phrase beside better/worse, no verb of doing before «too much», no «am not going to», no verb that is also an adjective or noun modifier before a determiner after «going to», no determiner that can hop to a bare noun after a preposition, no postposed adjective, no `for` or `with` phrase or place phrase or «you» beside the -ing verb', () => {
    for (const u of ['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4', 'u8_l1', 'u8_l3']) for (const x of sentencesOf(L(u))) {
      assert.equal(secondBuildOrder(u, x.patternId, x.text, x.choose!.right), null, `${x.text}: ${secondBuildOrder(u, x.patternId, x.text, x.choose!.right)}`);
    }
    // the guard is not vacuous: every old row it replaced is caught
    for (const [u, topic, text, right] of OLD_BUILD_ROWS) assert.notEqual(secondBuildOrder(u, topic, text, right), null, `${text} is not caught`);
    // and it is not over-eager: the comparison rows with a place or time phrase that cannot move are still allowed
    assert.equal(secondBuildOrder('u6_l1', 'short-er-est', 'Aqaba is hotter than Amman in summer.', 'hotter'), null);
    assert.equal(secondBuildOrder('u6_l1', 'irregular', 'Her English is better than mine.', 'better'), null);
    // a superlative with no noun after it, or a bare place word, is fine; so are the safe `too` and `enough` shapes
    assert.equal(secondBuildOrder('u6_l1', 'short-er-est', 'My grandfather is the oldest in our family.', 'oldest'), null);
    assert.equal(secondBuildOrder('u6_l1', 'more-most', 'Petra is the most beautiful place of all.', 'most beautiful'), null);
    assert.equal(secondBuildOrder('u6_l4', 'too-enough-adjective', 'It is big enough for us.', 'big enough'), null);
    assert.equal(secondBuildOrder('u6_l4', 'too-enough-adjective', "It's too heavy to lift.", 'too heavy'), null);
    assert.equal(secondBuildOrder('u6_l4', 'too-much-many', 'Are there too many cars?', 'too many'), null);
    assert.equal(secondBuildOrder('u6_l4', 'too-much-many', "There's too much noise.", 'too much'), null);
    assert.equal(secondBuildOrder('u6_l4', 'too-much-many', "Don't eat too much salt.", 'too much'), null);
    assert.equal(secondBuildOrder('u6_l1', 'short-er-est', 'It is the longest road in town.', 'longest'), null);
    assert.equal(secondBuildOrder('u6_l1', 'more-most', 'It is more interesting than his.', 'more interesting'), null);
  });

  it('u8_l3: the irregular adverbs are well/good (8) and fast/fastly (6), and no row tests early, hard, hardly or lately', () => {
    const r = rows('u8_l3', 'irregular-adverbs');
    const count = (p: string) => r.filter(x => pair(x) === p).length;
    assert.equal(count('well|good'), 8);
    assert.equal(count('fast|fastly'), 6);
    assert.equal(r.length, 14);
    for (const x of r) assert.ok(!/\b(early|earlily|hard|hardly|lately)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u8_l3: in an irregular row the answer is the adverb: «well» only in a robust frame (very / so / how / as well as) and never after do/does/did/be, «fast» never before a noun', () => {
    for (const x of rows('u8_l3', 'irregular-adverbs')) {
      const t = wordsOf(x.text);
      const a = x.choose!.right;
      const i = t.indexOf(a);
      assert.ok(i >= 1, x.text);
      if (a === 'well') {
        assert.ok(/^(very|so|how|as)$/.test(t[i - 1]!), `${x.text}: «well» after «${t[i - 1]}» is not one of the robust frames (very well, so well, how well, as well as)`);
        assert.ok(!/\b(do|does|did|done|am|is|are|was|were|get|gets)\s+(very |so )?well\b/.test(x.text.toLowerCase()), `${x.text}: «well» can mean healthy or can be done`);
      }
      if (a === 'fast') assert.ok(i === t.length - 1 || !/^(food|car|train|bus|lane|track|boat|horse|runner|driver)$/.test(t[i + 1]!), `${x.text}: «fast» before a noun is the adjective`);
    }
  });

  it('u8_l3: an adjective-or-adverb answer is the adjective, right after «a/an» or a be form, with the adverb as the twin', () => {
    for (const x of rows('u8_l3', 'adjective-or-adverb')) {
      const adj = x.choose!.right;
      assert.ok(!/ly$/.test(adj), `${x.text}: the answer is the adjective`);
      assert.ok(adjectiveOf(x.choose!.wrong).includes(adj), `${x.text}: «${x.choose!.wrong}» is not the adverb of «${adj}»`);
      assert.ok(new RegExp(`\\b(a|an|is|are|was|were|am) (not )?${adj}\\b`).test(x.text), `${x.text}: the adjective follows a/an or a be form`);
    }
  });

  it('u8_l3: in an adjective-or-adverb row only the end of the sentence, an adjective complement (about, of) or a listed noun follows the adjective, so the twin cannot parse', () => {
    // «was easily.», «proudly of», «nervously about» and «a quietly night» are not English; a time or place phrase next («was calmly near…», «was easily for
    // everyone», «is safely at home») can stand after a be + adverb, so none follows the adjective.
    const NOUNS = new Set(['night', 'cat', 'man', 'road', 'student']);
    for (const x of rows('u8_l3', 'adjective-or-adverb')) {
      const t = wordsOf(x.text);
      const i = t.indexOf(x.choose!.right);
      const next = t[i + 1];
      const before = t[i - 1];
      if (next === undefined) continue; // the end of the sentence
      if (next === 'about' || next === 'of') continue; // the adjective's own complement: «nervous about», «proud of»
      assert.ok(/^(a|an)$/.test(before!) && NOUNS.has(next), `${x.text}: «${next}» after the adjective is not the end, about/of or a listed noun`);
    }
  });

  /** The twin's verb is the answer spoiled in exactly one way (-s, -ing, -ed, «to» + verb or its irregular past), and never a past that is also a word. */
  const spoilsExactly = (v: string, w: string) => (IRREG_PAST.has(w) ? IRREG_BASE[w] === v : inflections(v).has(w)) && !PAST_THAT_IS_ALSO_A_WORD.has(w);
  /** Which way a spoiled verb is spoiled: a «to» before it, -s / -es, -ing, a regular -ed, or an irregular past. */
  const spoilKind = (w: string) => (/^to /.test(w) ? 'to' : IRREG_PAST.has(w) ? 'irregular' : /ing$/.test(w) ? 'ing' : /ed$/.test(w) ? 'ed' : 's');
  const kindsOf = (xs: { choose: { wrong: string } | null }[]) => {
    const n: Record<string, number> = {};
    for (const x of xs) n[spoilKind(x.choose!.wrong)] = (n[spoilKind(x.choose!.wrong)] ?? 0) + 1;
    return n;
  };

  // ── u9_l1: must, mustn't, have to, don't have to ───────────────────────────────────────────────────
  it('u9_l1: no sentence or twin has needn\'t, need, should, ought or had to', () => {
    for (const x of sentencesOf(L('u9_l1'))) assert.ok(!/\b(needn't|need|needs|should|shouldn't|ought|had to|will have to)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u9_l1: a must-forms answer is the verb right after must or mustn\'t (six each), spoiled in the twin in exactly one way', () => {
    const r = rows('u9_l1', 'must-forms');
    assert.equal(r.filter(x => /\bmust\b/.test(x.text)).length, 6);
    assert.equal(r.filter(x => /\bmustn't\b/.test(x.text)).length, 6);
    for (const x of r) {
      assert.ok(/\b(must|mustn't)\b/.test(x.text) && !/\bhave to\b/i.test(x.text), x.text);
      assert.ok(!/^(must|mustn't)$/.test(x.choose!.right), `${x.text}: the answer is the verb`);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
      const t = wordsOf(x.text);
      const m = t.findIndex(w => w === 'must' || w === "mustn't");
      assert.equal(t[m + 1], x.choose!.right, `${x.text}: the answer is right after the modal`);
      assert.ok(spoilsExactly(x.choose!.right, x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not an exact, unambiguous spoiling of «${x.choose!.right}»`);
      assert.equal(x.claim!.falseText, x.text.replace(x.choose!.right, x.choose!.wrong), x.text);
    }
    const k = kindsOf(r);
    for (const kind of ['to', 's', 'ing', 'ed']) assert.ok((k[kind] ?? 0) >= 2, `${kind}: ${JSON.stringify(k)}`);
  });

  it('u9_l1: a have-to-forms sentence has have to, has to, or Do/Does … have to, and no must', () => {
    for (const x of rows('u9_l1', 'have-to-forms')) {
      assert.ok(/\b(have|has) to\b/i.test(x.text), x.text);
      assert.ok(!/\b(must|mustn't)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u9_l1: every have-to-forms row is agreement (3), a Do/Does question (3), a negative (3) or a spoiled verb (5), each exact and agreeing with its subject', () => {
    const n = { agreement: 0, question: 0, negative: 0, verb: 0 };
    for (const x of rows('u9_l1', 'have-to-forms')) {
      const { right, wrong } = x.choose!;
      const q = /^(Do|Does) (.+?) have to\b/.exec(x.text);
      const neg = /^(.+?) (don't|doesn't) have to\b/.exec(x.text);
      const pos = /^(.+?) (have|has) to (\w+)/.exec(x.text);
      if (q) {
        n.question += 1;
        assert.deepEqual([right, wrong].sort(), ['Do', 'Does'], x.text);
        assert.equal(right, subjectNumber(q[2]!) === 'sg' ? 'Does' : 'Do', `${x.text}: «${right}» must agree with «${q[2]}»`);
      } else if (neg) {
        n.negative += 1;
        assert.deepEqual([right, wrong].sort(), ["doesn't", "don't"], x.text);
        assert.equal(right, subjectNumber(neg[1]!) === 'sg' ? "doesn't" : "don't", `${x.text}: «${right}» must agree with «${neg[1]}»`);
      } else if (pos) {
        const agree = subjectNumber(pos[1]!) === 'sg' ? 'has' : 'have';
        assert.equal(pos[2], agree, `${x.text}: the sentence itself must agree with «${pos[1]}»`);
        if (right === 'have' || right === 'has') {
          n.agreement += 1;
          assert.deepEqual([right, wrong].sort(), ['has', 'have'], x.text);
          assert.equal(right, agree, x.text);
        } else {
          n.verb += 1;
          assert.equal(right, pos[3], `${x.text}: the answer is the verb right after «${pos[2]} to»`);
          assert.ok(spoilsExactly(right, wrong), `${x.text}: «${wrong}» is not an exact spoiling of «${right}»`);
        }
      } else assert.fail(`${x.text}: not a have-to shape`);
    }
    assert.deepEqual(n, { agreement: 3, question: 3, negative: 3, verb: 5 });
  });

  it('u9_l1: a mustn\'t-or-don\'t-have-to sentence has a reason clause, «, so», and only those two answers', () => {
    for (const x of rows('u9_l1', 'mustnt-vs-dont-have-to')) {
      assert.ok(pair(x) === "don't have to|mustn't" || pair(x) === "mustn't|don't have to", `${x.text}: ${pair(x)}`);
      const [reason, result] = x.text.split(/,\s*so\s/);
      assert.ok(reason && result, `${x.text}: a clause, then «, so»`);
      assert.ok(result!.includes(x.choose!.right), `${x.text}: the answer is after «so»`);
    }
  });

  // Each reason clause and the phrase that is meant to decide between the two answers. The phrase must be in the reason as whole words; the
  // test cannot judge that the phrase really decides it (a teacher reads the twin), only that every row names one and it is the row's own.
  const DECIDES: Record<string, string> = {
    "The paint hasn't dried": "hasn't dried", 'The baby sleeps': 'sleeps', 'The oven is on': 'is on', 'Ice covers the floor': 'covers',
    'The dog bites': 'bites', 'Glass breaks': 'breaks', 'Fire burns': 'burns',
    'Entry is free': 'is free', 'Mum drives me': 'drives me', 'Choir is optional': 'is optional', "The door's open": 'open', 'Exams ended': 'ended',
    'Breakfast is included': 'is included', "Our table's reserved": 'reserved',
  };
  // A crude stem: drop -ing / -ed / -es / -s, a final e and a doubled last letter (fishing, fish → fish; swimming, swim → swim; drives, drive → driv).
  const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '').replace(/e$/, '').replace(/(.)\1$/, '$1');

  it('u9_l1: the stem test finds a reason that repeats the verb in another form (fishing / fish)', () => {
    assert.equal(stem('fishing'), stem('fish'));
    assert.equal(stem('swimming'), stem('swim'));
    assert.equal(stem('drives'), stem('drive'));
    assert.notEqual(stem('covers'), stem('run'));
  });

  it('u9_l1: every meaning row names its own deciding phrase in the reason clause (seven of each), the twin is the other answer, and the reason does not repeat the verb in any form', () => {
    // «you mustn't worry / hurry / wait / rush» is an ordinary thing to say, so a verb like these can never be the excluded twin
    const IDIOM = new Set(['worry', 'hurry', 'rush', 'panic', 'wait', 'stop', 'forget', 'go', 'stay']);
    const TIME_PLACE = /\b(today|tomorrow|tonight|yesterday|now|soon|later|here|there|always|never|often|sometimes|already|yet|still|again)\b/i;
    let mustnt = 0;
    let dont = 0;
    const seen = new Set<string>();
    for (const x of rows('u9_l1', 'mustnt-vs-dont-have-to')) {
      const [reason, result] = x.text.split(/,\s*so\s/) as [string, string];
      const phrase = DECIDES[reason];
      assert.ok(phrase, `${x.text}: «${reason}» has no deciding phrase in DECIDES`);
      seen.add(reason);
      assert.ok(new RegExp(`(^|\\s)${phrase}(\\s|$)`, 'i').test(reason), `${x.text}: «${phrase}» is not whole words of the reason`);
      assert.ok(!TIME_PLACE.test(x.text), `${x.text}: a time or place word can make the twin natural`);
      assert.ok(!/\b(must|mustn't|have to|don't|doesn't|can't|should)\b/i.test(reason), `${x.text}: the reason clause has no modal of its own`);
      const [subject, ...after] = result.replace(/[.?!]+$/, '').split(' ');
      assert.notEqual(subjectNumber(subject!), 'sg', `${x.text}: «don't» needs a plural subject, and both answers share it`);
      const verb = after.slice(after.join(' ').startsWith("don't have to") ? 3 : 1)[0]!;
      assert.ok(!IDIOM.has(verb), `${x.text}: «${verb}» can follow mustn't in a sentence that means no need`);
      assert.ok(!wordsOf(reason).some(w => stem(w) === stem(verb)), `${x.text}: the reason repeats the verb «${verb}»`);
      if (x.choose!.right === "mustn't") mustnt += 1;
      else dont += 1;
    }
    assert.deepEqual([mustnt, dont], [7, 7]);
    assert.deepEqual([...seen].sort(), Object.keys(DECIDES).sort(), 'DECIDES has no entry without a row');
  });

  it('u9_l1: no reason clause ends in «be + a word that can follow so» («The paint is wet, so …» has the second order «The paint is so wet, you mustn\'t …»)', () => {
    // The only words allowed after is / are / \'s at the end of a reason are ones that cannot take «so» in ordinary English.
    const NO_SO = new Set(['free', 'optional', 'open', 'included', 'reserved', 'on']);
    for (const x of rows('u9_l1', 'mustnt-vs-dont-have-to')) {
      const reason = x.text.split(/,\s*so\s/)[0]!;
      const m = /(?:\b(?:is|are|was|were)|'s)\s+(\w+)$/i.exec(reason);
      if (m) assert.ok(NO_SO.has(m[1]!.toLowerCase()), `${x.text}: «${m[1]}» after be may take «so»`);
    }
  });

  it('u9_l1: the note example «Entry is free, so …» is a row, and «Dad» is in at most two rows', () => {
    const all = sentencesOf(L('u9_l1'));
    assert.ok(all.some(x => x.text === "Entry is free, so we don't have to pay."));
    assert.ok(all.filter(x => /\bDad\b/.test(x.text)).length <= 2);
  });

  // ── u9_l4: should and shouldn't ─────────────────────────────────────────────────────────────────────
  it('u9_l4: every sentence has should or shouldn\'t and none has must, have to, ought or need', () => {
    for (const x of sentencesOf(L('u9_l4'))) {
      assert.ok(/\b(should|shouldn't)\b/i.test(x.text), x.text);
      assert.ok(!/\b(must|mustn't|have to|has to|ought|need|needn't)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u9_l4: the answer is the verb, never should or an auxiliary, and the twin spoils it', () => {
    for (const x of sentencesOf(L('u9_l4'))) {
      assert.ok(!/^(should|shouldn't|do|does|did|is|are|am)$/i.test(x.choose!.right), `${x.text}: the answer is the verb, not an auxiliary`);
      assert.ok(!/^(do|does|did)$/i.test(x.choose!.wrong), `${x.text}: a do twin can be a grammatical question`);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
    }
  });

  it('u9_l4: a should-question is a question and a shouldn\'t row has shouldn\'t', () => {
    for (const x of rows('u9_l4', 'should-questions')) assert.ok(/\?$/.test(x.text), x.text);
    for (const x of rows('u9_l4', 'shouldnt')) assert.ok(/\bshouldn't\b/.test(x.text), x.text);
  });

  it('u9_l4: the answer stands right after should / shouldn\'t (statements) or after should + subject (questions), and the twin is an exact spoiling of it', () => {
    const SUBJ = '(?:(?:the|your|my|our) \\w+|\\w+)';
    for (const x of sentencesOf(L('u9_l4'))) {
      const v = x.choose!.right;
      const t = wordsOf(x.text);
      if (x.patternId === 'should-form') assert.equal(t[t.indexOf('should') + 1], v, `${x.text}: the verb right after should`);
      else if (x.patternId === 'shouldnt') assert.equal(t[t.indexOf("shouldn't") + 1], v, `${x.text}: the verb right after shouldn't`);
      else {
        assert.ok(new RegExp(`^Should ${SUBJ} ${v}\\b`).test(x.text) || new RegExp(`^(What|Where|When|How|Why|Which \\w+) should ${SUBJ} ${v}\\b`).test(x.text), `${x.text}: «${v}» is not the verb right after should + subject`);
      }
      assert.ok(spoilsExactly(v, x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not an exact, unambiguous spoiling of «${v}»`);
      assert.equal(x.claim!.falseText, x.text.replace(v, x.choose!.wrong), x.text);
    }
    // a statement starts with its subject; should-form has «should» (never shouldn't), shouldnt has «shouldn't» (never plain should)
    for (const x of rows('u9_l4', 'should-form')) assert.ok(!/\?$|shouldn't/.test(x.text), x.text);
    for (const x of rows('u9_l4', 'shouldnt')) assert.ok(!/\?$|\bshould\b/.test(x.text), x.text);
  });

  it('u9_l4: nine questions start with Should and five with a wh-word; none has an -ing twin, and the twins are varied', () => {
    const r = rows('u9_l4', 'should-questions');
    assert.equal(r.filter(x => /^Should /.test(x.text)).length, 9);
    assert.equal(r.filter(x => /^(What|Where|When|How|Why|Which) /.test(x.text)).length, 5);
    for (const x of r) assert.ok(spoilKind(x.choose!.wrong) !== 'ing', `${x.text}: «Should you coming?» is heard, so no -ing twin in a question`);
    const k = kindsOf(r);
    for (const kind of ['to', 's', 'ed', 'irregular']) assert.ok((k[kind] ?? 0) >= 2, `${kind}: ${JSON.stringify(k)}`);
    const st = kindsOf([...rows('u9_l4', 'should-form'), ...rows('u9_l4', 'shouldnt')]);
    for (const kind of ['to', 's', 'ing', 'ed', 'irregular']) assert.ok((st[kind] ?? 0) >= 3, `${kind}: ${JSON.stringify(st)}`);
  });

  it('u9_l4: no verb is the answer of two rows, and «Dad» is in at most two rows', () => {
    const v = sentencesOf(L('u9_l4')).map(x => x.choose!.right);
    assert.equal(new Set(v).size, v.length, 'every row tests its own verb');
    assert.ok(sentencesOf(L('u9_l4')).filter(x => /\bDad\b/.test(x.text)).length <= 2);
  });

  it('all ten lessons: no sentence is a near copy of an authored sentence of any grade the repo holds (three quarters of its words)', () => {
    // every grammar unit of every grade (1-6, 8, 9, 10; there is no Grade 7 grammar) except these ten lessons; it was G5, 6, 8 (Semester 1), 9 and 10 only until 2027-01-02,
    // which missed «How well can she play chess?» against the Grade 4 «She can play chess well.» (0.83)
    const mineIds = new Set(ALL.map(L));
    const other = GRAMMAR_UNITS.filter(u => !mineIds.has(u.lessonId)).flatMap(u => unitSentences(u).map(i => new Set(wordsOf(i.text))));
    assert.ok(other.length > 4000, `the other grades hold ${other.length} sentences`);
    for (const id of ALL) for (const x of sentencesOf(L(id))) {
      const mine = new Set(wordsOf(x.text));
      for (const o of other) {
        const both = [...mine].filter(w => o.has(w)).length;
        assert.ok(both / (mine.size + o.size - both) < 0.75, `${x.text} is too like «${[...o].join(' ')}»`);
      }
    }
    // and none of the 400 is a near copy of another of the 400 (the closest pair measured 0.67 at the fix round of 2027-01-02: «Is there too much homework?» against «Is there too much traffic?»; the closest to any other grade also 0.67, of 4,040 sentences of Grades 1-6, 8, 9, 10)
    const own = ALL.flatMap(id => sentencesOf(L(id)).map(x => ({ text: x.text, words: new Set(wordsOf(x.text)) })));
    own.forEach((a, i) => own.slice(i + 1).forEach(b => {
      const both = [...a.words].filter(w => b.words.has(w)).length;
      assert.ok(both / (a.words.size + b.words.size - both) < 0.75, `${a.text} is too like «${b.text}»`);
    }));
  });

  // ── u10: the Present Perfect ─────────────────────────────────────────────────────────────────────────
  /** Participle -> its past simple: the approved irregular pairs, and only these. */
  const PART_TO_PAST: Record<string, string> = { seen: 'saw', been: 'was', eaten: 'ate', gone: 'went', done: 'did', written: 'wrote', taken: 'took', ridden: 'rode', flown: 'flew', driven: 'drove', known: 'knew', given: 'gave', spoken: 'spoke', broken: 'broke', chosen: 'chose', worn: 'wore', grown: 'grew', thrown: 'threw', drawn: 'drew', fallen: 'fell' };
  const AUX = /^(have|has|Have|Has|haven't|hasn't)$/;
  /** A regular participle against its base verb: visited / visit, invited / invite, carried / carry. */
  const regularOf = (right: string, base: string) => right === base + 'ed' || right === base + 'd' || right === base.slice(0, -1) + 'ied';
  /** The participle is spoiled the way the lesson spoils it: a regular one to its base, an irregular one to its past simple. */
  const participleSpoiled = (right: string, wrong: string) => regularOf(right, wrong) || PART_TO_PAST[right] === wrong;
  /** have agrees with I, we, you, they and plurals; has with a singular subject (the subject is the words before the auxiliary). */
  const auxAgrees = (subject: string, aux: string) => (/^has$/i.test(aux) ? subjectNumber(subject) === 'sg' : subjectNumber(subject) !== 'sg');
  const U10 = ['u10_l1', 'u10_l3'];
  const u10Rows = () => U10.flatMap(u => sentencesOf(L(u)));
  /** The word right after a row's participle («' '» if the participle ends the clause or the sentence). Every u10 have/has row is one of these shapes. */
  const DETLIKE = /^(a|an|the|my|your|his|her|our|their|its|this|that|these|those|some|any|one)$/;
  const afterParticiple = (text: string): string | null => {
    const m =
      /^(?:Have|Has) .+? ever (\w+)(,?) ?(\S*)/.exec(text) ?? // Has she ever ridden horses?
      /^\w+'(?:ve|s) never (\w+)(,?) ?(\S*)/.exec(text) ?? // I've never painted portraits.
      /^\S+'(?:ve|s) just (\w+)(,?) ?(\S*)/.exec(text) ?? // We've just landed.
      /^.+? (?:have|has|hasn't|haven't) (\w+)(,?) ?(\S*)/.exec(text) ?? // My cousin has visited Petra. / The kettle hasn't boiled yet.
      /^(?:Have|Has) (?:\w+|(?:the|my|your|our|their) \w+) (\w+) ?(\S*)$/.exec(text); // Have you eaten yet? Has the shop opened yet? (the subject is one word or determiner + noun)
    if (!m) return null;
    return m.length === 4 ? (m[2] ? '' : m[3]!.replace(/[.?!]+$/, '')) : m[2]!.replace(/[.?!]+$/, '');
  };

  it('u10_l1: no sentence or twin has got, forgot, drank, sang, swam, began, spoke or broke (their second form is heard or was once used as a participle)', () => {
    for (const x of sentencesOf(L('u10_l1'))) assert.ok(!/\b(got|gotten|forgot|forgotten|drank|drunk|sang|sung|swam|swum|began|begun|spoke|spoken|broke|broken)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u10_l1 and u10_l3: no subject is a collective noun (team, class, family…), where have and has are both heard', () => {
    for (const x of u10Rows()) assert.ok(!/\b(team|class|family|group|crowd|staff|band|club|audience|committee)\b/i.test(x.text), x.text);
  });

  it('u10_l1: a have-has-participle row is either an agreement swap (8) or a regular participle against its base verb (6), and the auxiliary agrees with its subject', () => {
    const r = rows('u10_l1', 'have-has-participle');
    for (const x of r) {
      const { right, wrong } = x.choose!;
      const agreement = AUX.test(right) && AUX.test(wrong);
      assert.ok(agreement || regularOf(right, wrong), `${x.text}: ${pair(x)}`);
      const m = /^(.+?) (have|has) (\w+)\b/.exec(x.text);
      assert.ok(m, `${x.text}: «subject have/has participle»`);
      if (agreement) {
        assert.ok(auxAgrees(m![1]!, right), `${x.text}: «${right}» must agree with «${m![1]}»`);
        assert.ok(!auxAgrees(m![1]!, wrong), `${x.text}: «${wrong}» must not agree with «${m![1]}»`);
        assert.ok(/ed$/.test(m![3]!) || m![3]! in PART_TO_PAST, `${x.text}: «${m![3]}» is a participle`);
      } else {
        assert.ok(auxAgrees(m![1]!, m![2]!), `${x.text}: the auxiliary agrees with «${m![1]}»`);
        assert.equal(m![3], right, `${x.text}: the participle follows the auxiliary`);
        assert.ok(new RegExp(`\\b(have|has) ${wrong}\\b`).test(x.claim!.falseText), `${x.text}: the twin is have/has + the base verb`);
      }
    }
    assert.equal(r.filter(x => AUX.test(x.choose!.right)).length, 8);
    assert.equal(r.filter(x => !AUX.test(x.choose!.right)).length, 6);
    assert.equal(r.filter(x => x.choose!.right === 'have').length, 4, 'four have and four has');
  });

  it('u10_l1: an irregular participle follows have or has, is set only against its own past simple from the approved map, and every row has its own participle', () => {
    const r = rows('u10_l1', 'irregular-participles');
    for (const x of r) {
      assert.equal(PART_TO_PAST[x.choose!.right], x.choose!.wrong, `${x.text}: ${pair(x)}`);
      const m = /^(.+?) (have|has) (\w+)\b/.exec(x.text);
      assert.ok(m && m[3] === x.choose!.right, `${x.text}: the participle follows have/has`);
      assert.ok(auxAgrees(m![1]!, m![2]!), `${x.text}: the auxiliary agrees with «${m![1]}»`);
    }
    assert.equal(new Set(r.map(x => x.choose!.right)).size, r.length, 'no participle is the answer of two rows');
  });

  it('u10_l1: an ever-never row keeps ever or never in the twin, never swaps them, and spoils an agreement or a participle; ever sits in seven questions and never in five contracted statements', () => {
    const r = rows('u10_l1', 'ever-never-form');
    for (const x of r) {
      assert.ok(/\b(ever|never)\b/.test(x.text), x.text);
      assert.ok(/\b(ever|never)\b/.test(x.claim!.falseText), `the twin of «${x.text}» must keep ever or never`);
      assert.ok(pair(x) !== 'ever|never' && pair(x) !== 'never|ever', x.text);
      const { right, wrong } = x.choose!;
      const agreement = AUX.test(right) && AUX.test(wrong);
      assert.ok(agreement || participleSpoiled(right, wrong), `${x.text}: ${pair(x)}`);
      const t = wordsOf(x.text);
      if (/\bever\b/.test(x.text)) {
        // Have/Has + subject + ever + participle: a question, so ever has one place and the sentence-final mark sits on the last word
        const m = /^(Have|Has) (.+?) ever (\w+)\b/.exec(x.text);
        assert.ok(m && /\?$/.test(x.text), `${x.text}: «Have/Has subject ever participle?»`);
        assert.ok(!/\bnever\b/.test(x.text));
        if (agreement) {
          assert.ok(auxAgrees(m![2]!, right), `${x.text}: «${right}» must agree with «${m![2]}»`);
          assert.ok(!auxAgrees(m![2]!, wrong), `${x.text}: «${wrong}» must not agree with «${m![2]}»`);
        } else {
          assert.ok(auxAgrees(m![2]!, m![1]!), `${x.text}: the auxiliary agrees`);
          assert.equal(m![3], right, x.text);
        }
      } else {
        // a contracted auxiliary right before never: I've never, She's never (never have/has would let never move before the auxiliary)
        assert.ok(/^(I|We|You|They|He|She)'(ve|s)$/.test(x.tokens[0]!) && t[1] === 'never' && /\.$/.test(x.text), `${x.text}: «pronoun've/'s never participle.»`);
        assert.ok(!agreement, `${x.text}: a contracted auxiliary cannot swap, so the participle is spoiled`);
        assert.equal(t[2], right, x.text);
      }
    }
    assert.equal(r.filter(x => /\bever\b/.test(x.text)).length, 7);
    assert.equal(r.filter(x => /\bnever\b/.test(x.text)).length, 5);
    assert.equal(r.filter(x => AUX.test(x.choose!.right)).length, 3, 'three agreement rows, all in questions');
  });

  it('u10_l1: the lesson note names only what the rows have (have seen, has invite, I have saw; I\'ve never; no spoke or broke; no collective subject)', () => {
    const all = sentencesOf(L('u10_l1'));
    assert.ok(all.some(x => x.text === 'We have seen falcons.' && x.claim!.falseText === 'We have saw falcons.'), 'have seen / have saw');
    assert.ok(all.some(x => /\bhas invited\b/.test(x.text) && /\bhas invite\b/.test(x.claim!.falseText)), 'has invite');
    assert.ok(all.some(x => /^I've never\b/.test(x.text)) && all.some(x => /^She's never\b/.test(x.text)), "I've never and She's never");
  });

  it('u10_l3: already, just and yet only as already/yet (5), just/yet (5) and yet/just (4); already is right after the participle and ends the sentence, just follows a contracted auxiliary and the participle ends it, yet ends a negative or a question', () => {
    const OK = new Set(['already|yet', 'just|yet', 'yet|just']);
    const r = rows('u10_l3', 'already-just-yet');
    const count = (p: string) => r.filter(x => pair(x) === p).length;
    assert.equal(count('already|yet'), 5);
    assert.equal(count('just|yet'), 5);
    assert.equal(count('yet|just'), 4);
    const verbs = new Set<string>();
    for (const x of r) {
      assert.ok(OK.has(pair(x)), `${x.text}: ${pair(x)}`);
      assert.ok(/\b(have|has|haven't|hasn't)\b|'(ve|s)\b/i.test(x.text), `${x.text}: a present perfect`);
      assert.ok(!/\b(hasn't|haven't)\b[^.?!]*\balready\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      const t = wordsOf(x.text);
      let participle: string;
      if (x.choose!.right === 'yet') {
        assert.ok(/n't|\?$/.test(x.text), `${x.text}: yet sits in a negative or a question`);
        assert.ok(!/\b(already|just)\b/.test(x.text), x.text);
        // the participle is the word right before yet: no object phrase between them (an object can also be read as «have + noun + participle»)
        const m = /^(?:.+? (?:hasn't|haven't) (\w+)|(?:Have|Has) (?:\w+|(?:the|my|your|our|their) \w+) (\w+)) yet[.?]$/.exec(x.text);
        assert.ok(m, `${x.text}: «subject hasn't/haven't participle yet.» or «Have/Has subject participle yet?», nothing between the participle and yet`);
        participle = (m![1] ?? m![2])!;
      } else {
        assert.ok(!/\?$|n't|\bnot\b|\bnever\b/i.test(x.text), `${x.text}: already and just sit in a positive statement`);
        if (x.choose!.right === 'already') {
          // Subject + have/has + participle + already. and nothing else: no object noun phrase between the participle and already («has my clothes folded already»)
          const m = /^(.+?) (has|have) (\w+) already\.$/.exec(x.text);
          assert.ok(m, `${x.text}: «subject has/have participle already.», with no object between the participle and already`);
          assert.ok(!/\b(has|have|the|a|an|my|your|his|her|our|their|its)\b/.test(m![3]!), x.text);
          participle = m![3]!;
        } else {
          // just follows a contracted auxiliary (We've just landed) and the participle ends the sentence: «has just landed» / «just has landed» would be two orders,
          // and an object after the participle lets just move onto it («has landed just in Amman»)
          assert.equal(t.length, 3, `${x.text}: pronoun 've/'s + just + participle and nothing else`);
          assert.ok(/^(i|we|you|they|he|she|it)'(ve|s)$/.test(t[0]!), `${x.text}: a contracted auxiliary before just`);
          assert.equal(t[1], 'just', x.text);
          participle = t[2]!;
        }
      }
      assert.ok(/^[a-z]+$/.test(participle) && !DETLIKE.test(participle) && !/^(has|have|just|already|yet)$/.test(participle), `${x.text}: «${participle}» is a participle`);
      assert.ok(!verbs.has(participle), `${x.text}: «${participle}» is used by two rows`);
      verbs.add(participle);
    }
    assert.equal(r.filter(x => x.choose!.right === 'yet' && /\?$/.test(x.text)).length, 2);
    assert.equal(r.filter(x => x.choose!.right === 'yet' && !/\?$/.test(x.text)).length, 2);
  });

  it("u10_l1 and u10_l3: a participle is never followed by a, an, the, a possessive or a demonstrative (a knitted scarf, her hurt foot read as adjective + noun and give a second Build order; Have you the fed cat also reads as have + noun)", () => {
    for (const x of u10Rows()) {
      if (x.patternId === 'perfect-vs-past-simple') continue; // past simple: «left my umbrella» has no participle
      const next = afterParticiple(x.text);
      assert.notEqual(next, null, `${x.text}: no participle found`);
      assert.ok(!DETLIKE.test(next!.toLowerCase()), `${x.text}: «${next}» follows the participle directly`);
    }
    // the guard is not vacuous: the old rows it replaced are caught
    for (const old of ['My grandmother has knitted a scarf.', 'The twins have borrowed a torch.', 'The actor has worn a crown.', 'She has hurt her foot, so she is resting.']) {
      assert.ok(DETLIKE.test(afterParticiple(old)!.toLowerCase()), old);
    }
  });

  /**
   * «so» can move onto a gradable adjective that ends the result clause («…, it is quiet» → «…, it is so quiet»), which is a second valid order with the same
   * first and last tile. A result clause therefore ends on a verb or its object (we can rest, we are staying, we miss them), never on be + a word that is not -ing.
   */
  const resultEndsInBeAdjective = (text: string) => {
    const result = text.replace(/[.?!]+$/, '').split(/,\s*(?:so|but)\s/)[1] ?? '';
    const m = /\b(?:am|is|are|was|were)\s+(\w+)(?:\s+now)?$/i.exec(result);
    return !!m && !/ing$/i.test(m[1]!);
  };

  it('u10_l3: a result-now sentence is a present perfect, then a comma and so or but with the result; the twin is the wrong have/has (7) or a spoiled participle (7); now, where it occurs, ends the sentence', () => {
    const r = rows('u10_l3', 'result-now');
    for (const x of r) {
      assert.ok(/\b(has|have)\b/.test(x.text), x.text);
      assert.ok(/, (so|but) /i.test(x.text), `${x.text}: «, so» or «, but» and the result clause`);
      assert.ok(!/\b(yesterday|last \w+|ago|already|just|yet|ever|never)\b/i.test(x.text), x.text);
      const m = /^(.+?) (have|has) (\w+)\b/.exec(x.text);
      assert.ok(m, `${x.text}: subject, have/has, participle before the comma`);
      const { right, wrong } = x.choose!;
      if (AUX.test(right)) {
        assert.ok(AUX.test(wrong) && auxAgrees(m![1]!, right) && !auxAgrees(m![1]!, wrong), `${x.text}: ${pair(x)}`);
      } else {
        assert.ok(participleSpoiled(right, wrong), `${x.text}: ${pair(x)}`);
        assert.equal(m![3], right, x.text);
        assert.ok(auxAgrees(m![1]!, m![2]!), `${x.text}: the auxiliary agrees`);
      }
      assert.equal((x.text.match(/\b(have|has)\b/g) ?? []).length, 1, `${x.text}: one have or has, so the answer has one place`);
      if (/\bnow\b/.test(x.text)) assert.equal(wordsOf(x.text).slice(-1)[0], 'now', `${x.text}: now is the last word`);
      assert.equal(resultEndsInBeAdjective(x.text), false, `${x.text}: the result clause ends in be + a word that can follow «so» (a second Build order)`);
    }
    // the guard is not vacuous: the rows it replaced (and «he is back») are caught, a progressive result is not
    for (const old of ['Our guests have departed, so it is quiet.', 'The waiter has apologised, so we are happy.', 'The neighbours have moved, so we are sad.', 'The bird has flown, so it is free now.', 'The player has recovered, so he is back.']) assert.equal(resultEndsInBeAdjective(old), true, old);
    assert.equal(resultEndsInBeAdjective('The lesson has ended, so we are leaving.'), false);
    assert.equal(r.filter(x => AUX.test(x.choose!.right)).length, 7);
    assert.equal(r.filter(x => !AUX.test(x.choose!.right) && regularOf(x.choose!.right, x.choose!.wrong)).length, 5);
    assert.equal(r.filter(x => !AUX.test(x.choose!.right) && PART_TO_PAST[x.choose!.right] === x.choose!.wrong).length, 2);
    assert.equal(r.filter(x => /\bnow\b/.test(x.text)).length, 2);
    assert.ok(r.some(x => x.text === 'The snow has melted, so we can go out.'), 'the note example is a row');
  });

  it('u10_l3: a perfect-vs-past-simple sentence ends with a finished-past marker, has the past simple right after a pronoun subject, and is set against have/has + the same participle', () => {
    const END = /\b(yesterday|last (night|week|month|year|summer|Friday)|(two|three|four|five|six) (days|weeks|months|years|hours) ago)\.$/i;
    // an event noun before the marker lets the marker attach to it («a concert yesterday»), which would make the twin natural
    const EVENT = /\b(concert|match|party|exam|test|trip|visit|holiday|festival|game|lesson|meeting|quiz|race|wedding|show|class|picnic|journey|birthday|film|lunch|dinner|breakfast|storm|accident)\b/i;
    const r = rows('u10_l3', 'perfect-vs-past-simple');
    const kinds = new Set<string>();
    for (const x of r) {
      const m = END.exec(x.text);
      assert.ok(m, `${x.text}: a finished-past marker ends the sentence`);
      kinds.add(/ago\.$/i.test(x.text) ? 'ago' : m![1]!.toLowerCase());
      assert.ok(!EVENT.test(x.text), `${x.text}: an event noun lets the marker attach to it`);
      assert.ok(!/\b(already|just|yet|ever|never)\b/i.test(x.text), x.text);
      assert.equal((x.text.match(/\b(yesterday|last|ago)\b/gi) ?? []).length, 1, `${x.text}: one marker`);
      const [aux, part] = x.choose!.wrong.split(' ');
      assert.ok(/^(have|has)$/.test(aux!) && part, `${x.text}: ${pair(x)}`);
      assert.ok(part === x.choose!.right || PART_TO_PAST[part!] === x.choose!.right, `${x.text}: «${part}» is not the participle of «${x.choose!.right}»`);
      const subject = x.tokens[0]!.toLowerCase();
      assert.ok(/^(he|she|it|i|you|we|they)$/.test(subject), `${x.text}: starts with a pronoun`);
      assert.equal(aux, /^(he|she|it)$/.test(subject) ? 'has' : 'have', `${x.text}: the twin's auxiliary agrees`);
      assert.equal(x.tokens[1], x.choose!.right, `${x.text}: the past simple follows the subject`);
    }
    assert.deepEqual([...kinds].sort(), ['ago', 'last friday', 'last month', 'last night', 'last summer', 'last week', 'last year', 'yesterday'], 'every marker of the note occurs');
  });

  it('u10_l1: what follows the participle is a plural or uncountable noun without a determiner, or one of the reviewed words the printed note names (place name, adverb, preposition, pronoun, gerund), or nothing', () => {
    const NAMED = new Set(['petra', 'abroad', 'to', 'in', 'off', 'on', 'me', 'sailing', '']); // the note's list, word for word
    const UNCOUNTABLE = new Set(['mansaf', 'falafel', 'yoga']);
    for (const x of sentencesOf(L('u10_l1'))) {
      const next = afterParticiple(x.text)!.toLowerCase();
      assert.ok(NAMED.has(next) || UNCOUNTABLE.has(next) || /s$/.test(next), `${x.text}: «${next}» is not named by the note`);
    }
  });

  it('u10_l1 and u10_l3: Build, determiners only: two determiner-led noun phrases are allowed only when the sentence ends in determiner + noun (the participle, already, just and yet shapes are pinned by their own tests)', () => {
    const DETS = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'our', 'their', 'its']);
    for (const x of u10Rows()) {
      const t = wordsOf(x.text);
      const dets = t.filter(w => DETS.has(w)).length;
      // two determiner-led noun phrases whose nouns are not the last word swap with the same first and last word («The snow has melted, so the road is clear»)
      if (dets >= 2) assert.ok(DETS.has(t[t.length - 2]!), `${x.text}: two determiner-led phrases whose nouns are not last can swap`);
    }
  });

  it('u10_l1 and u10_l3: «Dad» and «Mum» are each in at most two rows, and no object or place is the last word of two rows (bar the closed-class endings)', () => {
    const all = u10Rows();
    for (const w of ['Dad', 'Mum']) assert.ok(all.filter(x => new RegExp(`\\b${w}\\b`).test(x.text)).length <= 2, `${w} is in too many rows`);
    // already, yet, now, again and a marker word end many rows on purpose (they fix the Build order)
    const CLOSED = new Set(['already', 'yet', 'now', 'again', 'ago', 'yesterday', 'night', 'week', 'month', 'year', 'summer', 'friday']);
    for (const u of U10) {
      const seen = new Map<string, string>();
      for (const x of sentencesOf(L(u))) {
        const last = wordsOf(x.text).slice(-1)[0]!;
        if (CLOSED.has(last)) continue;
        assert.ok(!seen.has(last), `${x.text}: «${last}» also ends «${seen.get(last)}»`);
        seen.set(last, x.text);
      }
    }
  });

  it('u10_l3: the lesson note names only what the rows have (already right after the participle, just after a contraction, yet last; has rung yet, We\'ve yet landed, hasn\'t cooled just; no already or just with a past simple)', () => {
    const all = sentencesOf(L('u10_l3'));
    assert.ok(all.some(x => x.patternId === 'already-just-yet' && /\bhas rung already\.$/.test(x.text) && /\bhas rung yet\.$/.test(x.claim!.falseText)), 'has rung already / yet');
    assert.ok(all.some(x => x.text === "We've just landed." && x.claim!.falseText === "We've yet landed."), "We've yet landed");
    assert.ok(all.some(x => x.text === "The pizza hasn't cooled yet." && x.claim!.falseText === "The pizza hasn't cooled just."), "hasn't cooled just");
    for (const x of rows('u10_l3', 'perfect-vs-past-simple')) assert.ok(!/\b(already|just)\b/i.test(x.text), x.text);
  });

  it('the printed notes of u6_l4, u7_l1 and u7_l4 and the Grade 8 lead say only what the rows have', () => {
    const note = (u: string) => NOT_COVERED_G8[L(u)]!.join(' ');
    // u6_l4: the be forms before the adjective, read from the rows (are, but no were)
    const beBefore = (topicRight: (r: string) => boolean, word: (r: string) => string) => new Set(rows('u6_l4', 'too-enough-adjective').filter(x => topicRight(x.choose!.right)).map(x => { const t = wordsOf(x.text); return t[t.indexOf(word(x.choose!.right)) - 1]!; }));
    const enoughBe = beBefore(r => / enough$/.test(r), r => r.split(' ')[0]!);
    const tooBe = beBefore(r => /^too /.test(r), () => 'too');
    assert.deepEqual([...enoughBe].sort(), ['are', 'is']);
    // the «too» rows take a contracted be (one tile with the subject); none has a spelled-out am, is, are or was before too
    assert.deepEqual([...tooBe].sort(), ["i'm", "it's", "soup's", "tea's", "that's", "they're"]);
    assert.ok(note('u6_l4').includes('is أو are مباشرة في صفوف enough') && note('u6_l4').includes('صيغة be المختصرة') && note('u6_l4').includes("It's و I'm و They're و That's و The tea's و The soup's"));
    // the too much / too many rows: every one is a question («Is/Was/Were/Are/Aren't there»), a «There's» contraction or a «Don't» / «Please don't» imperative, and the note names exactly these frames
    const FRAMES = ['Aren\'t there', 'Are there', 'Don\'t', 'Is there', 'Please don\'t', 'There\'s', 'Was there', 'Were there'];
    const frameOf = (text: string) => ['Please don\'t', 'Don\'t', 'There\'s', 'Aren\'t there', 'Are there', 'Is there', 'Was there', 'Were there'].find(f => text.startsWith(f + ' '));
    const frames = new Set(rows('u6_l4', 'too-much-many').map(x => frameOf(x.text)));
    assert.deepEqual([...frames].sort(), [...FRAMES].sort());
    for (const f of FRAMES) assert.ok(note('u6_l4').includes(f), f);
    // the enough subjects the note lists are the rows' subjects (This no longer opens a row)
    const enoughSubjects = new Set(rows('u6_l4', 'too-enough-adjective').filter(x => / enough$/.test(x.choose!.right)).map(x => x.text.split(' ')[0]));
    assert.deepEqual([...enoughSubjects].sort(), ['He', 'It', 'She', 'They', 'You']);
    assert.ok(note('u6_l4').includes('(She و He و It و They و You)') && !note('u6_l4').includes('ضمير أو This'), 'the note lists the enough subjects');
    // after «enough» an adjective row has a verb (to + verb, with «alone» or «it») or «for» + a pronoun, never a noun, so the adjective has nowhere to move
    for (const x of rows('u6_l4', 'too-enough-adjective').filter(y => / enough$/.test(y.choose!.right))) assert.match(x.text, / enough (to \w+( alone| it)?|for (us|them|me|him|her|you))\.$/, x.text);
    assert.ok(note('u6_l4').includes('ولا اسم بعد enough (بعدها فعل أو ضمير)'));
    // u7_l4: every «next …» the note names is in a future-marker row, and next year / next Friday are not named
    const markerText = rows('u7_l4', 'future-marker').map(x => x.text).join(' ');
    const bullet = NOT_COVERED_G8[L('u7_l4')]!.find(b => b.includes('في صفوف meaning'))!;
    const named = bullet.match(/next \w+/g) ?? [];
    assert.deepEqual([...new Set(named)].sort(), ['next month', 'next summer', 'next weekend', 'next week'].sort());
    for (const m of named) assert.ok(markerText.includes(m), `${m} is named by the note but no row has it`);
    // the wrong-be twins are a teacher's call on the printed form, and the examples the notes give are twins of rows
    for (const u of ['u7_l1', 'u7_l4']) assert.ok(note(u).includes('تُسمع في بعض اللهجات') && note(u).includes('حكمًا يراجعه المعلم'), u);
    const twins = (u: string) => sentencesOf(L(u)).map(x => x.claim!.falseText);
    assert.ok(twins('u7_l1').some(t => /^I is going to\b/.test(t)) && twins('u7_l1').some(t => /^The boys isn't going to\b/.test(t)));
    assert.ok(twins('u7_l4').some(t => /^She are joining\b/.test(t)) && twins('u7_l4').some(t => /^The twins is swimming\b/.test(t)));
    // the lead: both lessons without word activities have fewer than four words (feel sick, go to the dentist, hurt / dress, go bald)
    const html = renderGrammarReviewHtml(8);
    assert.ok(html.includes('مفرداتهما أقل من أربع') && !html.includes('لا مفردات لهما'));
  });

  it('are complete: ten lessons, 400 items, 40 of them meaning-decided, and the form covers all twenty Grade 8 lessons', () => {
    assert.equal(G8S2_ITEM_LESSONS.length, 10);
    assert.deepEqual(BUILT, ALL);
    const all = ids().flatMap(id => sentencesOf(id));
    assert.equal(all.length, 400);
    assert.equal(all.filter(x => x.kind === 'meaning').length, 40);
    assert.equal(all.filter(x => x.kind === 'form').length, 360);
    assert.equal(grammarUnitsForGrade(8).length, 20);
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
