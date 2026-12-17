/**
 * A worksheet's purpose rides on the request only when it is remedial or enrichment: the plain paper's
 * request is byte for byte what it was, so its pooled copies and its cache key do not move.
 * The server half is `api-server/src/lib/__tests__/worksheetPurpose.test.ts`.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { resolveGeneratorGrounding } from '../kbContext.ts';
import { buildWorksheetRequest } from '../generatorRequests.ts';

const grounding = resolveGeneratorGrounding('المجسمات', 'ar', {
  scope: { gradeId: 'grade-2', subjectId: 'mathematics' }, lessonId: 'kbl-g2-math-s2-nccd-u8_l3',
});
const form = {
  gradeName: 'الصف الثاني', subjectName: 'Mathematics', topic: 'المجسمات', lang: 'ar' as const,
  difficulty: 'medium' as const, numQuestions: 8,
  questionTypes: ['multiple_choice', 'short_answer'] as ('multiple_choice' | 'short_answer')[], includePriorReview: false,
};

describe('buildWorksheetRequest purpose', () => {
  it('leaves the plain request without the field', () => {
    assert.equal('purpose' in buildWorksheetRequest(form, grounding), false);
    assert.equal('purpose' in buildWorksheetRequest({ ...form, purpose: undefined }, grounding), false);
  });
  it('carries remedial and enrichment, and changes nothing else', () => {
    const plain = buildWorksheetRequest(form, grounding);
    for (const purpose of ['remedial', 'enrichment'] as const) {
      const req = buildWorksheetRequest({ ...form, purpose }, grounding);
      assert.equal(req.purpose, purpose);
      const { purpose: _p, ...rest } = req;
      assert.deepEqual(rest, plain);
    }
  });
});
