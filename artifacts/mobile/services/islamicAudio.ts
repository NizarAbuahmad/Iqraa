/**
 * Playing an Islamic-education-corner clip. `playIslamicClip` plays only reviewed clips: it
 * returns without a sound unless the clip is on the reviewed list and a base URL is set
 * (`islamic/audioGate.ts`), and it never falls back to the device's own speech —
 * a machine voice reading the Prophet's words is exactly what review exists to keep out.
 *
 * A phone plays the saved copy when it has one; otherwise the remote file as
 * before, while a copy is saved in the background for next time
 * (`islamicAudioCache`, its own folder). A lesson's clips are fetched ahead when
 * it opens (`prefetchIslamicLesson`). `expo-audio` and `expo-file-system` are
 * already in the binary, so no `app.json` version change.
 *
 * Never rejects.
 */
import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { islamicClipsForLesson } from '@workspace/curriculum/islamic';
import { claimAudio, registerAudioStop } from './audioExclusive';
import { islamicAudioCache } from './audioCacheStore';
import { ISLAMIC_AUDIO_BASE_URL, ISLAMIC_AUDIO_REVIEWED, islamicClipAudible, islamicClipUrl } from './islamic/audioGate';

const cache = () => islamicAudioCache(slug => islamicClipUrl(slug, ISLAMIC_AUDIO_BASE_URL));

/** The saved copy if there is one, else the remote file (saving a copy for next time). Never throws. */
function sourceFor(slug: string): { uri: string } {
  const remote = islamicClipUrl(slug, ISLAMIC_AUDIO_BASE_URL);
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
export function prefetchIslamicLesson(lessonId: string): () => void {
  if (Platform.OS === 'web') return NOTHING_TO_CANCEL;
  try {
    const slugs = islamicClipsForLesson(lessonId).filter(s => islamicClipAudible(s, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL));
    const run = cache().prefetch(slugs);
    void run.done.catch(() => {});
    return () => run.cancel();
  } catch {
    return NOTHING_TO_CANCEL;
  }
}

let player: AudioPlayer | null = null;
let modeSet = false;

registerAudioStop('islamic', () => {
  try {
    player?.pause();
  } catch {
    // Nothing playing.
  }
});

export async function playIslamicClip(slug: string): Promise<void> {
  try {
    if (!islamicClipAudible(slug, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL)) return;
    claimAudio('islamic');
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
