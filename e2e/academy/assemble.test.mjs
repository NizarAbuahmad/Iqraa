// node --test e2e/academy/assemble.test.mjs — the caption band must fit its caption (no ffmpeg involved).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderCaptions } from './assemble.mjs';

const SHORT = 'ثم اختر الدرس الأول من القائمة';
const FOUR_LINES = 'اضغط على زر ابدأ الدرس في أسفل الشاشة ثم انتظر حتى تظهر قائمة الدروس كاملة أمام الطالب واختر منها الدرس الأول الذي يخص الوحدة الأولى بعد ذلك اضغط على زر المتابعة';
const LONG = `${SHORT} `.repeat(10).trim(); // ~300 characters

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'academy-caps-'));
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('captions that fit are rendered, one PNG each', async () => {
  const dir = tmp();
  const files = await renderCaptions(dir, [{ caption: SHORT }, { caption: FOUR_LINES }]);
  assert.equal(files.length, 2);
  for (const f of files) assert.ok(existsSync(f), f);
});

test('an overlong caption fails, naming its number, length and the heights', async () => {
  const dir = tmp();
  await assert.rejects(
    renderCaptions(dir, [{ caption: SHORT }, { caption: LONG }]),
    (e) => {
      assert.match(e.message, /caption 2\b/);
      assert.ok(e.message.includes(`${LONG.length} characters`), e.message);
      assert.match(e.message, /band is 240px/);
      return true;
    },
  );
  assert.deepEqual(readdirSync(dir), [], 'a failed run leaves no half-rendered cap-N.png behind');
});
