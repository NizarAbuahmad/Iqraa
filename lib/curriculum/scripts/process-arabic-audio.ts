/**
 * Checks, trims, levels and re-encodes the Arabic corner's raw clips (`<slug>.mp3`
 * in `<inDir>`, voiced by hand) into the app's public directory, and records how
 * each was made in `_manifest.json`. Same pipeline as the English corner, with
 * the Arabic speech-length floor (`arabicClipVerdict`).
 *
 *   node --experimental-strip-types scripts/process-arabic-audio.ts <inDir> [--corner arabic|islamic] [--out <dir>] [--only a,b] [--gate <file>] [--force] [--dry-run]
 *
 * A clip whose slug is already in the gate's reviewed set is not overwritten unless `--force`:
 * a person approved those exact bytes. Exit 1 if any input clip was rejected, 2 on bad usage, else 0.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  ARABIC_VOICE,
  arabicClipVerdict,
  arabicProcessedVerdict,
  mergeManifest,
  voicingOrder,
  type Manifest,
  type ManifestEntry,
} from '../src/arabic/audioWork.ts';
import { flagValue } from '../src/arabic/cliArgs.ts';
import { PROCESS_VERSION } from '../src/englishAudioProcess.ts';
import { assertFfmpeg, measureClip, processClip } from './audioFfmpeg.ts';
import { audioCorner } from './audioCorner.ts';
import { gateSourceFor } from '../src/arabic/gateSource.ts';

const args = process.argv.slice(2);
const corner = (() => {
  try {
    return audioCorner(args);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
})();
const gate = gateSourceFor(corner.reviewedName, corner.baseName);
const flag = (n: string) => args.includes(n);
const value = (n: string): string | undefined => {
  try {
    return flagValue(args, n);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
};
const valueFlags = new Set(['--out', '--only', '--gate', '--corner']);
const inDirArg = args.find((a, i) => !a.startsWith('--') && !valueFlags.has(args[i - 1] ?? ''));
if (!inDirArg) {
  console.error('usage: process-arabic-audio.ts <inDir> [--corner arabic|islamic] [--out <dir>] [--only a,b] [--gate <file>] [--force] [--dry-run]');
  process.exit(2);
}
const inDir = path.resolve(inDirArg);
const outDir = path.resolve(value('--out') ?? corner.clipsDir);
const dry = flag('--dry-run');
const only = value('--only')?.split(',').map(s => s.trim()).filter(Boolean);
if (only && only.length === 0) {
  console.error('--only: no slugs given');
  process.exit(2);
}
const gateFile = path.resolve(value('--gate') ?? corner.gateFile);
const force = flag('--force');
const reviewed = new Set(gate.reviewedSlugs(readFileSync(gateFile, 'utf8')));

const plan = voicingOrder(corner.plan);
const known = new Set(plan.map(c => c.slug));
if (only) {
  const bad = only.filter(s => !known.has(s));
  if (bad.length) {
    console.error(`--only: not in the plan: ${bad.join(', ')}`);
    process.exit(2);
  }
}
const wanted = plan.filter(c => !only || only.includes(c.slug));

const files = readdirSync(inDir).filter(f => f.endsWith('.mp3'));
for (const f of files) {
  if (!known.has(f.slice(0, -4))) console.log(`ignored (not a plan slug): ${f}`);
}

assertFfmpeg();

const kept: ManifestEntry[] = [];
const rejected: string[] = [];
const missing: string[] = [];
const blocked: string[] = [];
let sawInput = 0;
for (const c of wanted) {
  const file = path.join(inDir, `${c.slug}.mp3`);
  if (!existsSync(file)) {
    missing.push(`${c.slug} ${c.text}`);
    continue;
  }
  sawInput++;
  if (reviewed.has(c.slug) && !force) {
    blocked.push(`${c.slug} ${c.text}: reviewed \u2014 pass --force`);
    continue;
  }
  const raw = readFileSync(file);
  const stats = await measureClip(raw);
  const v = arabicClipVerdict(stats, corner.maxSpeechS);
  if (!v.ok) {
    rejected.push(`${c.slug} ${c.text}: ${v.reason} (speech ${stats.speechS.toFixed(3)}s, max ${stats.maxDb.toFixed(1)} dB)`);
    continue;
  }
  const { out, before, after } = await processClip(raw);
  const pv = arabicProcessedVerdict(before, after, corner.maxSpeechS);
  if (!pv.ok) {
    rejected.push(`${c.slug} ${c.text}: ${pv.reason}: ${pv.detail}`);
    continue;
  }
  kept.push({
    slug: c.slug,
    text: c.text,
    kind: c.kind,
    voiceId: ARABIC_VOICE.voiceId,
    modelId: ARABIC_VOICE.modelId,
    processVersion: PROCESS_VERSION,
    speechSeconds: after.speechS,
    rawSpeechSeconds: before.speechS,
    bytes: out.length,
    sha256: createHash('sha256').update(out).digest('hex'),
  });
  if (!dry) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, `${c.slug}.mp3`), out);
  }
  console.log(`kept ${c.slug} ${c.text}: speech ${before.speechS.toFixed(3)}s -> ${after.speechS.toFixed(3)}s, ${raw.length} -> ${out.length} bytes`);
}

if (!dry && kept.length) {
  const mf = path.join(outDir, '_manifest.json');
  const old: Manifest = existsSync(mf) ? (JSON.parse(readFileSync(mf, 'utf8')) as Manifest) : {};
  const merged = mergeManifest(old, kept);
  writeFileSync(mf + '.tmp', JSON.stringify(merged, null, 1) + '\n', 'utf8');
  renameSync(mf + '.tmp', mf);
}

console.log(`\n${dry ? '[dry run] ' : ''}kept ${kept.length}, rejected ${rejected.length}, blocked ${blocked.length}, missing ${missing.length} of ${wanted.length} (plan ${corner.plan.length}), input files ${sawInput}`);
if (rejected.length) console.log('REJECTED:\n  ' + rejected.join('\n  '));
if (blocked.length) console.log('BLOCKED (already approved):\n  ' + blocked.join('\n  '));
if (missing.length) console.log('MISSING:\n  ' + missing.join('\n  '));
process.exit(rejected.length || blocked.length ? 1 : 0);
