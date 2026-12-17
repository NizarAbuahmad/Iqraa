import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { SoundContrastActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { contrastCards, contrastLitMs } from '@/services/music/contrast';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { ASK_KEYS } from './askKeys';
import { ContrastPictogram } from './ContrastPictogram';

const GAP_MS = 400;
const flip = (p: 0 | 1): 0 | 1 => (p === 0 ? 1 : 0);
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/**
 * Hear two sounds that differ in one property, then touch the card that has the property asked for. Until the child
 * answers correctly a card shows only its number (one dot, two dots): a picture that depended on which pole the card
 * plays would let the child answer without listening.
 */
export function SoundContrastView({ activity, demo, onDone }: { activity: SoundContrastActivity; demo: boolean; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const reduceMotion = useReduceMotion();
  const [demoDone, setDemoDone] = useState(false);
  const [heard, setHeard] = useState<[boolean, boolean]>([false, false]);
  const [lit, setLit] = useState<0 | 1 | null>(null);
  const [noSound, setNoSound] = useState(false);
  const [early, setEarly] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [busy, setBusy] = useState(false);
  const gen = useRef(0);
  const cards = contrastCards(activity);
  const litMs = contrastLitMs(activity);
  const showDemo = demo && !demoDone;
  // The demo asks the opposite pole of the same two cards, so it can never be the question the child then answers.
  const shown = showDemo ? { ...activity, ask: flip(activity.ask), answer: flip(activity.answer) } : activity;

  // A new activity starts clean; a play still pending for the old one is dropped.
  useEffect(() => {
    setDemoDone(false);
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

  /** Plays the cards in order with the gap between, lighting each. False when it was dropped or no sound could play. */
  const playBoth = async (g: number): Promise<boolean> => {
    for (const i of [0, 1] as const) {
      const t0 = await playEvents(cards[i].events);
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
    const t0 = await playEvents(cards[i].events);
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

  const watchDemo = async () => {
    if (busy) return;
    const g = ++gen.current;
    setBusy(true);
    const ok = await playBoth(g);
    if (g !== gen.current) return;
    setBusy(false);
    if (ok) setLit(shown.answer);
  };
  const startPlay = () => {
    gen.current++;
    stopClip();
    setLit(null);
    setBusy(false);
    setDemoDone(true);
  };

  const replayBoth = async () => {
    const g = ++gen.current;
    setBusy(true);
    await playBoth(g);
    if (g !== gen.current) return;
    setBusy(false);
  };

  const pick = (i: 0 | 1) => {
    if (solved || busy || wrong.includes(i)) return;
    if (!heard[0] || !heard[1]) {
      setEarly(true);
      return;
    }
    const next = attempts + 1;
    setAttempts(next);
    if (i === activity.answer) {
      gen.current++;
      stopClip();
      setLit(null);
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, i]);
      void replayBoth();
    }
  };

  const ready = heard[0] && heard[1];
  const message = solved ? 'musicCorrect' : early && !ready ? 'musicHearBoth' : wrong.length > 0 ? 'musicTryAgain' : null;

  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, textAlign: 'center' }}>{t('musicContrastIntro')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md }}>
        <ContrastPictogram contrast={shown.contrast} pole={shown.ask} size={72} />
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, flexShrink: 1 }}>{t(ASK_KEYS[shown.contrast][shown.ask])}</Text>
      </View>
      {/* Card 1 is always on the left: the cards are numbered by dots, not by the reading direction. */}
      <View style={{ flexDirection: 'row', gap: SPACE.md, direction: 'ltr' }}>
        {([0, 1] as const).map(i => {
          const isLit = lit === i;
          const isWrong = wrong.includes(i);
          const pole = i === activity.answer ? activity.ask : flip(activity.ask);
          return (
            <View key={i} style={{ flex: 1, gap: SPACE.sm }}>
              <Pressable
                onPress={() => pick(i)}
                disabled={showDemo || solved || isWrong}
                accessibilityRole="button"
                accessibilityLabel={t('musicCardN', i + 1)}
                aria-disabled={showDemo || solved || isWrong || !ready}
                style={{
                  flex: 1,
                  minHeight: 140,
                  borderRadius: RADIUS.lg,
                  borderWidth: 3,
                  borderColor: isLit ? colors.primary : colors.border,
                  backgroundColor: isLit && !reduceMotion ? colors.selected : colors.card,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: SPACE.sm,
                  opacity: isWrong && !solved ? 0.35 : ready || solved || showDemo ? 1 : 0.7,
                }}
              >
                {solved ? (
                  <ContrastPictogram contrast={activity.contrast} pole={pole} size={88} />
                ) : (
                  <View style={{ flexDirection: 'row', gap: SPACE.md }}>
                    {Array.from({ length: i + 1 }, (_, d) => (
                      <View key={d} style={{ width: 28, height: 28, borderRadius: RADIUS.pill, backgroundColor: colors.primary }} />
                    ))}
                  </View>
                )}
              </Pressable>
              <Pressable
                onPress={() => void hear(i)}
                disabled={showDemo || busy}
                accessibilityRole="button"
                accessibilityLabel={t('musicHearCardN', i + 1)}
                aria-disabled={showDemo || busy}
                style={{
                  minHeight: 44,
                  minWidth: 44,
                  alignSelf: 'center',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: SPACE.xl,
                  borderRadius: RADIUS.lg,
                  borderWidth: 2,
                  borderColor: colors.primary,
                  opacity: showDemo || busy ? 0.45 : 1,
                }}
              >
                <Ionicons name="volume-high" size={24} color={colors.primary} />
              </Pressable>
            </View>
          );
        })}
      </View>
      {showDemo ? (
        lit === null && !busy ? (
          <ActionButton label={t('musicDemoWatch')} onPress={() => void watchDemo()} />
        ) : lit === shown.answer && !busy ? (
          <ActionButton label={t('musicDemoStart')} onPress={startPlay} />
        ) : (
          <ActionButton label={t('musicDemoWatch')} disabled onPress={() => {}} />
        )
      ) : null}
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      {message ? (
        <Text style={{ color: solved ? colors.primary : colors.mutedForeground, fontFamily: solved ? 'ReadexPro_700Bold' : undefined, textAlign: 'center' }}>{t(message)}</Text>
      ) : null}
    </View>
  );
}
