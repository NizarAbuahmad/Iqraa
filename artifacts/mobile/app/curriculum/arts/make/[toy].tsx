/**
 * One «make» toy: Finish the mirror, Continue the pattern (Grades 1-3), Spin it or Shade it (Grades 4-5). A fresh seed is dealt on open and on «New puzzle»; the
 * view is keyed by the seed, so a new puzzle starts clean. A solve is recorded once, in the device tally.
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { toysForGrade, mirrorPuzzle, patternPuzzle, spinPuzzle, shadePuzzle } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArtProgress } from '@/hooks/useArtProgress';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { MirrorToy } from '@/components/art/MirrorToy';
import { PatternToy } from '@/components/art/PatternToy';
import { SpinToy } from '@/components/art/SpinToy';
import { ShadeToy } from '@/components/art/ShadeToy';
import { SPACE } from '@/constants/theme';

const TITLE = { mirror: 'artMakeMirrorTitle', pattern: 'artMakePatternTitle', spin: 'artMakeSpinTitle', shade: 'artMakeShadeTitle' } as const;

const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);

export default function ArtMakeScreen() {
  const { toy, grade } = useLocalSearchParams<{ toy: string; grade: string }>();
  const colors = useColors();
  const { t } = useLanguage();
  const { ready, recordMake } = useArtProgress();
  const [seed, setSeed] = useState(newSeed);
  const g = Number(grade);
  const toyId = toysForGrade(g).find(x => x === toy);
  const valid = toyId !== undefined;
  const mirror = useMemo(() => (valid && toyId === 'mirror' ? mirrorPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const pattern = useMemo(() => (valid && toyId === 'pattern' ? patternPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const spin = useMemo(() => (valid && toyId === 'spin' ? spinPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const shade = useMemo(() => (valid && toyId === 'shade' ? shadePuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/arts' as never));
  const title = toyId ? t(TITLE[toyId]) : t('artTitle');

  return (
    <CornerFrame title={valid ? title : t('artTitle')} subtitle={t('artTitle')} onBack={back}>
      <View style={{ padding: SPACE.lg, gap: SPACE.lg }}>
        {!valid ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('notFoundTitle')}</Text>
        ) : !ready ? (
          <ActivityIndicator color={colors.primary} />
        ) : mirror ? (
          <MirrorToy key={`${g}-${seed}`} puzzle={mirror} onSolved={firstTry => recordMake('mirror', firstTry)} onNew={() => setSeed(newSeed())} />
        ) : pattern ? (
          <PatternToy key={`${g}-${seed}`} puzzle={pattern} onSolved={firstTry => recordMake('pattern', firstTry)} onNew={() => setSeed(newSeed())} />
        ) : spin ? (
          <SpinToy key={`${g}-${seed}`} puzzle={spin} onSolved={firstTry => recordMake('spin', firstTry)} onNew={() => setSeed(newSeed())} />
        ) : shade ? (
          <ShadeToy key={`${g}-${seed}`} puzzle={shade} onSolved={firstTry => recordMake('shade', firstTry)} onNew={() => setSeed(newSeed())} />
        ) : null}
      </View>
    </CornerFrame>
  );
}
