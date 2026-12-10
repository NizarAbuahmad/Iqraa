/**
 * With live AI off there is nothing that can aim a worksheet at a
 * misconception, so the offline generator IGNORES `remedial` and returns the
 * ordinary worksheet for the lesson. That is deliberate (spec, Link 2): the
 * worksheet screen says so with a note instead of implying it is targeted.
 * This test exists so nobody "fixes" it by weaving the stems into a bank draw.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { aiService } from '../ai/generators.ts';
import type { AIRequest } from '../ai/AIService.ts';

const MATH = { topic: 'المعادلات الأسية', subject: 'الرياضيات', grade: 'الصف العاشر' };

describe('offline worksheet ignores remedial', () => {
  it('does not put a missed stem anywhere in the paper', async () => {
    const stem = 'سؤال-فريد-لا-يوجد-في-أي-بنك-٩٩١';
    const wrongChoice = 'جواب-فريد-٩٩٢';
    const request = {
      ...MATH,
      language: 'arabic',
      difficulty: 'medium',
      numQuestions: 8,
      remedial: [{ stem, wrongChoice }],
    } as AIRequest;
    const out = await aiService.generateWorksheet(request);
    assert.ok(!JSON.stringify(out).includes(stem));
    assert.ok(!JSON.stringify(out).includes(wrongChoice));
    assert.ok(out.sections.length > 0);
  });
});
