import assert from 'node:assert/strict';
import { test } from 'node:test';

import { figureSvg, resolveFigure } from '../index.ts';

test('shelves may hold none; a plain row of objects may not', () => {
  const branches = { kind: 'objects', rows: true, items: [{ icon: '🍑', n: 2 }, { icon: '🍑', n: 0 }] };
  assert.ok(resolveFigure(branches));
  assert.equal(resolveFigure({ ...branches, rows: undefined }), null);
});

test('a colour the question names is drawn, and only where it can show', () => {
  const set = (icon: string, color: string) => ({ kind: 'objects', items: [{ icon, color }, { icon, color: 'none' }] });
  assert.ok(resolveFigure(set('■', 'green')));
  assert.equal(resolveFigure(set('■', 'pink')), null);
  assert.equal(resolveFigure(set('🐌', 'red')), null);
  const red = figureSvg(resolveFigure(set('🎈', 'red'))!, { lang: 'ar' });
  assert.doesNotMatch(red, />🎈</);
  assert.equal(red.match(/fill="#DC2626"/g)?.length, 1);
});

const box = { lang: 'ar' as const, width: 318, height: 238 };
test('nothing is cut off: a thing under a box, and the name over the first bar', () => {
  const under = figureSvg({ kind: 'scene', object: '🐈', ref: 'box', place: 'under' }, box);
  const [, y, size] = /<text x="[^"]+" y="([^"]+)"[^>]*font-size="([^"]+)"/.exec(under)!;
  assert.ok(Number(y) + Number(size) * 0.2 <= 238, `${y} at size ${size}`);
  const bars = figureSvg({ kind: 'length', items: [3, 5, 2, 4].map(n => ({ size: n, name: 'الْأولى' })) }, box);
  const ys = [...bars.matchAll(/<text x="[^"]+" y="([^"]+)"/g)].map(m => Number(m[1]));
  assert.ok(Math.min(...ys) >= 16, String(ys));
});

test('subtraction cubes print their minus, and a cloud graph draws clouds', () => {
  const svg = figureSvg({ kind: 'tens', minus: true, groups: [{ tens: 1, ones: 2 }, { tens: 0, ones: 1 }] }, { lang: 'ar' });
  assert.match(svg ?? '', /−/);
  const graph = figureSvg({ kind: 'chart', mode: 'picto', symbol: 'cloud', each: 1, items: [{ name: 'الأحد', n: 2 }] }, { lang: 'ar' });
  assert.match(graph ?? '', /☁/);
});
