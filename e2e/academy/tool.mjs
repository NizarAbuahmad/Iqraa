// e2e/academy/tool.mjs — runs ffmpeg/ffprobe and, when one fails, says why.
// execFileSync alone throws "Command failed: ffmpeg …" and lets stderr scroll past (or not appear at all
// when the caller reads stdout); a one-off encode failure was once undiagnosable for that reason.
import { execFileSync } from 'node:child_process';

const TAIL_LINES = 20;

export function runTool(cmd, args, options = {}) {
  try {
    return execFileSync(cmd, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    const tail = String(e.stderr ?? '').trim().split('\n').slice(-TAIL_LINES).join('\n');
    if (tail) e.message += `\n--- ${cmd} stderr (last ${TAIL_LINES} lines) ---\n${tail}`;
    throw e;
  }
}
