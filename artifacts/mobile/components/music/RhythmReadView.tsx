import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { RhythmReadActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { rhythmPhrase } from '@/services/music/phrases';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';
import { TYPE } from '@/constants/theme';

/** Hear a bar, then pick which of the written bars it was. The order is shuffled on every open: the data keeps the answer wherever the author put it. */
export function RhythmReadView({ activity, onDone }: { activity: RhythmReadActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const order = useMemo(() => {
    const idx = activity.choices.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j]!, idx[i]!];
    }
    return idx;
  }, [activity]);
  const [heard, setHeard] = useState(false);
  const [noSound, setNoSound] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);

  const [pending, setPending] = useState(false);
  const gen = useRef(0);

  // A new activity starts clean; a play still pending for the old one is dropped.
  useEffect(() => {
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
    const t0 = await playEvents(rhythmPhrase(activity.choices[activity.answer]!, activity.tempo).events);
    if (g !== gen.current) return;
    setPending(false);
    setNoSound(t0 === null);
    if (t0 !== null) setHeard(true);
  };
  const pick = (choice: number) => {
    if (solved || !heard) return;
    const next = attempts + 1;
    setAttempts(next);
    if (choice === activity.answer) {
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, choice]);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>{t('musicReadPrompt')}</Text>
      <ActionButton label={t('musicListen')} disabled={pending} onPress={() => void listen()} />
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      <View style={{ gap: 8 }}>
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
              style={{
                padding: 8,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: isRight ? colors.selected : colors.card,
                opacity: isWrong ? 0.35 : heard ? 1 : 0.6,
              }}
            >
              <BarNotation bar={activity.choices[choice]!} sig={activity.sig} label={t('musicChoiceN', position + 1)} />
            </Pressable>
          );
        })}
      </View>
      {wrong.length > 0 && !solved ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicTryAgain')}</Text> : null}
      {solved ? <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' }}>{t('musicCorrect')}</Text> : null}
    </View>
  );
}
