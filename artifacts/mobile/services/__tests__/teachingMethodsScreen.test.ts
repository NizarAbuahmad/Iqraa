// Pins the shape of the teaching-methods screen: it takes colour from the theme, builds its buttons from the
// service (never a hand-typed route), is teacher-only, and every string it shows exists in both languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isNonTeacherRoute } from '../routeGating.ts';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'app', 'ai-tools', 'teaching-methods.tsx'), 'utf8');

test('a student or parent is bounced from the screen (isNonTeacherRoute lists what they MAY open)', () => {
  assert.equal(isNonTeacherRoute('/ai-tools/teaching-methods'), false);
});

test('colour comes from the theme, never the global palette or a literal', () => {
  assert.doesNotMatch(src, /from '@\/constants\/colors'/);
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/);
});

test('buttons are built by the service, not by a hand-typed route', () => {
  assert.match(src, /openTarget\(/);
  assert.doesNotMatch(src, /\/ai-tools\/(lesson-plan|activity|worksheet)/);
});

test('every tm* string the screen uses exists in Arabic and English', () => {
  const keys = [...new Set([...src.matchAll(/t\('(tm[A-Za-z]+)'\)/g)].map(m => m[1]!))];
  assert.ok(keys.length >= 10, `only ${keys.length} tm keys found`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang);
    for (const k of keys) assert.ok(t(k as never) && t(k as never) !== k, `${lang}: ${k}`);
  }
});

test('the radio groups and the button keep a 44-point target', () => {
  assert.match(src, /SegmentedControl/);
  assert.match(src, /minHeight: 44/);
});
