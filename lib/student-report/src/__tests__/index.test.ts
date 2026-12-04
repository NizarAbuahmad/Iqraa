import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  COMPETENCY_LABELS,
  COMPETENCY_ORDER,
  REPORT_NOTE_MAX,
  SKILL_KEYS,
  SKILL_LABELS,
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  UNRATED_LABEL,
  ammanDayOf,
  isSemester,
  isSkillKey,
  nextSkillLevel,
  parseNoteBody,
  parseRatingBody,
  parseSemesterParam,
  semesterOf,
} from '../index.ts';

describe('the five skills and four levels', () => {
  it('are exactly the spec list, in order', () => {
    assert.deepEqual([...SKILL_KEYS], [
      'communication', 'teamwork', 'leadership', 'responsibility', 'creative_problem_solving',
    ]);
    assert.deepEqual([...SKILL_LEVELS], [1, 2, 3, 4]);
  });

  it('carry the agreed Arabic wording', () => {
    assert.equal(SKILL_LABELS.communication.ar, 'التواصل');
    assert.equal(SKILL_LABELS.teamwork.ar, 'العمل الجماعي');
    assert.equal(SKILL_LABELS.leadership.ar, 'القيادة والمبادرة');
    assert.equal(SKILL_LABELS.responsibility.ar, 'تحمّل المسؤولية والالتزام');
    assert.equal(SKILL_LABELS.creative_problem_solving.ar, 'التفكير الإبداعي وحل المشكلات');
    assert.deepEqual(SKILL_LEVELS.map(l => SKILL_LEVEL_LABELS[l].ar), ['يحتاج إلى دعم', 'في تقدّم', 'متمكّن', 'متميّز']);
    assert.equal(UNRATED_LABEL.ar, 'لم يُقيَّم بعد');
  });

  it('give every skill and level an English label too', () => {
    for (const k of SKILL_KEYS) assert.ok(SKILL_LABELS[k].en.length > 0, k);
    for (const l of SKILL_LEVELS) assert.ok(SKILL_LEVEL_LABELS[l].en.length > 0, String(l));
  });

  it('never name the product with the wrong spelling', () => {
    const all = JSON.stringify([SKILL_LABELS, SKILL_LEVEL_LABELS, UNRATED_LABEL, COMPETENCY_LABELS]);
    assert.ok(!all.includes('Iqraa') && !all.includes('Iqra '));
  });

  it('label the four competencies the exams use', () => {
    assert.deepEqual([...COMPETENCY_ORDER], ['knowledge', 'understanding', 'application', 'critical_thinking']);
    assert.equal(COMPETENCY_LABELS.critical_thinking.ar, 'التفكير الناقد');
  });
});

describe('nextSkillLevel (the grid cell cycle)', () => {
  it('goes unrated, 1, 2, 3, 4, unrated', () => {
    assert.equal(nextSkillLevel(null), 1);
    assert.equal(nextSkillLevel(1), 2);
    assert.equal(nextSkillLevel(2), 3);
    assert.equal(nextSkillLevel(3), 4);
    assert.equal(nextSkillLevel(4), null);
  });
});

describe('semesterOf, on the Asia/Amman calendar day', () => {
  it('puts 31 Jan 23:59 Amman in semester 1 and 1 Feb 00:01 Amman in semester 2', () => {
    // Amman is a fixed UTC+3.
    assert.equal(semesterOf(new Date('2027-01-31T20:59:00Z')), 1);
    assert.equal(semesterOf(new Date('2027-01-31T21:01:00Z')), 2);
  });

  it('reads the Amman day, not the UTC day', () => {
    assert.equal(ammanDayOf(new Date('2027-01-31T21:01:00Z')), '2027-02-01');
    assert.equal(ammanDayOf(new Date('2027-01-31T20:59:00Z')), '2027-01-31');
  });

  it('puts September to January in 1 and February to August in 2', () => {
    const month = (m: number) => semesterOf(new Date(Date.UTC(2026, m - 1, 15, 9)));
    assert.deepEqual([9, 10, 11, 12, 1].map(month), [1, 1, 1, 1, 1]);
    assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(month), [2, 2, 2, 2, 2, 2, 2]);
  });
});

describe('request parsing', () => {
  it('recognises the skills and the semesters', () => {
    assert.equal(isSkillKey('teamwork'), true);
    assert.equal(isSkillKey('Teamwork'), false);
    assert.equal(isSkillKey(undefined), false);
    assert.equal(isSemester(1), true);
    assert.equal(isSemester(3), false);
    assert.equal(isSemester('1'), false);
  });

  it('parseSemesterParam defaults to the current semester and rejects anything but 1 or 2', () => {
    const now = new Date('2026-10-10T09:00:00Z');
    assert.equal(parseSemesterParam(undefined, now), 1);
    assert.equal(parseSemesterParam('2', now), 2);
    assert.equal(parseSemesterParam('1', now), 1);
    assert.equal(parseSemesterParam('3', now), null);
    assert.equal(parseSemesterParam('abc', now), null);
    assert.equal(parseSemesterParam('', now), null);
  });

  it('parseRatingBody takes a level 1 to 4 or an explicit null, and nothing else', () => {
    assert.deepEqual(parseRatingBody({ semester: 1, level: 3 }), { ok: true, value: { semester: 1, level: 3 } });
    assert.deepEqual(parseRatingBody({ semester: 2, level: null }), { ok: true, value: { semester: 2, level: null } });
    for (const bad of [
      null, 'x', {}, { semester: 1 }, { level: 3 }, { semester: 3, level: 3 }, { semester: 1, level: 0 },
      { semester: 1, level: 5 }, { semester: 1, level: 2.5 }, { semester: 1, level: '3' }, { semester: '1', level: 3 },
    ]) {
      assert.equal(parseRatingBody(bad).ok, false, JSON.stringify(bad));
    }
  });

  it('parseNoteBody trims, allows empty, and caps at 600 characters', () => {
    assert.deepEqual(parseNoteBody({ semester: 1, note: '  ممتاز  ' }), { ok: true, value: { semester: 1, note: 'ممتاز' } });
    assert.deepEqual(parseNoteBody({ semester: 2, note: '' }), { ok: true, value: { semester: 2, note: '' } });
    assert.equal(parseNoteBody({ semester: 1, note: 'ب'.repeat(REPORT_NOTE_MAX) }).ok, true);
    assert.equal(parseNoteBody({ semester: 1, note: 'ب'.repeat(REPORT_NOTE_MAX + 1) }).ok, false);
    assert.equal(parseNoteBody({ semester: 1, note: 5 }).ok, false);
    assert.equal(parseNoteBody({ semester: 3, note: 'x' }).ok, false);
    assert.equal(parseNoteBody(null).ok, false);
  });
});
