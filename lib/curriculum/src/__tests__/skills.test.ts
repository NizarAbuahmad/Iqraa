/**
 * The Skills Corner's routines (`skills.ts`). Spec:
 * docs/superpowers/specs/2026-12-04-skills-corner-design.md
 *
 * Guards: every example names a lesson by id, and that lesson exists in the
 * example's own subject (a lesson title does not identify a lesson). Exactly one
 * planted mistake per practice solution. Nothing claims to be verified: no
 * verifier ever sees this content.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  FIND_AI_MISTAKE_ID,
  SKILL_IDS,
  SKILL_ROUTINES,
  SKILL_FAMILIES,
  examplesFor,
  familyRoutines,
  getSkillRoutine,
  routineAction,
  validateSkillRoutines,
  type ExampleBoard,
  type SkillRoutine,
} from '../skills.ts';
import { lessonKbId } from '../curriculumIds.ts';

interface CatalogFile { units: Array<{ lessons: Array<{ id: string }> }> }

const FILES = [
  { file: 'iqra_curriculum_g10_math_sem1.json', subject: 'math', semester: 1, subjectId: 'mathematics' },
  { file: 'iqra_curriculum_g10_math_sem2.json', subject: 'math', semester: 2, subjectId: 'mathematics' },
  { file: 'iqra_curriculum_g10_chem_sem1.json', subject: 'chem', semester: 1, subjectId: 'chemistry' },
  { file: 'iqra_curriculum_g10_chem_sem2.json', subject: 'chem', semester: 2, subjectId: 'chemistry' },
] as const;

/** kbl id → app subject id, for every grade 10 maths and chemistry lesson. */
function lessonSubjects(): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of FILES) {
    const cat = JSON.parse(readFileSync(new URL(`../data/${f.file}`, import.meta.url), 'utf8')) as CatalogFile;
    for (const unit of cat.units) {
      for (const lesson of unit.lessons) {
        out.set(lessonKbId({ gradeId: 'grade-10', subject: f.subject, semester: f.semester }, lesson.id), f.subjectId);
      }
    }
  }
  return out;
}

const T = (s: string) => ({ ar: s, en: s });
const vote: ExampleBoard = { kind: 'vote', options: [T('a'), T('b')], answer: 1 };

/** A valid routine to mutate in the validator tests. */
function good(over: Partial<SkillRoutine> = {}): SkillRoutine {
  return {
    id: 'odd-one-out',
    skill: 'critical',
    minutes: 8,
    timerSeconds: 60,
    group: 'pairs',
    titleAr: 'عنوان', titleEn: 'Title',
    purposeAr: 'هدف', purposeEn: 'Purpose',
    whyNowAr: 'لماذا', whyNowEn: 'Why',
    stepsAr: ['أ', 'ب', 'ج'], stepsEn: ['a', 'b', 'c'],
    sayAr: ['قل'], sayEn: ['Say'],
    levelsAr: ['١', '٢', '٣'], levelsEn: ['1', '2', '3'],
    examples: [
      { lessonId: 'kbl-math-s2-nccd-u5_l1', subjectId: 'mathematics', promptAr: 'س', promptEn: 'q', answerAr: 'ج', answerEn: 'a', board: vote },
      { lessonId: 'kbl-chem-s1-nccd-u3_l1', subjectId: 'chemistry', promptAr: 'س', promptEn: 'q', answerAr: 'ج', answerEn: 'a', board: vote },
    ],
    ...over,
  };
}

const solution = { stepsAr: ['١', '٢', '٣'], stepsEn: ['1', '2', '3'], wrongStep: 2, fixAr: 'تصحيح', fixEn: 'fix' };

describe('validateSkillRoutines', () => {
  it('accepts a well-formed routine', () => {
    assert.deepEqual(validateSkillRoutines([good()]), []);
  });

  it('reports a duplicate id and a non-kebab id', () => {
    const errs = validateSkillRoutines([good(), good(), good({ id: 'Bad Id' })]);
    assert.ok(errs.some(e => e.includes('duplicate id')));
    assert.ok(errs.some(e => e.includes('not kebab-case')));
  });

  it('reports an unknown skill, group, and out-of-range minutes', () => {
    const errs = validateSkillRoutines([
      good({ id: 'a', skill: 'nope' as never }),
      good({ id: 'b', group: 'crowd' as never }),
      good({ id: 'c', minutes: 45 }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('skill')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('group')));
    assert.ok(errs.some(e => e.startsWith('c:') && e.includes('minutes')));
  });

  it('reports steps outside 3–6 and languages that disagree in length', () => {
    const errs = validateSkillRoutines([
      good({ id: 'a', stepsAr: ['x', 'y'], stepsEn: ['x', 'y'] }),
      good({ id: 'b', sayAr: ['x', 'y'], sayEn: ['x'] }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('steps')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('say')));
  });

  it('reports a blank text field anywhere', () => {
    const errs = validateSkillRoutines([good({ purposeEn: '  ' })]);
    assert.ok(errs.some(e => e.includes('blank')));
  });

  it('needs an example in each v1 subject, each naming a kbl-* lesson', () => {
    const r = good();
    const errs = validateSkillRoutines([
      good({ id: 'a', examples: [r.examples[0]!, r.examples[0]!] }),
      good({ id: 'b', examples: [{ ...r.examples[0]!, lessonId: 'قانون الجيوب' }, r.examples[1]!] }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('chemistry')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('kbl-')));
  });

  it('puts aiSolution on find-ai-mistake examples only, with one in-range wrong step and a real fix', () => {
    const r = good();
    const withSol = (wrongStep: number, fixAr = 'تصحيح') => r.examples.map(({ board: _, ...e }) => ({ ...e, aiSolution: { ...solution, wrongStep, fixAr } }));
    assert.deepEqual(validateSkillRoutines([good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai', examples: withSol(1) })]), []);
    const errs = validateSkillRoutines([
      good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai' }),                   // missing
      good({ id: 'other', examples: withSol(1) }),                           // not allowed
      good({ id: 'x1', examples: withSol(7) }),                              // out of range (and not allowed)
    ]);
    assert.ok(errs.some(e => e.startsWith(`${FIND_AI_MISTAKE_ID}:`) && e.includes('no aiSolution')));
    assert.ok(errs.some(e => e.startsWith('other:') && e.includes('only find-ai-mistake')));
    const sameAsWrong = validateSkillRoutines([good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai', examples: withSol(0, '١') })]);
    assert.ok(sameAsWrong.some(e => e.includes('fix repeats the wrong step')));
    const outOfRange = validateSkillRoutines([good({ id: FIND_AI_MISTAKE_ID, skill: 'check-ai', examples: withSol(3) })]);
    assert.ok(outOfRange.some(e => e.includes('wrongStep')));
  });

  it('needs something for the class to do on every example, well formed and of one kind', () => {
    const [a, b] = good().examples as [SkillRoutine['examples'][0], SkillRoutine['examples'][0]];
    const errsFor = (board: ExampleBoard | undefined) => validateSkillRoutines([good({ examples: [{ ...a, board }, { ...b, board }] })]);
    const has = (board: ExampleBoard | undefined, text: string) =>
      assert.ok(errsFor(board).some(e => e.includes(text)), `${text}: ${errsFor(board).join('; ')}`);

    has(undefined, 'exactly one of board and aiSolution');
    has({ kind: 'vote', options: [T('a'), T('b')], answer: 2 }, 'out of range');
    const item = (bin: number) => ({ ...T('i'), bin, whyAr: 'w', whyEn: 'w' });
    has({ kind: 'sort', bins: [T('a'), T('b')], items: [item(0), item(2)] }, 'does not exist');
    has({ kind: 'sort', bins: [T('a'), T('b')], items: [item(0), item(0)] }, 'bin empty');
    const why = { ...T('o'), whyAr: 'w', whyEn: 'w' };
    has({ kind: 'pick', options: [why, T('b'), T('c')] }, 'can be defended');
    has({ kind: 'pick', options: [why, why, { ...T('c'), whyAr: 'w' }] }, 'one language');
    has({ kind: 'ideas', parts: [T('a')] }, 'two parts');
    assert.deepEqual(errsFor({ kind: 'pick', options: [why, why, T('c')] }), []);

    const mixed = validateSkillRoutines([good({ examples: [a, { ...b, board: { kind: 'ideas', parts: [T('a'), T('b')] } }] })]);
    assert.ok(mixed.some(e => e.includes('one kind of board')));
    assert.ok(validateSkillRoutines([good({ timerSeconds: 5 })]).some(e => e.includes('timerSeconds')));
  });

  it('refuses any claim of verification', () => {
    const r = good();
    const errs = validateSkillRoutines([
      good({ id: 'a', purposeAr: 'تم التحقق من هذا' }),
      good({ id: 'b', examples: [{ ...r.examples[0]!, verified: true } as never, r.examples[1]!] }),
    ]);
    assert.ok(errs.some(e => e.startsWith('a:') && e.includes('تم التحقق')));
    assert.ok(errs.some(e => e.startsWith('b:') && e.includes('verified')));
  });
});

describe('the shipped routines', () => {
  it('are structurally valid', () => {
    assert.deepEqual(validateSkillRoutines(), []);
  });

  it('name lessons that exist, in the example\'s own subject', () => {
    const lessons = lessonSubjects();
    for (const r of SKILL_ROUTINES) {
      for (const ex of r.examples) {
        const subject = lessons.get(ex.lessonId);
        assert.ok(subject, `${r.id}: ${ex.lessonId} is not a grade 10 maths/chemistry lesson`);
        assert.equal(subject, ex.subjectId, `${r.id}: ${ex.lessonId} is ${subject}, filed as ${ex.subjectId}`);
      }
    }
  });

  it('lead with find-ai-mistake, which has four examples', () => {
    assert.equal(SKILL_ROUTINES[0]?.id, FIND_AI_MISTAKE_ID);
    assert.equal(getSkillRoutine(FIND_AI_MISTAKE_ID)?.examples.length, 4);
  });

  it('give the tap, vote and sort boards at least four examples, two in each subject', () => {
    for (const r of SKILL_ROUTINES.filter(x => routineAction(x) !== 'ideas')) {
      assert.ok(r.examples.length >= 4, `${r.id} has ${r.examples.length}`);
      for (const s of ['mathematics', 'chemistry']) assert.ok(examplesFor(r, s).length >= 2, `${r.id} ${s}`);
    }
  });

  it('do not teach the class that the answer is always "no"', () => {
    for (const r of SKILL_ROUTINES.filter(x => routineAction(x) === 'vote')) {
      const answers = new Set(r.examples.map(e => (e.board?.kind === 'vote' ? e.board.answer : -1)));
      assert.equal(answers.size, 2, `${r.id} has the same answer every time`);
    }
  });

  it('ship exactly these ids, in shelf order (an id is a URL: never rename one)', () => {
    assert.deepEqual(SKILL_ROUTINES.map(r => r.id), [
      'find-ai-mistake', 'does-it-make-sense',
      'vague-to-clear', 'five-questions',
      'help-or-replace', 'share-and-cite',
      'odd-one-out', 'claim-evidence',
      'answer-to-question', 'change-one-thing',
      'explain-younger', 'think-pair-share',
    ]);
  });

  it('give every skill at least two routines', () => {
    for (const skill of SKILL_IDS) {
      assert.ok(SKILL_ROUTINES.filter(r => r.skill === skill).length >= 2, `${skill} has fewer than two routines`);
    }
  });
});

describe('lookups', () => {
  it('finds a routine by id and returns undefined otherwise', () => {
    assert.equal(getSkillRoutine(FIND_AI_MISTAKE_ID)?.skill, 'check-ai');
    assert.equal(getSkillRoutine('nope'), undefined);
    assert.equal(getSkillRoutine(''), undefined);
  });

  it('splits every routine between the two shelf headings, none twice', () => {
    assert.deepEqual(SKILL_FAMILIES.flatMap(f => [...f.skills]).sort(), [...SKILL_IDS].sort());
    const shelved = SKILL_FAMILIES.flatMap(f => familyRoutines(f.id).map(r => r.id));
    assert.deepEqual(shelved.sort(), SKILL_ROUTINES.map(r => r.id).sort());
  });

  it('narrows a routine to one subject, and names what its board asks for', () => {
    const r = getSkillRoutine('odd-one-out')!;
    assert.equal(examplesFor(r, null), r.examples);
    assert.ok(examplesFor(r, 'chemistry').every(e => e.subjectId === 'chemistry'));
    assert.equal(routineAction(r), 'pick');
    assert.equal(routineAction(getSkillRoutine(FIND_AI_MISTAKE_ID)!), 'find');
  });

  it('knows six skills', () => {
    assert.deepEqual([...SKILL_IDS], ['check-ai', 'ask-well', 'honest-ai', 'critical', 'creative', 'communicate']);
  });
});
