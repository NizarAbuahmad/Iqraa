import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { INK, PAPER, checkPattern, tokenKey, type PatternPuzzle, type Token } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import type { TranslationKey } from '@/services/i18n';
import { ActionButton } from '@/components/music/ActionButton';
import { ArtFigure } from './ArtFigure';
import { SolvedMark } from './SolvedMark';

const CELL = 48;
const SHAPE_KEY = { circle: 'artShapeCircle', square: 'artShapeSquare', triangle: 'artShapeTriangle', rectangle: 'artShapeRectangle' } as const;

/**
 * Continue the pattern: a row of tokens with empty places at the end. The child taps a place, then a token from the
 * tray (or just taps tokens: they fill the next empty place), then Check. A tap on a filled place clears it. The row is
 * left-to-right whatever the language. The answer is `patternSolution`, derived, never stored.
 */
export function PatternToy({ puzzle, onSolved, onNew }: { puzzle: PatternPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const [filled, setFilled] = useState<(Token | null)[]>(() => Array.from({ length: puzzle.blanks }, () => null));
  const [active, setActive] = useState(0);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);

  const describe = (tok: Token | null): string =>
    tok === null ? t('artMakeEmpty') : t('artMakeToken', t(SHAPE_KEY[tok.shape] as TranslationKey), t(colourKey(tok.colour) as TranslationKey));

  const place = (tok: Token) => {
    if (solved) return;
    const stillWrong = wrong.filter(i => i !== active);
    setWrong(stillWrong);
    const next = filled.map((v, i) => (i === active ? tok : v));
    setFilled(next);
    const nextEmpty = next.findIndex((v, i) => v === null && i !== active);
    // Fill the next empty place; none left, go to a place still marked wrong (never sit on a correct one).
    setActive(nextEmpty !== -1 ? nextEmpty : stillWrong.length > 0 ? stillWrong[0]! : active);
  };

  const tapBlank = (i: number) => {
    if (solved) return;
    setWrong(w => w.filter(x => x !== i));
    setActive(i);
    if (filled[i] !== null) setFilled(f => f.map((v, j) => (j === i ? null : v)));
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkPattern(puzzle, filled);
    if (bad.length === 0) {
      doneRef.current = true;
      setSolved(true);
      setWrong([]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSolved(next === 1);
    } else {
      setWrong(bad);
      setActive(bad[0]!);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakePatternPrompt')}</Text>
      <View style={{ alignSelf: 'center', maxWidth: 6 * CELL + 5 * SPACE.xxs + 2 * SPACE.sm, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.xxs, padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr' }}>
        {puzzle.shown.map((tok, i) => (
          <View key={`s${i}`} accessible accessibilityLabel={describe(tok)}>
            <ArtFigure figure={{ kind: 'shape', token: tok }} width={CELL} />
          </View>
        ))}
        {filled.map((tok, i) => (
          <Pressable
            key={`b${i}`}
            onPress={() => tapBlank(i)}
            disabled={solved}
            accessibilityRole="button"
            accessibilityLabel={wrong.includes(i) ? `${t('artMakeBlankN', i + 1, describe(tok))}. ${t('artMakeNeedsFix')}` : t('artMakeBlankN', i + 1, describe(tok))}
            aria-selected={!solved && active === i}
            aria-disabled={solved}
            style={{
              width: CELL,
              height: CELL,
              minWidth: 44,
              minHeight: 44,
              borderRadius: RADIUS.md,
              borderWidth: !solved && active === i ? 4 : wrong.includes(i) ? 3 : 2,
              borderStyle: wrong.includes(i) ? 'dashed' : 'solid',
              borderColor: !solved && active === i ? colors.primary : INK,
              backgroundColor: PAPER,
              overflow: 'hidden',
            }}
          >
            {tok ? <ArtFigure figure={{ kind: 'shape', token: tok }} width={CELL - 4} /> : null}
          </Pressable>
        ))}
        {solved ? <SolvedMark /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.md }}>
        {puzzle.tray.map(tok => (
          <Pressable
            key={tokenKey(tok)}
            onPress={() => place(tok)}
            disabled={solved}
            accessibilityRole="button"
            accessibilityLabel={describe(tok)}
            aria-disabled={solved}
            style={{ minWidth: 44, minHeight: 44, padding: SPACE.xs, borderRadius: RADIUS.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card, opacity: solved ? 0.5 : 1 }}
          >
            <ArtFigure figure={{ kind: 'shape', token: tok }} width={CELL} />
          </Pressable>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message}
      </Text>
      <View style={{ alignItems: 'center' }}>
        {solved ? <ActionButton label={t('artMakeNew')} onPress={onNew} /> : <ActionButton label={t('artMakeCheck')} onPress={check} />}
      </View>
    </View>
  );
}
