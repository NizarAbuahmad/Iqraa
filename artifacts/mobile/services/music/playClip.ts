/**
 * Plays the sound engine's output. The phrase is rendered to ONE WAV
 * (`synth.ts`) and played as a single clip, so every note in it is sample-exact
 * against the others. Native writes the WAV to the cache and plays it with
 * `expo-audio` (already in the binary — no native change); the web plays a Blob
 * through an `Audio` element.
 *
 * Returns `performance.now()` at the moment `play()` was called — the zero the
 * scorer measures taps from — or `null` when the clip could not play (silence,
 * never a thrown error, like `gameSounds.ts`). Registers as 'music' with
 * `audioExclusive.ts`, so it never talks over the Quran or English audio.
 */
import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { claimAudio, registerAudioStop } from '../audioExclusive.ts';
import { renderWav, type SynthEvent } from './synth.ts';

type WebAudio = { play(): Promise<void>; pause(): void; addEventListener(type: 'ended', fn: () => void): void };
const WebAudioCtor = (globalThis as unknown as { Audio?: new (src: string) => WebAudio }).Audio;

let player: AudioPlayer | null = null;
let webAudio: WebAudio | null = null;
let webUrl: string | null = null;
let modeSet = false;
let fileCounter = 0;
/** Bumped by every playEvents and every stopClip: a call that finds it moved has been superseded or stopped. */
let generation = 0;

function releaseWeb(): void {
  try { webAudio?.pause(); } catch { /* already silent */ }
  webAudio = null;
  if (webUrl) {
    try { URL.revokeObjectURL(webUrl); } catch { /* nothing to free */ }
    webUrl = null;
  }
}

export function stopClip(): void {
  generation++;
  try { player?.pause(); } catch { /* already silent */ }
  releaseWeb();
}

registerAudioStop('music', stopClip);

export async function playEvents(events: readonly SynthEvent[]): Promise<number | null> {
  stopClip(); // silences any earlier clip and moves `generation`, superseding its pending play
  const gen = generation;
  const stale = () => gen !== generation;
  try {
    const wav = renderWav(events);
    claimAudio('music');
    if (stale()) return null;
    if (Platform.OS === 'web') {
      if (!WebAudioCtor) return null;
      const url = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }));
      const audio = new WebAudioCtor(url);
      audio.addEventListener('ended', () => {
        try { URL.revokeObjectURL(url); } catch { /* nothing to free */ }
        if (webUrl === url) { webUrl = null; webAudio = null; }
      });
      webAudio = audio;
      webUrl = url;
      const t0 = performance.now();
      await audio.play();
      return stale() ? null : t0;
    }
    if (!modeSet) {
      modeSet = true;
      // iOS mutes playback on the silent switch by default.
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      if (stale()) return null;
    }
    // A rotating name: replacing the file under a player that still holds it can fail.
    const file = new File(Paths.cache, `music-clip-${fileCounter++ % 4}.wav`);
    if (file.exists) file.delete();
    file.write(wav);
    const source = { uri: file.uri };
    if (player) player.replace(source);
    else player = createAudioPlayer(source);
    const p = player;
    await p.seekTo(0);
    if (stale()) return null;
    const t0 = performance.now();
    p.play();
    return t0;
  } catch {
    if (!stale()) releaseWeb();
    return null;
  }
}
