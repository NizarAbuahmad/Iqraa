// node --test e2e/academy/tool.test.mjs — a failed ffmpeg says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runTool } from './tool.mjs';

test('a failing ffmpeg run carries the tail of its stderr in the error', () => {
  assert.throws(
    () => runTool('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', '/nonexistent/in.png', '/tmp/academy-tool-test.png']),
    (e) => {
      assert.match(e.message, /ffmpeg stderr \(last 20 lines\)/);
      assert.match(e.message, /nonexistent/);
      return true;
    },
  );
});

test('a successful run returns stdout', () => {
  assert.equal(runTool('ffprobe', ['-version']).toString().startsWith('ffprobe version'), true);
});
