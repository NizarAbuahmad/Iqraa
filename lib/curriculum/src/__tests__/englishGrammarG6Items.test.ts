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
};

/** The book's own Scope and sequence line per unit (see the plan's table); the test below reads the book back. */
const STATEMENTS: Record<string, string> = {
  [L('u1_l1')]: "Present simple and Present continuous; State verbs — e.g. I play volleyball after school. I'm sitting straight now. He prefers doing photography.",
  [L('u2_l1')]: "could/couldn't, had to/didn't have to; Comparative adverbs — e.g. We could write. We had to use a pen. It takes photos better.",
  [L('u3_l1')]: 'Relative pronouns; Past continuous — e.g. A stadium is a place where you can watch sports matches. What was she doing when it started to rain?',
  [L('u4_l1')]: "Present perfect with already, just and yet; Sense verbs — e.g. I've just swept the floor. It smells delicious.",
};

const bookText = (sem: 's1' | 's2') => {
  const d = JSON.parse(readFileSync(new URL(`../data/extracted/g6-eng-${sem}-student-book.json`, import.meta.url), 'utf8'));
  return norm(d.text.slice(3, 5).map((p: { text?: string }) => p.text ?? '').join(' '));
};

describe('Grade 6 authored lessons', () => {
  it('are the hub lessons in order, unsigned and offered to nobody', () => {
    assert.deepEqual(ids(), FIRST);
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

  it('are 4 lessons and 160 items, 12 of them meaning-decided', () => {
    assert.equal(G6_ITEM_LESSONS.length, 4);
    assert.equal(G6_ITEM_LESSONS.reduce((n, l) => n + sentencesOf(l.lessonId).length, 0), 160);
    assert.equal(grammarUnitsForGrade(6).length, 4);
    const meaning = ids().flatMap(id => sentencesOf(id)).filter(x => x.kind === 'meaning').length;
    assert.equal(meaning, 12);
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
    }
  });

  it('test only state verbs whose progressive is plainly wrong, and never love, hate or have', () => {
    for (const x of rows('u1_l1', 'state-verbs')) {
      assert.ok(/\b(know|knows|prefer|prefers|like|likes|want|wants|need|needs|own|owns|understand|understands|believe|believes)\b/i.test(x.choose!.right), x.text);
      assert.ok(/\b(knowing|preferring|liking|wanting|needing|owning|understanding|believing)\b/i.test(x.choose!.wrong), `${x.text}: the distractor is a progressive`);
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

  it('keep must and have to out of the could and had-to sub-topics', () => {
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
    assert.equal(html.split('class="unit"').length - 1, 4);
    assert.ok(html.includes('الصف السادس'));
    assert.ok(html.includes('>s1-nccd-u1_l1<'), 'the id shown without its kbl-g6-eng- prefix');
    assert.ok(html.includes('>s1-nccd-u4_l1<'));
    assert.ok(!html.includes('>kbl-g6-'), 'no un-stripped id');
    assert.equal((html.match(/<span class="kind kind-meaning"/g) ?? []).length, 12);
    assert.equal((html.match(/<span class="kind kind-form"/g) ?? []).length, 148);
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
