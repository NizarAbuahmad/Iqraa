import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { toysForGrade, type MakeToy } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import type { MadeTally } from '@/services/art/progress';

const TITLE = { mirror: 'artMakeMirrorTitle', pattern: 'artMakePatternTitle', spin: 'artMakeSpinTitle', shade: 'artMakeShadeTitle' } as const;
const HINT = { mirror: 'artMakeMirrorHint', pattern: 'artMakePatternHint', spin: 'artMakeSpinHint', shade: 'artMakeShadeHint' } as const;
const ICON = { mirror: 'swap-horizontal-outline', pattern: 'shapes-outline', spin: 'sync-outline', shade: 'contrast-outline' } as const;

function ToyCard({ toy, gradeNumber, tally }: { toy: MakeToy; gradeNumber: number; tally: MadeTally }) {
  const colors = useColors();
  const surface = useSurface();
  const { isRTL, t } = useLanguage();
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/curriculum/arts/make/${toy}?grade=${gradeNumber}` as never);
      }}
      accessibilityRole="button"
      style={[{ flexGrow: 1, alignItems: 'center', gap: SPACE.md, padding: SPACE.md, flexDirection: isRTL ? 'row-reverse' : 'row' }, surface]}
    >
      <View style={{ width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary }}>
        <Ionicons name={ICON[toy]} size={24} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>{t(TITLE[toy])}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, marginTop: SPACE.xxs, textAlign: isRTL ? 'right' : 'left' }}>
          {tally.solved > 0 ? t('artMakeTally', tally.solved, tally.firstTry) : t(HINT[toy])}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

/** The «Make» shelf under the art lessons: the toys for this grade, each with the solved tally for this device. */
export function MakeShelf({ gradeNumber, made }: { gradeNumber: number; made: Record<MakeToy, MadeTally> }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  return (
    <View>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, textAlign: isRTL ? 'right' : 'left' }}>
        {t('artMakeShelf')}
      </Text>
      <CornerGrid>
        {toysForGrade(gradeNumber).map(toy => <ToyCard key={toy} toy={toy} gradeNumber={gradeNumber} tally={made[toy]} />)}
      </CornerGrid>
    </View>
  );
}
