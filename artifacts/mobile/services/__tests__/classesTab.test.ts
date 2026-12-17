// The class list is one component rendered by two screens: the stack screen
// (/classes, with a back arrow) and the Classes tab (/my-classes, inside the
// bar). The tab's URL is /my-classes because `(tabs)` is a route group:
// `(tabs)/classes.tsx` would serve /classes and collide with app/classes/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('the stack screen only wraps the shared list', () => {
  const src = read('app', 'classes', 'index.tsx');
  assert.match(src, /<ClassesList\s*\/>/);
  assert.doesNotMatch(src, /FlatList/, 'the list moved to components/classes/ClassesList.tsx');
});

test('the shared list can run embedded in a tab', () => {
  const src = read('components', 'classes', 'ClassesList.tsx');
  assert.match(src, /export function ClassesList\(\{[^}]*embedded[^}]*bottomInset/);
  assert.match(src, /embedded \? 12 : insets\.top \+ 12/, 'an embedded list must not pay the status bar again');
  assert.match(src, /\{embedded \? null : <BackButton/);
});

test('no tab file may be named classes.tsx', () => {
  assert.equal(existsSync(join(root, 'app', '(tabs)', 'classes.tsx')), false);
});

test('the header count comes from countClasses, not a hand-written template', () => {
  const src = read('components', 'classes', 'ClassesList.tsx');
  assert.match(src, /countClasses\(classes\.length, lang\)/);
  assert.doesNotMatch(src, /\$\{classes\.length\} (classes|شعبة)/, '"1 classes" / "1 شعبة" came from a template');
});
