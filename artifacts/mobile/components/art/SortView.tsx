import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { binOf, type SortActivity } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { BIN_KEYS, colourKey } from '@/services/art/askText';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import type { TranslationKey } from '@/services/i18n';
import { ArtFigure } from './ArtFigure';

const ITEM = 128;

/**
 * Items come one at a time, each with its colour's name, and the child puts it in one of two groups. A wrong touch keeps
 * the same item; the stars count every wrong touch across the whole sort (none: 3, one: 2, more: 1). Which group an
 * item belongs in is `binOf`, computed from the item.
 */
export function SortView({ activity, onDone }: { activity: SortActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const [index, setIndex] = useState(0);
  const [, setWrongCount] = useState(0);
  const [lastWrong, setLastWrong] = useState(false);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  // The position and the wrong-touch count live in refs so two touches in one frame each see the other's effect; state only re-renders.
  const indexRef = useRef(0);
  const wrongRef = useRef(0);
  const labels = BIN_KEYS[activity.rule.type];
  const item = activity.items[Math.min(index, activity.items.length - 1)]!;
  const colour = item.kind === 'swatch' || item.kind === 'poly' || item.kind === 'ramp' ? item.colour : item.kind === 'shape' || item.kind === 'scene' ? item.token.colour : null;

  useEffect(() => {
    indexRef.current = 0;
    wrongRef.current = 0;
    setIndex(0);
    setWrongCount(0);
    setLastWrong(false);
    setSolved(false);
    doneRef.current = false;
  }, [activity.id]);

  const choose = (bin: 0 | 1) => {
    if (solved || doneRef.current) return;
    const current = activity.items[Math.min(indexRef.current, activity.items.length - 1)]!;
    if (binOf(activity.rule, current) !== bin) {
      wrongRef.current += 1;
      setWrongCount(wrongRef.current);
      setLastWrong(true);
      return;
    }
    setLastWrong(false);
    if (indexRef.current + 1 >= activity.items.length) {
      doneRef.current = true;
      setSolved(true);
      onDone(starsForAttempts(wrongRef.current + 1));
    } else {
      indexRef.current += 1;
      setIndex(indexRef.current);
    }
  };

  const message = solved ? t('musicCorrect') : lastWrong ? t('musicTryAgain') : null;

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artSortPrompt')}</Text>
      <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, textAlign: 'center' }}>
        {t('artSortItemN', Math.min(index + 1, activity.items.length), activity.items.length)}
      </Text>
      <View style={{ alignItems: 'center', gap: SPACE.xs }}>
        <ArtFigure figure={item} width={ITEM} />
        {colour ? <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg }}>{t(colourKey(colour) as TranslationKey)}</Text> : null}
      </View>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'center', gap: SPACE.md }}>
        {([0, 1] as const).map(bin => (
          <Pressable
            key={bin}
            onPress={() => choose(bin)}
            disabled={solved}
            accessibilityRole="button"
            aria-disabled={solved}
            style={{
              flex: 1,
              minHeight: 56,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: SPACE.lg,
              borderRadius: RADIUS.lg,
              borderWidth: 3,
              borderColor: colors.primary,
              backgroundColor: colors.card,
            }}
          >
            <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{t(labels[bin] as TranslationKey)}</Text>
          </Pressable>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message ?? ''}
      </Text>
    </View>
  );
}
