import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The graph button spans the toolbar, the screen, the dialog and the labels, and nothing type-checks them
// together, so read them.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, '..', '..', rel), 'utf8');

const toolbar = read('components/classroom/BoardToolbar.tsx');
const screen = read('app/ai-tools/whiteboard.tsx');
const i18n = read('services/i18n.ts');

test('the toolbar has a graph button wired to the screen', () => {
  assert.match(toolbar, /onGraph: \(\) => void/);
  assert.match(toolbar, /onPress=\{onGraph\}/);
  assert.match(toolbar, /labels\.graph/);
  assert.match(screen, /graph: t\('boardGraphTool'\)/);
});

test('a drawn curve is one history step and puts the page on its axes', () => {
  assert.match(screen, /graphStrokes\(equation, \{ color, width \}, \{ mark \}\)/);
  assert.match(screen, /background: 'axes'/);
  // Curve, dots and labels together: one commit, never a commitStrokes followed by a commitTexts.
  assert.equal((screen.match(/commitInk\(p\.board, \[\.\.\.p\.board\.strokes, \.\.\.r\.strokes\]/g) ?? []).length, 1);
});

test('the dialog blocks the leave shortcuts while open, like the other dialogs', () => {
  assert.equal((screen.match(/askGraphRef\.current/g) ?? []).length, 3);
});

test('every graph label exists in Arabic and English', () => {
  for (const k of ['boardGraphTool', 'boardGraphTitle', 'boardGraphField', 'boardGraphPlaceholder', 'boardGraphSubmit', 'boardGraphHint', 'boardGraphNothing', 'boardGraphMark', 'whatsNewBoardGraphTitle', 'whatsNewBoardGraphBody']) {
    assert.equal((i18n.match(new RegExp(`${k}:`, 'g')) ?? []).length, 2, k);
  }
});

test('the selection bar acts through the canvas handle, and only while something is picked', () => {
  const pen = read('components/classroom/PenLayer.tsx');
  assert.match(pen, /export type PenCanvasHandle/);
  assert.match(pen, /useImperativeHandle\(ref/);
  assert.match(screen, /ref=\{penRef\}/);
  assert.match(screen, /onSelect=\{setPickedIndex\}/);
  assert.match(screen, /tool === 'select' && pickedIndex !== null/);
  for (const k of ['recolor', 'duplicate', 'remove']) assert.match(screen, new RegExp(`penRef\\.current\\?\\.${k}\\(`));
});

test('the page buttons are wired and labelled in both languages', () => {
  assert.match(toolbar, /onPress=\{onDuplicatePage\}/);
  assert.match(toolbar, /onMovePage\(-1\)/);
  assert.match(toolbar, /onMovePage\(1\)/);
  assert.match(screen, /duplicatePage\(d\)/);
  assert.match(screen, /movePage\(d, by\)/);
  for (const k of ['boardDuplicatePage', 'boardMovePageEarlier', 'boardMovePageLater', 'boardSelDuplicate', 'boardSelRemove', 'whatsNewBoardEditTitle', 'whatsNewBoardEditBody']) {
    assert.equal((i18n.match(new RegExp(`${k}:`, 'g')) ?? []).length, 2, k);
  }
});
