import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_DOC,
  MAX_PAGES,
  addPage,
  addText,
  blankPage,
  commitInk,
  commitStrokes,
  duplicatePage,
  makeText,
  movePage,
  undoBoard,
  updateCurrent,
  type BoardDoc,
  type Stroke,
} from '../whiteboardModel.ts';

const S = (points: string): Stroke => ({ color: '#000', points });

/** Three pages, each marked by one stroke so order can be read off. */
function three(): BoardDoc {
  let d: BoardDoc = EMPTY_DOC;
  d = updateCurrent(d, p => ({ ...p, board: commitStrokes(p.board, [S('0.1,0.1 0.2,0.2')]) }));
  d = addPage(d);
  d = updateCurrent(d, p => ({ ...p, board: commitStrokes(p.board, [S('0.3,0.1 0.4,0.2')]) }));
  d = addPage(d);
  d = updateCurrent(d, p => ({ ...p, board: commitStrokes(p.board, [S('0.5,0.1 0.6,0.2')]) }));
  return { ...d, current: 0 };
}
const marks = (d: BoardDoc) => d.pages.map(p => p.board.strokes[0]!.points.split(',')[0]);

test('duplicatePage inserts a copy right after and makes it current', () => {
  const d = duplicatePage(three());
  assert.equal(d.pages.length, 4);
  assert.equal(d.current, 1);
  assert.deepEqual(marks(d), ['0.1', '0.1', '0.3', '0.5']);
});

test('the copy keeps paper, ink and texts, with no undo history of its own', () => {
  let d = three();
  d = updateCurrent(d, p => ({ ...p, background: 'axes', board: addText(p.board, makeText(10, 10, 'x', '#000', 40)!) }));
  assert.ok(d.pages[0]!.board.past.length > 0);
  const c = duplicatePage(d);
  const copy = c.pages[1]!;
  assert.equal(copy.background, 'axes');
  assert.equal(copy.board.strokes, d.pages[0]!.board.strokes);
  assert.equal(copy.board.texts.length, 1);
  assert.equal(copy.board.past.length, 0);
  assert.equal(undoBoard(copy.board), copy.board);
  // The original's history is untouched.
  assert.equal(c.pages[0]!.board.past.length, d.pages[0]!.board.past.length);
});

test('duplicatePage stops at the page limit', () => {
  let d: BoardDoc = { pages: Array.from({ length: MAX_PAGES }, () => blankPage()), current: 0 };
  assert.equal(duplicatePage(d), d);
});

test('movePage reorders and the moved page stays current', () => {
  const d = movePage(three(), 1);
  assert.deepEqual(marks(d), ['0.3', '0.1', '0.5']);
  assert.equal(d.current, 1);
  const back = movePage(d, -1);
  assert.deepEqual(marks(back), ['0.1', '0.3', '0.5']);
  assert.equal(back.current, 0);
});

test('movePage off either end, or by nothing, changes nothing', () => {
  const d = three();
  assert.equal(movePage(d, -1), d);
  assert.equal(movePage(d, 0), d);
  assert.equal(movePage({ ...d, current: 2 }, 1).current, 2);
});

test('commitInk is one undo step for strokes and texts together, and a no-op for the same lists', () => {
  const s = EMPTY_DOC.pages[0]!.board;
  const next = commitInk(s, [S('0,0 1,1')], [makeText(5, 5, 'hi', '#000', 40)!]);
  assert.equal(next.past.length, 1);
  const undone = undoBoard(next);
  assert.equal(undone.strokes.length, 0);
  assert.equal(undone.texts.length, 0);
  assert.equal(commitInk(s, s.strokes, s.texts), s);
});
