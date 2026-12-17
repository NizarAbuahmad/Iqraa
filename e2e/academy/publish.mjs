// node academy/publish.mjs <path to a Site_Iqra checkout>   (from e2e/)
// Copies each recorded lesson's media and writes data/academy.json. Lessons with no
// recording get media: null, and the site build does not publish them.
// Only the named outputs are copied (video, poster, the steps' images): the lesson folder also
// holds step-N.png and raw/, which must never reach the website.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLesson } from './check.mjs';

const arg = process.argv[2];
if (!arg || !existsSync(join(arg, 'DESIGN.md'))) {
  console.error('usage: publish.mjs <Site_Iqra checkout>');
  process.exit(1);
}
const site = resolve(arg);
// fileURLToPath, not new URL(...).pathname: the latter is not a file path on Windows.
const out = fileURLToPath(new URL('./out/', import.meta.url));
const baseFile = join(out, 'academy.base.json');
if (!existsSync(baseFile)) {
  console.error(`missing ${baseFile}: run the export:academy step first (see README.md)`);
  process.exit(1);
}
const base = JSON.parse(readFileSync(baseFile, 'utf8'));

const lessons = base.lessons.map((l) => {
  const dir = join(out, l.id);
  if (!existsSync(join(dir, 'meta.json'))) return { ...l, media: null };
  const problems = checkLesson(dir);
  if (problems.length) throw new Error(`${l.id}: ${problems.join('; ')}`);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
  const steps = JSON.parse(readFileSync(join(dir, 'steps.json'), 'utf8'));
  const dest = join(site, 'academy', 'media', l.id);
  mkdirSync(dest, { recursive: true });
  for (const f of ['video.mp4', 'poster.jpg', ...steps.map((s) => s.image)]) copyFileSync(join(dir, f), join(dest, f));
  const web = `/academy/media/${l.id}`; // site-absolute, always forward slashes
  return {
    ...l,
    media: {
      video: `${web}/video.mp4`, poster: `${web}/poster.jpg`, duration: meta.duration, recordedAt: meta.recordedAt,
      steps: steps.map((s) => ({ ...s, image: `${web}/${s.image}` })),
    },
  };
});

mkdirSync(join(site, 'data'), { recursive: true });
writeFileSync(join(site, 'data', 'academy.json'), JSON.stringify({
  generatedAt: new Date().toISOString().slice(0, 10), tracks: base.tracks, lessons,
}, null, 2) + '\n', 'utf8');
console.log(`wrote ${join(site, 'data', 'academy.json')} — ${lessons.filter((l) => l.media).length} of ${lessons.length} lessons with media`);
