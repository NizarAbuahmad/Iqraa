/**
 * One «make» toy: Finish the mirror or Continue the pattern. A fresh seed is dealt on open and on «New puzzle»; the
 * view is keyed by the seed, so a new puzzle starts clean. A solve is recorded once, in the device tally.
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MAKE_TOYS, isMakeGrade, mirrorPuzzle, patternPuzzle } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArtProgress } from '@/hooks/useArtProgress';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { MirrorToy } from '@/components/art/MirrorToy';
import { PatternToy } from '@/components/art/PatternToy';
import { SPACE } from '@/constants/theme';

const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);

export default function ArtMakeScreen() {
  const { toy, grade } = useLocalSearchParams<{ toy: string; grade: string }>();
  const colors = useColors();
  const { t } = useLanguage();
  const { ready, recordMake } = useArtProgress();
  const [seed, setSeed] = useState(newSeed);
  const toyId = MAKE_TOYS.find(x => x === toy);
  const g = Number(grade);
  const valid = toyId !== undefined && isMakeGrade(g);
  const mirror = useMemo(() => (valid && toyId === 'mirror' ? mirrorPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const pattern = useMemo(() => (valid && toyId === 'pattern' ? patternPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/arts' as never));
  const title = toyId === 'pattern' ? t('artMakePatternTitle') : t('artMakeMirrorTitle');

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
        ) : null}
      </View>
    </CornerFrame>
  );
}
