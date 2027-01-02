import React, { useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { INK, PAPER, checkShade, toneHex, type ShadePuzzle, type Tone } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { ActionButton } from '@/components/music/ActionButton';
import { SolvedMark } from './SolvedMark';

const GAP = SPACE.sm;

/**
 * Order the shades: one colour in several tones, out of order. Tap one swatch, then another, to swap them; tap the chosen one
 * again to let it go. The row must run lightest to darkest, left to right whatever the language. The answer is `shadeSolution`,
 * derived from the tones, never stored. The swatches differ in lightness, not hue, so colour-blindness does not matter.
 */
export function ShadeToy({ puzzle, onSolved, onNew }: { puzzle: ShadePuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const n = puzzle.order.length;
  const avail = Math.min(width, 480) - 2 * SPACE.lg - 2 * SPACE.sm;
  const sw = Math.max(44, Math.min(72, Math.floor((avail - (n - 1) * GAP) / n)));
  const [order, setOrder] = useState<Tone[]>(() => [...puzzle.order]);
  const [sel, setSel] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);

  const tap = (i: number) => {
    if (solved) return;
    if (sel === null) { setSel(i); return; }
    if (sel === i) { setSel(null); return; }
    setOrder((o) => { const next = [...o]; [next[sel], next[i]] = [next[i]!, next[sel]!]; return next; });
    setSel(null);
    setWrong([]);
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkShade(puzzle, order);
    if (bad.length === 0) {
      doneRef.current = true;
      setSolved(true);
      setWrong([]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSolved(next === 1);
    } else {
      setWrong(bad);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakeShadePrompt')}</Text>
      <View style={{ alignSelf: 'center', padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr', gap: SPACE.sm }}>
        <View style={{ flexDirection: 'row', gap: GAP }}>
          {order.map((tone, i) => {
            const isWrong = wrong.includes(i);
            const base = t('artMakeShadePlace', i + 1, n);
            return (
              <Pressable
                key={i}
                onPress={() => tap(i)}
                disabled={solved}
                accessibilityRole="button"
                accessibilityLabel={sel === i ? `${base}, ${t('artMakeSelected')}` : isWrong ? `${base}. ${t('artMakeNeedsFix')}` : base}
                aria-selected={sel === i}
                aria-disabled={solved}
                style={{
                  width: sw, height: 96, borderRadius: RADIUS.sm, backgroundColor: PAPER, padding: SPACE.xs,
                  borderWidth: sel === i ? 4 : isWrong ? 3 : 2, borderStyle: isWrong && sel !== i ? 'dashed' : 'solid', borderColor: sel === i ? colors.primary : INK,
                }}
              >
                {/* The tone is an inset fill on a paper frame, so a dashed border's gaps show paper, not a tone nearly as dark as the ink. */}
                <View testID="shade-fill" style={{ flex: 1, borderRadius: RADIUS.xs, backgroundColor: toneHex(puzzle.colour, tone) }} />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: INK, fontSize: TYPE.caption }}>{t('artMakeLightest')}</Text>
          <Text style={{ color: INK, fontSize: TYPE.caption }}>{t('artMakeDarkest')}</Text>
        </View>
        {solved ? <SolvedMark /> : null}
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
