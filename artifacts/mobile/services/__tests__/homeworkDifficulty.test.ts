/**
 * The level picker reaches homework, and the worksheet's real-life problem.
 *
 * Found 2026-12-26: `homeworkOnce` never read `req.difficulty` (practice always
 * medium, challenge always hard), and the worksheet drew its word problem at
 * medium on easy and hard papers alike.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { aiService, questionBankPolicy } from '@/services/ai/generators.ts';
import type { AIRequest, WorksheetOutput } from '@/services/ai/AIService.ts';

const MATH = { topic: 'المعادلات الأسية', subject: 'الرياضيات', grade: 'الصف العاشر', language: 'arabic' };
const TEMPLATED = { topic: 'الخلية ووظائفها', subject: 'الأحياء', grade: 'الصف العاشر', language: 'arabic' };

/** The independent-practice stems, without their work-space lines. */
const practice = (w: WorksheetOutput) => w.sections[0]!.questions.map(q => q.text.split('\n\n')[0]!);

const homework = (difficulty: AIRequest['difficulty']) => aiService.generateHomework({
  ...MATH, difficulty, numQuestions: 5, questionTypes: ['multiple_choice'],
} as AIRequest);

describe('homework follows the level picker', () => {
  it('easy and hard practice share no question', async () => {
    const easy = new Set<string>();
    const hard = new Set<string>();
    for (let i = 0; i < 4; i++) {
      practice(await homework('easy')).forEach(t => easy.add(t));
      practice(await homework('hard')).forEach(t => hard.add(t));
    }
    const shared = [...easy].filter(t => hard.has(t));
    assert.deepEqual(shared, []);
  });
});

describe('the worksheet word problem follows the level picker', () => {
  // Template tiers are only reachable for a subject with no bank.
  before(() => { questionBankPolicy.required = false; });
  after(() => { questionBankPolicy.required = true; });

  const wordProblem = async (difficulty: AIRequest['difficulty']) => {
    const w = await aiService.generateWorksheet({
      ...TEMPLATED, difficulty, numQuestions: 6, questionTypes: ['short_answer', 'word_problem'],
    } as AIRequest);
    return w.sections.filter(s => s.type === 'word_problem' || /مسألة/.test(s.title))
      .flatMap(s => s.questions.map(q => q.text)).join('\n');
  };

  it('easy draws the easy story, hard the hard one', async () => {
    assert.match(await wordProblem('easy'), /محلّ تجاري/);
    assert.match(await wordProblem('hard'), /مهندس|نتاج الدرس/);
  });
});
