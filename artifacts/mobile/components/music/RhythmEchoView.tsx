import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { RhythmEchoActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useBeatPulse } from '@/hooks/useBeatPulse';
import { beatMs, clickPhrase, rhythmPhrase } from '@/services/music/phrases';
import { playEvents, stopClip } from '@/services/music/playClip';
import { scoreTaps, starsFor, toleranceFor, type Stars, type TapScore } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';
import { BeatDots } from './BeatDots';
import { CalibrateView } from './CalibrateView';
import { TapPad } from './TapPad';

/** Taps this long before the first expected onset are the child tapping along with the count-in, not answering. */
const COUNT_IN_SLACK_MS = 200;

/**
 * Hear the rhythm, then tap it back after a count-in. Taps are measured from the
 * moment the count-in's `play()` was called and the device's calibrated latency
 * is subtracted; they are never compared with an audio-position callback.
 */
export function RhythmEchoView({
  activity,
  latencyMs,
  onCalibrated,
  onDone,
}: {
  activity: RhythmEchoActivity;
  latencyMs: number | undefined;
  onCalibrated: (latencyMs: number) => void;
  onDone: (stars: Stars) => void;
}) {
  const colors = useColors();
  const { t } = useLanguage();
  const phrase = useMemo(() => rhythmPhrase(activity.bar, activity.tempo), [activity]);
  const countIn = useMemo(() => clickPhrase(activity.sig.beats, activity.tempo), [activity]);
  const [capturing, setCapturing] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [noSound, setNoSound] = useState(false);
  const [result, setResult] = useState<{ score: TapScore; stars: Stars } | null>(null);
  const taps = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beats = activity.sig.beats;
  const beat = useBeatPulse(startedAt, beatMs(activity.tempo), capturing ? beats * 2 : beats);
  const busy = useRef(false);
  const gen = useRef(0);
  const [pending, setPending] = useState(false);

  // A new activity starts clean: no pending timer may finish the old attempt against it.
  useEffect(() => {
    setCapturing(false);
    setStartedAt(null);
    setNoSound(false);
    setResult(null);
    setPending(false);
    taps.current = [];
    busy.current = false;
    return () => {
      gen.current++;
      busy.current = false;
      if (timer.current) clearTimeout(timer.current);
      stopClip();
    };
  }, [activity.id]);

  if (latencyMs === undefined) return <CalibrateView onDone={onCalibrated} />;

  const listen = async () => {
    if (busy.current) return;
    busy.current = true;
    const g = ++gen.current;
    setPending(true);
    const t0 = await playEvents(phrase.events);
    if (g !== gen.current) return;
    busy.current = false;
    setPending(false);
    setNoSound(t0 === null);
    if (t0 !== null) setStartedAt(t0);
  };

  const finish = () => {
    const expected = phrase.onsetsMs.map(o => countIn.totalMs + o);
    const tolerance = toleranceFor(expected);
    const adjusted = taps.current.map(x => x - latencyMs).filter(x => x >= countIn.totalMs - COUNT_IN_SLACK_MS);
    const score = scoreTaps(expected, adjusted, tolerance);
    const stars = starsFor(score, tolerance);
    busy.current = false;
    setCapturing(false);
    setStartedAt(null);
    setResult({ score, stars });
    onDone(stars);
  };

  const attempt = async () => {
    if (busy.current) return;
    busy.current = true;
    const g = ++gen.current;
    if (timer.current) clearTimeout(timer.current);
    setPending(true);
    taps.current = [];
    setResult(null);
    const t0 = await playEvents(countIn.events);
    if (g !== gen.current) return;
    setPending(false);
    if (t0 === null) {
      busy.current = false;
      setNoSound(true);
      return;
    }
    setNoSound(false);
    setStartedAt(t0);
    setCapturing(true);
    timer.current = setTimeout(finish, countIn.totalMs + phrase.totalMs + 500);
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 15, textAlign: 'center' }}>{t('musicEchoPrompt')}</Text>
      <BarNotation bar={activity.bar} sig={activity.sig} label={t('musicRhythmImage')} />
      <BeatDots beats={capturing ? beats * 2 : beats} active={beat} group={beats} />
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        <ActionButton label={t('musicListen')} outline disabled={capturing || pending} onPress={() => void listen()} />
        <ActionButton label={t('musicYourTurn')} disabled={capturing || pending} onPress={() => void attempt()} />
      </View>
      {capturing ? <TapPad label={t('musicTapHere')} onTap={at => { if (startedAt !== null) taps.current.push(at - startedAt); }} /> : null}
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      {result ? (
        <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' }}>
          {t('musicHits', result.score.hits, result.score.total)}
        </Text>
      ) : null}
    </View>
  );
}
