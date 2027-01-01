import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEVELS, startLevel, board, canStillClear } from '../../public/lessons/grade-1/mathematics/u3_l4-make-ten/rules.js';
import { LEVELS as TENS, add, empty, value } from '../../public/lessons/grade-1/mathematics/u1_l2-tens-ones/rules.js';
import { LEVELS as PAIRS, sign, hint } from '../../public/lessons/grade-1/mathematics/u2_l4-compare/rules.js';
import { STEPS, LINES, PRAISE, choose, wordsOf } from '../../public/lessons/grade-1/arabic/s2-u8_l3-star/story.js';
import { TIMES } from '../../public/lessons/grade-1/arabic/s2-u8_l3-star/times.js';
import { scene, pic } from '../../public/lessons/grade-1/arabic/s2-u8_l3-star/art.js';
import { KB_LESSONS } from '../knowledgeBase.ts';
import { LESSON_GAME_PAGES } from '../lessonPages.ts';

describe('lesson game pages', () => {
  it('point at a real lesson and a real page', () => {
    for (const [id, { path }] of Object.entries(LESSON_GAME_PAGES)) {
      assert.ok(KB_LESSONS.some(l => l.id === id), id);
      assert.ok(existsSync(fileURLToPath(new URL(`../../public${path}index.html`, import.meta.url).href)), path);
    }
  });
});

describe('the bus of ten', () => {
  it('can finish every level', () => {
    LEVELS.forEach((_: unknown, i: number) => assert.ok(canStillClear(startLevel(i)), `level ${i + 1}`));
  });

  it('refuses a group that does not fit, and sees a dead end', () => {
    assert.equal(board(startLevel(2), 0, 0).result, 'too-many'); // 9 + 2
    assert.equal(canStillClear(board(startLevel(0), 0, 1).state), false); // 7 + 1, then only 3 and 5
  });
});

describe('the tens factory', () => {
  it('bundles ten ones into a ten', () => {
    let s = empty;
    for (let i = 0; i < 10; i++) s = add(s, 'one');
    assert.deepEqual(s, { tens: 1, ones: 0, bundled: true });
  });

  it('can build every number, and stops at 99', () => {
    for (const { n } of TENS) {
      let s = empty;
      for (let i = 0; i < Math.floor(n / 10); i++) s = add(s, 'ten');
      for (let i = 0; i < n % 10; i++) s = add(s, 'one');
      assert.equal(value(s), n);
    }
    assert.equal(value(add({ tens: 9, ones: 9 }, 'one')), 99);
  });
});

describe('the hungry crocodile', () => {
  it('picks the sign and gives the book hint', () => {
    assert.deepEqual(PAIRS.slice(0, 3).map((p: { a: number; b: number }) => sign(p.a, p.b)), ['>', '<', '=']);
    assert.match(hint(26, 35), /العشرات/);
    assert.match(hint(26, 23), /الآحاد/);
  });
});

describe('the star story', () => {
  type Step = { id: string; text?: string; who?: string; scene?: string; quiz?: 'pick' | 'order'; right?: number; shown?: number[]; options?: { pic?: string; label: string }[] };
  const steps = STEPS as Step[];
  const quizzes = steps.filter(s => s.quiz);

  it('tells the story as the book prints it (pp. 80-81)', () => {
    assert.deepEqual(steps.filter(s => s.text).map(s => [s.who, s.text]), [
      ['narrator', 'نَجْمَةٌ مِنَ السَّمَاءِ'],
      ['narrator', 'أَعْطَتِ الْمُعَلِّمَةُ شَرِيفًا ثَلَاثَ نَجْمَاتٍ؛ لِاجْتِهَادِهِ وَتَعَاوُنِهِ مَعَ أَفْرَادِ مَجْمُوعَتِهِ،'],
      ['narrator', 'رَجَعَ شَرِيفٌ إِلَى الْبَيْتِ وَهُوَ يُفَكِّرُ مَاذَا سَيَفْعَلُ بِالنَّجْمَاتِ الثَّلَاثِ.'],
      ['sharif', 'يَا حَنِينُ، أُرِيدُ أَنْ أُهْدِيَكِ نَجْمَةً.'],
      ['haneen', 'أَنَا أُرِيدُ نَجْمَةً مِنَ السَّمَاءِ.'],
      ['sharif', 'وَلَكِنَّ السَّمَاءَ بَعِيدَةٌ يَا أُخْتِي، كَيْفَ سَأَفْعَلُ؟ سَاعِدِينِي.'],
      ['haneen', 'الْأَمْرُ سَهْلٌ، خُذِ السُّلَّمَ وَاصْعَدْ إِلَى السَّمَاءِ، وَاقْطِفْ لِي نَجْمَةً لَامِعَةً.'],
      ['sharif', 'هَذِهِ فِكْرَةٌ جَمِيلَةٌ، سَأُغْمِضُ عَيْنَيَّ وَأَتَخَيَّلُ أَنِّي أَصْعَدُ إِلَى السَّمَاءِ.'],
    ]);
  });

  it('has a clip and a time for every word it says', () => {
    for (const { id, text } of LINES as { id: string; text: string }[]) {
      assert.ok(existsSync(fileURLToPath(new URL(`../../public/lessons/grade-1/arabic/s2-u8_l3-star/audio/${id}.mp3`, import.meta.url).href)), id);
      const times = (TIMES as Record<string, number[]>)[id];
      assert.equal(times.length, wordsOf(text).length, id);
      assert.deepEqual(times, [...times].sort((a, b) => a - b), id);
    }
    assert.ok((LINES as unknown[]).includes(PRAISE));
  });

  it('draws every scene and picture it names', () => {
    for (const s of steps) {
      if (s.scene) assert.match(scene(s.scene), /^<svg/);
      for (const o of s.options ?? []) if (o.pic) assert.doesNotMatch(pic(o.pic), /undefined/);
    }
  });

  it('takes the one right answer, and the order Haneen said it', () => {
    assert.deepEqual(quizzes.map(q => q.quiz === 'pick' ? q.options![q.right!].label : 'order'),
      ['السُّلَّمُ', 'نَجْمَةً', 'لِاجْتِهَادِهِ وَتَعَاوُنِهِ', 'order']);
    for (const q of quizzes.filter(s => s.quiz === 'pick'))
      assert.deepEqual(q.options!.map((_, i) => choose(q, i)), q.options!.map((_, i) => i === q.right ? 'done' : 'wrong'));
    const order = quizzes.at(-1)!;
    assert.deepEqual([0, 1, 2].map(i => choose(order, i, i)), ['more', 'more', 'done']);
    assert.equal(choose(order, 2, 0), 'wrong');
    assert.notDeepEqual(order.shown, [0, 1, 2]);
    assert.deepEqual([...order.shown!].sort(), [0, 1, 2]);
  });
});
