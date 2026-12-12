// node --test e2e/academy/check.test.mjs — checkLesson on throwaway lesson folders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkLesson, MAX_VIDEO_BYTES } from './check.mjs';
import { VIDEO_SIZE } from './dims.mjs';

// One tiny real mp4 per size, made once.
const base = mkdtempSync(join(tmpdir(), 'academy-check-media-'));
function makeVideo(file, w, h) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=navy:s=${w}x${h}:d=0.2:r=5`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file]);
}
const goodVideo = join(base, 'good.mp4');
const wrongVideo = join(base, 'wrong.mp4');
makeVideo(goodVideo, VIDEO_SIZE.width, VIDEO_SIZE.height);
makeVideo(wrongVideo, 780, 1688);
test.after(() => rmSync(base, { recursive: true, force: true }));

const STEPS = [
  { image: 'step-1.webp', caption: 'اضغط على الزر', hotspot: null },
  { image: 'step-2.webp', caption: 'ثم اختر الدرس', hotspot: { x: 67.1, y: 61.4, w: 18.3, h: 2.1 } },
];

function lesson({ steps = STEPS, meta = {}, video = goodVideo, skip = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'academy-check-'));
  const files = {
    'video.mp4': () => copyFileSync(video, join(dir, 'video.mp4')),
    'poster.jpg': () => writeFileSync(join(dir, 'poster.jpg'), 'x'),
    'steps.json': () => writeFileSync(join(dir, 'steps.json'), JSON.stringify(steps)),
    'meta.json': () => writeFileSync(join(dir, 'meta.json'), JSON.stringify({ duration: 'PT5S', steps: steps.length, bytes: 1000, recordedAt: '2026-12-09', ...meta })),
  };
  for (const [name, make] of Object.entries(files)) if (!skip.includes(name)) make();
  for (const s of steps) writeFileSync(join(dir, s.image), 'x');
  return dir;
}
const run = (opts) => {
  const dir = lesson(opts);
  try { return checkLesson(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('a good lesson has no problems', () => {
  assert.deepEqual(run(), []);
});

test('a missing file is named and stops further checks', () => {
  assert.deepEqual(run({ skip: ['poster.jpg'] }), ['missing poster.jpg']);
  assert.deepEqual(run({ skip: ['video.mp4', 'meta.json'] }), ['missing video.mp4', 'missing meta.json']);
});

test('no steps', () => {
  assert.ok(run({ steps: [] }).includes('no walkthrough steps'));
});

test('an empty or blank caption', () => {
  assert.ok(run({ steps: [{ image: 'step-1.webp', caption: '', hotspot: null }] }).includes('step 1: no caption'));
  assert.ok(run({ steps: [{ image: 'step-1.webp', caption: '   ', hotspot: null }] }).includes('step 1: no caption'));
});

test('a step image that is not there', () => {
  const dir = lesson();
  rmSync(join(dir, 'step-2.webp'));
  try { assert.deepEqual(checkLesson(dir), ['step 2: missing step-2.webp']); } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a hotspot outside the screen', () => {
  for (const hotspot of [{ x: 90, y: 10, w: 20, h: 5 }, { x: -1, y: 10, w: 5, h: 5 }, { x: 10, y: 98, w: 5, h: 5 }, { x: 10, y: 10, w: NaN, h: 5 }]) {
    const out = run({ steps: [{ image: 'step-1.webp', caption: 'x', hotspot }] });
    assert.equal(out.length, 1, JSON.stringify(hotspot));
    assert.match(out[0], /^step 1: hotspot outside the screen/);
  }
});

test('a video over the size cap', () => {
  const out = run({ meta: { bytes: MAX_VIDEO_BYTES + 1 } });
  assert.equal(out.length, 1);
  assert.match(out[0], /over 3145728/);
});

test('a bad duration', () => {
  for (const duration of ['48', 'PT4.5S', undefined]) {
    assert.deepEqual(run({ meta: { duration } }), [`bad duration ${duration}`]);
  }
});

test('a video of the wrong size', () => {
  const out = run({ video: wrongVideo });
  assert.equal(out.length, 1);
  assert.match(out[0], /780x1688/);
  assert.match(out[0], /780x2024/);
});

test('a video ffprobe cannot read', () => {
  const dir = lesson();
  writeFileSync(join(dir, 'video.mp4'), 'not a video');
  try {
    const out = checkLesson(dir);
    assert.equal(out.length, 1);
    assert.match(out[0], /cannot read the video's size/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
