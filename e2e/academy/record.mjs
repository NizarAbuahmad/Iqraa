// Run from e2e/, with `node serve.mjs` serving a demo-mode web build on :8098:
//   node --import ../artifacts/mobile/scripts/registerTestAlias.mjs --experimental-strip-types academy/record.mjs quiz
//   … academy/record.mjs all
import { fileURLToPath } from 'node:url';
import { recordLesson } from './recorder.mjs';
import { assemble } from './assemble.mjs';
import { checkLesson } from './check.mjs';

const LESSONS = ['quiz', 'lesson-plan', 'mistakes', 'today', 'classes', 'files', 'slides', 'worksheet', 'activity', 'evaluation', 'results', 'homework', 'parents', 'check-before-class', 'games', 'whiteboard'];
const BASE = process.env.BASE ?? 'http://localhost:8098';
const arg = process.argv[2];
const ids = arg === 'all' ? LESSONS : [arg];
if (!arg || ids.some((id) => !LESSONS.includes(id))) {
  console.error(`usage: record.mjs <${LESSONS.join('|')}|all>`);
  process.exit(1);
}
let failed = 0;
for (const id of ids) {
  const lesson = (await import(`./lessons/${id}.mjs`)).default;
  const outDir = fileURLToPath(new URL(`./out/${id}`, import.meta.url));
  try {
    for (const s of lesson.scenes) {
      if (/«[a-z][A-Za-z]+»/.test(s.caption)) throw new Error(`caption quotes a missing string: ${s.caption}`);
    }
    await recordLesson(lesson, { base: BASE, outDir });
    const meta = await assemble(outDir, lesson);
    const problems = checkLesson(outDir);
    if (problems.length) throw new Error(problems.join('; '));
    console.log(`ok   ${id}: ${meta.duration}, ${meta.steps} steps, ${(meta.bytes / 1024 / 1024).toFixed(2)} MB`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${id}: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
