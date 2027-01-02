import React, { useMemo, useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import {
  INK, MAKE_FREE, PAPER, checkSpin, emptySpin,
  type ColourName, type Ring, type SpinCell, type SpinPuzzle, type SpinRef,
} from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import { wheelLayout } from '@/services/art/wheelLayout';
import type { TranslationKey } from '@/services/i18n';
import { ActionButton } from '@/components/music/ActionButton';
import { ArtFigure } from './ArtFigure';
import { SolvedMark } from './SolvedMark';

const SHAPE_KEY = { circle: 'artShapeCircle', square: 'artShapeSquare', triangle: 'artShapeTriangle', rectangle: 'artShapeRectangle' } as const;

/**
 * Complete the circle: the top wedge is given, the child paints the empty cells so every wedge repeats it, then taps Check.
 * A tap paints with the chosen colour; a tap on a cell already that colour clears it. Given cells are fixed. Each colour
 * also has its own shape, so the match is never by colour alone. The wheel is left-to-right whatever the language. The answer
 * is `spinSolution`, derived in the curriculum package, never stored.
 */
export function SpinToy({ puzzle, onSolved, onNew }: { puzzle: SpinPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const geo = useMemo(() => wheelLayout(puzzle.wedges, Math.min(width, 480) - 2 * SPACE.lg - 2 * SPACE.sm), [puzzle.wedges, width]);
  const [filled, setFilled] = useState<[SpinCell, SpinCell][]>(() => emptySpin(puzzle));
  const [brush, setBrush] = useState<ColourName>(puzzle.colours[0]!);
  const [wrong, setWrong] = useState<SpinRef[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);

  const shapeOf = (c: ColourName) => puzzle.shapes[puzzle.colours.indexOf(c)]!;
  const nameOf = (c: SpinCell): string => (c === null ? t('artMakeEmpty') : t('artMakeToken', t(SHAPE_KEY[shapeOf(c)] as TranslationKey), t(colourKey(c) as TranslationKey)));
  const ringName = (ring: Ring) => t(ring === 0 ? 'artMakeRingInner' : 'artMakeRingOuter');
  const isGiven = (wedge: number, ring: Ring) => puzzle.given[wedge]![ring] !== null;

  const paint = (wedge: number, ring: Ring) => {
    if (solved || isGiven(wedge, ring)) return;
    setWrong((w) => w.filter((x) => x.wedge !== wedge || x.ring !== ring));
    setFilled((f) => f.map((row, wi): [SpinCell, SpinCell] => (wi !== wedge ? row : ring === 0 ? [row[0] === brush ? null : brush, row[1]] : [row[0], row[1] === brush ? null : brush])));
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkSpin(puzzle, filled);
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

  const half = geo.size / 2;
  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakeSpinPrompt')}</Text>
      <View style={{ alignSelf: 'center', padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr' }}>
        <View style={{ width: geo.size, height: geo.size }}>
          <Svg width={geo.size} height={geo.size} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
            {Array.from({ length: puzzle.wedges }, (_, w) => {
              // The boundary between wedge w-1 and wedge w, not the line through a cell's centre.
              const a = -Math.PI / 2 + (2 * Math.PI * (w - 0.5)) / puzzle.wedges;
              return <Line key={w} x1={half} y1={half} x2={half + half * Math.cos(a)} y2={half + half * Math.sin(a)} stroke={INK} strokeOpacity={0.25} strokeWidth={2} />;
            })}
          </Svg>
          {geo.centres.map(({ wedge, ring, x, y }) => {
            const v = filled[wedge]![ring];
            const given = isGiven(wedge, ring);
            const isWrong = wrong.some((q) => q.wedge === wedge && q.ring === ring);
            const base = t('artMakeSpinCell', wedge + 1, ringName(ring), nameOf(v));
            return (
              <Pressable
                key={`${wedge}-${ring}`}
                onPress={() => paint(wedge, ring)}
                disabled={solved || given}
                accessibilityRole={given ? 'image' : 'button'}
                accessibilityLabel={given ? `${base}. ${t('artMakeGiven')}` : isWrong ? `${base}. ${t('artMakeNeedsFix')}` : base}
                aria-disabled={solved || given}
                style={{
                  position: 'absolute', left: x - geo.diameter / 2, top: y - geo.diameter / 2, width: geo.diameter, height: geo.diameter,
                  borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center',
                  borderWidth: isWrong ? 3 : 2, borderStyle: isWrong ? 'dashed' : 'solid', borderColor: INK, backgroundColor: v ? PAPER : MAKE_FREE,
                }}
              >
                {v ? <ArtFigure figure={{ kind: 'shape', token: { shape: shapeOf(v), size: 2, colour: v } }} width={geo.diameter - 12} /> : null}
              </Pressable>
            );
          })}
          <View pointerEvents="none" style={{ position: 'absolute', left: half - 6, top: half - 6, width: 12, height: 12, borderRadius: RADIUS.pill, backgroundColor: INK, opacity: 0.45 }} />
          {solved ? <SolvedMark /> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.md, direction: 'ltr' }}>
        {puzzle.colours.map((c) => (
          <Pressable
            key={c}
            onPress={() => setBrush(c)}
            accessibilityRole="button"
            accessibilityLabel={t('artMakeToken', t(SHAPE_KEY[shapeOf(c)] as TranslationKey), t(colourKey(c) as TranslationKey))}
            aria-selected={brush === c}
            style={{ width: 48, height: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: PAPER, borderWidth: brush === c ? 4 : 2, borderColor: brush === c ? colors.primary : colors.border }}
          >
            <ArtFigure figure={{ kind: 'shape', token: { shape: shapeOf(c), size: 2, colour: c } }} width={32} />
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
