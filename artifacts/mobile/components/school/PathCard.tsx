import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useStudentPath } from '@/hooks/useStudentPath';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';

/**
 * «مسارك» on «المدرسة»: the lesson the student's teacher is waiting on, and how many
 * of the unit's quiz lessons are done. It sits under homework and exams, so what is
 * due today still comes first. It paints nothing until progress has answered; a
 * failed read is a plain list («افتح الدرس»), never an error.
 */
export function PathCard() {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const path = useStudentPath();
  if (!path.ready || !path.unitId) return null;

  const align = isRTL ? 'right' : 'left';
  const waiting = path.lead?.state === 'awaiting';
  const headline = path.lead ? path.lead.title : path.unitTitle;
  const kicker = path.lead ? t(waiting ? 'pathCardWaiting' : 'pathCardNext') : t('pathCardOpen');
  const count = path.counts.total > 0 ? t('pathCardCount', path.counts.done, path.counts.total) : '';
  const label = [`${t('pathKicker')} · ${kicker}`, headline, count].filter(Boolean).join(isRTL ? '، ' : ', ');

  return (
    <PressableScale
      onPress={() => router.push('/student-path' as never)}
      aria-label={label}
      style={[surface, { padding: SPACE.lg, gap: SPACE.sm, marginTop: SPACE.md, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center' }]}
    >
      <View style={{ flex: 1, gap: SPACE.xs }}>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, textAlign: align }}>
          {t('pathKicker')} · {kicker}
        </Text>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg, textAlign: align }} numberOfLines={2}>
          {headline}
        </Text>
        {path.counts.total > 0 ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>
            {count}
          </Text>
        ) : null}
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.lg} color={colors.mutedForeground} />
    </PressableScale>
  );
}
