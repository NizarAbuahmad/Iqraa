import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The select tool lives in four places that no type checks together: the toolbar's tool union and button,
// the screen that hands the canvas `select`, the canvas that acts on it, and the labels. A rename on one side
// would leave a button that selects nothing, so read all four.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, '..', '..', rel), 'utf8');

const toolbar = read('components/classroom/BoardToolbar.tsx');
const screen = read('app/ai-tools/whiteboard.tsx');
const pen = read('components/classroom/PenLayer.tsx');
// the dictionary is two files now (services/locales/ar.ts + en.ts); the counts below span both
const i18n = read('services/locales/ar.ts') + read('services/locales/en.ts');

test('the toolbar offers a select tool and labels it', () => {
  assert.match(toolbar, /BoardTool = [^;]*'select'/);
  assert.match(toolbar, /onTool\('select'\)/);
  assert.match(toolbar, /labels\.select/);
});

test('the screen tells the canvas when the select tool is on, and leaves text to the text tool', () => {
  assert.match(screen, /select=\{tool === 'select'\}/);
  assert.match(screen, /select: t\('boardSelectTool'\)/);
  assert.match(screen, /mode=\{loading \? 'none' : tool === 'text' \? 'text' : tool === 'erase' \? 'erase' : 'none'\}/);
});

test('the canvas edits through the pure transform and commits one history step', () => {
  assert.match(pen, /from '@\/services\/boardTransform'/);
  assert.match(pen, /from '@\/services\/boardInk'/);
  assert.match(pen, /clampMove\(/);
  assert.match(pen, /resizeBox\(/);
  // One commit per edit, from release, and only when neither list changed under the gesture.
  assert.match(pen, /curStrokes === base\.current/);
  assert.match(pen, /curTexts === baseTexts\.current/);
});

test('the label exists in Arabic and English', () => {
  assert.equal((i18n.match(/boardSelectTool:/g) ?? []).length, 2);
});
