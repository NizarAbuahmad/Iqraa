/**
 * What this guards: on /setup-subjects a new account is asked «أنا…». Tapping
 * «طالب» (or a parent) with the age tick still to give leaves the account a
 * TEACHER until the small confirm button is pressed, yet the pill already reads
 * «طالب» and the big «متابعة» below it stayed live. A student who tapped their
 * pill and carried on kept a teacher account (reports, 2026-12-11). While a
 * switch is pending the teacher form must not be usable.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { teacherSetupOpen } from '../setupRole.ts';

describe('teacherSetupOpen', () => {
  it('is closed while a student switch is pending on the new-account picker', () => {
    assert.equal(teacherSetupOpen({ editMode: false, pickerShown: true, studentPending: true }), false);
  });

  it('is open when nothing is pending', () => {
    assert.equal(teacherSetupOpen({ editMode: false, pickerShown: true, studentPending: false }), true);
  });

  it('is open when the picker is not shown (student accounts off or the check failed)', () => {
    assert.equal(teacherSetupOpen({ editMode: false, pickerShown: false, studentPending: true }), true);
  });

  it('is always open when a teacher edits their own teaching', () => {
    assert.equal(teacherSetupOpen({ editMode: true, pickerShown: true, studentPending: true }), true);
  });
});
