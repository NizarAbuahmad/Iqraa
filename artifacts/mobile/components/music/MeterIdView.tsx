import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { MeterIdActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useBeatPulse } from '@/hooks/useBeatPulse';
import { beatMs, meterPhrase } from '@/services/music/phrases';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BeatDots } from './BeatDots';
import { TYPE } from '@/constants/theme';

const CHOICES = [2, 3, 4] as const;
/** The same row for every meter, so it says nothing about the answer. */
const NEUTRAL_DOTS = 12;

/** Hear two bars with the first beat of each accented, then say how many beats a bar has. */
export function MeterIdView({ activity, onDone }: { activity: MeterIdActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [heard, setHeard] = useState(false);
  const [noSound, setNoSound] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [pending, setPending] = useState(false);
  const gen = useRef(0);
  const beat = useBeatPulse(startedAt, beatMs(activity.tempo), activity.beats * 2);

  // A new activity starts clean; a play still pending for the old one is dropped.
  useEffect(() => {
    setStartedAt(null);
    setHeard(false);
    setNoSound(false);
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    setPending(false);
    return () => {
      gen.current++;
      stopClip();
    };
  }, [activity.id]);

  const listen = async () => {
    if (pending) return;
    const g = ++gen.current;
    setPending(true);
    const t0 = await playEvents(meterPhrase(activity.beats, 2, activity.tempo).events);
    if (g !== gen.current) return;
    setPending(false);
    setNoSound(t0 === null);
    if (t0 !== null) {
      setHeard(true);
      setStartedAt(t0);
    }
  };
  const pick = (n: number) => {
    if (solved) return;
    const next = attempts + 1;
    setAttempts(next);
    if (n === activity.beats) {
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, n]);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>{t('musicMeterPrompt')}</Text>
      {/* Until the first listen the dots are a neutral twelve: their count and grouping would give the answer away. */}
      {heard ? <BeatDots beats={activity.beats * 2} active={beat} group={activity.beats} /> : <BeatDots beats={NEUTRAL_DOTS} active={-1} neutral />}
      <ActionButton label={t('musicListen')} disabled={pending} onPress={() => void listen()} />
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        {CHOICES.map(n => (
          <ActionButton key={n} label={t('musicBeatsN', n)} outline={!solved || n !== activity.beats} disabled={!heard || wrong.includes(n) || (solved && n !== activity.beats)} onPress={() => pick(n)} />
        ))}
      </View>
      {wrong.length > 0 && !solved ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicTryAgain')}</Text> : null}
      {solved ? <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' }}>{t('musicCorrect')}</Text> : null}
    </View>
  );
}
