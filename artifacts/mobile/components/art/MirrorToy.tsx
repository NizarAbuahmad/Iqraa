import React, { useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  COLOURS, INK, MAKE_FREE, PAPER, checkMirror, emptyMirror, givenCols,
  type Cell, type CellRef, type ColourName, type MirrorPuzzle,
} from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import type { TranslationKey } from '@/services/i18n';
import { ActionButton } from '@/components/music/ActionButton';
import { SolvedMark } from './SolvedMark';

const GAP = SPACE.xxs;

/**
 * Finish the mirror: the left half is given, the child paints the right half, then taps Check. A tap paints with the
 * chosen colour; a tap on a cell already that colour clears it. The grid is left-to-right whatever the language (the
 * picture is not mirrored by Arabic). The answer is `mirrorSolution`, derived in the curriculum package, never stored.
 */
export function MirrorToy({ puzzle, onSolved, onNew }: { puzzle: MirrorPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const { w, h } = puzzle;
  const gc = givenCols(w);
  const [filled, setFilled] = useState<Cell[][]>(() => emptyMirror(puzzle));
  const [brush, setBrush] = useState<ColourName>(puzzle.colours[0]!);
  const [wrong, setWrong] = useState<CellRef[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  const cell = Math.max(44, Math.min(56, Math.floor((Math.min(width, 480) - 2 * SPACE.lg - 2 * SPACE.sm - (w - 1) * GAP) / w)));
  const nameOf = (c: Cell): string => (c === null ? t('artMakeEmpty') : t(colourKey(c) as TranslationKey));

  const paint = (row: number, col: number) => {
    if (solved) return;
    setWrong(w => w.filter(x => x.row !== row || x.col !== col));
    setFilled(f => f.map((r, ri) => (ri !== row ? r : r.map((v, ci) => (ci !== col ? v : v === brush ? null : brush)))));
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkMirror(puzzle, filled);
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

  const box = (fill: string, dashed: boolean) => ({
    width: cell,
    height: cell,
    borderRadius: RADIUS.sm,
    borderWidth: dashed ? 3 : 2,
    borderStyle: dashed ? ('dashed' as const) : ('solid' as const),
    borderColor: INK,
    backgroundColor: fill,
  });

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakeMirrorPrompt')}</Text>
      <View style={{ alignSelf: 'center', padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr', gap: GAP }}>
        {Array.from({ length: h }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: GAP }}>
            {Array.from({ length: w }, (_, c) => {
              if (c < gc) {
                const v = puzzle.given[r]![c]!;
                return (
                  <View key={c} accessible accessibilityRole="image" accessibilityLabel={`${t('artMakeCell', r + 1, c + 1, nameOf(v))}. ${t('artMakeGiven')}`} style={box(v ? COLOURS[v] : PAPER, false)} />
                );
              }
              const j = c - gc;
              const v = filled[r]![j]!;
              const isWrong = wrong.some(x => x.row === r && x.col === j);
              return (
                <Pressable
                  key={c}
                  onPress={() => paint(r, j)}
                  disabled={solved}
                  accessibilityRole="button"
                  accessibilityLabel={isWrong ? `${t('artMakeCell', r + 1, c + 1, nameOf(v))}. ${t('artMakeNeedsFix')}` : t('artMakeCell', r + 1, c + 1, nameOf(v))}
                  aria-disabled={solved}
                  style={box(v ? COLOURS[v] : MAKE_FREE, isWrong)}
                />
              );
            })}
          </View>
        ))}
        {/* The mirror line: between the halves when the width is even, through the centre column when it is odd. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: SPACE.sm, bottom: SPACE.sm, left: SPACE.sm + (w * cell + (w - 1) * GAP) / 2 - 1, width: 2, backgroundColor: INK, opacity: 0.45 }} />
        {solved ? <SolvedMark /> : null}
      </View>
      {puzzle.colours.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.md }}>
          {puzzle.colours.map(c => (
            <Pressable
              key={c}
              onPress={() => setBrush(c)}
              accessibilityRole="button"
              accessibilityLabel={t(colourKey(c) as TranslationKey)}
              aria-selected={brush === c}
              style={{ width: 48, height: 48, borderRadius: RADIUS.pill, backgroundColor: COLOURS[c], borderWidth: brush === c ? 4 : 2, borderColor: brush === c ? colors.primary : colors.border }}
            />
          ))}
        </View>
      ) : null}
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message}
      </Text>
      <View style={{ alignItems: 'center' }}>
        {solved ? <ActionButton label={t('artMakeNew')} onPress={onNew} /> : <ActionButton label={t('artMakeCheck')} onPress={check} />}
      </View>
    </View>
  );
}
