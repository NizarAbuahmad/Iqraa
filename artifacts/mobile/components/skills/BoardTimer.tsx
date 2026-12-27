/**
 * The countdown for the students' part of a routine. It starts only when the
 * teacher taps, and reads the wall clock, so a tab left in the background is not
 * behind when it comes back (services/skillsBoard.ts, `secondsLeft`).
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SPACE, TYPE } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { forceLtr } from '@/services/mathCalc';
import { clockText, secondsLeft } from '@/services/skillsBoard';
import { localDigits } from '@/services/skillsLabels';
import { RoundKey, useBoardStyle } from '@/components/skills/BoardParts';

export function BoardTimer({ seconds }: { seconds: number }) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { row } = useBoardStyle();
  const [left, setLeft] = useState(seconds);
  const [endsAt, setEndsAt] = useState<number | null>(null);

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const s = secondsLeft(endsAt, Date.now());
      setLeft(s);
      if (s === 0) setEndsAt(null);
    }, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  const running = endsAt !== null;
  const done = left === 0;
  const reset = () => {
    setEndsAt(null);
    setLeft(seconds);
  };

  return (
    <View style={[styles.wrap, row]}>
      <Text
        accessibilityRole="timer"
        style={{ minWidth: 72, textAlign: 'center', fontSize: done ? TYPE.body : TYPE.headline, color: done ? colors.destructive : colors.foreground, fontFamily: 'ReadexPro_700Bold' }}
      >
        {done ? t('skillsTimerDone') : forceLtr(localDigits(clockText(left), lang as 'ar' | 'en'))}
      </Text>
      {done ? null : (
        <RoundKey
          icon={running ? 'pause-outline' : 'play-outline'}
          label={t(running ? 'skillsTimerPause' : 'skillsTimerStart')}
          onPress={() => setEndsAt(running ? null : Date.now() + left * 1000)}
        />
      )}
      {left === seconds && !running ? null : <RoundKey icon="refresh-outline" label={t('skillsTimerReset')} onPress={reset} />}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { alignItems: 'center', gap: SPACE.sm } });
