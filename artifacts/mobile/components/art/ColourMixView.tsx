import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { mix, type ColourMixActivity } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import type { TranslationKey } from '@/services/i18n';
import { ArtFigure } from './ArtFigure';
import { SolvedMark } from './SolvedMark';

const SWATCH = 96;

/**
 * Two colours are shown, with their names, and the child picks the colour they make. Each choice carries its name as
 * text, so the question never depends on seeing colour alone. The answer is `mix(a, b)`.
 */
export function ColourMixView({ activity, onDone }: { activity: ColourMixActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const answer = mix(activity.a, activity.b);
  const [wrong, setWrong] = useState<string[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  const name = (c: Parameters<typeof colourKey>[0]) => t(colourKey(c) as TranslationKey);

  useEffect(() => {
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    doneRef.current = false;
  }, [activity.id]);

  const pick = (c: string) => {
    if (solved || doneRef.current || wrong.includes(c)) return;
    const next = attempts + 1;
    setAttempts(next);
    if (c === answer) {
      doneRef.current = true;
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, c]);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('musicTryAgain') : null;
  const label = (text: string) => (
    <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>{text}</Text>
  );

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>
        {t('artMixPrompt', name(activity.a), name(activity.b))}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: SPACE.lg }}>
        {([activity.a, activity.b] as const).map((c, i) => (
          <View key={i} style={{ alignItems: 'center', gap: SPACE.xs }}>
            <ArtFigure figure={{ kind: 'swatch', colour: c, tone: 2 }} width={SWATCH} />
            {label(name(c))}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.md }}>
        {activity.choices.map(c => {
          const isWrong = wrong.includes(c);
          const isRight = solved && c === answer;
          return (
            <Pressable
              key={c}
              onPress={() => pick(c)}
              disabled={solved || isWrong}
              accessibilityRole="button"
              accessibilityLabel={name(c)}
              aria-disabled={solved || isWrong}
              aria-selected={isRight}
              style={{
                minHeight: 44,
                minWidth: 44,
                alignItems: 'center',
                gap: SPACE.xs,
                padding: SPACE.sm,
                borderRadius: RADIUS.lg,
                borderWidth: 3,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: colors.card,
                opacity: isWrong && !solved ? 0.35 : 1,
              }}
            >
              <ArtFigure figure={{ kind: 'swatch', colour: c, tone: 2 }} width={SWATCH} />
              {label(name(c))}
              {isRight ? <SolvedMark /> : null}
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message ?? ''}
      </Text>
    </View>
  );
}
