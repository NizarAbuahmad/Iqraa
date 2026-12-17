import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanSchoolCode, isCompleteSchoolCode } from '../schoolCodeInput.ts';

describe('cleanSchoolCode', () => {
  it('upper-cases and drops spaces and dashes', () => {
    assert.equal(cleanSchoolCode(' abcd-efgh '), 'ABCDEFGH');
  });
  it('turns Arabic-Indic and Persian digits into the code digits', () => {
    assert.equal(cleanSchoolCode('abcdef٢٣'), 'ABCDEF23');
    assert.equal(cleanSchoolCode('abcdef۲۳'), 'ABCDEF23');
  });
  it('keeps at most eight characters', () => {
    assert.equal(cleanSchoolCode('ABCDEFGHJK'), 'ABCDEFGH');
  });
  it('knows a complete code', () => {
    assert.equal(isCompleteSchoolCode('ABCDEFGH'), true);
    assert.equal(isCompleteSchoolCode('ABCDEFG'), false);
  });
});
