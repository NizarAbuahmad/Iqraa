// Which corner an audio script works on: `--corner arabic` (the default) or `--corner islamic`.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARABIC_AUDIO_PLAN } from '../src/arabic/index.ts';
import type { Clip } from '../src/arabic/audioPlan.ts';
import { ISLAMIC_MAX_SPEECH_S } from '../src/arabic/audioWork.ts';
import { ISLAMIC_AUDIO_PLAN } from '../src/islamic/index.ts';
import { MAX_SPEECH_S } from '../src/englishAudioProcess.ts';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export type AudioCorner = {
  name: 'arabic' | 'islamic';
  plan: readonly Clip[];
  clipsDir: string;
  gateFile: string;
  reviewedName: string;
  baseName: string;
  maxSpeechS: number;
};

export function audioCorner(args: readonly string[]): AudioCorner {
  const i = args.indexOf('--corner');
  const name = i < 0 ? 'arabic' : args[i + 1];
  if (name === 'arabic') {
    return {
      name, plan: ARABIC_AUDIO_PLAN, maxSpeechS: MAX_SPEECH_S,
      clipsDir: path.join(repo, 'artifacts/mobile/public/arabic-audio'),
      gateFile: path.join(repo, 'artifacts/mobile/services/arabic/audioGate.ts'),
      reviewedName: 'ARABIC_AUDIO_REVIEWED', baseName: 'ARABIC_AUDIO_BASE_URL',
    };
  }
  if (name === 'islamic') {
    return {
      name, plan: ISLAMIC_AUDIO_PLAN, maxSpeechS: ISLAMIC_MAX_SPEECH_S,
      clipsDir: path.join(repo, 'artifacts/mobile/public/islamic-audio'),
      gateFile: path.join(repo, 'artifacts/mobile/services/islamic/audioGate.ts'),
      reviewedName: 'ISLAMIC_AUDIO_REVIEWED', baseName: 'ISLAMIC_AUDIO_BASE_URL',
    };
  }
  throw new Error(`--corner must be arabic or islamic, got ${String(name)}`);
}
