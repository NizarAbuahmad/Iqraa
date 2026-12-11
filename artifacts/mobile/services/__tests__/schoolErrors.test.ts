import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN_SCHOOL_ERRORS, SCHOOL_ERROR_GENERIC_AR, SCHOOL_ERROR_GENERIC_EN, schoolErrorMessage } from '../schoolErrors.ts';

const apiError = (status: number, message: string) => Object.assign(new Error(message), { status });

test('every known server message maps to Arabic, not the English text', () => {
  for (const { status, message } of KNOWN_SCHOOL_ERRORS) {
    const out = schoolErrorMessage(apiError(status, message), 'ar');
    assert.match(out, /[؀-ۿ]/, message);
    assert.notEqual(out, message);
  }
});

test('the named examples read as specified', () => {
  assert.equal(schoolErrorMessage(apiError(404, 'No school has this code'), 'ar'), 'لا توجد مدرسة بهذا الرمز.');
  assert.equal(
    schoolErrorMessage(apiError(409, 'A school needs at least one manager'), 'ar'),
    'لا يمكن أن تبقى المدرسة بلا مدير. عيّن مديرًا آخر أولًا.',
  );
});

test('English shows the server message', () => {
  assert.equal(schoolErrorMessage(apiError(409, 'You are already in this school'), 'en'), 'You are already in this school');
});

test('unknown errors fall back to the generic copy', () => {
  assert.equal(schoolErrorMessage(apiError(418, 'teapot'), 'ar'), SCHOOL_ERROR_GENERIC_AR);
  assert.equal(schoolErrorMessage(new TypeError('Network request failed'), 'ar'), SCHOOL_ERROR_GENERIC_AR);
  assert.equal(schoolErrorMessage(new TypeError('Network request failed'), 'en'), SCHOOL_ERROR_GENERIC_EN);
  assert.equal(schoolErrorMessage('boom', 'ar'), SCHOOL_ERROR_GENERIC_AR);
  assert.equal(schoolErrorMessage(null, 'en'), SCHOOL_ERROR_GENERIC_EN);
});
