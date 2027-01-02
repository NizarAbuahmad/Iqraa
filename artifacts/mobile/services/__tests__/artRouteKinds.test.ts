// An activity kind with no view renders nothing: the lesson route draws a view per kind with
// `activity.kind === '<kind>'`, and a kind it forgot would show a blank card with no error.
// The route can import react-native, so it is read as text, not loaded.
//
// Limit: this compares the kinds the DATA holds with the kinds the ROUTE renders. A kind added
// to the `ArtActivity` type but not yet to `ART_ACTIVITIES` is not caught here — which is why
// the route and the data move together: add the kind, its view and its first activity in one change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART_ACTIVITIES } from '@workspace/curriculum/art';

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROUTE = join(MOBILE, 'app', 'curriculum', 'arts', 'art', '[lessonId].tsx');
const src = readFileSync(ROUTE, 'utf8');

const dataKinds = [...new Set(ART_ACTIVITIES.map((a) => a.kind as string))].sort();
const routeKinds = [...new Set([...src.matchAll(/activity!?\.kind === '([a-z-]+)'/g)].map((m) => m[1]!))].sort();

test('every activity kind in the data has a branch in the art lesson route, and no branch is for a kind the data lacks', () => {
  assert.ok(dataKinds.length >= 3, 'the data should hold at least the three first kinds');
  assert.deepEqual(routeKinds, dataKinds);
});

test('every view component the route imports from components/art exists', () => {
  const imports = [...src.matchAll(/from '@\/components\/art\/([A-Za-z]+)'/g)].map((m) => m[1]!);
  assert.ok(imports.length >= dataKinds.length, 'one view per kind');
  for (const name of imports) {
    assert.ok(existsSync(join(MOBILE, 'components', 'art', `${name}.tsx`)), `components/art/${name}.tsx is imported by the route but missing`);
  }
});

const MAKE_ROUTE = join(MOBILE, 'app', 'curriculum', 'arts', 'make', '[toy].tsx');

test('the make route draws a view for every toy, and each view file exists', () => {
  assert.ok(existsSync(MAKE_ROUTE), 'app/curriculum/arts/make/[toy].tsx is missing');
  const make = readFileSync(MAKE_ROUTE, 'utf8');
  for (const view of ['<MirrorToy', '<PatternToy', '<SpinToy', '<ShadeToy']) {
    assert.ok(make.includes(view), `the make route never renders ${view}`);
  }
  const views = [...make.matchAll(/from '@\/components\/art\/([A-Za-z]+)'/g)].map((m) => m[1]!);
  assert.deepEqual(views.sort(), ['MirrorToy', 'PatternToy', 'ShadeToy', 'SpinToy']);
  for (const name of views) assert.ok(existsSync(join(MOBILE, 'components', 'art', `${name}.tsx`)), `${name}.tsx is missing`);
});

test('the shelf links every toy to the make route with a grade', () => {
  const shelf = readFileSync(join(MOBILE, 'components', 'art', 'MakeShelf.tsx'), 'utf8');
  assert.ok(shelf.includes('/curriculum/arts/make/'), 'the shelf must push the make route');
  assert.ok(shelf.includes('toysForGrade'), 'the shelf must list the grade\'s toys from the curriculum package, not its own list');
});

test('the art hub shows the Make shelf only for grades that have toys', () => {
  const room = readFileSync(join(MOBILE, 'components', 'art', 'ArtRoom.tsx'), 'utf8');
  assert.match(room, /toysForGrade\(.*?\)\.length\s*>\s*0\s*\?\s*<MakeShelf/s, 'the shelf is rendered under the gate');
});

test('the hub shows the shelf for Grades 1 to 5 only', async () => {
  const { toysForGrade } = await import('@workspace/curriculum/art');
  const shown = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((g) => toysForGrade(g).length > 0);
  assert.deepEqual(shown, [1, 2, 3, 4, 5]);
});

test('the art room lists lessons for Grades 1 to 5 and 7 to 8', async () => {
  const { ART_LESSONS } = await import('@workspace/curriculum/art');
  assert.deepEqual([...new Set(ART_LESSONS.map(l => l.gradeId))].sort(), ['grade-1', 'grade-2', 'grade-3', 'grade-4', 'grade-5', 'grade-7', 'grade-8']);
});
