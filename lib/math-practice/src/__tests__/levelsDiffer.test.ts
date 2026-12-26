/**
 * Easy and hard must ask different questions, not the same ones again.
 *
 * Found 2026-12-26: these generators took `diff` and never read it, so an easy
 * and a hard quiz of one lesson were word for word the same paper (same seed).
 * `stemFrame` drops the numbers, so a pass here means a different *kind* of
 * question, not the same ask with a bigger number.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { TOPICS, makeTopicItem } from '../topics.ts';
import { stemFrame } from '../stemFrame.ts';
import { makeElementaryItem } from '../elementary.ts';
import type { DiffTier } from '../index.ts';

const IDS = [
  // geometry.ts
  'circle_chords', 'circle_angles', 'bearing', 'sine_area', 'parallel_proof', 'medians_centroid',
  'trig_ratios', 'trig_applications', 'rotate', 'dilate_g7', 'angles_line_point', 'triangle_angles',
  'quad_name_g5', 'prism_pyramid_parts', 'coord_plane_g6', 'reflect_axes', 'quad_name_g6', 'sector_fraction',
  // algebra.ts
  'intervals', 'ineq_compound', 'interpret_graphs', 'quad_function', 'quad_vertex', 'ineq_write', 'ineq_multi',
  'sys_graph', 'sys_elim', 'real_numbers', 'line_standard', 'line_point_slope', 'rat_expr_muldiv',
  'rat_expr_addsub', 'rat_eq', 'eq_mixed',
  // grade10.ts, grade10b.ts, stats.ts, topics.ts
  'g10_trig_full_turn', 'g10_trig_equations', 'g10_sine_law', 'g10_cosine_law', 'g10_scatter_lab', 'scatter',
  'collect_data_g6', 'rat_to_dec_g7', 'rat_compare', 'repeating',
];

function seeded(s: number) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('easy and hard ask different kinds of question', () => {
  for (const id of IDS) {
    it(id, () => {
      const topic = TOPICS.find(t => t.id === id);
      assert.ok(topic, `no generator «${id}»`);
      const draw = (diff: DiffTier) => Array.from({ length: 200 }, (_, i) => {
        const item = makeTopicItem(topic, topic.grades[0], diff, new Set(), seeded(i + 1));
        assert.ok(item.promptAr && item.answer, `${id} ${diff}: empty question or answer`);
        assert.ok(!item.wrongs.includes(item.answer), `${id} ${diff}: a wrong option equals the answer`);
        return stemFrame(item.promptAr!);
      });
      const easy = draw('easy');
      const hard = draw('hard');
      const inHard = new Set(hard);
      const inEasy = new Set(easy);
      const easyShared = easy.filter(f => inHard.has(f)).length / easy.length;
      const hardShared = hard.filter(f => inEasy.has(f)).length / hard.length;
      assert.ok(easyShared < 0.5 && hardShared < 0.5,
        `${id}: ${Math.round(easyShared * 100)}% of easy and ${Math.round(hardShared * 100)}% of hard stems appear at the other level`);
      // Medium is a level of its own too: it must still produce a question.
      draw('medium');
    });
  }
});

describe('the Grade 5 and 6 drills differ by level too', () => {
  for (const [title, grade] of [['قِسْمَةُ الكُسورِ', 5], ['مُقارَنَةُ الأَعْدادِ الْعَشْرِيَّةِ وَتَرْتيبُها', 5], ['جَمْعُ الكُسورِ وَطَرْحُها', 6]] as const) {
    it(`«${title}» (grade ${grade})`, () => {
      const draw = (diff: DiffTier) => Array.from({ length: 200 }, (_, i) => {
        const item = makeElementaryItem(title, grade, diff, new Set(), seeded(i + 1));
        assert.ok(item.answer && !item.wrongs.includes(item.answer), `${title} ${diff}: ${item.eq}`);
        return stemFrame(item.promptAr ?? item.eq);
      });
      const easy = draw('easy');
      const hard = draw('hard');
      const inHard = new Set(hard);
      const inEasy = new Set(easy);
      assert.ok(easy.filter(f => inHard.has(f)).length < 100, `${title}: easy stems appear at hard`);
      assert.ok(hard.filter(f => inEasy.has(f)).length < 100, `${title}: hard stems appear at easy`);
      draw('medium');
    });
  }
});

// Splitting kinds by level can starve one: medium «جمع البيانات» had four
// distinct questions, so a ten-question quiz came back with four.
describe('every level still fills a ten-question paper', () => {
  for (const level of ['easy', 'medium', 'hard'] as DiffTier[]) {
    it(`collect_data_g6 ${level}`, () => {
      const t = TOPICS.find(x => x.id === 'collect_data_g6')!;
      const stems = new Set<string>();
      for (let i = 0; i < 300; i++) stems.add(makeTopicItem(t, t.grades[0], level, new Set()).promptAr!);
      assert.ok(stems.size >= 12, `${stems.size} distinct stems`);
    });
  }
});
