import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { answerIndex, type Ask, type ColourName, type Figure, type PickFigureActivity } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { askText, colourKey } from '@/services/art/askText';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import type { TranslationKey } from '@/services/i18n';
import { ArtFigure } from './ArtFigure';
import { SolvedMark } from './SolvedMark';

const NARROW = 132;
const WIDE = 264;

/** The words printed under a choice: a pair's two colours, and every swatch when the ask is about a colour's complement. */
function captionOf(figure: Figure, ask: Ask): ColourName[] {
  if (figure.kind === 'pair') return [figure.a, figure.b];
  if (ask.type === 'complement-of' && figure.kind === 'swatch') return [figure.colour];
  return [];
}

/**
 * Look at the choices and touch the one the ask describes. A wrong touch greys that choice out; the best stars are the
 * first-try ones. The right answer is computed from the figures (`answerIndex`), never stored.
 */
export function PickFigureView({ activity, onDone }: { activity: PickFigureActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const answer = useMemo(() => answerIndex(activity.ask, activity.choices), [activity]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  const wide = activity.choices.some(c => c.kind === 'row' || c.kind === 'ramp' || c.kind === 'strip' || c.kind === 'pair');
  const text = askText(activity.ask);

  // A new activity starts clean.
  useEffect(() => {
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    doneRef.current = false;
  }, [activity.id]);

  const pick = (i: number) => {
    if (solved || doneRef.current || wrong.includes(i)) return;
    const next = attempts + 1;
    setAttempts(next);
    if (i === answer) {
      doneRef.current = true;
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, i]);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('musicTryAgain') : null;

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>
        {text.colour
          ? t(text.key as TranslationKey, t(colourKey(text.colour) as TranslationKey))
          : text.n !== undefined
            ? t(text.key as TranslationKey, text.n)
            : t(text.key as TranslationKey)}
      </Text>
      {activity.ask.type === 'proportion' ? (
        <View style={{ alignItems: 'center', gap: SPACE.xs }}>
          <ArtFigure figure={{ kind: 'rect', w: activity.ask.w, h: activity.ask.h }} width={NARROW} />
          <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption }}>{t('artReferenceLabel')}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.md }}>
        {activity.choices.map((figure, i) => {
          const isWrong = wrong.includes(i);
          const isRight = solved && i === answer;
          const names = captionOf(figure, activity.ask).map(c => t(colourKey(c) as TranslationKey));
          return (
            <Pressable
              key={i}
              onPress={() => pick(i)}
              disabled={solved || isWrong}
              accessibilityRole="button"
              accessibilityLabel={names.length > 0 ? `${t('artChoiceN', i + 1)}: ${names.join(lang === 'ar' ? '، ' : ', ')}` : t('artChoiceN', i + 1)}
              aria-disabled={solved || isWrong}
              aria-selected={isRight}
              style={{
                minHeight: 44,
                minWidth: 44,
                padding: SPACE.sm,
                borderRadius: RADIUS.lg,
                borderWidth: 3,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: colors.card,
                opacity: isWrong && !solved ? 0.35 : 1,
              }}
            >
              <ArtFigure figure={figure} width={wide ? WIDE : NARROW} />
              {names.length > 1 ? (
                // A pair is drawn left to right whatever the language, so its two names sit in a left-to-right row, each under its own swatch.
                <View style={{ width: WIDE, flexDirection: 'row', direction: 'ltr', paddingTop: SPACE.xs }}>
                  {names.map((name, n) => (
                    <Text key={n} style={{ flex: 1, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, textAlign: 'center' }}>
                      {name}
                    </Text>
                  ))}
                </View>
              ) : names.length === 1 ? (
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, textAlign: 'center', paddingTop: SPACE.xs }}>
                  {names[0]}
                </Text>
              ) : null}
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
