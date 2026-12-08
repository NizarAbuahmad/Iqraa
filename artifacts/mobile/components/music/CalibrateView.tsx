import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useBeatPulse } from '@/hooks/useBeatPulse';
import { beatMs, clickPhrase } from '@/services/music/phrases';
import { playEvents, stopClip } from '@/services/music/playClip';
import { isUsableLatency } from '@/services/music/progress';
import { calibrationOffset } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BeatDots } from './BeatDots';
import { TapPad } from './TapPad';
import { TYPE } from '@/constants/theme';

const CLICKS = 6;
const TEMPO = 80;

/** Once per device: tap along with six clicks, so the room knows how late this phone's taps arrive against its sound. */
export function CalibrateView({ onDone }: { onDone: (latencyMs: number) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const clicks = useMemo(() => clickPhrase(CLICKS, TEMPO), []);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [state, setState] = useState<'idle' | 'running' | 'retry' | 'nosound'>('idle');
  const taps = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beat = useBeatPulse(startedAt, beatMs(TEMPO), CLICKS);
  const busy = useRef(false);
  const gen = useRef(0);
  useEffect(() => () => {
    gen.current++;
    busy.current = false;
    if (timer.current) clearTimeout(timer.current);
    stopClip();
  }, []);

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    const g = ++gen.current;
    if (timer.current) clearTimeout(timer.current);
    taps.current = [];
    const t0 = await playEvents(clicks.events);
    if (g !== gen.current) return;
    if (t0 === null) {
      busy.current = false;
      setState('nosound');
      return;
    }
    setStartedAt(t0);
    setState('running');
    timer.current = setTimeout(() => {
      busy.current = false;
      const offset = calibrationOffset(clicks.onsetsMs, taps.current);
      setStartedAt(null);
      const ms = offset === null ? null : Math.round(offset);
      // A negative or huge median is a stumble (tapping early, or at the wrong clicks), not this phone's latency.
      if (ms === null || !isUsableLatency(ms)) setState('retry');
      else onDone(ms);
    }, clicks.totalMs + 400);
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg, textAlign: 'center' }}>{t('musicCalibrateTitle')}</Text>
      <Text style={{ color: colors.mutedForeground, textAlign: 'center', lineHeight: 22 }}>{t('musicCalibrateBody')}</Text>
      <BeatDots beats={CLICKS} active={beat} />
      {state === 'running' ? (
        <TapPad label={t('musicTapHere')} onTap={at => { if (startedAt !== null) taps.current.push(at - startedAt); }} />
      ) : (
        <ActionButton label={t('musicCalibrateStart')} onPress={() => void run()} />
      )}
      {state === 'retry' ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicCalibrateRetry')}</Text> : null}
      {state === 'nosound' ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
    </View>
  );
}
