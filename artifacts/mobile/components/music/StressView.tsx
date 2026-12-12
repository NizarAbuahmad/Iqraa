import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Bar, StressActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { stressPhrase } from '@/services/music/stress';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';

const GAP_MS = 400;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const QUARTER: Bar[number] = { value: 'quarter' };

/**
 * Grade 5's delayed stress. `hear`: two neutral cards (one dot, two dots) that play the same notes and differ only in
 * where the accent falls; both must be heard before the answer, a wrong answer replays both. `read`: one bar is drawn
 * with accent marks and the child says whether the stress is on the strong beat or delayed; the choices need no sound,
 * and a correct answer plays the bar.
 */
export function StressView({ activity, onDone }: { activity: StressActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const reduceMotion = useReduceMotion();
  const { mode, beats, tempo } = activity;
  const cards = mode === 'hear' ? ([stressPhrase(beats, activity.accents, tempo), stressPhrase(beats, activity.other!, tempo)] as const) : null;
  const litMs = cards ? cards[0].totalMs : 0; // the two cards are the same length, so lighting tells nothing
  const [heard, setHeard] = useState<[boolean, boolean]>([false, false]);
  const [lit, setLit] = useState<0 | 1 | null>(null);
  const [noSound, setNoSound] = useState(false);
  const [early, setEarly] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [busy, setBusy] = useState(false);
  const gen = useRef(0);
  // State lags a frame; a second tap in that frame must not report the same activity twice.
  const doneRef = useRef(false);

  useEffect(() => {
    doneRef.current = false;
    setHeard([false, false]);
    setLit(null);
    setNoSound(false);
    setEarly(false);
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    setBusy(false);
    return () => {
      gen.current++;
      stopClip();
    };
  }, [activity.id]);

  const playBoth = async (g: number): Promise<boolean> => {
    for (const i of [0, 1] as const) {
      const t0 = await playEvents(cards![i].events);
      if (g !== gen.current) return false;
      if (t0 === null) {
        setNoSound(true);
        return false;
      }
      setNoSound(false);
      setLit(i);
      await sleep(litMs + GAP_MS);
      if (g !== gen.current) return false;
      setLit(null);
    }
    return true;
  };
  const hear = async (i: 0 | 1) => {
    const g = ++gen.current;
    const t0 = await playEvents(cards![i].events);
    if (g !== gen.current) return;
    setNoSound(t0 === null);
    if (t0 === null) return;
    setHeard(h => (i === 0 ? [true, h[1]] : [h[0], true]));
    setEarly(false);
    setLit(i);
    await sleep(litMs);
    if (g !== gen.current) return;
    setLit(null);
  };
  const replayBoth = async () => {
    const g = ++gen.current;
    setBusy(true);
    await playBoth(g);
    if (g !== gen.current) return;
    setBusy(false);
  };

  const finish = (key: number) => {
    if (doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    if (key === activity.answer) {
      doneRef.current = true;
      gen.current++;
      stopClip();
      setLit(null);
      setSolved(true);
      if (mode === 'read') void playEvents(stressPhrase(beats, activity.accents, tempo).events);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, key]);
      if (mode === 'hear') void replayBoth();
    }
  };
  const pickCard = (i: 0 | 1) => {
    if (solved || busy || wrong.includes(i)) return;
    if (!heard[0] || !heard[1]) {
      setEarly(true);
      return;
    }
    finish(i);
  };
  const pickRead = (k: 0 | 1) => {
    if (solved || wrong.includes(k)) return;
    finish(k);
  };

  const ready = heard[0] && heard[1];
  const message = solved ? 'musicCorrect' : early && !ready ? 'musicHearBoth' : wrong.length > 0 ? 'musicTryAgain' : null;
  const bar: Bar = Array.from({ length: beats }, () => QUARTER);

  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>
        {t(mode === 'hear' ? 'musicStressHearPrompt' : 'musicStressReadPrompt')}
      </Text>

      {mode === 'hear' ? (
        <View style={{ flexDirection: 'row', gap: SPACE.md, direction: 'ltr' }}>
          {([0, 1] as const).map(i => {
            const isLit = lit === i;
            const isWrong = wrong.includes(i);
            return (
              <View key={i} style={{ flex: 1, gap: SPACE.sm }}>
                <Pressable
                  onPress={() => pickCard(i)}
                  disabled={solved || isWrong}
                  accessibilityRole="button"
                  accessibilityLabel={t('musicCardN', i + 1)}
                  aria-disabled={solved || isWrong || !ready}
                  style={{
                    flex: 1,
                    minHeight: 120,
                    borderRadius: RADIUS.lg,
                    borderWidth: 3,
                    borderColor: solved && i === activity.answer ? colors.primary : isLit ? colors.primary : colors.border,
                    backgroundColor: isLit && !reduceMotion ? colors.selected : colors.card,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: isWrong && !solved ? 0.35 : ready || solved ? 1 : 0.7,
                  }}
                >
                  <View style={{ flexDirection: 'row', gap: SPACE.md }}>
                    {Array.from({ length: i + 1 }, (_, d) => (
                      <View key={d} style={{ width: 28, height: 28, borderRadius: RADIUS.pill, backgroundColor: colors.primary }} />
                    ))}
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => void hear(i)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={t('musicHearCardN', i + 1)}
                  aria-disabled={busy}
                  style={{ minHeight: 44, minWidth: 44, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.xl, borderRadius: RADIUS.lg, borderWidth: 2, borderColor: colors.primary, opacity: busy ? 0.45 : 1 }}
                >
                  <Ionicons name="volume-high" size={24} color={colors.primary} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <>
          <BarNotation bar={bar} sig={{ beats, unit: 4 }} accents={activity.accents} label={t('musicRhythmImage')} />
          <View style={{ gap: SPACE.sm }}>
            {([0, 1] as const).map(k => {
              const right = solved && k === activity.answer;
              return (
                <ActionButton key={k} label={t(k === 0 ? 'musicStressStrong' : 'musicStressDelayed')} outline={!right} disabled={wrong.includes(k) || (solved && !right)} onPress={() => pickRead(k)} />
              );
            })}
          </View>
        </>
      )}
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      {message ? <Text style={{ color: solved ? colors.primary : colors.mutedForeground, fontFamily: solved ? 'ReadexPro_700Bold' : undefined, textAlign: 'center' }}>{t(message)}</Text> : null}
    </View>
  );
}
