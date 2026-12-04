/**
 * THROWAWAY (Task 4 of the slice 1 plan): does a WAV built at runtime play on
 * this platform, and what do the taps look like against it? Deleted by the plan's
 * last task. Teacher accounts only (`/dev` is not on the non-teacher allowlist).
 */
import React, { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { rhythmPhrase, clickPhrase, sequence } from '@/services/music/phrases';
import { playEvents } from '@/services/music/playClip';
import { ActionButton } from '@/components/music/ActionButton';
import { TapPad } from '@/components/music/TapPad';

export default function MusicSpike() {
  const [log, setLog] = useState<string[]>([]);
  const t0Ref = useRef<number | null>(null);
  const say = (line: string) => setLog(l => [...l, line]);
  const bar = [{ value: 'quarter' as const }, { value: 'eighth' as const }, { value: 'eighth' as const }, { value: 'half' as const }];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ fontSize: 18 }}>Music clip spike</Text>
      <ActionButton
        label="Play 4 clicks then the bar"
        onPress={() => {
          void (async () => {
            const p = sequence(clickPhrase(4, 76), rhythmPhrase(bar, 76));
            const asked = performance.now();
            const t0 = await playEvents(p.events);
            t0Ref.current = t0;
            say(t0 === null ? 'FAILED: playEvents returned null' : `play() called ${(t0 - asked).toFixed(0)} ms after asking; expected onsets ${p.onsetsMs.map(Math.round).join(', ')}`);
          })();
        }}
      />
      <TapPad label="Tap along (times are from play())" onTap={at => say(t0Ref.current === null ? 'tap with no clip' : `tap at ${(at - t0Ref.current).toFixed(0)} ms`)} />
      <View>{log.map((l, i) => <Text key={i}>{l}</Text>)}</View>
    </ScrollView>
  );
}
