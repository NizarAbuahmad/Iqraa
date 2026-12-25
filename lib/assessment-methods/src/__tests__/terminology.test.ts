import { it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, LEVELS, CHECK_LABELS } from '../index.ts';

// Mirrors the ban list in artifacts/mobile/services/__tests__/i18nTerminology.test.ts,
// which only scans the locale tables, not this lib.
const BANNED: { term: string; exact?: boolean }[] = [
  { term: 'طلاب' }, { term: 'اقرأ', exact: true }, { term: 'رمز الصف' }, { term: 'منزلي' },
  { term: 'تم التحقق' }, { term: 'Iqraa', exact: true }, { term: 'IQRA', exact: true },
  { term: 'roster' }, { term: 'guardian' }, { term: 'please ' }, { term: 'اً' },
];

it('the lib text avoids every banned term', () => {
  const text = JSON.stringify({ METHODS, LEVELS, CHECK_LABELS });
  for (const b of BANNED) {
    const hit = b.exact ? text.includes(b.term) : text.toLowerCase().includes(b.term.toLowerCase());
    assert.equal(hit, false, `banned term "${b.term}" appears in lib/assessment-methods`);
  }
});
