// node --test e2e/academy/assemble.test.mjs — the caption band must fit its caption (no ffmpeg involved).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makePoster, renderCaptions } from './assemble.mjs';
import { BAND, VIDEO_SIZE, VIEWPORT, SCALE } from './dims.mjs';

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

// RGB of one pixel of an image file, read back through ffmpeg.
function pixel(file, x, y) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `crop=1:1:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { encoding: 'buffer' });
  return [...raw];
}
const near = (got, want, tol = 12) => got.every((c, i) => Math.abs(c - want[i]) <= tol);

test('the poster is step 1 over caption 1 over the gutter, at the video size', async () => {
  const dir = tmp();
  const H = VIEWPORT.height * SCALE;
  // A step-1 stand-in with no tap ring in it: plain red. A video frame could not promise that.
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=0xCC2222:s=${VIEWPORT.width * SCALE}x${H}:d=0.1`,
    '-frames:v', '1', join(dir, 'step-1.png')]);
  const [cap] = await renderCaptions(dir, [{ caption: SHORT }]);
  makePoster(dir, cap);
  const poster = join(dir, 'poster.jpg');
  const size = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=s=x:p=0', poster],
    { encoding: 'utf8' }).trim();
  assert.equal(size, `${VIDEO_SIZE.width}x${VIDEO_SIZE.height}`);
  assert.ok(near(pixel(poster, 5, 5), [0xCC, 0x22, 0x22]), 'the top is step 1');
  assert.ok(near(pixel(poster, 5, H - 5), [0xCC, 0x22, 0x22]), 'step 1 runs to the bottom of the frame');
  assert.ok(near(pixel(poster, 5, H + 5), [0x0B, 0x1B, 0x33]), 'the caption band follows, navy');
  assert.ok(near(pixel(poster, 5, H + BAND + 40), [0x0B, 0x1B, 0x33]), 'then the controls gutter, navy');
});
