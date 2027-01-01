/**
 * Grade 6 grammar on the authored lessons (docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md):
 * the lessons, their book statements, the item rules and the audio list. The wrongness of a distractor and the force of a
 * marker are a teacher's call on the printed form; these tests only catch a malformed item and the traps the spec names.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRAMMAR_UNITS, allGrammarSpoken, grammarUnit, grammarUnitsForGrade, offeredGrammar, renderGrammarSheet, unitSentences } from '../englishGrammar.ts';
import { renderGrammarReviewHtml } from '../englishGrammarReview.ts';
import { G6_ITEM_LESSONS } from '../englishGrammarG6Items.ts';
import { G5_ITEM_LESSONS } from '../englishGrammarG5Items.ts';
import { G8_ITEM_LESSONS } from '../englishGrammarG8Items.ts';
import { G9_ITEM_LESSONS } from '../englishGrammarG9Items.ts';
import { G10_ITEM_LESSONS } from '../englishGrammarG10Items.ts';
import { GRAMMAR_ONLY_LESSONS, hubLesson, hubLessonsForGrade } from '../englishHub.ts';

const L = (u: string) => `kbl-g6-eng-${/^u[1-4]_/.test(u) ? 's1' : 's2'}-nccd-${u}`;
const FIRST = ['u1_l1', 'u2_l1', 'u3_l1', 'u4_l1'].map(L);
const REST = ['u5_l1', 'u6_l1', 'u7_l1', 'u8_l1'].map(L);
const sentencesOf = (id: string) => unitSentences(grammarUnit(id)!);
const rows = (u: string, topic: string) => sentencesOf(L(u)).filter(x => x.patternId === topic);
const ids = () => G6_ITEM_LESSONS.map(l => l.lessonId);
const pair = (x: { choose: { right: string; wrong: string } | null }) => `${x.choose!.right}|${x.choose!.wrong}`;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** topic: [size, kind] — the kind is pinned per sub-topic, so a meaning item cannot appear outside the topics meant for it. */
const SIZES: Record<string, Record<string, [number, 'form' | 'meaning']>> = {
  [L('u1_l1')]: { 'habit-vs-now-markers': [12, 'meaning'], 'present-simple-questions-negatives': [8, 'form'], 'present-continuous': [8, 'form'], 'state-verbs': [12, 'form'] },
  [L('u2_l1')]: { 'could-couldnt': [8, 'form'], 'had-to': [12, 'form'], 'adverbs-more-ly': [8, 'form'], 'short-and-irregular-adverbs': [12, 'form'] },
  [L('u3_l1')]: { who: [5, 'form'], where: [5, 'form'], 'that-which': [5, 'form'], when: [5, 'form'], 'past-continuous-form': [10, 'form'], 'past-continuous-questions-negatives': [10, 'form'] },
  [L('u4_l1')]: { 'have-has-participle': [8, 'form'], 'already-just-yet': [12, 'form'], 'sense-verbs-adjective': [12, 'form'], 'taste-like': [8, 'form'] },
  [L('u5_l1')]: { 'too-adjective': [8, 'form'], 'adjective-enough': [12, 'form'], 'passive-is-are': [12, 'form'], 'passive-by-agent': [8, 'form'] },
  [L('u6_l1')]: { 'someone-something-somewhere': [8, 'form'], 'any-no-pronouns': [12, 'form'], 'should-shouldnt': [8, 'form'], 'must-need-to': [12, 'form'] },
  [L('u7_l1')]: { 'since-for': [12, 'form'], 'how-long-have': [8, 'form'], 'future-markers': [8, 'meaning'], 'future-continuous-form': [12, 'form'] },
  [L('u8_l1')]: { 'may-might-could': [8, 'form'], 'must-cant-deduction': [12, 'meaning'], 'if-clause': [6, 'form'], 'will-clause': [8, 'form'], 'if-negatives-questions': [6, 'form'] },
};

/** The book's own Scope and sequence line per unit (see the plan's table); the test below reads the book back. */
const STATEMENTS: Record<string, string> = {
  [L('u1_l1')]: "Present simple and Present continuous; State verbs — e.g. I play volleyball after school. I'm sitting straight now. He prefers doing photography.",
  [L('u2_l1')]: "could/couldn't, had to/didn't have to; Comparative adverbs — e.g. We could write. We had to use a pen. It takes photos better.",
  [L('u3_l1')]: 'Relative pronouns; Past continuous — e.g. A stadium is a place where you can watch sports matches. What was she doing when it started to rain?',
  [L('u4_l1')]: "Present perfect with already, just and yet; Sense verbs — e.g. I've just swept the floor. It smells delicious.",
  [L('u5_l1')]: "too and not … enough; Present passive — e.g. The sweater is too plain. It's made of leather.",
  [L('u6_l1')]: "Indefinite pronouns; should/shouldn't, must/mustn't, need to/don't need to — e.g. Are you going anywhere nice? You mustn't be late to school.",
  [L('u7_l1')]: "Present perfect with since and for; Present continuous for future arrangements — e.g. I've lived here for ten years. I'm going to the ice rink tomorrow.",
  [L('u8_l1')]: "may, might, could, can't, must; First conditional — e.g. It may be a bird. If you touch a snake, it will bite you.",
};

const bookText = (sem: 's1' | 's2') => {
  const d = JSON.parse(readFileSync(new URL(`../data/extracted/g6-eng-${sem}-student-book.json`, import.meta.url), 'utf8'));
  return norm(d.text.slice(3, 5).map((p: { text?: string }) => p.text ?? '').join(' '));
};

describe('Grade 6 authored lessons', () => {
  it('are the hub lessons in order, unsigned and offered to nobody', () => {
    assert.deepEqual(ids(), [...FIRST, ...REST]);
    for (const id of ids()) {
      assert.ok(hubLesson(id), id);
      assert.equal(hubLesson(id)!.grade, 6, id);
      assert.equal(grammarUnit(id)!.reviewedBy, null, id);
      assert.equal(offeredGrammar(id), null, id);
    }
  });

  it('leave the Grade 6 hub alone: eight lessons with words, none grammar-only', () => {
    assert.equal(hubLessonsForGrade(6).length, 8);
    for (const l of hubLessonsForGrade(6)) {
      assert.equal(!!l.grammarOnly, false, l.id);
      assert.equal(GRAMMAR_ONLY_LESSONS.includes(l.id), false, l.id);
    }
  });

  it("carry the book's statement for that lesson id", () => {
    for (const l of G6_ITEM_LESSONS) assert.equal(l.statement, STATEMENTS[l.lessonId], l.lessonId);
  });

  it("quote only grammar points and examples that are in that semester's scope and sequence", () => {
    for (const l of G6_ITEM_LESSONS) {
      const book = bookText(l.lessonId.includes('-s1-') ? 's1' : 's2');
      const [points, examples] = l.statement.split(' — e.g. ');
      assert.ok(points && examples, l.lessonId);
      for (const p of points.split('; ')) assert.ok(book.includes(norm(p)), `${l.lessonId}: point «${p}» is not in the book`);
      for (const e of examples.split(/(?<=[.?!])\s+/)) assert.ok(book.includes(norm(e)), `${l.lessonId}: example «${e}» is not in the book`);
    }
  });

  it('are 8 lessons and 320 items, 32 of them meaning-decided', () => {
    assert.equal(G6_ITEM_LESSONS.length, 8);
    assert.equal(G6_ITEM_LESSONS.reduce((n, l) => n + sentencesOf(l.lessonId).length, 0), 320);
    assert.equal(grammarUnitsForGrade(6).length, 8);
    const meaning = ids().flatMap(id => sentencesOf(id)).filter(x => x.kind === 'meaning').length;
    assert.equal(meaning, 32);
    assert.equal(meaning, Object.values(SIZES).flatMap(s => Object.values(s)).filter(([, k]) => k === 'meaning').reduce((n, [size]) => n + size, 0));
  });

  it('give 40 items a lesson in the pinned sub-topic sizes and kinds', () => {
    for (const [id, sizes] of Object.entries(SIZES)) {
      const s = sentencesOf(id);
      assert.equal(s.length, 40, id);
      for (const [topic, [size, kind]] of Object.entries(sizes)) {
        const own = s.filter(x => x.patternId === topic);
        assert.equal(own.length, size, `${id} ${topic}`);
        assert.ok(own.every(x => x.kind === kind), `${id} ${topic} must be ${kind}`);
      }
      assert.deepEqual([...new Set(s.map(x => x.patternId))].sort(), Object.keys(sizes).sort(), id);
    }
  });

  it('are buildable, picture-free, unique, digit-free and never a Yes or No', () => {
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
        seen.add(x.text);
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

  it('copy no sentence of the Grade 5, 8, 9 or 10 authored lessons', () => {
    const other = new Set([...G5_ITEM_LESSONS, ...G8_ITEM_LESSONS, ...G9_ITEM_LESSONS, ...G10_ITEM_LESSONS].flatMap(l => l.items.map(i => norm(i.text))));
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

  // ── Unit 1: Present simple and continuous, state verbs ─────────────────────────────────────────────
  it('decide the Simple against the Continuous by a habit word or a now word, never «after school», «always», «today» or a bare «now»', () => {
    const habit = /\b(every|usually|often|rarely|on (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days)\b/i;
    const now = /(Look!|Listen!|\bright now\b|\bat the moment\b)/i;
    const r = rows('u1_l1', 'habit-vs-now-markers');
    assert.equal(r.filter(x => habit.test(x.text)).length, 6);
    assert.equal(r.filter(x => now.test(x.text)).length, 6);
    for (const x of r) {
      assert.ok(habit.test(x.text) !== now.test(x.text), `exactly one kind of marker: ${x.text}`);
      assert.ok(!/\b(always|this week|after school|today|tonight)\b/i.test(x.text), x.text);
      // A habit word asks for the Simple (the distractor is the Continuous); a now word asks for the Continuous (the distractor is the Simple).
      const progressive = /\b(am|is|are)\s+\w+ing\b/;
      if (habit.test(x.text)) assert.ok(!progressive.test(x.choose!.right) && progressive.test(x.choose!.wrong), `${x.text}: a habit row answers the Simple`);
      else assert.ok(progressive.test(x.choose!.right) && !progressive.test(x.choose!.wrong), `${x.text}: a now row answers the Continuous`);
    }
  });

  it('test only state verbs whose progressive is plainly wrong, and never love, hate or have', () => {
    for (const x of rows('u1_l1', 'state-verbs')) {
      assert.ok(/\b(know|knows|prefer|prefers|like|likes|need|needs|own|owns|understand|understands|believe|believes)\b/i.test(x.choose!.right), x.text);
      assert.ok(/\b(knowing|preferring|liking|needing|owning|understanding|believing)\b/i.test(x.choose!.wrong), `${x.text}: the distractor is a progressive`);
      assert.ok(!/\b(love|loves|hate|hates|have|has|loving|hating|having)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('never use «is read» or «are read» (a grammatical passive) in a Unit 1 twin', () => {
    for (const x of sentencesOf(L('u1_l1'))) assert.ok(!/\b(is|are|am) read\b/i.test(x.claim!.falseText), x.text);
  });

  // ── Unit 2: could, had to, comparative adverbs ─────────────────────────────────────────────────────
  it('never offer «more badly», which real English accepts', () => {
    for (const x of sentencesOf(L('u2_l1'))) assert.ok(!/\bmore badly\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('keep must out of the could and had-to sub-topics', () => {
    for (const x of [...rows('u2_l1', 'could-couldnt'), ...rows('u2_l1', 'had-to')]) assert.ok(!/\b(must|mustn't)\b/i.test(x.text), x.text);
  });

  // ── Unit 3: relative pronouns, past continuous ─────────────────────────────────────────────────────
  it('pair each relative word only with a word that cannot stand there, and never offer which or that as a distractor', () => {
    const PAIRS: Record<string, [RegExp, RegExp]> = {
      who: [/^who$/, /^(where|when)$/],
      where: [/^where$/, /^(who|when)$/],
      'that-which': [/^(that|which)$/, /^(who|where)$/],
      when: [/^when$/, /^who$/],
    };
    for (const [topic, [right, wrong]] of Object.entries(PAIRS)) {
      for (const x of rows('u3_l1', topic)) {
        assert.ok(right.test(x.choose!.right), `${topic}: ${x.text}`);
        assert.ok(wrong.test(x.choose!.wrong), `${topic}: ${x.text}`);
      }
    }
  });

  it('never offer «was read» or «were read» in a Unit 3 twin', () => {
    for (const x of sentencesOf(L('u3_l1'))) assert.ok(!/\b(was|were) read\b/i.test(x.claim!.falseText), x.text);
  });

  // ── Unit 4: present perfect with already, just, yet; sense verbs ───────────────────────────────────
  it('pair already, just and yet only as already/yet, just/yet and yet/just, never with «hasn\'t … already»', () => {
    const OK = new Set(['already|yet', 'just|yet', 'yet|just']);
    for (const x of rows('u4_l1', 'already-just-yet')) {
      assert.ok(OK.has(pair(x)), `${x.text}: ${pair(x)}`);
      assert.ok(!/\b(hasn't|haven't|hadn't)\b[^.?!]*\balready\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      if (x.choose!.right === 'yet') assert.ok(/n't|\?$/.test(x.text), `${x.text}: yet sits in a negative or a question`);
    }
  });

  it('give a sense verb an adjective, with its -ly adverb as the distractor, never good or well or an intensifier', () => {
    for (const x of rows('u4_l1', 'sense-verbs-adjective')) {
      assert.ok(/ly$/.test(x.choose!.wrong), `${x.text}: the distractor is an adverb`);
      assert.ok(!/\b(good|well|terribly|really|awfully|extremely|badly)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      assert.ok(/\b(smell|smells|taste|tastes|feel|feels|look|looks|sound|sounds)\b/i.test(x.text), x.text);
    }
  });

  it('never offer «of» or «as» against «like» in the taste-like sub-topic', () => {
    for (const x of rows('u4_l1', 'taste-like')) assert.ok(!/^(of|as|the same as)$/.test(x.choose!.wrong), x.text);
  });

  // ── Unit 5: too, enough, present passive ───────────────────────────────────────────────────────────
  it('put too before an adjective and enough after it, with «too much» or «enough» before it as the distractor, never «very» or «much too»', () => {
    for (const x of rows('u5_l1', 'too-adjective')) {
      assert.equal(x.choose!.right, 'too', x.text);
      assert.ok(/^(too much|enough)$/.test(x.choose!.wrong), x.text);
    }
    for (const x of rows('u5_l1', 'adjective-enough')) {
      assert.ok(/^\w+ enough$/.test(x.choose!.right), `${x.text}: the answer is adjective + enough`);
      assert.ok(/^enough \w+$/.test(x.choose!.wrong), `${x.text}: the distractor is enough + adjective`);
    }
    for (const x of sentencesOf(L('u5_l1'))) assert.ok(!/\b(much too|very)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('never use «is read» or «are read» in a passive sentence or twin', () => {
    for (const x of sentencesOf(L('u5_l1'))) assert.ok(!/\b(is|are|am) read\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('keep «by» in the passive-by-agent answer and distractor, so the preposition is never the thing swapped', () => {
    for (const x of rows('u5_l1', 'passive-by-agent')) {
      assert.ok(/ by$/.test(x.choose!.right) && / by$/.test(x.choose!.wrong), x.text);
    }
  });

  // ── Unit 6: indefinite pronouns, should, must, need to ─────────────────────────────────────────────
  it('test a some- compound only through its singular verb', () => {
    for (const x of rows('u6_l1', 'someone-something-somewhere')) {
      assert.ok(/\b(someone|somebody|something|somewhere)\b/i.test(x.text), x.text);
      assert.ok(!/n't|\?$/.test(x.text), `${x.text}: a positive statement`);
      assert.ok(/^(is|was|has|smells|tastes)$/.test(x.choose!.right) && /^(are|were|have|smell|taste)$/.test(x.choose!.wrong), x.text);
    }
  });

  it('answer an any- compound in a negative sentence against its no- twin, and never offer a some- word', () => {
    for (const x of rows('u6_l1', 'any-no-pronouns')) {
      assert.ok(/^(anyone|anybody|anything|anywhere)$/.test(x.choose!.right), x.text);
      assert.ok(/^(no one|nobody|nothing|nowhere)$/.test(x.choose!.wrong), x.text);
      assert.ok(/n't|\bnot\b|\bnever\b/i.test(x.text), `${x.text}: a negative sentence`);
    }
    for (const x of sentencesOf(L('u6_l1'))) assert.ok(!/^(someone|somebody|something|somewhere)$/.test(x.choose!.wrong), x.text);
  });

  it('keep have to out of the must and need-to sub-topic', () => {
    for (const x of rows('u6_l1', 'must-need-to')) assert.ok(!/\bhave to\b/i.test(x.text), x.text);
  });

  // ── Unit 7: since, for, future arrangements ────────────────────────────────────────────────────────
  it('swap since and for only, in a present perfect, with no ago, weekday, month or meal', () => {
    for (const x of rows('u7_l1', 'since-for')) {
      assert.ok(pair(x) === 'since|for' || pair(x) === 'for|since', `${x.text}: ${pair(x)}`);
      assert.ok(/\b(have|has|haven't|hasn't)\b|'ve\b/i.test(x.text), `${x.text}: a present perfect`);
      assert.ok(!/\b(ago|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|breakfast|lunch|dinner)\b/i.test(x.text), x.text);
    }
  });

  it('keep how long in a present perfect question, with no did or do twin', () => {
    for (const x of rows('u7_l1', 'how-long-have')) {
      assert.ok(/^How long\b/.test(x.text), x.text);
      assert.ok(!/^How long (did|do|does)\b/i.test(x.claim!.falseText), x.text);
    }
  });

  it('decide a future arrangement by tomorrow or next …, with a past simple or present perfect distractor, never a present simple', () => {
    const marker = /\b(tomorrow|next (week|month|year|summer|Friday|weekend))\b/i;
    const pastOrPerfect = /^([a-z]+ed|flew|went|saw|ate|took|met|came|ran|swam|bought|did|had|made|sat|got|gave|wrote|drove|rode|sang|began|(have|has) [a-z]+)$/;
    for (const x of rows('u7_l1', 'future-markers')) {
      assert.ok(marker.test(x.text), x.text);
      assert.ok(!/\bon (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/i.test(x.text), `${x.text}: on <weekday> is not a marker`);
      assert.ok(pastOrPerfect.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not a past simple or present perfect`);
    }
  });

  it('give a future-arrangement sentence a be form, an -ing form and a future time', () => {
    for (const x of rows('u7_l1', 'future-continuous-form')) {
      assert.ok(/\b(am|is|are|Am|Is|Are|aren't|isn't)\b|'m\b|'re\b|'s\b/.test(x.text), x.text);
      assert.ok(/\b\w+ing\b/.test(x.text), `${x.text}: an -ing form`);
      assert.ok(/\b(tomorrow|tonight|next \w+|on (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|this (weekend|evening|afternoon))\b/i.test(x.text), x.text);
    }
  });

  // ── Unit 8: may/might/could, must/can't, first conditional ─────────────────────────────────────────
  it('never use would anywhere in the Unit 8 lesson', () => {
    for (const x of sentencesOf(L('u8_l1'))) assert.ok(!/\bwould\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('decide must against can\'t by a clue before «so», and use only those two words', () => {
    for (const x of rows('u8_l1', 'must-cant-deduction')) {
      assert.ok(pair(x) === "must|can't" || pair(x) === "can't|must", `${x.text}: ${pair(x)}`);
      assert.ok(/,\s*so\b/i.test(x.text), `${x.text}: a clue, then so`);
    }
  });

  it('keep will or won\'t in the will-clause distractor, so it is never a grammatical zero conditional', () => {
    for (const x of rows('u8_l1', 'will-clause')) {
      assert.ok(/^(will|won't)\b/.test(x.choose!.right), x.text);
      assert.ok(/\b(will|won't)\b/.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» must keep will or won't`);
    }
    for (const x of rows('u8_l1', 'if-clause')) {
      assert.ok(/\bif\b/i.test(x.text), x.text);
      assert.ok(/^(will \w+|\w+ing|\w+s)$/.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is will + verb, an -ing form or an -s form`);
    }
  });

  it('send true sentences to the audio list and no twin', () => {
    const spoken = new Set(allGrammarSpoken());
    for (const id of ids()) for (const x of sentencesOf(id)) {
      assert.ok(spoken.has(x.text), x.text);
      assert.ok(!spoken.has(x.claim!.falseText) || sentencesOf(id).some(y => y.text === x.claim!.falseText), `voiced twin ${x.claim!.falseText}`);
    }
  });

  it('are in GRAMMAR_UNITS under Grade 6', () => {
    for (const id of ids()) assert.ok(GRAMMAR_UNITS.some(u => u.lessonId === id), id);
    assert.equal(grammarUnitsForGrade(6).length, ids().length);
  });
});

describe('the Grade 6 teacher form', () => {
  const html = renderGrammarReviewHtml(6);
  const docs = (name: string) => readFileSync(new URL(`../../../../docs/${name}`, import.meta.url), 'utf8');
  it('equals the committed form and sheet', () => {
    assert.equal(docs('english-grammar-g6-review.html'), html);
    assert.equal(docs('english-grammar-g6-sheet.md'), renderGrammarSheet(6));
  });
  it("prints each lesson's book statement and the first check, the lesson id without a grade prefix, and a kind for every item", () => {
    for (const l of G6_ITEM_LESSONS) assert.ok(html.includes(l.statement.replace(/'/g, '&#39;')) || html.includes(l.statement), l.lessonId);
    assert.ok(html.includes('تأكدوا أولًا'));
    assert.ok(html.includes('الكلمات خارج قوائم المفردات'));
    assert.equal(html.split('class="unit"').length - 1, 8);
    assert.ok(html.includes('الصف السادس'));
    assert.ok(html.includes('>s1-nccd-u1_l1<'), 'the id shown without its kbl-g6-eng- prefix');
    assert.ok(html.includes('>s1-nccd-u4_l1<'));
    assert.ok(html.includes('>s2-nccd-u5_l1<'));
    assert.ok(html.includes('>s2-nccd-u8_l1<'));
    assert.ok(!html.includes('>kbl-g6-'), 'no un-stripped id');
    assert.equal((html.match(/<span class="kind kind-meaning"/g) ?? []).length, 32);
    assert.equal((html.match(/<span class="kind kind-form"/g) ?? []).length, 288);
  });
  it('names both semesters in its lead', () => {
    assert.ok(html.includes('الفصلان الأول والثاني'));
  });
  it('lists every sentence', () => {
    for (const id of ids()) for (const x of sentencesOf(id)) assert.ok(html.includes(x.text.replace(/'/g, '&#39;')) || html.includes(x.text), x.text);
  });
  it('never glues «و» to an English word in its printed text', () => {
    const text = html.replace(/<[^>]+>/g, '');
    const glued = text.match(/[ء-ي]و[A-Za-z]|(^|\s)و[A-Za-z]/g) ?? [];
    assert.deepEqual(glued, []);
  });
  it('leaves the other grades alone', () => {
    for (const g of [1, 2, 3, 4, 5, 8, 9, 10]) assert.equal(docs(`english-grammar-g${g}-review.html`), renderGrammarReviewHtml(g), `grade ${g}`);
  });
});
