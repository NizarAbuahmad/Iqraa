// e2e/academy/voice.mjs — the narration of a lesson: one generated Arabic recording per lesson
// (voice/<id>.mp3) and the second at which each scene's lines start and end in it (voice/<id>.json, `cuts`).
// A lesson without a voice file is recorded and published silent, as before.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const VOICE_DIR = fileURLToPath(new URL('./voice', import.meta.url));
// Silence kept after a scene's last word before the next scene's picture and voice begin.
export const VOICE_PAD_MS = 600;

export function loadVoice(lesson) {
  const json = `${VOICE_DIR}/${lesson.id}.json`;
  const mp3 = `${VOICE_DIR}/${lesson.id}.mp3`;
  if (!existsSync(json) || !existsSync(mp3)) return null;
  const { cuts } = JSON.parse(readFileSync(json, 'utf8'));
  if (!Array.isArray(cuts) || cuts.length !== lesson.scenes.length) {
    throw new Error(`[${lesson.id}] voice/${lesson.id}.json has ${cuts?.length} cuts for ${lesson.scenes.length} scenes`);
  }
  for (const [i, c] of cuts.entries()) {
    if (!(Array.isArray(c) && c.length === 2 && c[0] >= 0 && c[1] > c[0])) throw new Error(`[${lesson.id}] bad cut ${i + 1}: ${JSON.stringify(c)}`);
  }
  return { mp3, cuts };
}
