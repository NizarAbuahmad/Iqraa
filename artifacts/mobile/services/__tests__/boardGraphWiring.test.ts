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
// the dictionary is two files now (services/locales/ar.ts + en.ts); the counts below span both
const i18n = read('services/locales/ar.ts') + read('services/locales/en.ts');

test('the toolbar has a graph button wired to the screen', () => {
  assert.match(toolbar, /onGraph: \(\) => void/);
  assert.match(toolbar, /onPress=\{onGraph\}/);
  assert.match(toolbar, /labels\.graph/);
  assert.match(screen, /graph: t\('boardGraphTool'\)/);
});

test('a drawn curve is one history step and puts the page on its axes', () => {
  assert.match(screen, /graphStrokes\(equation, \{ color, width \}, \{ mark, lang \}\)/);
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
  assert.match(screen, /onSelect=\{setPicked\}/);
  assert.match(screen, /tool === 'select' && pickedColors\.length > 0/);
  for (const k of ['recolor', 'duplicate', 'remove']) assert.match(screen, new RegExp(`penRef\\.current\\?\\.${k}\\(`));
});

test('the page buttons are wired and labelled in both languages', () => {
  assert.match(toolbar, /onPress=\{onDuplicatePage\}/);
  assert.match(toolbar, /onMovePage\(-1\)/);
  assert.match(toolbar, /onMovePage\(1\)/);
  assert.match(screen, /duplicatePage\(d\)/);
  assert.match(screen, /movePage\(d, by\)/);
  for (const k of ['boardDuplicatePage', 'boardMovePageEarlier', 'boardMovePageLater', 'boardSelDuplicate', 'boardSelRemove', 'whatsNewBoardEditTitle', 'whatsNewBoardEditBody', 'whatsNewBoardMultiTitle', 'whatsNewBoardMultiBody']) {
    assert.equal((i18n.match(new RegExp(`${k}:`, 'g')) ?? []).length, 2, k);
  }
});

test('the controls added for editing are 44-point targets, not 20-point icons with a small slop', () => {
  const bar = read('components/classroom/SelectionBar.tsx');
  assert.match(bar, /const TARGET = 44/);
  assert.doesNotMatch(bar, /hitSlop/);
  // The page buttons and the graph button share one 44-point style.
  assert.match(toolbar, /touch: \{ minWidth: 44, minHeight: 44/);
  // Every button on the bar, not just the newer ones: no small icon leans on a hit slop, and the close button is 44 too.
  assert.doesNotMatch(toolbar, /hitSlop/);
  assert.match(toolbar, /width: 44, height: 44, borderRadius: 22/);
  assert.match(toolbar, /widthSlot: \{ width: 44, height: 44/);
  for (const label of ['labels.graph', 'labels.duplicatePage', 'labels.movePageEarlier', 'labels.movePageLater', 'labels.addPage', 'labels.deletePage']) {
    const at = toolbar.indexOf(`accessibilityLabel={${label}}`);
    assert.ok(at > 0, label);
    assert.match(toolbar.slice(at, at + 200), /styles\.touch/, label);
  }
  // The graph dialog's symbol keys.
  assert.match(read('components/classroom/GraphDialog.tsx'), /minWidth: 44, height: 44/);
});

test('the canvas picks strokes and texts with a band and moves and resizes them as one', () => {
  const pen = read('components/classroom/PenLayer.tsx');
  assert.match(pen, /kind: 'band'/);
  assert.match(pen, /inkInBox\(/);
  assert.match(pen, /pickBox\(/);
  // One commit per edit, only if neither list changed under the gesture, for everything picked.
  assert.match(pen, /curStrokes === base\.current/);
  assert.match(pen, /curTexts === baseTexts\.current/);
  assert.match(pen, /edit\.pick\.texts\.every\(i => curTexts\[i\] === edit\.ink\.texts\[i\]\)/);
  assert.match(pen, /onSelect\?: \(pick: Pick\) => void/);
});

test('a text picked with the select tool follows the drag through the text layer and edits in one history step', () => {
  const pen = read('components/classroom/PenLayer.tsx');
  const screen = read('app/ai-tools/whiteboard.tsx');
  assert.match(pen, /onTextPreview\?\.\(next\.texts\)/);
  assert.match(pen, /onTextPreview\?\.\(null\)/);
  assert.match(screen, /onChangeInk=\{\(nextStrokes, nextTexts\) => setDoc\(d => updateCurrent\(d, p => \(\{ \.\.\.p, board: commitInk\(p\.board, nextStrokes, nextTexts\) \}\)\)\)\}/);
  assert.match(screen, /texts=\{textPreview \?\? page\.board\.texts\}/);
  assert.match(screen, /picked\.texts\.flatMap/);
});

test('typed text is shown left to right when it is only digits and signs, and the graph passes the app language to its labels', () => {
  assert.match(read('components/classroom/TextLayer.tsx'), /t\.rtl \? line : ltrNumberLine\(line\)/);
  assert.match(read('app/ai-tools/whiteboard.tsx'), /graphStrokes\(equation, \{ color, width \}, \{ mark, lang \}\)/);
});

