import assert from 'node:assert/strict';
import { test } from 'node:test';

import { figureSvg, resolveFigure } from '../index.ts';

test('shelves may hold none; a plain row of objects may not', () => {
  const branches = { kind: 'objects', rows: true, items: [{ icon: '🍑', n: 2 }, { icon: '🍑', n: 0 }] };
  assert.ok(resolveFigure(branches));
  assert.equal(resolveFigure({ ...branches, rows: undefined }), null);
});

test('subtraction cubes print their minus, and a cloud graph draws clouds', () => {
  const svg = figureSvg({ kind: 'tens', minus: true, groups: [{ tens: 1, ones: 2 }, { tens: 0, ones: 1 }] }, { lang: 'ar' });
  assert.match(svg ?? '', /−/);
  const graph = figureSvg({ kind: 'chart', mode: 'picto', symbol: 'cloud', each: 1, items: [{ name: 'الأحد', n: 2 }] }, { lang: 'ar' });
  assert.match(graph ?? '', /☁/);
});
