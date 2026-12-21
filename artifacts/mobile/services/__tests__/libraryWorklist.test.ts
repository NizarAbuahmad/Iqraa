import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { worklistCsv, worklistPriority, worklistRows, type WorklistLesson } from '../libraryWorklist.ts';

const mk = (gradeId: string, subjectId: string, lessonId: string, lessonName = 'درس'): WorklistLesson => ({
  gradeId, subjectId, gradeName: 'الصف', subjectName: 'المادة', unitName: 'وحدة', lessonName, lessonId,
});

describe('libraryWorklist', () => {
  it('ranks the launch pair first, then grade 10, grade 9, the rest', () => {
    assert.equal(worklistPriority('grade-10', 'chemistry'), 1);
    assert.equal(worklistPriority('grade-10', 'mathematics'), 1);
    assert.equal(worklistPriority('grade-10', 'physics'), 2);
    assert.equal(worklistPriority('grade-9', 'mathematics'), 3);
    assert.equal(worklistPriority('grade-3', 'mathematics'), 4);
  });

  it('drops covered lessons and sorts by priority, keeping the given order on a tie', () => {
    const rows = worklistRows(
      [mk('grade-3', 'arabic', 'a'), mk('grade-10', 'physics', 'b'), mk('grade-10', 'chemistry', 'c'), mk('grade-10', 'chemistry', 'd'), mk('grade-9', 'arabic', 'e')],
      new Set(['d']),
    );
    assert.deepEqual(rows.map(r => r.l.lessonId), ['c', 'b', 'e', 'a']);
  });

  it('writes a BOM, CRLF, quoted cells and doubles an inner quote', () => {
    const csv = worklistCsv([mk('grade-10', 'chemistry', 'x', 'قال "س"')], new Set());
    assert.ok(csv.startsWith('﻿"Priority"'));
    const [head, row] = csv.split('\r\n');
    assert.equal(head.split(',').length, 8);
    assert.match(row, /^"1","الصف","المادة","وحدة","قال ""س""","x","",""$/);
    assert.ok(csv.endsWith('\r\n'));
  });

  it('is only the header when everything is covered', () => {
    assert.equal(worklistCsv([mk('grade-10', 'chemistry', 'x')], new Set(['x'])).split('\r\n').length, 2);
  });
});
