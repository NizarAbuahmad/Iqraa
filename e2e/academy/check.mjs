// e2e/academy/check.mjs — what must hold before a lesson's media is published.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { VIDEO_SIZE } from './dims.mjs';

export const MAX_VIDEO_BYTES = 3 * 1024 * 1024;

function videoSize(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
    '-of', 'csv=s=x:p=0', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (!/^\d+x\d+$/.test(out)) throw new Error(`unexpected ffprobe output «${out}»`);
  return out;
}

export function checkLesson(outDir) {
  const problems = [];
  for (const f of ['video.mp4', 'poster.jpg', 'steps.json', 'meta.json']) {
    if (!existsSync(`${outDir}/${f}`)) problems.push(`missing ${f}`);
  }
  if (problems.length) return problems;
  const steps = JSON.parse(readFileSync(`${outDir}/steps.json`, 'utf8'));
  const meta = JSON.parse(readFileSync(`${outDir}/meta.json`, 'utf8'));
  if (steps.length < 1) problems.push('no walkthrough steps');
  if (meta.bytes > MAX_VIDEO_BYTES) problems.push(`video is ${meta.bytes} bytes, over ${MAX_VIDEO_BYTES}`);
  if (!/^PT\d+S$/.test(meta.duration)) problems.push(`bad duration ${meta.duration}`);
  const want = `${VIDEO_SIZE.width}x${VIDEO_SIZE.height}`;
  try {
    const got = videoSize(`${outDir}/video.mp4`);
    if (got !== want) problems.push(`video is ${got}, expected ${want}`);
  } catch (e) {
    problems.push(`cannot read the video's size (ffprobe): ${e.message.split('\n')[0]}`);
  }
  steps.forEach((s, i) => {
    if (!existsSync(`${outDir}/${s.image}`)) problems.push(`step ${i + 1}: missing ${s.image}`);
    if (!s.caption || !s.caption.trim()) problems.push(`step ${i + 1}: no caption`);
    if (s.hotspot) {
      const { x, y, w, h } = s.hotspot;
      if (![x, y, w, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 100) || x + w > 100.5 || y + h > 100.5) {
        problems.push(`step ${i + 1}: hotspot outside the screen ${JSON.stringify(s.hotspot)}`);
      }
    }
  });
  return problems;
}
