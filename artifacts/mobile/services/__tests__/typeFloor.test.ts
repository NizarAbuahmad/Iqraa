// The 14 px type floor (docs/superpowers/specs/2026-12-06-type-floor-design.md).
// Three guards: the scale itself, a ratchet on literal sizes under 14, and a line-height ratio
// so a size raised to 14 does not sit under an 18 px line (Arabic diacritics clip first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPE } from '../../constants/theme.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function* tsx(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== 'dev') yield* tsx(p);
    } else if (name.endsWith('.tsx')) yield p;
  }
}

const FILES = ['app', 'components']
  .flatMap(d => [...tsx(join(root, d))])
  .map(f => ({ path: relative(root, f), src: readFileSync(f, 'utf8') }));

/**
 * Literal `fontSize` values under 14 in app/ and components/. This only falls: each migration PR
 * (Today and tabs, generators, Classes and exams, the rest) moves its area's literals to
 * TYPE.caption or TYPE.dense and lowers this number in the same PR. The ratchet counts only
 * `fontSize: N` object literals, not JSX props such as `fontSize={13}` (SVG diagram text, e.g.
 * components/ui/FigureView.tsx), which the spec leaves out of scope.
 */
const UNDER_14_CEILING = 625;

test('TYPE: caption is 14, dense is 12, nothing is smaller and there is no micro', () => {
  assert.equal(TYPE.caption, 14);
  assert.equal(TYPE.dense, 12);
  assert.ok(!('micro' in TYPE), 'TYPE.micro was replaced by TYPE.dense');
  assert.ok(Math.min(...Object.values(TYPE)) >= 12, 'a TYPE step under 12');
});

test('literal font sizes under 14 do not grow', () => {
  let n = 0;
  const perFile: [string, number][] = [];
  for (const { path, src } of FILES) {
    let c = 0;
    for (const m of src.matchAll(/fontSize: ?(\d+)\b/g)) if (Number(m[1]) < 14) c++;
    if (c) perFile.push([path, c]);
    n += c;
  }
  perFile.sort((a, b) => b[1] - a[1]);
  assert.ok(
    n <= UNDER_14_CEILING,
    `${n} literal font sizes are under 14 (ceiling ${UNDER_14_CEILING}). Use TYPE.caption (14) for text people read, ` +
      `TYPE.dense (12) for badges, axes, counters and table cells. Most: ${perFile.slice(0, 5).map(([f, c]) => `${f} ${c}`).join(', ')}`,
  );
});

/** Minimum lineHeight / fontSize. Reading text needs room for Arabic marks; headings and numerals sit tighter. */
const minRatio = (size: number): number => (size >= 48 ? 1.2 : size >= 24 ? 1.25 : 1.35);

test('a style with a font size and a line height keeps the line height readable', () => {
  const sizes = TYPE as Record<string, number>;
  const bad: string[] = [];
  for (const { path, src } of FILES) {
    // The innermost { … } is one style: it holds one text's fontSize and lineHeight, even over several lines.
    // Style objects that contain a nested `{}` or a `${}` template literal are skipped, so a violation written
    // that way passes silently; a depth-aware scan on 2026-12-06 found none in the tree.
    for (const obj of src.matchAll(/\{[^{}]*\}/g)) {
      const size = obj[0].match(/fontSize: ?(?:(\d+)\b|TYPE\.(\w+))/);
      const line = obj[0].match(/lineHeight: ?(\d+)\b/);
      if (!size || !line) continue;
      const px = size[1] ? Number(size[1]) : sizes[size[2]!];
      if (!px) continue;
      if (Number(line[1]) / px < minRatio(px)) {
        const at = src.slice(0, obj.index).split('\n').length;
        bad.push(`${path}:${at} fontSize ${px} lineHeight ${line[1]} (needs ≥ ${Math.ceil(px * minRatio(px))})`);
      }
    }
  }
  assert.deepEqual(bad, []);
});
