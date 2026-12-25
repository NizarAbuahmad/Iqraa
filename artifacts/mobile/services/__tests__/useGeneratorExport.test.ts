// The export hook reaches react-native through share.ts, so its contract is read from source: a tool with no Save
// and no slides leaves `ensureSaved` / `buildSlidesHTML` out, and the two handlers that need them do nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const src = readFileSync(join(ROOT, 'hooks', 'useGeneratorExport.ts'), 'utf8');
const handler = (name: string) => {
  const start = src.indexOf(`const ${name} = useCallback(`);
  assert.ok(start > 0, `${name} not found`);
  return src.slice(start, src.indexOf('\n  }, [', start));
};

test('saving and slides are optional', () => {
  assert.match(src, /\n  ensureSaved\?: \(\) => Promise<string \| undefined>;/);
  assert.match(src, /\n  buildSlidesHTML\?: \(/);
});

test('without them the share link and the slides do nothing, before any work starts', () => {
  assert.match(handler('handleShareLink'), /^[^\n]*\n    if \(!result \|\| !ensureSaved\) return;/);
  assert.match(handler('handleSlides'), /^[^\n]*\n    if \(!result \|\| !buildSlidesHTML\) return;/);
});

test('the screens that offer a link or slides still pass what they need', () => {
  for (const screen of ['activity', 'lesson-plan', 'quiz', 'worksheet']) {
    const text = readFileSync(join(ROOT, 'app', 'ai-tools', `${screen}.tsx`), 'utf8');
    if (/onShare=\{handleShareLink\}/.test(text)) assert.match(text, /ensureSaved: /, screen);
    if (/onSlides=\{/.test(text)) assert.match(text, /buildSlidesHTML: /, screen);
  }
});
