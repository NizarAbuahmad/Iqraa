/**
 * Playing an Arabic-corner clip. The corner ships silent: `playArabicClip`
 * returns without a sound unless the clip is reviewed and a base URL is set
 * (`arabic/audioGate.ts`), and it never falls back to the device's own speech —
 * a machine voice reading Arabic letters is exactly what review exists to keep out.
 *
 * A phone plays the saved copy when it has one; otherwise the remote file as
 * before, while a copy is saved in the background for next time
 * (`arabicAudioCache`, its own folder — the English cache is wired to the
 * English folder and URL). A lesson's clips are fetched ahead when it opens
 * (`prefetchArabicLesson`). `expo-audio` and `expo-file-system` are already in
 * the binary, so no `app.json` version change.
 *
 * Never rejects.
 */
import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { clipsForLesson } from '@workspace/curriculum/arabic';
import { claimAudio, registerAudioStop } from './audioExclusive';
import { arabicAudioCache } from './audioCacheStore';
import { ARABIC_AUDIO_BASE_URL, ARABIC_AUDIO_REVIEWED, arabicClipAudible, arabicClipUrl } from './arabic/audioGate';

const cache = () => arabicAudioCache(slug => arabicClipUrl(slug, ARABIC_AUDIO_BASE_URL));

/** The saved copy if there is one, else the remote file (saving a copy for next time). Never throws. */
function sourceFor(slug: string): { uri: string } {
  const remote = arabicClipUrl(slug, ARABIC_AUDIO_BASE_URL);
  if (Platform.OS === 'web') return { uri: remote };
  try {
    const local = cache().localUri(slug);
    if (local) return { uri: local };
    void cache().save(slug);
  } catch {
    // No cache this session: the network, as before.
  }
  return { uri: remote };
}

const NOTHING_TO_CANCEL = () => {};

/**
 * Fetches a lesson's clips onto the phone in the background so its activities
 * play without the network. The lesson screen's effect returns the cancel as
 * its cleanup. Only clips that are reviewed are fetched. Nothing on the web.
 */
export function prefetchArabicLesson(lessonId: string): () => void {
  if (Platform.OS === 'web') return NOTHING_TO_CANCEL;
  try {
    const slugs = clipsForLesson(lessonId).filter(s => arabicClipAudible(s, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL));
    const run = cache().prefetch(slugs);
    void run.done.catch(() => {});
    return () => run.cancel();
  } catch {
    return NOTHING_TO_CANCEL;
  }
}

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
    const source = sourceFor(slug);
    if (player) player.replace(source);
    else player = createAudioPlayer(source);
    await player.seekTo(0);
    player.play();
  } catch {
    // Unplayable is the same as silent.
  }
}
