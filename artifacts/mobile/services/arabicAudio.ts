/**
 * Playing an Arabic-corner clip. The corner ships silent: `playArabicClip`
 * returns without a sound unless the clip is reviewed and a base URL is set
 * (`arabic/audioGate.ts`), and it never falls back to the device's own speech —
 * a machine voice reading Arabic letters is exactly what review exists to keep out.
 *
 * Plays the remote file directly. The phone's saved-clips cache
 * (`englishAudioCache`) is a one-per-session singleton wired to the English
 * folder and URL, so borrowing it would fetch Arabic slugs from the English
 * bucket; add a cache of its own when real clips exist. `expo-audio` is already
 * in the binary (English hub), so no `app.json` version change.
 *
 * Never rejects.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { claimAudio, registerAudioStop } from './audioExclusive';
import { ARABIC_AUDIO_BASE_URL, ARABIC_AUDIO_REVIEWED, arabicClipAudible, arabicClipUrl } from './arabic/audioGate';

let player: AudioPlayer | null = null;
let modeSet = false;

registerAudioStop('arabic', () => {
  try {
    player?.pause();
  } catch {
    // Nothing playing.
  }
});

export async function playArabicClip(slug: string): Promise<void> {
  try {
    if (!arabicClipAudible(slug, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL)) return;
    claimAudio('arabic');
    if (!modeSet) {
      modeSet = true;
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    }
    const source = { uri: arabicClipUrl(slug, ARABIC_AUDIO_BASE_URL) };
    if (player) player.replace(source);
    else player = createAudioPlayer(source);
    await player.seekTo(0);
    player.play();
  } catch {
    // Unplayable is the same as silent.
  }
}
