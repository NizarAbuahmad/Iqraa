/**
 * Pins that the activity formats stay genuinely different.
 *
 * They were not. `generateActivity` built one template and interpolated the
 * group-size noun into it, so all five types returned byte-identical
 * `objective`, `materials`, `steps`, `teacherTips`, `differentiation` and
 * `assessment` — a measured 1 distinct body across 5 types — and the lesson
 * flow's warm-up was the main activity again with the same three problems.
 * These tests fail if that collapses back.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { aiService } from '@/services/ai/generators.ts';
import {
  ACTIVITY_BLUEPRINT_IDS,
  distributeMinutes,
} from '@/services/ai/activityBlueprints.ts';
import type { ActivityOutput, AIRequest } from '@/services/ai/AIService.ts';

const TYPES = ['individual', 'group', 'discussion', 'hands-on', 'game', 'debate', 'role-play', 'presentation', 'peer-teaching', 'think-pair-share', 'press-conference', 'gallery-walk', 'fishbowl', 'numbered-heads', 'reciprocal', 'jigsaw', 'inside-outside', 'solution-chain', 'say-it-back'] as const;

/** Lessons chosen to cover both generator paths: the concrete math bank, and
 *  the concept path a chemistry lesson takes. */
const CASES = [
  { label: 'math / ar', topic: 'قانون الجيوب', subject: 'الرياضيات', language: 'arabic' as const },
  { label: 'chem / ar', topic: 'الروابط الأيونية', subject: 'الكيمياء', language: 'arabic' as const },
  { label: 'math / en', topic: 'Law of Sines', subject: 'Mathematics', language: 'english' as const },
];

const BASE = { grade: 'الصف العاشر', duration: 30 };

async function generateAll(c: typeof CASES[number]): Promise<Record<string, ActivityOutput>> {
  const out: Record<string, ActivityOutput> = {};
  for (const type of TYPES) {
    out[type] = await aiService.generateActivity({
      ...BASE, topic: c.topic, subject: c.subject, language: c.language, activityType: type,
    } as AIRequest);
  }
  return out;
}

describe('activity formats are distinct', () => {
  // The fields that were identical across all five types before this existed.
  const FIELDS = [
    'objective', 'groupSize', 'materials', 'steps',
    'teacherTips', 'differentiation', 'assessment',
  ] as const;

  for (const c of CASES) {
    it(`${c.label}: every type differs from every other on every field`, async () => {
      const out = await generateAll(c);
      for (const field of FIELDS) {
        const values = TYPES.map(t => JSON.stringify((out[t] as any)[field]));
        assert.equal(
          new Set(values).size, TYPES.length,
          `"${field}" is shared between activity types — ${new Set(values).size} distinct values across ${TYPES.length} types`,
        );
      }
    });

    it(`${c.label}: titles name the format, not one shared label`, async () => {
      const out = await generateAll(c);
      const titles = TYPES.map(t => out[t].title);
      assert.equal(new Set(titles).size, TYPES.length, `duplicate titles: ${titles.join(' | ')}`);
    });
  }

  it('reports the requested type verbatim, including one the picker never offered', async () => {
    const out = await aiService.generateActivity({
      ...BASE, topic: 'قانون الجيوب', subject: 'الرياضيات', language: 'arabic',
      activityType: 'station-rotation' as any,
    } as AIRequest);
    // Falls back to the `group` blueprint for structure but must not relabel
    // itself as a group activity — activityTypeLabel() shows the raw value.
    assert.equal(out.activityType, 'station-rotation');
    assert.ok(out.steps.length > 0);
  });
});

describe('each format carries the structure that defines it', () => {
  const req = { ...BASE, topic: 'قانون الجيوب', subject: 'الرياضيات', language: 'arabic' as const };
  const blob = (a: ActivityOutput) =>
    JSON.stringify([a.objective, a.groupSize, a.materials, a.steps, a.teacherTips, a.differentiation, a.assessment]);

  it('individual: no group work anywhere in it', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'individual' } as AIRequest);
    const text = blob(a);
    // The exact wording the old template produced: «قسّم الطلبة حسب فردي».
    assert.ok(!/قسّم الطلبة/.test(text), 'an individual activity must not tell the teacher to split the class into groups');
    assert.ok(!/كل مجموعة/.test(text), 'an individual activity must not address groups');
    assert.ok(/استرجاع|الذاكرة/.test(text), 'expected a retrieval step');
    assert.ok(/محلول/.test(text), 'expected a worked example');
  });

  it('group: a jigsaw with different parts and random accountability', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'group' } as AIRequest);
    const text = blob(a);
    assert.ok(/خبراء/.test(text), 'expected expert groups');
    assert.ok(/عشوائي/.test(text), 'expected random individual accountability');
    assert.ok(/مختلفة/.test(text), 'expected each member to hold a different part');
  });

  it('discussion: a claim, a vote and a re-vote — not group work', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'discussion' } as AIRequest);
    const text = blob(a);
    assert.ok(/ادعاء/.test(text), 'expected a contestable claim');
    assert.ok(/تصويت/.test(text), 'expected a vote');
    assert.ok(/أوافق/.test(text), 'expected agree/disagree cards');
  });

  it('hands-on: physical materials and a measured-vs-computed comparison', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'hands-on' } as AIRequest);
    const text = blob(a);
    assert.ok(/مسطرة|منقلة/.test(a.materials.join(' ')), `expected real equipment, got: ${a.materials.join(', ')}`);
    assert.ok(/قِس|قياس/.test(text), 'expected a measuring step');
    assert.ok(/الفرق/.test(text), 'expected students to reconcile measurement with the rule');
  });

  it('game: rules, rounds, scoring and a win condition', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'game' } as AIRequest);
    const text = blob(a);
    assert.ok(/القواعد/.test(text), 'a game needs rules');
    assert.ok(/الجولة الأولى/.test(text) && /الجولة الثانية/.test(text), 'a game needs more than one round');
    assert.ok(/لوحة النتائج|النقاط/.test(text), 'a game needs scoring');
    assert.ok(/الفائز|فوز/.test(text), 'a game needs a win condition');
  });

  // The speaking formats (2026-12-04). Each is pinned on what makes it more
  // than the discussion with a new title.
  it('debate: sides drawn by lot, fixed turns, judges on criteria — not a vote', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'debate' } as AIRequest);
    const text = blob(a);
    assert.ok(/بالقرعة/.test(text), 'sides must be assigned, not chosen');
    assert.ok(/افتتاح/.test(text) && /ردّ/.test(text) && /ختام/.test(text), 'expected opening, rebuttal and closing turns');
    assert.ok(/تحكيم/.test(text) && /معيار|معايير/.test(text), 'expected judging against criteria');
    assert.ok(/دليل/.test(text), 'arguments need evidence');
    assert.ok(!/«أوافق» \/ «لا أوافق»/.test(text), 'a debate is not the discussion’s agree/disagree vote');
  });

  it('role-play: secret conflicting role cards, an observer, a written agreement, no winner', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'role-play' } as AIRequest);
    const text = blob(a);
    assert.ok(/سرّي/.test(text), 'the role cards must be secret');
    assert.ok(/حدّك/.test(text) && /هدفك/.test(text), 'each card needs a goal and a limit');
    assert.ok(/مراقب/.test(text), 'expected an observer');
    assert.ok(/اتفاق/.test(text) && /يوقّع/.test(text), 'expected a signed agreement');
    assert.ok(/تنازل/.test(text), 'expected concessions to be tracked');
    assert.ok(!/لوحة النتائج|الفريق الفائز/.test(text), 'a negotiation has no scoreboard or winning team');
  });

  it('presentation: criteria first, a topic per speaker, rehearsal, everyone speaks', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'presentation' } as AIRequest);
    const text = blob(a);
    assert.ok(/معايير/.test(text), 'expected announced criteria');
    assert.ok(/بطاقة إلقاء/.test(text), 'expected a cue card rather than a script');
    assert.ok(/تدريب ثنائي/.test(text), 'expected paired rehearsal');
    assert.ok(/دوائر/.test(text), 'expected small circles so every student speaks');
    assert.ok(/تأمّل/.test(text), 'expected a speaker reflection');
    // Each member of a circle gets a different topic, numbered 1–5.
    const topics = a.steps[0]!.description.split('\n').filter(l => /^\d\. /.test(l));
    assert.equal(topics.length, 5, `expected five numbered topics, got ${topics.length}`);
    assert.equal(new Set(topics.map(l => l.slice(3))).size, 5, 'topics repeat');
  });

  // Peer teaching (2026-12-04) is pinned on what makes it more than the jigsaw
  // in pairs: different cards, the learner holds the pen, and a NEW item each
  // solves alone as the proof.
  it('peer-teaching: two different cards, learner holds the pen, a fresh check item each', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'peer-teaching' } as AIRequest);
    const text = blob(a);
    assert.ok(/أزواج/.test(text), 'peer teaching is in pairs');
    assert.ok(/القلم مع المتعلّم/.test(text), 'the learner must hold the pen');
    assert.ok(/تبادلا الدورين/.test(text), 'the two swap roles');
    assert.ok(!/مجموعات الخبراء|كيس أرقام/.test(text), 'this is not the jigsaw');
    const first = a.steps[0]!.description;
    const cardA = first.match(/أ\) تعلّم لتعلّم: (.*)/)?.[1];
    const cardB = first.match(/ب\) تعلّم لتعلّم: (.*)/)?.[1];
    assert.ok(cardA && cardB && cardA !== cardB, `two different cards: ${first}`);
    const proof = a.steps[4]!.description;
    const checkB = proof.match(/سؤال \(ب\): (.*)/)?.[1];
    const checkA = proof.match(/سؤال \(أ\): (.*)/)?.[1];
    assert.ok(checkA && checkB, proof);
    // The proof question is a new item, never the one that was taught.
    assert.notEqual(checkB, cardA);
    assert.notEqual(checkA, cardB);
    assert.match(proof, /الإجابات:/, 'the teacher gets the check keys');
  });

  // A draw mixes question kinds; with too few items no card found a same-kind
  // check and the teacher got no keys in about half the runs.
  it('peer-teaching: the draw yields check keys every time, not by luck', async () => {
    for (let i = 0; i < 25; i++) {
      const a = await aiService.generateActivity({ ...req, activityType: 'peer-teaching' } as AIRequest);
      assert.match(a.steps[4]!.description, /الإجابات:/, `run ${i}`);
    }
  });

  it('peer-teaching with no item bank teaches lesson concepts and checks by teach-back', async () => {
    const a = await aiService.generateActivity({
      ...BASE, topic: 'الروابط الأيونية', subject: 'الكيمياء', language: 'arabic', activityType: 'peer-teaching',
    } as AIRequest);
    assert.equal(a.steps.length, 5);
    assert.ok(!/undefined|NaN|\$\{/.test(JSON.stringify(a)));
  });

  // Think-pair-share (2026-12-04) is pinned apart from the discussion, which
  // has one think-pair-share stage around a claim and two votes.
  it('think-pair-share: three cycles, write before talking, one joint answer, drawn names, no vote', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'think-pair-share' } as AIRequest);
    const text = blob(a);
    const cycles = a.steps.filter(s => /• فكّر/.test(s.description) && /• زاوج/.test(s.description) && /• شارك/.test(s.description));
    assert.equal(cycles.length, 3, 'three think → pair → share cycles');
    assert.ok(/يكتب إجابته على ورقته قبل أي كلام/.test(text), 'think means writing before talking');
    assert.ok(/إجابة (\*\*)?واحدة/.test(text), 'the pair writes one joint answer');
    assert.ok(/اسحب عود اسم/.test(text) && /باسم الزوج/.test(text), 'a drawn name answers for the pair');
    assert.ok(/لماذا/.test(a.steps[3]!.description), 'the third cycle asks why');
    assert.ok(!/«أوافق» \/ «لا أوافق»|تصويت/.test(text), 'no claim and no vote — that is the discussion');
    assert.match(a.steps[1]!.description, /الإجابة:/, 'the teacher gets the key');
  });

  // Press conference (2026-12-05) is pinned apart from the presentation (the
  // expert never gives a talk) and peer teaching (the audience writes a report).
  it('press-conference: a question ladder, follow-ups from the answer, two expert rounds, a signed report', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'press-conference' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    assert.ok(/\(1\)/.test(a.steps[0]!.description) && /\(2\)/.test(a.steps[0]!.description) && /\(3\)/.test(a.steps[0]!.description), 'a three-rung ladder');
    assert.ok(/سؤال متابعة يبدأ من كلام الخبير/.test(a.steps[0]!.description), 'the third rung starts from what the expert said');
    assert.ok(/الخبير \(أ\)/.test(a.steps[2]!.description) && /الخبير \(ب\)/.test(a.steps[2]!.description), 'both experts get a round');
    assert.ok(/ولا يقرأ بطاقته/.test(text), 'the expert answers in their own words');
    assert.ok(/يوقّع/.test(a.steps[3]!.description), 'the expert signs the report');
    assert.match(a.steps[1]!.description, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  // Gallery walk (2026-12-06) is pinned apart from peer teaching (no tutor, no
  // fresh proof item) and the press conference (no expert, no interview).
  it('gallery-walk: a comment rule, a circled step, two rounds with swapped roles, a changed poster', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'gallery-walk' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    assert.match(a.steps[0]!.description, /«نجمة»/);
    assert.match(a.steps[0]!.description, /«سؤال»/);
    assert.match(a.steps[1]!.description, /دائرة/, 'the author circles the step they expect to be got wrong');
    assert.match(a.steps[2]!.description, /مضيفًا/);
    assert.match(a.steps[2]!.description, /يتبادل الزوجان الدورين/);
    assert.match(a.steps[3]!.description, /غيّرنا/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  // Fishbowl (2026-12-06) is pinned apart from the discussion (no claim, no
  // vote: the inner circle solves a card with a right answer) and the other
  // group formats (half the class watches one speaker each and tallies).
  it('fishbowl: three listening moves, an empty chair, a talking object, swapped circles, feedback with evidence', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'fishbowl' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    for (const move of ['«أعاد»', '«سأل»', '«بنى»']) assert.ok(a.steps[0]!.description.includes(move), move);
    assert.match(a.steps[0]!.description, /كرسي/);
    assert.match(a.steps[0]!.description, /أداة الكلام/);
    assert.match(a.steps[1]!.description, /يعدّ/, 'the observer tallies');
    assert.match(a.steps[2]!.description, /تبادل الدائرتان/);
    assert.match(a.steps[3]!.description, /ثلاثة أشياء/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  it('fishbowl: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'fishbowl' } as AIRequest);
    const m = /الإجابة: ([^]*?)\.\)/.exec(a.steps[1]!.description);
    const n = /الإجابة: ([^]*?)\.\)/.exec(a.steps[2]!.description);
    assert.ok(m && n, 'both keys are printed');
    assert.notEqual(a.steps[1]!.description.split('\n')[1], a.steps[2]!.description.split('\n')[1], 'a different question each round');
  });

  // Numbered heads together (2026-12-06) is pinned apart from think-pair-share
  // (no individual writing first), peer teaching and the fishbowl (no
  // observers): numbered members, a random draw, a silent group, the reason
  // after every step, and a different number in round two.
  it('numbered-heads: numbers, a random draw, a silent group, reasons after each step, a new number in round two', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'numbered-heads' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    assert.match(a.steps[0]!.description, /من 1 إلى 4/);
    assert.match(a.steps[0]!.description, /سأسحب رقمًا/);
    assert.match(a.steps[1]!.description, /يستطيع أن يشرحه/);
    assert.match(a.steps[2]!.description, /عشوائيًا/);
    assert.match(a.steps[2]!.description, /السبب بعد كل خطوة/);
    assert.match(a.steps[2]!.description, /تسكت/);
    assert.match(a.steps[3]!.description, /رقمًا جديدًا غير الرقم الأول/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  it('numbered-heads: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'numbered-heads' } as AIRequest);
    assert.ok(/الإجابة: ([^]*?)\.\)/.test(a.steps[1]!.description) && /الإجابة: ([^]*?)\.\)/.test(a.steps[3]!.description), 'both keys are printed');
    assert.notEqual(a.steps[1]!.description.split('\n')[1], a.steps[3]!.description.split('\n')[1], 'a different question each round');
  });

  // Reciprocal teaching (2026-12-08) is pinned apart from numbered heads (all
  // four speak in order, nobody is drawn) and think-pair-share (talk before
  // any calculation): four roles with a question each, a rule that nobody
  // calculates before all four have spoken, a prediction checked against the
  // answer, and roles that move for the second card.
  it('reciprocal: four roles, talk before calculation, a prediction checked, roles that move', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'reciprocal' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    for (const role of ['«الملخِّص»', '«المتسائل»', '«الموضِّح»', '«المتنبِّئ»']) assert.ok(a.steps[0]!.description.includes(role), role);
    assert.match(a.steps[0]!.description, /ولا يكتب قبل أن يتكلم الأربعة/);
    assert.match(a.steps[1]!.description, /توقّعنا/);
    assert.match(a.steps[2]!.description, /ينتقل كل طالب إلى الدور التالي/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  it('reciprocal: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'reciprocal' } as AIRequest);
    assert.ok(/الإجابة: ([^]*?)\.\)/.test(a.steps[1]!.description) && /الإجابة: ([^]*?)\.\)/.test(a.steps[2]!.description), 'both keys are printed');
    assert.notEqual(a.steps[1]!.description.split('\n')[1], a.steps[2]!.description.split('\n')[1], 'a different question each round');
  });

  // Jigsaw (2026-12-09): the information is split, so nobody sees the other card;
  // experts solve and write notes, then teach from notes face down, then solve.
  it('jigsaw: split cards, expert groups, teaching from notes face down, a solo solve', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'jigsaw' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    assert.match(a.steps[0]!.description, /لن ترى بطاقة زميلك/);
    assert.match(a.steps[1]!.description, /مجموعة خبراء|مجموعات الخبراء|خبراء/);
    assert.match(a.steps[2]!.description, /مقلوبة|مقلوب/);
    assert.match(a.steps[3]!.description, /وحده/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  // Inside-outside circles (2026-12-09): the partner changes, talk is aloud only.
  it('inside-outside: two circles, nothing written until the end, a new partner, say something new', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'inside-outside' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    assert.match(a.steps[0]!.description, /دائرة داخلية/);
    assert.match(a.steps[0]!.description, /لا يكتب أحد/);
    assert.match(a.steps[2]!.description, /شريك جديد/);
    assert.match(a.steps[2]!.description, /لم يقله شريكك السابق/);
    assert.match(a.steps[3]!.description, /وحده/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  it('inside-outside: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'inside-outside' } as AIRequest);
    const d = a.steps[1]!.description;
    const keys = [...d.matchAll(/الإجابة: ([^]*?)\.\)/g)].map((m) => m[1]);
    assert.equal(keys.length, 2, 'both keys are printed');
    // Compare the questions, not the keys: two different items can share an
    // answer (two Law of Sines draws both came to 5√2 and failed CI).
    const cards = [...d.matchAll(/\((?:أ|ب)\):\n([^]*?)\n\(للمعلم/g)].map((m) => m[1]);
    assert.equal(cards.length, 2, 'both cards are printed');
    assert.notEqual(cards[0], cards[1]);
  });

  // Solution chain (2026-12-10): one step per voice, «قف» to ask why, no writing until the answer.
  it('solution-chain: one step per voice, a «قف» to ask why, nothing written until the answer', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'solution-chain' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    assert.match(a.steps[0]!.description, /خطوة واحدة/);
    assert.match(a.steps[0]!.description, /قف/);
    assert.match(a.steps[0]!.description, /لا يكتب أحد/);
    assert.match(a.steps[2]!.description, /طالب آخر/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  // Say it back (2026-12-18): restate before replying, «صحيح» before adding, nothing written.
  it('say-it-back: a restatement «سمعتك تقول…» before any reply, a «صحيح», nothing written', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'say-it-back' } as AIRequest);
    const text = blob(a);
    assert.equal(a.steps.length, 5);
    assert.match(a.steps[0]!.description, /سمعتك تقول…/);
    assert.match(a.steps[0]!.description, /صحيح/);
    assert.match(a.steps[0]!.description, /لا يكتب أحد/);
    assert.match(a.steps[2]!.description, /يتبادل/);
    assert.match(text, /الإجابة:/, 'the teacher gets the key to both cards');
    assert.ok(!/تصويت|الفائز|نقاط/.test(text), 'no vote, winner or points');
  });

  it('say-it-back: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'say-it-back' } as AIRequest);
    const k1 = /الإجابة: ([^]*?)\.\)/.exec(a.steps[1]!.description);
    const k2 = /الإجابة: ([^]*?)\.\)/.exec(a.steps[2]!.description);
    assert.ok(k1 && k2, 'both keys are printed');
    // Compare the questions, not the keys: two different items can share an
    // answer (two Law of Sines draws both came to 18 and failed CI).
    const cards = [a.steps[1]!, a.steps[2]!].map((s) => /\n([^]*?)\n\(للمعلم/.exec(s.description)?.[1]);
    assert.ok(cards[0] && cards[1], 'both cards are printed');
    assert.notEqual(cards[0], cards[1]);
  });

  it('solution-chain: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'solution-chain' } as AIRequest);
    const k1 = /الإجابة: ([^]*?)\.\)/.exec(a.steps[1]!.description);
    const k2 = /الإجابة: ([^]*?)\.\)/.exec(a.steps[2]!.description);
    assert.ok(k1 && k2, 'both keys are printed');
    // The questions, not the keys, as in say-it-back above.
    const cards = [a.steps[1]!, a.steps[2]!].map((s) => /\n([^]*?)\n\(للمعلم/.exec(s.description)?.[1]);
    assert.ok(cards[0] && cards[1], 'both cards are printed');
    assert.notEqual(cards[0], cards[1]);
  });

  it('jigsaw: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'jigsaw' } as AIRequest);
    const d = a.steps[1]!.description;
    const keys = [...d.matchAll(/الإجابة: ([^]*?)\.\)/g)].map((m) => m[1]);
    assert.equal(keys.length, 2, 'both keys are printed');
    // Compare the questions, not the keys: two different items can share an
    // answer (two Law of Sines draws both came to 5√2 and failed CI).
    const cards = [...d.matchAll(/\((?:أ|ب)\):\n([^]*?)\n\(للمعلم/g)].map((m) => m[1]);
    assert.equal(cards.length, 2, 'both cards are printed');
    assert.notEqual(cards[0], cards[1]);
  });

  it('gallery-walk: the two cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'gallery-walk' } as AIRequest);
    const m = /بطاقة \(أ\): ([^]*?)\nبطاقة \(ب\): ([^]*?)\n/.exec(a.steps[0]!.description);
    assert.ok(m, 'both cards are printed');
    assert.notEqual(m![1], m![2]);
  });

  it('press-conference: the two expert cards are different items', async () => {
    const a = await aiService.generateActivity({ ...req, activityType: 'press-conference' } as AIRequest);
    // The questions, not the keys, as in say-it-back above: two different items
    // can share an answer (both «5√2» failed CI), and the teacher needs the
    // question text to make the card at all.
    const cards = [...a.steps[1]!.description.matchAll(/بطاقة الخبير \((?:أ|ب)\):\n([^]*?)\n\(للمعلم/g)].map((m) => m[1]);
    assert.equal(cards.length, 2, 'both cards are printed');
    assert.notEqual(cards[0], cards[1]);
    assert.equal((a.steps[1]!.description.match(/الإجابة:/g) ?? []).length, 2, 'and both keys');
  });

  it('debate: a teacher’s question in the objective becomes the motion', async () => {
    const q = 'هل يجب أن تكون الآلة الحاسبة مسموحة في امتحان الرياضيات؟';
    const a = await aiService.generateActivity({ ...req, activityType: 'debate', objectives: `يتناظر الطلبة: ${q}` } as AIRequest);
    assert.ok(a.steps[0]!.description.includes(q), a.steps[0]!.description);
  });

  it('the speaking formats work in English and for a subject with no item bank', async () => {
    for (const activityType of ['debate', 'role-play', 'presentation', 'peer-teaching', 'think-pair-share', 'press-conference', 'gallery-walk', 'fishbowl', 'numbered-heads', 'reciprocal', 'jigsaw', 'inside-outside', 'solution-chain', 'say-it-back']) {
      for (const r of [
        { ...BASE, topic: 'Law of Sines', subject: 'Mathematics', language: 'english' as const },
        { ...BASE, topic: 'الروابط الأيونية', subject: 'الكيمياء', language: 'arabic' as const },
      ]) {
        const a = await aiService.generateActivity({ ...r, activityType } as AIRequest);
        const text = JSON.stringify(a);
        assert.equal(a.activityType, activityType);
        assert.ok(!/undefined|NaN|\$\{/.test(text), `${activityType}/${r.language}: a template leaked`);
        assert.equal(a.steps.length, 5, `${activityType}: five steps`);
      }
    }
  });
});

describe('warm-up is not the lesson activity again', () => {
  const req = { grade: 'الصف العاشر', topic: 'قانون الجيوب', subject: 'الرياضيات', language: 'arabic' as const };

  it('has its own steps, materials and assessment', async () => {
    const warmup = await aiService.generateActivity({ ...req, duration: 8, activityVariant: 'warmup' } as AIRequest);
    const activity = await aiService.generateActivity({
      ...req, duration: 30, activityType: 'group', activityVariant: 'main', continueMathPractice: true,
    } as AIRequest);

    assert.notDeepEqual(warmup.steps.map(s => s.title), activity.steps.map(s => s.title));
    assert.notDeepEqual(warmup.materials, activity.materials);
    assert.notEqual(warmup.assessment, activity.assessment);
    assert.notEqual(warmup.teacherTips.join(), activity.teacherTips.join());
  });

  it('does not pose the same problems the activity then poses', async () => {
    const warmup = await aiService.generateActivity({ ...req, duration: 8, activityVariant: 'warmup' } as AIRequest);
    const activity = await aiService.generateActivity({
      ...req, duration: 30, activityType: 'group', activityVariant: 'main', continueMathPractice: true,
    } as AIRequest);

    const lines = (a: ActivityOutput) => a.steps.flatMap(s => s.description.split('\n'));
    // Every numeric problem the warm-up puts on the board should be gone by
    // the time the activity runs. Compare on the equations, not the prose — and
    // on a problem's givens together, not one value at a time: law-of-sines
    // problems with exact answers all use 30°, 45°, 60° and 90°, so «A = 30»
    // in two different triangles is not the same problem (2026-11-13).
    const problem = (line: string) => (line.match(/[a-z]\s*=\s*-?\d+(\.\d+)?/gi) ?? []).map(t => t.replace(/\s/g, '')).sort().join(' ');
    const warmProblems = new Set(lines(warmup).map(problem).filter(Boolean));
    const overlap = lines(activity).map(problem).filter(p => p && warmProblems.has(p));
    assert.equal(
      overlap.length, 0,
      `the activity re-posed a warm-up problem: ${[...new Set(overlap)].join(' | ')}`,
    );
  });

  it('is short and its steps add up to its stated duration', async () => {
    const warmup = await aiService.generateActivity({ ...req, duration: 8, activityVariant: 'warmup' } as AIRequest);
    assert.equal(warmup.steps.length, 3, 'a warm-up is three steps, not a four-step lesson activity');
    assert.equal(warmup.totalDuration, 8);
  });
});

describe('step durations sum to the stated total', () => {
  // The old generator hard-coded 5 / stepDur / stepDur / 5, so a 10-minute
  // warm-up reported 10 while its steps summed to 20.
  for (const duration of [8, 10, 20, 30, 45, 60]) {
    it(`${duration} min: every format's steps sum to exactly ${duration}`, async () => {
      for (const type of [...TYPES, null]) {
        const a = await aiService.generateActivity({
          grade: 'الصف العاشر', topic: 'قانون الجيوب', subject: 'الرياضيات', language: 'arabic',
          duration,
          ...(type ? { activityType: type } : { activityVariant: 'warmup' as const }),
        } as AIRequest);
        const sum = a.steps.reduce((s, x) => s + x.durationMin, 0);
        assert.equal(sum, a.totalDuration, `${type ?? 'warmup'} @ ${duration}min: steps sum to ${sum}`);
        assert.equal(a.totalDuration, duration);
        assert.ok(a.steps.every(s => s.durationMin >= 1), 'no zero-length steps');
      }
    });
  }
});

describe('distributeMinutes', () => {
  it('always sums to the total, with whole minutes of at least 1', () => {
    for (let total = 6; total <= 90; total++) {
      for (const weights of [[1, 1, 1], [1.2, 1.8, 3, 1.3], [1, 2.4, 2.6, 1.2], [2, 2, 1], [1, 9]]) {
        const out = distributeMinutes(total, weights);
        assert.equal(out.length, weights.length);
        assert.equal(out.reduce((s, v) => s + v, 0), total, `total ${total}, weights ${weights}`);
        assert.ok(out.every(v => Number.isInteger(v) && v >= 1), `total ${total}: ${out}`);
      }
    }
  });

  it('never returns a step below one minute, even when the total is too small', () => {
    // Four steps cannot fit in one minute. The floor wins and the sum grows;
    // callers report the sum, so nothing claims a duration it does not have.
    const out = distributeMinutes(1, [1, 1, 1, 1]);
    assert.deepEqual(out, [1, 1, 1, 1]);
    assert.equal(distributeMinutes(2, [1, 2, 3]).reduce((s, v) => s + v, 0), 3);
  });
});

describe('blueprint registry', () => {
  it('covers every id it exports, in both languages', async () => {
    for (const id of ACTIVITY_BLUEPRINT_IDS) {
      for (const language of ['arabic', 'english'] as const) {
        const a = await aiService.generateActivity({
          grade: 'الصف العاشر', topic: 'قانون الجيوب', subject: 'الرياضيات', language,
          ...(id === 'warmup' ? { activityVariant: 'warmup' as const } : { activityType: id as any }),
        } as AIRequest);
        assert.ok(a.steps.length >= 3, `${id}/${language}: too few steps`);
        assert.ok(a.materials.length > 0, `${id}/${language}: no materials`);
        assert.ok(a.teacherTips.length >= 2, `${id}/${language}: too few tips`);
        assert.ok(a.assessment.length > 20, `${id}/${language}: no real assessment`);
      }
    }
  });
});
