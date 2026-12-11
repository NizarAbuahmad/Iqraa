// node --test e2e/academy/recorder.test.mjs — the recorder's pure helpers (frames.mjs) and the seed script (seed.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { isFullFrame, jpegSize, lessonInitScript } from './frames.mjs';
import { seedRandom } from './seed.mjs';
import { SCALE, VIEWPORT } from './dims.mjs';

// The smallest byte string with a JPEG start-of-image and a baseline start-of-frame of a given size.
function jpegOf(width, height) {
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0); sof.writeUInt16BE(17, 2); sof[4] = 8;
  sof.writeUInt16BE(height, 5); sof.writeUInt16BE(width, 7); sof[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]), sof, Buffer.from([0xff, 0xd9])]);
}

test('jpegSize reads width and height past an APP0 segment', () => {
  assert.deepEqual(jpegSize(jpegOf(780, 1688)), { width: 780, height: 1688 });
  assert.equal(jpegSize(Buffer.from('not a jpeg')), null);
});

test('only a frame of viewport x scale is kept', () => {
  assert.equal(isFullFrame(jpegOf(VIEWPORT.width * SCALE, VIEWPORT.height * SCALE)), true);
  assert.equal(isFullFrame(jpegOf(780, 301)), false); // the partial first frame that libx264 rejected
  assert.equal(isFullFrame(jpegOf(390, 844)), false); // 1x frames: --force-device-scale-factor was ignored
  assert.equal(isFullFrame(Buffer.alloc(0)), false);
});

test('seedRandom gives the same sequence for a seed, a different one for another', () => {
  // The script runs in its own context; the numbers come back as JSON so the realms do not matter.
  const draw = (seed) => JSON.parse(runInNewContext(`${seedRandom(seed)}; JSON.stringify([Math.random(), Math.random(), Math.random()])`, { Math: Object.create(Math) }));
  assert.deepEqual(draw(7), draw(7));
  assert.notDeepEqual(draw(7), draw(8));
  assert.ok(draw(7).every((n) => n >= 0 && n < 1));
});

test('a lesson with no initScript adds nothing', () => {
  assert.equal(lessonInitScript({ id: 'quiz', scenes: [] }), null);
  assert.equal(lessonInitScript({ initScript: '' }), null);
  assert.equal(lessonInitScript({ initScript: seedRandom(7) }), seedRandom(7));
});
