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
  // Slice B moved the back arrow out of a teal band into its own fixed row; the rule is unchanged.
  assert.match(src, /\{embedded \? null : \(\s*<View style=\{\[styles\.navRow, \{ paddingTop: insets\.top \+ 12/, 'an embedded list must not pay the status bar again');
  assert.match(src, /<BackButton color=\{colors\.foreground\} \/>/);
  // The old pin, restored: the list itself pays no status-bar inset (a tab sits under the tab layout's lesson bar, which already does).
  assert.equal((src.match(/paddingTop: embedded \? 12 : 0/g) ?? []).length, 2, 'the list and the loading view start 12 below the bar when embedded, 0 under the back row otherwise');
  assert.equal((src.match(/insets\.top/g) ?? []).length, 1, 'insets.top is paid once, by the stack screen\'s back-arrow row');
});

test('no tab file may be named classes.tsx', () => {
  assert.equal(existsSync(join(root, 'app', '(tabs)', 'classes.tsx')), false);
});
