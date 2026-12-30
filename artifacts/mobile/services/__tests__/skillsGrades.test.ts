/**
 * The grade a Skills Corner example is for is read from the lesson it is tied
 * to, never typed beside it, so a teacher can tell whether an activity fits.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SKILL_ROUTINES } from '@workspace/curriculum/skills';
import { coverageLine, examplePlace } from '../skillsGrades.ts';

const ex = (lessonId: string, subjectId: string) => ({ lessonId, subjectId });
const MATH_10 = ex('kbl-math-s1-nccd-u1_l4', 'mathematics');
const CHEM_10 = ex('kbl-chem-s2-nccd-u4_l2', 'chemistry');

describe('examplePlace', () => {
  it('names the subject and the grade of the example\'s lesson', () => {
    assert.equal(examplePlace(MATH_10, 'ar'), 'الرياضيات · الصف العاشر');
    assert.equal(examplePlace(CHEM_10, 'en'), 'Chemistry · Grade 10');
  });

  it('says nothing for a lesson it cannot find', () => {
    assert.equal(examplePlace(ex('kbl-nothing', 'mathematics'), 'ar'), '');
  });
});

describe('coverageLine', () => {
  it('puts the grade first, then each of its subjects once', () => {
    assert.equal(coverageLine([MATH_10, CHEM_10, MATH_10], 'ar'), 'الصف العاشر · الرياضيات والكيمياء');
    assert.equal(coverageLine([CHEM_10, MATH_10], 'en'), 'Grade 10 · Chemistry and Mathematics');
  });

  it('keeps each grade\'s own subjects together, lowest grade first', () => {
    const grade9 = ex('kbl-g9-math-s1-nccd-u1_l1', 'mathematics');
    assert.equal(
      coverageLine([CHEM_10, grade9], 'ar'),
      'الصف التاسع · الرياضيات؛ الصف العاشر · الكيمياء',
    );
  });

  it('leaves out a lesson it cannot find', () => {
    assert.equal(coverageLine([ex('kbl-nothing', 'mathematics')], 'ar'), '');
    assert.equal(coverageLine([MATH_10, ex('kbl-nothing', 'chemistry')], 'ar'), 'الصف العاشر · الرياضيات');
  });

  it('has a grade for every shipped example', () => {
    for (const r of SKILL_ROUTINES) {
      for (const e of r.examples) assert.notEqual(examplePlace(e, 'ar'), '', `${r.id}: ${e.lessonId}`);
    }
  });
});
