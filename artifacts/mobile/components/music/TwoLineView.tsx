import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { TwoLineActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { twoLinePhrase } from '@/services/music/twoLine';
import { shuffledOrder } from '@/services/music/order';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';

/**
 * Hear a top line and a bottom line together (the top an octave higher), then pick which written bottom line was
 * played. Each choice is drawn as the top line over that candidate; the two rows share one margin and one unit width
 * (`notationLayout.ts`), so a beat in the top row sits straight above the same beat in the bottom row. The choices are
 * shuffled on every open and unlock after the first listen; replay is free.
 */
export function TwoLineView({ activity, onDone }: { activity: TwoLineActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const order = useMemo(() => shuffledOrder(activity.choices.length), [activity.id, activity.choices.length]);
  const [heard, setHeard] = useState(false);
  const [noSound, setNoSound] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [pending, setPending] = useState(false);
  const gen = useRef(0);
  // State lags a frame; a second tap in that frame must not report the same activity twice.
  const doneRef = useRef(false);

  useEffect(() => {
    doneRef.current = false;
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
    const t0 = await playEvents(twoLinePhrase(activity.top, activity.choices[activity.answer]!, activity.tempo).events);
    if (g !== gen.current) return;
    setPending(false);
    setNoSound(t0 === null);
    if (t0 !== null) setHeard(true);
  };
  const pick = (choice: number) => {
    if (solved || !heard || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    if (choice === activity.answer) {
      doneRef.current = true;
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, choice]);
    }
  };

  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>{t('musicTwoLinePrompt')}</Text>
      <ActionButton label={t('musicListen')} disabled={pending} onPress={() => void listen()} />
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      <View style={{ gap: SPACE.sm }}>
        {order.map((choice, position) => {
          const isRight = solved && choice === activity.answer;
          const isWrong = wrong.includes(choice);
          return (
            <Pressable
              key={choice}
              onPress={() => pick(choice)}
              disabled={!heard || isWrong || solved}
              accessibilityRole="button"
              accessibilityLabel={t('musicChoiceN', position + 1)}
              aria-disabled={!heard || isWrong || solved}
              style={{
                padding: SPACE.sm,
                borderRadius: RADIUS.lg,
                borderWidth: 2,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: isRight ? colors.selected : colors.card,
                opacity: isWrong ? 0.35 : heard ? 1 : 0.6,
              }}
            >
              <BarNotation bar={activity.top} sig={activity.sig} label={t('musicTwoLineTop')} />
              <BarNotation bar={activity.choices[choice]!} sig={activity.sig} label={t('musicTwoLineBottom')} />
            </Pressable>
          );
        })}
      </View>
      {wrong.length > 0 && !solved ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicTryAgain')}</Text> : null}
      {solved ? <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' }}>{t('musicCorrect')}</Text> : null}
    </View>
  );
}
